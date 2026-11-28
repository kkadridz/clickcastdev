/**
 * Écrans et zones : appairage par code, supervision en direct (en ligne /
 * en veille / hors ligne), modification, retrait, gestion des lieux
 * (areas, zones, emplacements exacts) et du planning de veille des zones, prévisualisation.
 * Les modifications sont réservées à l'Administrateur.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Eye, Keyboard, Link2, ListVideo, MonitorSmartphone, Moon, Pencil, Plus, Sparkles, Trash2, Wifi, WifiOff } from 'lucide-react';
import {
  ADMIN_EVENTS,
  fieldErrors,
  LOGO_MODE_KEY,
  pairScreenSchema,
  PAIRING_CODE_LENGTH,
  type ScreenDto,
  type SleepScheduleDto,
  type PlacesDto,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useAccess } from '../auth';
import { useOrg } from '../org';
import { useT } from '../i18n';
import { usePlaces, useAdminEvent } from '../realtime';
import { Alert, Badge, Button, Card, Field, Spinner, inputClass } from '../ui';
import { AllowedNetworksCard } from './AllowedNetworksCard';
import { PlacesCard, previewUrl } from './PlacesCard';
import { ScreenContentsDialog } from './ScreenContentsDialog';

const REFRESH_MS = 20_000;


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
  zoneId: string;
  /** Emplacement exact dans la zone */
  locationId: string;
  sleepScheduleId: string;
}

