/**
 * Compteur "X jours sans accident" : un compteur par entité (chaque usine a le sien).
 *
 *  GET  /api/safety            état du compteur de l'entité courante (safety.view)
 *  PUT  /api/safety            correction : date du dernier accident, record, affichage (safety.manage)
 *  POST /api/safety/accident   déclaration d'un accident aujourd'hui : le compteur repart
 *                              à 0 et le record est mis à jour si la série était plus longue
 *
 * Le nombre de jours n'est jamais stocké : il est calculé (aussi par les écrans,
 * ce qui fonctionne hors ligne et passe minuit tout seul).
 */
import { Router } from 'express';
import { daysSince, fieldErrors, safetySchema, type SafetyDto } from '@baladna/shared';
import type { SafetyCounter } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { requireOrg, requirePermission } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

/** Compteur d'une entité, créé au besoin (départ : aujourd'hui). */
export async function getSafety(organizationId: string): Promise<SafetyCounter> {
  return (
    (await prisma.safetyCounter.findUnique({ where: { organizationId } })) ??
    prisma.safetyCounter.create({ data: { organizationId, lastAccidentAt: new Date(), recordDays: 0 } })
  );
}

const toDto = (s: SafetyCounter): SafetyDto => ({
  lastAccidentAt: s.lastAccidentAt.toISOString(),
  recordDays: s.recordDays,
  visible: s.visible,
  currentDays: daysSince(s.lastAccidentAt.toISOString(), new Date()),
});

export const safetyRouter = Router();
safetyRouter.use(requireAuth, requireOrg);

safetyRouter.get('/', requirePermission('safety.view', 'safety.manage'), async (req, res) => {
  res.json(toDto(await getSafety(req.orgId!)));
});

safetyRouter.put('/', requirePermission('safety.manage'), async (req, res) => {
  const parsed = safetySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const before = await getSafety(req.orgId!);
  const updated = await prisma.safetyCounter.update({
    where: { organizationId: req.orgId! },
    data: { ...parsed.data, lastAccidentAt: new Date(parsed.data.lastAccidentAt) },
  });
  await audit(req, 'UPDATE', 'SafetyCounter', req.orgId!, {
    lastAccidentAt: { from: before.lastAccidentAt.toISOString().slice(0, 10), to: parsed.data.lastAccidentAt.slice(0, 10) },
    recordDays: updated.recordDays,
    visible: updated.visible,
  });
  notifyPlayers();
  res.json(toDto(updated));
});

safetyRouter.post('/accident', requirePermission('safety.manage'), async (req, res) => {
  const before = await getSafety(req.orgId!);
  const streak = daysSince(before.lastAccidentAt.toISOString(), new Date());
  const updated = await prisma.safetyCounter.update({
    where: { organizationId: req.orgId! },
    data: { lastAccidentAt: new Date(), recordDays: Math.max(before.recordDays, streak) },
  });
  await audit(req, 'ACCIDENT', 'SafetyCounter', req.orgId!, { endedStreakDays: streak, recordDays: updated.recordDays });
  notifyPlayers();
  res.json(toDto(updated));
});
