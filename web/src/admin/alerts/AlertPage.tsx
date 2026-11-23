/**
 * Alerte urgente : demande / déclenchement sur toute l'entité (par défaut) ou
 * sur certaines zones, validation par un Publisher, son répété sur les écrans,
 * retrait, historique.
 *
 * Validation : un utilisateur sans le privilège « Valider » (ex. Editor) envoie
 * une demande ; elle n'est affichée qu'après validation par un Publisher / Admin.
 * Un valideur déclenche directement l'alerte.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BellRing, Check, Clock, Info, MapPin, Play, ShieldCheck, Siren, Square, TriangleAlert, Volume2, VolumeX, X } from 'lucide-react';
import {
  ADMIN_EVENTS,
  ALERT_LEVEL_LABELS,
  ALERT_LEVELS,
  ALERT_SOUND_LABELS,
  ALERT_SOUNDS,
  ALERT_STATUS_LABELS,
  alertSchema,
  fieldErrors,
  type AlertDto,
  type AlertLevel,
  type AlertSound,
  type AlertStatus,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { AlertOverlay } from '../../slides/AlertOverlay';
import { AlertSoundPlayer } from '../../slides/alertSounds';
import { cn } from '../../slides/parts';
import { useAccess } from '../auth';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { useActiveAlerts, useAdminEvent, useZones } from '../realtime';
import { Alert, Button, Card, Field, inputClass } from '../ui';

const LEVEL_STYLE: Record<AlertLevel, { icon: typeof Siren; color: string }> = {
  EVACUATION: { icon: Siren, color: '#dc2626' },
  SAFETY: { icon: TriangleAlert, color: '#ea580c' },
  INFO: { icon: Info, color: '#2563eb' },
};

/** Description courte de chaque son (aide au choix). */
const SOUND_HINTS: Record<AlertSound, string> = {
  EVACUATION: 'Sirène montante, très forte et rapide',
  SAFETY: 'Deux tons aigu / grave, type alarme',
  INFO: 'Carillon de trois notes, plus doux, répété régulièrement',
};

const STATUS_STYLE: Record<AlertStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  ACTIVE: 'bg-red-600 text-white',
  CLEARED: 'bg-slate-100 text-slate-600',
  REJECTED: 'bg-slate-200 text-slate-700 line-through',
};

/** Modèles prêts à l'emploi (modifiables avant envoi, traduits dans la langue de l'interface). */
const PRESETS: Array<{ label: string; level: AlertLevel; title: string; message: string }> = [
  {
    label: 'Évacuation',
    level: 'EVACUATION',
    title: 'Évacuation immédiate',
    message: 'Quittez les locaux par la sortie de secours la plus proche et rejoignez le point de rassemblement. Ne prenez pas les ascenseurs.',
  },
  { label: 'Incident sécurité', level: 'SAFETY', title: 'Incident en cours', message: 'Éloignez-vous de la zone concernée et suivez les consignes de votre responsable.' },
  { label: 'Information urgente', level: 'INFO', title: 'Information importante', message: '' },
];

