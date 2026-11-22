/**
 * Connexion à la base de données via Prisma.
 *
 * En local : SQLite (adaptateur better-sqlite3).
 * Pour PostgreSQL dans le cloud, on remplacera l'adaptateur par
 * @prisma/adapter-pg ; le reste du code ne change pas.
 */
import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from './generated/prisma/client';
import { config, SERVER_ROOT } from './config';
import { resolve } from 'node:path';

/** Transforme "file:./prisma/dev.db" en chemin absolu (relatif à server/). */
function sqlitePath(url: string): string {
  const path = url.replace(/^file:/, '');
  return resolve(SERVER_ROOT, path);
}

const adapter = new PrismaBetterSqlite3({ url: sqlitePath(config.DATABASE_URL) });

export const prisma = new PrismaClient({ adapter });
