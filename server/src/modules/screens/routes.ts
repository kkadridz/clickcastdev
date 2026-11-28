/**
 * Écrans et zones (back-office), dans l'entité courante.
 *
 *  GET    /api/screens          écrans appairés visibles (screens.view), avec état en ligne / hors ligne
 *  POST   /api/screens/pair     appairage : code affiché par l'écran + nom, zone, emplacement exact (screens.manage)
 *  PUT    /api/screens/:id      modification (screens.manage)
 *  DELETE /api/screens/:id      retrait : l'écran perd son accès et affiche un nouveau code (screens.manage)
 *  GET    /api/screens/:id/contents             annonces et vidéos qui visent cet écran, et celles qui en sont retirées
 *  POST   /api/screens/:id/contents/exclusions  retirer de cet écran (ou y remettre) des contenus, sans changer leur ciblage
 *
 *  GET    /api/zones            zones de l'entité (tous les utilisateurs de l'entité : utile pour le ciblage)
 *  POST   /api/zones            création dans une area (zones.manage sur toute l'entité)
 *  PUT    /api/zones/:id        modification
 *  DELETE /api/zones/:id        suppression (les écrans de la zone n'ont plus de zone)
 *
 * Un utilisateur limité à certaines zones ne voit et ne gère que les écrans de ses zones.
 * Areas et emplacements exacts : voir places.ts (Entité → Area → Zone → Emplacement exact).
 */
import { Router, type Request, type Response } from 'express';
import {
  fieldErrors,
  OFFLINE_AFTER_MS,
  OUTAGE_HISTORY_DAYS,
  pairScreenSchema,
  PLAYER_EVENTS,
  screenContentExclusionSchema,
  screenUpdateSchema,
  zoneSchema,
  type BulkEnabledResult,
  type ScreenContentDto,
  type ScreenDto,
  type ScreenOutageDto,
  type ZoneDto,
} from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { disconnectScreen, isScreenConnected, isScreenLogo, isScreenSleeping, notifyPlayers, notifyScreen } from '../../realtime';
import { forbidden, requireOrg, requirePermission } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';
import { contentInclude, toContentDto } from '../contents/mapper';
import { placeOfScreen, targeting } from '../player/snapshot';

const screenInclude = {
  zone: { select: { id: true, name: true, area: { select: { id: true, name: true } } } },
  location: { select: { id: true, name: true } },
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
    area: s.zone?.area ?? null,
    zone: s.zone ? { id: s.zone.id, name: s.zone.name } : null,
    location: s.location,
    sleepSchedule: s.sleepSchedule,
    online: isScreenConnected(s.id) && recentlySeen,
    sleeping: isScreenSleeping(s.id),
    logoMode: isScreenLogo(s.id),
    lastSeenAt: s.lastSeenAt?.toISOString() ?? null,
    ipAddress: s.ipAddress,
    appVersion: s.appVersion,
    resolution: s.resolution,
    createdAt: s.createdAt.toISOString(),
  };
}


