/**
 * Alerte urgente (sécurité, évacuation…).
 *
 *  GET  /api/alerts          historique (20 dernières)
 *  GET  /api/alerts/active   alerte en cours (ou null)
 *  POST /api/alerts          déclenche une alerte sur TOUS les écrans (remplace l'éventuelle alerte en cours)
 *  POST /api/alerts/clear    retire l'alerte en cours
 *
 * Tout utilisateur connecté peut déclencher ou retirer une alerte : en cas
 * d'urgence, il ne faut pas attendre un validateur. Chaque action est tracée.
 * L'alerte est envoyée instantanément aux écrans (temps réel) et incluse dans
 * leur paquet de contenu (un écran qui se reconnecte la reçoit aussi).
 */
import { Router } from 'express';
import { alertSchema, fieldErrors, type AlertDto, type AlertLevel, type PlayerAlert } from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { broadcastAlert } from '../../realtime';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

const include = {
  activatedBy: { select: { id: true, name: true } },
  clearedBy: { select: { id: true, name: true } },
} satisfies Prisma.EmergencyAlertInclude;
type Row = Prisma.EmergencyAlertGetPayload<{ include: typeof include }>;

const toPlayer = (a: Row): PlayerAlert => ({
  id: a.id,
  level: a.level as AlertLevel,
  title: a.title,
  message: a.message,
  activatedAt: a.activatedAt.toISOString(),
});
const toDto = (a: Row): AlertDto => ({
  ...toPlayer(a),
  activatedBy: a.activatedBy,
  clearedAt: a.clearedAt?.toISOString() ?? null,
  clearedBy: a.clearedBy,
});

const findActive = () =>
  prisma.emergencyAlert.findFirst({ where: { clearedAt: null }, include, orderBy: { activatedAt: 'desc' } });

export const alertsRouter = Router();
alertsRouter.use(requireAuth);

alertsRouter.get('/', async (_req, res) => {
  const rows = await prisma.emergencyAlert.findMany({ include, orderBy: { activatedAt: 'desc' }, take: 20 });
  res.json(rows.map(toDto));
});

alertsRouter.get('/active', async (_req, res) => {
  const active = await findActive();
  res.json(active ? toDto(active) : null);
});

alertsRouter.post('/', async (req, res) => {
  const parsed = alertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const now = new Date();
  // Une seule alerte active : la précédente est retirée.
  const [, created] = await prisma.$transaction([
    prisma.emergencyAlert.updateMany({ where: { clearedAt: null }, data: { clearedAt: now, clearedById: req.user!.id } }),
    prisma.emergencyAlert.create({ data: { ...parsed.data, activatedAt: now, activatedById: req.user!.id }, include }),
  ]);
  await audit(req, 'ALERT_ON', 'EmergencyAlert', created.id, { level: created.level, title: created.title });
  broadcastAlert(toPlayer(created), toDto(created));
  console.log(`[alerte] DÉCLENCHÉE par ${req.user!.name} : ${created.title}`);
  res.status(201).json(toDto(created));
});

alertsRouter.post('/clear', async (req, res) => {
  const active = await findActive();
  if (!active) {
    res.status(404).json({ error: 'Aucune alerte en cours' });
    return;
  }
  const cleared = await prisma.emergencyAlert.update({
    where: { id: active.id },
    data: { clearedAt: new Date(), clearedById: req.user!.id },
    include,
  });
  await audit(req, 'ALERT_OFF', 'EmergencyAlert', cleared.id, { title: cleared.title });
  broadcastAlert(null, null);
  console.log(`[alerte] retirée par ${req.user!.name}`);
  res.json(toDto(cleared));
});
