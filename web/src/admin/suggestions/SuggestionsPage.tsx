/**
 * Suggestions de contenu : les dates importantes des prochains mois (1 à 12, réglable) pour le
 * pays de l'entité (Ramadan, Aïd, fête de l'Indépendance, journée de la
 * sécurité…), chacune avec une annonce modèle prête à valider.
 *
 *  - « Préparer l'annonce » ouvre le formulaire d'annonce déjà rempli ;
 *    les RH relisent puis publient ou soumettent à validation comme d'habitude.
 *  - « Ignorer » retire la suggestion de la liste (elle peut être remise).
 *  - Les RH peuvent ajouter leurs propres dates (anniversaire de l'usine…).
 *
 * Le calendrier intégré est dans shared/src/occasions.ts.
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { BadgeCheck, CalendarPlus, Check, CloudDownload, Info, Lightbulb, Pencil, Plus, RotateCcw, Sparkles, Trash2, TriangleAlert, X } from 'lucide-react';
import {
  ANNOUNCEMENT_TEMPLATES,
  COUNTRY_LABELS,
  customOccasionSchema,
  fieldErrors,
  LANGUAGE_LABELS,
  LANGUAGES,
  SUGGESTION_MONTHS_MAX,
  SUGGESTION_MONTHS_MIN,
  SUGGESTION_TYPES,
  type CustomOccasionDto,
  type CustomOccasionInput,
  type Language,
  type SuggestionDto,
  type SuggestionsDto,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { TypeBadge } from '../announcements/badges';
import { refreshMenuBadges } from '../Layout';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { Alert, Badge, Button, Card, Field, inputClass, Spinner } from '../ui';
import { languagesOf, suggestionToForm, type SuggestionPrefill } from './prefill';

export function SuggestionsPage() {
  const { t, fmtDate } = useT();
  const { org } = useOrg();
  const [data, setData] = useState<SuggestionsDto | null>(null);
  const [customs, setCustoms] = useState<CustomOccasionDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([api<SuggestionsDto>('/suggestions'), api<CustomOccasionDto[]>('/suggestions/custom')])
      .then(([s, c]) => {
        setData(s);
        setCustoms(c);
        refreshMenuBadges();
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : t('Chargement impossible')));
  }, [t]);
  // Rechargement à chaque changement d'entité.
  useEffect(load, [load, org.id]);

  async function decide(s: SuggestionDto, status: 'DISMISSED' | null) {
    await api('/suggestions/decision', { method: 'POST', body: { key: s.key, date: s.date, status } }).catch(() => undefined);
    load();
  }

  if (error) return <Alert kind="error">{error}</Alert>;
  if (!data) return <Spinner />;

  const fresh = data.items.filter((s) => s.status === 'NEW');
  // Regroupement par mois (AAAA-MM), dans l'ordre des dates.
  const months = [...new Set(fresh.map((s) => s.date.slice(0, 7)))];
  const monthTitle = (ym: string) => {
    const label = fmtDate(new Date(`${ym}-15T12:00:00`), { month: 'long', year: 'numeric' });
    return label.charAt(0).toUpperCase() + label.slice(1);
  };
  const done = data.items.filter((s) => s.status !== 'NEW');

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="flex items-center gap-3 text-2xl font-bold">
          <Lightbulb className="size-7 text-gold-dark" /> {t('Suggestions de contenu')}
        </h1>
        <p className="mt-1 text-slate-500">
          {data.country
            ? t('Dates importantes des {n} prochains mois pour : {country}.', { n: data.horizonMonths, country: t(COUNTRY_LABELS[data.country]) })
            : t('Dates importantes des {n} prochains mois.', { n: data.horizonMonths })}{' '}
          {t('Chaque suggestion propose une annonce prête à relire et à valider.')}
        </p>
      </div>

      <CalendarToolbar data={data} onChange={setData} />

      {!data.country && (
        <Alert kind="info">
          {t('Aucun pays n’est défini pour cette entité : seules les journées internationales sont proposées. Un administrateur peut choisir le pays dans « Entités ».')}
        </Alert>
      )}

      {fresh.length === 0 ? (
        <Card>
          <div className="flex flex-col items-center gap-2 py-8 text-center text-slate-500">
            <Sparkles className="size-10 text-slate-300" />
            <p className="font-medium">{t('Aucune date importante à préparer dans les {n} prochains mois.', { n: data.horizonMonths })}</p>
          </div>
        </Card>
      ) : (
        <div className="space-y-6">
          {months.map((ym) => (
            <section key={ym} className="space-y-3">
              <h2 className="flex items-center gap-3 text-sm font-bold tracking-wide text-brand-dark uppercase">
                {monthTitle(ym)}
                <span className="h-px flex-1 bg-slate-200" />
              </h2>
              {fresh
                .filter((s) => s.date.startsWith(ym))
                .map((s) => (
                  <SuggestionCard key={`${s.key}-${s.date}`} s={s} soonDays={data.soonDays} onDismiss={() => void decide(s, 'DISMISSED')} />
                ))}
            </section>
          ))}
        </div>
      )}

      {done.length > 0 && (
        <Card title={t('Déjà traitées')}>
          <ul className="divide-y divide-slate-100">
            {done.map((s) => (
              <DoneRow key={`${s.key}-${s.date}`} s={s} onRestore={() => void decide(s, null)} />
            ))}
          </ul>
        </Card>
      )}

      <CustomOccasions items={customs} months={data.horizonMonths} onChange={load} />
    </div>
  );
}

// ---------------------------------------------------------------------
// Période et vérification du calendrier en ligne
// ---------------------------------------------------------------------
const MONTH_CHOICES = Array.from({ length: SUGGESTION_MONTHS_MAX - SUGGESTION_MONTHS_MIN + 1 }, (_, i) => SUGGESTION_MONTHS_MIN + i);

function CalendarToolbar({ data, onChange }: { data: SuggestionsDto; onChange: (d: SuggestionsDto) => void }) {
  const { t, fmtDate } = useT();
  const [busy, setBusy] = useState<'months' | 'sync' | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const sync = data.sync;
  const monthsLabel = (m: number) => (m === 1 ? t('1 mois') : t('{n} mois', { n: m }));
  const when = (iso: string) => fmtDate(iso, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

  async function changeMonths(months: number) {
    setBusy('months');
    setMessage(null);
    try {
      onChange(await api<SuggestionsDto>('/suggestions/settings', { method: 'PUT', body: { months } }));
      refreshMenuBadges();
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Enregistrement impossible') });
    } finally {
      setBusy(null);
    }
  }

  async function checkOnline() {
    setBusy('sync');
    setMessage(null);
    try {
      const next = await api<SuggestionsDto>('/suggestions/sync', { method: 'POST' });
      onChange(next);
      refreshMenuBadges();
      setMessage(
        next.sync.ok
          ? { kind: 'success', text: t('Calendrier vérifié : les dates ont été mises à jour.') }
          : { kind: 'error', text: t('Vérification incomplète : les dates non vérifiées restent celles du calendrier intégré.') },
      );
    } catch (e) {
      setMessage({ kind: 'error', text: e instanceof ApiError ? e.message : t('Vérification impossible') });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <div className="md:w-56">
          {data.canConfigure ? (
            <Field label={t('Période des suggestions')}>
              <select
                value={data.horizonMonths}
                disabled={busy !== null}
                onChange={(e) => void changeMonths(Number(e.target.value))}
                className={inputClass()}
              >
                {MONTH_CHOICES.map((m) => (
                  <option key={m} value={m}>
                    {monthsLabel(m)}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <p className="text-sm text-slate-600">
              {t('Période des suggestions')} : <strong>{monthsLabel(data.horizonMonths)}</strong>
            </p>
          )}
        </div>

        <div className="min-w-0 flex-1 text-sm">
          <p className="flex items-center gap-2 font-medium text-slate-700">
            {sync.lastRunAt === null ? (
              <>
                <Info className="size-4 text-slate-400" /> {t('Le calendrier n’a pas encore été vérifié en ligne.')}
              </>
            ) : sync.ok ? (
              <>
                <BadgeCheck className="size-4 text-emerald-600" /> {t('Calendrier vérifié en ligne le {date}', { date: when(sync.lastRunAt) })}
              </>
            ) : (
              <>
                <TriangleAlert className="size-4 text-amber-600" /> {t('Dernière vérification incomplète le {date}', { date: when(sync.lastRunAt) })}
              </>
            )}
          </p>
          {sync.lastRunAt !== null && (
            <p className="mt-0.5 text-slate-500">
              {t('{a} date(s) de fêtes islamiques et {b} jour(s) férié(s) officiel(s) vérifiés.', { a: sync.hijriCount, b: sync.holidayCount })}{' '}
              {sync.errors.map((e) => t(e)).join(' · ')}
            </p>
          )}
          <p className="mt-0.5 text-xs text-slate-400">
            {sync.autoEnabled
              ? t('Vérification automatique chaque matin à {h} h. Sans Internet, le calendrier intégré est utilisé.', { h: sync.autoHour })
              : t('Vérification automatique désactivée (fichier .env). Sans Internet, le calendrier intégré est utilisé.')}
          </p>
        </div>

        <Button variant="secondary" loading={busy === 'sync'} disabled={busy !== null || sync.running} onClick={() => void checkOnline()}>
          <CloudDownload className="size-4" /> {t('Vérifier en ligne')}
        </Button>
      </div>
      {message && (
        <div className="mt-4">
          <Alert kind={message.kind} onClose={() => setMessage(null)}>
            {message.text}
          </Alert>
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------
// Une suggestion
// ---------------------------------------------------------------------
function SuggestionCard({ s, soonDays, onDismiss }: { s: SuggestionDto; soonDays: number; onDismiss: () => void }) {
  const { t, lang, fmtDate } = useT();
  const navigate = useNavigate();
  const available = languagesOf(s);
  const [language, setLanguage] = useState<Language>(available.includes(lang) ? lang : available[0]!);
  const text = s.texts[language];
  const color = ANNOUNCEMENT_TEMPLATES[s.type].color;
  const day = new Date(`${s.date}T12:00:00`);

  function prepare() {
    const prefill: SuggestionPrefill = { key: s.key, date: s.date, name: s.name[lang], form: suggestionToForm(s, language) };
    navigate('/annonces/nouvelle', { state: { suggestion: prefill } });
  }

  return (
    <Card>
      <div className="flex flex-col gap-5 md:flex-row">
        {/* Date */}
        <div className="flex w-24 shrink-0 flex-col items-center justify-center rounded-2xl py-3 text-white" style={{ background: color }}>
          <span className="text-xs font-semibold uppercase opacity-90">{fmtDate(day, { weekday: 'short' })}</span>
          <span className="text-4xl leading-tight font-extrabold">{day.getDate()}</span>
          <span className="text-sm font-semibold">{fmtDate(day, { month: 'short' })}</span>
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-slate-900">{s.name[lang]}</h3>
            <Badge className={s.daysLeft <= soonDays ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}>
              {s.daysLeft === 0 ? t('Aujourd’hui') : s.daysLeft === 1 ? t('Demain') : t('Dans {n} jours', { n: s.daysLeft })}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <TypeBadge type={s.type} />
            {s.daysOff > 0 && <Badge className="bg-sky-100 text-sky-800">{t('Jour férié · {n} jour(s)', { n: s.daysOff })}</Badge>}
            {s.verified && (
              <Badge className="bg-emerald-100 text-emerald-800">
                <span
                  className="inline-flex items-center gap-1"
                  title={
                    s.approximate
                      ? t('Date confirmée par la vérification en ligne. La date officielle peut encore varier d’un jour selon l’annonce du pays.')
                      : t('Date confirmée par la liste officielle des jours fériés.')
                  }
                >
                  <BadgeCheck className="size-3.5" /> {t('Vérifiée en ligne')}
                </span>
              </Badge>
            )}
            {s.online && <Badge className="bg-amber-100 text-amber-800">{t('Jour férié officiel (trouvé en ligne)')}</Badge>}
            {s.approximate && !s.verified && (
              <Badge className="bg-violet-100 text-violet-800">
                <span title={t('Date du calendrier de l’Hégire : elle peut varier d’un jour selon l’observation de la lune.')}>
                  {t('Date approximative')}
                </span>
              </Badge>
            )}
            {s.custom && <Badge className="bg-gold-light text-brand-darker">{t('Date ajoutée par les RH')}</Badge>}
          </div>

          {/* Annonce modèle */}
          {text && (
            <div dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language} className="rounded-xl border-s-4 bg-slate-50 px-4 py-3" style={{ borderColor: color }}>
              <p className="font-semibold text-slate-800">{text.title}</p>
              {text.body && <p className="mt-1 text-sm text-slate-600">{text.body}</p>}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex shrink-0 flex-col gap-2 md:w-52">
          {available.length > 1 && (
            <Field label={t('Langue de l’annonce')}>
              <select value={language} onChange={(e) => setLanguage(e.target.value as Language)} className={inputClass()}>
                {available.map((l) => (
                  <option key={l} value={l}>
                    {t(LANGUAGE_LABELS[l])}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Button onClick={prepare}>
            <CalendarPlus className="size-4" /> {t('Préparer l’annonce')}
          </Button>
          <Button variant="ghost" onClick={onDismiss}>
            <X className="size-4" /> {t('Ignorer')}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function DoneRow({ s, onRestore }: { s: SuggestionDto; onRestore: () => void }) {
  const { t, lang, fmtDate } = useT();
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <span className="w-28 text-sm text-slate-500">{fmtDate(new Date(`${s.date}T12:00:00`), { day: 'numeric', month: 'long' })}</span>
      <span className="flex-1 font-medium">{s.name[lang]}</span>
      {s.status === 'USED' ? (
        <>
          <Badge className="bg-emerald-100 text-emerald-800">
            <Check className="size-3.5" /> {t('Annonce créée')}
          </Badge>
          {s.contentId && (
            <Link to={`/annonces/${s.contentId}`} className="text-sm font-semibold text-brand hover:underline">
              {t('Voir l’annonce')}
            </Link>
          )}
        </>
      ) : (
        <Badge className="bg-slate-100 text-slate-500">{t('Ignorée')}</Badge>
      )}
      <Button variant="ghost" className="text-sm" onClick={onRestore}>
        <RotateCcw className="size-4" /> {t('Remettre dans la liste')}
      </Button>
    </li>
  );
}

// ---------------------------------------------------------------------
// Dates ajoutées par les RH
// ---------------------------------------------------------------------
const SUGGESTION_TYPE_HINTS: Record<(typeof SUGGESTION_TYPES)[number], string> = {
  IMPORTANT: 'Annonce importante',
  CONGRATS: 'Félicitations / vœux',
  DAY_OFF: 'Journée off / congé',
  EVENT: 'Événement',
};

const emptyDraft = (lang: Language): CustomOccasionInput => ({
  name: '',
  date: '',
  yearly: true,
  type: 'IMPORTANT',
  daysOff: 1,
  language: lang,
  title: '',
  body: '',
});

function CustomOccasions({ items, months, onChange }: { items: CustomOccasionDto[]; months: number; onChange: () => void }) {
  const { t, fmtDate } = useT();
  const [editing, setEditing] = useState<CustomOccasionDto | 'new' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function remove(c: CustomOccasionDto) {
    if (!confirm(t('Supprimer la date « {name} » ?', { name: c.name }))) return;
    await api(`/suggestions/custom/${c.id}`, { method: 'DELETE' }).catch(() => undefined);
    setMessage(t('Date supprimée.'));
    onChange();
  }

  return (
    <Card
      title={t('Dates ajoutées par les RH')}
      actions={
        editing === null && (
          <Button variant="secondary" onClick={() => setEditing('new')}>
            <Plus className="size-4" /> {t('Ajouter une date')}
          </Button>
        )
      }
    >
      <div className="space-y-4">
        <p className="flex items-start gap-2 text-sm text-slate-500">
          <Info className="mt-0.5 size-4 shrink-0" />
          {t('Ajoutez les dates propres à votre site (anniversaire de l’usine, journée portes ouvertes…). Elles seront proposées {n} mois à l’avance, comme les autres.', { n: months })}
        </p>
        {message && (
          <Alert kind="success" onClose={() => setMessage(null)}>
            {message}
          </Alert>
        )}
        {editing !== null && (
          <CustomForm
            initial={editing === 'new' ? null : editing}
            onCancel={() => setEditing(null)}
            onSaved={(text) => {
              setEditing(null);
              setMessage(text);
              onChange();
            }}
          />
        )}
        {items.length === 0 ? (
          editing === null && <p className="text-sm text-slate-400">{t('Aucune date ajoutée pour le moment.')}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="w-32 text-sm text-slate-500">
                  {fmtDate(new Date(`${c.date}T12:00:00`), c.yearly ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' })}
                </span>
                <span className="flex-1 font-medium">{c.name}</span>
                {c.yearly && <Badge className="bg-slate-100 text-slate-600">{t('Chaque année')}</Badge>}
                <TypeBadge type={c.type} />
                <Button variant="ghost" onClick={() => setEditing(c)} aria-label={t('Modifier')}>
                  <Pencil className="size-4" />
                </Button>
                <Button variant="ghost" onClick={() => void remove(c)} aria-label={t('Supprimer')}>
                  <Trash2 className="size-4 text-red-600" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function CustomForm({ initial, onCancel, onSaved }: { initial: CustomOccasionDto | null; onCancel: () => void; onSaved: (message: string) => void }) {
  const { t, lang } = useT();
  const [d, setD] = useState<CustomOccasionInput>(() => (initial ? { ...initial } : emptyDraft(lang)));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (patch: Partial<CustomOccasionInput>) => setD((x) => ({ ...x, ...patch }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = customOccasionSchema.safeParse(d);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      return;
    }
    setErrors({});
    setSaving(true);
    setError(null);
    try {
      await api(initial ? `/suggestions/custom/${initial.id}` : '/suggestions/custom', { method: initial ? 'PUT' : 'POST', body: parsed.data });
      onSaved(initial ? t('Date modifiée.') : t('Date ajoutée.'));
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
    <form onSubmit={submit} noValidate className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      {error && <Alert kind="error">{error}</Alert>}
      <div className="grid gap-4 md:grid-cols-[1fr_180px]">
        <Field label={t('Nom de la date')} required error={errors.name}>
          <input value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder={t('Ex. : anniversaire de l’usine')} className={inputClass(!!errors.name)} />
        </Field>
        <Field label={t('Date')} required error={errors.date}>
          <input type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} className={inputClass(!!errors.date)} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
        <input type="checkbox" checked={d.yearly ?? true} onChange={(e) => set({ yearly: e.target.checked })} className="size-4 accent-brand" />
        {t('Revient chaque année à la même date')}
      </label>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label={t('Modèle d’annonce')}>
          <select value={d.type} onChange={(e) => set({ type: e.target.value as CustomOccasionInput['type'] })} className={inputClass()}>
            {SUGGESTION_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(SUGGESTION_TYPE_HINTS[type])}
              </option>
            ))}
          </select>
        </Field>
        {d.type === 'DAY_OFF' && (
          <Field label={t('Nombre de jours off')} error={errors.daysOff}>
            <input type="number" min={1} max={15} value={d.daysOff ?? 1} onChange={(e) => set({ daysOff: Number(e.target.value) })} className={inputClass(!!errors.daysOff)} />
          </Field>
        )}
        <Field label={t('Langue de l’annonce')}>
          <select value={d.language} onChange={(e) => set({ language: e.target.value as Language })} className={inputClass()}>
            {LANGUAGES.map((l) => (
              <option key={l} value={l}>
                {t(LANGUAGE_LABELS[l])}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label={t('Titre de l’annonce')} required error={errors.title}>
        <input dir="auto" value={d.title} onChange={(e) => set({ title: e.target.value })} className={inputClass(!!errors.title)} />
      </Field>
      <Field label={t('Texte de l’annonce')} error={errors.body}>
        <textarea dir="auto" rows={3} value={d.body} onChange={(e) => set({ body: e.target.value })} className={cn(inputClass(!!errors.body), 'resize-y')} />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" loading={saving}>
          {initial ? t('Enregistrer') : t('Ajouter la date')}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          {t('Annuler')}
        </Button>
      </div>
    </form>
  );
}
