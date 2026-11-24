/**
 * Utilisateurs et attributions de rôles (privilège users.manage).
 *
 *  GET  /api/users        comptes ayant un rôle dans l'entité courante (tous les comptes
 *                         pour qui gère les utilisateurs de toutes les entités)
 *  POST /api/users        création : nom, e-mail, mot de passe provisoire, attributions
 *  PUT  /api/users/:id    modification : nom, actif, nouveau mot de passe facultatif, attributions
 *
 * Une attribution = un rôle, une entité (ou toutes) et des zones (toutes ou certaines).
 *
 * Règles de sécurité :
 *  - on ne gère que les attributions des entités où l'on a users.manage sur toutes les zones
 *    (« toutes les entités » : seulement avec users.manage sur toutes les entités) ;
 *  - on ne peut pas donner un rôle contenant un privilège qu'on n'a pas soi-même ;
 *  - un compte n'est jamais supprimé (il est désactivé) : l'historique garde ses actions ;
 *  - il reste toujours au moins un Super Admin actif, et on ne peut pas se désactiver soi-même.
 */
import { Router, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { fieldErrors, userCreateSchema, userUpdateSchema, type AssignmentInput, type UserDto } from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { forbidden, requireOrg, requirePermission } from '../access/access';
import { targetProblem } from '../access/targeting';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

const include = {
  assignments: {
    include: {
      role: { select: { id: true, key: true, name: true } },
      areas: { select: { areaId: true } },
      zones: { select: { zoneId: true } },
      locations: { select: { locationId: true } },
    },
    orderBy: { createdAt: 'asc' },
  },
} satisfies Prisma.UserInclude;
type Row = Prisma.UserGetPayload<{ include: typeof include }>;

const toDto = (u: Row): UserDto => ({
  id: u.id,
  email: u.email,
  name: u.name,
  active: u.active,
  lockedUntil: u.lockedUntil && u.lockedUntil > new Date() ? u.lockedUntil.toISOString() : null,
  lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
  createdAt: u.createdAt.toISOString(),
  assignments: u.assignments.map((a) => ({
    id: a.id,
    roleId: a.roleId,
    roleKey: a.role.key,
    roleName: a.role.name,
    organizationId: a.organizationId,
    allZones: a.allZones,
    areaIds: a.areas.map((x) => x.areaId),
    zoneIds: a.zones.map((z) => z.zoneId),
    locationIds: a.locations.map((x) => x.locationId),
  })),
});

/** L'utilisateur connecté peut-il gérer les attributions de cette entité (null = toutes) ? */
function managesOrg(req: Request, orgId: string | null) {
  return orgId === null ? req.access!.canGlobally('users.manage') : req.access!.canWholeOrg('users.manage', orgId);
}

/** Message d'erreur si l'attribution ne peut pas être donnée par l'utilisateur connecté, sinon null. */
async function grantProblem(req: Request, a: AssignmentInput): Promise<string | null> {
  const access = req.access!;
  const orgId = a.organizationId ?? null;
  if (!managesOrg(req, orgId)) return 'Vous ne pouvez pas attribuer de rôle dans cette entité';
  const role = await prisma.role.findUnique({ where: { id: a.roleId }, include: { permissions: true } });
  if (!role) return 'Rôle introuvable';
  if (role.scope === 'ENTITY' && role.organizationId !== orgId) return `Le rôle « ${role.name} » est propre à une autre entité`;
  if (orgId === null && role.scope !== 'GLOBAL') return 'Seul un rôle multi-entité peut être donné pour toutes les entités';
  if (orgId && !(await prisma.organization.count({ where: { id: orgId } }))) return 'Entité introuvable';
  if (orgId && !a.allZones) {
    const problem = await targetProblem({ organizationId: orgId, areaIds: a.areaIds ?? [], zoneIds: a.zoneIds ?? [], locationIds: a.locationIds ?? [], organizationIds: [] });
    if (problem) return problem;
  }
  // Plafond : on ne donne pas un privilège qu'on n'a pas soi-même.
  const mine = orgId === null ? null : access.permissionsIn(orgId);
  const missing = role.permissions.find((p) =>
    mine === null ? !access.canGlobally(p.permission as never) : !mine.has(p.permission as never),
  );
  if (missing) return `Vous ne pouvez pas attribuer le rôle « ${role.name} » : il contient des privilèges que vous n’avez pas`;
  return null;
}

/** Lieux d'une attribution limitée (areas, zones, emplacements exacts). */
const placeRows = (a: Pick<AssignmentInput, 'areaIds' | 'zoneIds' | 'locationIds'> | null) => ({
  areas: { create: [...new Set(a?.areaIds ?? [])].map((areaId) => ({ areaId })) },
  zones: { create: [...new Set(a?.zoneIds ?? [])].map((zoneId) => ({ zoneId })) },
  locations: { create: [...new Set(a?.locationIds ?? [])].map((locationId) => ({ locationId })) },
});

/** Attributions à créer (avec leurs lieux). */
const assignmentRows = (list: AssignmentInput[]) =>
  list.map((a) => ({
    roleId: a.roleId,
    organizationId: a.organizationId ?? null,
    allZones: a.organizationId ? (a.allZones ?? true) : true,
    ...placeRows(a.organizationId && a.allZones === false ? a : null),
  }));

async function checkAll(req: Request, res: Response, list: AssignmentInput[]) {
  for (const a of list) {
    const problem = await grantProblem(req, a);
    if (problem) {
      forbidden(res, problem);
      return false;
    }
  }
  return true;
}

/** Nombre de Super Admins actifs (attribution « toutes les entités »). */
const activeSuperAdmins = () =>
  prisma.user.count({ where: { active: true, assignments: { some: { organizationId: null, role: { key: 'SUPER_ADMIN' } } } } });

export const usersRouter = Router();
usersRouter.use(requireAuth, requireOrg, requirePermission('users.manage'));

usersRouter.get('/', async (req, res) => {
  const where: Prisma.UserWhereInput = req.access!.canGlobally('users.manage')
    ? {}
    : { assignments: { some: { OR: [{ organizationId: req.orgId! }, { organizationId: null }] } } };
  const users = await prisma.user.findMany({ where, include, orderBy: [{ active: 'desc' }, { name: 'asc' }] });
  res.json(users.map(toDto));
});

usersRouter.post('/', async (req, res) => {
  const parsed = userCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const { name, email, password, assignments } = parsed.data;
  if (await prisma.user.findUnique({ where: { email } })) {
    res.status(409).json({ error: 'Cette adresse e-mail est déjà utilisée', fields: { email: 'Adresse déjà utilisée' } });
    return;
  }
  if (!(await checkAll(req, res, assignments))) return;
  const user = await prisma.user.create({
    data: { name, email, passwordHash: await bcrypt.hash(password, 12), assignments: { create: assignmentRows(assignments) } },
    include,
  });
  await audit(req, 'CREATE', 'User', user.id, { name, email, roles: user.assignments.map((a) => a.role.name) });
  res.status(201).json(toDto(user));
});

usersRouter.put('/:id', async (req, res) => {
  const parsed = userUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const existing = await prisma.user.findUnique({ where: { id: String(req.params.id) }, include });
  if (!existing) {
    res.status(404).json({ error: 'Utilisateur introuvable' });
    return;
  }
  const { name, active, password, assignments } = parsed.data;
  const self = existing.id === req.user!.id;
  if (self && !active) {
    res.status(400).json({ error: 'Vous ne pouvez pas désactiver votre propre compte' });
    return;
  }

  // Seules les attributions des entités que l'on gère sont remplacées ; les autres sont conservées.
  const kept = existing.assignments.filter((a) => !managesOrg(req, a.organizationId));
  const replaced = existing.assignments.filter((a) => managesOrg(req, a.organizationId));
  const incoming = assignments.filter((a) => managesOrg(req, a.organizationId ?? null));
  if (incoming.length !== assignments.length) return forbidden(res, 'Vous ne pouvez pas attribuer de rôle dans cette entité');
  if (!(await checkAll(req, res, incoming))) return;
  // Retirer une attribution suppose aussi de pouvoir la donner (on ne retire pas un rôle plus fort que le sien).
  for (const a of replaced) {
    const stillThere = incoming.some((i) => i.roleId === a.roleId && (i.organizationId ?? null) === a.organizationId);
    if (!stillThere) {
      const problem = await grantProblem(req, { roleId: a.roleId, organizationId: a.organizationId, allZones: true, areaIds: [], zoneIds: [], locationIds: [] });
      if (problem) return forbidden(res, problem.replace('attribuer', 'retirer'));
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.roleAssignment.deleteMany({ where: { id: { in: replaced.map((a) => a.id) } } });
    return tx.user.update({
      where: { id: existing.id },
      data: {
        name,
        active,
        ...(password && { passwordHash: await bcrypt.hash(password, 12), failedLoginCount: 0, lockedUntil: null }),
        assignments: { create: assignmentRows(incoming) },
      },
      include,
    });
  });
  if ((await activeSuperAdmins()) === 0) {
    // Annulation : on restaure l'état précédent (il doit rester un Super Admin actif).
    await prisma.$transaction([
      prisma.roleAssignment.deleteMany({ where: { userId: existing.id, id: { notIn: kept.map((a) => a.id) } } }),
      prisma.user.update({
        where: { id: existing.id },
        data: {
          active: existing.active,
          assignments: {
            create: replaced.map((a) => ({
              roleId: a.roleId,
              organizationId: a.organizationId,
              allZones: a.allZones,
              areas: { create: a.areas },
              zones: { create: a.zones },
              locations: { create: a.locations },
            })),
          },
        },
      }),
    ]);
    res.status(400).json({ error: 'Il doit rester au moins un Super Admin actif' });
    return;
  }
  await audit(req, 'UPDATE', 'User', updated.id, {
    name,
    ...(existing.active !== active && { active }),
    ...(password && { passwordReset: true }),
    roles: updated.assignments.map((a) => a.role.name),
  });
  res.json(toDto(updated));
});
