/**
 * Alerte urgente (sécurité, évacuation…), dans l'entité courante.
 *
 *  GET  /api/alerts               historique de l'entité (30 dernières)
 *  GET  /api/alerts/active        alertes à l'écran dans l'entité
 *  GET  /api/alerts/pending       alertes en attente de validation (que l'utilisateur peut traiter)
 *  POST /api/alerts               demande / déclenche une alerte : toute l'entité (par défaut) ou certaines zones
 *  POST /api/alerts/:id/approve   valide une alerte en attente → affichée immédiatement
 *  POST /api/alerts/:id/reject    refuse (valideur, motif obligatoire) ou annule (auteur) une alerte en attente
 *  POST /api/alerts/:id/clear     retire une alerte à l'écran
 *
 * Validation : une alerte demandée par un utilisateur qui n'a pas le privilège
 * « alerts.approve » sur les écrans visés reste EN ATTENTE jusqu'à sa validation
 * par un Publisher (ou Admin). Un valideur la déclenche directement.
 *
 * Périmètre : un utilisateur limité à certaines zones ne peut viser / valider /
 * retirer que des alertes portant sur ses zones (pas toute l'entité).
 * Une alerte mise à l'écran remplace les alertes en cours qu'elle couvre entièrement
 * (ex. une alerte « toute l'entité » remplace toutes les autres).
 * Les écrans concernés la reçoivent immédiatement (temps réel).
 */
import { Router, type Request } from 'express';
import {
  alertRejectSchema,
  alertSchema,
  fieldErrors,
  type AlertDto,
  type AlertLevel,
  type AlertSound,
  type AlertStatus,
  type Permission,
  type PlayerAlert,
} from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { notifyAlertsChanged } from '../../realtime';
import { forbidden, requireOrg } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

const user = { select: { id: true, name: true } };
const include = {
  createdBy: user,
  activatedBy: user,
  clearedBy: user,
  zones: { select: { zoneId: true } },
} satisfies Prisma.EmergencyAlertInclude;
type Row = Prisma.EmergencyAlertGetPayload<{ include: typeof include }>;

export const toPlayerAlert = (a: { id: string; level: string; title: string; message: string; sound: string | null; activatedAt: Date | null; createdAt: Date }): PlayerAlert => ({
  id: a.id,
  level: a.level as AlertLevel,
  title: a.title,
  message: a.message,
  sound: (a.sound as AlertSound | null) ?? null,
  activatedAt: (a.activatedAt ?? a.createdAt).toISOString(),
});

/** Le privilège s'applique à toutes les zones visées par l'alerte (aucune zone = toute l'entité). */
function covers(req: Request, perm: Permission, zoneIds: string[]) {
  const scope = req.access!.zoneScope(perm, req.orgId!);
  if (scope === null) return false;
  if (scope === 'ALL') return true;
  return zoneIds.length > 0 && zoneIds.every((z) => scope.includes(z));
}

const zoneIdsOf = (a: Row) => a.zones.map((z) => z.zoneId);

function toDto(req: Request, a: Row): AlertDto {
  const zones = zoneIdsOf(a);
  const pending = a.status === 'PENDING';
  return {
    id: a.id,
    level: a.level as AlertLevel,
    title: a.title,
    message: a.message,
    sound: (a.sound as AlertSound | null) ?? null,
    organizationId: a.organizationId,
    status: a.status as AlertStatus,
    zoneIds: zones,
    createdAt: a.createdAt.toISOString(),
    createdBy: a.createdBy,
    activatedAt: a.activatedAt?.toISOString() ?? null,
    activatedBy: a.activatedBy,
    clearedAt: a.clearedAt?.toISOString() ?? null,
    clearedBy: a.clearedBy,
    rejectReason: a.rejectReason,
    can: {
      approve: pending && covers(req, 'alerts.approve', zones),
      reject: pending && covers(req, 'alerts.approve', zones),
      cancel: pending && a.createdById === req.user!.id,
      clear: a.status === 'ACTIVE' && covers(req, 'alerts.clear', zones),
    },
  };
}

