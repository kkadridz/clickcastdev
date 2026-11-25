/**
 * Point d'entrée du serveur.
 */
import { createServer } from 'node:http';
import { config } from './config';
import { createApp } from './app';
import { prisma } from './db';
import { scheduleMediaCleanup } from './media/cleanup';
import { recoverInterruptedVideos } from './media/videos';
import { ensureSystemRoles } from './modules/access/access';
import { scheduleScreenCleanup } from './modules/screens/routes';
import { watchScreenOutages } from './modules/screens/outages';
import { scheduleCalendarSync } from './modules/suggestions/calendarSync';
import { scheduleProverbSync } from './modules/inspiration/routes';
import { setupRealtime } from './realtime';

// Rôles système (Super Admin, Admin, Publisher…) : créés ou complétés si besoin.
await ensureSystemRoles();
// Vidéos dont la compression a été interrompue par un arrêt du serveur.
await recoverInterruptedVideos();
// Fichiers envoyés mais jamais utilisés (supprimés après 24 h).
scheduleMediaCleanup();
// Demandes d'appairage jamais utilisées (supprimées après 24 h).
scheduleScreenCleanup();
// Supervision : historique des déconnexions / reconnexions des écrans (gardé 30 jours).
watchScreenOutages();
// Suggestions de contenu : vérification du calendrier en ligne chaque matin.
scheduleCalendarSync();
// Proverbes : citations en ligne chaque matin (entités qui l'ont activé).
scheduleProverbSync();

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
