/**
 * Rôles et privilèges.
 *
 *  GET    /api/roles        rôles utilisables dans l'entité courante (multi-entités + propres à l'entité)
 *  POST   /api/roles        création d'un rôle personnalisé (roles.manage)
 *  PUT    /api/roles/:id    modification : nom, description, privilèges (roles.manage)
 *  DELETE /api/roles/:id    suppression d'un rôle personnalisé non attribué (roles.manage)
 *
 * Règles :
 *  - rôle multi-entité (GLOBAL) : réservé à qui a roles.manage sur toutes les entités ;
 *    rôle propre à une entité (ENTITY) : roles.manage dans cette entité suffit ;
 *  - un rôle ne peut contenir que des privilèges que l'on possède soi-même ;
 *  - le Super Admin est verrouillé ; les rôles système ne peuvent pas être supprimés.
 */
import { Router, type Request, type Response } from 'express';
import { fieldErrors, GLOBAL_ONLY_PERMISSIONS, isPermission, roleSchema, type Permission, type RoleDto } from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { forbidden, requireOrg } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

const include = { permissions: true, _count: { select: { assignments: true } } } satisfies Prisma.RoleInclude;
type Row = Prisma.RoleGetPayload<{ include: typeof include }>;

const toDto = (r: Row): RoleDto => ({
  id: r.id,
  key: r.key,
  name: r.name,
  description: r.description,
  scope: r.scope as RoleDto['scope'],
  organizationId: r.organizationId,
  locked: r.locked,
  permissions: r.permissions.map((p) => p.permission),
  userCount: r._count.assignments,
});

/** Peut gérer ce type de rôle (multi-entités, ou propre à une entité). */
const managesRoles = (req: Request, orgId: string | null) =>
  orgId === null ? req.access!.canGlobally('roles.manage') : req.access!.can('roles.manage', orgId) && req.access!.canWholeOrg('roles.manage', orgId);

/** Vérifie le formulaire et les droits ; renvoie les données ou null (réponse envoyée). */
function prepare(req: Request, res: Response) {
  const parsed = roleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return null;
  }
  const d = parsed.data;
  const orgId = d.scope === 'GLOBAL' ? null : d.organizationId;
  if (!managesRoles(req, orgId)) {
    forbidden(res, orgId === null ? 'Seul un gestionnaire de toutes les entités peut gérer un rôle multi-entité' : undefined);
    return null;
  }
  const perms = [...new Set(d.permissions)].filter(isPermission);
  if (orgId !== null && perms.some((p) => GLOBAL_ONLY_PERMISSIONS.includes(p))) {
    res.status(400).json({ error: 'Les privilèges « entités » et « messages de groupe » sont réservés aux rôles multi-entités' });
    return null;
  }
  const access = req.access!;
  const missing = perms.find((p: Permission) => (orgId === null ? !access.canGlobally(p) : !access.permissionsIn(orgId).has(p)));
  if (missing) {
    forbidden(res, 'Un rôle ne peut contenir que des privilèges que vous possédez vous-même');
    return null;
  }
  return { ...d, organizationId: orgId, permissions: perms };
}

export const rolesRouter = Router();
rolesRouter.use(requireAuth, requireOrg);

rolesRouter.get('/', async (req, res) => {
  if (!req.access!.can('roles.manage', req.orgId!) && !req.access!.can('users.manage', req.orgId!)) return forbidden(res);
  const roles = await prisma.role.findMany({
    where: { OR: [{ scope: 'GLOBAL' }, { organizationId: req.orgId! }] },
    include,
    orderBy: [{ key: 'asc' }, { name: 'asc' }],
  });
  // Rôles système d'abord, dans l'ordre logique ; puis les rôles personnalisés.
  const order = ['SUPER_ADMIN', 'ADMIN', 'PUBLISHER', 'EDITOR', 'DEVICE_MANAGER', 'MANAGER', 'DIRECTION', 'VIEWER'];
  roles.sort((a, b) => (a.key ? order.indexOf(a.key) : 99) - (b.key ? order.indexOf(b.key) : 99) || a.name.localeCompare(b.name));
  res.json(roles.map(toDto));
});

rolesRouter.post('/', async (req, res) => {
  const d = prepare(req, res);
  if (!d) return;
  if (await prisma.role.findFirst({ where: { name: d.name, organizationId: d.organizationId } })) {
    res.status(409).json({ error: 'Un rôle porte déjà ce nom', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  const role = await prisma.role.create({
    data: {
      name: d.name,
      description: d.description,
      scope: d.scope,
      organizationId: d.organizationId,
      permissions: { create: d.permissions.map((permission) => ({ permission })) },
    },
    include,
  });
  await audit(req, 'CREATE', 'Role', role.id, { name: role.name, scope: role.scope, permissions: d.permissions.length }, undefined, d.organizationId);
  res.status(201).json(toDto(role));
});

rolesRouter.put('/:id', async (req, res) => {
  const existing = await prisma.role.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Rôle introuvable' });
    return;
  }
  if (existing.locked) return forbidden(res, 'Ce rôle est verrouillé');
  if (!managesRoles(req, existing.organizationId)) return forbidden(res);
  // Un rôle système garde son nom et reste multi-entités.
  const body = existing.key ? { ...req.body, name: existing.name, scope: 'GLOBAL', organizationId: null } : req.body;
  req.body = body;
  const d = prepare(req, res);
  if (!d) return;
  const clash = await prisma.role.findFirst({ where: { name: d.name, organizationId: d.organizationId } });
  if (clash && clash.id !== existing.id) {
    res.status(409).json({ error: 'Un rôle porte déjà ce nom', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  // Changer un rôle de portée alors qu'il est attribué casserait des attributions.
  if (existing.scope !== d.scope || existing.organizationId !== d.organizationId) {
    if (await prisma.roleAssignment.count({ where: { roleId: existing.id } })) {
      res.status(400).json({ error: 'Ce rôle est déjà attribué : sa portée (entités) ne peut plus être modifiée' });
      return;
    }
  }
  const [, role] = await prisma.$transaction([
    prisma.rolePermission.deleteMany({ where: { roleId: existing.id } }),
    prisma.role.update({
      where: { id: existing.id },
      data: {
        name: d.name,
        description: d.description,
        scope: d.scope,
        organizationId: d.organizationId,
        permissions: { create: d.permissions.map((permission) => ({ permission })) },
      },
      include,
    }),
  ]);
  await audit(req, 'UPDATE', 'Role', role.id, { name: role.name, permissions: d.permissions.length }, undefined, d.organizationId);
  res.json(toDto(role));
});

rolesRouter.delete('/:id', async (req, res) => {
  const existing = await prisma.role.findUnique({ where: { id: String(req.params.id) }, include });
  if (!existing) {
    res.status(404).json({ error: 'Rôle introuvable' });
    return;
  }
  if (existing.key) return forbidden(res, 'Les rôles système ne peuvent pas être supprimés');
  if (!managesRoles(req, existing.organizationId)) return forbidden(res);
  if (existing._count.assignments > 0) {
    res.status(400).json({ error: `Ce rôle est attribué à ${existing._count.assignments} utilisateur(s) : retirez-le d’abord` });
    return;
  }
  await prisma.role.delete({ where: { id: existing.id } });
  await audit(req, 'DELETE', 'Role', existing.id, { name: existing.name }, undefined, existing.organizationId);
  res.status(204).end();
});
