/**
 * Plannings de mise en veille (Administrateur pour les modifications).
 *
 *  GET    /api/schedules        liste (avec le nombre de zones / écrans qui les utilisent)
 *  POST   /api/schedules        création : nom + plages d'allumage (jour, heure de début, heure de fin)
 *  PUT    /api/schedules/:id    modification
 *  DELETE /api/schedules/:id    suppression (zones et écrans concernés : toujours allumés)
 *
 * Hors des plages d'allumage, l'écran affiche un écran noir (veille). Une
 * alerte urgente le réveille immédiatement. Un planning s'affecte à une zone
 * (tous ses écrans) ou à un écran précis (prioritaire sur celui de sa zone).
 */
import { Router } from 'express';
import { fieldErrors, sleepScheduleSchema, type SleepScheduleDto } from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { audit } from '../audit/audit';
import { requireOrg, requirePermission } from '../access/access';
import { requireAuth } from '../auth/session';

const include = {
  rules: { orderBy: [{ dayOfWeek: 'asc' }, { onTime: 'asc' }] },
  _count: { select: { zones: true, screens: true } },
} satisfies Prisma.SleepScheduleInclude;
type Row = Prisma.SleepScheduleGetPayload<{ include: typeof include }>;

const toDto = (s: Row): SleepScheduleDto => ({
  id: s.id,
  organizationId: s.organizationId,
  name: s.name,
  rules: s.rules.map((r) => ({ dayOfWeek: r.dayOfWeek, onTime: r.onTime, offTime: r.offTime })),
  zoneCount: s._count.zones,
  screenCount: s._count.screens,
});

export const schedulesRouter = Router();
schedulesRouter.use(requireAuth, requireOrg);

// Liste : utile à tous ceux qui gèrent écrans, zones ou plannings de l'entité.
schedulesRouter.get('/', requirePermission('schedules.manage', 'screens.manage', 'zones.manage', 'screens.view'), async (req, res) => {
  const rows = await prisma.sleepSchedule.findMany({ where: { organizationId: req.orgId! }, include, orderBy: { name: 'asc' } });
  res.json(rows.map(toDto));
});

schedulesRouter.post('/', requirePermission('schedules.manage'), async (req, res) => {
  const parsed = sleepScheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  if (await prisma.sleepSchedule.findFirst({ where: { organizationId: req.orgId!, name: parsed.data.name } })) {
    res.status(409).json({ error: 'Ce nom de planning existe déjà', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  const created = await prisma.sleepSchedule.create({
    data: { organizationId: req.orgId!, name: parsed.data.name, rules: { create: parsed.data.rules } },
    include,
  });
  await audit(req, 'CREATE', 'SleepSchedule', created.id, { name: created.name, rules: parsed.data.rules.length });
  res.status(201).json(toDto(created));
});

schedulesRouter.put('/:id', requirePermission('schedules.manage'), async (req, res) => {
  const parsed = sleepScheduleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const id = String(req.params.id);
  const clash = await prisma.sleepSchedule.findFirst({ where: { organizationId: req.orgId!, name: parsed.data.name } });
  if (clash && clash.id !== id) {
    res.status(409).json({ error: 'Ce nom de planning existe déjà', fields: { name: 'Nom déjà utilisé' } });
    return;
  }
  if (!(await prisma.sleepSchedule.findFirst({ where: { id, organizationId: req.orgId! } }))) {
    res.status(404).json({ error: 'Planning introuvable' });
    return;
  }
  const [, updated] = await prisma.$transaction([
    prisma.sleepRule.deleteMany({ where: { scheduleId: id } }),
    prisma.sleepSchedule.update({
      where: { id },
      data: { name: parsed.data.name, rules: { create: parsed.data.rules } },
      include,
    }),
  ]);
  await audit(req, 'UPDATE', 'SleepSchedule', id, { name: updated.name, rules: parsed.data.rules.length });
  notifyPlayers();
  res.json(toDto(updated));
});

schedulesRouter.delete('/:id', requirePermission('schedules.manage'), async (req, res) => {
  const existing = await prisma.sleepSchedule.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId! } });
  if (!existing) {
    res.status(404).json({ error: 'Planning introuvable' });
    return;
  }
  await prisma.sleepSchedule.delete({ where: { id: existing.id } });
  await audit(req, 'DELETE', 'SleepSchedule', existing.id, { name: existing.name });
  notifyPlayers();
  res.status(204).end();
});
