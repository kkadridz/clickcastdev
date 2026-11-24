/**
 * Lieux de l'entité : Entité → Area → Zone → Emplacement exact.
 *
 *  GET    /api/places              tous les lieux (areas, zones, emplacements) en une fois
 *  POST   /api/areas               création d'une area          (zones.manage sur toute l'entité)
 *  PUT    /api/areas/:id           modification
 *  DELETE /api/areas/:id           suppression (seulement si elle ne contient plus de zone)
 *  POST   /api/locations           création d'un emplacement exact dans une zone
 *  PUT    /api/locations/:id       modification
 *  DELETE /api/locations/:id       suppression (les écrans concernés n'ont plus d'emplacement)
 *
 * Les zones elles-mêmes sont gérées dans routes.ts (/api/zones).
 */
import { Router, type Request, type Response } from 'express';
import { areaSchema, exactLocationSchema, fieldErrors, type AreaDto, type ExactLocationDto, type PlacesDto } from '@baladna/shared';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { requireOrg } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';
import { canManageZones, zoneCount, zoneDto } from './routes';

const activeScreens = { where: { status: 'ACTIVE' } } as const;

async function areaDtos(orgId: string): Promise<AreaDto[]> {
  const rows = await prisma.area.findMany({
    where: { organizationId: orgId },
    include: { zones: { select: { _count: { select: { screens: activeScreens } } } } },
    orderBy: { name: 'asc' },
  });
  return rows.map((a) => ({
    id: a.id,
    organizationId: a.organizationId,
    name: a.name,
    description: a.description,
    zoneCount: a.zones.length,
    screenCount: a.zones.reduce((n, z) => n + z._count.screens, 0),
  }));
}

async function locationDtos(orgId: string): Promise<ExactLocationDto[]> {
  const rows = await prisma.exactLocation.findMany({
    where: { zone: { organizationId: orgId } },
    include: { _count: { select: { screens: activeScreens } } },
    orderBy: { name: 'asc' },
  });
  return rows.map((l) => ({ id: l.id, zoneId: l.zoneId, name: l.name, screenCount: l._count.screens }));
}

export async function placesOf(orgId: string): Promise<PlacesDto> {
  const [areas, zones, locations] = await Promise.all([
    areaDtos(orgId),
    prisma.zone.findMany({ where: { organizationId: orgId }, include: zoneCount, orderBy: { name: 'asc' } }),
    locationDtos(orgId),
  ]);
  return { areas, zones: zones.map(zoneDto), locations };
}

// --- Tous les lieux -----------------------------------------------------------------------
export const placesRouter = Router();
placesRouter.use(requireAuth, requireOrg);
placesRouter.get('/', async (req, res) => {
  res.json(await placesOf(req.orgId!));
});

const invalid = (res: Response, error: Parameters<typeof fieldErrors>[0]) =>
  res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(error) });

// --- Areas --------------------------------------------------------------------------------
export const areasRouter = Router();
areasRouter.use(requireAuth, requireOrg);

areasRouter.post('/', async (req, res) => {
  if (!canManageZones(req, res)) return;
  const parsed = areaSchema.safeParse(req.body);
  if (!parsed.success) return void invalid(res, parsed.error);
  if (await prisma.area.findFirst({ where: { organizationId: req.orgId!, name: parsed.data.name } })) {
    res.status(409).json({ error: 'Cette area existe déjà', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  const area = await prisma.area.create({ data: { ...parsed.data, organizationId: req.orgId! } });
  await audit(req, 'CREATE', 'Area', area.id, { name: area.name });
  res.status(201).json(await placesOf(req.orgId!));
});

async function loadArea(req: Request, res: Response) {
  const area = await prisma.area.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId! } });
  if (!area) res.status(404).json({ error: 'Area introuvable' });
  return area;
}

