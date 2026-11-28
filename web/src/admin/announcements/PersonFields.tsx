/**
 * Champs d'une personne citée dans une annonce (nouvel arrivant, promotion,
 * félicitations, retraite, condoléances). Les champs affichés dépendent du type d'annonce.
 */
import { Trash2 } from 'lucide-react';
import type { AnnouncementType } from '@baladna/shared';
import { useT } from '../i18n';
import { ImageUpload } from '../ImageUpload';
import { Field, inputClass } from '../ui';
import type { PersonForm } from './formState';

export function PersonFields({
  person,
  index,
  type,
  errors,
  onChange,
  onRemove,
  compact = false,
}: {
  /** Modèle « Portrait et parcours » : ni date d'arrivée ni petit message (le parcours suffit). */
  compact?: boolean;
  person: PersonForm;
  index: number;
  type: AnnouncementType;
  errors: Record<string, string>;
  onChange: (patch: Partial<PersonForm>) => void;
  onRemove?: () => void;
}) {
  const { t } = useT();
  const err = (field: string) => errors[`persons.${index}.${field}`];
  const text = (field: keyof PersonForm, label: string, opts: { required?: boolean; placeholder?: string; hint?: string } = {}) => (
    <Field label={label} required={opts.required} error={err(field)} hint={opts.hint}>
      <input value={person[field] as string} placeholder={opts.placeholder} onChange={(e) => onChange({ [field]: e.target.value })} className={inputClass(!!err(field))} dir="auto" />
    </Field>
  );

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-4">
      <div className="mb-3 flex items-center justify-between">
        {/* Portrait et parcours : photo entière (proportions d'origine) ; sinon recadrée en carré pour les vignettes rondes. */}
        <ImageUpload variant={compact ? 'image' : 'photo'} value={person.photoId} onChange={(photoId) => onChange({ photoId })} />
        {onRemove && (
          <button type="button" onClick={onRemove} className="rounded-md p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={t('Retirer cette personne')}>
            <Trash2 className="size-4" />
          </button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {text('fullName', t('Nom complet'), { required: true, placeholder: t('Ex. Amina Benali') })}
        {text('jobTitle', type === 'PROMOTION' ? t('Ancien poste') : t('Poste'), { placeholder: t('Ex. Technicienne qualité') })}
        {type === 'PROMOTION' && text('newJobTitle', t('Nouveau poste'), { required: true, placeholder: t('Ex. Responsable de production') })}
        {text('department', t('Service'), { placeholder: t('Ex. Production') })}
        {type === 'NEW_JOINER' && !compact && (
          <Field label={t('Date d’arrivée')} error={err('arrivalDate')}>
            <input type="date" value={person.arrivalDate} onChange={(e) => onChange({ arrivalDate: e.target.value })} className={inputClass(!!err('arrivalDate'))} />
          </Field>
        )}
        {(type === 'NEW_JOINER' || type === 'PROMOTION') && !compact && text('message', t('Petit message'), { placeholder: t('Ex. Ravie de rejoindre l’équipe !'), hint: t('160 caractères maximum') })}
      </div>
    </div>
  );
}