function ScreenFields({
  draft,
  set,
  errors,
  places,
  schedules,
  withCode,
}: {
  draft: ScreenDraft;
  set: (p: Partial<ScreenDraft>) => void;
  errors: Record<string, string>;
  places: PlacesDto | null;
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
      <Field label={t('Zone')} error={errors.zoneId} hint={t('Area › zone : détermine le contenu affiché')}>
        {/* Changer de zone efface l'emplacement exact (il appartient à une zone). */}
        <select value={draft.zoneId} onChange={(e) => set({ zoneId: e.target.value, locationId: '' })} className={inputClass(!!errors.zoneId)}>
          <option value="">{t('— Aucune zone —')}</option>
          {(places?.areas ?? []).map((a) => (
            <optgroup key={a.id} label={a.name}>
              {(places?.zones ?? [])
                .filter((z) => z.areaId === a.id)
                .map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label={t('Emplacement exact')} error={errors.locationId} hint={draft.zoneId ? undefined : t('Choisissez d’abord la zone')}>
        <select value={draft.locationId} disabled={!draft.zoneId} onChange={(e) => set({ locationId: e.target.value })} className={inputClass(!!errors.locationId)}>
          <option value="">{t('— Aucun emplacement précis —')}</option>
          {(places?.locations ?? [])
            .filter((l) => l.zoneId === draft.zoneId)
            .map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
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

const toBody = (d: ScreenDraft) => ({ name: d.name, zoneId: d.zoneId || null, locationId: d.locationId || null, sleepScheduleId: d.sleepScheduleId || null });
const emptyDraft = (zoneId = ''): ScreenDraft => ({ code: '', name: '', zoneId, locationId: '', sleepScheduleId: '' });

// --- Page -------------------------------------------------------------------------------
export function ScreensPage() {
  const { t, locale } = useT();
  const { org, can } = useOrg();
  const access = useAccess();
  const canManage = can('screens.manage');
  const canZones = access.canWholeOrg('zones.manage', org.id);
  const { places, setPlaces, reload: reloadZones } = usePlaces();
  const schedules = useSchedules();
  const [screens, setScreens] = useState<ScreenDto[] | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [pair, setPair] = useState<ScreenDraft>(emptyDraft());
  const [pairErrors, setPairErrors] = useState<Record<string, string>>({});
  const [pairing, setPairing] = useState(false);
  const [editing, setEditing] = useState<{ id: string; draft: ScreenDraft; errors: Record<string, string> } | null>(null);
  /** Écran dont on affiche les contenus (fenêtre « Contenus de l’écran »). */
  const [contentsOf, setContentsOf] = useState<ScreenDto | null>(null);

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
          <p className="text-sm text-slate-500">{t('Chaque écran affiche le contenu « tous les écrans » et celui de son area, de sa zone et de son emplacement exact.')}</p>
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
            <ScreenFields draft={pair} set={(p) => setPair((d) => ({ ...d, ...p }))} errors={pairErrors} places={places} schedules={schedules} withCode />
            <Button type="submit" loading={pairing}>
              <Link2 className="size-4" /> {t('Associer')}
            </Button>
          </form>
        </Card>
      )}

      <div className="grid gap-6">
        <Card title={t('Écrans')}>
          {/* Touche « logo seul » du clavier branché sur l'écran */}
          <div className="mb-4 flex items-start gap-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <kbd className="flex size-12 shrink-0 items-center justify-center rounded-lg border-2 border-b-4 border-amber-300 bg-white text-xl font-black text-amber-900 shadow-sm">
              {LOGO_MODE_KEY}
            </kbd>
            <div>
              <div className="flex items-center gap-2 font-semibold">
                <Keyboard className="size-4" /> {t('Afficher uniquement le logo Baladna')}
              </div>
              <p className="mt-1">
                {t('Sur le clavier branché à l’écran (mini PC), appuyez sur la touche {key} : l’écran n’affiche plus que le logo Baladna avec un effet d’éclairage. Appuyez de nouveau sur {key} pour revenir à l’affichage normal.', { key: LOGO_MODE_KEY })}
              </p>
              <p className="mt-1 text-amber-800/80">
                {t('Le choix est gardé même après un redémarrage. Une alerte urgente reste toujours prioritaire. Les écrans concernés sont signalés ci-dessous.')}
              </p>
            </div>
          </div>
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
                      places={places}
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
                        {[
                          s.zone ? [s.area?.name, s.zone.name, s.location?.name].filter(Boolean).join(' › ') : t('sans zone'),
                          s.sleepSchedule && `${t('veille')} : ${s.sleepSchedule.name}`,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <div className="w-44 text-xs">
                      <div className={cn('font-semibold', !s.online ? 'text-red-600' : s.sleeping ? 'text-indigo-700' : 'text-emerald-700')}>
                        {!s.online ? t('Hors ligne') : s.sleeping ? t('En veille (planning)') : t('En ligne')}
                      </div>
                      {s.online && s.logoMode && (
                        <div className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800" title={t('Touche {key} du clavier de l’écran', { key: LOGO_MODE_KEY })}>
                          <Sparkles className="size-3" /> {t('Logo seul affiché (touche {key})', { key: LOGO_MODE_KEY })}
                        </div>
                      )}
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
                      <Button variant="secondary" className="px-3" onClick={() => setContentsOf(s)} title={t('Voir et choisir les contenus affichés sur cet écran')}>
                        <ListVideo className="size-4" /> {t('Contenus')}
                      </Button>
                      <a href={previewUrl(org.id, `screen:${s.id}`)} target="_blank" rel="noreferrer" title={t('Prévisualiser le contenu de cet écran')} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100">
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
                                draft: { code: '', name: s.name, zoneId: s.zone?.id ?? '', locationId: s.location?.id ?? '', sleepScheduleId: s.sleepSchedule?.id ?? '' },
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

      </div>

      <PlacesCard
        places={places}
        schedules={schedules}
        canManage={canZones}
        onPlaces={(p) => {
          setPlaces(p);
          void load();
        }}
        onChanged={() => void Promise.all([reloadZones(), load()])}
        onMessage={setMessage}
      />

      {contentsOf && <ScreenContentsDialog screen={contentsOf} onClose={() => setContentsOf(null)} />}

      {/* Adresses IP autorisées à ajouter un écran (gestion réservée aux administrateurs de toutes les entités) */}
      {access.canGlobally('screens.networks') && <AllowedNetworksCard />}
    </div>
  );
}
