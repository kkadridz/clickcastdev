/**
 * Fonctionnement sans surveillance (24h/24, aucune intervention humaine).
 *
 *  - En cas d'erreur JavaScript non gérée : rechargement automatique de la
 *    page après quelques secondes (seulement si le réseau est disponible,
 *    sinon on réessaie plus tard pour ne pas tomber sur une page blanche).
 *  - Rechargement préventif chaque nuit à 4 h, pour repartir sur une page
 *    "propre" (mémoire, mises à jour de l'application).
 */
const RELOAD_DELAY_MS = 10_000;
const NIGHTLY_RELOAD_HOUR = 4;

let reloadScheduled = false;

/** Demande un rechargement de la page (une seule fois, après un délai). */
export function scheduleReload(reason: string) {
  if (reloadScheduled) return;
  reloadScheduled = true;
  console.error(`[lecteur] Rechargement dans ${RELOAD_DELAY_MS / 1000} s – cause :`, reason);

  const attempt = () => {
    if (navigator.onLine) {
      window.location.reload();
    } else {
      setTimeout(attempt, RELOAD_DELAY_MS); // hors ligne : on garde l'affichage actuel
    }
  };
  setTimeout(attempt, RELOAD_DELAY_MS);
}

export function installResilience() {
  window.addEventListener('error', (e) => scheduleReload(e.message));
  window.addEventListener('unhandledrejection', (e) => scheduleReload(String(e.reason)));

  const startedAt = Date.now();
  setInterval(() => {
    const now = new Date();
    const runningForAnHour = Date.now() - startedAt > 3600_000;
    if (now.getHours() === NIGHTLY_RELOAD_HOUR && runningForAnHour && navigator.onLine) {
      window.location.reload();
    }
  }, 60_000);
}
