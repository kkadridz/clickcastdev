/**
 * Choix d'une image : envoi au serveur (compression automatique), aperçu,
 * remplacement ou suppression. La valeur est l'identifiant du média.
 */
import { useRef, useState } from 'react';
import { ImagePlus, Trash2, UserRound } from 'lucide-react';
import type { MediaDto } from '@baladna/shared';
import { mediaUrl, ApiError, apiUpload } from '../lib/api';
import { cn } from '../slides/parts';
import { useT } from './i18n';
import { Button } from './ui';

const ACCEPT = 'image/jpeg,image/png,image/webp';

export function ImageUpload({
  value,
  onChange,
  variant,
  label,
}: {
  value: string | null;
  onChange: (mediaId: string | null) => void;
  /** "photo" : portrait recadré en carré ; "image" : illustration d'annonce. */
  variant: 'photo' | 'image';
  label?: string;
}) {
  const { t } = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const media = await apiUpload<MediaDto>(`/media?variant=${variant}`, file);
      onChange(media.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Envoi impossible');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  const isPhoto = variant === 'photo';
  const Placeholder = isPhoto ? UserRound : ImagePlus;

  return (
    <div className="flex items-center gap-4">
      <div
        className={cn(
          'flex shrink-0 items-center justify-center overflow-hidden border border-slate-200 bg-slate-100 text-slate-400',
          isPhoto ? 'size-16 rounded-full' : 'h-20 w-32 rounded-lg',
        )}
      >
        {value ? (
          <img src={mediaUrl(value)} alt="" className="h-full w-full object-cover" />
        ) : (
          <Placeholder className="size-7" />
        )}
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" loading={uploading} onClick={() => inputRef.current?.click()}>
            {value ? t('Remplacer') : (label ?? (isPhoto ? t('Ajouter une photo') : t('Ajouter une image')))}
          </Button>
          {value && !uploading && (
            <Button variant="ghost" onClick={() => onChange(null)} aria-label={t('Retirer l’image')}>
              <Trash2 className="size-4" />
            </Button>
          )}
        </div>
        {error ? (
          <p className="mt-1 text-xs font-medium text-red-600">{t(error)}</p>
        ) : (
          <p className="mt-1 text-xs text-slate-500">{t('JPEG, PNG ou WebP · 15 Mo max · compressée automatiquement')}</p>
        )}
      </div>
      <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={(e) => void onFile(e.target.files?.[0])} />
    </div>
  );
}
