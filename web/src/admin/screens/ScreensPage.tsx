/**
 * Écrans et zones : appairage par code, supervision en direct (en ligne /
 * hors ligne), modification, retrait, gestion des zones, prévisualisation.
 * Les modifications sont réservées à l'Administrateur.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Eye, Link2, MonitorSmartphone, Pencil, Plus, Trash2, Wifi, WifiOff } from 'lucide-react';
import {
  ADMIN_EVENTS,
  fieldErrors,
  pairScreenSchema,
  PAIRING_CODE_LENGTH,
  SCREEN_LOCATIONS,
  zoneSchema,
  type ScreenDto,
  type ZoneDto,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useUser } from '../auth';
import { useAdminEvent, useZones } from '../realtime';
import { Alert, Badge, Button, Card, Field, Spinner, inputClass } from '../ui';

const REFRESH_MS = 20_000;

/** "il y a 3 min" */
function ago(iso: string | null) {
  if (!iso) return 'jamais';
  const sec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
  if (sec < 60) return 'à l’instant';
  if (sec < 3600) return rtf.format(-Math.round(sec / 60), 'minute');
  if (sec < 86400) return rtf.format(-Math.round(sec / 3600), 'hour');
  return rtf.format(-Math.round(sec / 86400), 'day');
}

/** Aperçu : zone précise, "none" (écran sans zone) ou "all" (tout le contenu). */
const previewUrl = (zone: string) => `/player/?preview=${encodeURIComponent(zone)}&pending=1`;

// --- Formulaire écran (appairage ou modification) ------------------------------------
interface ScreenDraft {
  code: string;
  name: string;
  location: string;
  zoneId: string;
}

