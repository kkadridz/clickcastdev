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
 * (Direction, RH), éventuellement limités à certains lieux :
 *  - un manager limité propose pour un lieu de travail de son périmètre ;
 *  - un décideur limité ne voit et ne décide que pour les lieux de son périmètre.
 * Les lauréats sont affichés pendant la période choisie, sur les lieux d'affichage
 * choisis lors de la décision (par défaut : le lieu de travail ; vide = toute l'entité).
 */
import { Router, type Request, type Response } from 'express';
import {
  bulkEnabledSchema,
  fieldErrors,
  isEmptyPlaces,
  NOMINATION_REASONS,
  nominationDecisionSchema,
  nominationSchema,
  parsePlaces,
  serializePlaces,
  type BulkEnabledResult,
  type NominationDto,
  type NominationReason,
  type NominationStatus,
  type PlaceSet,
} from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { forbidden, requireOrg } from '../access/access';
import { targetProblem } from '../access/targeting';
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

/** Privilège sur ces lieux (vide = toute l'entité). */
const covers = (req: Request, perm: 'employeeOfMonth.propose' | 'employeeOfMonth.decide', places: PlaceSet) =>
  isEmptyPlaces(places) ? req.access!.canWholeOrg(perm, req.orgId!) : req.access!.coversPlaces(perm, req.orgId!, places);
/** Le décideur peut-il statuer sur cette proposition (lieu de travail dans son périmètre) ? */
const decidesFor = (req: Request, r: { workplace: string }) => canDecide(req) && covers(req, 'employeeOfMonth.decide', parsePlaces(r.workplace));
const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** L'auteur peut modifier / retirer sa proposition tant qu'elle n'est pas décidée ; un décideur toujours. */
const canEditRow = (req: Request, r: Row) => decidesFor(req, r) || (r.proposedById === req.user!.id && r.status === 'PROPOSED');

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
    workplace: parsePlaces(r.workplace),
    displayPlaces: parsePlaces(r.displayPlaces),
    status: r.status as NominationStatus,
    proposedBy: r.proposedBy,
    createdAt: r.createdAt.toISOString(),
    decidedBy: r.decidedBy,
    decidedAt: iso(r.decidedAt),
    decisionNote: r.decisionNote,
    displayFrom: iso(r.displayFrom),
    displayUntil: iso(r.displayUntil),
    displayEnabled: r.displayEnabled,
    can: { edit: canEditRow(req, r), delete: canEditRow(req, r), decide: decidesFor(req, r) },
  };
}

/** Pastille du menu : propositions en attente de décision (pour les décideurs). */
export async function pendingNominationsCount(req: Request): Promise<number> {
  if (!canDecide(req)) return 0;
  const rows = await prisma.employeeNomination.findMany({ where: { organizationId: req.orgId!, status: 'PROPOSED' }, select: { workplace: true } });
  return rows.filter((r) => decidesFor(req, r)).length;
}

/** Lieu de travail : existant, et dans le périmètre du manager (obligatoire s'il est limité à certains lieux). */
async function workplaceProblem(req: Request, workplace: PlaceSet): Promise<string | null> {
  const problem = await targetProblem({ organizationId: req.orgId!, ...workplace, organizationIds: [] });
  if (problem) return problem;
  if (!covers(req, 'employeeOfMonth.propose', workplace) && !covers(req, 'employeeOfMonth.decide', workplace)) {
    if (isEmptyPlaces(workplace)) return 'Indiquez le lieu de travail de l’employé';
    return 'Ce lieu de travail est hors de votre périmètre';
  }
  return null;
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
  // Un décideur limité à certains lieux ne voit que les propositions de ses lieux (et les siennes) ;
  // une proposition sans lieu de travail concerne toute l'entité : réservée aux décideurs de toute l'entité.
  const visible = rows.filter((r) => {
    if (r.proposedById === req.user!.id || req.access!.canWholeOrg('employeeOfMonth.decide', req.orgId!)) return true;
    const workplace = parsePlaces(r.workplace);
    return canDecide(req) && !isEmptyPlaces(workplace) && req.access!.overlapsPlaces('employeeOfMonth.decide', req.orgId!, workplace);
  });
  res.json(visible.map((r) => toDto(req, r)));
});