/** Zone, emplacement exact et planning appartiennent bien à l'entité courante (et l'emplacement à la zone). */
async function refsProblem(req: Request, zoneId: string | null, scheduleId: string | null, locationId: string | null = null) {
  if (zoneId && !(await prisma.zone.count({ where: { id: zoneId, organizationId: req.orgId! } }))) return 'Zone introuvable';
  if (locationId) {
    if (!zoneId) return 'Choisissez d’abord la zone de l’écran';
    if (!(await prisma.exactLocation.count({ where: { id: locationId, zoneId } }))) return 'Cet emplacement n’appartient pas à la zone choisie';
  }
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
  if (!req.access!.coversScreen('screens.manage', req.orgId!, existing)) {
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
  const screens = await prisma.screen.findMany({
    where: { organizationId: req.orgId!, status: { not: 'PENDING' } },
    include: screenInclude,
    orderBy: [{ name: 'asc' }],
  });
  const seen = (s: { zoneId: string | null; locationId: string | null }) =>
    req.access!.coversScreen('screens.view', req.orgId!, s) || req.access!.coversScreen('screens.manage', req.orgId!, s);
  return screens.filter(seen).map(toScreenDto);
}

/** Pastille du menu « Supervision » : écrans hors ligne (0 sans droit de supervision). */
export async function offlineScreensCount(req: Request): Promise<number> {
  if (!req.access!.can('screens.view', req.orgId!) && !req.access!.can('screens.manage', req.orgId!)) return 0;
  return (await visibleScreens(req)).filter((s) => !s.online).length;
}

screensRouter.get('/', requirePermission('screens.view', 'screens.manage'), async (req, res) => {
  res.json(await visibleScreens(req));
});

/**
 * Historique des déconnexions (30 derniers jours au plus) des écrans visibles par l'utilisateur.
 * ?days=1..30 (30 par défaut) · ?screenId=… pour un seul écran.
 */
screensRouter.get('/outages', requirePermission('screens.view', 'screens.manage'), async (req, res) => {
  const days = Math.min(OUTAGE_HISTORY_DAYS, Math.max(1, Number(req.query.days) || OUTAGE_HISTORY_DAYS));
  const since = new Date(Date.now() - days * 24 * 3600_000);
  const screenId = typeof req.query.screenId === 'string' && req.query.screenId ? req.query.screenId : undefined;
  const rows = await prisma.screenOutage.findMany({
    where: {
      organizationId: req.orgId!,
      ...(screenId && { screenId }),
      // Déconnexions encore en cours, ou terminées pendant la période.
      OR: [{ endedAt: null }, { endedAt: { gte: since } }],
    },
    include: { screen: { include: screenInclude } },
    orderBy: { startedAt: 'desc' },
    take: 2000,
  });
  const seen = (s: { zoneId: string | null; locationId: string | null }) =>
    req.access!.coversScreen('screens.view', req.orgId!, s) || req.access!.coversScreen('screens.manage', req.orgId!, s);
  const now = Date.now();
  const body: ScreenOutageDto[] = rows
    .filter((o) => seen(o.screen))
    .map((o) => ({
      id: o.id,
      screen: { id: o.screen.id, name: o.screen.name },
      area: o.screen.zone?.area ?? null,
      zone: o.screen.zone ? { id: o.screen.zone.id, name: o.screen.zone.name } : null,
      location: o.screen.location,
      startedAt: o.startedAt.toISOString(),
      endedAt: o.endedAt?.toISOString() ?? null,
      durationSec: Math.max(0, Math.round(((o.endedAt?.getTime() ?? now) - o.startedAt.getTime()) / 1000)),
    }));
  res.json(body);
});

// ---------------------------------------------------------------------------
// Contenus d'un écran : ce qui le vise, et les exceptions (retiré de cet écran seulement)
// ---------------------------------------------------------------------------

/** Écran de l'entité visible par l'utilisateur (sinon réponse envoyée, null). */
async function loadVisible(req: Request, res: Response) {
  const screen = await prisma.screen.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId!, status: { not: 'PENDING' } } });
  const seen = screen && (['screens.view', 'screens.manage', 'screens.contents'] as const).some((p) => req.access!.coversScreen(p, req.orgId!, screen));
  if (!screen || !seen) {
    res.status(404).json({ error: 'Écran introuvable' });
    return null;
  }
  return screen;
}

/** Annonces et vidéos qui visent cet écran (non terminées), quel que soit leur statut. */
async function contentsTargeting(orgId: string, screen: { zoneId: string | null; locationId: string | null }) {
  const now = new Date();
  return prisma.content.findMany({
    where: {
      status: { not: 'ARCHIVED' },
      AND: [{ OR: [{ endAt: null }, { endAt: { gte: now } }] }, targeting(orgId, await placeOfScreen(screen)) as Prisma.ContentWhereInput],
    },
    include: contentInclude,
    orderBy: [{ priority: 'desc' }, { startAt: 'asc' }],
  });
}

screensRouter.get('/:id/contents', requirePermission('screens.view', 'screens.manage', 'screens.contents'), async (req, res) => {
  const screen = await loadVisible(req, res);
  if (!screen) return;
  const rows = await contentsTargeting(req.orgId!, screen);
  const canToggleHere = canToggleOnScreen(req, screen);
  const body: ScreenContentDto[] = rows.map((c) => ({
    ...toContentDto(c, req.access!),
    excludedHere: c.screenExclusions.some((e) => e.screenId === screen.id),
    canToggleHere,
  }));
  res.json(body);
});

/** Retirer / remettre un contenu sur cet écran : privilège « screens.contents » sur le lieu de l'écran. */
function canToggleOnScreen(req: Request, screen: { zoneId: string | null; locationId: string | null }) {
  return req.access!.coversScreen('screens.contents', req.orgId!, screen);
}

