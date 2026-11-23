/**
 * Envoi d'une vidéo avec suivi en deux temps :
 *  1. envoi du fichier (barre de progression) ;
 *  2. compression sur le serveur (avancement consulté toutes les secondes).
 * Une fois prête, la vidéo est affichée avec un lecteur pour la vérifier.
 */
import { useEffect, useRef, useState } from 'react';
import { CircleAlert, Film, LoaderCircle, UploadCloud } from 'lucide-react';
import { ACCEPTED_VIDEO_TYPES, MAX_VIDEO_MB, type MediaDto, type MediaInfoDto } from '@baladna/shared';
import { api, ApiError, apiUploadWithProgress } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { Button } from '../ui';

const POLL_MS = 1000;

const formatSize = (bytes: number) =>
  bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.round(bytes / 1024)} Ko`;
export const formatDuration = (sec: number | null) => {
  if (!sec) return '–';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm text-slate-600">
        <span>{label}</span>
        <span className="font-semibold tabular-nums">{percent} %</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function VideoUpload({
  videoId,
  onChange,
  onInfo,
}: {
  videoId: string | null;
  onChange: (videoId: string | null) => void;
  /** Informations du média (pour savoir si la vidéo est prête). */
  onInfo?: (info: MediaInfoDto | null) => void;
}) {
  const { t } = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [info, setInfo] = useState<MediaInfoDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const onInfoRef = useRef(onInfo);
  onInfoRef.current = onInfo;

  // Suivi de la compression tant que la vidéo est "en cours".
  useEffect(() => {
    if (!videoId) {
      setInfo(null);
      onInfoRef.current?.(null);
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const i = await api<MediaInfoDto>(`/media/${videoId}/info`);
        if (stopped) return;
        setInfo(i);
        onInfoRef.current?.(i);
        if (i.status === 'PROCESSING') timer = setTimeout(poll, POLL_MS);
      } catch {
        if (!stopped) timer = setTimeout(poll, POLL_MS * 3);
      }
    };
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [videoId]);

  async function send(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!(ACCEPTED_VIDEO_TYPES as readonly string[]).includes(file.type)) {
      setError(t('Format non accepté : choisissez une vidéo MP4 (ou MOV / WebM).'));
      return;
    }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      setError(t('Vidéo trop lourde ({size}) : {max} Mo maximum.', { size: formatSize(file.size), max: MAX_VIDEO_MB }));
      return;
    }
    setUploadPercent(0);
    try {
      const media = await apiUploadWithProgress<MediaDto>('/media/video', file, setUploadPercent);
      onChange(media.id);
    } catch (err) {
      setError(t(err instanceof ApiError ? err.message : 'Envoi impossible'));
    } finally {
      setUploadPercent(null);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  const picker = (
    <input ref={inputRef} type="file" accept={ACCEPTED_VIDEO_TYPES.join(',')} hidden onChange={(e) => void send(e.target.files?.[0])} />
  );

  // 1. Envoi en cours
  if (uploadPercent !== null) {
    return (
      <div className="rounded-lg border border-slate-200 p-5">
        <ProgressBar percent={uploadPercent} label={t('Envoi de la vidéo…')} />
        <p className="mt-2 text-xs text-slate-500">{t('Ne fermez pas cette page pendant l’envoi.')}</p>
      </div>
    );
  }

  // 2. Aucune vidéo : zone de dépôt
  if (!videoId) {
    return (
      <div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void send(e.dataTransfer.files[0]);
          }}
          className={cn(
            'flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed px-6 py-10 text-center transition',
            dragging ? 'border-brand bg-brand/5' : 'border-slate-300 hover:border-brand hover:bg-slate-50',
          )}
        >
          <UploadCloud className="size-10 text-slate-400" />
          <span className="font-semibold text-slate-700">{t('Glissez une vidéo ici ou cliquez pour la choisir')}</span>
          <span className="text-xs text-slate-500">{t('MP4 recommandé · {max} Mo maximum · compressée automatiquement en 1080p', { max: MAX_VIDEO_MB })}</span>
        </button>
        {error && <p className="mt-2 text-sm font-medium text-red-600">{error}</p>}
        {picker}
      </div>
    );
  }

  const replace = (
    <Button variant="secondary" onClick={() => inputRef.current?.click()}>
      <Film className="size-4" /> {t('Choisir une autre vidéo')}
    </Button>
  );

  // 3. Compression en cours
  if (!info || info.status === 'PROCESSING') {
    return (
      <div className="rounded-lg border border-slate-200 p-5">
        <div className="mb-3 flex items-center gap-2 text-sm font-medium text-slate-700">
          <LoaderCircle className="size-4 animate-spin" /> {t('Compression en cours sur le serveur…')}
        </div>
        <ProgressBar percent={info?.progress ?? 0} label={info?.originalName ?? t('Vidéo')} />
        <p className="mt-2 text-xs text-slate-500">
          {t('Vous pouvez déjà enregistrer : la vidéo sera diffusée automatiquement dès que la compression sera terminée.')}
        </p>
      </div>
    );
  }

  // 4. Échec
  if (info.status === 'FAILED') {
    return (
      <div className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-5">
        <p className="flex items-center gap-2 text-sm font-medium text-red-700">
          <CircleAlert className="size-4" /> {t(info.errorMessage ?? 'La compression a échoué.')}
        </p>
        {replace}
        {picker}
      </div>
    );
  }

  // 5. Prête
  return (
    <div className="space-y-3">
      <video src={info.url} poster={info.thumbnailUrl ?? undefined} controls muted className="aspect-video w-full rounded-lg bg-black" />
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
        <span>
          {info.originalName} · {formatDuration(info.durationSec)} · {info.width}×{info.height} · {formatSize(info.sizeBytes)}
        </span>
        {replace}
      </div>
      {error && <p className="text-sm font-medium text-red-600">{error}</p>}
      {picker}
    </div>
  );
}
