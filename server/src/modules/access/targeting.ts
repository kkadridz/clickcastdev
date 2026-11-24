/**
 * Ciblage des contenus, du bandeau et des alertes :
 *  - toute l'entité ;
 *  - certains lieux (mode « ZONES ») : areas, zones et/ou emplacements exacts ;
 *  - plusieurs entités (message de groupe).
 *
 * Hiérarchie des lieux : Entité → Area → Zone → Emplacement exact.
 * Un écran reçoit un contenu ciblé « certains lieux » si celui-ci vise son
 * area, sa zone ou son emplacement exact.
 */
import { buildPlacesIndex, type PlacesIndex, type Target, type TargetMode } from '@baladna/shared';
import { prisma } from '../../db';

/** Liens à charger avec un contenu / message pour connaître son ciblage. */
export const targetInclude = {
  areas: { select: { areaId: true } },
  zones: { select: { zoneId: true } },
  locations: { select: { locationId: true } },
  organizations: { select: { organizationId: true } },
} as const;

/** Ciblage d'un enregistrement chargé avec ses areas, zones, emplacements et entités. */
export function targetOf(row: {
  organizationId: string;
  targetMode: string;
  areas?: Array<{ areaId: string }>;
  zones: Array<{ zoneId: string }>;
  locations?: Array<{ locationId: string }>;
  organizations: Array<{ organizationId: string }>;
}): Target {
  return {
    organizationId: row.organizationId,
    targetMode: row.targetMode as TargetMode,
    areaIds: (row.areas ?? []).map((a) => a.areaId),
    zoneIds: row.zones.map((z) => z.zoneId),
    locationIds: (row.locations ?? []).map((l) => l.locationId),
    organizationIds: row.organizations.map((o) => o.organizationId),
  };
}

/** Ciblage normalisé à enregistrer (listes vidées selon le mode). */
export function normalizeTarget(
  orgId: string,
  d: { targetMode: TargetMode; areaIds?: string[]; zoneIds: string[]; locationIds?: string[]; organizationIds: string[] },
): Target {
  const places = d.targetMode === 'ZONES';
  return {
    organizationId: orgId,
    targetMode: d.targetMode,
    areaIds: places ? [...new Set(d.areaIds ?? [])] : [],
    zoneIds: places ? [...new Set(d.zoneIds)] : [],
    locationIds: places ? [...new Set(d.locationIds ?? [])] : [],
    organizationIds: d.targetMode === 'GROUP' ? [...new Set(d.organizationIds)].filter((o) => o !== orgId) : [],
  };
}

/** Message d'erreur si un lieu n'appartient pas à l'entité ou si une entité n'existe pas. */
export async function targetProblem(t: Pick<Target, 'organizationId' | 'areaIds' | 'zoneIds' | 'locationIds' | 'organizationIds'>): Promise<string | null> {
  if (t.areaIds.length) {
    const ok = await prisma.area.count({ where: { id: { in: t.areaIds }, organizationId: t.organizationId } });
    if (ok !== t.areaIds.length) return 'Une area choisie n’existe plus';
  }
  if (t.zoneIds.length) {
    const ok = await prisma.zone.count({ where: { id: { in: t.zoneIds }, organizationId: t.organizationId } });
    if (ok !== t.zoneIds.length) return 'Une zone choisie n’existe plus';
  }
  if (t.locationIds.length) {
    const ok = await prisma.exactLocation.count({ where: { id: { in: t.locationIds }, zone: { organizationId: t.organizationId } } });
    if (ok !== t.locationIds.length) return 'Un emplacement choisi n’existe plus';
  }
  if (t.organizationIds.length) {
    const ok = await prisma.organization.count({ where: { id: { in: t.organizationIds }, active: true } });
    if (ok !== t.organizationIds.length) return 'Une entité choisie n’existe plus';
  }
  return null;
}

/** Contenus visibles dans une entité : les siens + les messages de groupe qui la visent. */
export const visibleInOrg = (orgId: string) => ({
  OR: [{ organizationId: orgId }, { targetMode: 'GROUP', organizations: { some: { organizationId: orgId } } }],
});

/** Lignes de liaison à créer pour les lieux / entités ciblés. */
export const targetRows = (t: Target) => ({
  areas: { create: t.areaIds.map((areaId) => ({ areaId })) },
  zones: { create: t.zoneIds.map((zoneId) => ({ zoneId })) },
  locations: { create: t.locationIds.map((locationId) => ({ locationId })) },
  organizations: { create: t.organizationIds.map((organizationId) => ({ organizationId })) },
});

/** Lieux de l'entité pour le calcul des droits (area → zones, emplacement → zone). */
export async function placesIndex(orgId: string): Promise<PlacesIndex> {
  const [zones, locations] = await Promise.all([
    prisma.zone.findMany({ where: { organizationId: orgId }, select: { id: true, areaId: true } }),
    prisma.exactLocation.findMany({ where: { zone: { organizationId: orgId } }, select: { id: true, zoneId: true } }),
  ]);
  return buildPlacesIndex(zones, locations);
}

/**
 * Condition « diffusé sur ces lieux » pour une requête Prisma (contenus, bandeau) :
 * ciblage « certains lieux » qui vise l'une de ces areas, zones ou emplacements.
 */
export function placesMatch(areaIds: string[], zoneIds: string[], locationIds: string[]) {
  return [
    ...(areaIds.length ? [{ areas: { some: { areaId: { in: areaIds } } } }] : []),
    ...(zoneIds.length ? [{ zones: { some: { zoneId: { in: zoneIds } } } }] : []),
    ...(locationIds.length ? [{ locations: { some: { locationId: { in: locationIds } } } }] : []),
  ];
}
