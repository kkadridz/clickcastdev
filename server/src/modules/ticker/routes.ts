/**
 * Bandeau défilant (back-office).
 *
 *  GET    /api/ticker            liste, dans l'ordre d'affichage
 *  POST   /api/ticker            ajout (en fin de liste)
 *  PUT    /api/ticker/order      nouvel ordre { ids: [...] }
 *  PUT    /api/ticker/:id        modification (texte, langue, activation, dates)
 *  DELETE /api/ticker/:id        suppression
 *
 * Les messages courts du bandeau ne passent pas par le circuit de validation
 * (contrairement aux annonces) : ils sont diffusés dès l'enregistrement.
 * Chaque changement prévient les écrans en temps réel.
 */
import { Router } from 'express';
import { fieldErrors, tickerInputSchema, tickerOrderSchema, type Language, type TickerMessageDto } from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

const include = {
  createdBy: { select: { id: true, name: true } },
  zones: { select: { zoneId: true } },
} satisfies Prisma.TickerMessageInclude;
type Row = Prisma.TickerMessageGetPayload<{ include: typeof include }>;

const toDto = (t: Row): TickerMessageDto => ({
  id: t.id,
  text: t.text,
  language: t.language as Language,
  active: t.active,
  sortOrder: t.sortOrder,
  startAt: t.startAt?.toISOString() ?? null,
  endAt: t.endAt?.toISOString() ?? null,
  targetAll: t.targetAll,
  zoneIds: t.zones.map((z) => z.zoneId),
  createdBy: t.createdBy,
  updatedAt: t.updatedAt.toISOString(),
});

const toDate = (v: string | null) => (v ? new Date(v) : null);

/** Zones ciblées (aucune si "tous les écrans") ; null si une zone n'existe pas. */
async function zoneRows(d: { targetAll: boolean; zoneIds: string[] }) {
  if (d.targetAll) return [];
  const ids = [...new Set(d.zoneIds)];
  if ((await prisma.zone.count({ where: { id: { in: ids } } })) !== ids.length) return null;
  return ids.map((zoneId) => ({ zoneId }));
}

export const tickerRouter = Router();
tickerRouter.use(requireAuth);

tickerRouter.get('/', async (_req, res) => {
  const rows = await prisma.tickerMessage.findMany({ include, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
  res.json(rows.map(toDto));
});

tickerRouter.post('/', async (req, res) => {
  const parsed = tickerInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const d = parsed.data;
  const zones = await zoneRows(d);
  if (!zones) {
    res.status(400).json({ error: 'Une zone choisie n’existe plus', fields: { zoneIds: 'Zone introuvable' } });
    return;
  }
  const last = await prisma.tickerMessage.aggregate({ _max: { sortOrder: true } });
  const created = await prisma.tickerMessage.create({
    data: {
      text: d.text,
      language: d.language,
      active: d.active,
      startAt: toDate(d.startAt),
      endAt: toDate(d.endAt),
      targetAll: d.targetAll,
      zones: { create: zones },
      sortOrder: (last._max.sortOrder ?? -1) + 1,
      createdById: req.user!.id,
    },
    include,
  });
  await audit(req, 'CREATE', 'TickerMessage', created.id, { text: created.text });
  notifyPlayers();
  res.status(201).json(toDto(created));
});

// Placée avant "/:id" pour ne pas être confondue avec un identifiant.
tickerRouter.put('/order', async (req, res) => {
  const parsed = tickerOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Ordre invalide' });
    return;
  }
  await prisma.$transaction(
    parsed.data.ids.map((id, index) => prisma.tickerMessage.updateMany({ where: { id }, data: { sortOrder: index } })),
  );
  await audit(req, 'REORDER', 'TickerMessage', null, { count: parsed.data.ids.length });
  notifyPlayers();
  const rows = await prisma.tickerMessage.findMany({ include, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
  res.json(rows.map(toDto));
});

tickerRouter.put('/:id', async (req, res) => {
  const parsed = tickerInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const existing = await prisma.tickerMessage.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    res.status(404).json({ error: 'Message introuvable' });
    return;
  }
  const d = parsed.data;
  const zones = await zoneRows(d);
  if (!zones) {
    res.status(400).json({ error: 'Une zone choisie n’existe plus', fields: { zoneIds: 'Zone introuvable' } });
    return;
  }
  const [, updated] = await prisma.$transaction([
    prisma.tickerZone.deleteMany({ where: { tickerMessageId: existing.id } }),
    prisma.tickerMessage.update({
      where: { id: existing.id },
      data: {
        text: d.text,
        language: d.language,
        active: d.active,
        startAt: toDate(d.startAt),
        endAt: toDate(d.endAt),
        targetAll: d.targetAll,
        zones: { create: zones },
      },
      include,
    }),
  ]);
  await audit(req, existing.active !== updated.active ? (updated.active ? 'ACTIVATE' : 'DEACTIVATE') : 'UPDATE', 'TickerMessage', updated.id, {
    text: updated.text,
  });
  notifyPlayers();
  res.json(toDto(updated));
});

tickerRouter.delete('/:id', async (req, res) => {
  const existing = await prisma.tickerMessage.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    res.status(404).json({ error: 'Message introuvable' });
    return;
  }
  await prisma.tickerMessage.delete({ where: { id: existing.id } });
  await audit(req, 'DELETE', 'TickerMessage', existing.id, { text: existing.text });
  notifyPlayers();
  res.status(204).end();
});
