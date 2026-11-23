/**
 * Choix des écrans de diffusion : tous les écrans, ou certaines zones.
 */
import { MonitorSmartphone } from 'lucide-react';
import { cn } from '../slides/parts';
import { useT } from './i18n';
import { useZones } from './realtime';

export function ZoneTargetField({
  targetAll,
  zoneIds,
  onChange,
  error,
}: {
  targetAll: boolean;
  zoneIds: string[];
  onChange: (value: { targetAll: boolean; zoneIds: string[] }) => void;
  error?: string;
}) {
  const { zones } = useZones();
  const { t } = useT();
  const toggle = (id: string) =>
    onChange({ targetAll: false, zoneIds: zoneIds.includes(id) ? zoneIds.filter((z) => z !== id) : [...zoneIds, id] });

  const option = (all: boolean, label: string) => (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium',
        targetAll === all ? 'border-brand bg-brand/5 text-brand' : 'border-slate-300 text-slate-600 hover:bg-slate-50',
      )}
    >
      <input type="radio" checked={targetAll === all} onChange={() => onChange({ targetAll: all, zoneIds })} className="accent-brand" />
      {label}
    </label>
  );

  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium text-slate-700">{t('Écrans de diffusion')}</legend>
      <div className="flex flex-wrap gap-2">
        {option(true, t('Tous les écrans'))}
        {option(false, t('Certaines zones seulement'))}
      </div>
      {!targetAll && (
        <div className="mt-3 flex flex-wrap gap-2">
          {zones === null ? (
            <span className="text-sm text-slate-500">{t('Chargement des zones…')}</span>
          ) : zones.length === 0 ? (
            <span className="text-sm text-slate-500">{t('Aucune zone : créez-en dans « Écrans et zones ».')}</span>
          ) : (
            zones.map((z) => (
              <label
                key={z.id}
                className={cn(
                  'flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm',
                  zoneIds.includes(z.id) ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
                )}
              >
                <input type="checkbox" checked={zoneIds.includes(z.id)} onChange={() => toggle(z.id)} className="sr-only" />
                {z.name}
                <span className={cn('inline-flex items-center gap-0.5 text-xs', zoneIds.includes(z.id) ? 'text-white/80' : 'text-slate-400')}>
                  <MonitorSmartphone className="size-3" /> {z.screenCount}
                </span>
              </label>
            ))
          )}
        </div>
      )}
      {error && <p className="mt-1 text-xs font-medium text-red-600">{t(error)}</p>}
    </fieldset>
  );
}
