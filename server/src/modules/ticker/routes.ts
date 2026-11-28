/**
 * Bandeau défilant (back-office), dans l'entité courante.
 *
 *  GET    /api/ticker            liste (messages de l'entité + messages de groupe qui la visent)
 *  POST   /api/ticker            ajout (en fin de liste)
 *  PUT    /api/ticker/order      nouvel ordre { ids: [...] } (messages de l'entité)
 *  POST   /api/ticker/bulk-enabled  activer / désactiver plusieurs messages { ids, enabled }
 *  GET    /api/ticker/settings   bandeau activé ou non pour toute l'entité
 *  PUT    /api/ticker/settings   activer / désactiver complètement le bandeau { enabled }
 *  PUT    /api/ticker/:id        modification (texte, langue, activation, dates, ciblage)
 *  DELETE /api/ticker/:id        suppression
 *
 * Droits : ticker.view pour voir, ticker.manage pour modifier — sur toutes les
 * zones visées par le message (un utilisateur limité à certaines zones ne gère
 * que les messages de ses zones). Pas de circuit de validation : les messages
 * sont diffusés dès l'enregistrement.
 */
import { Router, type Request, type Response } from 'express';
import {
  bulkEnabledSchema,
  fieldErrors,
  tickerInputSchema,
  tickerOrderSchema,
  tickerSettingsSchema,
  type Access,
  type BulkEnabledResult,
  type Language,
  type TickerMessageDto,
  type TickerSettingsDto,
} from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { forbidden, requireOrg, requirePermission } from '../access/access';
import { normalizeTarget, targetOf, targetProblem, targetRows, visibleInOrg } from '../access/targeting';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

const include = {
  createdBy: { select: { id: true, name: true } },
  areas: { select: { areaId: true } },
  zones: { select: { zoneId: true } },
  locations: { select: { locationId: true } },
  organizations: { select: { organizationId: true } },
} satisfies Prisma.TickerMessageInclude;
type Row = Prisma.TickerMessageGetPayload<{ include: typeof include }>;

const toDto = (t: Row, access: Access): TickerMessageDto => ({
  id: t.id,
  text: t.text,
  language: t.language as Language,
  active: t.active,
  sortOrder: t.sortOrder,
  startAt: t.startAt?.toISOString() ?? null,
  endAt: t.endAt?.toISOString() ?? null,
  ...targetOf(t),
  createdBy: t.createdBy,
  updatedAt: t.updatedAt.toISOString(),
  can: { edit: access.canActOn('ticker.manage', targetOf(t)) },
});

const toDate = (v: string | null) => (v ? new Date(v) : null);

export const tickerRouter = Router();
tickerRouter.use(requireAuth, requireOrg, requirePermission('ticker.view', 'ticker.manage'));

async function list(req: Request) {
  const rows = await prisma.tickerMessage.findMany({
    where: visibleInOrg(req.orgId!),
    include,
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
  });
  const access = req.access!;
  return rows.filter((t) => access.canSee('ticker.view', req.orgId!, targetOf(t)) || access.canSee('ticker.manage', req.orgId!, targetOf(t))).map((t) => toDto(t, access));
}

/** Lit le formulaire et vérifie les droits sur le ciblage ; null si refusé (réponse envoyée). */
async function prepare(req: Request, res: Response, ownerOrgId: string) {
  const parsed = tickerInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return null;
  }
  const target = normalizeTarget(ownerOrgId, parsed.data);
  if (!req.access!.canActOn('ticker.manage', target)) {
    forbidden(res, 'Vous n’avez pas les droits sur les écrans choisis');
    return null;
  }
  const problem = await targetProblem(target);
  if (problem) {
    res.status(400).json({ error: problem });
    return null;
  }
  return { d: parsed.data, target };
}

async function loadEditable(req: Request, res: Response) {
  const existing = await prisma.tickerMessage.findFirst({ where: { id: String(req.params.id), ...visibleInOrg(req.orgId!) }, include });
  if (!existing) {
    res.status(404).json({ error: 'Message introuvable' });
    return null;
  }
  if (!req.access!.canActOn('ticker.manage', targetOf(existing))) {
    forbidden(res);
    return null;
  }
  return existing;
}

tickerRouter.get('/', async (req, res) => {
  res.json(await list(req));
});

tickerRouter.post('/', async (req, res) => {
  const prepared = await prepare(req, res, req.orgId!);
  if (!prepared) return;
  const { d, target } = prepared;
  const last = await prisma.tickerMessage.aggregate({ where: { organizationId: req.orgId! }, _max: { sortOrder: true } });
  const created = await prisma.tickerMessage.create({
    data: {
      organizationId: target.organizationId,
      text: d.text,
      language: d.language,
      active: d.active,
      startAt: toDate(d.startAt),
      endAt: toDate(d.endAt),
      targetMode: target.targetMode,
      ...targetRows(target),
      sortOrder: (last._max.sortOrder ?? -1) + 1,
      createdById: req.user!.id,
    },
    include,
  });
  await audit(req, 'CREATE', 'TickerMessage', created.id, { text: created.text });
  notifyPlayers();
  res.status(201).json(toDto(created, req.access!));
});