areasRouter.put('/:id', async (req, res) => {
  if (!canManageZones(req, res)) return;
  const area = await loadArea(req, res);
  if (!area) return;
  const parsed = areaSchema.safeParse(req.body);
  if (!parsed.success) return void invalid(res, parsed.error);
  const clash = await prisma.area.findFirst({ where: { organizationId: req.orgId!, name: parsed.data.name } });
  if (clash && clash.id !== area.id) {
    res.status(409).json({ error: 'Cette area existe déjà', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  await prisma.area.update({ where: { id: area.id }, data: parsed.data });
  await audit(req, 'UPDATE', 'Area', area.id, { name: parsed.data.name });
  res.json(await placesOf(req.orgId!));
});

areasRouter.delete('/:id', async (req, res) => {
  if (!canManageZones(req, res)) return;
  const area = await loadArea(req, res);
  if (!area) return;
  if (await prisma.zone.count({ where: { areaId: area.id } })) {
    res.status(409).json({ error: 'Cette area contient encore des zones : déplacez-les ou supprimez-les d’abord' });
    return;
  }
  await prisma.area.delete({ where: { id: area.id } });
  await audit(req, 'DELETE', 'Area', area.id, { name: area.name });
  notifyPlayers();
  res.json(await placesOf(req.orgId!));
});

// --- Emplacements exacts -----------------------------------------------------------------
export const locationsRouter = Router();
locationsRouter.use(requireAuth, requireOrg);

async function zoneOfOrg(req: Request, zoneId: string) {
  return prisma.zone.findFirst({ where: { id: zoneId, organizationId: req.orgId! } });
}

locationsRouter.post('/', async (req, res) => {
  if (!canManageZones(req, res)) return;
  const parsed = exactLocationSchema.safeParse(req.body);
  if (!parsed.success) return void invalid(res, parsed.error);
  if (!(await zoneOfOrg(req, parsed.data.zoneId))) {
    res.status(400).json({ error: 'Zone introuvable' });
    return;
  }
  if (await prisma.exactLocation.findFirst({ where: { zoneId: parsed.data.zoneId, name: parsed.data.name } })) {
    res.status(409).json({ error: 'Cet emplacement existe déjà dans cette zone', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  const location = await prisma.exactLocation.create({ data: parsed.data });
  await audit(req, 'CREATE', 'ExactLocation', location.id, { name: location.name });
  res.status(201).json(await placesOf(req.orgId!));
});

async function loadLocation(req: Request, res: Response) {
  const location = await prisma.exactLocation.findFirst({ where: { id: String(req.params.id), zone: { organizationId: req.orgId! } } });
  if (!location) res.status(404).json({ error: 'Emplacement introuvable' });
  return location;
}

locationsRouter.put('/:id', async (req, res) => {
  if (!canManageZones(req, res)) return;
  const location = await loadLocation(req, res);
  if (!location) return;
  const parsed = exactLocationSchema.safeParse(req.body);
  if (!parsed.success) return void invalid(res, parsed.error);
  if (!(await zoneOfOrg(req, parsed.data.zoneId))) {
    res.status(400).json({ error: 'Zone introuvable' });
    return;
  }
  const clash = await prisma.exactLocation.findFirst({ where: { zoneId: parsed.data.zoneId, name: parsed.data.name } });
  if (clash && clash.id !== location.id) {
    res.status(409).json({ error: 'Cet emplacement existe déjà dans cette zone', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  await prisma.$transaction([
    prisma.exactLocation.update({ where: { id: location.id }, data: parsed.data }),
    // Emplacement déplacé dans une autre zone : ses écrans suivent.
    ...(parsed.data.zoneId !== location.zoneId
      ? [prisma.screen.updateMany({ where: { locationId: location.id }, data: { zoneId: parsed.data.zoneId } })]
      : []),
  ]);
  await audit(req, 'UPDATE', 'ExactLocation', location.id, { name: parsed.data.name });
  notifyPlayers();
  res.json(await placesOf(req.orgId!));
});

locationsRouter.delete('/:id', async (req, res) => {
  if (!canManageZones(req, res)) return;
  const location = await loadLocation(req, res);
  if (!location) return;
  await prisma.exactLocation.delete({ where: { id: location.id } });
  await audit(req, 'DELETE', 'ExactLocation', location.id, { name: location.name });
  notifyPlayers();
  res.json(await placesOf(req.orgId!));
});
