/**
 * Envoi d'une présentation (PDF) avec suivi :
 *  1. envoi du fichier (barre de progression) ;
 *  2. vérification sur le serveur (fichier lisible, comptage des pages) ;
 *  3. prête : nom du fichier, nombre de pages, bouton pour en choisir une autre.
 */
import { useEffect, useRef, useState } from 'react';
import { CircleAlert, FileText, LoaderCircle, UploadCloud } from 'lucide-react';
import { ACCEPTED_DOCUMENT_EXTENSIONS, MAX_DOCUMENT_MB, type MediaDto, type MediaInfoDto } from '@baladna/shared';
import { api, ApiError, apiUploadWithProgress } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useT } from '../i18n';
import { Button } from '../ui';

const POLL_MS = 1500;
const formatSize = (bytes: number) => (bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.round(bytes / 1024)} Ko`);
const extOf = (name: string) => (name.includes('.') ? name.slice(name.lastIndexOf('.')).toLowerCase() : '');

export function DocumentUpload({
  documentId,
  onChange,
  onInfo,
}: {
  documentId: string | null;
  onChange: (documentId: string | null) => void;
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

  // Suivi de la préparation tant que le fichier est « en cours ».
  useEffect(() => {
    if (!documentId) {
      setInfo(null);
      onInfoRef.current?.(null);
      return;
    }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const i = await api<MediaInfoDto>(`/media/${documentId}/info`);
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
  }, [documentId]);

  async function send(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (!(ACCEPTED_DOCUMENT_EXTENSIONS as readonly string[]).includes(extOf(file.name))) {
      setError(
        ['.ppt', '.pptx', '.ppsx', '.pps', '.odp'].includes(extOf(file.name))
          ? t('C’est un PowerPoint : ouvrez-le dans PowerPoint, puis Fichier → Enregistrer sous → PDF, et envoyez le PDF.')
          : t('Format non accepté : choisissez un fichier PDF.'),
      );
      return;
    }
    if (file.size > MAX_DOCUMENT_MB * 1024 * 1024) {
      setError(t('Fichier trop lourd ({size}) : {max} Mo maximum.', { size: formatSize(file.size), max: MAX_DOCUMENT_MB }));
      return;
    }
    setUploadPercent(0);
    try {
      const media = await apiUploadWithProgress<MediaDto>('/media/document', file, setUploadPercent);
      onChange(media.id);
    } catch (err) {
      setError(t(err instanceof ApiError ? err.message : 'Envoi impossible'));
    } finally {
      setUploadPercent(null);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  const picker = (
    <input ref={inputRef} type="file" accept={ACCEPTED_DOCUMENT_EXTENSIONS.join(',')} hidden onChange={(e) => void send(e.target.files?.[0])} />
  );
  const replace = (
    <Button variant="secondary" onClick={() => inputRef.current?.click()}>
      <FileText className="size-4" /> {t('Choisir un autre fichier')}
    </Button>
  );

  if (uploadPercent !== null) {
    return (
      <div className="rounded-lg border border-slate-200 p-5">
        <div className="mb-1 flex justify-between text-sm text-slate-600">
          <span>{t('Envoi du fichier…')}</span>
          <span className="font-semibold tabular-nums">{uploadPercent} %</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${uploadPercent}%` }} />
        </div>
        <p className="mt-2 text-xs text-slate-500">{t('Ne fermez pas cette page pendant l’envoi.')}</p>
      </div>
    );
  }

  if (!documentId) {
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
          <span className="font-semibold text-slate-700">{t('Glissez un fichier PDF ici, ou cliquez pour le choisir')}</span>
          <span className="text-xs text-slate-500">{t('PDF · {max} Mo maximum', { max: MAX_DOCUMENT_MB })}</span>
        </button>
        {error && <p className="mt-2 text-sm font-medium text-red-600">{error}</p>}
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <FileText className="mt-0.5 size-4 shrink-0 text-brand" />
          <span>{t('Vous avez un PowerPoint ? Ouvrez-le dans PowerPoint, puis Fichier → Enregistrer sous → PDF (ou Fichier → Exporter → PDF). Envoyez ensuite ce PDF : chaque diapositive devient une page.')}</span>
        </p>
        {picker}
      </div>
    );
  }

  if (!info || info.status === 'PROCESSING') {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-slate-200 p-5 text-sm text-slate-700">
        <LoaderCircle className="size-5 animate-spin text-brand" />
        <div>
          <p className="font-medium">{t('Vérification du fichier…')}</p>
        </div>
      </div>
    );
  }

  if (info.status === 'FAILED') {
    return (
      <div className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-5">
        <p className="flex items-center gap-2 text-sm font-medium text-red-700">
          <CircleAlert className="size-4" /> {t(info.errorMessage ?? 'La préparation du fichier a échoué.')}
        </p>
        {replace}
        {picker}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-sm">
      <span className="flex items-center gap-2 text-slate-700">
        <FileText className="size-5 text-brand" />
        <span className="font-semibold" dir="auto">
          {info.originalName}
        </span>
        <span className="text-slate-500">
          · {t('{n} page(s)', { n: info.pageCount ?? 0 })} · {formatSize(info.sizeBytes)}
        </span>
      </span>
      {replace}
      {error && <p className="w-full text-sm font-medium text-red-600">{error}</p>}
      {picker}
    </div>
  );
}
