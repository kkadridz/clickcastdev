/**
 * Création / modification d'une annonce, avec aperçu en direct.
 *
 * Boutons selon le rôle :
 *  - Administrateur / Validateur : « Publier » (diffusion immédiate) ou « Brouillon » ;
 *  - Éditeur RH : « Soumettre à validation » ou « Brouillon ».
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Eye, Plus } from 'lucide-react';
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
import { ImageUpload } from '../ImageUpload';
import { PublishActions } from '../PublishActions';
import { ZoneTargetField } from '../ZoneTargetField';
import { SlidePreview } from '../SlidePreview';
import { Alert, Button, Card, Field, Spinner, inputClass } from '../ui';
import { BroadcastBadge, StatusBadge } from './badges';
import {
  adaptPersonsToType,
  emptyForm,
  fromDto,
  newPerson,
  toInput,
  toPreview,
  type FormState,
  type PersonForm,
} from './formState';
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

  const [form, setForm] = useState<FormState | null>(isNew ? emptyForm() : null);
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
  const setPerson = (key: string, patch: Partial<PersonForm>) =>
    set({ persons: form.persons.map((p) => (p.key === key ? { ...p, ...patch } : p)) });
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
      const saved = await api<ContentDto>(isNew ? '/contents' : `/contents/${id}`, {
        method: isNew ? 'POST' : 'PUT',
        body: input,
      });
      const flash = {
        PUBLISH: `« ${saved.title} » est publiée : les écrans se mettent à jour.`,
        SUBMIT: `« ${saved.title} » est envoyée en validation.`,
        DRAFT: `« ${saved.title} » est enregistrée comme brouillon.`,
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
    if (!original || !window.confirm(`Supprimer définitivement « ${original.title} » ?`)) return;
    setSaving('DELETE');
    try {
      await api(`/contents/${original.id}`, { method: 'DELETE' });
      navigate('/annonces', { state: { flash: `« ${original.title} » a été supprimée.` } });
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
          <h1 className="text-2xl font-bold">Nouvelle annonce</h1>
          <p className="text-sm text-slate-500">Choisissez le type d’annonce : chacun a son propre modèle visuel.</p>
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
                <span className="mt-4 block font-semibold text-slate-800">{tpl.label}</span>
                <span className="mt-1 block text-sm text-slate-500">{TYPE_HINTS[type]}</span>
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
          <h1 className="text-2xl font-bold">{isNew ? 'Nouvelle annonce' : 'Modifier l’annonce'}</h1>
          {original && (
            <div className="mt-1 flex items-center gap-2 text-sm text-slate-500">
              <StatusBadge status={original.status} /> <BroadcastBadge content={original} />
              <span>
                · créée par {original.createdBy.name}
                {original.validatedBy && ` · validée par ${original.validatedBy.name}`}
              </span>
            </div>
          )}
        </div>
        <select
          value={type}
          onChange={(e) => chooseType(e.target.value as AnnouncementType)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800 shadow-xs focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none"
          aria-label="Type d’annonce"
        >
          {ANNOUNCEMENT_TYPES.map((t) => (
            <option key={t} value={t}>
              {ANNOUNCEMENT_TEMPLATES[t].label}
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
        <Alert kind="info">Refusée par {original.validatedBy?.name} : « {original.rejectionReason} ». Corrigez puis soumettez à nouveau.</Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)]">
        {/* ------------------------- Colonne formulaire ------------------------- */}
        <div className="space-y-6">
          <Card title="Contenu">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                <Field label="Titre" required error={err('title')} hint={`${form.title.length}/120`}>
                  <input dir="auto" value={form.title} onChange={(e) => set({ title: e.target.value })} className={inputClass(!!err('title'))} />
                </Field>
                <Field label="Langue" hint={form.language === 'ar' ? 'Affichage de droite à gauche' : undefined}>
                  <select value={form.language} onChange={(e) => set({ language: e.target.value as FormState['language'] })} className={inputClass()}>
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {LANGUAGE_LABELS[l]}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Texte" error={err('body')} hint={`${form.body.length}/600 – environ 4 lignes visibles à l’écran`}>
                <textarea dir="auto" rows={4} value={form.body} onChange={(e) => set({ body: e.target.value })} className={inputClass(!!err('body'))} />
              </Field>
              <Field label="Image (facultative)" hint="Affichée à droite de l’annonce">
                <ImageUpload variant="image" value={form.imageId} onChange={(imageId) => set({ imageId })} />
              </Field>
            </div>
          </Card>

          <TypeSpecificFields form={form} set={set} setPerson={setPerson} errors={errors} />

          <Card title="Diffusion">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Début d’affichage" required error={err('startAt')}>
                <input type="datetime-local" value={form.startAt} onChange={(e) => set({ startAt: e.target.value })} className={inputClass(!!err('startAt'))} />
              </Field>
              <Field label="Fin d’affichage" error={err('endAt')} hint="Laisser vide : pas de date de fin">
                <input type="datetime-local" value={form.endAt} onChange={(e) => set({ endAt: e.target.value })} className={inputClass(!!err('endAt'))} />
              </Field>
              <Field label="Durée à l’écran (secondes)" required error={err('durationSec')} hint="À chaque passage, entre 5 et 120 s">
                <input type="number" min={5} max={120} value={form.durationSec} onChange={(e) => set({ durationSec: e.target.value })} className={inputClass(!!err('durationSec'))} />
              </Field>
              <Field label={`Priorité : ${form.priority}`} error={err('priority')} hint="0 = normale · 10 = passe en premier">
                <input type="range" min={0} max={10} value={form.priority} onChange={(e) => set({ priority: e.target.value })} className="mt-2 w-full accent-brand" />
              </Field>
              <div className="sm:col-span-2">
                <ZoneTargetField targetAll={form.targetAll} zoneIds={form.zoneIds} onChange={set} error={err('zoneIds')} />
              </div>
            </div>
          </Card>
        </div>

        {/* ------------------------- Colonne aperçu + actions ------------------------- */}
        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <Card title={<span className="flex items-center gap-2"><Eye className="size-4" /> Aperçu à l’écran</span>}>
            {preview && <SlidePreview content={preview} />}
            <p className="mt-2 text-xs text-slate-500">L’aperçu se met à jour pendant la saisie.</p>
          </Card>

          <PublishActions original={original} saving={saving} onSave={(a) => void save(a)} onDelete={() => void remove()} />
        </div>
      </div>
    </div>
  );
}

