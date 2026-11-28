/**
 * Temps réel (Socket.IO).
 *
 * Deux espaces séparés, chacun protégé :
 *  - /player : les écrans, authentifiés par leur jeton d'écran. Chaque écran
 *    rejoint une "salle" à son nom (screen:<id>) pour recevoir les messages
 *    qui le concernent (appairage, retrait…). Il envoie un signal de vie
 *    toutes les 30 s (supervision en ligne / hors ligne).
 *  - /admin  : le back-office, authentifié par le cookie de session.
 */
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { ADMIN_EVENTS, PLAYER_EVENTS, type HeartbeatPayload } from '@baladna/shared';
import { config } from '../config';
import { prisma } from '../db';
import { cleanIp } from '../lib/ip';
import { sessionFromCookieHeader, verifySessionToken } from '../modules/auth/session';
import { findScreenByToken } from '../modules/screens/tokens';

let io: Server | null = null;

/** Nombre de connexions ouvertes par écran (un écran connecté est "en ligne"). */
const connectedScreens = new Map<string, number>();
export const isScreenConnected = (screenId: string) => (connectedScreens.get(screenId) ?? 0) > 0;
/** Écrans en veille d'après leur dernier signal de vie. */
const sleepingScreens = new Set<string>();
export const isScreenSleeping = (screenId: string) => sleepingScreens.has(screenId);
/** Écrans qui affichent le logo seul (touche du clavier de l'écran). */
const logoScreens = new Set<string>();
export const isScreenLogo = (screenId: string) => logoScreens.has(screenId);

const clip = (v: unknown, max = 40) => (typeof v === 'string' ? v.slice(0, max) : null);

export function setupRealtime(httpServer: HttpServer): Server {
  // Interface hébergée ailleurs (Vercel) : son adresse est autorisée (WEB_ORIGINS).
  io = new Server(httpServer, config.webOrigins.length ? { cors: { origin: config.webOrigins, credentials: true } } : {});

  // --- Écrans -----------------------------------------------------------------
  const players = io.of('/player');
  players.use(async (socket, next) => {
    const screen = await findScreenByToken(socket.handshake.auth?.token as string | undefined);
    if (!screen) return next(new Error('unauthorized'));
    socket.data.screenId = screen.id;
    next();
  });

  players.on('connection', async (socket) => {
    const screenId = socket.data.screenId as string;
    void socket.join(`screen:${screenId}`);
    connectedScreens.set(screenId, (connectedScreens.get(screenId) ?? 0) + 1);
    const ip = cleanIp((socket.handshake.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() ?? socket.handshake.address);
    await prisma.screen.updateMany({ where: { id: screenId }, data: { lastSeenAt: new Date(), ipAddress: ip } });
    // Historique de supervision : l'écran est de retour, on note l'heure de reconnexion.
    await prisma.screenOutage.updateMany({ where: { screenId, endedAt: null }, data: { endedAt: new Date() } });
    notifyAdmins();

    socket.on(PLAYER_EVENTS.heartbeat, async (payload: Partial<HeartbeatPayload> | undefined) => {
      if (payload?.sleeping) sleepingScreens.add(screenId);
      else sleepingScreens.delete(screenId);
      if (payload?.logoMode) logoScreens.add(screenId);
      else logoScreens.delete(screenId);
      await prisma.screen.updateMany({
        where: { id: screenId },
        data: { lastSeenAt: new Date(), appVersion: clip(payload?.appVersion), resolution: clip(payload?.resolution, 20) },
      });
      notifyAdmins();
    });

    socket.on('disconnect', () => {
      const left = (connectedScreens.get(screenId) ?? 1) - 1;
      if (left > 0) connectedScreens.set(screenId, left);
      else {
        connectedScreens.delete(screenId);
        sleepingScreens.delete(screenId);
        logoScreens.delete(screenId);
      }
      notifyAdmins();
    });
  });

  // --- Back-office ------------------------------------------------------------
  io.of('/admin').use((socket, next) => {
    // Cookie (même adresse) ou jeton envoyé par l'interface (hébergée ailleurs).
    const token = sessionFromCookieHeader(socket.handshake.headers.cookie) ?? (socket.handshake.auth?.token as string | undefined);
    if (!token || !verifySessionToken(token)) return next(new Error('unauthorized'));
    next();
  });

  return io;
}

/** Signale à tous les écrans que le contenu a changé (chacun recharge son paquet). */
export function notifyPlayers() {
  io?.of('/player').emit(PLAYER_EVENTS.contentChanged);
}

/**
 * Alerte urgente déclenchée ou retirée : chaque écran recharge aussitôt son paquet
 * (il n'affiche que l'alerte de son entité et de sa zone), et le back-office
 * met à jour son bandeau rouge.
 */
export function notifyAlertsChanged() {
  io?.of('/player').emit(PLAYER_EVENTS.contentChanged);
  io?.of('/admin').emit(ADMIN_EVENTS.alert);
}

/** Envoie un message à un écran précis. */
export function notifyScreen(screenId: string, event: string) {
  io?.of('/player').to(`screen:${screenId}`).emit(event);
}

/** Coupe les connexions d'un écran (après son retrait). */
export function disconnectScreen(screenId: string) {
  io?.of('/player').in(`screen:${screenId}`).disconnectSockets(true);
}

/** Prévient le back-office qu'un écran a changé d'état (regroupé : 1 envoi par seconde max). */
let adminTimer: NodeJS.Timeout | null = null;
export function notifyAdmins() {
  if (adminTimer || !io) return;
  adminTimer = setTimeout(() => {
    adminTimer = null;
    io?.of('/admin').emit(ADMIN_EVENTS.screensChanged);
  }, 1000);
}
