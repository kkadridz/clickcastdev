/**
 * Compteurs « X jours sans accident ».
 *
 * Chaque entité a un compteur général ; on peut en ajouter un pour une area,
 * une zone ou un emplacement exact (ex. « Adrar Plot 1 : 130 jours »).
 * Chaque écran affiche le compteur du lieu le plus précis qui le concerne :
 * emplacement exact → zone → area → compteur général de l'entité.
 *
 *  GET    /api/safety                   compteurs visibles (safety.view)
 *  POST   /api/safety                   nouveau compteur pour un lieu (safety.manage sur ce lieu)
 *  PUT    /api/safety/:id               correction : date du dernier accident, record, affichage
 *  POST   /api/safety/:id/accident      déclaration d'un accident aujourd'hui : le compteur repart
 *                                       à 0 et le record est mis à jour si la série était plus longue
 *  DELETE /api/safety/:id               suppression d'un compteur de lieu (pas du compteur général)
 *
 * Droits : le compteur général demande le privilège sur toute l'entité ; un
 * compteur de lieu, le privilège sur ce lieu (un responsable limité à une area
 * gère les compteurs de son area).
 *
 * Le nombre de jours n'est jamais stocké : il est calculé (aussi par les écrans,
 * ce qui fonctionne hors ligne et passe minuit tout seul).
 */
import { Router, type Request, type Response } from 'express';
import { bulkEnabledSchema, daysSince, fieldErrors, safetyCounterCreateSchema, safetySchema, type BulkEnabledResult, type PlaceKind, type PlaceSet, type SafetyDto } from '@baladna/shared';
import type { SafetyCounter } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { forbidden, requireOrg, requirePermission } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

/** Compteur général d'une entité, créé au besoin (départ : aujourd'hui). */
async function entityCounter(organizationId: string): Promise<SafetyCounter> {
  return (
    (await prisma.safetyCounter.findFirst({ where: { organizationId, placeKind: 'ENTITY' } })) ??
    prisma.safetyCounter.create({ data: { organizationId, placeKind: 'ENTITY', lastAccidentAt: new Date(), recordDays: 0 } })
  );
}

/**
 * Compteur à afficher sur un écran situé en « place » (son area, sa zone, son emplacement) :
 * le plus précis qui existe ; 'ALL' (prévisualisation de toute l'entité) : le compteur général.
 */
export async function safetyFor(organizationId: string, place: PlaceSet | 'ALL'): Promise<SafetyCounter> {
  const general = await entityCounter(organizationId);
  if (place === 'ALL') return general;
  // Un compteur de lieu désactivé est ignoré : l'écran passe au niveau au-dessus.
  const counters = await prisma.safetyCounter.findMany({ where: { organizationId, placeKind: { not: 'ENTITY' }, visible: true } });
  const find = (kind: PlaceKind, ids: string[]) => counters.find((c) => c.placeKind === kind && ids.includes(c.placeId ?? ''));
  return find('location', place.locationIds) ?? find('zone', place.zoneIds) ?? find('area', place.areaIds) ?? general;
}

const canManage = (req: Request, c: SafetyCounter) =>
  c.placeKind === 'ENTITY'
    ? req.access!.canWholeOrg('safety.manage', req.orgId!)
    : req.access!.coversPlace('safety.manage', req.orgId!, c.placeKind as PlaceKind, c.placeId ?? '');

const canView = (req: Request, c: SafetyCounter) => {
  if (c.placeKind === 'ENTITY') return true;
  const kind = c.placeKind as PlaceKind;
  const set: PlaceSet = { areaIds: kind === 'area' ? [c.placeId!] : [], zoneIds: kind === 'zone' ? [c.placeId!] : [], locationIds: kind === 'location' ? [c.placeId!] : [] };
  return req.access!.overlapsPlaces('safety.view', req.orgId!, set) || req.access!.overlapsPlaces('safety.manage', req.orgId!, set);
};

const toDto = (req: Request, s: SafetyCounter): SafetyDto => ({
  id: s.id,
  placeKind: s.placeKind as SafetyDto['placeKind'],
  placeId: s.placeId,
  canManage: canManage(req, s),
  lastAccidentAt: s.lastAccidentAt.toISOString(),
  recordDays: s.recordDays,
  visible: s.visible,
  currentDays: daysSince(s.lastAccidentAt.toISOString(), new Date()),
});

/** Le lieu existe bien dans l'entité. */
async function placeExists(orgId: string, kind: PlaceKind, id: string) {
  if (kind === 'area') return (await prisma.area.count({ where: { id, organizationId: orgId } })) > 0;
  if (kind === 'zone') return (await prisma.zone.count({ where: { id, organizationId: orgId } })) > 0;
  return (await prisma.exactLocation.count({ where: { id, zone: { organizationId: orgId } } })) > 0;
}

export const safetyRouter = Router();
safetyRouter.use(requireAuth, requireOrg);

