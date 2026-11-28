/**
 * Connexion à la base de données via Prisma.
 *
 * Le type de base est choisi d'après DATABASE_URL (rien d'autre à changer) :
 *  - "file:./prisma/dev.db"          → SQLite (en local, adaptateur better-sqlite3) ;
 *  - "postgresql://…" / "postgres://…" → PostgreSQL (cloud, ex. Neon ; adaptateur pg).
 *
 * Le client Prisma est généré pour l'un ou l'autre (cf. prisma.config.ts).
 */
import { resolve } from 'node:path';
import { PrismaClient } from './generated/prisma/client';
import { config, SERVER_ROOT } from './config';

export const isPostgres = /^postgres(ql)?:\/\//.test(config.DATABASE_URL);

async function createAdapter() {
  if (isPostgres) {
    const { PrismaPg } = await import('@prisma/adapter-pg');
    return new PrismaPg({ connectionString: config.DATABASE_URL });
  }
  const { PrismaBetterSqlite3 } = await import('@prisma/adapter-better-sqlite3');
  // "file:./prisma/dev.db" → chemin absolu (relatif à server/).
  return new PrismaBetterSqlite3({ url: resolve(SERVER_ROOT, config.DATABASE_URL.replace(/^file:/, '')) });
}

export const prisma = new PrismaClient({ adapter: await createAdapter() });
