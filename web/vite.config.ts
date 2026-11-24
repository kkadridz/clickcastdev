/**
 * Configuration de Vite (serveur de développement + compilation).
 *
 * L'application a plusieurs pages :
 *   /         → accueil (liens vers les deux interfaces)
 *   /admin/   → back-office RH
 *   /player/  → lecteur d'affichage (écrans)
 *
 * En développement, les appels /api et /socket.io sont redirigés vers le
 * serveur Node (adresse lue dans .env, jamais écrite en dur).
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const projectDir = fileURLToPath(new URL('..', import.meta.url));

/**
 * En développement : /admin/annonces (ou toute adresse sous /admin/) doit
 * renvoyer la page admin/index.html, c'est React qui affiche ensuite la
 * bonne page. Idem pour /player/. (En production, Express fait de même.)
 */
function appFallback(): Plugin {
  return {
    name: 'baladna-app-fallback',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = req.url?.split('?')[0] ?? '';
        const wantsHtml = req.headers.accept?.includes('text/html');
        for (const app of ['admin', 'player']) {
          const inApp = path === `/${app}` || path.startsWith(`/${app}/`);
          if (wantsHtml && inApp && !path.includes('.')) {
            req.url = `/${app}/index.html`;
          }
        }
        next();
      });
    },
  };
}

/**
 * Réglages de développement (DEV_*) lus dans le .env de la racine.
 * On ne passe PAS par loadEnv() de Vite : ce fichier contient NODE_ENV=development,
 * que Vite appliquerait alors à la compilation ("npm run build" produirait une
 * version de développement, sans service worker).
 */
function readRootEnv(): Record<string, string | undefined> {
  const file = `${projectDir}.env`;
  return existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {};
}

export default defineConfig(() => {
  const env = { ...readRootEnv(), ...process.env } as Record<string, string | undefined>;
  const proxyTarget = env.DEV_API_PROXY_TARGET;

  const pkg = JSON.parse(readFileSync(`${rootDir}package.json`, 'utf8')) as { version: string };

  return {
    // Variables VITE_* éventuelles : dans web/ (le .env de la racine est réservé au serveur).
    envDir: rootDir,
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    plugins: [appFallback(), react(), tailwindcss()],
    server: {
      port: Number(env.DEV_WEB_PORT) || 5173,
      strictPort: true,
      proxy: proxyTarget
        ? {
            // xfwd : transmet la vraie adresse IP de l'appareil (filtre IP des écrans).
            '/api': { target: proxyTarget, changeOrigin: true, xfwd: true },
            '/socket.io': { target: proxyTarget, ws: true, changeOrigin: true },
          }
        : undefined,
    },
    build: {
      rollupOptions: {
        input: {
          home: `${rootDir}index.html`,
          admin: `${rootDir}admin/index.html`,
          player: `${rootDir}player/index.html`,
        },
      },
    },
  };
});
