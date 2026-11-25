/**
 * Proverbes et idée du jour (par entité).
 *
 *  GET    /api/inspiration/settings              enchaînement, QR code, synchronisation
 *  PUT    /api/inspiration/settings
 *
 *  GET    /api/inspiration/proverbs?q=&language=&source=&active=   liste (300 max) + totaux
 *  POST   /api/inspiration/proverbs              ajout manuel
 *  PUT    /api/inspiration/proverbs/:id
 *  DELETE /api/inspiration/proverbs/:id
 *  POST   /api/inspiration/proverbs/delete-source   suppression de tous les proverbes d'une provenance
 *  GET    /api/inspiration/proverbs/template     canevas Excel à remplir
 *  POST   /api/inspiration/proverbs/import       import du canevas rempli (fichier .xlsx)
 *  POST   /api/inspiration/proverbs/library      ajout de la bibliothèque intégrée
 *  POST   /api/inspiration/proverbs/sync         citations en ligne (ZenQuotes, en anglais)
 *
 *  GET    /api/inspiration/ideas                 idées du jour retenues
 *  POST   /api/inspiration/ideas
 *  PUT    /api/inspiration/ideas/:id
 *  DELETE /api/inspiration/ideas/:id
 *
 * Droits (« inspiration.manage ») :
 *  - proverbes, enchaînement, QR code : privilège sur toute l'entité ;
 *  - idées du jour : privilège sur les lieux de l'idée (un RH limité à une area
 *    gère les idées de son area ; une idée « toute l'entité » demande toute l'entité).
 * Lieux : chaque idée a ses lieux d'affichage ; les proverbes s'affichent sur les
 * lieux choisis dans les réglages (vide = toute l'entité).
 * Ces contenus sont diffusés directement (comme le bandeau), sans circuit de validation.
 */
import { Router, type Request, type Response } from 'express';
import multer from 'multer';
import ExcelJS from 'exceljs';
import {
  bulkEnabledSchema,
  dailyIdeaSchema,
  DEFAULT_IDEA_EMAIL,
  fieldErrors,
  inspirationSettingsSchema,
  isEmptyPlaces,
  LANGUAGES,
  parsePlaces,
  proverbSchema,
  PROVERB_SOURCES,
  serializePlaces,
  type BulkEnabledResult,
  type DailyIdeaDto,
  type InspirationSettingsDto,
  type Language,
  type PlaceSet,
  type ProverbDto,
  type ProverbImportResult,
  type ProverbListDto,
  type ProverbSource,
} from '@baladna/shared';
import type { DailyIdea, InspirationSettings, Proverb } from '../../generated/prisma/client';
import { config } from '../../config';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { forbidden, requireOrg } from '../access/access';
import { targetProblem } from '../access/targeting';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';
import { mediaUrl } from '../contents/mapper';
import { PROVERB_LIBRARY } from './library';

export const inspirationRouter = Router();
inspirationRouter.use(requireAuth, requireOrg);

const canManage = (req: Request) => req.access!.can('inspiration.manage', req.orgId!);
const canManageAll = (req: Request) => req.access!.canWholeOrg('inspiration.manage', req.orgId!);
const guard = (req: Request, res: Response) => {
  if (canManage(req)) return true;
  forbidden(res);
  return false;
};
/** Proverbes, enchaînement, QR code : réservés à qui gère toute l'entité. */
const guardAll = (req: Request, res: Response) => {
  if (canManageAll(req)) return true;
  forbidden(res, 'Réservé aux personnes qui gèrent toute l’entité');
  return false;
};
/** Droits sur des lieux (vide = toute l'entité). */
const coversPlaces = (req: Request, places: PlaceSet) =>
  isEmptyPlaces(places) ? canManageAll(req) : req.access!.coversPlaces('inspiration.manage', req.orgId!, places);
const toLanguage = (v: string): Language => (LANGUAGES.includes(v as Language) ? (v as Language) : 'fr');
const iso = (d: Date | null) => (d ? d.toISOString() : null);

// --- Réglages -----------------------------------------------------------------------------
/** Réglages de l'entité (créés avec les valeurs par défaut au premier accès). */
export async function settingsOf(orgId: string): Promise<InspirationSettings> {
  return (
    (await prisma.inspirationSettings.findUnique({ where: { organizationId: orgId } })) ??
    prisma.inspirationSettings.create({ data: { organizationId: orgId, ideaEmail: DEFAULT_IDEA_EMAIL } })
  );
}

