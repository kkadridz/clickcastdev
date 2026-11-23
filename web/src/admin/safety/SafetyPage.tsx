/**
 * Compteur "X jours sans accident" : déclaration d'un accident (remise à zéro),
 * correction de la date et du record, affichage sur les écrans.
 * Modification : Administrateur et Validateur.
 */
import { useEffect, useState } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { canPublish, fieldErrors, safetySchema, type SafetyDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { toDateInput } from '../announcements/formState';
import { useUser } from '../auth';
import { useT } from '../i18n';
import { Alert, Button, Card, Field, Spinner, inputClass } from '../ui';

export function SafetyPage() {
  const user = useUser();
  const { t, fmtDate } = useT();
  const editable = canPublish(user.role);
  const [safety, setSafety] = useState<SafetyDto | null>(null);
  const [form, setForm] = useState({ lastAccidentAt: '', recordDays: '0', visible: true });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = (s: SafetyDto) => {
    setSafety(s);
    setForm({ lastAccidentAt: toDateInput(s.lastAccidentAt), recordDays: String(s.recordDays), visible: s.visible });
  };
  useEffect(() => {
    api<SafetyDto>('/safety').then(apply).catch(() => undefined);
  }, []);

  async function save() {
    const body = {
      lastAccidentAt: form.lastAccidentAt ? new Date(`${form.lastAccidentAt}T00:00`).toISOString() : '',
      recordDays: Number(form.recordDays),
      visible: form.visible,
    };
    const parsed = safetySchema.safeParse(body);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      apply(await api<SafetyDto>('/safety', { method: 'PUT', body: parsed.data }));
      setMessage({ kind: 'success', text: t('Compteur enregistré : les écrans se mettent à jour.') });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Enregistrement impossible' });
    } finally {
      setBusy(false);
    }
  }

  async function declareAccident() {
    if (!window.confirm(t('Déclarer un accident aujourd’hui ? Le compteur repartira à 0 sur tous les écrans.'))) return;
    setBusy(true);
    try {
      apply(await api<SafetyDto>('/safety/accident', { method: 'POST' }));
      setMessage({ kind: 'success', text: t('Accident enregistré : le compteur est reparti à 0.') });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Action impossible' });
    } finally {
      setBusy(false);
    }
  }

  if (!safety) return <Spinner />;
  const record = Math.max(safety.recordDays, safety.currentDays);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('Jours sans accident')}</h1>
        <p className="text-sm text-slate-500">{t('Compteur affiché en haut de tous les écrans. Il augmente automatiquement chaque jour à minuit.')}</p>
      </div>
      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <section className="flex flex-wrap items-center gap-8 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 p-8 text-white shadow-lg">
        <ShieldCheck className="size-20 shrink-0" strokeWidth={1.6} />
        <div>
          <div className="text-7xl font-extrabold tabular-nums">{safety.currentDays}</div>
          <div className="text-xl font-semibold">{t('jours sans accident')}</div>
        </div>
        <div className="ms-auto text-end">
          <div className="text-sm tracking-wide uppercase opacity-80">{t('Record')}</div>
          <div className="text-4xl font-extrabold tabular-nums">{record}</div>
          <div className="mt-2 text-sm opacity-80">{t('Dernier accident : {date}', { date: fmtDate(safety.lastAccidentAt, { dateStyle: 'long' }) })}</div>
          {!safety.visible && <div className="mt-2 rounded bg-black/25 px-2 py-0.5 text-xs">{t('Masqué sur les écrans')}</div>}
        </div>
      </section>

      {editable ? (
        <>
          <Card title={t('Déclarer un accident')}>
            <p className="mb-4 text-sm text-slate-600">
              {t('Remet le compteur à 0 à partir d’aujourd’hui. Si la série en cours dépassait le record, le record est mis à jour.')}
            </p>
            <Button variant="danger" loading={busy} onClick={() => void declareAccident()}>
              <ShieldAlert className="size-4" /> {t('Déclarer un accident aujourd’hui')}
            </Button>
          </Card>

          <Card title={t('Corriger le compteur')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Date du dernier accident')} required error={errors.lastAccidentAt}>
                <input type="date" value={form.lastAccidentAt} onChange={(e) => setForm({ ...form, lastAccidentAt: e.target.value })} className={inputClass(!!errors.lastAccidentAt)} />
              </Field>
              <Field label={t('Record (jours)')} error={errors.recordDays}>
                <input type="number" min={0} value={form.recordDays} onChange={(e) => setForm({ ...form, recordDays: e.target.value })} className={inputClass(!!errors.recordDays)} />
              </Field>
            </div>
            <label className="mt-4 flex items-center gap-2 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={form.visible} onChange={(e) => setForm({ ...form, visible: e.target.checked })} className="size-4 accent-brand" />
              {t('Afficher le compteur sur les écrans')}
            </label>
            <Button className="mt-4" loading={busy} onClick={() => void save()}>
              {t('Enregistrer')}
            </Button>
          </Card>
        </>
      ) : (
        <Alert kind="info">{t('Seuls un Validateur ou un Administrateur peuvent modifier le compteur.')}</Alert>
      )}
    </div>
  );
}
