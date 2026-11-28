/**
 * Service worker du lecteur d'affichage (portée : /player/).
 *
 * Rôle : permettre à l'écran de fonctionner sans réseau.
 *  - Page du lecteur : réseau d'abord, copie locale si le réseau est coupé.
 *  - Scripts, styles, polices, logo : copie locale d'abord (fichiers versionnés).
 *  - Images, vidéos et PDF (/api/media/…) : téléchargés à l'avance et gardés ;
 *    les vidéos sont servies "par morceaux" depuis la copie locale. Ils peuvent venir
 *    d'une autre adresse que la page (cloud : interface sur Vercel, serveur sur Render).
 *  - Tout le reste (API, temps réel) passe directement par le réseau.
 */
const SHELL_CACHE = 'baladna-shell-v1';
const MEDIA_CACHE = 'baladna-media-v2';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Supprime les caches d'anciennes versions.
      for (const key of await caches.keys()) {
        if (key.startsWith('baladna-') && key !== SHELL_CACHE && key !== MEDIA_CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

// --- Messages de la page --------------------------------------------------------
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'precache') event.waitUntil(precache(data.urls || []));
  if (data.type === 'media') event.waitUntil(syncMedia(data.urls || []));
});

async function precache(urls) {
  const cache = await caches.open(SHELL_CACHE);
  await Promise.all(
    urls.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res.ok) await cache.put(cacheKey(new URL(url, self.location.origin)), res);
      } catch {
        /* réessayé au prochain chargement */
      }
    }),
  );
}

let mediaSync = Promise.resolve();
/** Télécharge les médias manquants, supprime ceux qui ne servent plus. */
function syncMedia(urls) {
  mediaSync = mediaSync.then(async () => {
    const cache = await caches.open(MEDIA_CACHE);
    // Clé de cache = chemin (/api/media/…) ; téléchargement depuis l'adresse complète (serveur).
    const wanted = new Map(urls.map((u) => [new URL(u, self.location.origin).pathname, new URL(u, self.location.origin).href]));
    for (const req of await cache.keys()) {
      if (!wanted.has(new URL(req.url).pathname)) await cache.delete(req);
    }
    for (const [path, href] of wanted) {
      if (await cache.match(path)) continue;
      try {
        const res = await fetch(href, { mode: 'cors' });
        if (res.ok && res.status === 200) await cache.put(path, res);
      } catch {
        /* réseau indisponible : réessayé à la prochaine synchronisation */
      }
    }
  });
  return mediaSync;
}

// --- Interception des requêtes -------------------------------------------------------
/** Clé de cache : la page du lecteur est rangée sans ses paramètres (?type=…). */
function cacheKey(url) {
  return url.pathname.startsWith('/player') && !url.pathname.includes('.') ? '/player/' : url.pathname;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Médias : de la même adresse, ou du serveur de l'API hébergé ailleurs.
  if (url.pathname.startsWith('/api/media/') && !url.pathname.endsWith('/info')) {
    event.respondWith(media(req, url.pathname));
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, '/player/'));
  } else if (url.pathname.startsWith('/assets/') || /\.(svg|woff2?|png|webp|ico)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(req, url.pathname));
  }
  // Le reste (API, socket.io…) n'est pas intercepté.
});

async function networkFirst(req, key) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) await cache.put(key, res.clone());
    return res;
  } catch {
    return (await cache.match(key)) || Response.error();
  }
}

async function cacheFirst(req, key) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(key);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.status === 200) await cache.put(key, res.clone());
  return res;
}

async function media(req, path) {
  const cache = await caches.open(MEDIA_CACHE);
  const hit = await cache.match(path);
  if (hit) {
    const range = req.headers.get('range');
    return range ? partial(hit, range) : hit;
  }
  return fetch(req); // pas encore en cache : réseau (le téléchargement complet se fait en arrière-plan)
}

/** Réponse "206 Partial Content" à partir d'un fichier en cache (lecture vidéo). */
async function partial(response, rangeHeader) {
  const blob = await response.blob();
  const size = blob.size;
  const m = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
  let start = m && m[1] ? Number(m[1]) : 0;
  let end = m && m[2] ? Number(m[2]) : size - 1;
  if (m && !m[1] && m[2]) {
    start = size - Number(m[2]);
    end = size - 1;
  }
  start = Math.max(0, start);
  end = Math.min(end, size - 1);
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}
