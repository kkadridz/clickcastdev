/**
 * Application Express : sécurité, routes de l'API, fichiers de l'interface.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import type { HealthResponse } from '@baladna/shared';
import { config } from './config';
import { prisma } from './db';
import { alertsRouter } from './modules/alerts/routes';
import { auditRouter } from './modules/audit/routes';
import { organizationsRouter } from './modules/organizations/routes';
import { rolesRouter } from './modules/roles/routes';
import { safetyRouter } from './modules/safety/routes';
import { schedulesRouter } from './modules/schedules/routes';
import { usersRouter } from './modules/users/routes';
import { authRouter } from './modules/auth/routes';
import { screensRouter, zonesRouter } from './modules/screens/routes';
import { areasRouter, locationsRouter, placesRouter } from './modules/screens/places';
import { contentsRouter } from './modules/contents/routes';
import { mediaRouter } from './modules/media/routes';
import { playerRouter } from './modules/player/routes';
import { tickerRouter } from './modules/ticker/routes';
import { suggestionsRouter } from './modules/suggestions/routes';
import { screenNetworksRouter } from './modules/screens/networks';
import { inspirationRouter } from './modules/inspiration/routes';
import { nominationsRouter } from './modules/nominations/routes';

const APP_VERSION = process.env.npm_package_version ?? '0.1.0';

export function createApp() {
  const app = express();

  // Derrière un hébergeur cloud (proxy HTTPS), pour connaître la vraie IP.
  app.set('trust proxy', config.TRUST_PROXY);
  app.disable('x-powered-by');

  // En-têtes de sécurité HTTP. "upgrade-insecure-requests" (forcer le HTTPS) seulement
  // en production : en local ou sur le réseau de l'usine en HTTP, il empêcherait
  // les écrans de charger l'application.
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { upgradeInsecureRequests: config.isProduction ? [] : null } },
      // Images, vidéos et PDF peuvent être affichés par l'interface hébergée à une autre adresse (Vercel).
      crossOriginResourcePolicy: { policy: config.webOrigins.length ? 'cross-origin' : 'same-origin' },
    }),
  );
  // Interface hébergée ailleurs (Vercel) : elle a le droit d'appeler l'API (connexion par jeton).
  if (config.webOrigins.length) {
    app.use(
      '/api',
      cors({
        origin: config.webOrigins,
        credentials: true,
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Organization-Id', 'Range'],
        // Lecture « par morceaux » des vidéos et des PDF.
        exposedHeaders: ['Content-Range', 'Content-Length', 'Accept-Ranges', 'Content-Disposition'],
        maxAge: 600,
      }),
    );
  }
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  // --- API ---------------------------------------------------------------
  const api = express.Router();

  /** État de santé : serveur + base de données. */
  api.get('/health', async (_req, res) => {
    let database: HealthResponse['database'] = 'ok';
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'error';
    }
    const body: HealthResponse = {
      status: database === 'ok' ? 'ok' : 'degraded',
      version: APP_VERSION,
      environment: config.NODE_ENV,
      database,
      time: new Date().toISOString(),
    };
    res.status(database === 'ok' ? 200 : 503).json(body);
  });

  api.use('/auth', authRouter);
  api.use('/contents', contentsRouter);
  api.use('/ticker', tickerRouter);
  api.use('/player', playerRouter);
  api.use('/media', mediaRouter);
  api.use('/screens', screensRouter);
  api.use('/zones', zonesRouter);
  api.use('/areas', areasRouter);
  api.use('/locations', locationsRouter);
  api.use('/places', placesRouter);
  api.use('/alerts', alertsRouter);
  api.use('/users', usersRouter);
  api.use('/audit', auditRouter);
  api.use('/safety', safetyRouter);
  api.use('/schedules', schedulesRouter);
  api.use('/roles', rolesRouter);
  api.use('/organizations', organizationsRouter);
  api.use('/suggestions', suggestionsRouter);
  api.use('/screen-networks', screenNetworksRouter);
  api.use('/inspiration', inspirationRouter);
  api.use('/nominations', nominationsRouter);

  // Toute autre route /api inconnue → 404 en JSON.
  api.use((_req, res) => {
    res.status(404).json({ error: 'Route introuvable' });
  });

  app.use('/api', api);

  // --- Interface web compilée (production uniquement) ---------------------
  // En développement, c'est Vite qui sert l'interface.
  if (existsSync(config.webDistDir)) {
    app.use(express.static(config.webDistDir));
    app.get(['/admin', '/admin/{*path}'], (_req, res) =>
      res.sendFile(resolve(config.webDistDir, 'admin', 'index.html')),
    );
    app.get(['/player', '/player/{*path}'], (_req, res) =>
      res.sendFile(resolve(config.webDistDir, 'player', 'index.html')),
    );
  }

  // --- Gestion des erreurs -----------------------------------------------
  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    console.error('[erreur]', err);
    res.status(500).json({ error: 'Erreur interne du serveur' });
  };
  app.use(errorHandler);

  return app;
}
