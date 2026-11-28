/**
 * Ajout / modification d'une présentation (PDF).
 *
 * Réglages : mode d'affichage (avec les annonces, ou uniquement la présentation, en priorité
 * absolue) ; défilement automatique (délai par page, en secondes ou en minutes) ou
 * manuel (touches du clavier de l'écran) ; période d'affichage, priorité, ciblage.
 * L'aperçu à droite montre exactement le rendu sur les écrans (cadre Baladna ClickCast),
 * avec des boutons pour feuilleter les pages.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Crown, Keyboard, MonitorPlay, Repeat, Timer } from 'lucide-react';
import {
  documentInputSchema,
  fieldErrors,
  LANGUAGE_LABELS,
  LANGUAGES,
  MANUAL_IDLE_SEC,
  type AdvanceMode,
  type DisplayMode,
  type ContentDto,
  type DocumentInput,
  type Language,
  type MediaInfoDto,
  type PlayerContent,
  type SaveAction,
  type TargetMode,
} from '@baladna/shared';
import { mediaUrl, api, ApiError } from '../../lib/api';
import { DocumentSlide } from '../../slides/DocumentSlide';
import { cn } from '../../slides/parts';
import { emptyForm, toDateTimeInput } from '../announcements/formState';
import { BroadcastBadge, StatusBadge } from '../announcements/badges';
import { useT } from '../i18n';
import { PublishActions } from '../PublishActions';
import { useOrg } from '../org';
import { ScaledSlide } from '../SlidePreview';
import { TargetField } from '../ZoneTargetField';
import { Alert, Card, Field, Spinner, buttonClass, inputClass } from '../ui';
import { DocumentUpload } from './DocumentUpload';

type Unit = 'sec' | 'min';

interface Form {
  title: string;
  language: Language;
  documentId: string | null;
  advanceMode: AdvanceMode;
  displayMode: DisplayMode;
  delay: string;
  unit: Unit;
  startAt: string;
  endAt: string;
  priority: string;
  targetMode: TargetMode;
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
  organizationIds: string[];
}

const newForm = (): Form => ({
  title: '',
  language: 'fr',
  documentId: null,
  advanceMode: 'AUTO',
  displayMode: 'ROTATION',
  delay: '10',
  unit: 'sec',
  startAt: emptyForm().startAt,
  endAt: '',
  priority: '0',
  targetMode: 'ENTITY',
  areaIds: [],
  zoneIds: [],
  locationIds: [],
  organizationIds: [],
});

const toIso = (v: string) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
};
const pageSecOf = (f: Form) => Math.round(Number(f.delay.replace(',', '.')) * (f.unit === 'min' ? 60 : 1));

/** Durée lisible : « 45 s », « 2 min 30 s », « 1 h 05 min ». */
export function formatTotal(sec: number) {
  if (sec < 60) return `${sec} s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return sec % 60 ? `${m} min ${sec % 60} s` : `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

export function PresentationFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { t } = useT();
  const { can } = useOrg();
  const [form, setForm] = useState<Form | null>(isNew ? newForm() : null);
  const [original, setOriginal] = useState<ContentDto | null>(null);
  const [info, setInfo] = useState<MediaInfoDto | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<SaveAction | 'DELETE' | null>(null);

  useEffect(() => {
    if (isNew) return;
    api<ContentDto>(`/contents/${id}`)
      .then((c) => {
        setOriginal(c);
        const minutes = c.pageSec >= 60 && c.pageSec % 60 === 0;
        setForm({
          title: c.title,
          language: c.language,
          documentId: c.documentId,
          advanceMode: c.advanceMode,
          displayMode: c.displayMode,
          delay: String(minutes ? c.pageSec / 60 : c.pageSec),
          unit: minutes ? 'min' : 'sec',
          startAt: toDateTimeInput(c.startAt),
          endAt: toDateTimeInput(c.endAt),
          priority: String(c.priority),
          targetMode: c.targetMode,
          areaIds: c.areaIds,
          zoneIds: c.zoneIds,
          locationIds: c.locationIds,
          organizationIds: c.organizationIds,
        });
      })
      .catch((err) => setMessage(err instanceof ApiError ? err.message : 'Chargement impossible'));
  }, [id, isNew]);

  // Aperçu : le contenu tel que l'écran le recevra.
  const preview = useMemo<PlayerContent | null>(() => {
    if (!form?.documentId || info?.status !== 'READY') return null;
    return {
      id: `preview-${form.documentId}`,
      kind: 'DOCUMENT',
      type: null,
      title: form.title.trim() || t('Titre de la présentation'),
      body: '',
      language: form.language,
      startAt: new Date().toISOString(),
      endAt: null,
      durationSec: 0,
      priority: 0,
      imageUrl: null,
      videoUrl: null,
      muted: true,
      eventAt: null,
      eventLocation: null,
      offFrom: null,
      offTo: null,
      congratsCategory: null,
      layout: null,
      persons: [],
      details: {} as PlayerContent['details'],
      documentUrl: mediaUrl(form.documentId),
      pageCount: info.pageCount,
      pageSec: Math.max(1, pageSecOf(form) || 10),
      advanceMode: form.advanceMode,
      displayMode: form.displayMode,
    };
  }, [form, info, t]);

  if (!form) return message ? <Alert kind="error">{message}</Alert> : <Spinner />;
  const set = (patch: Partial<Form>) => setForm((f) => (f ? { ...f, ...patch } : f));
  const pages = info?.pageCount ?? original?.document?.pageCount ?? null;
  const pageSec = pageSecOf(form);

  async function save(action: SaveAction) {
    if (!form) return;
    setMessage(null);
    const input: DocumentInput = {
      kind: 'DOCUMENT',
      title: form.title,
      language: form.language,
      documentId: form.documentId ?? '',
      advanceMode: form.advanceMode,
      displayMode: form.displayMode,
      // En mode manuel, le délai sert seulement d'estimation de durée.
      pageSec: Number.isFinite(pageSec) && pageSec > 0 ? pageSec : 0,
      startAt: toIso(form.startAt) ?? '',
      endAt: toIso(form.endAt),
      priority: Number(form.priority),
      targetMode: form.targetMode,
      areaIds: form.areaIds,
      zoneIds: form.zoneIds,
      locationIds: form.locationIds,
      organizationIds: form.organizationIds,
      action,
    };
    const parsed = documentInputSchema.safeParse(input);
    if (!parsed.success) {
      const e = fieldErrors(parsed.error);
      setErrors({ ...e, ...(e.pageSec && { delay: e.pageSec }) });
      setMessage('Certains champs sont à corriger (voir en rouge).');
      return;
    }
    setErrors({});
    setSaving(action);
    try {
      const saved = await api<ContentDto>(isNew ? '/contents' : `/contents/${id}`, { method: isNew ? 'POST' : 'PUT', body: input });
      const flash = {
        PUBLISH: t('« {title} » est publiée.', { title: saved.title }),
        SUBMIT: t('« {title} » est envoyée en validation.', { title: saved.title }),
        DRAFT: t('« {title} » est enregistrée comme brouillon.', { title: saved.title }),
      }[action];
      navigate('/presentations', { state: { flash } });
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
    if (!original || !window.confirm(t('Supprimer définitivement la présentation « {title} » ?', { title: original.title }))) return;
    setSaving('DELETE');
    try {
      await api(`/contents/${original.id}`, { method: 'DELETE' });
      navigate('/presentations', { state: { flash: t('« {title} » a été supprimée.', { title: original.title }) } });
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : 'Suppression impossible');
      setSaving(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <Link to="/presentations" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4 rtl:rotate-180" /> {t('Retour aux présentations')}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{isNew ? t('Nouvelle présentation') : t('Modifier la présentation')}</h1>
          {original && (
            <div className="mt-1 flex items-center gap-2 text-sm text-slate-500">
              <StatusBadge status={original.status} /> <BroadcastBadge content={original} />
              <span>· {t('ajoutée par {name}', { name: original.createdBy.name })}</span>
            </div>
          )}
        </div>
        {original && original.document?.status === 'READY' && (
          <Link to={`/presentations/${original.id}/presenter`} className={buttonClass('secondary')}>
            <MonitorPlay className="size-4" /> {t('Présenter en plein écran')}
          </Link>
        )}
      </div>

      {message && (
        <Alert kind="error" onClose={() => setMessage(null)}>
          {message}
        </Alert>
      )}
      {original?.status === 'REJECTED' && original.rejectionReason && (
        <Alert kind="info">{t('Refusée par {name} : « {reason} ».', { name: original.validatedBy?.name ?? '—', reason: original.rejectionReason })}</Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-6">
          <Card title={t('Fichier')}>
            <DocumentUpload documentId={form.documentId} onChange={(documentId) => set({ documentId })} onInfo={setInfo} />
            {errors.documentId && <p className="mt-2 text-sm font-medium text-red-600">{t(errors.documentId)}</p>}
          </Card>

          <Card title={t('Informations')}>
            <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
              <Field label={t('Titre')} required error={errors.title} hint={t('Affiché en haut du cadre, sur les écrans')}>
                <input dir="auto" value={form.title} onChange={(e) => set({ title: e.target.value })} className={inputClass(!!errors.title)} />
              </Field>
              <Field label={t('Langue de la présentation')}>
                <select value={form.language} onChange={(e) => set({ language: e.target.value as Language })} className={inputClass()}>
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {t(LANGUAGE_LABELS[l])}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </Card>

          <Card title={t('Mode d’affichage')}>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('Mode d’affichage')}>
              {(
                [
                  { v: 'ROTATION', icon: Repeat, title: 'Avec les annonces', text: 'La présentation passe dans la rotation, entre les annonces et les vidéos.' },
                  {
                    v: 'EXCLUSIVE',
                    icon: Crown,
                    title: 'Uniquement la présentation',
                    text: 'Priorité absolue : tant qu’elle est diffusée, les écrans choisis n’affichent que la présentation, en plein écran (plus d’annonces ni de bandeau).',
                  },
                ] as const
              ).map((o) => (
                <button
                  key={o.v}
                  type="button"
                  role="radio"
                  aria-checked={form.displayMode === o.v}
                  onClick={() => set({ displayMode: o.v })}
                  className={cn(
                    'flex gap-3 rounded-xl border-2 p-4 text-start transition',
                    form.displayMode === o.v ? (o.v === 'EXCLUSIVE' ? 'border-amber-500 bg-amber-50' : 'border-brand bg-brand/5') : 'border-slate-200 hover:border-slate-300',
                  )}
                >
                  <o.icon className={cn('mt-0.5 size-6 shrink-0', form.displayMode === o.v ? (o.v === 'EXCLUSIVE' ? 'text-amber-600' : 'text-brand') : 'text-slate-400')} />
                  <span>
                    <span className="block font-semibold text-slate-800">{t(o.title)}</span>
                    <span className="text-sm text-slate-500">{t(o.text)}</span>
                  </span>
                </button>
              ))}
            </div>
            {form.displayMode === 'EXCLUSIVE' && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                {t('Pendant toute la période d’affichage, la présentation tourne en boucle et remplace tout le reste sur les écrans choisis. Pensez à fixer une fin d’affichage (ou désactivez-la après la réunion). Une alerte urgente passe toujours devant.')}
              </p>
            )}
          </Card>

          <Card title={t('Défilement des pages')}>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label={t('Défilement des pages')}>
              {(
                [
                  { v: 'AUTO', icon: Timer, title: 'Automatique', text: 'Les pages passent toutes seules, avec le délai choisi. Après la dernière page, la rotation continue (ou la présentation recommence).' },
                  { v: 'MANUAL', icon: Keyboard, title: 'Manuel (clavier)', text: 'Les pages changent avec les flèches du clavier de l’écran (→ ↓ suivante, ← ↑ précédente).' },
                ] as const
              ).map((o) => (
                <button
                  key={o.v}
                  type="button"
                  role="radio"
                  aria-checked={form.advanceMode === o.v}
                  onClick={() => set({ advanceMode: o.v })}
                  className={cn(
                    'flex gap-3 rounded-xl border-2 p-4 text-start transition',
                    form.advanceMode === o.v ? 'border-brand bg-brand/5' : 'border-slate-200 hover:border-slate-300',
                  )}
                >
                  <o.icon className={cn('mt-0.5 size-6 shrink-0', form.advanceMode === o.v ? 'text-brand' : 'text-slate-400')} />
                  <span>
                    <span className="block font-semibold text-slate-800">{t(o.title)}</span>
                    <span className="text-sm text-slate-500">{t(o.text)}</span>
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-4 grid items-end gap-4 sm:grid-cols-[1fr_1fr_2fr]">
              <Field label={form.advanceMode === 'AUTO' ? t('Délai par page') : t('Durée estimée par page')} error={errors.delay}>
                <input type="number" min={1} step={form.unit === 'min' ? 0.5 : 1} value={form.delay} onChange={(e) => set({ delay: e.target.value })} className={inputClass(!!errors.delay)} />
              </Field>
              <Field label={t('Unité')}>
                <select value={form.unit} onChange={(e) => set({ unit: e.target.value as Unit })} className={inputClass()}>
                  <option value="sec">{t('secondes')}</option>
                  <option value="min">{t('minutes')}</option>
                </select>
              </Field>
              <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-600">
                {pages && pageSec > 0
                  ? t('{n} page(s) × {d} = {total} à l’écran', { n: pages, d: formatTotal(pageSec), total: formatTotal(pages * pageSec) })
                  : t('La durée totale s’affiche une fois le fichier prêt.')}
              </p>
            </div>
            {form.advanceMode === 'MANUAL' && form.displayMode === 'ROTATION' && (
              <p className="mt-3 text-xs text-slate-500">
                {t('En mode manuel, la rotation s’arrête sur la présentation. Elle reprend après la dernière page, ou après {n} minutes sans touche pressée (l’écran ne reste jamais bloqué).', { n: MANUAL_IDLE_SEC / 60 })}
              </p>
            )}
          </Card>

          <Card title={t('Diffusion')}>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={t('Début d’affichage')} required error={errors.startAt}>
                <input type="datetime-local" value={form.startAt} onChange={(e) => set({ startAt: e.target.value })} className={inputClass(!!errors.startAt)} />
              </Field>
              <Field label={t('Fin d’affichage')} error={errors.endAt} hint={t('Vide : sans fin')}>
                <input type="datetime-local" value={form.endAt} onChange={(e) => set({ endAt: e.target.value })} className={inputClass(!!errors.endAt)} />
              </Field>
              <Field label={t('Priorité : {n}', { n: form.priority })} hint={t('0 = normale · 10 = passe en premier')}>
                <input type="range" min={0} max={10} value={form.priority} onChange={(e) => set({ priority: e.target.value })} className="mt-2 w-full accent-brand" />
              </Field>
            </div>
            <div className="mt-4">
              <TargetField value={form} onChange={set} perms={['documents.edit', 'documents.publish']} errors={errors} disabled={!!original && !original.can.edit} />
            </div>
          </Card>
        </div>

        <div className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <Card title={t('Aperçu à l’écran')}>
            {preview ? (
              <ScaledSlide>
                <DocumentSlide key={`${preview.documentUrl}-${preview.advanceMode}-${preview.pageSec}`} content={preview} presenter keyboard={false} loop />
              </ScaledSlide>
            ) : (
              <div className="flex aspect-video items-center justify-center rounded-lg bg-slate-100 px-6 text-center text-sm text-slate-500">
                {t('L’aperçu apparaît une fois le fichier envoyé et prêt.')}
              </div>
            )}
          </Card>
          <PublishActions
            original={original}
            rights={original ? original.can : { edit: can('documents.edit'), publish: can('documents.publish'), delete: false }}
            saving={saving}
            onSave={(a) => void save(a)}
            onDelete={() => void remove()}
            disabled={info?.status === 'FAILED'}
          />
        </div>
      </div>
    </div>
  );
}
