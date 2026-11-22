/**
 * Point d'entrée du serveur.
 */
import { createServer } from 'node:http';
import { config } from './config';
import { createApp } from './app';
import { prisma } from './db';
import { setupRealtime } from './realtime';

const app = createApp();
const httpServer = createServer(app);
setupRealtime(httpServer);

httpServer.listen(config.PORT, () => {
  console.log(`✅ Serveur démarré sur le port ${config.PORT} (${config.NODE_ENV})`);
});

// Arrêt propre (Ctrl+C ou arrêt par l'hébergeur).
async function shutdown(signal: string) {
  console.log(`\n[serveur] ${signal} reçu, arrêt en cours…`);
  httpServer.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
