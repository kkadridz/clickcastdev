/**
 * Sélection multiple + activation / désactivation de l'affichage en une fois.
 * Utilisé par les annonces, proverbes, idées du jour, employé du mois et jours sans accident.
 *
 *  const sel = useSelection(ids);            // ids : éléments affichés (et sélectionnables)
 *  <BulkBar selection={sel} onApply={…} />   // barre « Tout sélectionner · Activer · Désactiver »
 *  <SelectBox checked={sel.has(id)} onChange={() => sel.toggle(id)} />
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Power, PowerOff, X } from 'lucide-react';
import type { BulkEnabledResult } from '@baladna/shared';
import { api } from '../lib/api';
import { cn } from '../slides/parts';
import { useT } from './i18n';
import { Button } from './ui';

export interface Selection {
  ids: string[];
  selected: string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  toggleAll: () => void;
  clear: () => void;
  allSelected: boolean;
}

/** Sélection limitée aux éléments affichés (un élément qui disparaît de la liste est désélectionné). */
export function useSelection(ids: string[]): Selection {
  const key = ids.join('|');
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setPicked((prev) => {
      const kept = [...prev].filter((id) => ids.includes(id));
      return kept.length === prev.size ? prev : new Set(kept);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const toggle = useCallback((id: string) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  const allSelected = ids.length > 0 && ids.every((id) => picked.has(id));
  const toggleAll = useCallback(() => setPicked(allSelected ? new Set() : new Set(ids)), [allSelected, ids]);
  const clear = useCallback(() => setPicked(new Set()), []);
  return useMemo(
    () => ({ ids, selected: ids.filter((id) => picked.has(id)), has: (id: string) => picked.has(id), toggle, toggleAll, clear, allSelected }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, picked, toggle, toggleAll, clear, allSelected],
  );
}

/** Case à cocher d'une ligne. */
export function SelectBox({ checked, onChange, label, disabled }: { checked: boolean; onChange: () => void; label: string; disabled?: boolean }) {
  return (
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      aria-label={label}
      className="mt-1 size-4 shrink-0 cursor-pointer accent-brand disabled:cursor-not-allowed disabled:opacity-40"
    />
  );
}

/** Appelle la route « bulk-enabled » d'un module et renvoie le message à afficher. */
export async function applyEnabled(path: string, ids: string[], enabled: boolean, t: ReturnType<typeof useT>['t']): Promise<string> {
  const r = await api<BulkEnabledResult>(path, { method: 'POST', body: { ids, enabled } });
  const done = enabled ? t('Affichage activé pour {n} élément(s).', { n: r.updated }) : t('Affichage désactivé pour {n} élément(s).', { n: r.updated });
  return r.skipped ? `${done} ${t('{n} élément(s) ignoré(s) : hors de votre périmètre.', { n: r.skipped })}` : done;
}

/** Barre d'actions groupées : tout sélectionner, activer, désactiver. */
export function BulkBar({
  selection,
  onApply,
  busy = false,
  className,
  onLabel,
  offLabel,
}: {
  selection: Selection;
  onApply: (ids: string[], enabled: boolean) => void | Promise<void>;
  busy?: boolean;
  className?: string;
  /** Libellés des deux boutons (par défaut « Activer / Désactiver l'affichage »), déjà traduits. */
  onLabel?: string;
  offLabel?: string;
}) {
  const { t } = useT();
  const count = selection.selected.length;
  if (selection.ids.length === 0) return null;
  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-2.5 text-sm transition-colors',
        count ? 'border-brand/30 bg-brand/5' : 'border-slate-200 bg-slate-50',
        className,
      )}
    >
      <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-700">
        <input type="checkbox" checked={selection.allSelected} onChange={selection.toggleAll} className="size-4 accent-brand" />
        {t('Tout sélectionner ({n})', { n: selection.ids.length })}
      </label>
      <span className="text-slate-500">{count ? t('{n} sélectionné(s)', { n: count }) : t('Cochez des éléments pour les activer ou les désactiver en une fois.')}</span>
      <div className="ms-auto flex flex-wrap gap-2">
        <Button variant="success" disabled={!count} loading={busy} onClick={() => void onApply(selection.selected, true)}>
          <Power className="size-4" /> {onLabel ?? t('Activer l’affichage')}
        </Button>
        <Button variant="secondary" className="text-amber-700" disabled={!count} loading={busy} onClick={() => void onApply(selection.selected, false)}>
          <PowerOff className="size-4" /> {offLabel ?? t('Désactiver l’affichage')}
        </Button>
        {count > 0 && (
          <Button variant="ghost" onClick={selection.clear} title={t('Annuler la sélection')}>
            <X className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
