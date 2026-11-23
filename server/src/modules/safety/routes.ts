/**
 * Compteur "X jours sans accident".
 *
 *  GET  /api/safety            état du compteur (tous les utilisateurs)
 *  PUT  /api/safety            correction : date du dernier accident, record, affichage
 *  POST /api/safety/accident   déclaration d'un accident aujourd'hui : le compteur repart
 *                              à 0 et le record est mis à jour si la série était plus longue
 *
 * Modifications réservées à l'Administrateur et au Validateur.
 * Le nombre de jours n'est jamais stocké : il est calculé (aussi par les écrans,
 * ce qui fonctionne hors ligne et passe minuit tout seul).
 */
import { Router } from 'express';
import { daysSince, fieldErrors, safetySchema, type SafetyDto } from '@baladna/shared';
import type { SafetyCounter } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { audit } from '../audit/audit';
import { requireAuth, requireRole } from '../auth/session';

/** Le compteur est une ligne unique (id = 1), créée au besoin. */
export async function getSafety(): Promise<SafetyCounter> {
  return (
    (await prisma.safetyCounter.findUnique({ where: { id: 1 } })) ??
    prisma.safetyCounter.create({ data: { id: 1, lastAccidentAt: new Date(), recordDays: 0 } })
  );
}

const toDto = (s: SafetyCounter): SafetyDto => ({
  lastAccidentAt: s.lastAccidentAt.toISOString(),
  recordDays: s.recordDays,
  visible: s.visible,
  currentDays: daysSince(s.lastAccidentAt.toISOString(), new Date()),
});

export const safetyRouter = Router();
safetyRouter.use(requireAuth);

safetyRouter.get('/', async (_req, res) => {
  res.json(toDto(await getSafety()));
});

safetyRouter.put('/', requireRole('ADMIN', 'VALIDATOR'), async (req, res) => {
  const parsed = safetySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const before = await getSafety();
  const updated = await prisma.safetyCounter.update({
    where: { id: 1 },
    data: { ...parsed.data, lastAccidentAt: new Date(parsed.data.lastAccidentAt) },
  });
  await audit(req, 'UPDATE', 'SafetyCounter', '1', {
    lastAccidentAt: { from: before.lastAccidentAt.toISOString().slice(0, 10), to: parsed.data.lastAccidentAt.slice(0, 10) },
    recordDays: updated.recordDays,
    visible: updated.visible,
  });
  notifyPlayers();
  res.json(toDto(updated));
});

safetyRouter.post('/accident', requireRole('ADMIN', 'VALIDATOR'), async (req, res) => {
  const before = await getSafety();
  const streak = daysSince(before.lastAccidentAt.toISOString(), new Date());
  const updated = await prisma.safetyCounter.update({
    where: { id: 1 },
    data: { lastAccidentAt: new Date(), recordDays: Math.max(before.recordDays, streak) },
  });
  await audit(req, 'ACCIDENT', 'SafetyCounter', '1', { endedStreakDays: streak, recordDays: updated.recordDays });
  notifyPlayers();
  res.json(toDto(updated));
});