function BackLink() {
  return (
    <Link to="/annonces" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
      <ArrowLeft className="size-4" /> Retour aux annonces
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
  const type = form.type!;
  const err = (f: string) => errors[f];
  const persons = (title: ReactNode, opts: { multiple?: boolean; optional?: boolean }) => (
    <Card title={title}>
      <div className="space-y-4">
        {err('persons') && <p className="text-sm font-medium text-red-600">{err('persons')}</p>}
        {form.persons.map((p, i) => (
          <PersonFields
            key={p.key}
            person={p}
            index={i}
            type={type}
            errors={errors}
            onChange={(patch) => setPerson(p.key, patch)}
            onRemove={
              opts.optional || (opts.multiple && form.persons.length > 1)
                ? () => set({ persons: form.persons.filter((x) => x.key !== p.key) })
                : undefined
            }
          />
        ))}
        {((opts.multiple && form.persons.length < MAX_PERSONS) || (opts.optional && form.persons.length === 0)) && (
          <Button variant="secondary" onClick={() => set({ persons: [...form.persons, newPerson()] })}>
            <Plus className="size-4" /> {opts.optional ? 'Ajouter la personne concernée' : 'Ajouter une personne'}
          </Button>
        )}
      </div>
    </Card>
  );

  switch (type) {
    case 'NEW_JOINER':
      return persons(`Nouveaux collaborateurs (${form.persons.length}/${MAX_PERSONS})`, { multiple: true });
    case 'PROMOTION':
      return persons('Personne promue', {});
    case 'CONGRATS':
      return (
        <>
          <Card title="Félicitations">
            <Field label="Catégorie" required error={err('congratsCategory')}>
              <select value={form.congratsCategory} onChange={(e) => set({ congratsCategory: e.target.value as FormState['congratsCategory'] })} className={inputClass(!!err('congratsCategory'))}>
                <option value="">— Choisir —</option>
                {CONGRATS_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CONGRATS_CATEGORY_LABELS[c]}
                  </option>
                ))}
              </select>
            </Field>
          </Card>
          {persons('Personne concernée (facultatif)', { optional: true })}
        </>
      );
    case 'DAY_OFF':
      return (
        <Card title="Dates du congé">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Du" required error={err('offFrom')}>
              <input type="date" value={form.offFrom} onChange={(e) => set({ offFrom: e.target.value })} className={inputClass(!!err('offFrom'))} />
            </Field>
            <Field label="Au" error={err('offTo')} hint="Laisser vide pour une seule journée">
              <input type="date" value={form.offTo} onChange={(e) => set({ offTo: e.target.value })} className={inputClass(!!err('offTo'))} />
            </Field>
          </div>
        </Card>
      );
    case 'EVENT':
      return (
        <Card title="Événement">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date et heure" required error={err('eventAt')}>
              <input type="datetime-local" value={form.eventAt} onChange={(e) => set({ eventAt: e.target.value })} className={inputClass(!!err('eventAt'))} />
            </Field>
            <Field label="Lieu" error={err('eventLocation')}>
              <input dir="auto" value={form.eventLocation} placeholder="Ex. Salle de formation" onChange={(e) => set({ eventLocation: e.target.value })} className={inputClass(!!err('eventLocation'))} />
            </Field>
          </div>
        </Card>
      );
    default:
      return null;
  }
}