const toSettingsDto = (s: InspirationSettings, req: Request): InspirationSettingsDto => ({
  proverbsEnabled: s.proverbsEnabled,
  ideasEnabled: s.ideasEnabled,
  proverbsInRow: s.proverbsInRow,
  ideasInRow: s.ideasInRow,
  everyNContents: s.everyNContents,
  durationSec: s.durationSec,
  ideaEmail: s.ideaEmail,
  qrImageId: s.qrImageId,
  qrImageUrl: mediaUrl(s.qrImageId),
  onlineSyncEnabled: s.onlineSyncEnabled,
  lastOnlineSyncAt: iso(s.lastOnlineSyncAt),
  proverbPlaces: parsePlaces(s.proverbPlaces),
  canManageAll: canManageAll(req),
});

inspirationRouter.get('/settings', async (req, res) => {
  if (!guard(req, res)) return;
  res.json(toSettingsDto(await settingsOf(req.orgId!), req));
});

inspirationRouter.put('/settings', async (req, res) => {
  if (!guardAll(req, res)) return;
  const parsed = inspirationSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  if (parsed.data.qrImageId && !(await prisma.mediaFile.findFirst({ where: { id: parsed.data.qrImageId, kind: 'IMAGE', status: 'READY' } }))) {
    res.status(400).json({ error: 'Image du QR code introuvable : renvoyez-la' });
    return;
  }
  const problem = await targetProblem({ organizationId: req.orgId!, ...parsed.data.proverbPlaces, organizationIds: [] });
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  await settingsOf(req.orgId!);
  const saved = await prisma.inspirationSettings.update({
    where: { organizationId: req.orgId! },
    data: { ...parsed.data, proverbPlaces: serializePlaces(parsed.data.proverbPlaces) },
  });
  await audit(req, 'UPDATE', 'InspirationSettings', req.orgId!, {
    proverbs: saved.proverbsEnabled ? saved.proverbsInRow : 0,
    ideas: saved.ideasEnabled ? saved.ideasInRow : 0,
    every: saved.everyNContents,
  });
  notifyPlayers();
  res.json(toSettingsDto(saved, req));
});

// --- Proverbes ----------------------------------------------------------------------------
const toProverbDto = (p: Proverb): ProverbDto => ({
  id: p.id,
  text: p.text,
  author: p.author,
  language: toLanguage(p.language),
  source: (PROVERB_SOURCES.includes(p.source as ProverbSource) ? p.source : 'MANUAL') as ProverbSource,
  active: p.active,
  createdAt: p.createdAt.toISOString(),
});

const LIST_LIMIT = 300;

inspirationRouter.get('/proverbs', async (req, res) => {
  if (!guardAll(req, res)) return;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const language = typeof req.query.language === 'string' && LANGUAGES.includes(req.query.language as Language) ? req.query.language : undefined;
  const source = typeof req.query.source === 'string' && PROVERB_SOURCES.includes(req.query.source as ProverbSource) ? req.query.source : undefined;
  const active = req.query.active === '1' ? true : req.query.active === '0' ? false : undefined;
  const where = {
    organizationId: req.orgId!,
    ...(language && { language }),
    ...(source && { source }),
    ...(active !== undefined && { active }),
    ...(q && { OR: [{ text: { contains: q } }, { author: { contains: q } }] }),
  };
  const [items, total, activeCount] = await Promise.all([
    prisma.proverb.findMany({ where, orderBy: { createdAt: 'desc' }, take: LIST_LIMIT }),
    prisma.proverb.count({ where }),
    prisma.proverb.count({ where: { organizationId: req.orgId!, active: true } }),
  ]);
  const body: ProverbListDto = { items: items.map(toProverbDto), total, activeCount };
  res.json(body);
});

inspirationRouter.post('/proverbs', async (req, res) => {
  if (!guardAll(req, res)) return;
  const parsed = proverbSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  if (await prisma.proverb.findUnique({ where: { organizationId_text: { organizationId: req.orgId!, text: parsed.data.text } } })) {
    res.status(409).json({ error: 'Ce proverbe existe déjà', fields: { text: 'Ce proverbe existe déjà' } });
    return;
  }
  const row = await prisma.proverb.create({ data: { ...parsed.data, organizationId: req.orgId!, source: 'MANUAL', createdById: req.user!.id } });
  await audit(req, 'CREATE', 'Proverb', row.id, { text: row.text.slice(0, 80) });
  notifyPlayers();
  res.status(201).json(toProverbDto(row));
});