function ScreenFields({
  draft,
  set,
  errors,
  zones,
  withCode,
}: {
  draft: ScreenDraft;
  set: (p: Partial<ScreenDraft>) => void;
  errors: Record<string, string>;
  zones: ZoneDto[];
  withCode: boolean;
}) {
  return (
    <div className={cn('grid gap-4', withCode ? 'md:grid-cols-[180px_1fr_1fr_1fr]' : 'md:grid-cols-3')}>
      {withCode && (
        <Field label="Code affiché" required error={errors.code}>
          <input
            value={draft.code}
            onChange={(e) => set({ code: e.target.value.toUpperCase() })}
            maxLength={PAIRING_CODE_LENGTH + 2}
            placeholder="ABC234"
            autoComplete="off"
            className={cn(inputClass(!!errors.code), 'font-mono text-lg tracking-[0.3em] uppercase')}
          />
        </Field>
      )}
      <Field label="Nom de l’écran" required error={errors.name}>
        <input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ex. Écran cantine 1" className={inputClass(!!errors.name)} />
      </Field>
      <Field label="Emplacement" error={errors.location}>
        <input list="screen-locations" value={draft.location} onChange={(e) => set({ location: e.target.value })} placeholder="Ex. Cantine" className={inputClass(!!errors.location)} />
        <datalist id="screen-locations">
          {SCREEN_LOCATIONS.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      </Field>
      <Field label="Zone" error={errors.zoneId} hint="Détermine le contenu affiché">
        <select value={draft.zoneId} onChange={(e) => set({ zoneId: e.target.value })} className={inputClass(!!errors.zoneId)}>
          <option value="">— Aucune zone —</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.name}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

const toBody = (d: ScreenDraft) => ({ name: d.name, location: d.location || null, zoneId: d.zoneId || null });

// --- Page -------------------------------------------------------------------------------
export function ScreensPage() {
  const user = useUser();
  const isAdmin = user.role === 'ADMIN';
  const { zones, reload: reloadZones } = useZones();
  const [screens, setScreens] = useState<ScreenDto[] | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [pair, setPair] = useState<ScreenDraft>({ code: '', name: '', location: '', zoneId: '' });
  const [pairErrors, setPairErrors] = useState<Record<string, string>>({});
  const [pairing, setPairing] = useState(false);

  const [editing, setEditing] = useState<{ id: string; draft: ScreenDraft; errors: Record<string, string> } | null>(null);

  const load = useCallback(async () => {
    try {
      setScreens(await api<ScreenDto[]>('/screens'));
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Chargement impossible' });
      setScreens([]);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS); // pour "vu il y a…" et le passage hors ligne
    return () => clearInterval(timer);
  }, [load]);
  // Mise à jour immédiate quand un écran se connecte / se déconnecte.
  useAdminEvent(ADMIN_EVENTS.screensChanged, load);

  async function onPair(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const parsed = pairScreenSchema.safeParse({ code: pair.code, ...toBody(pair) });
    if (!parsed.success) {
      setPairErrors(fieldErrors(parsed.error));
      return;
    }
    setPairErrors({});
    setPairing(true);
    try {
      const screen = await api<ScreenDto>('/screens/pair', { method: 'POST', body: parsed.data });
      setMessage({ kind: 'success', text: `« ${screen.name} » est associé : il affiche maintenant le contenu${screen.zone ? ` de la zone ${screen.zone.name}` : ''}.` });
      setPair({ code: '', name: '', location: '', zoneId: pair.zoneId });
      await Promise.all([load(), reloadZones()]);
    } catch (err) {
      if (err instanceof ApiError) {
        setPairErrors(err.fields);
        setMessage({ kind: 'error', text: err.message });
      }
    } finally {
      setPairing(false);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    try {
      await api(`/screens/${editing.id}`, { method: 'PUT', body: toBody(editing.draft) });
      setEditing(null);
      setMessage({ kind: 'success', text: 'Écran modifié : il se met à jour immédiatement.' });
      await Promise.all([load(), reloadZones()]);
    } catch (err) {
      if (err instanceof ApiError) setEditing({ ...editing, errors: err.fields });
    }
  }

  async function remove(s: ScreenDto) {
    if (!window.confirm(`Retirer « ${s.name} » ? L’écran n’affichera plus de contenu et montrera un nouveau code d’appairage.`)) return;
    try {
      await api(`/screens/${s.id}`, { method: 'DELETE' });
      setMessage({ kind: 'success', text: `« ${s.name} » a été retiré.` });
      await Promise.all([load(), reloadZones()]);
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Retrait impossible' });
    }
  }

  const online = screens?.filter((s) => s.online).length ?? 0;
  const offline = (screens?.length ?? 0) - online;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Écrans et zones</h1>
          <p className="text-sm text-slate-500">Chaque écran affiche le contenu « tous les écrans » et celui de sa zone.</p>
        </div>
        <div className="flex gap-2">
          <Badge className="bg-emerald-100 px-3 py-1 text-sm text-emerald-800">
            <Wifi className="size-4" /> {online} en ligne
          </Badge>
          <Badge className={cn('px-3 py-1 text-sm', offline ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500')}>
            <WifiOff className="size-4" /> {offline} hors ligne
          </Badge>
        </div>
      </div>

      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {isAdmin && (
        <Card title={<span className="flex items-center gap-2"><Link2 className="size-4" /> Associer un écran</span>}>
          <form onSubmit={onPair} noValidate className="space-y-4">
            <p className="text-sm text-slate-600">
              Ouvrez l’adresse du lecteur (<code className="rounded bg-slate-100 px-1">/player/</code>) sur le mini PC : un code de {PAIRING_CODE_LENGTH} caractères
              s’affiche. Saisissez-le ici.
            </p>
            <ScreenFields draft={pair} set={(p) => setPair((d) => ({ ...d, ...p }))} errors={pairErrors} zones={zones ?? []} withCode />
            <Button type="submit" loading={pairing}>
              <Link2 className="size-4" /> Associer
            </Button>
          </form>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card title="Écrans">
          {screens === null ? (
            <Spinner />
          ) : screens.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              <MonitorSmartphone className="mx-auto size-10 text-slate-300" />
              <p className="mt-2">Aucun écran associé pour l’instant.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {screens.map((s) =>
                editing?.id === s.id ? (
                  <li key={s.id} className="space-y-3 py-4">
                    <ScreenFields
                      draft={editing.draft}
                      set={(p) => setEditing({ ...editing, draft: { ...editing.draft, ...p } })}
                      errors={editing.errors}
                      zones={zones ?? []}
                      withCode={false}
                    />
                    <div className="flex gap-2">
                      <Button onClick={() => void saveEdit()}>Enregistrer</Button>
                      <Button variant="ghost" onClick={() => setEditing(null)}>
                        Annuler
                      </Button>
                    </div>
                  </li>
                ) : (
                  <li key={s.id} className="flex flex-wrap items-center gap-4 py-3">
                    <span className="relative flex size-3 shrink-0" title={s.online ? 'En ligne' : 'Hors ligne'}>
                      {s.online && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
                      <span className={cn('relative inline-flex size-3 rounded-full', s.online ? 'bg-emerald-500' : 'bg-red-500')} />
                    </span>
                    <div className="min-w-48 flex-1">
                      <div className="font-semibold text-slate-800">{s.name}</div>
                      <div className="text-xs text-slate-500">
                        {[s.location, s.zone ? `zone ${s.zone.name}` : 'sans zone'].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <div className="w-44 text-xs">
                      <div className={cn('font-semibold', s.online ? 'text-emerald-700' : 'text-red-600')}>{s.online ? 'En ligne' : 'Hors ligne'}</div>
                      <div className="text-slate-500">Dernier signal : {ago(s.lastSeenAt)}</div>
                    </div>
                    <div className="hidden w-36 text-xs text-slate-500 2xl:block">
                      <div>{s.resolution ?? '–'}</div>
                      <div>
                        {s.ipAddress ?? '–'} {s.appVersion && `· v${s.appVersion}`}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <a href={previewUrl(s.zone?.id ?? 'none')} target="_blank" rel="noreferrer" title="Prévisualiser le contenu de cet écran" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                        <Eye className="size-4" />
                      </a>
                      {isAdmin && (
                        <>
                          <Button
                            variant="ghost"
                            className="px-2.5"
                            title="Modifier"
                            onClick={() =>
                              setEditing({ id: s.id, errors: {}, draft: { code: '', name: s.name, location: s.location ?? '', zoneId: s.zone?.id ?? '' } })
                            }
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" title="Retirer" onClick={() => void remove(s)}>
                            <Trash2 className="size-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </li>
                ),
              )}
            </ul>
          )}
        </Card>

        <ZonesCard zones={zones} isAdmin={isAdmin} onChanged={() => void Promise.all([reloadZones(), load()])} onMessage={setMessage} />
      </div>
    </div>
  );
}

// --- Zones ---------------------------------------------------------------------------------
function ZonesCard({
  zones,
  isAdmin,
  onChanged,
  onMessage,
}: {
  zones: ZoneDto[] | null;
  isAdmin: boolean;
  onChanged: () => void;
  onMessage: (m: { kind: 'success' | 'error'; text: string }) => void;
}) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    const parsed = zoneSchema.safeParse({ name });
    if (!parsed.success) return setError(fieldErrors(parsed.error).name ?? 'Nom invalide');
    try {
      await api('/zones', { method: 'POST', body: parsed.data });
      setName('');
      setError(null);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? (err.fields.name ?? err.message) : 'Création impossible');
    }
  }

  async function rename() {
    if (!editing) return;
    try {
      await api(`/zones/${editing.id}`, { method: 'PUT', body: { name: editing.name } });
      setEditing(null);
      onChanged();
    } catch (err) {
      onMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Modification impossible' });
    }
  }

  async function remove(z: ZoneDto) {
    const warning = z.screenCount ? ` Ses ${z.screenCount} écran(s) n’auront plus de zone.` : '';
    if (!window.confirm(`Supprimer la zone « ${z.name} » ?${warning}`)) return;
    try {
      const { orphanContents } = await api<{ orphanContents: number }>(`/zones/${z.id}`, { method: 'DELETE' });
      onMessage({
        kind: orphanContents ? 'error' : 'success',
        text: orphanContents
          ? `Zone supprimée. Attention : ${orphanContents} contenu(x) ne visai(en)t que cette zone et ne sont plus diffusés nulle part.`
          : `Zone « ${z.name} » supprimée.`,
      });
      onChanged();
    } catch (err) {
      onMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Suppression impossible' });
    }
  }

  return (
    <Card title="Zones">
      {zones === null ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-slate-100">
          {zones.map((z) => (
            <li key={z.id} className="flex items-center gap-2 py-2">
              {editing?.id === z.id ? (
                <>
                  <input autoFocus value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputClass()} />
                  <Button className="px-3" onClick={() => void rename()}>
                    OK
                  </Button>
                </>
              ) : (
                <>
                  <div className="flex-1">
                    <div className="font-medium text-slate-800">{z.name}</div>
                    <div className="text-xs text-slate-500">{z.screenCount} écran(s)</div>
                  </div>
                  <a href={previewUrl(z.id)} target="_blank" rel="noreferrer" title="Prévisualiser cette zone" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                    <Eye className="size-4" />
                  </a>
                  {isAdmin && (
                    <>
                      <button type="button" title="Renommer" onClick={() => setEditing({ id: z.id, name: z.name })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                        <Pencil className="size-4" />
                      </button>
                      <button type="button" title="Supprimer" onClick={() => void remove(z)} className="rounded-lg p-2 text-red-500 hover:bg-red-50">
                        <Trash2 className="size-4" />
                      </button>
                    </>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {isAdmin && (
        <form onSubmit={add} className="mt-4 flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle zone" className={inputClass(!!error)} />
          <Button type="submit" className="shrink-0 px-3" title="Ajouter la zone">
            <Plus className="size-4" />
          </Button>
        </form>
      )}
      {error && <p className="mt-1 text-xs font-medium text-red-600">{error}</p>}
      <a href={previewUrl('all')} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-sm text-brand hover:underline">
        <Eye className="size-4" /> Prévisualiser tout le contenu
      </a>
    </Card>
  );
}
