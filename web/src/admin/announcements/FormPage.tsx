/**
 * Création / modification d'une annonce, avec aperçu en direct.
 *
 * Boutons selon le rôle :
 *  - Administrateur / Validateur : « Publier » (diffusion immédiate) ou « Brouillon » ;
 *  - Éditeur RH : « Soumettre à validation » ou « Brouillon ».
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Eye, Lightbulb, Plus } from 'lucide-react';
import {
  ANNOUNCEMENT_TEMPLATES,
  ANNOUNCEMENT_TYPES,
  announcementInputSchema,
  CONGRATS_CATEGORIES,
  CONGRATS_CATEGORY_LABELS,
  fieldErrors,
  LANGUAGE_LABELS,
  LANGUAGES,
  MAX_PERSONS,
  type AnnouncementType,
  type ContentDto,
  type SaveAction,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { TYPE_ICONS } from '../../slides/parts';
import { useT } from '../i18n';
import { ImageUpload } from '../ImageUpload';
import { PublishActions } from '../PublishActions';
import { SlidePreview } from '../SlidePreview';
import { Alert, Button, Card, Field, Spinner, inputClass } from '../ui';
import { useOrg } from '../org';
import { TargetField } from '../ZoneTargetField';
import { BroadcastBadge, StatusBadge } from './badges';
import type { SuggestionPrefill } from '../suggestions/prefill';
import { adaptPersonsToType, emptyForm, fromDto, newPerson, toInput, toPreview, type FormState, type PersonForm } from './formState';
import { PersonFields } from './PersonFields';

const TYPE_HINTS: Record<AnnouncementType, string> = {
  NEW_JOINER: 'Présenter un ou plusieurs nouveaux collaborateurs',
  DAY_OFF: 'Annoncer une journée off ou une période de congé',
  PROMOTION: 'Féliciter un collaborateur pour sa promotion',
  IMPORTANT: 'Consigne, rappel ou information importante',
  CONGRATS: 'Naissance, mariage, réussite, ancienneté…',
  EVENT: 'Événement avec date, heure et lieu',
};

export function FormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { t } = useT();
  const { can } = useOrg();

  // Annonce préparée depuis une suggestion (date importante) : formulaire pré-rempli.
  const location = useLocation();
  const [suggestion] = useState(() => (isNew ? ((location.state as { suggestion?: SuggestionPrefill } | null)?.suggestion ?? null) : null));
  const [form, setForm] = useState<FormState | null>(isNew ? (suggestion?.form ?? emptyForm()) : null);
  const [original, setOriginal] = useState<ContentDto | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<SaveAction | 'DELETE' | null>(null);

  // Chargement de l'annonce à modifier.
  useEffect(() => {
    if (isNew) return;
    api<ContentDto>(`/contents/${id}`)
      .then((dto) => {
        setOriginal(dto);
        setForm(fromDto(dto));
      })
      .catch((err) => setMessage(err instanceof ApiError ? err.message : 'Chargement impossible'));
  }, [id, isNew]);

  const preview = useMemo(() => (form?.type ? toPreview(form) : null), [form]);

  if (!form) return message ? <Alert kind="error">{message}</Alert> : <Spinner />;

  const set = (patch: Partial<FormState>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const setPerson = (key: string, patch: Partial<PersonForm>) => set({ persons: form.persons.map((p) => (p.key === key ? { ...p, ...patch } : p)) });
  const chooseType = (type: AnnouncementType) => {
    set({ type, persons: adaptPersonsToType(form.persons, type) });
    // Les erreurs affichées concernaient l'ancien type : on repart de zéro.
    setErrors({});
    setMessage(null);
  };
  const err = (field: string) => errors[field];

  async function save(action: SaveAction) {
    if (!form) return;
    setMessage(null);
    const input = toInput(form, action);
    const parsed = announcementInputSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      setMessage('Certains champs sont à corriger (voir en rouge).');
      return;
    }
    setErrors({});
    setSaving(action);
    try {
      const saved = await api<ContentDto>(isNew ? '/contents' : `/contents/${id}`, { method: isNew ? 'POST' : 'PUT', body: input });
      // La suggestion est traitée : elle quitte la liste des dates à préparer.
      if (suggestion) {
        await api('/suggestions/decision', {
          method: 'POST',
          body: { key: suggestion.key, date: suggestion.date, status: 'USED', contentId: saved.id },
        }).catch(() => undefined);
      }
      const flash = {
        PUBLISH: t('« {title} » est publiée : les écrans se mettent à jour.', { title: saved.title }),
        SUBMIT: t('« {title} » est envoyée en validation.', { title: saved.title }),
        DRAFT: t('« {title} » est enregistrée comme brouillon.', { title: saved.title }),
      }[action];
      navigate('/annonces', { state: { flash } });
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(e.fields);
        setMessage(e.message);
      } else setMessage('Enregistrement impossible');
    } finally {
      setSaving(null);
    }
  }

  async function remove() {
    if (!original || !window.confirm(t('Supprimer définitivement « {title} » ?', { title: original.title }))) return;
    setSaving('DELETE');
    try {
      await api(`/contents/${original.id}`, { method: 'DELETE' });
      navigate('/annonces', { state: { flash: t('« {title} » a été supprimée.', { title: original.title }) } });
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : 'Suppression impossible');
      setSaving(null);
    }
  }

  // --- Étape 1 (nouvelle annonce) : choix du type ---------------------------
  if (!form.type) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <BackLink />
        <div>
          <h1 className="text-2xl font-bold">{t('Nouvelle annonce')}</h1>
          <p className="text-sm text-slate-500">{t('Choisissez le type d’annonce : chacun a son propre modèle visuel.')}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {ANNOUNCEMENT_TYPES.map((type) => {
            const tpl = ANNOUNCEMENT_TEMPLATES[type];
            const Icon = TYPE_ICONS[type];
            return (
              <button
                key={type}
                type="button"
                onClick={() => chooseType(type)}
                className="group rounded-xl border border-slate-200 bg-white p-5 text-start shadow-xs transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <span className="flex size-12 items-center justify-center rounded-xl text-white" style={{ background: tpl.color }}>
                  <Icon className="size-6" />
                </span>
                <span className="mt-4 block font-semibold text-slate-800">{t(tpl.label)}</span>
                <span className="mt-1 block text-sm text-slate-500">{t(TYPE_HINTS[type])}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // --- Étape 2 : formulaire ---------------------------------------------------
  const type = form.type;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <BackLink />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{isNew ? t('Nouvelle annonce') : t('Modifier l’annonce')}</h1>
          {original && (
            <div className="mt-1 flex items-center gap-2 text-sm text-slate-500">
              <StatusBadge status={original.status} /> <BroadcastBadge content={original} />
              <span>
                · {t('créée par {name}', { name: original.createdBy.name })}
                {original.validatedBy && ` · ${t('validée par {name}', { name: original.validatedBy.name })}`}
              </span>
            </div>
          )}
          {suggestion && (
            <p className="mt-1 flex items-center gap-2 text-sm font-medium text-gold-dark">
              <Lightbulb className="size-4" />
              {t('Préparée à partir de la suggestion « {name} » : relisez le texte et les dates avant de publier.', { name: suggestion.name })}
            </p>
          )}
        </div>
        <select
          value={type}
          onChange={(e) => chooseType(e.target.value as AnnouncementType)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-xs focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
          aria-label={t('Type d’annonce')}
        >
          {ANNOUNCEMENT_TYPES.map((ty) => (
            <option key={ty} value={ty}>
              {t(ANNOUNCEMENT_TEMPLATES[ty].label)}
            </option>
          ))}
        </select>
      </div>

      {message && (
        <Alert kind="error" onClose={() => setMessage(null)}>
          {message}
        </Alert>
      )}
      {original?.status === 'REJECTED' && original.rejectionReason && (
        <Alert kind="info">
          {t('Refusée par {name} : « {reason} ». Corrigez puis soumettez à nouveau.', { name: original.validatedBy?.name ?? '—', reason: original.rejectionReason })}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
        {/* ------------------------- Colonne formulaire ------------------------- */}
        <div className="space-y-6">
          <Card title={t('Contenu')}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                <Field label={t('Titre')} required error={err('title')} hint={`${form.title.length}/120`}>
                  <input dir="auto" value={form.title} onChange={(e) => set({ title: e.target.value })} className={inputClass(!!err('title'))} />
                </Field>
                <Field label={t('Langue de l’annonce')} hint={form.language === 'ar' ? t('Affichage de droite à gauche') : undefined}>
                  <select value={form.language} onChange={(e) => set({ language: e.target.value as FormState['language'] })} className={inputClass()}>
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {t(LANGUAGE_LABELS[l])}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label={t('Texte')} error={err('body')} hint={`${form.body.length}/600 – ${t('environ 4 lignes visibles à l’écran')}`}>
                <textarea dir="auto" rows={4} value={form.body} onChange={(e) => set({ body: e.target.value })} className={inputClass(!!err('body'))} />
              </Field>
              <Field label={t('Image (facultative)')} hint={t('Affichée à côté du texte de l’annonce')}>
                <ImageUpload variant="image" value={form.imageId} onChange={(imageId) => set({ imageId })} />
              </Field>
            </div>
          </Card>

          <TypeSpecificFields form={form} set={set} setPerson={setPerson} errors={errors} />

          <Card title={t('Diffusion')}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Début d’affichage')} required error={err('startAt')}>
                <input type="datetime-local" value={form.startAt} onChange={(e) => set({ startAt: e.target.value })} className={inputClass(!!err('startAt'))} />
              </Field>
              <Field label={t('Fin d’affichage')} error={err('endAt')} hint={t('Laisser vide : pas de date de fin')}>
                <input type="datetime-local" value={form.endAt} onChange={(e) => set({ endAt: e.target.value })} className={inputClass(!!err('endAt'))} />
              </Field>
              <Field label={t('Durée à l’écran (secondes)')} required error={err('durationSec')} hint={t('À chaque passage, entre 5 et 120 s')}>
                <input type="number" min={5} max={120} value={form.durationSec} onChange={(e) => set({ durationSec: e.target.value })} className={inputClass(!!err('durationSec'))} />
              </Field>
              <Field label={t('Priorité : {n}', { n: form.priority })} error={err('priority')} hint={t('0 = normale · 10 = passe en premier')}>
                <input type="range" min={0} max={10} value={form.priority} onChange={(e) => set({ priority: e.target.value })} className="mt-2 w-full accent-brand" />
              </Field>
              <div className="sm:col-span-2">
                <TargetField value={form} onChange={set} perms={['announcements.edit', 'announcements.publish']} errors={errors} disabled={!!original && !original.can.edit} />
              </div>
            </div>
          </Card>
        </div>

        {/* ------------------------- Colonne aperçu + actions ------------------------- */}
        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card
            title={
              <span className="flex items-center gap-2">
                <Eye className="size-4" /> {t('Aperçu à l’écran')}
              </span>
            }
          >
            {/* L'aperçu reste dans le sens de l'annonce (et non celui de l'interface). */}
            <div dir="ltr">{preview && <SlidePreview content={preview} />}</div>
            <p className="mt-2 text-xs text-slate-500">{t('L’aperçu se met à jour pendant la saisie.')}</p>
          </Card>

          <PublishActions
            original={original}
            rights={original ? original.can : { edit: can('announcements.edit'), publish: can('announcements.publish'), delete: false }}
            saving={saving}
            onSave={(a) => void save(a)}
            onDelete={() => void remove()}
          />
        </div>
      </div>
    </div>
  );
}

