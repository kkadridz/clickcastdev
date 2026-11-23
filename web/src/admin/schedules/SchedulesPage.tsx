/**
 * Plannings de mise en veille (Administrateur).
 *
 * Un planning liste les plages d'allumage de la semaine ; hors de ces plages,
 * les écrans concernés affichent un écran noir. Une plage peut passer minuit
 * (ex. 22:00 → 06:00 pour une équipe de nuit). Le planning s'affecte ensuite
 * à une zone ou à un écran, dans « Écrans et zones ».
 */
import { useCallback, useEffect, useState } from 'react';
import { Moon, Pencil, Plus, Trash2 } from 'lucide-react';
import { fieldErrors, sleepScheduleSchema, type SleepRuleDto, type SleepScheduleDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { useT } from '../i18n';
import { Alert, Button, Card, Field, Spinner, inputClass } from '../ui';

/** Jours dans l'ordre de la semaine de travail algérienne (dimanche → samedi). */
const DAYS = [0, 1, 2, 3, 4, 5, 6];
const SUNDAY = new Date(2026, 0, 4); // un dimanche, pour obtenir le nom des jours

const TEMPLATES: Array<{ label: string; rules: SleepRuleDto[] }> = [
  { label: 'Dimanche → jeudi, 07:00–19:00', rules: [0, 1, 2, 3, 4].map((d) => ({ dayOfWeek: d, onTime: '07:00', offTime: '19:00' })) },
  { label: 'Tous les jours, 06:00–22:00', rules: DAYS.map((d) => ({ dayOfWeek: d, onTime: '06:00', offTime: '22:00' })) },
  { label: '24 h/24 sauf vendredi et samedi', rules: [0, 1, 2, 3, 4].map((d) => ({ dayOfWeek: d, onTime: '00:00', offTime: '00:00' })) },
];

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Segments allumés [début, fin] (en minutes) pour un jour, plages passant minuit comprises. */
function segmentsFor(day: number, rules: SleepRuleDto[]): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const r of rules) {
    const on = minutes(r.onTime);
    const off = minutes(r.offTime);
    if (off > on) {
      if (r.dayOfWeek === day) out.push([on, off]);
    } else {
      if (r.dayOfWeek === day) out.push([on, 1440]);
      if ((r.dayOfWeek + 1) % 7 === day && off > 0) out.push([0, off]);
    }
  }
  return out;
}

/** Vue de la semaine : une barre de 24 h par jour, en vert quand l'écran est allumé. */
function WeekView({ rules }: { rules: SleepRuleDto[] }) {
  const { locale } = useT();
  const dayName = (d: number) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(SUNDAY.getTime() + d * 86_400_000));
  return (
    <div className="space-y-1" dir="ltr">
      {DAYS.map((d) => (
        <div key={d} className="flex items-center gap-2 text-xs">
          <span className="w-12 shrink-0 text-slate-500">{dayName(d)}</span>
          <div className="relative h-3 flex-1 overflow-hidden rounded bg-slate-800">
            {segmentsFor(d, rules).map(([a, b], i) => (
              <span key={i} className="absolute inset-y-0 bg-emerald-500" style={{ left: `${(a / 1440) * 100}%`, width: `${((b - a) / 1440) * 100}%` }} />
            ))}
          </div>
        </div>
      ))}
      <div className="flex justify-between ps-14 text-[10px] text-slate-400">
        <span>0h</span>
        <span>6h</span>
        <span>12h</span>
        <span>18h</span>
        <span>24h</span>
      </div>
    </div>
  );
}

function ScheduleForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial: { name: string; rules: SleepRuleDto[] };
  onSaved: (body: { name: string; rules: SleepRuleDto[] }) => Promise<void>;
  onCancel?: () => void;
}) {
  const { t, locale } = useT();
  const [name, setName] = useState(initial.name);
  const [rules, setRules] = useState<SleepRuleDto[]>(initial.rules);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dayName = (d: number) => new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(new Date(SUNDAY.getTime() + d * 86_400_000));
  const setRule = (i: number, p: Partial<SleepRuleDto>) => setRules(rules.map((r, j) => (j === i ? { ...r, ...p } : r)));

  async function submit() {
    const parsed = sleepScheduleSchema.safeParse({ name, rules });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSaved(parsed.data);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.fields);
        setError(err.message);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {error && <Alert kind="error">{error}</Alert>}
      <Field label={t('Nom du planning')} required error={errors.name}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Ex. Heures de travail')} className={inputClass(!!errors.name)} />
      </Field>
      <div>
        <span className="mb-1 block text-sm font-medium text-slate-700">{t('Modèles')}</span>
        <div className="flex flex-wrap gap-2">
          {TEMPLATES.map((tpl) => (
            <Button key={tpl.label} variant="secondary" className="py-1.5 text-xs" onClick={() => setRules(tpl.rules)}>
              {t(tpl.label)}
            </Button>
          ))}
        </div>
      </div>
      <div>
        <span className="mb-1 block text-sm font-medium text-slate-700">{t('Plages d’allumage')}</span>
        <ul className="space-y-2">
          {rules.map((r, i) => (
            <li key={i} className="flex flex-wrap items-center gap-2">
              {/* Largeurs fixes portées par un conteneur (les champs prennent toute sa largeur). */}
              <div className="w-40">
                <select value={r.dayOfWeek} onChange={(e) => setRule(i, { dayOfWeek: Number(e.target.value) })} className={inputClass()}>
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {dayName(d)}
                    </option>
                  ))}
                </select>
              </div>
              <span className="text-sm text-slate-500">{t('de')}</span>
              <div className="w-32">
                <input type="time" value={r.onTime} onChange={(e) => setRule(i, { onTime: e.target.value })} className={inputClass(!!errors[`rules.${i}.onTime`])} />
              </div>
              <span className="text-sm text-slate-500">{t('à')}</span>
              <div className="w-32">
                <input type="time" value={r.offTime} onChange={(e) => setRule(i, { offTime: e.target.value })} className={inputClass(!!errors[`rules.${i}.offTime`])} />
              </div>
              {minutes(r.offTime) <= minutes(r.onTime) && (
                <span className="text-xs text-indigo-600">{r.offTime === r.onTime ? t('(24 h)') : t('(jusqu’au lendemain)')}</span>
              )}
              <button type="button" onClick={() => setRules(rules.filter((_, j) => j !== i))} className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={t('Retirer cette plage')}>
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
        {errors.rules && <p className="mt-1 text-xs font-medium text-red-600">{t(errors.rules)}</p>}
        <Button variant="secondary" className="mt-2" onClick={() => setRules([...rules, { dayOfWeek: 0, onTime: '07:00', offTime: '19:00' }])}>
          <Plus className="size-4" /> {t('Ajouter une plage')}
        </Button>
      </div>
      <div>
        <span className="mb-1 block text-sm font-medium text-slate-700">{t('Aperçu de la semaine (vert = écran allumé)')}</span>
        <WeekView rules={rules} />
      </div>
      <div className="flex gap-2">
        <Button loading={saving} onClick={() => void submit()}>
          {t('Enregistrer')}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            {t('Annuler')}
          </Button>
        )}
      </div>
    </div>
  );
}

export function SchedulesPage() {
  const { t } = useT();
  const [schedules, setSchedules] = useState<SleepScheduleDto[] | null>(null);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => setSchedules(await api<SleepScheduleDto[]>('/schedules').catch(() => [])), []);
  useEffect(() => void load(), [load]);

  async function remove(s: SleepScheduleDto) {
    const used = s.zoneCount + s.screenCount;
    const warning = used ? ` ${t('Les zones et écrans qui l’utilisent resteront toujours allumés.')}` : '';
    if (!window.confirm(`${t('Supprimer le planning « {name} » ?', { name: s.name })}${warning}`)) return;
    try {
      await api(`/schedules/${s.id}`, { method: 'DELETE' });
      setMessage({ kind: 'success', text: t('Planning « {name} » supprimé.', { name: s.name }) });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Suppression impossible' });
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Moon className="size-6" /> {t('Mise en veille planifiée')}
          </h1>
          <p className="text-sm text-slate-500">
            {t('Hors des plages d’allumage, les écrans affichent un écran noir. Une alerte urgente les réveille immédiatement. Affectez ensuite le planning à une zone ou à un écran dans « Écrans et zones ».')}
          </p>
        </div>
        {editing !== 'new' && (
          <Button onClick={() => setEditing('new')}>
            <Plus className="size-4" /> {t('Nouveau planning')}
          </Button>
        )}
      </div>
      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {editing === 'new' && (
        <Card title={t('Nouveau planning')}>
          <ScheduleForm
            initial={{ name: '', rules: TEMPLATES[0]!.rules }}
            onCancel={() => setEditing(null)}
            onSaved={async (body) => {
              await api('/schedules', { method: 'POST', body });
              setEditing(null);
              setMessage({ kind: 'success', text: t('Planning créé. Affectez-le à une zone ou à un écran dans « Écrans et zones ».') });
              await load();
            }}
          />
        </Card>
      )}

      {schedules === null ? (
        <Spinner />
      ) : schedules.length === 0 && editing !== 'new' ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
          {t('Aucun planning : les écrans restent allumés 24 h/24.')}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {schedules.map((s) =>
            editing === s.id ? (
              <Card key={s.id} title={t('Modifier « {name} »', { name: s.name })} className="md:col-span-2">
                <ScheduleForm
                  initial={{ name: s.name, rules: s.rules }}
                  onCancel={() => setEditing(null)}
                  onSaved={async (body) => {
                    await api(`/schedules/${s.id}`, { method: 'PUT', body });
                    setEditing(null);
                    setMessage({ kind: 'success', text: t('Planning modifié : les écrans concernés se mettent à jour.') });
                    await load();
                  }}
                />
              </Card>
            ) : (
              <Card
                key={s.id}
                title={s.name}
                actions={
                  <div className="flex gap-1">
                    <Button variant="ghost" className="px-2.5" title={t('Modifier')} onClick={() => setEditing(s.id)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" title={t('Supprimer')} onClick={() => void remove(s)}>
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                }
              >
                <WeekView rules={s.rules} />
                <p className="mt-3 text-xs text-slate-500">{t('Utilisé par {zones} zone(s) et {screens} écran(s).', { zones: s.zoneCount, screens: s.screenCount })}</p>
              </Card>
            ),
          )}
        </div>
      )}
    </div>
  );
}
