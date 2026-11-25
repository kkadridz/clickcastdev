/**
 * Historique des déconnexions des écrans (supervision).
 *
 * Toutes les 30 secondes, le serveur regarde chaque écran associé :
 *  - écran hors ligne sans déconnexion en cours → on ouvre une déconnexion qui commence
 *    à l'heure du dernier signal reçu ;
 *  - écran de nouveau en ligne → on ferme la déconnexion (heure de reconnexion).
 * La reconnexion est aussi notée immédiatement dès que l'écran se reconnecte (voir realtime).
 *
 * L'historique est gardé OUTAGE_HISTORY_DAYS jours (30) : les déconnexions terminées depuis plus
 * longtemps sont supprimées automatiquement.
 */
import { OFFLINE_AFTER_MS, OUTAGE_HISTORY_DAYS } from '@baladna/shared';
import { prisma } from '../../db';
import { isScreenConnected, notifyAdmins } from '../../realtime';

const CHECK_EVERY_MS = 30_000;
/** Après un démarrage du serveur, on laisse aux écrans le temps de se reconnecter. */
const STARTUP_GRACE_MS = 90_000;

/** Même règle que la supervision : connecté en temps réel ET signal de vie récent. */
export const isScreenOnline = (id: string, lastSeenAt: Date | null, now = Date.now()) =>
  isScreenConnected(id) && !!lastSeenAt && now - lastSeenAt.getTime() < OFFLINE_AFTER_MS;

/** Reconnexion d'un écran : ferme sa déconnexion en cours (appelé dès la connexion). */
export async function closeOutage(screenId: string, at = new Date()) {
  const { count } = await prisma.screenOutage.updateMany({ where: { screenId, endedAt: null }, data: { endedAt: at } });
  return count;
}

async function check() {
  const now = new Date();
  const [screens, open] = await Promise.all([
    prisma.screen.findMany({ where: { status: 'ACTIVE', organizationId: { not: null } }, select: { id: true, organizationId: true, lastSeenAt: true } }),
    prisma.screenOutage.findMany({ where: { endedAt: null }, select: { screenId: true } }),
  ]);
  const openSet = new Set(open.map((o) => o.screenId));
  let changed = false;
  for (const s of screens) {
    const online = isScreenOnline(s.id, s.lastSeenAt, now.getTime());
    if (online && openSet.has(s.id)) {
      changed = (await closeOutage(s.id, now)) > 0 || changed;
    } else if (!online && !openSet.has(s.id)) {
      // Déconnexion : à l'heure du dernier signal reçu (ou maintenant si l'écran n'en a jamais envoyé).
      await prisma.screenOutage.create({ data: { screenId: s.id, organizationId: s.organizationId!, startedAt: s.lastSeenAt ?? now } });
      changed = true;
    }
  }
  // Au-delà de 30 jours, l'historique n'est pas conservé.
  const cutoff = new Date(now.getTime() - OUTAGE_HISTORY_DAYS * 24 * 3600_000);
  await prisma.screenOutage.deleteMany({ where: { endedAt: { lt: cutoff } } });
  if (changed) notifyAdmins();
}

export function watchScreenOutages() {
  const run = () => void check().catch((e) => console.error('[écrans] historique des déconnexions :', e));
  setTimeout(() => {
    run();
    setInterval(run, CHECK_EVERY_MS).unref();
  }, STARTUP_GRACE_MS).unref();
}
