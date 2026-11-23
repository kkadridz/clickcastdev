/**
 * Construction du "paquet" de contenu d'un écran.
 *
 * Le paquet contient les contenus validés en cours ou qui démarrent dans les
 * 7 prochains jours (l'écran choisit lui-même quoi afficher selon l'heure,
 * ce qui lui permet de continuer à fonctionner hors ligne), le bandeau,
 * l'alerte urgente en cours, le compteur sécurité et le planning de veille.
 *
 * Ciblage, pour un écran d'une entité E dans une zone Z :
 *  - contenus de E « toute l'entité » ;
 *  - contenus de E visant la zone Z ;
 *  - messages de groupe visant E (quelle que soit l'entité qui les a créés).
 * Un écran sans zone ne reçoit pas les contenus ciblés « certaines zones ».
 */
import type { Language, PlayerAlert, PlayerSnapshot } from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { toPlayerAlert } from '../alerts/routes';
import { toPlayerContent } from '../contents/mapper';
import { getSafety } from '../safety/routes';

const LOOKAHEAD_DAYS = 7;
const iso = (d: Date | null) => (d ? d.toISOString() : null);

export interface SnapshotOptions {
  organizationId: string;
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

/** Condition « diffusé sur cet écran » (contenus et bandeau ont la même structure de ciblage). */
function targeting(orgId: string, zoneId: string | null | 'ALL') {
  const own: Array<Record<string, unknown>> =
    zoneId === 'ALL'
      ? [{ organizationId: orgId }]
      : [
          { organizationId: orgId, targetMode: 'ENTITY' },
          ...(zoneId ? [{ organizationId: orgId, targetMode: 'ZONES', zones: { some: { zoneId } } }] : []),
          { organizationId: orgId, targetMode: 'GROUP' },
        ];
  return { OR: [...own, { targetMode: 'GROUP', organizations: { some: { organizationId: orgId } } }] };
}

/** Alerte urgente en cours pour cet écran (la plus récente). */
export async function activeAlertFor(orgId: string, zoneId: string | null | 'ALL'): Promise<PlayerAlert | null> {
  const zoneFilter: Prisma.EmergencyAlertWhereInput =
    zoneId === 'ALL' ? {} : { OR: [{ zones: { none: {} } }, ...(zoneId ? [{ zones: { some: { zoneId } } }] : [])] };
  const a = await prisma.emergencyAlert.findFirst({
    where: { organizationId: orgId, status: 'ACTIVE', ...zoneFilter },
    orderBy: { activatedAt: 'desc' },
  });
  return a ? toPlayerAlert(a) : null;
}

export async function buildSnapshot({ organizationId, zoneId, includePending = false, sleepScheduleId = null }: SnapshotOptions): Promise<PlayerSnapshot> {
  const now = new Date();
  const horizon = new Date(now.getTime() + LOOKAHEAD_DAYS * 24 * 3600 * 1000);
  const target = targeting(organizationId, zoneId);

  const [contents, ticker, alert, safety, rules] = await Promise.all([
    prisma.content.findMany({
      where: {
        status: includePending ? { in: ['APPROVED', 'PENDING'] } : 'APPROVED',
        startAt: { lte: horizon },
        AND: [
          { OR: [{ endAt: null }, { endAt: { gte: now } }] },
          // Vidéos : seulement une fois la compression terminée.
          { OR: [{ kind: 'ANNOUNCEMENT' }, { kind: 'VIDEO', video: { status: 'READY' } }] },
          target as Prisma.ContentWhereInput,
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
          target as Prisma.TickerMessageWhereInput,
        ],
      },
      // Les messages de l'entité d'abord (dans leur ordre), puis les messages de groupe.
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    }),
    activeAlertFor(organizationId, zoneId),
    getSafety(organizationId),
    sleepScheduleId
      ? prisma.sleepRule.findMany({ where: { scheduleId: sleepScheduleId }, orderBy: [{ dayOfWeek: 'asc' }, { onTime: 'asc' }] })
      : Promise.resolve(null),
  ]);

  return {
    generatedAt: now.toISOString(),
    contents: contents.map(toPlayerContent),
    ticker: ticker
      .sort((a, b) => Number(a.organizationId !== organizationId) - Number(b.organizationId !== organizationId))
      .map((t) => ({ id: t.id, text: t.text, language: t.language as Language, startAt: iso(t.startAt), endAt: iso(t.endAt) })),
    alert,
    safety: safety.visible ? { lastAccidentAt: safety.lastAccidentAt.toISOString(), recordDays: safety.recordDays } : null,
    sleep: rules && rules.length ? rules.map((r) => ({ dayOfWeek: r.dayOfWeek, onTime: r.onTime, offTime: r.offTime })) : null,
  };
}
