/**
 * Historique des actions de l'entité courante (privilège audit.view).
 *
 *  GET /api/audit?page=1&userId=…&action=…&entityType=…&from=AAAA-MM-JJ&to=AAAA-MM-JJ
 *  GET /api/audit/filters   valeurs disponibles pour les filtres
 */
import { Router, type Request } from 'express';
import type { AuditLogDto, AuditPageDto } from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { requireOrg, requirePermission } from '../access/access';
import { requireAuth } from '../auth/session';

const PAGE_SIZE = 50;
const str = (v: unknown) => (typeof v === 'string' && v ? v : undefined);

function parseDetails(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { texte: raw };
  }
}

export const auditRouter = Router();
auditRouter.use(requireAuth, requireOrg, requirePermission('audit.view'));

/**
 * Lignes visibles : celles de l'entité courante, plus les actions générales
 * (connexions, rôles, entités…) pour ceux qui ont l'historique de toutes les entités.
 */
const scopeWhere = (req: Request): Prisma.AuditLogWhereInput =>
  req.access!.canGlobally('audit.view') ? { OR: [{ organizationId: req.orgId! }, { organizationId: null }] } : { organizationId: req.orgId! };

auditRouter.get('/', async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const from = str(req.query.from);
  const to = str(req.query.to);
  const where: Prisma.AuditLogWhereInput = {
    AND: [scopeWhere(req)],
    userId: str(req.query.userId),
    action: str(req.query.action),
    entityType: str(req.query.entityType),
    ...((from || to) && {
      createdAt: {
        ...(from && { gte: new Date(`${from}T00:00`) }),
        ...(to && { lte: new Date(`${to}T23:59:59.999`) }),
      },
    }),
  };
  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: { user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  const items: AuditLogDto[] = rows.map((r) => ({
    id: r.id,
    action: r.action,
    entityType: r.entityType,
    entityId: r.entityId,
    details: parseDetails(r.details),
    user: r.user,
    ipAddress: r.ipAddress,
    createdAt: r.createdAt.toISOString(),
  }));
  const body: AuditPageDto = { items, total, page, pageSize: PAGE_SIZE };
  res.json(body);
});

auditRouter.get('/filters', async (req, res) => {
  const where = scopeWhere(req);
  const [actions, entityTypes, users] = await Promise.all([
    prisma.auditLog.findMany({ where, distinct: ['action'], select: { action: true }, orderBy: { action: 'asc' } }),
    prisma.auditLog.findMany({ where, distinct: ['entityType'], select: { entityType: true }, orderBy: { entityType: 'asc' } }),
    prisma.user.findMany({ where: { auditLogs: { some: where } }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  ]);
  res.json({ actions: actions.map((a) => a.action), entityTypes: entityTypes.map((e) => e.entityType), users });
});