/** Aperçu 1920x1080 réduit à la largeur disponible. */
function ScreenPreview({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const obs = new ResizeObserver(() => setScale(box.clientWidth / 1920));
    obs.observe(box);
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={ref} className="relative w-full overflow-hidden rounded-lg bg-black" style={{ aspectRatio: '16 / 9' }}>
      <div className="absolute top-0 left-0 origin-top-left" style={{ width: 1920, height: 1080, transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}

/** Écoute d'un son dans le back-office (un cycle ; un seul son à la fois). */
function useSoundPreview() {
  const player = useRef<AlertSoundPlayer | null>(null);
  const [playing, setPlaying] = useState<AlertSound | null>(null);
  useEffect(() => {
    player.current = new AlertSoundPlayer();
    return () => player.current?.dispose();
  }, []);
  const toggle = (sound: AlertSound) => {
    if (playing === sound) {
      player.current?.stop();
      setPlaying(null);
      return;
    }
    setPlaying(sound);
    player.current?.play(sound, { loop: false, onEnd: () => setPlaying(null) });
  };
  return { playing, toggle };
}

/** Alertes en attente de validation (celles que l'utilisateur peut traiter), en direct. */
function usePendingAlerts() {
  const [pending, setPending] = useState<AlertDto[]>([]);
  const reload = useCallback(() => {
    api<AlertDto[]>('/alerts/pending')
      .then(setPending)
      .catch(() => setPending([]));
  }, []);
  useEffect(reload, [reload]);
  useAdminEvent(ADMIN_EVENTS.alert, reload);
  return { pending, reload };
}

interface FormState {
  level: AlertLevel;
  title: string;
  message: string;
  zoneIds: string[];
  soundOn: boolean;
  sound: AlertSound;
}

export function AlertPage() {
  const { t, fmtDate } = useT();
  const { org, can } = useOrg();
  const access = useAccess();
  const fmt = (iso: string) => fmtDate(iso, { dateStyle: 'short', timeStyle: 'short' });
  const { alerts: active, reload } = useActiveAlerts();
  const { pending, reload: reloadPending } = usePendingAlerts();
  const { zones } = useZones();
  const { playing, toggle: toggleSound } = useSoundPreview();
  const [history, setHistory] = useState<AlertDto[]>([]);
  // Son activé par défaut, assorti au niveau choisi.
  const [form, setForm] = useState<FormState>({ level: 'EVACUATION', title: '', message: '', zoneIds: [], soundOn: true, sound: 'EVACUATION' });
  const [wholeOrg, setWholeOrg] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState<{ id: string; reason: string } | null>(null);

  // Zones où l'utilisateur peut déclencher une alerte.
  const scope = access.zoneScope('alerts.trigger', org.id);
  const canWhole = scope === 'ALL';
  const myZones = (zones ?? []).filter((z) => scope === 'ALL' || (Array.isArray(scope) && scope.includes(z.id)));
  const zoneName = (id: string) => zones?.find((z) => z.id === id)?.name ?? '?';
  const target = (a: AlertDto) => (a.zoneIds.length ? a.zoneIds.map(zoneName).join(', ') : t('Toute l’entité'));

  // L'alerte préparée sera-t-elle diffusée directement (valideur) ou soumise à validation ?
  const approveScope = access.zoneScope('alerts.approve', org.id);
  const targetZones = wholeOrg ? [] : form.zoneIds;
  const direct = approveScope === 'ALL' || (Array.isArray(approveScope) && targetZones.length > 0 && targetZones.every((z) => approveScope.includes(z)));

  const loadHistory = () => api<AlertDto[]>('/alerts').then(setHistory).catch(() => undefined);
  useEffect(() => void loadHistory(), [active, pending]);
  useEffect(() => {
    if (!canWhole) setWholeOrg(false);
  }, [canWhole]);

  const setLevel = (level: AlertLevel) => setForm((f) => ({ ...f, level, sound: level }));

  async function trigger() {
    const body = { level: form.level, title: form.title, message: form.message, zoneIds: targetZones, sound: form.soundOn ? form.sound : null };
    const parsed = alertSchema.safeParse(body);
    const errs = parsed.success ? {} : fieldErrors(parsed.error);
    if (!wholeOrg && form.zoneIds.length === 0) errs.zoneIds = 'Choisissez au moins une zone';
    setErrors(errs);
    if (!parsed.success || Object.keys(errs).length) return;
    const where = wholeOrg ? t('TOUS les écrans de {name}', { name: org.name }) : t('les zones : {zones}', { zones: form.zoneIds.map(zoneName).join(', ') });
    const question = direct
      ? t('Afficher l’alerte « {title} » immédiatement sur {where} ?', { title: form.title, where })
      : t('Envoyer l’alerte « {title} » ({where}) pour validation ? Elle sera affichée dès qu’un Publisher l’aura validée.', { title: form.title, where });
    if (!window.confirm(question)) return;
    setBusy(true);
    setMessage(null);
    try {
      const created = await api<AlertDto>('/alerts', { method: 'POST', body: parsed.data });
      setMessage(
        created.status === 'ACTIVE'
          ? { kind: 'success', text: t('Alerte diffusée.') }
          : { kind: 'info', text: t('Demande envoyée : l’alerte sera affichée dès qu’un Publisher l’aura validée.') },
      );
      reload();
      reloadPending();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Diffusion impossible' });
    } finally {
      setBusy(false);
    }
  }

  /** Action sur une alerte (valider, refuser/annuler, retirer). */
  async function act(a: AlertDto, action: 'approve' | 'reject' | 'clear', reason?: string) {
    if (action === 'clear' && !window.confirm(t('Retirer l’alerte « {title} » ? Les écrans reprendront l’affichage normal.', { title: a.title }))) return;
    if (action === 'approve' && !window.confirm(t('Valider l’alerte « {title} » ? Elle sera affichée immédiatement sur {where}.', { title: a.title, where: target(a) }))) return;
    setBusy(true);
    try {
      await api(`/alerts/${a.id}/${action}`, { method: 'POST', body: action === 'reject' ? { reason: reason ?? '' } : undefined });
      setMessage({
        kind: 'success',
        text:
          action === 'approve'
            ? t('Alerte validée et diffusée.')
            : action === 'clear'
              ? t('Alerte retirée : les écrans ont repris l’affichage normal.')
              : a.can.reject
                ? t('Alerte refusée.')
                : t('Demande annulée.'),
      });
      setRejecting(null);
      reload();
      reloadPending();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Action impossible' });
    } finally {
      setBusy(false);
    }
  }

  const soundLabel = (s: AlertSound | null) => (s ? t(ALERT_SOUND_LABELS[s]) : t('Sans son'));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-red-700">
          <Siren className="size-7" /> {t('Alerte urgente')} · {org.name}
        </h1>
        <p className="text-sm text-slate-500">
          {t('L’alerte remplace immédiatement l’affichage des écrans visés (toute l’entité ou certaines zones), jusqu’à ce qu’elle soit retirée.')}{' '}
          {t('Une alerte demandée par un Editor doit être validée par un Publisher avant d’être affichée.')}
        </p>
      </div>

      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {/* Alertes en cours */}
      {active && active.length > 0 ? (
        active.map((a) => (
          <section key={a.id} className="flex flex-wrap items-center gap-6 rounded-xl border-2 border-red-500 bg-red-50 p-5">
            <span className="flex size-14 items-center justify-center rounded-full bg-red-600 text-white">
              <Siren className="size-8 animate-pulse" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold tracking-wide text-red-700 uppercase">
                {t('Alerte en cours')} · {t(ALERT_LEVEL_LABELS[a.level])}
              </div>
              <div dir="auto" className="text-xl font-bold text-slate-900">{a.title}</div>
              <div className="flex flex-wrap items-center gap-x-3 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" /> {target(a)}
                </span>
                <span className="inline-flex items-center gap-1">
                  {a.sound ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />} {soundLabel(a.sound)}
                </span>
                <span>{t('Déclenchée le {date} par {name}', { date: fmt(a.activatedAt ?? a.createdAt), name: a.activatedBy?.name ?? '—' })}</span>
              </div>
            </div>
            {a.can.clear && (
              <Button variant="success" className="px-5 py-3 text-base" loading={busy} onClick={() => void act(a, 'clear')}>
                <ShieldCheck className="size-5" /> {t('Retirer l’alerte')}
              </Button>
            )}
          </section>
        ))
      ) : (
        active && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <ShieldCheck className="size-4" /> {t('Aucune alerte en cours : les écrans affichent le contenu normal.')}
          </div>
        )
      )}

      {/* Demandes en attente de validation */}
      {pending.length > 0 && (
        <Card title={t('Alertes en attente de validation')}>
          <ul className="space-y-3">
            {pending.map((a) => {
              const Icon = LEVEL_STYLE[a.level].icon;
              return (
                <li key={a.id} className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full text-white" style={{ background: LEVEL_STYLE[a.level].color }}>
                      <Icon className="size-6" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold tracking-wide text-amber-800 uppercase">
                        {t(ALERT_LEVEL_LABELS[a.level])} · {t('En attente de validation')}
                      </div>
                      <div dir="auto" className="text-lg font-bold text-slate-900">{a.title}</div>
                      {a.message && <div dir="auto" className="text-sm text-slate-600">{a.message}</div>}
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="size-3" /> {target(a)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          {a.sound ? <Volume2 className="size-3" /> : <VolumeX className="size-3" />} {soundLabel(a.sound)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3" /> {t('Demandée le {date} par {name}', { date: fmt(a.createdAt), name: a.createdBy?.name ?? '—' })}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {a.can.approve && (
                        <Button className="bg-red-600 hover:bg-red-700" loading={busy} onClick={() => void act(a, 'approve')}>
                          <Check className="size-4" /> {t('Valider et diffuser')}
                        </Button>
                      )}
                      {a.can.reject && (
                        <Button variant="danger" disabled={busy} onClick={() => setRejecting({ id: a.id, reason: '' })}>
                          <X className="size-4" /> {t('Refuser')}
                        </Button>
                      )}
                      {!a.can.reject && a.can.cancel && (
                        <Button variant="secondary" loading={busy} onClick={() => void act(a, 'reject')}>
                          <X className="size-4" /> {t('Annuler la demande')}
                        </Button>
                      )}
                    </div>
                  </div>
                  {rejecting?.id === a.id && (
                    <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-amber-200 pt-3">
                      <Field label={t('Motif du refus')} required>
                        <input
                          autoFocus
                          dir="auto"
                          value={rejecting.reason}
                          onChange={(e) => setRejecting({ id: a.id, reason: e.target.value })}
                          className={cn(inputClass(false), 'min-w-72')}
                        />
                      </Field>
                      <Button variant="danger" loading={busy} disabled={!rejecting.reason.trim()} onClick={() => void act(a, 'reject', rejecting.reason)}>
                        {t('Confirmer le refus')}
                      </Button>
                      <Button variant="ghost" onClick={() => setRejecting(null)}>
                        {t('Annuler')}
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {can('alerts.trigger') && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Card title={t('Nouvelle alerte')}>
            <div className="space-y-4">
              <div>
                <span className="mb-1 block text-sm font-medium text-slate-700">{t('Modèles')}</span>
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map((p) => (
                    <Button
                      key={p.label}
                      variant="secondary"
                      className="py-1.5 text-xs"
                      onClick={() => setForm((f) => ({ ...f, level: p.level, sound: p.level, title: t(p.title), message: p.message ? t(p.message) : '' }))}
                    >
                      {t(p.label)}
                    </Button>
                  ))}
                </div>
              </div>
              <fieldset>
                <legend className="mb-1 block text-sm font-medium text-slate-700">{t('Niveau')}</legend>
                <div className="grid grid-cols-3 gap-2">
                  {ALERT_LEVELS.map((level) => {
                    const { icon: Icon, color } = LEVEL_STYLE[level];
                    const selected = form.level === level;
                    return (
                      <label
                        key={level}
                        className={cn('flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 p-3 text-center text-sm font-semibold', selected ? 'text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50')}
                        style={selected ? { background: color, borderColor: color } : undefined}
                      >
                        <input type="radio" className="sr-only" checked={selected} onChange={() => setLevel(level)} />
                        <Icon className="size-6" />
                        {t(ALERT_LEVEL_LABELS[level])}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Message sonore : activé / désactivé, choix parmi 3 sons, écoute */}
              <fieldset className="rounded-lg border border-slate-200 p-3">
                <legend className="px-1 text-sm font-medium text-slate-700">{t('Message sonore')}</legend>
                <label className="flex cursor-pointer items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.soundOn}
                    onClick={() => setForm((f) => ({ ...f, soundOn: !f.soundOn }))}
                    className={cn('relative h-6 w-11 shrink-0 rounded-full transition-colors', form.soundOn ? 'bg-red-600' : 'bg-slate-300')}
                  >
                    <span className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', form.soundOn ? 'start-[1.375rem]' : 'start-0.5')} />
                  </button>
                  <span className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    {form.soundOn ? <BellRing className="size-4 text-red-600" /> : <VolumeX className="size-4 text-slate-400" />}
                    {form.soundOn ? t('Son activé : répété en boucle sur les écrans jusqu’au retrait de l’alerte') : t('Alerte silencieuse (sans son)')}
                  </span>
                </label>
                {form.soundOn && (
                  <div className="mt-3 grid gap-2">
                    {ALERT_SOUNDS.map((s) => {
                      const selected = form.sound === s;
                      return (
                        <div
                          key={s}
                          className={cn('flex items-center gap-3 rounded-lg border-2 px-3 py-2', selected ? 'border-red-500 bg-red-50' : 'border-slate-200')}
                        >
                          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                            <input type="radio" name="alert-sound" checked={selected} onChange={() => setForm((f) => ({ ...f, sound: s }))} className="accent-red-600" />
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold text-slate-800">{t(ALERT_SOUND_LABELS[s])}</span>
                              <span className="block text-xs text-slate-500">{t(SOUND_HINTS[s])}</span>
                            </span>
                          </label>
                          <Button variant="secondary" className="shrink-0 px-2.5 py-1 text-xs" onClick={() => toggleSound(s)}>
                            {playing === s ? <Square className="size-3.5" /> : <Play className="size-3.5" />} {playing === s ? t('Arrêter') : t('Écouter')}
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </fieldset>

              {/* Écrans visés : toute l'entité (par défaut) ou certaines zones */}
              <fieldset>
                <legend className="mb-1 block text-sm font-medium text-slate-700">{t('Écrans visés')}</legend>
                <div className="flex flex-wrap gap-2">
                  {canWhole && (
                    <label className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium', wholeOrg ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-300 text-slate-600')}>
                      <input type="radio" checked={wholeOrg} onChange={() => setWholeOrg(true)} className="accent-red-600" />
                      {t('Toute l’entité ({name})', { name: org.name })}
                    </label>
                  )}
                  <label className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium', !wholeOrg ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-300 text-slate-600')}>
                    <input type="radio" checked={!wholeOrg} onChange={() => setWholeOrg(false)} className="accent-red-600" />
                    {t('Certaines zones seulement')}
                  </label>
                </div>
                {!wholeOrg && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {myZones.map((z) => {
                      const on = form.zoneIds.includes(z.id);
                      return (
                        <label key={z.id} className={cn('cursor-pointer rounded-full border px-3 py-1.5 text-sm', on ? 'border-red-600 bg-red-600 text-white' : 'border-slate-300 bg-white text-slate-700')}>
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={on}
                            onChange={() => setForm((f) => ({ ...f, zoneIds: on ? f.zoneIds.filter((x) => x !== z.id) : [...f.zoneIds, z.id] }))}
                          />
                          {z.name}
                        </label>
                      );
                    })}
                  </div>
                )}
                {errors.zoneIds && <p className="mt-1 text-xs font-medium text-red-600">{t(errors.zoneIds)}</p>}
              </fieldset>

              <Field label={t('Titre')} required error={errors.title} hint={`${form.title.length}/80 – ${t('lisible de loin : court et direct')}`}>
                <input dir="auto" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} className={inputClass(!!errors.title)} />
              </Field>
              <Field label={t('Consignes')} error={errors.message} hint={`${form.message.length}/300`}>
                <textarea dir="auto" rows={3} value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} className={inputClass(!!errors.message)} />
              </Field>

              {!direct && (
                <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
                  <Clock className="mt-0.5 size-4 shrink-0" />
                  {t('Cette alerte sera envoyée pour validation : elle s’affichera sur les écrans dès qu’un Publisher l’aura validée.')}
                </div>
              )}
              <Button className="w-full bg-red-600 py-3 text-base hover:bg-red-700" loading={busy} onClick={() => void trigger()}>
                <Siren className="size-5" />{' '}
                {!direct ? t('Envoyer pour validation') : wholeOrg ? t('Diffuser sur tous les écrans') : t('Diffuser sur les zones choisies')}
              </Button>
            </div>
          </Card>

          <Card title={t('Aperçu à l’écran')}>
            <ScreenPreview>
              <AlertOverlay
                alert={{ id: 'preview', level: form.level, title: form.title || t('Titre de l’alerte'), message: form.message, sound: form.soundOn ? form.sound : null, activatedAt: new Date().toISOString() }}
              />
            </ScreenPreview>
          </Card>
        </div>
      )}

      <Card title={t('Historique')}>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500">{t('Aucune alerte n’a encore été déclenchée.')}</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-sm">
            {history.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-2">
                <span className="w-36 font-semibold" style={{ color: LEVEL_STYLE[a.level].color }}>
                  {t(ALERT_LEVEL_LABELS[a.level])}
                </span>
                <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold', STATUS_STYLE[a.status])}>{t(ALERT_STATUS_LABELS[a.status])}</span>
                <span dir="auto" className="min-w-40 flex-1 font-medium text-slate-800">
                  {a.title} <span className="text-xs font-normal text-slate-500">· {target(a)}</span>
                  {a.sound && <Volume2 className="ms-1 inline size-3.5 text-slate-400" aria-label={soundLabel(a.sound)} />}
                  {a.rejectReason && <span className="block text-xs font-normal text-slate-500">{t('Motif : {reason}', { reason: a.rejectReason })}</span>}
                </span>
                <span className="text-slate-500">
                  {t('Demandée le {date} par {name}', { date: fmt(a.createdAt), name: a.createdBy?.name ?? '—' })}
                  {a.activatedAt && (
                    <>
                      {' '}
                      · {t('affichée le {date} ({name})', { date: fmt(a.activatedAt), name: a.activatedBy?.name ?? '—' })}
                    </>
                  )}
                  {a.status === 'ACTIVE' && <strong className="ms-1 text-red-600">{t('en cours')}</strong>}
                  {a.clearedAt && a.status !== 'ACTIVE' && (
                    <>
                      {' '}
                      → {fmt(a.clearedAt)} ({a.clearedBy?.name ?? '—'})
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
