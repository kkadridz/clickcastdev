/**
 * Ajout / modification d'une vidéo de la rotation.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ArrowLeft, Volume2, VolumeX } from 'lucide-react';
import {
  fieldErrors,
  LANGUAGE_LABELS,
  LANGUAGES,
  videoInputSchema,
  type ContentDto,
  type Language,
  type MediaInfoDto,
  type SaveAction,
  type TargetMode,
  type VideoInput,
} from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { emptyForm, toDateTimeInput } from '../announcements/formState';
import { BroadcastBadge, StatusBadge } from '../announcements/badges';
import { useT } from '../i18n';
import { PublishActions } from '../PublishActions';
import { useOrg } from '../org';
import { TargetField } from '../ZoneTargetField';
import { Alert, Card, Field, Spinner, inputClass } from '../ui';
import { VideoUpload } from './VideoUpload';

interface VideoForm {
  title: string;
  language: Language;
  videoId: string | null;
  startAt: string;
  endAt: string;
  priority: string;
  muted: boolean;
  targetMode: TargetMode;
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
  organizationIds: string[];
}

const newForm = (): VideoForm => ({
  title: '',
  language: 'fr',
  videoId: null,
  startAt: emptyForm().startAt,
  endAt: '',
  priority: '0',
  muted: true,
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

export function VideoFormPage() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { t } = useT();
  const { can } = useOrg();
  const [form, setForm] = useState<VideoForm | null>(isNew ? newForm() : null);
  const [original, setOriginal] = useState<ContentDto | null>(null);
  const [mediaInfo, setMediaInfo] = useState<MediaInfoDto | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<SaveAction | 'DELETE' | null>(null);

  useEffect(() => {
    if (isNew) return;
    api<ContentDto>(`/contents/${id}`)
      .then((c) => {
        setOriginal(c);
        setForm({
          title: c.title,
          language: c.language,
          videoId: c.videoId,
          startAt: toDateTimeInput(c.startAt),
          endAt: toDateTimeInput(c.endAt),
          priority: String(c.priority),
          muted: c.muted,
          targetMode: c.targetMode,
          areaIds: c.areaIds,
          zoneIds: c.zoneIds,
          locationIds: c.locationIds,
          organizationIds: c.organizationIds,
        });
      })
      .catch((err) => setMessage(err instanceof ApiError ? err.message : 'Chargement impossible'));
  }, [id, isNew]);

  if (!form) return message ? <Alert kind="error">{message}</Alert> : <Spinner />;
  const set = (patch: Partial<VideoForm>) => setForm((f) => (f ? { ...f, ...patch } : f));

  async function save(action: SaveAction) {
    if (!form) return;
    setMessage(null);
    const input: VideoInput = {
      kind: 'VIDEO',
      title: form.title,
      language: form.language,
      videoId: form.videoId ?? '',
      startAt: toIso(form.startAt) ?? '',
      endAt: toIso(form.endAt),
      priority: Number(form.priority),
      muted: form.muted,
      targetMode: form.targetMode,
      areaIds: form.areaIds,
      zoneIds: form.zoneIds,
      locationIds: form.locationIds,
      organizationIds: form.organizationIds,
      action,
    };
    const parsed = videoInputSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      setMessage('Certains champs sont à corriger (voir en rouge).');
      return;
    }
    setErrors({});
    setSaving(action);
    try {
      const saved = await api<ContentDto>(isNew ? '/contents' : `/contents/${id}`, { method: isNew ? 'POST' : 'PUT', body: input });
      const flash = {
        PUBLISH:
          saved.video?.status === 'PROCESSING'
            ? t('« {title} » est publiée (diffusion dès la fin de la compression).', { title: saved.title })
            : t('« {title} » est publiée.', { title: saved.title }),
        SUBMIT: t('« {title} » est envoyée en validation.', { title: saved.title }),
        DRAFT: t('« {title} » est enregistrée comme brouillon.', { title: saved.title }),
      }[action];
      navigate('/videos', { state: { flash } });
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
    if (!original || !window.confirm(t('Supprimer définitivement la vidéo « {title} » ?', { title: original.title }))) return;
    setSaving('DELETE');
    try {
      await api(`/contents/${original.id}`, { method: 'DELETE' });
      navigate('/videos', { state: { flash: t('« {title} » a été supprimée.', { title: original.title }) } });
    } catch (e) {
      setMessage(e instanceof ApiError ? e.message : 'Suppression impossible');
      setSaving(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link to="/videos" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="size-4 rtl:rotate-180" /> {t('Retour aux vidéos')}
      </Link>
      <div>
        <h1 className="text-2xl font-bold">{isNew ? t('Nouvelle vidéo') : t('Modifier la vidéo')}</h1>
        {original && (
          <div className="mt-1 flex items-center gap-2 text-sm text-slate-500">
            <StatusBadge status={original.status} /> <BroadcastBadge content={original} />
            <span>· {t('ajoutée par {name}', { name: original.createdBy.name })}</span>
          </div>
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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <Card title={t('Vidéo')}>
            <VideoUpload videoId={form.videoId} onChange={(videoId) => set({ videoId })} onInfo={setMediaInfo} />
            {errors.videoId && <p className="mt-2 text-sm font-medium text-red-600">{t(errors.videoId)}</p>}
          </Card>

          <Card title={t('Informations')}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                <Field label={t('Titre')} required error={errors.title} hint={t('Sert à retrouver la vidéo (non affiché à l’écran)')}>
                  <input dir="auto" value={form.title} onChange={(e) => set({ title: e.target.value })} className={inputClass(!!errors.title)} />
                </Field>
                <Field label={t('Langue de la vidéo')}>
                  <select value={form.language} onChange={(e) => set({ language: e.target.value as Language })} className={inputClass()}>
                    {LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {t(LANGUAGE_LABELS[l])}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3">
                <input type="checkbox" checked={!form.muted} onChange={(e) => set({ muted: !e.target.checked })} className="mt-0.5 size-4 accent-brand" />
                <span className="text-sm">
                  <span className="flex items-center gap-1.5 font-medium text-slate-800">
                    {form.muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />} {t('Lire avec le son')}
                  </span>
                  <span className="text-slate-500">
                    {t('Désactivé par défaut. Le navigateur de l’écran peut bloquer le son : la vidéo est alors lue sans son.')}
                  </span>
                </span>
              </label>
            </div>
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
              <TargetField value={form} onChange={set} perms={['videos.edit', 'videos.publish']} errors={errors} disabled={!!original && !original.can.edit} />
            </div>
            <p className="mt-3 text-xs text-slate-500">{t('La vidéo est lue en entier à chaque passage, puis la rotation continue.')}</p>
          </Card>
        </div>

        <div className="lg:sticky lg:top-6 lg:self-start">
          <PublishActions
            original={original}
            rights={original ? original.can : { edit: can('videos.edit'), publish: can('videos.publish'), delete: false }}
            saving={saving}
            onSave={(a) => void save(a)}
            onDelete={() => void remove()}
            disabled={mediaInfo?.status === 'FAILED'}
          />
        </div>
      </div>
    </div>
  );
}
