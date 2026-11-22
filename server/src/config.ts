/**
 * Lecture et vérification de la configuration (variables d'environnement).
 *
 * En local, les valeurs viennent du fichier .env à la racine du projet.
 * En production (cloud), elles sont fournies par l'hébergeur : aucune
 * adresse ni aucun secret n'est écrit en dur dans le code.
 */
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { z } from 'zod';

/** Dossier racine du serveur (server/). */
export const SERVER_ROOT = fileURLToPath(new URL('..', import.meta.url));

// Charge ../.env (racine du projet). Sans effet si le fichier n'existe pas.
loadEnv({ path: resolve(SERVER_ROOT, '..', '.env'), quiet: true });

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL est obligatoire'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET doit contenir au moins 16 caractères'),
  STORAGE_DRIVER: z.enum(['local']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./storage'),
  TZ: z.string().default('Africa/Algiers'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Configuration invalide (vérifiez le fichier .env) :');
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.')} : ${issue.message}`);
  }
  process.exit(1);
}

export const config = {
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === 'production',
  /** Dossier des médias en local, résolu par rapport à server/. */
  storageLocalDir: resolve(SERVER_ROOT, parsed.data.STORAGE_LOCAL_DIR),
  /** Dossier de l'interface web compilée (servie par Express en production). */
  webDistDir: resolve(SERVER_ROOT, '..', 'web', 'dist'),
};
