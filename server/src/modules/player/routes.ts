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
import { buildSnapshot, effectiveScheduleId } from './snapshot';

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
  const body: PlayerMe = {
    status: 'ACTIVE',
    screen: { id: screen.id, name: screen.name, location: screen.location, zoneName: zone?.name ?? null },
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
  res.set('Cache-Control', 'no-store').json(await buildSnapshot({ organizationId: screen.organizationId, zoneId: screen.zoneId, sleepScheduleId }));
});

// --- Prévisualisation (back-office) -----------------------------------------------
// ?org=<entité> obligatoire ; ?zone=<id> (contenu de cette zone), ?zone=none (écran sans zone)
// ou ?zone=all (tout) ; ?pending=1 pour inclure les contenus en attente de validation.
playerRouter.get('/preview', requireAuth, async (req, res) => {
  const org = typeof req.query.org === 'string' ? req.query.org : '';
  if (!org || !req.access!.hasOrganization(org) || !(await prisma.organization.findUnique({ where: { id: org } }))) {
    res.status(403).json({ error: 'Vous n’avez pas accès à cette entité' });
    return;
  }
  const q = typeof req.query.zone === 'string' ? req.query.zone : 'all';
  const zone = q === 'all' ? 'ALL' : q === 'none' ? null : q;
  const snapshot = await buildSnapshot({ organizationId: org, zoneId: zone, includePending: req.query.pending === '1' });
  res.set('Cache-Control', 'no-store').json(snapshot);
});