safetyRouter.get('/', requirePermission('safety.view', 'safety.manage'), async (req, res) => {
  await entityCounter(req.orgId!);
  const all = await prisma.safetyCounter.findMany({ where: { organizationId: req.orgId! }, orderBy: [{ placeKind: 'asc' }] });
  // Le compteur général d'abord, puis ceux des lieux.
  all.sort((a, b) => Number(b.placeKind === 'ENTITY') - Number(a.placeKind === 'ENTITY'));
  res.json(all.filter((c) => canView(req, c)).map((c) => toDto(req, c)));
});

safetyRouter.post('/', requirePermission('safety.manage'), async (req, res) => {
  const parsed = safetyCounterCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const { placeKind, placeId } = parsed.data;
  if (!(await placeExists(req.orgId!, placeKind, placeId))) {
    res.status(400).json({ error: 'Lieu introuvable' });
    return;
  }
  if (!req.access!.coversPlace('safety.manage', req.orgId!, placeKind, placeId)) return forbidden(res, 'Ce lieu est hors de votre périmètre');
  if (await prisma.safetyCounter.findFirst({ where: { organizationId: req.orgId!, placeKind, placeId } })) {
    res.status(409).json({ error: 'Ce lieu a déjà son compteur' });
    return;
  }
  const created = await prisma.safetyCounter.create({
    data: { organizationId: req.orgId!, placeKind, placeId, lastAccidentAt: new Date(), recordDays: 0 },
  });
  await audit(req, 'CREATE', 'SafetyCounter', created.id, { placeKind, placeId });
  notifyPlayers();
  res.status(201).json(toDto(req, created));
});

async function load(req: Request, res: Response): Promise<SafetyCounter | null> {
  const c = await prisma.safetyCounter.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId! } });
  if (!c) {
    res.status(404).json({ error: 'Compteur introuvable' });
    return null;
  }
  if (!canManage(req, c)) {
    forbidden(res, 'Ce compteur est hors de votre périmètre');
    return null;
  }
  return c;
}

safetyRouter.put('/:id', requirePermission('safety.manage'), async (req, res) => {
  const parsed = safetySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const before = await load(req, res);
  if (!before) return;
  const updated = await prisma.safetyCounter.update({
    where: { id: before.id },
    data: { ...parsed.data, lastAccidentAt: new Date(parsed.data.lastAccidentAt) },
  });
  await audit(req, 'UPDATE', 'SafetyCounter', before.id, {
    lieu: before.placeKind,
    lastAccidentAt: { from: before.lastAccidentAt.toISOString().slice(0, 10), to: parsed.data.lastAccidentAt.slice(0, 10) },
    recordDays: updated.recordDays,
    visible: updated.visible,
  });
  notifyPlayers();
  res.json(toDto(req, updated));
});

safetyRouter.post('/:id/accident', requirePermission('safety.manage'), async (req, res) => {
  const before = await load(req, res);
  if (!before) return;
  const streak = daysSince(before.lastAccidentAt.toISOString(), new Date());
  const updated = await prisma.safetyCounter.update({
    where: { id: before.id },
    data: { lastAccidentAt: new Date(), recordDays: Math.max(before.recordDays, streak) },
  });
  await audit(req, 'ACCIDENT', 'SafetyCounter', before.id, { lieu: before.placeKind, endedStreakDays: streak, recordDays: updated.recordDays });
  notifyPlayers();
  res.json(toDto(req, updated));
});

/** Activer / désactiver l'affichage d'un ou plusieurs compteurs (seulement ceux que l'on gère). */
safetyRouter.post('/bulk-enabled', requirePermission('safety.manage'), async (req, res) => {
  const parsed = bulkEnabledSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Sélection invalide', fields: fieldErrors(parsed.error) });
    return;
  }
  const { ids, enabled } = parsed.data;
  const rows = await prisma.safetyCounter.findMany({ where: { id: { in: ids }, organizationId: req.orgId! } });
  const allowed = rows.filter((c) => canManage(req, c));
  const changed = allowed.filter((c) => c.visible !== enabled);
  if (changed.length) {
    await prisma.safetyCounter.updateMany({ where: { id: { in: changed.map((c) => c.id) } }, data: { visible: enabled } });
    for (const c of changed) await audit(req, enabled ? 'ACTIVATE' : 'DEACTIVATE', 'SafetyCounter', c.id, { lieu: c.placeKind });
    notifyPlayers();
  }
  const body: BulkEnabledResult = { updated: allowed.length, skipped: ids.length - allowed.length };
  res.json(body);
});

safetyRouter.delete('/:id', requirePermission('safety.manage'), async (req, res) => {
  const c = await load(req, res);
  if (!c) return;
  if (c.placeKind === 'ENTITY') {
    res.status(400).json({ error: 'Le compteur général de l’entité ne peut pas être supprimé (masquez-le si besoin)' });
    return;
  }
  await prisma.safetyCounter.delete({ where: { id: c.id } });
  await audit(req, 'DELETE', 'SafetyCounter', c.id, { lieu: c.placeKind });
  notifyPlayers();
  res.status(204).end();
});
