/**
 * Fonctionnement hors ligne du lecteur (service worker).
 *
 * Le service worker (web/public/player-sw.js) garde sur le mini PC :
 *  - l'application elle-même (page, scripts, styles, polices, logo) ;
 *  - les images et vidéos du contenu en cours.
 * Ainsi, même si le mini PC redémarre sans réseau, l'écran s'affiche avec
 * le dernier contenu reçu.
 *
 * Activé uniquement dans la version compilée (npm run build) : en
 * développement, Vite sert des fichiers qui changent sans arrêt.
 */
import type { PlayerSnapshot } from '@baladna/shared';

const supported = () => 'serviceWorker' in navigator && import.meta.env.PROD;

/** Messages envoyés au service worker une fois celui-ci prêt. */
function post(message: unknown) {
  if (!supported()) return;
  void navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage(message));
}

export function registerServiceWorker() {
  if (!supported()) return;
  navigator.serviceWorker
    .register('/player-sw.js', { scope: '/player/' })
    .then(() => {
      // Les fichiers déjà chargés par cette page (avant l'installation du service worker) sont mis en cache.
      const urls = performance
        .getEntriesByType('resource')
        .map((e) => e.name)
        .filter((u) => u.startsWith(location.origin) && !u.includes('/api/') && !u.includes('/socket.io/'));
      post({ type: 'precache', urls: ['/player/', ...urls] });
    })
    .catch((err) => console.warn('[lecteur] service worker indisponible :', err));
}

/** Demande au service worker de télécharger les médias du paquet (et d'oublier les anciens). */
export function syncMediaCache(snapshot: PlayerSnapshot) {
  const urls = new Set<string>();
  for (const c of snapshot.contents) {
    if (c.imageUrl) urls.add(c.imageUrl);
    if (c.videoUrl) urls.add(c.videoUrl);
    if (c.documentUrl) urls.add(c.documentUrl);
    for (const p of c.persons) if (p.photoUrl) urls.add(p.photoUrl);
  }
  for (const e of snapshot.employeesOfMonth ?? []) if (e.photoUrl) urls.add(e.photoUrl);
  if (snapshot.inspiration?.qrImageUrl) urls.add(snapshot.inspiration.qrImageUrl);
  post({ type: 'media', urls: [...urls] });
}
