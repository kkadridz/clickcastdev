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
  ANNOUNCEMENT_GROUPS,
  ANNOUNCEMENT_TEMPLATES,
  announcementInputSchema,
  CONGRATS_CATEGORIES,
  CONGRATS_CATEGORY_LABELS,
  fieldErrors,
  LANGUAGE_LABELS,
  LANGUAGES,
  MAX_PERSONS,
  BODY_MAX,
  PROFILE_BODY_MAX,
  WELCOME_LAYOUT_HINTS,
  WELCOME_LAYOUT_LABELS,
  WELCOME_LAYOUTS,
  type AnnouncementType,
  type ContentDto,
  type SaveAction,
  type WelcomeLayout,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn, TYPE_ICONS } from '../../slides/parts';
import { useT } from '../i18n';
import { ImageUpload } from '../ImageUpload';
import { PublishActions } from '../PublishActions';
import { SlidePreview } from '../SlidePreview';
import { FullScreenPreviewButton } from '../FullScreenPreview';
import { Slide } from '../../slides';
import { Alert, Button, Card, Field, Spinner, inputClass } from '../ui';
import { useOrg } from '../org';
import { TargetField } from '../ZoneTargetField';
import { BroadcastBadge, StatusBadge } from './badges';
import type { SuggestionPrefill } from '../suggestions/prefill';
import { NO_IMAGE_TYPES, adaptDetailsToType, adaptPersonsToType, emptyForm, fromDto, newPerson, toInput, toPreview, type FormState, type PersonForm } from './formState';
import { PersonFields } from './PersonFields';
import { DetailFields } from './DetailFields';

const TYPE_HINTS: Record<AnnouncementType, string> = {
  NEW_JOINER: 'Présenter un ou plusieurs nouveaux collaborateurs',
  DAY_OFF: 'Annoncer une journée off ou une période de congé',
  PROMOTION: 'Féliciter un collaborateur pour sa promotion',
  IMPORTANT: 'Consigne, rappel ou information importante',
  CONGRATS: 'Naissance, mariage, réussite, ancienneté…',
  EVENT: 'Événement avec date, heure et lieu',
  SAFETY: 'Équipements obligatoires en pictogrammes, zone concernée',
  VISIT: 'Visite client, audit ou délégation : date, visiteurs, consignes',
  TEAM_RECORD: 'Saluer la performance d’une équipe ou d’une ligne',
  NEW_PRODUCT: 'Photo, nom et date de lancement d’un produit',
  CANTEEN_MENU: 'Menu du jour ou de la semaine',
  TRAINING: 'Session de formation : date, salle, formateur, public',
  JOB_OFFER: 'Poste ouvert en interne, date limite, contact',
  ADMIN_REMINDER: 'Paie, documents à rendre, visite médicale… avec date limite',
  COUNTDOWN: '« Plus que X jours avant… », mis à jour chaque jour',
  RETIREMENT: 'Dire au revoir et merci à un collègue',
  CONDOLENCES: 'Message sobre, sans animation',
  OCCASION: 'Ramadan, Aïd, Yennayer, 1er Novembre… vœux et horaires',
  SOLIDARITY: 'Don du sang, collecte, journée verte',
};

/** Libellé du champ « Texte » quand il a un sens particulier pour le type. */
const BODY_LABELS: Partial<Record<AnnouncementType, string>> = {
  SAFETY: 'Consigne',
  VISIT: 'Consignes de préparation',
  JOB_OFFER: 'Missions et profil recherché',
  OCCASION: 'Vœux',
  CONDOLENCES: 'Message',
  RETIREMENT: 'Mot de remerciement',
};

/** Indication sous le champ « Image » quand l'image a un rôle particulier. */
const IMAGE_HINTS: Partial<Record<AnnouncementType, string>> = {
  TEAM_RECORD: 'Photo de l’équipe, affichée à côté du texte',
  NEW_PRODUCT: 'Photo du produit (de préférence sur fond transparent, PNG), posée sur un socle',
  CANTEEN_MENU: 'Photo d’un plat, affichée en rond sur l’ardoise',
  VISIT: 'Logo du client ou de l’organisme, affiché sur le badge visiteur',
  JOB_OFFER: 'Photo d’ambiance, en fond du volet « Nous recrutons »',
};

