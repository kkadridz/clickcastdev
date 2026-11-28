/**
 * « Contenus de cet écran » : les annonces et vidéos qui visent un écran, avec la
 * possibilité de les retirer de CET écran seulement (ou de les y remettre).
 *
 * Le ciblage de chaque annonce (page Annonces / Vidéos) ne change pas : un contenu
 * retiré ici reste diffusé sur ses autres écrans.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { Eye, Film, Presentation, MonitorOff, MonitorPlay, X } from 'lucide-react';
import type { BulkEnabledResult, ScreenContentDto, ScreenDto } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { BulkBar, SelectBox, useSelection } from '../BulkSelection';
import { useT } from '../i18n';
import { useOrg } from '../org';
import { Alert, Badge, Button, Spinner, buttonClass } from '../ui';
import { broadcastState, BroadcastBadge, StatusBadge, TypeBadge } from '../announcements/badges';
import { previewUrl } from './PlacesCard';

type View = 'ALL' | 'HERE' | 'REMOVED' | 'WAITING';

/** Diffusé sur cet écran maintenant ou bientôt (validé, activé, non retiré). */
const onScreen = (c: ScreenContentDto) => !c.excludedHere && c.enabled && c.status === 'APPROVED';

export function ScreenContentsDialog({ screen, onClose }: { screen: ScreenDto; onClose: () => void }) {
  const { t, fmtDate } = useT();
  const { org } = useOrg();
  const [items, setItems] = useState<ScreenContentDto[] | null>(null);
  const [view, setView] = useState<View>('ALL');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await api<ScreenContentDto[]>(`/screens/${screen.id}/contents`));
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : t('Chargement impossible') });
      setItems([]);
    }
  }, [screen.id, t]);
  useEffect(() => void load(), [load]);

  // Échap ferme la fenêtre.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const counts = useMemo(() => {
    const list = items ?? [];
    return {
      ALL: list.length,
      HERE: list.filter(onScreen).length,
      REMOVED: list.filter((c) => c.excludedHere).length,
      WAITING: list.filter((c) => !c.excludedHere && !onScreen(c)).length,
    };
  }, [items]);

  const visible = useMemo(
    () =>
      (items ?? []).filter((c) =>
        view === 'ALL' ? true : view === 'HERE' ? onScreen(c) : view === 'REMOVED' ? c.excludedHere : !c.excludedHere && !onScreen(c),
      ),
    [items, view],
  );
  const selection = useSelection(useMemo(() => visible.filter((c) => c.canToggleHere).map((c) => c.id), [visible]));

  /** Remet (shown = true) ou retire (false) des contenus de cet écran. */
  async function apply(ids: string[], shown: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      const r = await api<BulkEnabledResult>(`/screens/${screen.id}/contents/exclusions`, { method: 'POST', body: { contentIds: ids, excluded: !shown } });
      const done = shown ? t('{n} contenu(s) remis sur cet écran.', { n: r.updated }) : t('{n} contenu(s) retiré(s) de cet écran.', { n: r.updated });
      setMessage({ kind: 'success', text: r.skipped ? `${done} ${t('{n} élément(s) ignoré(s) : hors de votre périmètre.', { n: r.skipped })}` : done });
      selection.clear();
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : t('Action impossible') });
    } finally {
      setBusy(false);
    }
  }

  const VIEWS: Array<{ id: View; label: string }> = [
    { id: 'ALL', label: 'Tous' },
    { id: 'HERE', label: 'Diffusés sur cet écran' },
    { id: 'REMOVED', label: 'Retirés de cet écran' },
    { id: 'WAITING', label: 'Pas encore diffusables' },
  ];
  const place = screen.zone ? [screen.area?.name, screen.zone.name, screen.location?.name].filter(Boolean).join(' › ') : t('sans zone');

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('Contenus de l’écran « {name} »', { name: screen.name })} className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-slate-950/50 p-4 sm:p-8" onClick={onClose}>
      <div className="w-full max-w-6xl rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <MonitorPlay className="size-5 text-brand" /> {t('Contenus de l’écran « {name} »', { name: screen.name })}
            </h2>
            <p className="text-sm text-slate-500">{place}</p>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              {t('Toutes les annonces et vidéos qui visent cet écran. Retirer un contenu ici ne le retire que de cet écran : son ciblage (page Annonces ou Vidéos) ne change pas.')}
            </p>
          </div>
          <div className="flex gap-2">
            <a href={previewUrl(org.id, `screen:${screen.id}`)} target="_blank" rel="noreferrer" className={buttonClass('secondary')}>
              <Eye className="size-4" /> {t('Aperçu de cet écran')}
            </a>
            <Button variant="ghost" onClick={onClose} title={t('Fermer')}>
              <X className="size-5" />
            </Button>
          </div>
        </div>

        <div className="space-y-4 p-6">
          {message && (
            <Alert kind={message.kind} onClose={() => setMessage(null)}>
              {message.text}
            </Alert>
          )}
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-200/60 p-1">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setView(v.id)}
                className={cn('rounded-md px-3 py-1.5 text-sm font-medium', view === v.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}
              >
                {t(v.label)}
                <span className={cn('ms-1.5 text-xs', v.id === 'REMOVED' && counts.REMOVED ? 'font-bold text-amber-600' : 'text-slate-400')}>{counts[v.id]}</span>
              </button>
            ))}
          </div>

          {/* Actions groupées : « activer » = remettre sur cet écran, « désactiver » = retirer de cet écran. */}
          <BulkBar selection={selection} onApply={apply} busy={busy} onLabel={t('Remettre sur cet écran')} offLabel={t('Retirer de cet écran')} />

          {items === null ? (
            <Spinner />
          ) : visible.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500">{t('Aucun contenu dans cette catégorie.')}</p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {visible.map((c) => {
                const state = broadcastState(c);
                return (
                  <li key={c.id} className={cn('flex flex-wrap items-center gap-4 px-4 py-3', c.excludedHere && 'bg-amber-50/60', selection.has(c.id) && 'bg-brand/5')}>
                    <span className="w-5">
                      {c.canToggleHere && <SelectBox checked={selection.has(c.id)} onChange={() => selection.toggle(c.id)} label={t('Sélectionner « {title} »', { title: c.title })} />}
                    </span>
                    <div className={cn('min-w-56 flex-1', c.excludedHere && 'opacity-60')}>
                      {c.kind === 'VIDEO' ? (
                        <Badge className="bg-slate-100 text-slate-700">
                          <Film className="size-3.5" /> {t('Vidéo')}
                        </Badge>
                      ) : c.kind === 'DOCUMENT' ? (
                        <Badge className="bg-slate-100 text-slate-700">
                          <Presentation className="size-3.5" /> {t('Présentation')}
                        </Badge>
                      ) : (
                        c.type && <TypeBadge type={c.type} />
                      )}
                      <Link to={c.kind === 'VIDEO' ? `/videos/${c.id}` : c.kind === 'DOCUMENT' ? `/presentations/${c.id}` : `/annonces/${c.id}`} className="mt-1 block font-semibold text-slate-800 hover:text-brand">
                        <span dir="auto">{c.title}</span>
                      </Link>
                      <span className="text-xs text-slate-500">
                        {t('Du {date}', { date: fmtDate(c.startAt) })} · {c.endAt ? t('au {date}', { date: fmtDate(c.endAt) }) : t('sans date de fin')}
                        {c.targetMode === 'ZONES' && ` · ${t('ciblage : certains lieux')}`}
                        {c.targetMode === 'GROUP' && ` · ${t('message de groupe')}`}
                      </span>
                    </div>
                    <div className="flex w-56 flex-wrap items-center gap-1">
                      <StatusBadge status={c.status} />
                      <BroadcastBadge content={c} />
                    </div>
                    {/* Interrupteur « sur cet écran » */}
                    <div className="flex w-56 items-center justify-end gap-3">
                      <span className={cn('text-sm font-medium', c.excludedHere ? 'text-amber-700' : state === 'live' ? 'text-emerald-700' : 'text-slate-500')}>
                        {c.excludedHere ? t('Retiré de cet écran') : t('Sur cet écran')}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={!c.excludedHere}
                        aria-label={t('Afficher « {title} » sur cet écran', { title: c.title })}
                        disabled={!c.canToggleHere || busy}
                        title={c.canToggleHere ? undefined : t('Votre rôle ne permet pas de retirer ou remettre un contenu sur cet écran')}
                        onClick={() => void apply([c.id], c.excludedHere)}
                        className={cn(
                          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40',
                          c.excludedHere ? 'bg-slate-300' : 'bg-emerald-500',
                        )}
                      >
                        <span className={cn('inline-block size-5 rounded-full bg-white shadow transition-transform', c.excludedHere ? 'translate-x-0.5 rtl:-translate-x-0.5' : 'translate-x-5.5 rtl:-translate-x-5.5')} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {counts.REMOVED > 0 && view !== 'REMOVED' && (
            <p className="flex items-center gap-2 text-sm text-amber-700">
              <MonitorOff className="size-4" /> {t('{n} contenu(s) retiré(s) de cet écran uniquement.', { n: counts.REMOVED })}
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
