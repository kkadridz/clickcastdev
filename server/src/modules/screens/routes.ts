/**
 * Écrans et zones (back-office).
 *
 *  GET    /api/screens          liste des écrans appairés, avec état en ligne / hors ligne
 *  POST   /api/screens/pair     appairage : code affiché par l'écran + nom, emplacement, zone
 *  PUT    /api/screens/:id      modification (nom, emplacement, zone)
 *  DELETE /api/screens/:id      retrait : l'écran perd son accès et affiche un nouveau code
 *
 *  GET    /api/zones            liste (tous les utilisateurs : utile pour le ciblage)
 *  POST   /api/zones            création
 *  PUT    /api/zones/:id        modification
 *  DELETE /api/zones/:id        suppression (les écrans de la zone n'ont plus de zone)
 *
 * Toutes les modifications sont réservées à l'Administrateur.
 */
import { Router } from 'express';
import {
  fieldErrors,
  OFFLINE_AFTER_MS,
  pairScreenSchema,
  PLAYER_EVENTS,
  screenUpdateSchema,
  zoneSchema,
  type ScreenDto,
  type ZoneDto,
} from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { disconnectScreen, isScreenConnected, isScreenSleeping, notifyPlayers, notifyScreen } from '../../realtime';
import { audit } from '../audit/audit';
import { requireAuth, requireRole } from '../auth/session';

const screenInclude = {
  zone: { select: { id: true, name: true } },
  sleepSchedule: { select: { id: true, name: true } },
} satisfies Prisma.ScreenInclude;
type ScreenRow = Prisma.ScreenGetPayload<{ include: typeof screenInclude }>;

function toScreenDto(s: ScreenRow): ScreenDto {
  // En ligne = connecté en temps réel ET signal de vie reçu récemment (page qui tourne vraiment).
  const recentlySeen = !!s.lastSeenAt && Date.now() - s.lastSeenAt.getTime() < OFFLINE_AFTER_MS;
  return {
    id: s.id,
    name: s.name,
    location: s.location,
    zone: s.zone,
    sleepSchedule: s.sleepSchedule,
    online: isScreenConnected(s.id) && recentlySeen,
    sleeping: isScreenSleeping(s.id),
    lastSeenAt: s.lastSeenAt?.toISOString() ?? null,
    ipAddress: s.ipAddress,
    appVersion: s.appVersion,
    resolution: s.resolution,
    createdAt: s.createdAt.toISOString(),
  };
}

/** Vérifie que la zone indiquée existe (ou qu'aucune zone n'est indiquée). */
async function zoneExists(zoneId: string | null) {
  return !zoneId || (await prisma.zone.count({ where: { id: zoneId } })) > 0;
}

/** Vérifie que le planning de veille indiqué existe (ou qu'aucun n'est indiqué). */
async function scheduleExists(id: string | null) {
  return !id || (await prisma.sleepSchedule.count({ where: { id } })) > 0;
}

// =========================================================================
// Écrans
// =========================================================================
export const screensRouter = Router();
screensRouter.use(requireAuth);

screensRouter.get('/', async (_req, res) => {
  const screens = await prisma.screen.findMany({
    where: { status: { not: 'PENDING' } },
    include: screenInclude,
    orderBy: [{ name: 'asc' }],
  });
  res.json(screens.map(toScreenDto));
});

screensRouter.post('/pair', requireRole('ADMIN'), async (req, res) => {
  const parsed = pairScreenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const { code, name, location, zoneId, sleepScheduleId } = parsed.data;
  const pending = await prisma.screen.findUnique({ where: { pairingCode: code } });
  if (!pending || pending.status !== 'PENDING' || !pending.pairingExpiresAt || pending.pairingExpiresAt < new Date()) {
    res.status(404).json({ error: 'Code inconnu ou expiré : vérifiez le code affiché sur l’écran', fields: { code: 'Code inconnu ou expiré' } });
    return;
  }
  if (!(await zoneExists(zoneId)) || !(await scheduleExists(sleepScheduleId))) {
    res.status(400).json({ error: 'Zone ou planning introuvable' });
    return;
  }
  const screen = await prisma.screen.update({
    where: { id: pending.id },
    data: { status: 'ACTIVE', name, location, zoneId, sleepScheduleId, pairingCode: null, pairingExpiresAt: null },
    include: screenInclude,
  });
  await audit(req, 'PAIR', 'Screen', screen.id, { name, zone: screen.zone?.name ?? null });
  notifyScreen(screen.id, PLAYER_EVENTS.screenUpdated); // l'écran démarre tout de suite
  res.status(201).json(toScreenDto(screen));
});