/** Types dont le contenu est dense : un peu plus de temps à l'écran par défaut. */
const LONGER_TYPES: readonly AnnouncementType[] = ['CANTEEN_MENU', 'TRAINING', 'JOB_OFFER'];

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
    set({
      type,
      persons: adaptPersonsToType(form.persons, type),
      details: adaptDetailsToType(form.details, type),
      durationSec: LONGER_TYPES.includes(type) && form.durationSec === '10' ? '15' : form.durationSec,
    });
    // Les erreurs affichées concernaient l'ancien type : on repart de zéro.
    setErrors({});
    setMessage(null);
  };
  const err = (field: string) => errors[field];
  const profile = form.type === 'NEW_JOINER' && form.layout === 'PROFILE';
  /** Changement de modèle de « Bienvenue » : une seule personne et un affichage plus long pour le portrait. */
  const chooseLayout = (layout: WelcomeLayout) =>
    set(
      layout === 'PROFILE'
        ? { layout, persons: form.persons.slice(0, 1).length ? form.persons.slice(0, 1) : [newPerson()], durationSec: Number(form.durationSec) < 25 ? '30' : form.durationSec }
        : { layout },
    );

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
        {ANNOUNCEMENT_GROUPS.map((group) => (
          <section key={group.label} className="space-y-3">
            <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">{t(group.label)}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.types.map((type) => {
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
          </section>
        ))}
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
          {ANNOUNCEMENT_GROUPS.map((group) => (
            <optgroup key={group.label} label={t(group.label)}>
              {group.types.map((ty) => (
                <option key={ty} value={ty}>
                  {t(ANNOUNCEMENT_TEMPLATES[ty].label)}
                </option>
              ))}
            </optgroup>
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
          {form.type === 'NEW_JOINER' && <WelcomeLayoutPicker value={form.layout} onChange={chooseLayout} />}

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
              {profile ? (
                <Field
                  label={t('Parcours et présentation')}
                  error={err('body')}
                  hint={`${form.body.length}/${PROFILE_BODY_MAX} – ${t('Laissez une ligne vide entre les paragraphes ; entourez un mot de **deux astérisques** pour l’écrire en gras.')}`}
                >
                  <textarea dir="auto" rows={12} value={form.body} onChange={(e) => set({ body: e.target.value })} className={inputClass(!!err('body'))} />
                </Field>
              ) : (
                <Field label={t(BODY_LABELS[type] ?? 'Texte')} error={err('body')} hint={`${form.body.length}/${BODY_MAX} – ${t('environ 4 lignes visibles à l’écran')}`}>
                  <textarea dir="auto" rows={4} value={form.body} onChange={(e) => set({ body: e.target.value })} className={inputClass(!!err('body'))} />
                </Field>
              )}
              {!profile && !NO_IMAGE_TYPES.includes(type) && (
                <Field label={t('Image (facultative)')} hint={t(IMAGE_HINTS[type] ?? 'Affichée à côté du texte de l’annonce')}>
                  <ImageUpload variant="image" value={form.imageId} onChange={(imageId) => set({ imageId })} />
                </Field>
              )}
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
            {preview && (
              <FullScreenPreviewButton className="mt-3 w-full justify-center">
                <Slide content={preview} now={new Date()} />
              </FullScreenPreviewButton>
            )}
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
            compact={type === 'NEW_JOINER' && form.layout === 'PROFILE'}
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
      return form.layout === 'PROFILE'
        ? persons(t('Nouveau collaborateur'), {})
        : persons(`${t('Nouveaux collaborateurs')} (${form.persons.length}/${MAX_PERSONS})`, { multiple: true });
    case 'PROMOTION':
      return persons(t('Personne promue'), {});
    case 'RETIREMENT':
      return (
        <>
          {persons(t('Collègue qui part à la retraite'), {})}
          <Card title={t('Carrière')}>
            <Field label={t('Années de service')} error={err('details.years')} hint={t('Facultatif : affiché « 32 ans de service »')}>
              <input
                type="number"
                min={0}
                max={70}
                value={form.details.years}
                onChange={(e) => set({ details: { ...form.details, years: e.target.value } })}
                className={cn(inputClass(!!err('details.years')), 'sm:w-40')}
              />
            </Field>
          </Card>
        </>
      );
    case 'CONDOLENCES':
      return persons(t('Personne concernée (facultatif)'), { optional: true });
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
      return <DetailFields form={form} set={set} errors={errors} />;
  }
}

/** Choix du modèle de l'annonce « Bienvenue ». */
function WelcomeLayoutPicker({ value, onChange }: { value: WelcomeLayout; onChange: (layout: WelcomeLayout) => void }) {
  const { t } = useT();
  return (
    <Card title={t('Modèle de bienvenue')}>
      <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('Modèle de bienvenue')}>
        {WELCOME_LAYOUTS.map((layout) => (
          <button
            key={layout}
            type="button"
            role="radio"
            aria-checked={value === layout}
            onClick={() => onChange(layout)}
            className={cn(
              'flex gap-3 rounded-xl border-2 p-4 text-start transition-colors',
              value === layout ? 'border-brand bg-brand/5' : 'border-slate-200 hover:border-slate-300',
            )}
          >
            {/* Miniature du modèle */}
            <span aria-hidden className="flex h-14 w-20 shrink-0 overflow-hidden rounded-md border border-slate-200">
              {layout === 'STANDARD' ? (
                <span className="flex flex-1 items-end gap-1 bg-[#16a34a] p-1.5">
                  <span className="h-6 flex-1 rounded-sm bg-white/90" />
                  <span className="h-6 flex-1 rounded-sm bg-white/90" />
                  <span className="h-6 flex-1 rounded-sm bg-white/90" />
                </span>
              ) : (
                <span className="flex flex-1 flex-col gap-1 bg-[#fbf7f0] p-1.5">
                  <span className="mx-auto h-1 w-10 rounded-full bg-brand" />
                  <span className="flex flex-1 gap-1">
                    <span className="w-5 rounded-sm border border-gold bg-slate-300" />
                    <span className="flex flex-1 flex-col gap-0.5">
                      <span className="h-0.5 rounded bg-slate-400" />
                      <span className="h-0.5 rounded bg-slate-400" />
                      <span className="h-0.5 rounded bg-slate-400" />
                      <span className="h-0.5 w-2/3 rounded bg-slate-400" />
                    </span>
                  </span>
                </span>
              )}
            </span>
            <span>
              <span className="block font-semibold text-slate-800">{t(WELCOME_LAYOUT_LABELS[layout])}</span>
              <span className="mt-0.5 block text-sm text-slate-500">{t(WELCOME_LAYOUT_HINTS[layout])}</span>
            </span>
          </button>
        ))}
      </div>
    </Card>
  );
}
