// Vérifie que tous les textes du back-office sont traduits (arabe, anglais).
//   node scripts/check-i18n.mjs          → liste les textes manquants (code de sortie 1 s'il en manque)
//   node scripts/check-i18n.mjs --keys   → affiche toutes les clés trouvées (pour traduire)
//
// Textes recherchés :
//  - back-office : t('…'), libellés de listes (label: '…', title: '…', message: '…'),
//    objets *_LABELS / *_HINTS, messages d'erreur locaux ;
//  - code partagé : libellés (*_LABELS, modèles d'annonces) et messages de validation ;
//  - serveur : messages d'erreur renvoyés à l'interface (error: '…', fields).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

function files(dir, exts) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (!['node_modules', 'generated', 'i18n'].includes(name)) out.push(...files(p, exts));
    } else if (exts.some((e) => name.endsWith(e))) out.push(p);
  }
  return out;
}

const keys = new Set();
const add = (re, text, group = 1) => {
  for (const m of text.matchAll(re)) {
    const k = m[group];
    if (k && !k.includes('${') && /\p{L}/u.test(k)) keys.add(k);
  }
};
// Valeurs des objets *_LABELS / *_HINTS
const addLabelObjects = (text) => {
  for (const block of text.matchAll(/const \w+_(?:LABELS|HINTS)\b[^=]*=\s*\{([\s\S]*?)\n\};/g)) add(/'([^']+)'/g, block[1]);
};

// Back-office
for (const f of files(join(root, 'web/src/admin'), ['.ts', '.tsx'])) {
  const s = readFileSync(f, 'utf8');
  add(/\bt\(\s*'([^']+)'/g, s);
  add(/\b(?:label|title|message|text): '([^']+)'/g, s);
  add(/err\.message : '([^']+)'/g, s);
  add(/set(?:Message|Error)\('([^']+)'\)/g, s);
  add(/errs\.\w+ = '([^']+)'/g, s);
  add(/\?\? '([^']+)'\)/g, s);
  addLabelObjects(s);
}
add(/new ApiError\(0, '([^']+)'\)/g, readFileSync(join(root, 'web/src/lib/api.ts'), 'utf8'));

// Code partagé
const constants = readFileSync(join(root, 'shared/src/constants.ts'), 'utf8');
addLabelObjects(constants);
// Pays (suggestions de contenu)
addLabelObjects(readFileSync(join(root, 'shared/src/occasions.ts'), 'utf8'));
add(/label: '([^']+)'/g, constants);
add(/'([A-ZÉÈÀ«][^']*)'/g, readFileSync(join(root, 'shared/src/schemas.ts'), 'utf8'));
// Privilèges et rôles système (libellés, descriptions, noms internationaux)
add(/\b(?:label|description|name|hint): '([^']+)'/g, readFileSync(join(root, 'shared/src/permissions.ts'), 'utf8'));

// Serveur
for (const f of files(join(root, 'server/src'), ['.ts'])) {
  const s = readFileSync(f, 'utf8');
  // Erreurs de traitement montrées telles quelles : new UserError('…'), errorMessage: … ? … : '…'
  add(/new UserError\('([^']+)'\)/g, s);
  add(/errorMessage: [^\n]*? : '([^']+)'/g, s);
  add(/errorMessage \?\? '([^']+)'/g, s);
  add(/\berror(?:Message)?: '([^']+)'/g, s);
  add(/fields: \{ \w+: '([^']+)' \}/g, s);
  // Refus : forbidden(res, '…') (y compris avec une condition ? '…' : '…')
  for (const m of s.matchAll(/forbidden\(\s*res,([^;]+?)\);/g)) add(/'([^']+)'/g, m[1]);
  // Messages renvoyés par les fonctions de vérification : return '…' (phrases uniquement)
  for (const m of s.matchAll(/return '([^']+ [^']+)'/g)) keys.add(m[1]);
}

// Faux positifs (identifiants techniques, classes CSS… : pas des textes affichés)
for (const k of [...keys]) {
  if (/^[A-Z0-9_]+$/.test(k) || /^text-/.test(k) || ['none', 'Africa/Algiers', 'attribuer', 'retirer'].includes(k)) keys.delete(k);
}

if (process.argv.includes('--keys')) {
  console.log(JSON.stringify([...keys].sort((a, b) => a.localeCompare(b, 'fr')), null, 1));
  process.exit(0);
}

// Lecture des dictionnaires (fichiers TypeScript simples : clé '…': '…')
const dict = (lang) => {
  const s = readFileSync(join(root, `web/src/admin/i18n/${lang}.ts`), 'utf8');
  const out = new Set();
  for (const m of s.matchAll(/^\s*'((?:[^'\\]|\\.)*)':/gm)) out.add(m[1].replace(/\\'/g, "'"));
  return out;
};

let missing = 0;
for (const lang of ['ar', 'en']) {
  const d = dict(lang);
  const miss = [...keys].filter((k) => !d.has(k) && !/\d+ (caractères|secondes|personnes)|Le code contient|Fichier trop lourd|Compte temporairement/.test(k));
  // (Les messages contenant un nom ou un nombre sont traduits par motif dans web/src/admin/i18n/index.tsx.)
  missing += miss.length;
  console.log(`[${lang}] ${keys.size - miss.length}/${keys.size} textes traduits${miss.length ? ' — manquants :' : ''}`);
  for (const k of miss) console.log(`   ${JSON.stringify(k)}`);
  const unused = [...d].filter((k) => !keys.has(k));
  if (unused.length) console.log(`   (${unused.length} traduction(s) inutilisée(s) : ${unused.slice(0, 5).map((k) => JSON.stringify(k)).join(', ')}${unused.length > 5 ? '…' : ''})`);
}
process.exit(missing ? 1 : 0);