/** L'utilisateur voit cette alerte (toute l'entité, ou au moins une de ses zones). */
function visible(req: Request, a: Row) {
  if (a.createdById === req.user!.id) return true;
  const scopes = (['alerts.trigger', 'alerts.approve', 'alerts.clear'] as const).map((p) => req.access!.zoneScope(p, req.orgId!));
  const scope = scopes.includes('ALL') ? 'ALL' : scopes.some((s) => s !== null) ? scopes.flatMap((s) => (Array.isArray(s) ? s : [])) : req.access!.hasOrganization(req.orgId!) ? 'ALL' : null;
  if (scope === null) return false;
  if (scope === 'ALL' || a.zones.length === 0) return true;
  return a.zones.some((z) => scope.includes(z.zoneId));
}

/** Met une alerte à l'écran : remplace les alertes en cours qu'elle couvre entièrement. */
async function activate(req: Request, alertId: string, zones: string[]) {
  const now = new Date();
  const active = await prisma.emergencyAlert.findMany({ where: { organizationId: req.orgId!, status: 'ACTIVE' }, include });
  const replaced = active.filter((a) => zones.length === 0 || (a.zones.length > 0 && a.zones.every((z) => zones.includes(z.zoneId))));
  const [, updated] = await prisma.$transaction([
    prisma.emergencyAlert.updateMany({ where: { id: { in: replaced.map((a) => a.id) } }, data: { status: 'CLEARED', clearedAt: now, clearedById: req.user!.id } }),
    prisma.emergencyAlert.update({ where: { id: alertId }, data: { status: 'ACTIVE', activatedAt: now, activatedById: req.user!.id }, include }),
  ]);
  return updated;
}

export const alertsRouter = Router();
alertsRouter.use(requireAuth, requireOrg);

alertsRouter.get('/', async (req, res) => {
  const rows = await prisma.emergencyAlert.findMany({ where: { organizationId: req.orgId! }, include, orderBy: { createdAt: 'desc' }, take: 30 });
  res.json(rows.filter((a) => visible(req, a)).map((a) => toDto(req, a)));
});

alertsRouter.get('/active', async (req, res) => {
  const rows = await prisma.emergencyAlert.findMany({ where: { organizationId: req.orgId!, status: 'ACTIVE' }, include, orderBy: { activatedAt: 'desc' } });
  res.json(rows.filter((a) => visible(req, a)).map((a) => toDto(req, a)));
});

alertsRouter.get('/pending', async (req, res) => {
  const rows = await prisma.emergencyAlert.findMany({ where: { organizationId: req.orgId!, status: 'PENDING' }, include, orderBy: { createdAt: 'asc' } });
  const dtos = rows.map((a) => toDto(req, a)).filter((a) => a.can.approve || a.can.cancel);
  res.json(dtos);
});

alertsRouter.post('/', async (req, res) => {
  const parsed = alertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const { zoneIds, ...data } = parsed.data;
  const zones = [...new Set(zoneIds)];
  const scope = req.access!.zoneScope('alerts.trigger', req.orgId!);
  if (scope === null) return forbidden(res);
  if (zones.length === 0 && scope !== 'ALL') return forbidden(res, 'Vous ne pouvez déclencher une alerte que sur vos zones : choisissez-les');
  if (scope !== 'ALL' && !zones.every((z) => scope.includes(z))) return forbidden(res, 'Une zone choisie est hors de votre périmètre');
  if (zones.length && (await prisma.zone.count({ where: { id: { in: zones }, organizationId: req.orgId! } })) !== zones.length) {
    res.status(400).json({ error: 'Une zone choisie n’existe plus' });
    return;
  }

  // Demande enregistrée « en attente » ; mise à l'écran tout de suite si l'auteur est valideur.
  const created = await prisma.emergencyAlert.create({
    data: { ...data, status: 'PENDING', organizationId: req.orgId!, createdById: req.user!.id, zones: { create: zones.map((zoneId) => ({ zoneId })) } },
    include,
  });
  const direct = covers(req, 'alerts.approve', zones);
  const result = direct ? await activate(req, created.id, zones) : created;

  await audit(req, direct ? 'ALERT_ON' : 'ALERT_REQUEST', 'EmergencyAlert', created.id, {
    level: created.level,
    title: created.title,
    zones: zones.length || 'entité',
    son: created.sound ?? 'aucun',
  });
  notifyAlertsChanged();
  console.log(`[alerte] ${direct ? 'DÉCLENCHÉE' : 'demandée (à valider)'} par ${req.user!.name} : ${created.title}`);
  res.status(201).json(toDto(req, result));
});

