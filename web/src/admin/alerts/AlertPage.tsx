/**
 * Alerte urgente : déclenchement sur TOUS les écrans, retrait, historique.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Info, ShieldCheck, Siren, TriangleAlert } from 'lucide-react';
import {
  ALERT_LEVEL_LABELS,
  ALERT_LEVELS,
  alertSchema,
  fieldErrors,
  type AlertDto,
  type AlertInput,
  type AlertLevel,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { AlertOverlay } from '../../slides/AlertOverlay';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { useActiveAlert } from '../realtime';
import { Alert, Button, Card, Field, inputClass } from '../ui';

const LEVEL_STYLE: Record<AlertLevel, { icon: typeof Siren; color: string }> = {
  EVACUATION: { icon: Siren, color: '#dc2626' },
  SAFETY: { icon: TriangleAlert, color: '#ea580c' },
  INFO: { icon: Info, color: '#2563eb' },
};

/** Modèles prêts à l'emploi (modifiables avant envoi). */
const PRESETS: Array<{ label: string } & Required<AlertInput>> = [
  {
    label: 'Évacuation',
    level: 'EVACUATION',
    title: 'Évacuation immédiate',
    message: 'Quittez les locaux par la sortie de secours la plus proche et rejoignez le point de rassemblement. Ne prenez pas les ascenseurs.',
  },
  {
    label: 'Incident sécurité',
    level: 'SAFETY',
    title: 'Incident en cours',
    message: 'Éloignez-vous de la zone concernée et suivez les consignes de votre responsable.',
  },
  {
    label: 'Information urgente',
    level: 'INFO',
    title: 'Information importante',
    message: '',
  },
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

export function AlertPage() {
  const { t, fmtDate } = useT();
  const fmt = (iso: string) => fmtDate(iso, { dateStyle: 'short', timeStyle: 'short' });
  const [active, setActive] = useActiveAlert();
  const [history, setHistory] = useState<AlertDto[]>([]);
  const [form, setForm] = useState<Required<AlertInput>>({ level: 'EVACUATION', title: '', message: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const loadHistory = () => api<AlertDto[]>('/alerts').then(setHistory).catch(() => undefined);
  useEffect(() => void loadHistory(), [active?.id]);

  async function trigger() {
    const parsed = alertSchema.safeParse(form);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    const replace = active ? `\n${t('L’alerte en cours (« {title} ») sera remplacée.', { title: active.title })}` : '';
    if (!window.confirm(`${t('Afficher l’alerte « {title} » sur TOUS les écrans immédiatement ?', { title: form.title })}${replace}`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const created = await api<AlertDto>('/alerts', { method: 'POST', body: parsed.data });
      setActive(created);
      setMessage({ kind: 'success', text: t('Alerte diffusée sur tous les écrans.') });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Diffusion impossible' });
    } finally {
      setBusy(false);
    }
  }

  async function clear() {
    if (!active || !window.confirm(t('Retirer l’alerte « {title} » ? Les écrans reprendront l’affichage normal.', { title: active.title }))) return;
    setBusy(true);
    try {
      await api('/alerts/clear', { method: 'POST' });
      setActive(null);
      setMessage({ kind: 'success', text: t('Alerte retirée : les écrans ont repris l’affichage normal.') });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Retrait impossible' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-red-700">
          <Siren className="size-7" /> {t('Alerte urgente')}
        </h1>
        <p className="text-sm text-slate-500">
          {t('L’alerte remplace immédiatement l’affichage de tous les écrans, jusqu’à ce qu’elle soit retirée.')}
        </p>
      </div>

      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {/* Alerte en cours */}
      {active ? (
        <section className="flex flex-wrap items-center gap-6 rounded-xl border-2 border-red-500 bg-red-50 p-5">
          <span className="flex size-14 items-center justify-center rounded-full bg-red-600 text-white">
            <Siren className="size-8 animate-pulse" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold tracking-wide text-red-700 uppercase">{t('Alerte en cours')} · {t(ALERT_LEVEL_LABELS[active.level])}</div>
            <div dir="auto" className="text-xl font-bold text-slate-900">{active.title}</div>
            <div className="text-sm text-slate-600">
              {t('Déclenchée le {date} par {name}', { date: fmt(active.activatedAt), name: active.activatedBy?.name ?? '—' })}
            </div>
          </div>
          <Button variant="success" className="px-5 py-3 text-base" loading={busy} onClick={() => void clear()}>
            <ShieldCheck className="size-5" /> {t('Retirer l’alerte')}
          </Button>
        </section>
      ) : (
        active === null && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <ShieldCheck className="size-4" /> {t('Aucune alerte en cours : les écrans affichent le contenu normal.')}
          </div>
        )
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title={t('Nouvelle alerte')}>
          <div className="space-y-4">
            <div>
              <span className="mb-1 block text-sm font-medium text-slate-700">{t('Modèles')}</span>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <Button key={p.label} variant="secondary" className="py-1.5 text-xs" onClick={() => setForm({ level: p.level, title: t(p.title), message: p.message ? t(p.message) : '' })}>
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
                      <input type="radio" className="sr-only" checked={selected} onChange={() => setForm({ ...form, level })} />
                      <Icon className="size-6" />
                      {t(ALERT_LEVEL_LABELS[level])}
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <Field label={t('Titre')} required error={errors.title} hint={`${form.title.length}/80 – ${t('lisible de loin : court et direct')}`}>
              <input dir="auto" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputClass(!!errors.title)} />
            </Field>
            <Field label={t('Consignes')} error={errors.message} hint={`${form.message.length}/300`}>
              <textarea dir="auto" rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className={inputClass(!!errors.message)} />
            </Field>
            <Button className="w-full bg-red-600 py-3 text-base hover:bg-red-700" loading={busy} onClick={() => void trigger()}>
              <Siren className="size-5" /> {t('Diffuser sur tous les écrans')}
            </Button>
          </div>
        </Card>

        <Card title={t('Aperçu à l’écran')}>
          <ScreenPreview>
            <AlertOverlay alert={{ id: 'preview', level: form.level, title: form.title || t('Titre de l’alerte'), message: form.message, activatedAt: new Date().toISOString() }} />
          </ScreenPreview>
        </Card>
      </div>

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
                <span dir="auto" className="min-w-40 flex-1 font-medium text-slate-800">{a.title}</span>
                <span className="text-slate-500">
                  {fmt(a.activatedAt)} ({a.activatedBy?.name ?? '—'}) →{' '}
                  {a.clearedAt ? `${fmt(a.clearedAt)} (${a.clearedBy?.name ?? '—'})` : <strong className="text-red-600">{t('en cours')}</strong>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