async function loadProverb(req: Request, res: Response): Promise<Proverb | null> {
  const row = await prisma.proverb.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId! } });
  if (!row) res.status(404).json({ error: 'Proverbe introuvable' });
  return row;
}

inspirationRouter.put('/proverbs/:id', async (req, res) => {
  if (!guardAll(req, res)) return;
  const existing = await loadProverb(req, res);
  if (!existing) return;
  const parsed = proverbSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const clash = await prisma.proverb.findUnique({ where: { organizationId_text: { organizationId: req.orgId!, text: parsed.data.text } } });
  if (clash && clash.id !== existing.id) {
    res.status(409).json({ error: 'Ce proverbe existe déjà', fields: { text: 'Ce proverbe existe déjà' } });
    return;
  }
  const row = await prisma.proverb.update({ where: { id: existing.id }, data: parsed.data });
  await audit(req, 'UPDATE', 'Proverb', row.id, { text: row.text.slice(0, 80), active: row.active });
  notifyPlayers();
  res.json(toProverbDto(row));
});

inspirationRouter.delete('/proverbs/:id', async (req, res) => {
  if (!guardAll(req, res)) return;
  const existing = await loadProverb(req, res);
  if (!existing) return;
  await prisma.proverb.delete({ where: { id: existing.id } });
  await audit(req, 'DELETE', 'Proverb', existing.id, { text: existing.text.slice(0, 80) });
  notifyPlayers();
  res.status(204).end();
});

/** Activer / désactiver plusieurs proverbes à la fois. */
inspirationRouter.post('/proverbs/bulk-enabled', async (req, res) => {
  if (!guardAll(req, res)) return;
  const parsed = bulkEnabledSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Sélection invalide', fields: fieldErrors(parsed.error) });
    return;
  }
  const { ids, enabled } = parsed.data;
  const rows = await prisma.proverb.findMany({ where: { id: { in: ids }, organizationId: req.orgId! }, select: { id: true, active: true } });
  const changed = rows.filter((r) => r.active !== enabled).map((r) => r.id);
  if (changed.length) {
    await prisma.proverb.updateMany({ where: { id: { in: changed } }, data: { active: enabled } });
    await audit(req, enabled ? 'ACTIVATE' : 'DEACTIVATE', 'Proverb', null, { count: changed.length });
    notifyPlayers();
  }
  const body: BulkEnabledResult = { updated: rows.length, skipped: ids.length - rows.length };
  res.json(body);
});

inspirationRouter.post('/proverbs/delete-source', async (req, res) => {
  if (!guardAll(req, res)) return;
  const source = (req.body as { source?: unknown } | undefined)?.source;
  if (typeof source !== 'string' || !PROVERB_SOURCES.includes(source as ProverbSource)) {
    res.status(400).json({ error: 'Provenance inconnue' });
    return;
  }
  const { count } = await prisma.proverb.deleteMany({ where: { organizationId: req.orgId!, source } });
  await audit(req, 'DELETE', 'Proverb', null, { source, count });
  notifyPlayers();
  res.json({ deleted: count });
});

/** Ajoute des proverbes en ignorant ceux qui existent déjà (même texte). */
async function addProverbs(
  orgId: string,
  rows: Array<{ text: string; author: string; language: string }>,
  source: ProverbSource,
  userId: string | null,
): Promise<ProverbImportResult> {
  const result: ProverbImportResult = { added: 0, duplicates: 0, invalid: 0 };
  const seen = new Set<string>();
  for (const r of rows) {
    const parsed = proverbSchema.safeParse({ text: r.text, author: r.author, language: r.language, active: true });
    if (!parsed.success) {
      result.invalid++;
      continue;
    }
    const { text, author, language } = parsed.data;
    if (seen.has(text) || (await prisma.proverb.findUnique({ where: { organizationId_text: { organizationId: orgId, text } } }))) {
      result.duplicates++;
      continue;
    }
    seen.add(text);
    await prisma.proverb.create({ data: { organizationId: orgId, text, author, language, source, createdById: userId } });
    result.added++;
  }
  return result;
}

// Canevas Excel ------------------------------------------------------------------------------
const TEMPLATE_HEADERS = ['Proverbe', 'Auteur (qui l’a dit)', 'Langue (fr, ar, en)'];

