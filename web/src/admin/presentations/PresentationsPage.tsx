/**
 * Présentations (PDF) : vignette de la première page, état, validation,
 * activation de l'affichage (une ou plusieurs), modification, suppression, et bouton
 * « Présenter » (plein écran, pages au clavier).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Check, CircleAlert, Crown, Keyboard, LoaderCircle, MonitorPlay, Pencil, Plus, Power, Presentation, Timer, Trash2, X } from 'lucide-react';
import type { ContentDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { renderPageImage } from '../../slides/pdf';
import { cn } from '../../slides/parts';
import { BroadcastBadge, StatusBadge } from '../announcements/badges';
import { applyEnabled, BulkBar, SelectBox, useSelection } from '../BulkSelection';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { Alert, Button, Spinner, buttonClass } from '../ui';
import { formatTotal } from './PresentationFormPage';

/** Vignette : première page du PDF, dessinée dans le navigateur. */
function Thumbnail({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    renderPageImage(url, 1, 480)
      .then((s) => alive && setSrc(s))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [url]);
  if (failed) return <CircleAlert className="size-6 text-red-300" />;
  if (!src) return <LoaderCircle className="size-6 animate-spin text-white/60" />;
  return <img src={src} alt="" className="max-h-[88%] max-w-[88%] rounded-sm bg-white shadow-lg ring-2 ring-[#c9924f]/70" />;
}

