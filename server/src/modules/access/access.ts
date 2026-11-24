/**
 * Droits d'accès : chargement des attributions d'un utilisateur, entité
 * courante, contrôle des privilèges, et rôles système.
 *
 * Chaque requête du back-office indique l'entité sur laquelle on travaille
 * (en-tête "X-Organization-Id", ajouté automatiquement par l'interface).
 */
import type { NextFunction, Request, Response } from 'express';
import { Access, ALL_PERMISSIONS, isPermission, SYSTEM_ROLE_KEYS, SYSTEM_ROLES, type GrantDto, type Permission } from '@baladna/shared';
import { prisma } from '../../db';
import { placesIndex } from './targeting';

declare module 'express-serve-static-core' {
  interface Request {
    /** Droits de l'utilisateur connecté (rempli par requireAuth). */
    access?: Access;
    /** Entité courante (rempli par requireOrg). */
    orgId?: string;
  }
}

/** Attributions de rôles d'un utilisateur, sous forme exploitable par Access. */
export async function loadGrants(userId: string): Promise<GrantDto[]> {
  const assignments = await prisma.roleAssignment.findMany({
    where: { userId },
    include: {
      role: { include: { permissions: true } },
      areas: { select: { areaId: true } },
      zones: { select: { zoneId: true } },
      locations: { select: { locationId: true } },
    },
  });
  return assignments.map((a) => ({
    roleId: a.roleId,
    roleKey: a.role.key,
    roleName: a.role.name,
    organizationId: a.organizationId,
    allZones: a.allZones,
    areaIds: a.areas.map((x) => x.areaId),
    zoneIds: a.zones.map((z) => z.zoneId),
    locationIds: a.locations.map((x) => x.locationId),
    permissions: a.role.permissions.map((p) => p.permission).filter(isPermission),
  }));
}

/**
 * Exige une entité courante valide, à laquelle l'utilisateur a accès
 * (en-tête X-Organization-Id). À placer après requireAuth.
 */
export async function requireOrg(req: Request, res: Response, next: NextFunction) {
  const orgId = req.headers['x-organization-id'];
  if (typeof orgId !== 'string' || !orgId) {
    res.status(400).json({ error: 'Choisissez une entité' });
    return;
  }
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org || !req.access?.hasOrganization(orgId)) {
    res.status(403).json({ error: 'Vous n’avez pas accès à cette entité' });
    return;
  }
  req.orgId = orgId;
  // Lieux de l'entité : pour les droits sur les ciblages par area ou emplacement exact.
  req.access?.withPlaces(await placesIndex(orgId));
  next();
}

/** Exige un privilège dans l'entité courante (à placer après requireOrg). */
export function requirePermission(...perms: Permission[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!perms.some((p) => req.access?.can(p, req.orgId!))) {
      res.status(403).json({ error: 'Action non autorisée pour votre rôle' });
      return;
    }
    next();
  };
}

/** Refuse avec 403 (message commun). */
export const forbidden = (res: Response, error = 'Action non autorisée pour votre rôle') => {
  res.status(403).json({ error });
};

/**
 * Rôles système : créés s'ils n'existent pas. Le Super Admin reçoit toujours
 * tous les privilèges (y compris ceux ajoutés dans une nouvelle version).
 * Les autres rôles système gardent les privilèges choisis par l'utilisateur ;
 * ils ne reçoivent leurs privilèges par défaut qu'à leur création.
 */
export async function ensureSystemRoles() {
  for (const key of SYSTEM_ROLE_KEYS) {
    const def = SYSTEM_ROLES[key];
    let role = await prisma.role.findUnique({ where: { key }, include: { permissions: true } });
    role ??= await prisma.role.create({
      data: { key, name: def.name, scope: 'GLOBAL', locked: key === 'SUPER_ADMIN' },
      include: { permissions: true },
    });
    const wanted = key === 'SUPER_ADMIN' ? ALL_PERMISSIONS : role.permissions.length === 0 ? def.permissions : null;
    if (wanted) {
      await prisma.$transaction([
        prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
        prisma.rolePermission.createMany({ data: wanted.map((permission) => ({ roleId: role.id, permission })) }),
        prisma.role.update({ where: { id: role.id }, data: { description: role.description ?? def.description } }),
      ]);
    }
  }
}
