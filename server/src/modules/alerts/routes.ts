/**
 * Alerte urgente (sécurité, évacuation…), dans l'entité courante.
 *
 *  GET  /api/alerts               historique de l'entité (30 dernières)
 *  GET  /api/alerts/active        alertes à l'écran dans l'entité
 *  GET  /api/alerts/pending       alertes en attente de validation (que l'utilisateur peut traiter)
 *  POST /api/alerts               demande / déclenche une alerte : toute l'entité (par défaut) ou certains lieux
 *                                  (areas, zones et/ou emplacements exacts)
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
import { targetProblem } from '../access/targeting';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

const user = { select: { id: true, name: true } };
const include = {
  createdBy: user,
  activatedBy: user,
  clearedBy: user,
  areas: { select: { areaId: true } },
  zones: { select: { zoneId: true } },
  locations: { select: { locationId: true } },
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

/** Lieux visés par une alerte (tout vide = toute l'entité). */
interface Places {
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
}
const placesOf = (a: Pick<Row, 'areas' | 'zones' | 'locations'>): Places => ({
  areaIds: a.areas.map((x) => x.areaId),
  zoneIds: a.zones.map((x) => x.zoneId),
  locationIds: a.locations.map((x) => x.locationId),
});
const wholeEntity = (p: Places) => p.areaIds.length + p.zoneIds.length + p.locationIds.length === 0;

/** Le privilège s'applique à tous les lieux visés par l'alerte (toute l'entité : il faut tout le périmètre). */
function covers(req: Request, perm: Permission, places: Places) {
  return req.access!.coversPlaces(perm, req.orgId!, places);
}

/** Tous les lieux de « old » sont compris dans « next » (alerte remplacée par une plus large). */
function within(req: Request, old: Places, next: Places) {
  if (wholeEntity(next)) return true;
  if (wholeEntity(old)) return false;
  const index = req.access!.places;
  const areaOfZone = (z: string) => Object.entries(index?.zonesOfArea ?? {}).find(([, zones]) => zones.includes(z))?.[0];
  const zoneCovered = (z: string) => next.zoneIds.includes(z) || next.areaIds.includes(areaOfZone(z) ?? '');
  return (
    old.areaIds.every((a) => next.areaIds.includes(a)) &&
    old.zoneIds.every(zoneCovered) &&
    old.locationIds.every((l) => next.locationIds.includes(l) || zoneCovered(index?.zoneOfLocation[l] ?? ''))
  );
}

function toDto(req: Request, a: Row): AlertDto {
  const places = placesOf(a);
  const pending = a.status === 'PENDING';
  return {
    id: a.id,
    level: a.level as AlertLevel,
    title: a.title,
    message: a.message,
    sound: (a.sound as AlertSound | null) ?? null,
    organizationId: a.organizationId,
    status: a.status as AlertStatus,
    ...places,
    createdAt: a.createdAt.toISOString(),
    createdBy: a.createdBy,
    activatedAt: a.activatedAt?.toISOString() ?? null,
    activatedBy: a.activatedBy,
    clearedAt: a.clearedAt?.toISOString() ?? null,
    clearedBy: a.clearedBy,
    rejectReason: a.rejectReason,
    can: {
      approve: pending && covers(req, 'alerts.approve', places),
      reject: pending && covers(req, 'alerts.approve', places),
      cancel: pending && a.createdById === req.user!.id,
      clear: a.status === 'ACTIVE' && covers(req, 'alerts.clear', places),
    },
  };
}

/** L'utilisateur voit cette alerte (toute l'entité, ou au moins un lieu de son périmètre). */
function visible(req: Request, a: Row) {
  if (a.createdById === req.user!.id) return true;
  const perms = ['alerts.trigger', 'alerts.approve', 'alerts.clear'] as const;
  // Sans privilège « alertes », tout membre de l'entité voit les alertes (affichées sur ses écrans).
  if (!perms.some((p) => req.access!.can(p, req.orgId!))) return req.access!.hasOrganization(req.orgId!);
  return perms.some((p) => req.access!.overlapsPlaces(p, req.orgId!, placesOf(a)));
}

/** Met une alerte à l'écran : remplace les alertes en cours qu'elle couvre entièrement. */
async function activate(req: Request, alertId: string, places: Places) {
  const now = new Date();
  const active = await prisma.emergencyAlert.findMany({ where: { organizationId: req.orgId!, status: 'ACTIVE' }, include });
  const replaced = active.filter((a) => within(req, placesOf(a), places));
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
  const { areaIds, zoneIds, locationIds, ...data } = parsed.data;
  const places: Places = { areaIds: [...new Set(areaIds)], zoneIds: [...new Set(zoneIds)], locationIds: [...new Set(locationIds)] };
  if (!req.access!.can('alerts.trigger', req.orgId!)) return forbidden(res);
  if (wholeEntity(places) && !req.access!.canWholeOrg('alerts.trigger', req.orgId!))
    return forbidden(res, 'Vous ne pouvez déclencher une alerte que sur vos zones : choisissez-les');
  if (!covers(req, 'alerts.trigger', places)) return forbidden(res, 'Une zone choisie est hors de votre périmètre');
  const problem = await targetProblem({ organizationId: req.orgId!, ...places, organizationIds: [] });
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }

  // Demande enregistrée « en attente » ; mise à l'écran tout de suite si l'auteur est valideur.
  const created = await prisma.emergencyAlert.create({
    data: {
      ...data,
      status: 'PENDING',
      organizationId: req.orgId!,
      createdById: req.user!.id,
      areas: { create: places.areaIds.map((areaId) => ({ areaId })) },
      zones: { create: places.zoneIds.map((zoneId) => ({ zoneId })) },
      locations: { create: places.locationIds.map((locationId) => ({ locationId })) },
    },
    include,
  });
  const direct = covers(req, 'alerts.approve', places);
  const result = direct ? await activate(req, created.id, places) : created;

  await audit(req, direct ? 'ALERT_ON' : 'ALERT_REQUEST', 'EmergencyAlert', created.id, {
    level: created.level,
    title: created.title,
    lieux: wholeEntity(places) ? 'entité' : places.areaIds.length + places.zoneIds.length + places.locationIds.length,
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
  if (!covers(req, 'alerts.approve', placesOf(alert))) return forbidden(res, 'Vous ne pouvez pas valider cette alerte');
  const updated = await activate(req, alert.id, placesOf(alert));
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
  const approver = covers(req, 'alerts.approve', placesOf(alert));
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
  if (!covers(req, 'alerts.clear', placesOf(alert))) return forbidden(res, 'Cette alerte dépasse votre périmètre : elle doit être retirée par un responsable de toute l’entité');
  const cleared = await prisma.emergencyAlert.update({ where: { id: alert.id }, data: { status: 'CLEARED', clearedAt: new Date(), clearedById: req.user!.id }, include });
  await audit(req, 'ALERT_OFF', 'EmergencyAlert', cleared.id, { title: cleared.title });
  notifyAlertsChanged();
  console.log(`[alerte] retirée par ${req.user!.name}`);
  res.json(toDto(req, cleared));
});

/** Nombre d'alertes en attente que l'utilisateur peut valider (pastille du menu). */
export async function pendingAlertsCount(req: Request) {
  if (!req.access!.can('alerts.approve', req.orgId!)) return 0;
  const rows = await prisma.emergencyAlert.findMany({ where: { organizationId: req.orgId!, status: 'PENDING' }, include });
  return rows.filter((a) => covers(req, 'alerts.approve', placesOf(a))).length;
}
