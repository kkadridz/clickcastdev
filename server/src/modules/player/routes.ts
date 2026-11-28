/**
 * API du lecteur d'affichage (écrans).
 *
 *  POST /api/player/pair/request  écran neuf : reçoit un jeton secret + un code d'appairage
 *                                 (seulement depuis une adresse IP autorisée, voir screens/networks.ts)
 *  GET  /api/player/me            identité de l'écran (en attente d'appairage, ou actif)
 *  GET  /api/player/snapshot      paquet de contenu de l'écran (écran actif uniquement)
 *  GET  /api/player/preview       prévisualisation pour le back-office (session RH)
 *
 * Les écrans s'authentifient avec "Authorization: Bearer <jeton>".
 */
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { PairRequestResponse, PlayerMe } from '@baladna/shared';
import { prisma } from '../../db';
import { cleanIp } from '../../lib/ip';
import { notifyAdmins } from '../../realtime';
import { requireAuth } from '../auth/session';
import { isScreenIpAllowed, recordRefused } from '../screens/networks';
import { assignPairingCode, hashToken, newToken, requireScreen } from '../screens/tokens';
import { buildSnapshot, effectiveScheduleId, placeOfScreen, type ScreenPlace } from './snapshot';

export const playerRouter = Router();

// Limite les demandes de code (protection contre les abus une fois en ligne).
const pairLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Trop de demandes d’appairage, réessayez plus tard' },
});

// --- Écran neuf : demande de code -------------------------------------------------
playerRouter.post('/pair/request', pairLimiter, async (req, res) => {
  // Seuls les appareils dont l'adresse IP est autorisée peuvent être ajoutés.
  const ip = cleanIp(req.ip);
  if (!(await isScreenIpAllowed(ip))) {
    recordRefused(ip);
    res.status(403).json({ error: 'Appareil non autorisé', fields: { ip: ip ?? '' } });
    return;
  }
  const token = newToken();
  const screen = await prisma.screen.create({
    data: {
      name: 'Nouvel écran',
      status: 'PENDING',
      tokenHash: hashToken(token),
      ipAddress: ip,
      resolution: typeof req.body?.resolution === 'string' ? req.body.resolution.slice(0, 20) : null,
      appVersion: typeof req.body?.appVersion === 'string' ? req.body.appVersion.slice(0, 40) : null,
    },
  });
  const withCode = await assignPairingCode(screen.id);
  const body: PairRequestResponse = { token, code: withCode.pairingCode!, expiresAt: withCode.pairingExpiresAt!.toISOString() };
  res.status(201).json(body);
});

// --- Identité de l'écran --------------------------------------------------------------
playerRouter.get('/me', requireScreen, async (req, res) => {
  let screen = req.screen!;
  if (screen.status !== 'ACTIVE') {
    // Code expiré : on en donne un nouveau, l'écran l'affichera.
    if (!screen.pairingCode || !screen.pairingExpiresAt || screen.pairingExpiresAt < new Date()) {
      screen = await assignPairingCode(screen.id);
    }
    const body: PlayerMe = { status: 'PENDING', code: screen.pairingCode!, expiresAt: screen.pairingExpiresAt!.toISOString() };
    res.json(body);
    return;
  }
  const zone = screen.zoneId ? await prisma.zone.findUnique({ where: { id: screen.zoneId } }) : null;
  const location = screen.locationId ? await prisma.exactLocation.findUnique({ where: { id: screen.locationId } }) : null;
  const body: PlayerMe = {
    status: 'ACTIVE',
    screen: { id: screen.id, name: screen.name, location: location?.name ?? null, zoneName: zone?.name ?? null },
  };
  res.json(body);
});

// --- Paquet de contenu ----------------------------------------------------------------
playerRouter.get('/snapshot', requireScreen, async (req, res) => {
  const screen = req.screen!;
  if (screen.status !== 'ACTIVE' || !screen.organizationId) {
    res.status(403).json({ error: 'Écran pas encore appairé' });
    return;
  }
  await prisma.screen.update({ where: { id: screen.id }, data: { lastSeenAt: new Date() } });
  notifyAdmins();
  const sleepScheduleId = await effectiveScheduleId(screen);
  const place = await placeOfScreen(screen);
  res.set('Cache-Control', 'no-store').json(await buildSnapshot({ organizationId: screen.organizationId, place, sleepScheduleId, screenId: screen.id }));
});

// --- Prévisualisation (back-office) -----------------------------------------------
// ?org=<entité> obligatoire ; ?zone=<id> (contenu d'un écran de cette zone, tous emplacements confondus),
// ?zone=area:<id> (toute une area), ?zone=loc:<id> (un emplacement exact), ?zone=none (écran sans zone)
// ou ?zone=all (tout) ; ?pending=1 pour inclure les contenus en attente de validation.
playerRouter.get('/preview', requireAuth, async (req, res) => {
  const org = typeof req.query.org === 'string' ? req.query.org : '';
  if (!org || !req.access!.hasOrganization(org) || !(await prisma.organization.findUnique({ where: { id: org } }))) {
    res.status(403).json({ error: 'Vous n’avez pas accès à cette entité' });
    return;
  }
  const q = typeof req.query.zone === 'string' ? req.query.zone : 'all';
  // ?zone=screen:<id> : exactement ce qu'affiche cet écran (son lieu et ses contenus retirés).
  if (q.startsWith('screen:')) {
    const screen = await prisma.screen.findFirst({ where: { id: q.slice(7), organizationId: org } });
    if (screen) {
      const snapshot = await buildSnapshot({ organizationId: org, place: await placeOfScreen(screen), includePending: req.query.pending === '1', screenId: screen.id });
      res.set('Cache-Control', 'no-store').json(snapshot);
      return;
    }
  }
  const snapshot = await buildSnapshot({ organizationId: org, place: await previewPlace(org, q), includePending: req.query.pending === '1' });
  res.set('Cache-Control', 'no-store').json(snapshot);
});

/** Lieu prévisualisé : toute l'entité, une area, une zone (tous ses emplacements), un emplacement, ou aucun. */
async function previewPlace(orgId: string, q: string): Promise<ScreenPlace | 'ALL'> {
  const none: ScreenPlace = { areaIds: [], zoneIds: [], locationIds: [] };
  if (q === 'all') return 'ALL';
  if (q === 'none') return none;
  if (q.startsWith('area:')) {
    const areaId = q.slice(5);
    const zones = await prisma.zone.findMany({ where: { areaId, organizationId: orgId }, select: { id: true } });
    const locations = await prisma.exactLocation.findMany({ where: { zone: { areaId } }, select: { id: true } });
    return { areaIds: [areaId], zoneIds: zones.map((z) => z.id), locationIds: locations.map((l) => l.id) };
  }
  if (q.startsWith('loc:')) {
    const location = await prisma.exactLocation.findFirst({ where: { id: q.slice(4), zone: { organizationId: orgId } }, include: { zone: true } });
    return location ? { areaIds: [location.zone.areaId], zoneIds: [location.zoneId], locationIds: [location.id] } : none;
  }
  const zone = await prisma.zone.findFirst({ where: { id: q, organizationId: orgId }, include: { locations: { select: { id: true } } } });
  return zone ? { areaIds: [zone.areaId], zoneIds: [zone.id], locationIds: zone.locations.map((l) => l.id) } : none;
}