// Placée avant "/:id" pour ne pas être confondue avec un identifiant.
tickerRouter.put('/order', async (req, res) => {
  const parsed = tickerOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Ordre invalide' });
    return;
  }
  // Seuls les messages de l'entité que l'utilisateur peut gérer sont réordonnés.
  const own = await prisma.tickerMessage.findMany({ where: { id: { in: parsed.data.ids }, organizationId: req.orgId! }, include });
  const allowed = new Set(own.filter((t) => req.access!.canActOn('ticker.manage', targetOf(t))).map((t) => t.id));
  await prisma.$transaction(
    parsed.data.ids.filter((id) => allowed.has(id)).map((id, index) => prisma.tickerMessage.update({ where: { id }, data: { sortOrder: index } })),
  );
  await audit(req, 'REORDER', 'TickerMessage', null, { count: allowed.size });
  notifyPlayers();
  res.json(await list(req));
});

// --- Bandeau complet (toute l'entité) ------------------------------------------------
async function tickerSettings(req: Request): Promise<TickerSettingsDto> {
  const org = await prisma.organization.findUnique({ where: { id: req.orgId! }, select: { tickerEnabled: true } });
  return { enabled: org?.tickerEnabled ?? true, canManage: req.access!.canWholeOrg('ticker.toggleAll', req.orgId!) };
}

tickerRouter.get('/settings', async (req, res) => {
  res.json(await tickerSettings(req));
});

/** Activer / désactiver complètement le bandeau sur tous les écrans de l'entité (messages conservés). */
tickerRouter.put('/settings', async (req, res) => {
  if (!req.access!.canWholeOrg('ticker.toggleAll', req.orgId!)) {
    return forbidden(res, 'Il faut le privilège « Activer / désactiver tout le bandeau » sur toute l’entité');
  }
  const parsed = tickerSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Réglage invalide' });
    return;
  }
  await prisma.organization.update({ where: { id: req.orgId! }, data: { tickerEnabled: parsed.data.enabled } });
  await audit(req, parsed.data.enabled ? 'ACTIVATE' : 'DEACTIVATE', 'TickerSettings', req.orgId!, { name: 'Bandeau défilant' });
  notifyPlayers();
  res.json(await tickerSettings(req));
});

/** Activer / désactiver plusieurs messages à la fois (seulement ceux que l'on gère). */
tickerRouter.post('/bulk-enabled', async (req, res) => {
  const parsed = bulkEnabledSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Sélection invalide', fields: fieldErrors(parsed.error) });
    return;
  }
  const { ids, enabled } = parsed.data;
  const rows = await prisma.tickerMessage.findMany({ where: { id: { in: ids }, ...visibleInOrg(req.orgId!) }, include });
  const allowed = rows.filter((t) => req.access!.canActOn('ticker.manage', targetOf(t)));
  const changed = allowed.filter((t) => t.active !== enabled);
  if (changed.length) {
    await prisma.tickerMessage.updateMany({ where: { id: { in: changed.map((t) => t.id) } }, data: { active: enabled } });
    for (const t of changed) {
      await audit(req, enabled ? 'ACTIVATE' : 'DEACTIVATE', 'TickerMessage', t.id, { text: t.text }, undefined, t.organizationId);
    }
    notifyPlayers();
  }
  const body: BulkEnabledResult = { updated: allowed.length, skipped: ids.length - allowed.length };
  res.json(body);
});

tickerRouter.put('/:id', async (req, res) => {
  const existing = await loadEditable(req, res);
  if (!existing) return;
  const prepared = await prepare(req, res, existing.organizationId);
  if (!prepared) return;
  const { d, target } = prepared;
  const [, , updated] = await prisma.$transaction([
    prisma.tickerZone.deleteMany({ where: { tickerMessageId: existing.id } }),
    prisma.tickerOrganization.deleteMany({ where: { tickerMessageId: existing.id } }),
    prisma.tickerMessage.update({
      where: { id: existing.id },
      data: {
        text: d.text,
        language: d.language,
        active: d.active,
        startAt: toDate(d.startAt),
        endAt: toDate(d.endAt),
        targetMode: target.targetMode,
        ...targetRows(target),
      },
      include,
    }),
  ]);
  await audit(
    req,
    existing.active !== updated.active ? (updated.active ? 'ACTIVATE' : 'DEACTIVATE') : 'UPDATE',
    'TickerMessage',
    updated.id,
    { text: updated.text },
    undefined,
    existing.organizationId,
  );
  notifyPlayers();
  res.json(toDto(updated, req.access!));
});

tickerRouter.delete('/:id', async (req, res) => {
  const existing = await loadEditable(req, res);
  if (!existing) return;
  await prisma.tickerMessage.delete({ where: { id: existing.id } });
  await audit(req, 'DELETE', 'TickerMessage', existing.id, { text: existing.text }, undefined, existing.organizationId);
  notifyPlayers();
  res.status(204).end();
});
