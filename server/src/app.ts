/**
 * Application Express : sécurité, routes de l'API, fichiers de l'interface.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import type { HealthResponse } from '@baladna/shared';
import { config } from './config';
import { prisma } from './db';

const APP_VERSION = process.env.npm_package_version ?? '0.1.0';

export function createApp() {
  const app = express();

  // Derrière un hébergeur cloud (proxy HTTPS), pour connaître la vraie IP.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // En-têtes de sécurité HTTP.
  app.use(helmet());
  app.use(express.json({ limit: '1mb' }));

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
