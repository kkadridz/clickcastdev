/**
 * Ciblage des contenus et du bandeau : toute l'entité, certaines zones,
 * ou plusieurs entités (message de groupe).
 */
import type { Target, TargetMode } from '@baladna/shared';
import { prisma } from '../../db';

/** Ciblage d'un enregistrement chargé avec ses zones et entités. */
export function targetOf(row: {
  organizationId: string;
  targetMode: string;
  zones: Array<{ zoneId: string }>;
  organizations: Array<{ organizationId: string }>;
}): Target {
  return {
    organizationId: row.organizationId,
    targetMode: row.targetMode as TargetMode,
    zoneIds: row.zones.map((z) => z.zoneId),
    organizationIds: row.organizations.map((o) => o.organizationId),
  };
}

/** Ciblage normalisé à enregistrer (listes vidées selon le mode). */
export function normalizeTarget(orgId: string, d: { targetMode: TargetMode; zoneIds: string[]; organizationIds: string[] }): Target {
  return {
    organizationId: orgId,
    targetMode: d.targetMode,
    zoneIds: d.targetMode === 'ZONES' ? [...new Set(d.zoneIds)] : [],
    organizationIds: d.targetMode === 'GROUP' ? [...new Set(d.organizationIds)].filter((o) => o !== orgId) : [],
  };
}

/** Message d'erreur si une zone n'appartient pas à l'entité ou si une entité n'existe pas. */
export async function targetProblem(t: Target): Promise<string | null> {
  if (t.zoneIds.length) {
    const ok = await prisma.zone.count({ where: { id: { in: t.zoneIds }, organizationId: t.organizationId } });
    if (ok !== t.zoneIds.length) return 'Une zone choisie n’existe plus';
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

/** Lignes de liaison à créer pour les zones / entités ciblées. */
export const targetRows = (t: Target) => ({
  zones: { create: t.zoneIds.map((zoneId) => ({ zoneId })) },
  organizations: { create: t.organizationIds.map((organizationId) => ({ organizationId })) },
});
