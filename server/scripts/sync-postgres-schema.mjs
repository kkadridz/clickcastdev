// Produit prisma/postgres/schema.prisma (PostgreSQL, pour le cloud) à partir de
// prisma/schema.prisma (SQLite, en local) : seuls le « provider » et le chemin du
// client généré changent. À relancer après chaque modification du schéma :
//   npm run db:postgres:sync -w server
// puis créer la migration PostgreSQL correspondante (voir README, « Déploiement cloud »).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = readFileSync(`${root}prisma/schema.prisma`, 'utf8');

const out = source
  .replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"')
  // Le fichier est un dossier plus bas : le client généré reste server/src/generated/prisma.
  .replace(/output\s*=\s*"\.\.\/src\/generated\/prisma"/, 'output   = "../../src/generated/prisma"');

if (!out.includes('provider = "postgresql"') || !out.includes('../../src/generated/prisma')) {
  console.error('❌ schema.prisma : provider ou output introuvable');
  process.exit(1);
}

mkdirSync(`${root}prisma/postgres`, { recursive: true });
writeFileSync(
  `${root}prisma/postgres/schema.prisma`,
  `// ⚠️ FICHIER GÉNÉRÉ par scripts/sync-postgres-schema.mjs : ne pas modifier à la main.\n// Modifiez prisma/schema.prisma puis lancez « npm run db:postgres:sync -w server ».\n\n${out}`,
);
console.log('✅ prisma/postgres/schema.prisma à jour');
