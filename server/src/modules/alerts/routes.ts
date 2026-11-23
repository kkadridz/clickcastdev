/**
 * Alerte urgente (sécurité, évacuation…), dans l'entité courante.
 *
 *  GET  /api/alerts             historique de l'entité (20 dernières)
 *  GET  /api/alerts/active      alertes en cours dans l'entité
 *  POST /api/alerts             déclenche une alerte : toute l'entité (par défaut) ou certaines zones
 *  POST /api/alerts/:id/clear   retire une alerte
 *
 * Droits : alerts.trigger / alerts.clear. Un utilisateur limité à certaines
 * zones ne peut viser que ses zones (pas toute l'entité).
 * Une nouvelle alerte remplace les alertes en cours qu'elle couvre entièrement
 * (ex. une alerte « toute l'entité » remplace toutes les autres).
 * Les écrans concernés la reçoivent immédiatement (temps réel).
 */
import { Router, type Request } from 'express';
import { alertSchema, fieldErrors, type AlertDto, type AlertLevel, type PlayerAlert } from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { notifyAlertsChanged } from '../../realtime';
import { forbidden, requireOrg } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

const include = {
  activatedBy: { select: { id: true, name: true } },
  clearedBy: { select: { id: true, name: true } },
  zones: { select: { zoneId: true } },
} satisfies Prisma.EmergencyAlertInclude;
type Row = Prisma.EmergencyAlertGetPayload<{ include: typeof include }>;

export const toPlayerAlert = (a: { id: string; level: string; title: string; message: string; activatedAt: Date }): PlayerAlert => ({
  id: a.id,
  level: a.level as AlertLevel,
  title: a.title,
  message: a.message,
  activatedAt: a.activatedAt.toISOString(),
});
const toDto = (a: Row): AlertDto => ({
  ...toPlayerAlert(a),
  organizationId: a.organizationId,
  zoneIds: a.zones.map((z) => z.zoneId),
  activatedBy: a.activatedBy,
  clearedAt: a.clearedAt?.toISOString() ?? null,
  clearedBy: a.clearedBy,
});

/** L'utilisateur voit cette alerte (toute l'entité, ou au moins une de ses zones). */
function visible(req: Request, a: Row) {
  const scope = req.access!.zoneScope('alerts.trigger', req.orgId!) ?? req.access!.zoneScope('alerts.clear', req.orgId!) ?? (req.access!.hasOrganization(req.orgId!) ? 'ALL' : null);
  if (scope === null) return false;
  if (scope === 'ALL' || a.zones.length === 0) return true;
  return a.zones.some((z) => scope.includes(z.zoneId));
}

export const alertsRouter = Router();
alertsRouter.use(requireAuth, requireOrg);

alertsRouter.get('/', async (req, res) => {
  const rows = await prisma.emergencyAlert.findMany({ where: { organizationId: req.orgId! }, include, orderBy: { activatedAt: 'desc' }, take: 20 });
  res.json(rows.filter((a) => visible(req, a)).map(toDto));
});

alertsRouter.get('/active', async (req, res) => {
  const rows = await prisma.emergencyAlert.findMany({ where: { organizationId: req.orgId!, clearedAt: null }, include, orderBy: { activatedAt: 'desc' } });
  res.json(rows.filter((a) => visible(req, a)).map(toDto));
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

  const now = new Date();
  // Alertes en cours entièrement couvertes par la nouvelle : remplacées.
  const active = await prisma.emergencyAlert.findMany({ where: { organizationId: req.orgId!, clearedAt: null }, include });
  const replaced = active.filter((a) => zones.length === 0 || (a.zones.length > 0 && a.zones.every((z) => zones.includes(z.zoneId))));
  const [, created] = await prisma.$transaction([
    prisma.emergencyAlert.updateMany({ where: { id: { in: replaced.map((a) => a.id) } }, data: { clearedAt: now, clearedById: req.user!.id } }),
    prisma.emergencyAlert.create({
      data: { ...data, organizationId: req.orgId!, activatedAt: now, activatedById: req.user!.id, zones: { create: zones.map((zoneId) => ({ zoneId })) } },
      include,
    }),
  ]);
  await audit(req, 'ALERT_ON', 'EmergencyAlert', created.id, { level: created.level, title: created.title, zones: zones.length || 'entité' });
  notifyAlertsChanged();
  console.log(`[alerte] DÉCLENCHÉE par ${req.user!.name} : ${created.title}`);
  res.status(201).json(toDto(created));
});

alertsRouter.post('/:id/clear', async (req, res) => {
  const alert = await prisma.emergencyAlert.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId!, clearedAt: null }, include });
  if (!alert) {
    res.status(404).json({ error: 'Aucune alerte en cours' });
    return;
  }
  const scope = req.access!.zoneScope('alerts.clear', req.orgId!);
  const covered = scope === 'ALL' || (scope !== null && alert.zones.length > 0 && alert.zones.every((z) => scope.includes(z.zoneId)));
  if (!covered) return forbidden(res, 'Cette alerte dépasse votre périmètre : elle doit être retirée par un responsable de toute l’entité');
  const cleared = await prisma.emergencyAlert.update({ where: { id: alert.id }, data: { clearedAt: new Date(), clearedById: req.user!.id }, include });
  await audit(req, 'ALERT_OFF', 'EmergencyAlert', cleared.id, { title: cleared.title });
  notifyAlertsChanged();
  console.log(`[alerte] retirée par ${req.user!.name}`);
  res.json(toDto(cleared));
});
