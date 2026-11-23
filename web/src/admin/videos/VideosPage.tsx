/**
 * Liste des vidéos de la rotation (vignettes), avec validation et suppression.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Check, CircleAlert, Clapperboard, LoaderCircle, Pencil, Plus, Trash2, VolumeX, Volume2, X } from 'lucide-react';
import type { ContentDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { BroadcastBadge, StatusBadge } from '../announcements/badges';
import { useOrg } from '../org';
import { useT } from '../i18n';
import { Alert, Button, Spinner, buttonClass } from '../ui';
import { formatDuration } from './VideoUpload';


export function VideosPage() {
  const { can } = useOrg();
  const { t, fmtDate: fmt } = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState<ContentDto[] | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(() => {
    const flash = (location.state as { flash?: string } | null)?.flash;
    return flash ? { kind: 'success', text: flash } : null;
  });

  const load = useCallback(async () => {
    try {
      setItems(await api<ContentDto[]>('/contents?kind=VIDEO'));
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Chargement impossible' });
      setItems([]);
    }
  }, []);

  useEffect(() => {
    void load();
    if (location.state) navigate('.', { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  // Tant qu'une vidéo est en compression, on rafraîchit la liste régulièrement.
  useEffect(() => {
    if (!items?.some((v) => v.video?.status === 'PROCESSING')) return;
    const timer = setTimeout(() => void load(), 3000);
    return () => clearTimeout(timer);
  }, [items, load]);

  async function run(action: () => Promise<unknown>, success: string) {
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'success', text: success });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Action impossible' });
    }
  }


  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t('Vidéos')}</h1>
          <p className="text-sm text-slate-500">{t('Les vidéos validées s’intercalent dans la rotation des annonces, lues sans son par défaut.')}</p>
        </div>
        {(can('videos.edit') || can('videos.publish')) && (
          <Link to="/videos/nouvelle" className={buttonClass('primary')}>
            <Plus className="size-4" /> {t('Ajouter une vidéo')}
          </Link>
        )}
      </div>

      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      {items === null ? (
        <Spinner />
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-16 text-center text-slate-500">
          <Clapperboard className="mx-auto size-10 text-slate-300" />
          <p className="mt-2">{t('Aucune vidéo pour l’instant.')}</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((v) => (
            <article key={v.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <Link to={`/videos/${v.id}`} className="relative block aspect-video bg-slate-900">
                {v.video?.status === 'PROCESSING' ? (
                  <span className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-white/80">
                    <LoaderCircle className="size-5 animate-spin" /> {t('Compression en cours…')}
                  </span>
                ) : v.video?.status === 'FAILED' ? (
                  <span className="absolute inset-0 flex items-center justify-center gap-2 text-sm text-red-300">
                    <CircleAlert className="size-5" /> {t('Échec de la compression')}
                  </span>
                ) : (
                  v.video?.thumbnailUrl && <img src={v.video.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                )}
                {v.video?.durationSec && (
                  <span className="absolute end-2 bottom-2 rounded bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">
                    {formatDuration(v.video.durationSec)}
                  </span>
                )}
                <span className="absolute start-2 bottom-2 rounded bg-black/70 p-1 text-white" title={v.muted ? t('Sans son') : t('Avec le son')}>
                  {v.muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                </span>
              </Link>
              <div className="space-y-2 p-4">
                <Link to={`/videos/${v.id}`} className="block font-semibold text-slate-800 hover:text-brand" dir="auto">
                  {v.title}
                </Link>
                <div className="flex flex-wrap gap-1.5">
                  <StatusBadge status={v.status} />
                  <BroadcastBadge content={v} />
                  {v.targetMode === 'GROUP' && <span className="text-xs font-semibold text-indigo-700">{t('Message de groupe')}</span>}
                </div>
                <p className="text-xs text-slate-500">
                  {t('Du {date}', { date: fmt(v.startAt) })} {v.endAt ? t('au {date}', { date: fmt(v.endAt) }) : `· ${t('sans date de fin')}`} · {t('priorité {n}', { n: v.priority })}
                </p>
                {v.status === 'REJECTED' && v.rejectionReason && <p className="text-xs text-red-700">{t('Motif :')} {v.rejectionReason}</p>}
                <div className="flex justify-end gap-1 pt-1">
                  {v.can.approve && v.status === 'PENDING' && (
                    <>
                      <Button variant="success" className="px-2.5" onClick={() => void run(() => api(`/contents/${v.id}/approve`, { method: 'POST' }), t('« {title} » est validée.', { title: v.title }))}>
                        <Check className="size-4" /> {t('Valider')}
                      </Button>
                      <Button
                        variant="danger"
                        className="px-2.5"
                        title={t('Refuser')}
                        onClick={() => {
                          const reason = window.prompt(t('Motif du refus de « {title} » :', { title: v.title }));
                          if (reason?.trim()) void run(() => api(`/contents/${v.id}/reject`, { method: 'POST', body: { reason } }), t('« {title} » a été refusée.', { title: v.title }));
                        }}
                      >
                        <X className="size-4" />
                      </Button>
                    </>
                  )}
                  <Link to={`/videos/${v.id}`} className={buttonClass('ghost', 'px-2.5')} title={t('Modifier')}>
                    <Pencil className="size-4" />
                  </Link>
                  {v.can.delete && (
                    <Button
                      variant="ghost"
                      className="px-2.5 text-red-600 hover:bg-red-50"
                      title={t('Supprimer')}
                      onClick={() => {
                        if (window.confirm(t('Supprimer définitivement la vidéo « {title} » ?', { title: v.title })))
                          void run(() => api(`/contents/${v.id}`, { method: 'DELETE' }), t('« {title} » a été supprimée.', { title: v.title }));
                      }}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
