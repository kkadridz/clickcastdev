/**
 * Champs propres aux types d'annonce ajoutés après les 6 premiers
 * (consigne de sécurité, menu, formation…).
 * Ils remplissent form.details ; voir formState.ts pour l'envoi à l'API.
 */
import type { ReactNode } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  FLAVOR_LABELS,
  FLAVORS,
  MAX_DETAIL_ROWS,
  OCCASION_KINDS,
  OCCASION_LABELS,
  PPE_ITEMS,
  PPE_LABELS,
  SOLIDARITY_KIND_LABELS,
  SOLIDARITY_KINDS,
  VISIT_KIND_LABELS,
  VISIT_KINDS,
} from '@baladna/shared';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { Button, Card, Field, inputClass } from '../ui';
import { newRow, type DetailsForm, type FormState, type RowForm } from './formState';

type Props = {
  form: FormState;
  set: (patch: Partial<FormState>) => void;
  errors: Record<string, string>;
};

export function DetailFields({ form, set, errors }: Props) {
  const { t } = useT();
  const d = form.details;
  const type = form.type!;
  const err = (f: string) => errors[f];
  const derr = (f: string) => errors[`details.${f}`];
  const setD = (patch: Partial<DetailsForm>) => set({ details: { ...d, ...patch } });

  const text = (field: keyof DetailsForm, label: string, opts: { required?: boolean; placeholder?: string; hint?: string } = {}) => (
    <Field label={label} required={opts.required} error={derr(field)} hint={opts.hint}>
      <input dir="auto" value={d[field] as string} placeholder={opts.placeholder} onChange={(e) => setD({ [field]: e.target.value })} className={inputClass(!!derr(field))} />
    </Field>
  );
  const date = (label: string, hint?: string, required = false) => (
    <Field label={label} required={required} error={derr('date')} hint={hint}>
      <input type="date" value={d.date} onChange={(e) => setD({ date: e.target.value })} className={inputClass(!!derr('date'))} />
    </Field>
  );
  const eventAt = (label: string) => (
    <Field label={label} required error={err('eventAt')}>
      <input type="datetime-local" value={form.eventAt} onChange={(e) => set({ eventAt: e.target.value })} className={inputClass(!!err('eventAt'))} />
    </Field>
  );
  const location = (label: string, placeholder: string) => (
    <Field label={label} error={err('eventLocation')}>
      <input dir="auto" value={form.eventLocation} placeholder={placeholder} onChange={(e) => set({ eventLocation: e.target.value })} className={inputClass(!!err('eventLocation'))} />
    </Field>
  );
  const select = <K extends 'visitKind' | 'occasion' | 'solidarityKind' | 'flavor'>(
    field: K,
    label: string,
    values: readonly string[],
    labels: Record<string, string>,
  ) => (
    <Field label={label} required error={derr(field)}>
      <select value={d[field]} onChange={(e) => setD({ [field]: e.target.value } as Partial<DetailsForm>)} className={inputClass(!!derr(field))}>
        <option value="">{t('— Choisir —')}</option>
        {values.map((v) => (
          <option key={v} value={v}>
            {t(labels[v]!)}
          </option>
        ))}
      </select>
    </Field>
  );
  const grid = (title: ReactNode, children: ReactNode) => (
    <Card title={title}>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );

  switch (type) {
    case 'SAFETY':
      return (
        <Card title={t('Consigne de sécurité')}>
          <div className="space-y-4">
            <Field label={t('Équipements obligatoires')} hint={t('Cochez les équipements à porter : ils s’affichent en pictogrammes.')}>
              <div className="grid gap-2 sm:grid-cols-3">
                {PPE_ITEMS.map((item) => {
                  const on = d.ppe.includes(item);
                  return (
                    <label
                      key={item}
                      className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm', on ? 'border-brand bg-brand/5 font-medium' : 'border-slate-200 hover:border-slate-300')}
                    >
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => setD({ ppe: on ? d.ppe.filter((x) => x !== item) : PPE_ITEMS.filter((x) => x === item || d.ppe.includes(x)) })}
                        className="size-4 accent-brand"
                      />
                      {t(PPE_LABELS[item])}
                    </label>
                  );
                })}
              </div>
            </Field>
            {location(t('Zone concernée (facultatif)'), t('Ex. Ligne de conditionnement'))}
          </div>
        </Card>
      );

    case 'VISIT':
      return grid(
        t('Visite ou audit'),
        <>
          {select('visitKind', t('Type de visite'), VISIT_KINDS, VISIT_KIND_LABELS)}
          {eventAt(t('Date et heure de la visite'))}
          {text('visitors', t('Visiteurs'), { placeholder: t('Ex. Auditeurs FSSC 22000 – Bureau Veritas') })}
          {location(t('Zones visitées'), t('Ex. Réception lait, ligne yaourt, laboratoire'))}
        </>,
      );

    case 'TEAM_RECORD':
      return grid(
        t('Record ou réussite'),
        <>
          {text('team', t('Équipe ou ligne'), { placeholder: t('Ex. Ligne 3 – Équipe B') })}
          {text('achievement', t('Performance réalisée'), { required: true, placeholder: t('Ex. 52 000 pots en un poste') })}
        </>,
      );

    case 'NEW_PRODUCT':
      return grid(
        t('Nouveau produit'),
        <>
          {text('productName', t('Nom du produit'), { required: true, placeholder: t('Ex. Yaourt à boire fraise 1 L') })}
          {date(t('Date de lancement'), t('Facultatif'))}
          <div className="sm:col-span-2">
            <Field label={t('Saveur')} hint={t('Donne les couleurs de l’écran (nature : blanc et bleu, fraise : rose, chocolat : brun…)')}>
              <select value={d.flavor} onChange={(e) => setD({ flavor: e.target.value as DetailsForm['flavor'] })} className={inputClass()}>
                <option value="">{t('Nature (par défaut)')}</option>
                {FLAVORS.filter((f) => f !== 'NATURE').map((f) => (
                  <option key={f} value={f}>
                    {t(FLAVOR_LABELS[f])}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        </>,
      );

    case 'CANTEEN_MENU':
      return (
        <RowsEditor
          title={t('Menu')}
          rows={d.rows}
          onChange={(rows) => setD({ rows })}
          error={derr('rows')}
          labelName={t('Catégorie ou jour')}
          valueName={t('Plats')}
          labelPlaceholder={t('Ex. Plat principal, ou Lundi')}
          valuePlaceholder={t('Ex. Couscous au poulet')}
          multiline
          hint={t('À gauche la catégorie (Entrée, Plat principal, Dessert…) ou le jour ; à droite les plats, un par ligne (touche Entrée pour passer à la ligne). Tout est modifiable.')}
        />
      );

    case 'TRAINING':
      return grid(
        t('Formation'),
        <>
          {eventAt(t('Date et heure'))}
          {location(t('Salle'), t('Ex. Salle de formation'))}
          {text('trainer', t('Formateur'), { placeholder: t('Ex. Service qualité') })}
          {text('audience', t('Public visé'), { placeholder: t('Ex. Chefs d’équipe production') })}
        </>,
      );

    case 'JOB_OFFER':
      return grid(
        t('Offre d’emploi'),
        <>
          {text('position', t('Poste à pourvoir'), { required: true, placeholder: t('Ex. Technicien de maintenance') })}
          {text('department', t('Service'), { placeholder: t('Ex. Maintenance') })}
          {date(t('Date limite de candidature'), t('Facultatif'))}
          {text('contact', t('Contact'), { placeholder: t('Ex. Service RH – bureau 12') })}
        </>,
      );

    case 'ADMIN_REMINDER':
      return grid(t('Rappel'), date(t('Date limite'), t('Affichée en grand, avec « dans X jours »')));

    case 'COUNTDOWN':
      return grid(
        t('Compte à rebours'),
        <>
          {eventAt(t('Date visée'))}
          <p className="self-center text-sm text-slate-500">
            {t('L’écran affiche « Plus que X jours » et se met à jour chaque jour. Sans date de fin, l’annonce disparaît le soir du jour J.')}
          </p>
        </>,
      );

    case 'OCCASION':
      return (
        <>
          <Card title={t('Occasion')}>{select('occasion', t('Occasion'), OCCASION_KINDS, OCCASION_LABELS)}</Card>
          <RowsEditor
            title={t('Horaires spéciaux (facultatif)')}
            rows={d.rows}
            onChange={(rows) => setD({ rows })}
            error={derr('rows')}
            labelName={t('Service ou équipe')}
            valueName={t('Horaire')}
            labelPlaceholder={t('Ex. Administration')}
            valuePlaceholder={t('Ex. 08:00 – 14:00')}
          />
        </>
      );

    case 'SOLIDARITY':
      return grid(
        t('Action solidaire'),
        <>
          {select('solidarityKind', t('Type d’action'), SOLIDARITY_KINDS, SOLIDARITY_KIND_LABELS)}
          <Field label={t('Date et heure (facultatif)')} error={err('eventAt')}>
            <input type="datetime-local" value={form.eventAt} onChange={(e) => set({ eventAt: e.target.value })} className={inputClass(!!err('eventAt'))} />
          </Field>
          {location(t('Lieu'), t('Ex. Infirmerie de l’usine'))}
          {text('howTo', t('Comment participer'), { placeholder: t('Ex. Inscription auprès du service RH') })}
        </>,
      );

    default:
      return null;
  }
}

/** Liste de lignes « libellé → texte » (menu, lignes de bus, horaires). */
function RowsEditor({
  title,
  rows,
  onChange,
  error,
  labelName,
  valueName,
  labelPlaceholder,
  valuePlaceholder,
  multiline = false,
  hint,
}: {
  title: string;
  rows: RowForm[];
  onChange: (rows: RowForm[]) => void;
  error?: string;
  labelName: string;
  valueName: string;
  labelPlaceholder: string;
  valuePlaceholder: string;
  multiline?: boolean;
  hint?: string;
}) {
  const { t } = useT();
  const patch = (key: string, p: Partial<RowForm>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));
  return (
    <Card title={`${title} (${rows.length}/${MAX_DETAIL_ROWS})`}>
      <div className="space-y-3">
        {hint && <p className="text-sm text-slate-500">{hint}</p>}
        {error && <p className="text-sm font-medium text-red-600">{t(error)}</p>}
        {rows.length > 0 && (
          <div className="hidden grid-cols-[2fr_3fr_auto] gap-2 text-xs font-semibold text-slate-500 sm:grid">
            <span>{labelName}</span>
            <span>{valueName}</span>
            <span className="w-8" />
          </div>
        )}
        {rows.map((r, i) => (
          // Grille : la colonne « texte » (plats, horaires…) garde toujours une largeur confortable.
          <div key={r.key} className="grid grid-cols-[1fr_auto] items-start gap-2 sm:grid-cols-[2fr_3fr_auto]">
            <input
              dir="auto"
              aria-label={`${labelName} ${i + 1}`}
              value={r.label}
              placeholder={labelPlaceholder}
              onChange={(e) => patch(r.key, { label: e.target.value })}
              className={cn(inputClass(), 'min-w-0')}
            />
            {multiline ? (
              <textarea
                dir="auto"
                rows={Math.min(6, Math.max(3, r.value.split('\n').length + 1))}
                aria-label={`${valueName} ${i + 1}`}
                value={r.value}
                placeholder={valuePlaceholder}
                onChange={(e) => patch(r.key, { value: e.target.value })}
                className={cn(inputClass(), 'col-span-2 min-w-0 resize-y sm:col-span-1')}
              />
            ) : (
              <input
                dir="auto"
                aria-label={`${valueName} ${i + 1}`}
                value={r.value}
                placeholder={valuePlaceholder}
                onChange={(e) => patch(r.key, { value: e.target.value })}
                className={cn(inputClass(), 'col-span-2 min-w-0 sm:col-span-1')}
              />
            )}
            <button
              type="button"
              onClick={() => onChange(rows.filter((x) => x.key !== r.key))}
              className="col-start-2 row-start-1 mt-1 rounded-md p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 sm:col-start-3"
              aria-label={t('Retirer la ligne {n}', { n: i + 1 })}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        {rows.length < MAX_DETAIL_ROWS && (
          <Button variant="secondary" onClick={() => onChange([...rows, newRow()])}>
            <Plus className="size-4" /> {t('Ajouter une ligne')}
          </Button>
        )}
      </div>
    </Card>
  );
}