screensRouter.post('/:id/contents/exclusions', requirePermission('screens.contents'), async (req, res) => {
  const parsed = screenContentExclusionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const screen = await loadVisible(req, res);
  if (!screen) return;
  const { contentIds, excluded } = parsed.data;
  if (!canToggleOnScreen(req, screen)) return forbidden(res, 'Cet écran est hors du périmètre de votre privilège « Retirer / remettre un contenu »');
  // Seulement les contenus qui visent vraiment cet écran.
  const targetingHere = new Map((await contentsTargeting(req.orgId!, screen)).map((c) => [c.id, c]));
  const allowed = contentIds.filter((id) => targetingHere.has(id));
  if (allowed.length === 0) return forbidden(res, 'Aucun de ces contenus n’est diffusé sur cet écran');
  if (excluded) {
    for (const contentId of allowed) {
      await prisma.screenContentExclusion.upsert({
        where: { screenId_contentId: { screenId: screen.id, contentId } },
        create: { screenId: screen.id, contentId, createdById: req.user!.id },
        update: {},
      });
    }
  } else {
    await prisma.screenContentExclusion.deleteMany({ where: { screenId: screen.id, contentId: { in: allowed } } });
  }
  for (const contentId of allowed) {
    await audit(req, excluded ? 'DEACTIVATE' : 'ACTIVATE', 'ScreenContent', contentId, { screen: screen.name, content: targetingHere.get(contentId)!.title });
  }
  notifyScreen(screen.id, PLAYER_EVENTS.contentChanged);
  const result: BulkEnabledResult = { updated: allowed.length, skipped: contentIds.length - allowed.length };
  res.json(result);
});

screensRouter.post('/pair', requirePermission('screens.manage'), async (req, res) => {
  const parsed = pairScreenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const { code, name, locationId, zoneId, sleepScheduleId } = parsed.data;
  const pending = await prisma.screen.findUnique({ where: { pairingCode: code } });
  if (!pending || pending.status !== 'PENDING' || !pending.pairingExpiresAt || pending.pairingExpiresAt < new Date()) {
    res.status(404).json({ error: 'Code inconnu ou expiré : vérifiez le code affiché sur l’écran', fields: { code: 'Code inconnu ou expiré' } });
    return;
  }
  if (!req.access!.coversScreen('screens.manage', req.orgId!, { zoneId, locationId })) {
    return forbidden(res, 'Choisissez une zone de votre périmètre');
  }
  const problem = await refsProblem(req, zoneId, sleepScheduleId, locationId);
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  const screen = await prisma.screen.update({
    where: { id: pending.id },
    data: { status: 'ACTIVE', organizationId: req.orgId!, name, locationId, zoneId, sleepScheduleId, pairingCode: null, pairingExpiresAt: null },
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
  if (!req.access!.coversScreen('screens.manage', req.orgId!, parsed.data)) {
    return forbidden(res, 'Choisissez une zone de votre périmètre');
  }
  const problem = await refsProblem(req, parsed.data.zoneId, parsed.data.sleepScheduleId, parsed.data.locationId);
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

export const zoneCount = {
  _count: { select: { screens: { where: { status: 'ACTIVE' } } } },
  sleepSchedule: { select: { id: true, name: true } },
} satisfies Prisma.ZoneInclude;
export const zoneDto = (z: Prisma.ZoneGetPayload<{ include: typeof zoneCount }>): ZoneDto => ({
  id: z.id,
  organizationId: z.organizationId,
  areaId: z.areaId,
  name: z.name,
  description: z.description,
  screenCount: z._count.screens,
  sleepSchedule: z.sleepSchedule,
});

/** Gérer les zones demande le privilège sur toute l'entité. */
export function canManageZones(req: Request, res: Response) {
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
  if (!(await prisma.area.count({ where: { id: parsed.data.areaId, organizationId: req.orgId! } }))) {
    res.status(400).json({ error: 'Area introuvable', fields: { areaId: 'Area introuvable' } });
    return;
  }
  if (await prisma.zone.findFirst({ where: { areaId: parsed.data.areaId, name: parsed.data.name } })) {
    res.status(409).json({ error: 'Cette zone existe déjà dans cette area', fields: { name: 'Nom déjà utilisé' } });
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
  if (!(await prisma.area.count({ where: { id: parsed.data.areaId, organizationId: req.orgId! } }))) {
    res.status(400).json({ error: 'Area introuvable', fields: { areaId: 'Area introuvable' } });
    return;
  }
  const clash = await prisma.zone.findFirst({ where: { areaId: parsed.data.areaId, name: parsed.data.name } });
  if (clash && clash.id !== id) {
    res.status(409).json({ error: 'Cette zone existe déjà dans cette area', fields: { name: 'Nom déjà utilisé' } });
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
    where: { targetMode: 'ZONES', areas: { none: {} }, locations: { none: {} }, zones: { some: { zoneId: existing.id }, every: { zoneId: existing.id } } },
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
