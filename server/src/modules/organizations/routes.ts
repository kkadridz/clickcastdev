/**
 * Entités (Baladna El Djazair, Baladna Qatar…).
 *
 *  GET    /api/organizations       entités accessibles à l'utilisateur connecté
 *  POST   /api/organizations       création (organizations.manage sur toutes les entités)
 *  PUT    /api/organizations/:id   modification
 *  DELETE /api/organizations/:id   suppression d'une entité vide (sans zone, écran ni contenu)
 */
import { Router } from 'express';
import { fieldErrors, isCountryCode, organizationSchema, type OrganizationDto } from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { forbidden } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

const include = { _count: { select: { zones: true, screens: { where: { status: 'ACTIVE' } }, contents: true } } } satisfies Prisma.OrganizationInclude;
type Row = Prisma.OrganizationGetPayload<{ include: typeof include }>;

const toDto = (o: Row): OrganizationDto => ({
  id: o.id,
  code: o.code,
  name: o.name,
  country: isCountryCode(o.country) ? o.country : null,
  timezone: o.timezone,
  active: o.active,
  zoneCount: o._count.zones,
  screenCount: o._count.screens,
});

export const organizationsRouter = Router();
organizationsRouter.use(requireAuth);

organizationsRouter.get('/', async (req, res) => {
  const orgs = req.access!.organizations();
  const rows = await prisma.organization.findMany({
    where: orgs === 'ALL' ? {} : { id: { in: orgs } },
    include,
    orderBy: { name: 'asc' },
  });
  res.json(rows.map(toDto));
});

organizationsRouter.post('/', async (req, res) => {
  if (!req.access!.canGlobally('organizations.manage')) return forbidden(res);
  const parsed = organizationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const clash = await prisma.organization.findFirst({ where: { OR: [{ code: parsed.data.code }, { name: parsed.data.name }] } });
  if (clash) {
    res.status(409).json({ error: 'Une entité porte déjà ce code ou ce nom' });
    return;
  }
  const org = await prisma.organization.create({ data: parsed.data, include });
  await audit(req, 'CREATE', 'Organization', org.id, { name: org.name, code: org.code }, undefined, org.id);
  res.status(201).json(toDto(org));
});

organizationsRouter.put('/:id', async (req, res) => {
  if (!req.access!.canGlobally('organizations.manage')) return forbidden(res);
  const parsed = organizationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const id = String(req.params.id);
  const clash = await prisma.organization.findFirst({ where: { id: { not: id }, OR: [{ code: parsed.data.code }, { name: parsed.data.name }] } });
  if (clash) {
    res.status(409).json({ error: 'Une entité porte déjà ce code ou ce nom' });
    return;
  }
  const org = await prisma.organization.update({ where: { id }, data: parsed.data, include });
  await audit(req, 'UPDATE', 'Organization', org.id, { name: org.name, active: org.active }, undefined, org.id);
  res.json(toDto(org));
});

organizationsRouter.delete('/:id', async (req, res) => {
  if (!req.access!.canGlobally('organizations.manage')) return forbidden(res);
  const org = await prisma.organization.findUnique({ where: { id: String(req.params.id) }, include });
  if (!org) {
    res.status(404).json({ error: 'Entité introuvable' });
    return;
  }
  if (org._count.zones || org._count.screens || org._count.contents) {
    res.status(400).json({ error: 'Cette entité contient des zones, écrans ou contenus : désactivez-la plutôt' });
    return;
  }
  await prisma.organization.delete({ where: { id: org.id } });
  await audit(req, 'DELETE', 'Organization', org.id, { name: org.name }, undefined, null);
  res.status(204).end();
});
