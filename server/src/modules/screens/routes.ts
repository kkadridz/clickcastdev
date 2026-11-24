/**
 * Écrans et zones (back-office), dans l'entité courante.
 *
 *  GET    /api/screens          écrans appairés visibles (screens.view), avec état en ligne / hors ligne
 *  POST   /api/screens/pair     appairage : code affiché par l'écran + nom, emplacement, zone (screens.manage)
 *  PUT    /api/screens/:id      modification (screens.manage)
 *  DELETE /api/screens/:id      retrait : l'écran perd son accès et affiche un nouveau code (screens.manage)
 *
 *  GET    /api/zones            zones de l'entité (tous les utilisateurs de l'entité : utile pour le ciblage)
 *  POST   /api/zones            création (zones.manage sur toute l'entité)
 *  PUT    /api/zones/:id        modification
 *  DELETE /api/zones/:id        suppression (les écrans de la zone n'ont plus de zone)
 *
 * Un utilisateur limité à certaines zones ne voit et ne gère que les écrans de ses zones.
 */
import { Router, type Request, type Response } from 'express';
import {
  fieldErrors,
  OFFLINE_AFTER_MS,
  pairScreenSchema,
  PLAYER_EVENTS,
  screenUpdateSchema,
  zoneSchema,
  type ScreenDto,
  type ZoneDto,
  type ZoneScope,
} from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { disconnectScreen, isScreenConnected, isScreenSleeping, notifyPlayers, notifyScreen } from '../../realtime';
import { forbidden, requireOrg, requirePermission } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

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
    organizationId: s.organizationId,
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

/** Une zone (ou l'absence de zone) est-elle dans le périmètre ? Sans zone = toute l'entité requise. */
const inScope = (scope: ZoneScope, zoneId: string | null) => scope === 'ALL' || (scope !== null && !!zoneId && scope.includes(zoneId));

/** Zone et planning appartiennent bien à l'entité courante. */
async function refsProblem(req: Request, zoneId: string | null, scheduleId: string | null) {
  if (zoneId && !(await prisma.zone.count({ where: { id: zoneId, organizationId: req.orgId! } }))) return 'Zone introuvable';
  if (scheduleId && !(await prisma.sleepSchedule.count({ where: { id: scheduleId, organizationId: req.orgId! } }))) return 'Planning introuvable';
  return null;
}

/** Écran de l'entité que l'utilisateur peut gérer (sinon réponse envoyée, null). */
async function loadManageable(req: Request, res: Response) {
  const existing = await prisma.screen.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId!, status: { not: 'PENDING' } } });
  if (!existing) {
    res.status(404).json({ error: 'Écran introuvable' });
    return null;
  }
  if (!inScope(req.access!.zoneScope('screens.manage', req.orgId!), existing.zoneId)) {
    forbidden(res, 'Cet écran est hors de votre périmètre');
    return null;
  }
  return existing;
}

// =========================================================================
// Écrans
// =========================================================================
export const screensRouter = Router();
screensRouter.use(requireAuth, requireOrg);

/** Écrans de l'entité visibles par l'utilisateur (selon ses zones). */
async function visibleScreens(req: Request): Promise<ScreenDto[]> {
  const scope = req.access!.zoneScope('screens.view', req.orgId!) ?? req.access!.zoneScope('screens.manage', req.orgId!);
  const screens = await prisma.screen.findMany({
    where: { organizationId: req.orgId!, status: { not: 'PENDING' } },
    include: screenInclude,
    orderBy: [{ name: 'asc' }],
  });
  return screens.filter((s) => inScope(scope, s.zoneId)).map(toScreenDto);
}

/** Pastille du menu « Supervision » : écrans hors ligne (0 sans droit de supervision). */
export async function offlineScreensCount(req: Request): Promise<number> {
  if (!req.access!.can('screens.view', req.orgId!) && !req.access!.can('screens.manage', req.orgId!)) return 0;
  return (await visibleScreens(req)).filter((s) => !s.online).length;
}

screensRouter.get('/', requirePermission('screens.view', 'screens.manage'), async (req, res) => {
  res.json(await visibleScreens(req));
});

screensRouter.post('/pair', requirePermission('screens.manage'), async (req, res) => {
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
  if (!inScope(req.access!.zoneScope('screens.manage', req.orgId!), zoneId)) {
    return forbidden(res, 'Choisissez une zone de votre périmètre');
  }
  const problem = await refsProblem(req, zoneId, sleepScheduleId);
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  const screen = await prisma.screen.update({
    where: { id: pending.id },
    data: { status: 'ACTIVE', organizationId: req.orgId!, name, location, zoneId, sleepScheduleId, pairingCode: null, pairingExpiresAt: null },
    include: screenInclude,
  });
  await audit(req, 'PAIR', 'Screen', screen.id, { name, zone: screen.zone?.name ?? null });
  notifyScreen(screen.id, PLAYER_EVENTS.screenUpdated); // l'écran démarre tout de suite
  res.status(201).json(toScreenDto(screen));
});