export function PresentationsPage() {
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
      setItems(await api<ContentDto[]>('/contents?kind=DOCUMENT'));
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

  // Tant qu'un fichier est en préparation, on rafraîchit la liste.
  useEffect(() => {
    if (!items?.some((v) => v.document?.status === 'PROCESSING')) return;
    const timer = setTimeout(() => void load(), 3000);
    return () => clearTimeout(timer);
  }, [items, load]);

  const toggleable = useMemo(() => (items ?? []).filter((v) => v.can.toggle).map((v) => v.id), [items]);
  const selection = useSelection(toggleable);
  const [bulkBusy, setBulkBusy] = useState(false);
  async function setEnabled(ids: string[], enabled: boolean) {
    setBulkBusy(true);
    setMessage(null);
    try {
      setMessage({ kind: 'success', text: await applyEnabled('/contents/bulk-enabled', ids, enabled, t) });
      selection.clear();
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : t('Action impossible') });
    } finally {
      setBulkBusy(false);
    }
  }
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
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Presentation className="size-6 text-brand" /> {t('Présentations')}
          </h1>
          <p className="text-sm text-slate-500">{t('Fichiers PDF affichés page par page dans un cadre Baladna ClickCast, automatiquement ou au clavier, avec les annonces ou seuls à l’écran.')}</p>
        </div>
        {(can('documents.edit') || can('documents.publish')) && (
          <Link to="/presentations/nouvelle" className={buttonClass('primary')}>
            <Plus className="size-4" /> {t('Ajouter une présentation')}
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
          <Presentation className="mx-auto size-10 text-slate-300" />
          <p className="mt-2">{t('Aucune présentation pour l’instant.')}</p>
        </div>
      ) : (
        <>
          <BulkBar selection={selection} onApply={setEnabled} busy={bulkBusy} />
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {items.map((v) => {
              const ready = v.document?.status === 'READY';
              const pages = v.document?.pageCount ?? 0;
              return (
                <article
                  key={v.id}
                  className={cn('relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs', !v.enabled && 'opacity-60', selection.has(v.id) && 'ring-2 ring-brand/50')}
                >
                  {v.can.toggle && (
                    <span className="absolute start-2 top-2 z-10 rounded-md bg-white/90 px-1.5 pt-0.5 pb-1 shadow-sm">
                      <SelectBox checked={selection.has(v.id)} onChange={() => selection.toggle(v.id)} label={t('Sélectionner « {title} »', { title: v.title })} />
                    </span>
                  )}
                  <Link
                    to={`/presentations/${v.id}`}
                    className="relative flex aspect-video items-center justify-center"
                    style={{ background: 'radial-gradient(ellipse at 50% 40%, #4a1216 0%, #250709 60%, #0d0203 100%)' }}
                  >
                    {v.document?.status === 'PROCESSING' ? (
                      <span className="flex items-center gap-2 text-sm text-white/80">
                        <LoaderCircle className="size-5 animate-spin" /> {t('Préparation du fichier…')}
                      </span>
                    ) : v.document?.status === 'FAILED' ? (
                      <span className="flex items-center gap-2 px-4 text-center text-sm text-red-300">
                        <CircleAlert className="size-5 shrink-0" /> {t(v.document.errorMessage ?? 'La préparation du fichier a échoué.')}
                      </span>
                    ) : (
                      v.documentUrl && <Thumbnail url={v.documentUrl} />
                    )}
                    {ready && (
                      <span className="absolute end-2 bottom-2 rounded bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">{t('{n} page(s)', { n: pages })}</span>
                    )}
                    <span className="absolute start-2 bottom-2 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-xs font-semibold text-white">
                      {v.advanceMode === 'AUTO' ? (
                        <>
                          <Timer className="size-3.5" /> {formatTotal(v.pageSec)} / {t('page')}
                        </>
                      ) : (
                        <>
                          <Keyboard className="size-3.5" /> {t('Manuel')}
                        </>
                      )}
                    </span>
                  </Link>
                  <div className="space-y-2 p-4">
                    <Link to={`/presentations/${v.id}`} className="block font-semibold text-slate-800 hover:text-brand" dir="auto">
                      {v.title}
                    </Link>
                    <div className="flex flex-wrap gap-1.5">
                      <StatusBadge status={v.status} />
                      <BroadcastBadge content={v} />
                      {v.displayMode === 'EXCLUSIVE' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          <Crown className="size-3" /> {t('Uniquement la présentation')}
                        </span>
                      )}
                      {v.targetMode === 'GROUP' && <span className="text-xs font-semibold text-indigo-700">{t('Message de groupe')}</span>}
                    </div>
                    <p className="text-xs text-slate-500">
                      {t('Du {date}', { date: fmt(v.startAt) })} {v.endAt ? t('au {date}', { date: fmt(v.endAt) }) : `· ${t('sans date de fin')}`} · {t('priorité {n}', { n: v.priority })}
                    </p>
                    {v.status === 'REJECTED' && v.rejectionReason && (
                      <p className="text-xs text-red-700">
                        {t('Motif :')} {v.rejectionReason}
                      </p>
                    )}
                    <div className="flex flex-wrap justify-end gap-1 pt-1">
                      {ready && (
                        <Link to={`/presentations/${v.id}/presenter`} className={buttonClass('secondary', 'me-auto px-2.5')} title={t('Présenter en plein écran (pages au clavier)')}>
                          <MonitorPlay className="size-4" /> {t('Présenter')}
                        </Link>
                      )}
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
                      {v.can.toggle && (
                        <Button variant="ghost" className="px-2.5" disabled={bulkBusy} onClick={() => void setEnabled([v.id], !v.enabled)} title={v.enabled ? t('Désactiver l’affichage') : t('Activer l’affichage')}>
                          <Power className={cn('size-4', v.enabled ? 'text-emerald-600' : 'text-slate-400')} />
                        </Button>
                      )}
                      <Link to={`/presentations/${v.id}`} className={buttonClass('ghost', 'px-2.5')} title={t('Modifier')}>
                        <Pencil className="size-4" />
                      </Link>
                      {v.can.delete && (
                        <Button
                          variant="ghost"
                          className="px-2.5 text-red-600 hover:bg-red-50"
                          title={t('Supprimer')}
                          onClick={() => {
                            if (window.confirm(t('Supprimer définitivement la présentation « {title} » ?', { title: v.title })))
                              void run(() => api(`/contents/${v.id}`, { method: 'DELETE' }), t('« {title} » a été supprimée.', { title: v.title }));
                          }}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
