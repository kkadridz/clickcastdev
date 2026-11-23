/**
 * Construction du "paquet" de contenu d'un écran.
 *
 * Le paquet contient les contenus validés en cours ou qui démarrent dans les
 * 7 prochains jours (l'écran choisit lui-même quoi afficher selon l'heure,
 * ce qui lui permet de continuer à fonctionner hors ligne), le bandeau et
 * l'alerte urgente en cours.
 *
 * Ciblage : un contenu "tous les écrans" va partout ; sinon seulement aux
 * écrans des zones choisies. Un écran sans zone ne reçoit que les contenus
 * "tous les écrans".
 */
import type { AlertLevel, Language, PlayerAlert, PlayerSnapshot } from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { toPlayerContent } from '../contents/mapper';
import { getSafety } from '../safety/routes';

const LOOKAHEAD_DAYS = 7;
const iso = (d: Date | null) => (d ? d.toISOString() : null);

export interface SnapshotOptions {
  /** Zone de l'écran ; null = écran sans zone ; 'ALL' = toutes les zones (prévisualisation). */
  zoneId: string | null | 'ALL';
  /** Prévisualisation : inclure aussi les contenus en attente de validation. */
  includePending?: boolean;
  /** Planning de veille de l'écran (le sien, sinon celui de sa zone) ; null = toujours allumé. */
  sleepScheduleId?: string | null;
}

/** Planning de veille effectif d'un écran : le sien, sinon celui de sa zone. */
export async function effectiveScheduleId(screen: { sleepScheduleId: string | null; zoneId: string | null }) {
  if (screen.sleepScheduleId) return screen.sleepScheduleId;
  if (!screen.zoneId) return null;
  return (await prisma.zone.findUnique({ where: { id: screen.zoneId }, select: { sleepScheduleId: true } }))?.sleepScheduleId ?? null;
}

/** Alerte urgente en cours (au format envoyé aux écrans). */
export async function activeAlert(): Promise<PlayerAlert | null> {
  const a = await prisma.emergencyAlert.findFirst({ where: { clearedAt: null }, orderBy: { activatedAt: 'desc' } });
  return a ? { id: a.id, level: a.level as AlertLevel, title: a.title, message: a.message, activatedAt: a.activatedAt.toISOString() } : null;
}

export async function buildSnapshot({ zoneId, includePending = false, sleepScheduleId = null }: SnapshotOptions): Promise<PlayerSnapshot> {
  const now = new Date();
  const horizon = new Date(now.getTime() + LOOKAHEAD_DAYS * 24 * 3600 * 1000);

  const contentTarget: Prisma.ContentWhereInput =
    zoneId === 'ALL' ? {} : zoneId ? { OR: [{ targetAll: true }, { zones: { some: { zoneId } } }] } : { targetAll: true };
  const tickerTarget: Prisma.TickerMessageWhereInput =
    zoneId === 'ALL' ? {} : zoneId ? { OR: [{ targetAll: true }, { zones: { some: { zoneId } } }] } : { targetAll: true };

  const [contents, ticker, alert, safety, rules] = await Promise.all([
    prisma.content.findMany({
      where: {
        status: includePending ? { in: ['APPROVED', 'PENDING'] } : 'APPROVED',
        startAt: { lte: horizon },
        AND: [
          { OR: [{ endAt: null }, { endAt: { gte: now } }] },
          // Vidéos : seulement une fois la compression terminée.
          { OR: [{ kind: 'ANNOUNCEMENT' }, { kind: 'VIDEO', video: { status: 'READY' } }] },
          contentTarget,
        ],
      },
      include: { persons: { orderBy: { sortOrder: 'asc' } } },
      orderBy: [{ priority: 'desc' }, { startAt: 'asc' }],
    }),
    prisma.tickerMessage.findMany({
      where: {
        active: true,
        AND: [
          { OR: [{ startAt: null }, { startAt: { lte: horizon } }] },
          { OR: [{ endAt: null }, { endAt: { gte: now } }] },
          tickerTarget,
        ],
      },
      orderBy: { sortOrder: 'asc' },
    }),
    activeAlert(),
    getSafety(),
    sleepScheduleId
      ? prisma.sleepRule.findMany({ where: { scheduleId: sleepScheduleId }, orderBy: [{ dayOfWeek: 'asc' }, { onTime: 'asc' }] })
      : Promise.resolve(null),
  ]);

  return {
    generatedAt: now.toISOString(),
    contents: contents.map(toPlayerContent),
    ticker: ticker.map((t) => ({
      id: t.id,
      text: t.text,
      language: t.language as Language,
      startAt: iso(t.startAt),
      endAt: iso(t.endAt),
    })),
    alert,
    safety: safety.visible ? { lastAccidentAt: safety.lastAccidentAt.toISOString(), recordDays: safety.recordDays } : null,
    sleep: rules && rules.length ? rules.map((r) => ({ dayOfWeek: r.dayOfWeek, onTime: r.onTime, offTime: r.offTime })) : null,
  };
}
