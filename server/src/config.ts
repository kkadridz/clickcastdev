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
  // Médias : disque local (développement) ou stockage compatible S3 (cloud : Cloudflare R2, AWS S3…)
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./storage'),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  // Cloud : adresse publique de CE serveur (ex. https://clickcast-api.onrender.com), utilisée
  // dans les liens des médias quand l'interface est hébergée ailleurs (Vercel). Vide = liens relatifs.
  PUBLIC_API_URL: z.string().default(''),
  // Cloud : adresses de l'interface autorisées à appeler l'API (CORS), séparées par des virgules,
  // ex. https://clickcast.vercel.app. Vide = même adresse que l'API uniquement.
  WEB_ORIGINS: z.string().default(''),
  TZ: z.string().default('Africa/Algiers'),
  // Nombre de proxys devant le serveur (hébergeur cloud, Vite en local) : sert à connaître la vraie IP.
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  // Suggestions de contenu : vérification du calendrier en ligne (chaque matin + bouton)
  CALENDAR_SYNC_ENABLED: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  CALENDAR_SYNC_HOUR: z.coerce.number().int().min(0).max(23).default(6),
  CALENDAR_HIJRI_API_URL: z.url().default('https://api.aladhan.com/v1'),
  CALENDAR_HOLIDAYS_API_URL: z.url().default('https://date.nager.at/api/v3'),
  // Proverbes : citations en ligne (en anglais), synchronisées si l'entité l'a activé
  PROVERBS_ONLINE_API_URL: z.url().default('https://zenquotes.io/api'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('❌ Configuration invalide (vérifiez le fichier .env) :');
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.')} : ${issue.message}`);
  }
  process.exit(1);
}

if (parsed.data.STORAGE_DRIVER === 's3') {
  const missing = (['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const).filter((k) => !parsed.data[k]);
  if (missing.length) {
    console.error(`❌ STORAGE_DRIVER=s3 : variable(s) manquante(s) : ${missing.join(', ')}`);
    process.exit(1);
  }
}

export const config = {
  ...parsed.data,
  /** Adresse publique de l'API sans « / » final. */
  publicApiUrl: parsed.data.PUBLIC_API_URL.replace(/\/+$/, ''),
  /** Origines autorisées (CORS) : interface hébergée sur une autre adresse. */
  webOrigins: parsed.data.WEB_ORIGINS.split(',').map((o) => o.trim().replace(/\/+$/, '')).filter(Boolean),
  isProduction: parsed.data.NODE_ENV === 'production',
  /** Dossier des médias en local, résolu par rapport à server/. */
  storageLocalDir: resolve(SERVER_ROOT, parsed.data.STORAGE_LOCAL_DIR),
  /** Dossier de l'interface web compilée (servie par Express en production). */
  webDistDir: resolve(SERVER_ROOT, '..', 'web', 'dist'),
};