screensRouter.put('/:id', requirePermission('screens.manage'), async (req, res) => {
  const parsed = screenUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const existing = await loadManageable(req, res);
  if (!existing) return;
  if (!inScope(req.access!.zoneScope('screens.manage', req.orgId!), parsed.data.zoneId)) {
    return forbidden(res, 'Choisissez une zone de votre périmètre');
  }
  const problem = await refsProblem(req, parsed.data.zoneId, parsed.data.sleepScheduleId);
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  const screen = await prisma.screen.update({ where: { id: existing.id }, data: parsed.data, include: screenInclude });
  await audit(req, 'UPDATE', 'Screen', screen.id, { name: screen.name, zone: screen.zone?.name ?? null });
  // Changement de zone : l'écran recharge son identité et son contenu.
  notifyScreen(screen.id, PLAYER_EVENTS.screenUpdated);
  res.json(toScreenDto(screen));
});

screensRouter.delete('/:id', requirePermission('screens.manage'), async (req, res) => {
  const existing = await loadManageable(req, res);
  if (!existing) return;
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
zonesRouter.use(requireAuth, requireOrg);

const zoneCount = {
  _count: { select: { screens: { where: { status: 'ACTIVE' } } } },
  sleepSchedule: { select: { id: true, name: true } },
} satisfies Prisma.ZoneInclude;
const zoneDto = (z: Prisma.ZoneGetPayload<{ include: typeof zoneCount }>): ZoneDto => ({
  id: z.id,
  organizationId: z.organizationId,
  name: z.name,
  description: z.description,
  screenCount: z._count.screens,
  sleepSchedule: z.sleepSchedule,
});

/** Gérer les zones demande le privilège sur toute l'entité. */
function canManageZones(req: Request, res: Response) {
  if (req.access!.canWholeOrg('zones.manage', req.orgId!)) return true;
  forbidden(res);
  return false;
}

zonesRouter.get('/', async (req, res) => {
  const zones = await prisma.zone.findMany({ where: { organizationId: req.orgId! }, include: zoneCount, orderBy: { name: 'asc' } });
  res.json(zones.map(zoneDto));
});

zonesRouter.post('/', async (req, res) => {
  if (!canManageZones(req, res)) return;
  const parsed = zoneSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  if (await prisma.zone.findFirst({ where: { organizationId: req.orgId!, name: parsed.data.name } })) {
    res.status(409).json({ error: 'Cette zone existe déjà', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  const problem = await refsProblem(req, null, parsed.data.sleepScheduleId);
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  const zone = await prisma.zone.create({ data: { ...parsed.data, organizationId: req.orgId! }, include: zoneCount });
  await audit(req, 'CREATE', 'Zone', zone.id, { name: zone.name });
  res.status(201).json(zoneDto(zone));
});

zonesRouter.put('/:id', async (req, res) => {
  if (!canManageZones(req, res)) return;
  const parsed = zoneSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const id = String(req.params.id);
  if (!(await prisma.zone.findFirst({ where: { id, organizationId: req.orgId! } }))) {
    res.status(404).json({ error: 'Zone introuvable' });
    return;
  }
  const clash = await prisma.zone.findFirst({ where: { organizationId: req.orgId!, name: parsed.data.name } });
  if (clash && clash.id !== id) {
    res.status(409).json({ error: 'Cette zone existe déjà', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  const problem = await refsProblem(req, null, parsed.data.sleepScheduleId);
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  const zone = await prisma.zone.update({ where: { id }, data: parsed.data, include: zoneCount });
  await audit(req, 'UPDATE', 'Zone', zone.id, { name: zone.name, sleepSchedule: zone.sleepSchedule?.name ?? null });
  notifyPlayers(); // le planning de veille des écrans de la zone a pu changer
  res.json(zoneDto(zone));
});

zonesRouter.delete('/:id', async (req, res) => {
  if (!canManageZones(req, res)) return;
  const existing = await prisma.zone.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId! } });
  if (!existing) {
    res.status(404).json({ error: 'Zone introuvable' });
    return;
  }
  // Les contenus qui ne visaient QUE cette zone ne seraient plus diffusés nulle part :
  // on prévient l'utilisateur plutôt que de les rendre invisibles sans le dire.
  const orphanContents = await prisma.content.count({
    where: { targetMode: 'ZONES', zones: { some: { zoneId: existing.id }, every: { zoneId: existing.id } } },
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
