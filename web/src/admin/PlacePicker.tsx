/**
 * Arbre de choix des lieux : Area → Zone → Emplacement exact.
 *
 * Fonctionnement (comme une arborescence de fichiers) :
 *  - cocher une area coche toutes ses zones et tous leurs emplacements ;
 *  - cocher une zone coche tous ses emplacements ;
 *  - on peut ensuite décocher n'importe quel élément : le parent devient
 *    « partiellement coché » (−).
 *
 * Enregistrement le plus compact : une area entièrement cochée est enregistrée
 * comme l'area (elle comprendra aussi les zones ajoutées plus tard), une zone
 * entièrement cochée comme la zone, sinon les emplacements cochés un par un.
 *
 * Utilisé pour le ciblage des contenus / alertes et le périmètre des rôles.
 */
import { Layers, MapPin, MonitorSmartphone, Square, SquareCheckBig, SquareMinus } from 'lucide-react';
import type { PlacesDto, PlaceKind, PlaceSet } from '@baladna/shared';
import { cn } from '../slides/parts';
import { useT } from './i18n';

/**
 * « Feuilles » cochables : un emplacement exact, ou une zone sans emplacement
 * (une zone avec emplacements est cochée quand tous ses emplacements le sont).
 */
type Leaf = { kind: 'zone' | 'location'; id: string };
const key = (l: Leaf) => `${l.kind}:${l.id}`;

function leavesOfZone(places: PlacesDto, zoneId: string): Leaf[] {
  const locations = places.locations.filter((l) => l.zoneId === zoneId);
  return locations.length ? locations.map((l) => ({ kind: 'location' as const, id: l.id })) : [{ kind: 'zone', id: zoneId }];
}
const leavesOfArea = (places: PlacesDto, areaId: string) =>
  places.zones.filter((z) => z.areaId === areaId).flatMap((z) => leavesOfZone(places, z.id));

/** Lieux enregistrés → feuilles cochées. */
function expand(places: PlacesDto, v: PlaceSet): Set<string> {
  const checked = new Set<string>();
  for (const a of v.areaIds) for (const l of leavesOfArea(places, a)) checked.add(key(l));
  for (const z of v.zoneIds) for (const l of leavesOfZone(places, z)) checked.add(key(l));
  for (const id of v.locationIds) checked.add(key({ kind: 'location', id }));
  return checked;
}

/** Feuilles cochées → lieux à enregistrer (forme la plus compacte permise). */
function collapse(places: PlacesDto, checked: Set<string>, allowed: (kind: PlaceKind, id: string) => boolean): PlaceSet {
  const out: PlaceSet = { areaIds: [], zoneIds: [], locationIds: [] };
  const all = (leaves: Leaf[]) => leaves.length > 0 && leaves.every((l) => checked.has(key(l)));
  for (const area of places.areas) {
    if (all(leavesOfArea(places, area.id)) && allowed('area', area.id)) {
      out.areaIds.push(area.id);
      continue;
    }
    for (const zone of places.zones.filter((z) => z.areaId === area.id)) {
      const leaves = leavesOfZone(places, zone.id);
      if (all(leaves) && allowed('zone', zone.id)) out.zoneIds.push(zone.id);
      else for (const l of leaves) if (l.kind === 'location' && checked.has(key(l))) out.locationIds.push(l.id);
    }
  }
  return out;
}

type State = 'all' | 'some' | 'none';
const stateOf = (leaves: Leaf[], checked: Set<string>): State => {
  const n = leaves.filter((l) => checked.has(key(l))).length;
  return n === 0 ? 'none' : n === leaves.length ? 'all' : 'some';
};