function BackLink() {
  const { t } = useT();
  return (
    <Link to="/annonces" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
      <ArrowLeft className="size-4 rtl:rotate-180" /> {t('Retour aux annonces')}
    </Link>
  );
}

/** Section propre au type d'annonce (personnes, dates d'événement ou de congé…). */
function TypeSpecificFields({
  form,
  set,
  setPerson,
  errors,
}: {
  form: FormState;
  set: (patch: Partial<FormState>) => void;
  setPerson: (key: string, patch: Partial<PersonForm>) => void;
  errors: Record<string, string>;
}) {
  const { t } = useT();
  const type = form.type!;
  const err = (f: string) => errors[f];
  const persons = (title: ReactNode, opts: { multiple?: boolean; optional?: boolean }) => (
    <Card title={title}>
      <div className="space-y-4">
        {err('persons') && <p className="text-sm font-medium text-red-600">{t(err('persons')!)}</p>}
        {form.persons.map((p, i) => (
          <PersonFields
            key={p.key}
            person={p}
            index={i}
            type={type}
            errors={errors}
            onChange={(patch) => setPerson(p.key, patch)}
            onRemove={opts.optional || (opts.multiple && form.persons.length > 1) ? () => set({ persons: form.persons.filter((x) => x.key !== p.key) }) : undefined}
          />
        ))}
        {((opts.multiple && form.persons.length < MAX_PERSONS) || (opts.optional && form.persons.length === 0)) && (
          <Button variant="secondary" onClick={() => set({ persons: [...form.persons, newPerson()] })}>
            <Plus className="size-4" /> {opts.optional ? t('Ajouter la personne concernée') : t('Ajouter une personne')}
          </Button>
        )}
      </div>
    </Card>
  );

  switch (type) {
    case 'NEW_JOINER':
      return persons(`${t('Nouveaux collaborateurs')} (${form.persons.length}/${MAX_PERSONS})`, { multiple: true });
    case 'PROMOTION':
      return persons(t('Personne promue'), {});
    case 'CONGRATS':
      return (
        <>
          <Card title={t('Félicitations')}>
            <Field label={t('Catégorie')} required error={err('congratsCategory')}>
              <select value={form.congratsCategory} onChange={(e) => set({ congratsCategory: e.target.value as FormState['congratsCategory'] })} className={inputClass(!!err('congratsCategory'))}>
                <option value="">{t('— Choisir —')}</option>
                {CONGRATS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {t(CONGRATS_CATEGORY_LABELS[c])}
                  </option>
                ))}
              </select>
            </Field>
          </Card>
          {persons(t('Personne concernée (facultatif)'), { optional: true })}
        </>
      );
    case 'DAY_OFF':
      return (
        <Card title={t('Dates du congé')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Du')} required error={err('offFrom')}>
              <input type="date" value={form.offFrom} onChange={(e) => set({ offFrom: e.target.value })} className={inputClass(!!err('offFrom'))} />
            </Field>
            <Field label={t('Au')} error={err('offTo')} hint={t('Laisser vide pour une seule journée')}>
              <input type="date" value={form.offTo} onChange={(e) => set({ offTo: e.target.value })} className={inputClass(!!err('offTo'))} />
            </Field>
          </div>
        </Card>
      );
    case 'EVENT':
      return (
        <Card title={t('Événement')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('Date et heure')} required error={err('eventAt')}>
              <input type="datetime-local" value={form.eventAt} onChange={(e) => set({ eventAt: e.target.value })} className={inputClass(!!err('eventAt'))} />
            </Field>
            <Field label={t('Lieu')} error={err('eventLocation')}>
              <input dir="auto" value={form.eventLocation} placeholder={t('Ex. Salle de formation')} onChange={(e) => set({ eventLocation: e.target.value })} className={inputClass(!!err('eventLocation'))} />
            </Field>
          </div>
        </Card>
      );
    default:
      return null;
  }
}