/** Alerte en attente de cette entité, ou réponse 404. */
async function findPending(req: Request) {
  return prisma.emergencyAlert.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId!, status: 'PENDING' }, include });
}

alertsRouter.post('/:id/approve', async (req, res) => {
  const alert = await findPending(req);
  if (!alert) {
    res.status(404).json({ error: 'Cette alerte n’est plus en attente de validation' });
    return;
  }
  if (!covers(req, 'alerts.approve', zoneIdsOf(alert))) return forbidden(res, 'Vous ne pouvez pas valider cette alerte');
  const updated = await activate(req, alert.id, zoneIdsOf(alert));
  await audit(req, 'ALERT_ON', 'EmergencyAlert', alert.id, { title: alert.title, validation: true, demandeur: alert.createdBy?.name ?? '—' });
  notifyAlertsChanged();
  console.log(`[alerte] VALIDÉE par ${req.user!.name} : ${alert.title}`);
  res.json(toDto(req, updated));
});

alertsRouter.post('/:id/reject', async (req, res) => {
  const alert = await findPending(req);
  if (!alert) {
    res.status(404).json({ error: 'Cette alerte n’est plus en attente de validation' });
    return;
  }
  const { reason } = alertRejectSchema.parse(req.body ?? {});
  const approver = covers(req, 'alerts.approve', zoneIdsOf(alert));
  const author = alert.createdById === req.user!.id;
  if (!approver && !author) return forbidden(res);
  if (approver && !author && !reason) {
    res.status(400).json({ error: 'Indiquez le motif du refus', fields: { reason: 'Indiquez le motif du refus' } });
    return;
  }
  const updated = await prisma.emergencyAlert.update({
    where: { id: alert.id },
    data: { status: 'REJECTED', clearedAt: new Date(), clearedById: req.user!.id, rejectReason: reason || null },
    include,
  });
  await audit(req, approver && !author ? 'ALERT_REJECT' : 'ALERT_CANCEL', 'EmergencyAlert', alert.id, { title: alert.title, ...(reason ? { motif: reason } : {}) });
  notifyAlertsChanged();
  res.json(toDto(req, updated));
});

alertsRouter.post('/:id/clear', async (req, res) => {
  const alert = await prisma.emergencyAlert.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId!, status: 'ACTIVE' }, include });
  if (!alert) {
    res.status(404).json({ error: 'Aucune alerte en cours' });
    return;
  }
  if (!covers(req, 'alerts.clear', zoneIdsOf(alert))) return forbidden(res, 'Cette alerte dépasse votre périmètre : elle doit être retirée par un responsable de toute l’entité');
  const cleared = await prisma.emergencyAlert.update({ where: { id: alert.id }, data: { status: 'CLEARED', clearedAt: new Date(), clearedById: req.user!.id }, include });
  await audit(req, 'ALERT_OFF', 'EmergencyAlert', cleared.id, { title: cleared.title });
  notifyAlertsChanged();
  console.log(`[alerte] retirée par ${req.user!.name}`);
  res.json(toDto(req, cleared));
});

/** Nombre d'alertes en attente que l'utilisateur peut valider (pastille du menu). */
export async function pendingAlertsCount(req: Request) {
  if (!req.access!.can('alerts.approve', req.orgId!)) return 0;
  const rows = await prisma.emergencyAlert.findMany({ where: { organizationId: req.orgId!, status: 'PENDING' }, include: { zones: { select: { zoneId: true } } } });
  return rows.filter((a) => covers(req, 'alerts.approve', a.zones.map((z) => z.zoneId))).length;
}