screensRouter.put('/:id', requireRole('ADMIN'), async (req, res) => {
  const parsed = screenUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const existing = await prisma.screen.findUnique({ where: { id: String(req.params.id) } });
  if (!existing || existing.status === 'PENDING') {
    res.status(404).json({ error: 'Écran introuvable' });
    return;
  }
  if (!(await zoneExists(parsed.data.zoneId)) || !(await scheduleExists(parsed.data.sleepScheduleId))) {
    res.status(400).json({ error: 'Zone ou planning introuvable' });
    return;
  }
  const screen = await prisma.screen.update({ where: { id: existing.id }, data: parsed.data, include: screenInclude });
  await audit(req, 'UPDATE', 'Screen', screen.id, { name: screen.name, zone: screen.zone?.name ?? null });
  // Changement de zone : l'écran recharge son identité et son contenu.
  notifyScreen(screen.id, PLAYER_EVENTS.screenUpdated);
  res.json(toScreenDto(screen));
});

screensRouter.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  const existing = await prisma.screen.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Écran introuvable' });
    return;
  }
  notifyScreen(existing.id, PLAYER_EVENTS.screenRemoved);
  await prisma.screen.delete({ where: { id: existing.id } });
  disconnectScreen(existing.id);
  await audit(req, 'DELETE', 'Screen', existing.id, { name: existing.name });
  res.status(204).end();
});

// =========================================================================
// Zones
// =========================================================================
export const zonesRouter = Router();
zonesRouter.use(requireAuth);

const zoneCount = {
  _count: { select: { screens: { where: { status: 'ACTIVE' } } } },
  sleepSchedule: { select: { id: true, name: true } },
} satisfies Prisma.ZoneInclude;
const zoneDto = (z: Prisma.ZoneGetPayload<{ include: typeof zoneCount }>): ZoneDto => ({
  id: z.id,
  name: z.name,
  description: z.description,
  screenCount: z._count.screens,
  sleepSchedule: z.sleepSchedule,
});

zonesRouter.get('/', async (_req, res) => {
  const zones = await prisma.zone.findMany({ include: zoneCount, orderBy: { name: 'asc' } });
  res.json(zones.map(zoneDto));
});

zonesRouter.post('/', requireRole('ADMIN'), async (req, res) => {
  const parsed = zoneSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  if (await prisma.zone.findUnique({ where: { name: parsed.data.name } })) {
    res.status(409).json({ error: 'Cette zone existe déjà', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  if (!(await scheduleExists(parsed.data.sleepScheduleId))) {
    res.status(400).json({ error: 'Planning introuvable' });
    return;
  }
  const zone = await prisma.zone.create({ data: parsed.data, include: zoneCount });
  await audit(req, 'CREATE', 'Zone', zone.id, { name: zone.name });
  res.status(201).json(zoneDto(zone));
});

zonesRouter.put('/:id', requireRole('ADMIN'), async (req, res) => {
  const parsed = zoneSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const id = String(req.params.id);
  const clash = await prisma.zone.findUnique({ where: { name: parsed.data.name } });
  if (clash && clash.id !== id) {
    res.status(409).json({ error: 'Cette zone existe déjà', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  if (!(await scheduleExists(parsed.data.sleepScheduleId))) {
    res.status(400).json({ error: 'Planning introuvable' });
    return;
  }
  const zone = await prisma.zone.update({ where: { id }, data: parsed.data, include: zoneCount });
  await audit(req, 'UPDATE', 'Zone', zone.id, { name: zone.name, sleepSchedule: zone.sleepSchedule?.name ?? null });
  notifyPlayers(); // le planning de veille des écrans de la zone a pu changer
  res.json(zoneDto(zone));
});

zonesRouter.delete('/:id', requireRole('ADMIN'), async (req, res) => {
  const existing = await prisma.zone.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Zone introuvable' });
    return;
  }
  // Les contenus qui ne visaient QUE cette zone ne seraient plus diffusés nulle part :
  // on prévient l'utilisateur plutôt que de les rendre invisibles sans le dire.
  const orphanContents = await prisma.content.count({
    where: { targetAll: false, zones: { every: { zoneId: existing.id } } },
  });
  await prisma.zone.delete({ where: { id: existing.id } });
  await audit(req, 'DELETE', 'Zone', existing.id, { name: existing.name });
  notifyPlayers();
  res.json({ orphanContents });
});

// =========================================================================
// Ménage : écrans jamais appairés (codes abandonnés) supprimés après 24 h
// =========================================================================
export function scheduleScreenCleanup() {
  const run = async () => {
    const { count } = await prisma.screen.deleteMany({
      where: { status: 'PENDING', createdAt: { lt: new Date(Date.now() - 24 * 3600_000) } },
    });
    if (count) console.log(`[écrans] ${count} demande(s) d’appairage abandonnée(s) supprimée(s)`);
  };
  void run().catch((e) => console.error('[écrans] ménage impossible :', e));
  setInterval(() => void run().catch(() => undefined), 3600_000).unref();
}