export function PlacePicker({
  places,
  value,
  onChange,
  canUse = () => true,
  showScreens = true,
  disabled = false,
  hideUnusable = false,
}: {
  /** Masquer les areas et zones où la personne n'a aucun droit. */
  hideUnusable?: boolean;
  places: PlacesDto;
  value: PlaceSet;
  onChange: (value: PlaceSet) => void;
  /** Lieu utilisable par la personne connectée (droits) ; sinon affiché grisé. */
  canUse?: (kind: PlaceKind, id: string) => boolean;
  showScreens?: boolean;
  disabled?: boolean;
}) {
  const { t } = useT();
  const checked = expand(places, value);

  /** Coche ou décoche un groupe de feuilles (seulement celles qu'on a le droit d'utiliser). */
  const setLeaves = (leaves: Leaf[], on: boolean) => {
    const next = new Set(checked);
    for (const l of leaves) {
      if (!canUse(l.kind, l.id)) continue;
      if (on) next.add(key(l));
      else next.delete(key(l));
    }
    onChange(collapse(places, next, canUse));
  };
  const toggleGroup = (leaves: Leaf[]) => setLeaves(leaves, stateOf(leaves, checked) !== 'all');

  const box = (opts: {
    state: State;
    enabled: boolean;
    onClick: () => void;
    label: React.ReactNode;
    size: 'lg' | 'md' | 'sm';
    name: string;
  }) => {
    const Icon = opts.state === 'all' ? SquareCheckBig : opts.state === 'some' ? SquareMinus : Square;
    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={opts.state === 'all' ? 'true' : opts.state === 'some' ? 'mixed' : 'false'}
        aria-label={opts.name}
        disabled={disabled || !opts.enabled}
        onClick={opts.onClick}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border text-start transition-colors',
          opts.size === 'lg' ? 'px-3 py-1.5 text-sm font-semibold' : opts.size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1 text-sm',
          opts.state === 'all'
            ? 'border-brand bg-brand text-white'
            : opts.state === 'some'
              ? 'border-brand bg-brand/10 text-brand'
              : opts.enabled
                ? 'border-slate-300 bg-white text-slate-700 hover:border-brand hover:text-brand'
                : 'border-slate-200 bg-slate-50 text-slate-400',
          (disabled || !opts.enabled) && 'cursor-not-allowed',
        )}
      >
        <Icon className="size-3.5 shrink-0" />
        {opts.label}
      </button>
    );
  };
  const count = (n: number, on: boolean) =>
    showScreens && (
      <span className={cn('inline-flex items-center gap-0.5 text-xs', on ? 'text-white/80' : 'text-slate-400')}>
        <MonitorSmartphone className="size-3" /> {n}
      </span>
    );

  const usableLeaves = (leaves: Leaf[]) => leaves.some((l) => canUse(l.kind, l.id) || checked.has(key(l)));
  const areas = places.areas.filter(
    (a) => places.zones.some((z) => z.areaId === a.id) && (!hideUnusable || usableLeaves(leavesOfArea(places, a.id))),
  );
  if (areas.length === 0) return <p className="text-sm text-slate-500">{t('Aucune zone : créez-en dans « Écrans et zones ».')}</p>;

  return (
    <div className="space-y-3">
      {areas.map((area) => {
        const areaLeaves = leavesOfArea(places, area.id);
        const areaState = stateOf(areaLeaves, checked);
        const zones = places.zones.filter((z) => z.areaId === area.id && (!hideUnusable || usableLeaves(leavesOfZone(places, z.id))));
        return (
          <div key={area.id} className="rounded-xl border border-slate-200 bg-white p-3">
            {box({
              state: areaState,
              enabled: areaLeaves.some((l) => canUse(l.kind, l.id)),
              onClick: () => toggleGroup(areaLeaves),
              size: 'lg',
              name: area.name,
              label: (
                <>
                  <Layers className="size-3.5" /> {area.name} {count(area.screenCount, areaState === 'all')}
                </>
              ),
            })}
            <div className="mt-2 space-y-2 border-s-2 border-slate-100 ps-4">
              {zones.map((zone) => {
                const zoneLeaves = leavesOfZone(places, zone.id);
                const zoneState = stateOf(zoneLeaves, checked);
                const locations = places.locations.filter((l) => l.zoneId === zone.id);
                return (
                  <div key={zone.id} className="flex flex-wrap items-center gap-1.5">
                    {box({
                      state: zoneState,
                      enabled: zoneLeaves.some((l) => canUse(l.kind, l.id)),
                      onClick: () => toggleGroup(zoneLeaves),
                      size: 'md',
                      name: `${area.name} › ${zone.name}`,
                      label: (
                        <>
                          {zone.name} {count(zone.screenCount, zoneState === 'all')}
                        </>
                      ),
                    })}
                    {locations.map((l) => {
                      const leaf: Leaf = { kind: 'location', id: l.id };
                      return (
                        <span key={l.id}>
                          {box({
                            state: checked.has(key(leaf)) ? 'all' : 'none',
                            enabled: canUse('location', l.id),
                            onClick: () => setLeaves([leaf], !checked.has(key(leaf))),
                            size: 'sm',
                            name: `${zone.name} › ${l.name}`,
                            label: (
                              <>
                                <MapPin className="size-3" /> {l.name}
                              </>
                            ),
                          })}
                        </span>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
