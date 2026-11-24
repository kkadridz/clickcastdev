/**
 * Employé du mois (par entité).
 *
 *  GET    /api/nominations?month=AAAA-MM     propositions du mois
 *                                             (les décideurs voient tout ; un manager voit les siennes)
 *  POST   /api/nominations                   proposition d'un manager (motif + pourquoi)
 *  PUT    /api/nominations/:id               modification (auteur tant que non décidé, ou décideur)
 *  DELETE /api/nominations/:id               suppression (auteur tant que non décidé, ou décideur)
 *  POST   /api/nominations/:id/decision      Direction / RH : lauréat, non retenu, ou remise en attente
 *
 * Privilèges : « employeeOfMonth.propose » (managers) et « employeeOfMonth.decide »
 * (Direction, RH). Les lauréats sont affichés sur les écrans de l'entité
 * pendant la période choisie lors de la décision.
 */
import { Router, type Request, type Response } from 'express';
import {
  fieldErrors,
  NOMINATION_REASONS,
  nominationDecisionSchema,
  nominationSchema,
  type NominationDto,
  type NominationReason,
  type NominationStatus,
} from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { forbidden, requireOrg } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';
import { mediaUrl } from '../contents/mapper';

export const nominationsRouter = Router();
nominationsRouter.use(requireAuth, requireOrg);

const include = {
  proposedBy: { select: { id: true, name: true } },
  decidedBy: { select: { id: true, name: true } },
} satisfies Prisma.EmployeeNominationInclude;
type Row = Prisma.EmployeeNominationGetPayload<{ include: typeof include }>;

const canPropose = (req: Request) => req.access!.can('employeeOfMonth.propose', req.orgId!);
const canDecide = (req: Request) => req.access!.can('employeeOfMonth.decide', req.orgId!);
const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** L'auteur peut modifier / retirer sa proposition tant qu'elle n'est pas décidée ; un décideur toujours. */
const canEditRow = (req: Request, r: Row) => canDecide(req) || (r.proposedById === req.user!.id && r.status === 'PROPOSED');

function toDto(req: Request, r: Row): NominationDto {
  return {
    id: r.id,
    month: r.month,
    fullName: r.fullName,
    jobTitle: r.jobTitle,
    department: r.department,
    photoId: r.photoId,
    photoUrl: mediaUrl(r.photoId),
    reason: (NOMINATION_REASONS.includes(r.reason as NominationReason) ? r.reason : 'OTHER') as NominationReason,
    details: r.details,
    status: r.status as NominationStatus,
    proposedBy: r.proposedBy,
    createdAt: r.createdAt.toISOString(),
    decidedBy: r.decidedBy,
    decidedAt: iso(r.decidedAt),
    decisionNote: r.decisionNote,
    displayFrom: iso(r.displayFrom),
    displayUntil: iso(r.displayUntil),
    can: { edit: canEditRow(req, r), delete: canEditRow(req, r), decide: canDecide(req) },
  };
}

/** Pastille du menu : propositions en attente de décision (pour les décideurs). */
export async function pendingNominationsCount(req: Request): Promise<number> {
  if (!canDecide(req)) return 0;
  return prisma.employeeNomination.count({ where: { organizationId: req.orgId!, status: 'PROPOSED' } });
}

async function photoProblem(photoId: string | null): Promise<string | null> {
  if (!photoId) return null;
  const media = await prisma.mediaFile.findFirst({ where: { id: photoId, kind: 'IMAGE', status: 'READY' } });
  return media ? null : 'Photo introuvable : renvoyez-la';
}

nominationsRouter.get('/', async (req, res) => {
  if (!canPropose(req) && !canDecide(req)) return forbidden(res);
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : undefined;
  const rows = await prisma.employeeNomination.findMany({
    where: {
      organizationId: req.orgId!,
      ...(month && { month }),
      // Un manager ne voit que ses propositions.
      ...(!canDecide(req) && { proposedById: req.user!.id }),
    },
    include,
    orderBy: [{ month: 'desc' }, { createdAt: 'asc' }],
  });
  res.json(rows.map((r) => toDto(req, r)));
});

nominationsRouter.post('/', async (req, res) => {
  if (!canPropose(req)) return forbidden(res);
  const parsed = nominationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const problem = await photoProblem(parsed.data.photoId);
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  const row = await prisma.employeeNomination.create({
    data: { ...parsed.data, organizationId: req.orgId!, proposedById: req.user!.id },
    include,
  });
  await audit(req, 'CREATE', 'EmployeeNomination', row.id, { name: row.fullName, month: row.month, reason: row.reason });
  res.status(201).json(toDto(req, row));
});

async function load(req: Request, res: Response): Promise<Row | null> {
  const row = await prisma.employeeNomination.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId! }, include });
  if (!row || (!canDecide(req) && row.proposedById !== req.user!.id)) {
    res.status(404).json({ error: 'Proposition introuvable' });
    return null;
  }
  return row;
}

nominationsRouter.put('/:id', async (req, res) => {
  const existing = await load(req, res);
  if (!existing) return;
  if (!canEditRow(req, existing)) return forbidden(res, 'Cette proposition a déjà été examinée : elle ne peut plus être modifiée');
  const parsed = nominationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const problem = await photoProblem(parsed.data.photoId);
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  const row = await prisma.employeeNomination.update({ where: { id: existing.id }, data: parsed.data, include });
  await audit(req, 'UPDATE', 'EmployeeNomination', row.id, { name: row.fullName, month: row.month });
  if (row.status === 'SELECTED') notifyPlayers();
  res.json(toDto(req, row));
});

nominationsRouter.delete('/:id', async (req, res) => {
  const existing = await load(req, res);
  if (!existing) return;
  if (!canEditRow(req, existing)) return forbidden(res, 'Cette proposition a déjà été examinée : elle ne peut plus être supprimée');
  await prisma.employeeNomination.delete({ where: { id: existing.id } });
  await audit(req, 'DELETE', 'EmployeeNomination', existing.id, { name: existing.fullName, month: existing.month });
  if (existing.status === 'SELECTED') notifyPlayers();
  res.status(204).end();
});

nominationsRouter.post('/:id/decision', async (req, res) => {
  if (!canDecide(req)) return forbidden(res);
  const existing = await load(req, res);
  if (!existing) return;
  const parsed = nominationDecisionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const { status, note, displayFrom, displayUntil } = parsed.data;
  const decided = status !== 'PROPOSED';
  const row = await prisma.employeeNomination.update({
    where: { id: existing.id },
    data: {
      status,
      decisionNote: decided ? note : '',
      decidedById: decided ? req.user!.id : null,
      decidedAt: decided ? new Date() : null,
      displayFrom: status === 'SELECTED' && displayFrom ? new Date(displayFrom) : null,
      displayUntil: status === 'SELECTED' && displayUntil ? new Date(displayUntil) : null,
    },
    include,
  });
  const action = status === 'SELECTED' ? 'NOMINATION_SELECT' : status === 'NOT_SELECTED' ? 'NOMINATION_REJECT' : 'NOMINATION_RESET';
  await audit(req, action, 'EmployeeNomination', row.id, { name: row.fullName, month: row.month, ...(note && { note }) });
  if (status === 'SELECTED' || existing.status === 'SELECTED') notifyPlayers();
  res.json(toDto(req, row));
});
