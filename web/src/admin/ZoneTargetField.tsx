/**
 * Choix des écrans de diffusion d'un contenu (annonce, vidéo, bandeau) :
 *  - toute l'entité (tous ses écrans) ;
 *  - certains lieux : areas, zones et/ou emplacements exacts
 *    (Entité → Area → Zone → Emplacement exact) ;
 *  - message de groupe : cette entité + d'autres entités choisies.
 *
 * Arbre à cocher (voir PlacePicker) : cocher une area coche toutes ses zones et
 * tous leurs emplacements ; on peut ensuite décocher ce qu'on ne veut pas.
 * Les choix proposés dépendent des droits de l'utilisateur : un utilisateur
 * limité à certaines zones ne voit que ses zones (et les areas qu'il couvre
 * entièrement) et ne peut pas viser toute l'entité.
 */
import { useEffect } from 'react';
import { Building2, Square, SquareCheckBig } from 'lucide-react';
import { buildPlacesIndex, type PlaceKind, type PlaceSet, type Permission, type PlacesDto, type TargetMode } from '@baladna/shared';
import { cn } from '../slides/parts';
import { useAccess } from './auth';
import { useT } from './i18n';
import { useOrg } from './org';
import { PlacePicker } from './PlacePicker';
import { usePlaces } from './realtime';

export interface TargetValue {
  targetMode: TargetMode;
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
  organizationIds: string[];
}

/** Lieux visés, regroupés : area › zone › emplacement (pour l'affichage d'un ciblage). */
export function describePlaces(places: PlacesDto | null, v: Pick<TargetValue, 'areaIds' | 'zoneIds' | 'locationIds'>): string[] {
  if (!places) return [];
  const zoneName = (id: string) => places.zones.find((z) => z.id === id)?.name ?? '?';
  return [
    ...v.areaIds.map((id) => places.areas.find((a) => a.id === id)?.name ?? '?'),
    ...v.zoneIds.map(zoneName),
    ...v.locationIds.map((id) => {
      const l = places.locations.find((x) => x.id === id);
      return l ? `${zoneName(l.zoneId)} › ${l.name}` : '?';
    }),
  ];
}

export function TargetField({
  value,
  onChange,
  perms,
  errors = {},
  disabled = false,
  allowGroup = true,
  legend,
}: {
  /** Proposer le « message de groupe » (pas pour les alertes urgentes). */
  allowGroup?: boolean;
  /** Titre du bloc (par défaut « Écrans de diffusion »). */
  legend?: string;
  value: TargetValue;
  onChange: (value: TargetValue) => void;
  /** Privilèges qui permettent de diffuser (ex. announcements.edit et announcements.publish). */
  perms: Permission[];
  errors?: Record<string, string>;
  disabled?: boolean;
}) {
  const { places } = usePlaces();
  const { org, orgs } = useOrg();
  const access = useAccess();
  const { t } = useT();

  // Droits sur les lieux (areas, zones, emplacements) : index des lieux de l'entité.
  if (places) access.withPlaces(buildPlacesIndex(places.zones, places.locations));
  const wholeOrg = perms.some((p) => access.canWholeOrg(p, org.id));
  const canUse = (kind: PlaceKind, id: string) => perms.some((p) => access.coversPlace(p, org.id, kind, id));
  const groupOrgs = allowGroup && access.can('content.group', org.id) ? orgs.filter((o) => o.id !== org.id && perms.some((p) => access.canWholeOrg(p, o.id))) : [];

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

  /** Case à cocher d'une entité (message de groupe). */
  const orgChip = (opts: { key: string; selected: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button
      key={opts.key}
      type="button"
      role="checkbox"
      aria-checked={opts.selected}
      disabled={disabled}
      onClick={opts.onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors',
        opts.selected ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand hover:text-brand',
      )}
    >
      {opts.selected ? <SquareCheckBig className="size-3.5" /> : <Square className="size-3.5" />}
      {opts.children}
    </button>
  );

  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium text-slate-700">{legend ?? t('Écrans de diffusion')}</legend>
      <div className="flex flex-wrap gap-2">
        {option('ENTITY', t('Toute l’entité ({name})', { name: org.name }), wholeOrg)}
        {option('ZONES', t('Certains lieux seulement'), true)}
        {allowGroup && option('GROUP', t('Message de groupe (plusieurs entités)'), groupOrgs.length > 0 || value.targetMode === 'GROUP')}
      </div>

      {value.targetMode === 'ZONES' && (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-slate-500">{t('Cochez une area pour cocher toutes ses zones et tous leurs emplacements, puis décochez ce que vous ne voulez pas.')}</p>
          {places ? (
            <PlacePicker places={places} value={value} onChange={(p) => set(p)} canUse={canUse} disabled={disabled} hideUnusable={!wholeOrg} />
          ) : (
            <span className="text-sm text-slate-500">{t('Chargement des lieux…')}</span>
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
                orgChip({
                  key: o.id,
                  selected: value.organizationIds.includes(o.id),
                  onClick: () => set({ organizationIds: toggle(value.organizationIds, o.id) }),
                  children: (
                    <>
                      <Building2 className="size-3.5" /> {o.name}
                    </>
                  ),
                }),
              )}
          </div>
        </div>
      )}
      {(errors.zoneIds || errors.organizationIds) && <p className="mt-1 text-xs font-medium text-red-600">{t((errors.zoneIds || errors.organizationIds)!)}</p>}
    </fieldset>
  );
}

/** Lieux enregistrés (vide = toute l'entité) → valeur du champ de ciblage. */
export const placesToTarget = (p: PlaceSet): TargetValue => ({
  targetMode: p.areaIds.length + p.zoneIds.length + p.locationIds.length ? 'ZONES' : 'ENTITY',
  areaIds: p.areaIds,
  zoneIds: p.zoneIds,
  locationIds: p.locationIds,
  organizationIds: [],
});
/** Valeur du champ de ciblage → lieux à enregistrer (toute l'entité = vide). */
export const targetToPlaces = (v: TargetValue): PlaceSet =>
  v.targetMode === 'ZONES' ? { areaIds: v.areaIds, zoneIds: v.zoneIds, locationIds: v.locationIds } : { areaIds: [], zoneIds: [], locationIds: [] };
