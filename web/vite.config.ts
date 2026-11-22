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
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const envDir = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig(({ mode }) => {
  // Lit le .env à la racine du projet (toutes les variables, pas seulement VITE_*).
  const env = loadEnv(mode, envDir, '');
  const proxyTarget = env.DEV_API_PROXY_TARGET;

  return {
    envDir,
    plugins: [react(), tailwindcss()],
    server: {
      port: Number(env.DEV_WEB_PORT) || 5173,
      strictPort: true,
      proxy: proxyTarget
        ? {
            '/api': { target: proxyTarget, changeOrigin: true },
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
