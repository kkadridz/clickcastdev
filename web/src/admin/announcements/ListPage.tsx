/**
 * Liste des annonces : filtres, recherche, validation, suppression,
 * activation / désactivation de l'affichage (une annonce ou plusieurs cochées).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Check, Pencil, Plus, Power, Search, Trash2, X } from 'lucide-react';
import type { ContentDto, ContentStatus } from '@baladna/shared';
import { api, ApiError } from '../../lib/api';
import { cn } from '../../slides/parts';
import { useOrg } from '../org';
import { useT } from '../i18n';
import { Alert, Button, Spinner, buttonClass, inputClass } from '../ui';
import { applyEnabled, BulkBar, SelectBox, useSelection } from '../BulkSelection';
import { BroadcastBadge, StatusBadge, TypeBadge } from './badges';

type Filter = 'ALL' | ContentStatus | 'DISABLED';

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'ALL', label: 'Toutes' },
  { id: 'APPROVED', label: 'Validées' },
  { id: 'PENDING', label: 'En attente' },
  { id: 'DRAFT', label: 'Brouillons' },
  { id: 'REJECTED', label: 'Refusées' },
  { id: 'DISABLED', label: 'Affichage désactivé' },
];

export function ListPage() {
  const { can, orgs } = useOrg();
  const { t, fmtDate } = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState<ContentDto[] | null>(null);
  const [filter, setFilter] = useState<Filter>(location.search.includes('pending') ? 'PENDING' : 'ALL');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(() => {
    const flash = (location.state as { flash?: string } | null)?.flash;
    return flash ? { kind: 'success', text: flash } : null;
  });

  const load = useCallback(async () => {
    try {
      setItems(await api<ContentDto[]>('/contents'));
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Chargement impossible' });
      setItems([]);
    }
  }, []);

  useEffect(() => {
    void load();
    // Le message "flash" ne doit pas réapparaître si on recharge la page.
    if (location.state) navigate('.', { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: items?.length ?? 0 };
    for (const i of items ?? []) {
      c[i.status] = (c[i.status] ?? 0) + 1;
      if (!i.enabled) c.DISABLED = (c.DISABLED ?? 0) + 1;
    }
    return c;
  }, [items]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matches = (i: ContentDto) => filter === 'ALL' || (filter === 'DISABLED' ? !i.enabled : i.status === filter);
    return (items ?? []).filter((i) => matches(i) && (!q || i.title.toLowerCase().includes(q)));
  }, [items, filter, search]);

  // Sélection multiple : seulement les annonces dont on peut activer / désactiver l'affichage.
  const toggleable = useMemo(() => visible.filter((c) => c.can.toggle).map((c) => c.id), [visible]);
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

  /** Lance une action sur une annonce, puis recharge la liste. */
  async function run(id: string, action: () => Promise<unknown>, success: string) {
    setBusyId(id);
    setMessage(null);
    try {
      await action();
      setMessage({ kind: 'success', text: success });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof ApiError ? err.message : 'Action impossible' });
    } finally {
      setBusyId(null);
    }
  }

  const approve = (c: ContentDto) =>
    run(c.id, () => api(`/contents/${c.id}/approve`, { method: 'POST' }), t('« {title} » est validée et diffusée.', { title: c.title }));

  const reject = (c: ContentDto) => {
    const reason = window.prompt(t('Motif du refus de « {title} » :', { title: c.title }));
    if (!reason?.trim()) return;
    void run(c.id, () => api(`/contents/${c.id}/reject`, { method: 'POST', body: { reason } }), t('« {title} » a été refusée.', { title: c.title }));
  };

  const remove = (c: ContentDto) => {
    if (!window.confirm(t('Supprimer définitivement « {title} » ?', { title: c.title }))) return;
    void run(c.id, () => api(`/contents/${c.id}`, { method: 'DELETE' }), t('« {title} » a été supprimée.', { title: c.title }));
  };


  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{t('Annonces')}</h1>
          <p className="text-sm text-slate-500">{t('Seules les annonces validées et dans leur période d’affichage passent sur les écrans.')}</p>
        </div>
        {(can('announcements.edit') || can('announcements.publish')) && (
          <Link to="/annonces/nouvelle" className={buttonClass('primary')}>
            <Plus className="size-4" /> {t('Nouvelle annonce')}
          </Link>
        )}
      </div>

      {message && (
        <Alert kind={message.kind} onClose={() => setMessage(null)}>
          {message.text}
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-200/60 p-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={cn('rounded-md px-3 py-1.5 text-sm font-medium', filter === f.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900')}
            >
              {t(f.label)}
              <span className={cn('ms-1.5 text-xs', f.id === 'PENDING' && counts.PENDING ? 'font-bold text-amber-600' : 'text-slate-400')}>{counts[f.id] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute start-3 top-2.5 size-4 text-slate-400" />
          <input type="search" placeholder={t('Rechercher un titre…')} value={search} onChange={(e) => setSearch(e.target.value)} className={cn(inputClass(), 'ps-9')} />
        </div>
      </div>

      <BulkBar selection={selection} onApply={setEnabled} busy={bulkBusy} />

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        {items === null ? (
          <Spinner />
        ) : visible.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-500">{t('Aucune annonce.')}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="w-10 ps-4 py-3" />
                <th className="px-4 py-3 text-start">{t('Annonce')}</th>
                <th className="px-4 py-3 text-start">{t('Période d’affichage')}</th>
                <th className="px-4 py-3 text-start">{t('Statut')}</th>
                <th className="px-4 py-3 text-start">{t('Durée · Priorité')}</th>
                <th className="px-4 py-3 text-start">{t('Auteur')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visible.map((c) => (
                <tr key={c.id} className={cn('align-top hover:bg-slate-50/60', (busyId === c.id || !c.enabled) && 'opacity-60', selection.has(c.id) && 'bg-brand/5')}>
                  <td className="ps-4 py-3">
                    {c.can.toggle && <SelectBox checked={selection.has(c.id)} onChange={() => selection.toggle(c.id)} label={t('Sélectionner « {title} »', { title: c.title })} />}
                  </td>
                  <td className="px-4 py-3">
                    {c.type && <TypeBadge type={c.type} />}
                    <Link to={`/annonces/${c.id}`} className="mt-1 block font-semibold text-slate-800 hover:text-brand">
                      <span dir="auto">{c.title}</span>
                    </Link>
                    <span className="text-xs text-slate-400 uppercase">
                      {c.language}
                      {c.targetMode === 'ZONES' && ` · ${t('{n} lieu(x)', { n: c.areaIds.length + c.zoneIds.length + c.locationIds.length })}`}
                    </span>
                    {c.targetMode === 'GROUP' && (
                      <div className="mt-1 text-xs font-semibold text-indigo-700" title={[c.organizationId, ...c.organizationIds].map((id) => orgs.find((o) => o.id === id)?.name ?? '?').join(' · ')}>
                        {t('Message de groupe')} ({1 + c.organizationIds.length} {t('entités')})
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                    <div>{t('Du {date}', { date: fmtDate(c.startAt) })}</div>
                    <div className="text-slate-400">{c.endAt ? t('au {date}', { date: fmtDate(c.endAt) }) : t('sans date de fin')}</div>
                  </td>
                  <td className="space-y-1 px-4 py-3">
                    <div>
                      <StatusBadge status={c.status} />
                    </div>
                    <BroadcastBadge content={c} />
                    {c.status === 'REJECTED' && c.rejectionReason && (
                      <div className="max-w-56 text-xs text-red-700">
                        {t('Motif :')} {c.rejectionReason}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                    {/* Chiffres et unités : toujours de gauche à droite (sinon inversés en arabe). */}
                    <span dir="ltr">
                      {c.durationSec} s · {c.priority}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <div>{c.createdBy.name}</div>
                    <div className="text-xs text-slate-400">{t('modifiée le {date}', { date: fmtDate(c.updatedAt) })}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {c.can.approve && c.status === 'PENDING' && (
                        <>
                          <Button variant="success" className="px-2.5" onClick={() => void approve(c)} title={t('Valider et diffuser')}>
                            <Check className="size-4" /> {t('Valider')}
                          </Button>
                          <Button variant="danger" className="px-2.5" onClick={() => reject(c)} title={t('Refuser')}>
                            <X className="size-4" />
                          </Button>
                        </>
                      )}
                      {c.can.toggle && (
                        <Button
                          variant="ghost"
                          className="px-2.5"
                          disabled={bulkBusy}
                          onClick={() => void setEnabled([c.id], !c.enabled)}
                          title={c.enabled ? t('Désactiver l’affichage') : t('Activer l’affichage')}
                        >
                          <Power className={cn('size-4', c.enabled ? 'text-emerald-600' : 'text-slate-400')} />
                        </Button>
                      )}
                      <Link to={`/annonces/${c.id}`} className={buttonClass('ghost', 'px-2.5')} title={t('Modifier')}>
                        <Pencil className="size-4" />
                      </Link>
                      {c.can.delete && (
                        <Button variant="ghost" className="px-2.5 text-red-600 hover:bg-red-50" onClick={() => remove(c)} title={t('Supprimer')}>
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