nominationsRouter.post('/', async (req, res) => {
  if (!canPropose(req)) return forbidden(res);
  const parsed = nominationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const problem = (await photoProblem(parsed.data.photoId)) ?? (await workplaceProblem(req, parsed.data.workplace));
  if (problem) {
    res.status(400).json({ error: problem, fields: { workplace: problem } });
    return;
  }
  const row = await prisma.employeeNomination.create({
    data: { ...parsed.data, workplace: serializePlaces(parsed.data.workplace), organizationId: req.orgId!, proposedById: req.user!.id },
    include,
  });
  await audit(req, 'CREATE', 'EmployeeNomination', row.id, { name: row.fullName, month: row.month, reason: row.reason });
  res.status(201).json(toDto(req, row));
});

async function load(req: Request, res: Response): Promise<Row | null> {
  const row = await prisma.employeeNomination.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId! }, include });
  if (!row || (row.proposedById !== req.user!.id && !(canDecide(req) && req.access!.overlapsPlaces('employeeOfMonth.decide', req.orgId!, parsePlaces(row.workplace))))) {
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
  const problem = (await photoProblem(parsed.data.photoId)) ?? (await workplaceProblem(req, parsed.data.workplace));
  if (problem) {
    res.status(400).json({ error: problem, fields: { workplace: problem } });
    return;
  }
  const row = await prisma.employeeNomination.update({
    where: { id: existing.id },
    data: { ...parsed.data, workplace: serializePlaces(parsed.data.workplace) },
    include,
  });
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

/** Activer / désactiver l'affichage d'un ou plusieurs lauréats (sans annuler la décision). */
nominationsRouter.post('/bulk-enabled', async (req, res) => {
  if (!canDecide(req)) return forbidden(res);
  const parsed = bulkEnabledSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Sélection invalide', fields: fieldErrors(parsed.error) });
    return;
  }
  const { ids, enabled } = parsed.data;
  const rows = await prisma.employeeNomination.findMany({ where: { id: { in: ids }, organizationId: req.orgId!, status: 'SELECTED' } });
  const allowed = rows.filter((r) => decidesFor(req, r));
  const changed = allowed.filter((r) => r.displayEnabled !== enabled);
  if (changed.length) {
    await prisma.employeeNomination.updateMany({ where: { id: { in: changed.map((r) => r.id) } }, data: { displayEnabled: enabled } });
    for (const r of changed) await audit(req, enabled ? 'ACTIVATE' : 'DEACTIVATE', 'EmployeeNomination', r.id, { name: r.fullName, month: r.month });
    notifyPlayers();
  }
  const body: BulkEnabledResult = { updated: allowed.length, skipped: ids.length - allowed.length };
  res.json(body);
});

nominationsRouter.post('/:id/decision', async (req, res) => {
  if (!canDecide(req)) return forbidden(res);
  const existing = await load(req, res);
  if (!existing) return;
  if (!decidesFor(req, existing)) return forbidden(res, 'Cet employé travaille hors de votre périmètre');
  const parsed = nominationDecisionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const { status, note, displayFrom, displayUntil, displayPlaces } = parsed.data;
  if (status === 'SELECTED') {
    const problem = await targetProblem({ organizationId: req.orgId!, ...displayPlaces, organizationIds: [] });
    if (problem) {
      res.status(400).json({ error: problem });
      return;
    }
    if (!covers(req, 'employeeOfMonth.decide', displayPlaces)) {
      return forbidden(res, isEmptyPlaces(displayPlaces) ? 'Choisissez des lieux d’affichage de votre périmètre' : 'Un lieu d’affichage est hors de votre périmètre');
    }
  }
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
      displayPlaces: status === 'SELECTED' ? serializePlaces(displayPlaces) : '',
      // Une nouvelle désignation remet l'affichage en marche.
      displayEnabled: true,
    },
    include,
  });
  const action = status === 'SELECTED' ? 'NOMINATION_SELECT' : status === 'NOT_SELECTED' ? 'NOMINATION_REJECT' : 'NOMINATION_RESET';
  await audit(req, action, 'EmployeeNomination', row.id, { name: row.fullName, month: row.month, ...(note && { note }) });
  if (status === 'SELECTED' || existing.status === 'SELECTED') notifyPlayers();
  res.json(toDto(req, row));
});
