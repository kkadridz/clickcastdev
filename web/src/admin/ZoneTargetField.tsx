/**
 * Choix des écrans de diffusion d'un contenu :
 *  - toute l'entité (tous ses écrans) ;
 *  - certaines zones de l'entité ;
 *  - message de groupe : cette entité + d'autres entités choisies.
 * Les choix proposés dépendent des droits de l'utilisateur : un utilisateur
 * limité à certaines zones ne voit que ses zones et ne peut pas viser toute l'entité.
 */
import { useEffect } from 'react';
import { Building2, MonitorSmartphone } from 'lucide-react';
import type { Permission, TargetMode } from '@baladna/shared';
import { cn } from '../slides/parts';
import { useAccess } from './auth';
import { useT } from './i18n';
import { useOrg } from './org';
import { useZones } from './realtime';

export interface TargetValue {
  targetMode: TargetMode;
  zoneIds: string[];
  organizationIds: string[];
}

export function TargetField({
  value,
  onChange,
  perms,
  errors = {},
  disabled = false,
}: {
  value: TargetValue;
  onChange: (value: TargetValue) => void;
  /** Privilèges qui permettent de diffuser (ex. announcements.edit et announcements.publish). */
  perms: Permission[];
  errors?: Record<string, string>;
  disabled?: boolean;
}) {
  const { zones } = useZones();
  const { org, orgs } = useOrg();
  const access = useAccess();
  const { t } = useT();

  // Zones accessibles avec l'un des privilèges.
  const scopes = perms.map((p) => access.zoneScope(p, org.id));
  const wholeOrg = scopes.includes('ALL');
  const allowedZones = new Set(scopes.flatMap((s) => (Array.isArray(s) ? s : [])));
  const visibleZones = (zones ?? []).filter((z) => wholeOrg || allowedZones.has(z.id) || value.zoneIds.includes(z.id));
  const groupOrgs = access.can('content.group', org.id) ? orgs.filter((o) => o.id !== org.id && perms.some((p) => access.canWholeOrg(p, o.id))) : [];

  // Un utilisateur limité à certaines zones ne peut pas viser toute l'entité.
  useEffect(() => {
    if (!disabled && !wholeOrg && value.targetMode !== 'ZONES') onChange({ ...value, targetMode: 'ZONES' });
  }, [wholeOrg, value, onChange, disabled]);

  const set = (patch: Partial<TargetValue>) => onChange({ ...value, ...patch });
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const option = (mode: TargetMode, label: string, enabled: boolean) =>
    enabled && (
      <label
        className={cn(
          'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium',
          value.targetMode === mode ? 'border-brand bg-brand/5 text-brand' : 'border-slate-300 text-slate-600 hover:bg-slate-50',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <input type="radio" checked={value.targetMode === mode} onChange={() => set({ targetMode: mode })} className="accent-brand" disabled={disabled} />
        {label}
      </label>
    );

  const chip = (selected: boolean, onClick: () => void, children: React.ReactNode, key: string) => (
    <label
      key={key}
      className={cn(
        'flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-sm',
        selected ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      <input type="checkbox" checked={selected} onChange={onClick} className="sr-only" disabled={disabled} />
      {children}
    </label>
  );

  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium text-slate-700">{t('Écrans de diffusion')}</legend>
      <div className="flex flex-wrap gap-2">
        {option('ENTITY', t('Toute l’entité ({name})', { name: org.name }), wholeOrg)}
        {option('ZONES', t('Certaines zones seulement'), true)}
        {option('GROUP', t('Message de groupe (plusieurs entités)'), groupOrgs.length > 0 || value.targetMode === 'GROUP')}
      </div>

      {value.targetMode === 'ZONES' && (
        <div className="mt-3 flex flex-wrap gap-2">
          {zones === null ? (
            <span className="text-sm text-slate-500">{t('Chargement des zones…')}</span>
          ) : visibleZones.length === 0 ? (
            <span className="text-sm text-slate-500">{t('Aucune zone : créez-en dans « Écrans et zones ».')}</span>
          ) : (
            visibleZones.map((z) =>
              chip(
                value.zoneIds.includes(z.id),
                () => set({ zoneIds: toggle(value.zoneIds, z.id) }),
                <>
                  {z.name}
                  <span className={cn('inline-flex items-center gap-0.5 text-xs', value.zoneIds.includes(z.id) ? 'text-white/80' : 'text-slate-400')}>
                    <MonitorSmartphone className="size-3" /> {z.screenCount}
                  </span>
                </>,
                z.id,
              ),
            )
          )}
        </div>
      )}

      {value.targetMode === 'GROUP' && (
        <div className="mt-3">
          <p className="mb-2 text-xs text-slate-500">{t('Diffusé sur tous les écrans de {name} et des entités choisies :', { name: org.name })}</p>
          <div className="flex flex-wrap gap-2">
            {orgs
              .filter((o) => o.id !== org.id && (groupOrgs.includes(o) || value.organizationIds.includes(o.id)))
              .map((o) =>
                chip(
                  value.organizationIds.includes(o.id),
                  () => set({ organizationIds: toggle(value.organizationIds, o.id) }),
                  <>
                    <Building2 className="size-3.5" /> {o.name}
                  </>,
                  o.id,
                ),
              )}
          </div>
        </div>
      )}
      {(errors.zoneIds || errors.organizationIds) && <p className="mt-1 text-xs font-medium text-red-600">{t((errors.zoneIds || errors.organizationIds)!)}</p>}
    </fieldset>
  );
}
