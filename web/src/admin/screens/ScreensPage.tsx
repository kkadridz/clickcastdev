/**
 * Écrans et zones : appairage par code, supervision en direct (en ligne /
 * en veille / hors ligne), modification, retrait, gestion des zones et de
 * leur planning de veille, prévisualisation.
 * Les modifications sont réservées à l'Administrateur.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Eye, Link2, MonitorSmartphone, Moon, Pencil, Plus, Trash2, Wifi, WifiOff } from 'lucide-react';
import {
  ADMIN_EVENTS,
  fieldErrors,
  pairScreenSchema,
  PAIRING_CODE_LENGTH,
  SCREEN_LOCATIONS,
  zoneSchema,
  type ScreenDto,
  type SleepScheduleDto,
  type ZoneDto,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useAccess } from '../auth';
import { useOrg } from '../org';
import { useT } from '../i18n';
import { useAdminEvent, useZones } from '../realtime';
import { Alert, Badge, Button, Card, Field, Spinner, inputClass } from '../ui';
import { AllowedNetworksCard } from './AllowedNetworksCard';

const REFRESH_MS = 20_000;

/** Aperçu : zone précise, "none" (écran sans zone) ou "all" (tout le contenu) de l'entité. */
const previewUrl = (orgId: string, zone: string) => `/player/?preview=${encodeURIComponent(zone)}&org=${orgId}&pending=1`;

function useSchedules() {
  const [schedules, setSchedules] = useState<SleepScheduleDto[]>([]);
  useEffect(() => {
    api<SleepScheduleDto[]>('/schedules').then(setSchedules).catch(() => undefined);
  }, []);
  return schedules;
}

// --- Formulaire écran (appairage ou modification) ------------------------------------
interface ScreenDraft {
  code: string;
  name: string;
  location: string;
  zoneId: string;
  sleepScheduleId: string;
}

