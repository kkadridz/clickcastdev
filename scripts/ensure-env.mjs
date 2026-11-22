// Crée le fichier .env à partir de .env.example s'il n'existe pas encore.
// Exécuté automatiquement avant "npm run dev".
import { existsSync, copyFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(root, '.env');

if (!existsSync(envFile)) {
  copyFileSync(join(root, '.env.example'), envFile);
  console.log('[setup] Fichier .env créé à partir de .env.example');
}