inspirationRouter.get('/proverbs/template', async (req, res) => {
  if (!guardAll(req, res)) return;
  const book = new ExcelJS.Workbook();
  book.creator = 'Baladna ClickCast';
  const sheet = book.addWorksheet('Proverbes', { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = [
    { header: TEMPLATE_HEADERS[0], key: 'text', width: 80 },
    { header: TEMPLATE_HEADERS[1], key: 'author', width: 30 },
    { header: TEMPLATE_HEADERS[2], key: 'language', width: 20 },
  ];
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF97262C' } };
  sheet.addRows([
    { text: 'L’union fait la force.', author: 'Proverbe', language: 'fr' },
    { text: 'من جدّ وجد، ومن زرع حصد.', author: 'مثل عربي', language: 'ar' },
    { text: 'Many hands make light work.', author: 'English proverb', language: 'en' },
  ]);
  for (let row = 2; row <= 500; row++) {
    sheet.getCell(`C${row}`).dataValidation = {
      type: 'list',
      allowBlank: true,
      formulae: ['"fr,ar,en"'],
      showErrorMessage: true,
      error: 'Choisissez fr, ar ou en',
    };
  }
  const help = book.addWorksheet('Mode d’emploi');
  help.getColumn(1).width = 110;
  [
    'Canevas d’import des proverbes – Baladna ClickCast',
    '',
    '1. Remplissez la feuille « Proverbes » : une ligne par proverbe (les 3 lignes d’exemple peuvent être remplacées).',
    '2. Colonne A : le proverbe (300 caractères maximum).',
    '3. Colonne B : qui l’a dit (ex. Voltaire, Proverbe arabe…) ; peut rester vide.',
    '4. Colonne C : la langue du proverbe : fr (français), ar (arabe) ou en (anglais).',
    '5. Enregistrez le fichier, puis importez-le dans le Back-office : Proverbes et idées → Proverbes → Importer un fichier Excel.',
    '',
    'Les proverbes déjà présents (même texte) sont ignorés : vous pouvez réimporter le même fichier sans créer de doublons.',
  ].forEach((line, i) => {
    const cell = help.getCell(`A${i + 1}`);
    cell.value = line;
    if (i === 0) cell.font = { bold: true, size: 14 };
  });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="canevas-proverbes.xlsx"');
  res.send(Buffer.from(await book.xlsx.writeBuffer()));
});

const excelUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

/** Texte d'une cellule Excel (texte riche, formule, nombre…). */
function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') {
    if ('richText' in value) return value.richText.map((r) => r.text).join('');
    if ('result' in value) return String(value.result ?? '');
    if ('text' in value) return String(value.text);
    return '';
  }
  return String(value);
}

inspirationRouter.post('/proverbs/import', excelUpload.single('file'), async (req, res) => {
  if (!guardAll(req, res)) return;
  if (!req.file) {
    res.status(400).json({ error: 'Choisissez un fichier Excel (.xlsx)' });
    return;
  }
  const book = new ExcelJS.Workbook();
  try {
    await book.xlsx.load(req.file.buffer as unknown as ArrayBuffer);
  } catch {
    res.status(400).json({ error: 'Fichier illisible : utilisez le canevas Excel (.xlsx)' });
    return;
  }
  const sheet = book.getWorksheet('Proverbes') ?? book.worksheets[0];
  if (!sheet) {
    res.status(400).json({ error: 'Fichier illisible : utilisez le canevas Excel (.xlsx)' });
    return;
  }
  const rows: Array<{ text: string; author: string; language: string }> = [];
  sheet.eachRow((row, index) => {
    if (index === 1) return; // en-têtes
    const text = cellText(row.getCell(1).value).trim();
    if (!text) return;
    rows.push({ text, author: cellText(row.getCell(2).value).trim(), language: cellText(row.getCell(3).value).trim().toLowerCase() || 'fr' });
  });
  if (rows.length > 5000) {
    res.status(400).json({ error: 'Fichier trop grand : 5000 proverbes maximum par import' });
    return;
  }
  const result = await addProverbs(req.orgId!, rows, 'EXCEL', req.user!.id);
  await audit(req, 'IMPORT', 'Proverb', null, { file: req.file.originalname, ...result });
  if (result.added) notifyPlayers();
  res.json(result);
});