function ScreenFields({
  draft,
  set,
  errors,
  zones,
  schedules,
  withCode,
}: {
  draft: ScreenDraft;
  set: (p: Partial<ScreenDraft>) => void;
  errors: Record<string, string>;
  zones: ZoneDto[];
  schedules: SleepScheduleDto[];
  withCode: boolean;
}) {
  const { t } = useT();
  return (
    <div className={cn('grid gap-4', withCode ? 'md:grid-cols-[170px_1fr_1fr_1fr_1fr]' : 'md:grid-cols-4')}>
      {withCode && (
        <Field label={t('Code affiché')} required error={errors.code}>
          <input
            value={draft.code}
            onChange={(e) => set({ code: e.target.value.toUpperCase() })}
            maxLength={PAIRING_CODE_LENGTH + 2}
            placeholder="ABC234"
            autoComplete="off"
            dir="ltr"
            className={cn(inputClass(!!errors.code), 'font-mono text-lg tracking-[0.3em] uppercase')}
          />
        </Field>
      )}
      <Field label={t('Nom de l’écran')} required error={errors.name}>
        <input value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('Ex. Écran cantine 1')} className={inputClass(!!errors.name)} />
      </Field>
      <Field label={t('Emplacement')} error={errors.location}>
        <input list="screen-locations" value={draft.location} onChange={(e) => set({ location: e.target.value })} placeholder={t('Ex. Cantine')} className={inputClass(!!errors.location)} />
        <datalist id="screen-locations">
          {SCREEN_LOCATIONS.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
      </Field>
      <Field label={t('Zone')} error={errors.zoneId} hint={t('Détermine le contenu affiché')}>
        <select value={draft.zoneId} onChange={(e) => set({ zoneId: e.target.value })} className={inputClass(!!errors.zoneId)}>
          <option value="">{t('— Aucune zone —')}</option>
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('Mise en veille')} error={errors.sleepScheduleId} hint={t('Sinon : planning de la zone')}>
        <select value={draft.sleepScheduleId} onChange={(e) => set({ sleepScheduleId: e.target.value })} className={inputClass(!!errors.sleepScheduleId)}>
          <option value="">{t('— Selon la zone —')}</option>
          {schedules.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

const toBody = (d: ScreenDraft) => ({ name: d.name, location: d.location || null, zoneId: d.zoneId || null, sleepScheduleId: d.sleepScheduleId || null });
const emptyDraft = (zoneId = ''): ScreenDraft => ({ code: '', name: '', location: '', zoneId, sleepScheduleId: '' });

// --- Page -------------------------------------------------------------------------------
export function ScreensPage() {
  const { t, locale } = useT();
  const { org, can } = useOrg();
  const access = useAccess();
  const canManage = can('screens.manage');
  const canZones = access.canWholeOrg('zones.manage', org.id);
  const { zones, reload: reloadZones } = useZones();
  const schedules = useSchedules();
  const [screens, setScreens] = useState<ScreenDto[] | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [pair, setPair] = useState<ScreenDraft>(emptyDraft());
  const [pairErrors, setPairErrors] = useState<Record<string, string>>({});
  const [pairing, setPairing] = useState(false);
  const [editing, setEditing] = useState<{ id: string; draft: ScreenDraft; errors: Record<string, string> } | null>(null);

  /** "il y a 3 min" dans la langue de l'interface. */
  const ago = (iso: string | null) => {
    if (!iso) return t('jamais');
    const sec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
    if (sec < 60) return t('à l’instant');
    if (sec < 3600) return rtf.format(-Math.round(sec / 60), 'minute');
    if (sec < 86400) return rtf.format(-Math.round(sec / 3600), 'hour');
    return rtf.format(-Math.round(sec / 86400), 'day');
  };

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
  // Mise à jour immédiate quand un écran se connecte, se déconnecte ou se met en veille.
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
      setMessage({
        kind: 'success',
        text: screen.zone
          ? t('« {name} » est associé : il affiche maintenant le contenu de la zone {zone}.', { name: screen.name, zone: screen.zone.name })
          : t('« {name} » est associé : il affiche maintenant le contenu « tous les écrans ».', { name: screen.name }),
      });
      setPair(emptyDraft(pair.zoneId));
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
      setMessage({ kind: 'success', text: t('Écran modifié : il se met à jour immédiatement.') });
      await Promise.all([load(), reloadZones()]);
    } catch (err) {
      if (err instanceof ApiError) setEditing({ ...editing, errors: err.fields });
    }
  }

  async function remove(s: ScreenDto) {
    if (!window.confirm(t('Retirer « {name} » ? L’écran n’affichera plus de contenu et montrera un nouveau code d’appairage.', { name: s.name }))) return;
    try {
      await api(`/screens/${s.id}`, { method: 'DELETE' });
      setMessage({ kind: 'success', text: t('« {name} » a été retiré.', { name: s.name }) });
      await Promise.all([load(), reloadZones()]);
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Retrait impossible' });
    }
  }

  const online = screens?.filter((s) => s.online).length ?? 0;
  const offline = (screens?.length ?? 0) - online;
  const sleeping = screens?.filter((s) => s.online && s.sleeping).length ?? 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t('Écrans et zones')}</h1>
          <p className="text-sm text-slate-500">{t('Chaque écran affiche le contenu « tous les écrans » et celui de sa zone.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge className="bg-emerald-100 px-3 py-1 text-sm text-emerald-800">
            <Wifi className="size-4" /> {t('{n} en ligne', { n: online })}
          </Badge>
          {sleeping > 0 && (
            <Badge className="bg-indigo-100 px-3 py-1 text-sm text-indigo-800">
              <Moon className="size-4" /> {t('{n} en veille', { n: sleeping })}
            </Badge>
          )}
          <Badge className={cn('px-3 py-1 text-sm', offline ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-500')}>
            <WifiOff className="size-4" /> {t('{n} hors ligne', { n: offline })}
          </Badge>
        </div>
      </div>

      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {canManage && (
        <Card
          title={
            <span className="flex items-center gap-2">
              <Link2 className="size-4" /> {t('Associer un écran')}
            </span>
          }
        >
          <form onSubmit={onPair} noValidate className="space-y-4">
            <p className="text-sm text-slate-600">
              {t('Ouvrez l’adresse du lecteur (/player/) sur le mini PC : un code de {n} caractères s’affiche. Saisissez-le ici.', { n: PAIRING_CODE_LENGTH })}
            </p>
            <ScreenFields draft={pair} set={(p) => setPair((d) => ({ ...d, ...p }))} errors={pairErrors} zones={zones ?? []} schedules={schedules} withCode />
            <Button type="submit" loading={pairing}>
              <Link2 className="size-4" /> {t('Associer')}
            </Button>
          </form>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card title={t('Écrans')}>
          {screens === null ? (
            <Spinner />
          ) : screens.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              <MonitorSmartphone className="mx-auto size-10 text-slate-300" />
              <p className="mt-2">{t('Aucun écran associé pour l’instant.')}</p>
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
                      schedules={schedules}
                      withCode={false}
                    />
                    <div className="flex gap-2">
                      <Button onClick={() => void saveEdit()}>{t('Enregistrer')}</Button>
                      <Button variant="ghost" onClick={() => setEditing(null)}>
                        {t('Annuler')}
                      </Button>
                    </div>
                  </li>
                ) : (
                  <li key={s.id} className="flex flex-wrap items-center gap-4 py-3">
                    <span className="relative flex size-3 shrink-0" title={s.online ? t('En ligne') : t('Hors ligne')}>
                      {s.online && !s.sleeping && <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
                      <span className={cn('relative inline-flex size-3 rounded-full', !s.online ? 'bg-red-500' : s.sleeping ? 'bg-indigo-500' : 'bg-emerald-500')} />
                    </span>
                    <div className="min-w-48 flex-1">
                      <div className="font-semibold text-slate-800">{s.name}</div>
                      <div className="text-xs text-slate-500">
                        {[s.location, s.zone ? t('zone {name}', { name: s.zone.name }) : t('sans zone'), s.sleepSchedule && `${t('veille')} : ${s.sleepSchedule.name}`]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <div className="w-44 text-xs">
                      <div className={cn('font-semibold', !s.online ? 'text-red-600' : s.sleeping ? 'text-indigo-700' : 'text-emerald-700')}>
                        {!s.online ? t('Hors ligne') : s.sleeping ? t('En veille (planning)') : t('En ligne')}
                      </div>
                      <div className="text-slate-500">
                        {t('Dernier signal :')} {ago(s.lastSeenAt)}
                      </div>
                    </div>
                    <div className="hidden w-36 text-xs text-slate-500 2xl:block" dir="ltr">
                      <div>{s.resolution ?? '–'}</div>
                      <div>
                        {s.ipAddress ?? '–'} {s.appVersion && `· v${s.appVersion}`}
                      </div>
                    </div>
                    <div className="flex gap-1">
                      <a href={previewUrl(org.id, s.zone?.id ?? 'none')} target="_blank" rel="noreferrer" title={t('Prévisualiser le contenu de cet écran')} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                        <Eye className="size-4" />
                      </a>
                      {canManage && (
                        <>
                          <Button
                            variant="ghost"
                            className="px-2.5"
                            title={t('Modifier')}
                            onClick={() =>
                              setEditing({
                                id: s.id,
                                errors: {},
                                draft: { code: '', name: s.name, location: s.location ?? '', zoneId: s.zone?.id ?? '', sleepScheduleId: s.sleepSchedule?.id ?? '' },
                              })
                            }
                          >
                            <Pencil className="size-4" />
                          </Button>
                          <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" title={t('Retirer')} onClick={() => void remove(s)}>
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

        <ZonesCard zones={zones} schedules={schedules} canManage={canZones} onChanged={() => void Promise.all([reloadZones(), load()])} onMessage={setMessage} />
      </div>

      {/* Adresses IP autorisées à ajouter un écran (gestion réservée aux administrateurs de toutes les entités) */}
      {access.canGlobally('screens.manage') && <AllowedNetworksCard />}
    </div>
  );
}

// --- Zones ---------------------------------------------------------------------------------
function ZonesCard({
  zones,
  schedules,
  canManage,
  onChanged,
  onMessage,
}: {
  zones: ZoneDto[] | null;
  schedules: SleepScheduleDto[];
  canManage: boolean;
  onChanged: () => void;
  onMessage: (m: { kind: 'success' | 'error'; text: string }) => void;
}) {
  const { t } = useT();
  const { org } = useOrg();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);

  /** Les modifications de zone envoient toujours la zone complète (nom + planning). */
  const save = (z: ZoneDto, patch: { name?: string; sleepScheduleId?: string | null }) =>
    api(`/zones/${z.id}`, {
      method: 'PUT',
      body: { name: patch.name ?? z.name, description: z.description, sleepScheduleId: 'sleepScheduleId' in patch ? patch.sleepScheduleId : (z.sleepSchedule?.id ?? null) },
    });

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

  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      onChanged();
    } catch (err) {
      onMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Modification impossible' });
    }
  }

  async function remove(z: ZoneDto) {
    const warning = z.screenCount ? ` ${t('Ses {n} écran(s) n’auront plus de zone.', { n: z.screenCount })}` : '';
    if (!window.confirm(`${t('Supprimer la zone « {name} » ?', { name: z.name })}${warning}`)) return;
    try {
      const { orphanContents } = await api<{ orphanContents: number }>(`/zones/${z.id}`, { method: 'DELETE' });
      onMessage({
        kind: orphanContents ? 'error' : 'success',
        text: orphanContents
          ? t('Zone supprimée. Attention : {n} contenu(s) ne visai(en)t que cette zone et ne sont plus diffusés nulle part.', { n: orphanContents })
          : t('Zone « {name} » supprimée.', { name: z.name }),
      });
      onChanged();
    } catch (err) {
      onMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Suppression impossible' });
    }
  }

  return (
    <Card title={t('Zones')}>
      {zones === null ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-slate-100">
          {zones.map((z) => (
            <li key={z.id} className="py-2">
              <div className="flex items-center gap-2">
                {editing?.id === z.id ? (
                  <>
                    <input autoFocus value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className={inputClass()} />
                    <Button
                      className="px-3"
                      onClick={() =>
                        void run(async () => {
                          await save(z, { name: editing.name });
                          setEditing(null);
                        })
                      }
                    >
                      OK
                    </Button>
                  </>
                ) : (
                  <>
                    <div className="flex-1">
                      <div className="font-medium text-slate-800">{z.name}</div>
                      <div className="text-xs text-slate-500">{t('{n} écran(s)', { n: z.screenCount })}</div>
                    </div>
                    <a href={previewUrl(org.id, z.id)} target="_blank" rel="noreferrer" title={t('Prévisualiser cette zone')} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                      <Eye className="size-4" />
                    </a>
                    {canManage && (
                      <>
                        <button type="button" title={t('Renommer')} onClick={() => setEditing({ id: z.id, name: z.name })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
                          <Pencil className="size-4" />
                        </button>
                        <button type="button" title={t('Supprimer')} onClick={() => void remove(z)} className="rounded-lg p-2 text-red-500 hover:bg-red-50">
                          <Trash2 className="size-4" />
                        </button>
                      </>
                    )}
                  </>
                )}
              </div>
              {/* Planning de veille de la zone */}
              <label className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                <Moon className="size-3.5 shrink-0" />
                <select
                  disabled={!canManage}
                  value={z.sleepSchedule?.id ?? ''}
                  onChange={(e) => void run(() => save(z, { sleepScheduleId: e.target.value || null }))}
                  className="min-w-0 flex-1 rounded border border-slate-200 bg-white px-1.5 py-1 text-xs disabled:bg-transparent"
                  aria-label={t('Planning de veille de la zone {name}', { name: z.name })}
                >
                  <option value="">{t('Toujours allumé')}</option>
                  {schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            </li>
          ))}
        </ul>
      )}
      {canManage && (
        <form onSubmit={add} className="mt-4 flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Nouvelle zone')} className={inputClass(!!error)} />
          <Button type="submit" className="shrink-0 px-3" title={t('Ajouter la zone')}>
            <Plus className="size-4" />
          </Button>
        </form>
      )}
      {error && <p className="mt-1 text-xs font-medium text-red-600">{t(error)}</p>}
      <a href={previewUrl(org.id, 'all')} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-sm text-brand hover:underline">
        <Eye className="size-4" /> {t('Prévisualiser tout le contenu')}
      </a>
    </Card>
  );
}
