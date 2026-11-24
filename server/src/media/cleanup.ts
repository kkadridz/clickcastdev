/**
 * Nettoyage des médias orphelins : un fichier envoyé (image ou vidéo) mais
 * jamais rattaché à une annonce, une vidéo, un employé du mois ou un QR code (formulaire abandonné…) est
 * supprimé après 24 h, pour ne pas remplir le disque inutilement.
 * Exécuté au démarrage puis toutes les 6 heures.
 */
import { prisma } from '../db';
import { storage } from '../storage';

const ORPHAN_AFTER_HOURS = 24;
const INTERVAL_HOURS = 6;

export async function cleanupOrphanMedia() {
  const before = new Date(Date.now() - ORPHAN_AFTER_HOURS * 3600_000);
  const orphans = await prisma.mediaFile.findMany({
    where: {
      createdAt: { lt: before },
      status: { not: 'PROCESSING' },
      contentImages: { none: {} },
      contentVideos: { none: {} },
      personPhotos: { none: {} },
      employeePhotos: { none: {} },
      nominationPhotos: { none: {} },
      inspirationQrCodes: { none: {} },
    },
  });
  for (const m of orphans) {
    await storage.remove(m.storageKey);
    if (m.thumbnailKey) await storage.remove(m.thumbnailKey);
    await prisma.mediaFile.delete({ where: { id: m.id } });
  }
  if (orphans.length) console.log(`[médias] ${orphans.length} fichier(s) inutilisé(s) supprimé(s)`);
}

export function scheduleMediaCleanup() {
  const run = () => cleanupOrphanMedia().catch((err) => console.error('[médias] nettoyage impossible :', err));
  void run();
  setInterval(run, INTERVAL_HOURS * 3600_000).unref();
}