inspirationRouter.post('/proverbs/library', async (req, res) => {
  if (!guardAll(req, res)) return;
  const languages = Array.isArray((req.body as { languages?: unknown } | undefined)?.languages)
    ? ((req.body as { languages: unknown[] }).languages.filter((l) => LANGUAGES.includes(l as Language)) as Language[])
    : [...LANGUAGES];
  const result = await addProverbs(req.orgId!, PROVERB_LIBRARY.filter((p) => languages.includes(p.language)), 'LIBRARY', req.user!.id);
  await audit(req, 'IMPORT', 'Proverb', null, { source: 'LIBRARY', ...result });
  if (result.added) notifyPlayers();
  res.json(result);
});

// Citations en ligne (ZenQuotes, en anglais) -------------------------------------------------
/** Récupère des citations en ligne pour une entité. Lève une erreur si le service ne répond pas. */
export async function syncOnlineProverbs(orgId: string, userId: string | null = null): Promise<ProverbImportResult> {
  const response = await fetch(`${config.PROVERBS_ONLINE_API_URL}/quotes`, {
    headers: { Accept: 'application/json', 'User-Agent': 'BaladnaClickCast/1.0' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const list = (await response.json()) as Array<{ q?: string; a?: string }>;
  if (!Array.isArray(list)) throw new Error('réponse inattendue');
  const rows = list
    // Le service renvoie un message d'erreur sous forme de citation en cas de trop de demandes.
    .filter((x) => x.q && x.a && !/zenquotes/i.test(x.a) && !/too many requests/i.test(x.q))
    .map((x) => ({ text: x.q!.trim(), author: x.a!.trim(), language: 'en' }));
  const result = await addProverbs(orgId, rows, 'ONLINE', userId);
  await prisma.inspirationSettings.update({ where: { organizationId: orgId }, data: { lastOnlineSyncAt: new Date() } });
  if (result.added) notifyPlayers();
  return result;
}

let lastManualSync = 0;
inspirationRouter.post('/proverbs/sync', async (req, res) => {
  if (!guardAll(req, res)) return;
  // Le service gratuit limite à 5 demandes par 30 secondes.
  if (Date.now() - lastManualSync < 30_000) {
    res.status(429).json({ error: 'Une synchronisation vient d’être faite : réessayez dans 30 secondes' });
    return;
  }
  lastManualSync = Date.now();
  await settingsOf(req.orgId!);
  try {
    const result = await syncOnlineProverbs(req.orgId!, req.user!.id);
    await audit(req, 'IMPORT', 'Proverb', null, { source: 'ONLINE', ...result });
    res.json(result);
  } catch (err) {
    console.warn('[proverbes] synchronisation en ligne impossible :', (err as Error).message);
    res.status(502).json({ error: 'Service de citations en ligne injoignable : réessayez plus tard' });
  }
});

/** Synchronisation quotidienne (à l'heure de la vérification du calendrier) des entités qui l'ont activée. */
export function scheduleProverbSync() {
  const runAll = async () => {
    const orgs = await prisma.inspirationSettings.findMany({ where: { onlineSyncEnabled: true } });
    for (const s of orgs) {
      try {
        const r = await syncOnlineProverbs(s.organizationId);
        console.log(`[proverbes] ${s.organizationId} : ${r.added} citation(s) ajoutée(s)`);
      } catch (err) {
        console.warn(`[proverbes] ${s.organizationId} : synchronisation impossible :`, (err as Error).message);
      }
      await new Promise((r) => setTimeout(r, 7000)); // limite du service gratuit
    }
  };
  const scheduleNext = () => {
    const now = new Date();
    const next = new Date(now);
    next.setHours(config.CALENDAR_SYNC_HOUR, 15, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    setTimeout(() => void runAll().finally(scheduleNext), next.getTime() - now.getTime()).unref();
  };
  scheduleNext();
}

// --- Idées du jour ------------------------------------------------------------------------
const toIdeaDto = (req: Request, i: DailyIdea): DailyIdeaDto => ({
  id: i.id,
  text: i.text,
  employeeName: i.employeeName,
  department: i.department,
  language: toLanguage(i.language),
  active: i.active,
  startAt: iso(i.startAt),
  endAt: iso(i.endAt),
  places: parsePlaces(i.places),
  canEdit: coversPlaces(req, parsePlaces(i.places)),
  createdAt: i.createdAt.toISOString(),
});
const toDate = (v: string | null) => (v ? new Date(v) : null);

inspirationRouter.get('/ideas', async (req, res) => {
  if (!guard(req, res)) return;
  const rows = await prisma.dailyIdea.findMany({ where: { organizationId: req.orgId! }, orderBy: { createdAt: 'desc' } });
  // Un RH limité à certains lieux ne voit que les idées qui les concernent.
  res.json(rows.filter((i) => req.access!.overlapsPlaces('inspiration.manage', req.orgId!, parsePlaces(i.places))).map((i) => toIdeaDto(req, i)));
});

inspirationRouter.post('/ideas', async (req, res) => {
  if (!guard(req, res)) return;
  const parsed = dailyIdeaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const d = parsed.data;
  const problem = await ideaPlacesProblem(req, d.places);
  if (problem) return void problem(res);
  const row = await prisma.dailyIdea.create({
    data: { ...d, places: serializePlaces(d.places), startAt: toDate(d.startAt), endAt: toDate(d.endAt), organizationId: req.orgId!, createdById: req.user!.id },
  });
  await audit(req, 'CREATE', 'DailyIdea', row.id, { text: row.text.slice(0, 80), employee: row.employeeName });
  notifyPlayers();
  res.status(201).json(toIdeaDto(req, row));
});

async function loadIdea(req: Request, res: Response): Promise<DailyIdea | null> {
  const row = await prisma.dailyIdea.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId! } });
  if (!row) {
    res.status(404).json({ error: 'Idée introuvable' });
    return null;
  }
  if (!coversPlaces(req, parsePlaces(row.places))) {
    forbidden(res, 'Cette idée concerne des lieux hors de votre périmètre');
    return null;
  }
  return row;
}

/** Lieux d'une idée : existants et dans le périmètre de l'utilisateur. Renvoie une réponse d'erreur ou null. */
async function ideaPlacesProblem(req: Request, places: PlaceSet): Promise<((res: Response) => void) | null> {
  const problem = await targetProblem({ organizationId: req.orgId!, ...places, organizationIds: [] });
  if (problem) return (res) => res.status(400).json({ error: problem });
  if (!coversPlaces(req, places)) {
    return (res) =>
      forbidden(res, isEmptyPlaces(places) ? 'Choisissez les lieux de votre périmètre (vous ne gérez pas toute l’entité)' : 'Un lieu choisi est hors de votre périmètre');
  }
  return null;
}

inspirationRouter.put('/ideas/:id', async (req, res) => {
  if (!guard(req, res)) return;
  const existing = await loadIdea(req, res);
  if (!existing) return;
  const parsed = dailyIdeaSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const d = parsed.data;
  const problem = await ideaPlacesProblem(req, d.places);
  if (problem) return void problem(res);
  const row = await prisma.dailyIdea.update({
    where: { id: existing.id },
    data: { ...d, places: serializePlaces(d.places), startAt: toDate(d.startAt), endAt: toDate(d.endAt) },
  });
  await audit(req, 'UPDATE', 'DailyIdea', row.id, { text: row.text.slice(0, 80), active: row.active });
  notifyPlayers();
  res.json(toIdeaDto(req, row));
});

/** Activer / désactiver plusieurs idées à la fois (seulement celles de son périmètre). */
inspirationRouter.post('/ideas/bulk-enabled', async (req, res) => {
  if (!guard(req, res)) return;
  const parsed = bulkEnabledSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Sélection invalide', fields: fieldErrors(parsed.error) });
    return;
  }
  const { ids, enabled } = parsed.data;
  const rows = await prisma.dailyIdea.findMany({ where: { id: { in: ids }, organizationId: req.orgId! } });
  const allowed = rows.filter((i) => coversPlaces(req, parsePlaces(i.places)));
  const changed = allowed.filter((i) => i.active !== enabled);
  if (changed.length) {
    await prisma.dailyIdea.updateMany({ where: { id: { in: changed.map((i) => i.id) } }, data: { active: enabled } });
    for (const i of changed) await audit(req, enabled ? 'ACTIVATE' : 'DEACTIVATE', 'DailyIdea', i.id, { text: i.text.slice(0, 80) });
    notifyPlayers();
  }
  const body: BulkEnabledResult = { updated: allowed.length, skipped: ids.length - allowed.length };
  res.json(body);
});

inspirationRouter.delete('/ideas/:id', async (req, res) => {
  if (!guard(req, res)) return;
  const existing = await loadIdea(req, res);
  if (!existing) return;
  await prisma.dailyIdea.delete({ where: { id: existing.id } });
  await audit(req, 'DELETE', 'DailyIdea', existing.id, { text: existing.text.slice(0, 80) });
  notifyPlayers();
  res.status(204).end();
});
