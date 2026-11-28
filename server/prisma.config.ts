// Configuration de l'outil Prisma (migrations, génération du client).
// Le fichier .env se trouve à la racine du projet.
//
// Deux bases possibles, choisies d'après DATABASE_URL :
//  - SQLite (local)       : prisma/schema.prisma          + prisma/migrations
//  - PostgreSQL (cloud)   : prisma/postgres/schema.prisma + prisma/postgres/migrations
// Le schéma PostgreSQL est une copie du schéma principal (seul le "provider" change),
// produite par : npm run db:postgres:sync -w server
import { fileURLToPath } from 'node:url';
import { config as loadEnv } from 'dotenv';
import { defineConfig, env } from 'prisma/config';

loadEnv({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true });

const postgres = /^postgres(ql)?:\/\//.test(process.env.DATABASE_URL ?? '');

export default defineConfig({
  schema: postgres ? 'prisma/postgres/schema.prisma' : 'prisma/schema.prisma',
  migrations: {
    path: postgres ? 'prisma/postgres/migrations' : 'prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
