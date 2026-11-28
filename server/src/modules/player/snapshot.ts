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
import {
  LANGUAGES,
  parsePlaces,
  placesMatchScreen,
  NOMINATION_REASONS,
  type Language,
  type NominationReason,
  type PlayerAlert,
  type PlayerEmployeeOfMonth,
  type PlayerInspiration,
  type PlayerSnapshot,
} from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { toPlayerAlert } from '../alerts/routes';
import { placesMatch } from '../access/targeting';
import { mediaUrl, toPlayerContent } from '../contents/mapper';
import { safetyFor } from '../safety/routes';

const LOOKAHEAD_DAYS = 7;
/** Proverbes envoyés à chaque écran (tirés au hasard parmi les actifs). */
const PROVERBS_PER_SNAPSHOT = 80;

const asLanguage = (v: string): Language => (LANGUAGES.includes(v as Language) ? (v as Language) : 'fr');

/**
 * Proverbes et idées du jour pour un écran, selon les réglages de l'entité (null si rien à afficher) :
 * proverbes seulement sur les lieux choisis pour eux, idées selon les lieux de chacune.
 */
async function inspirationFor(orgId: string, now: Date, place: ScreenPlace | 'ALL'): Promise<PlayerInspiration | null> {
  const s = await prisma.inspirationSettings.findUnique({ where: { organizationId: orgId } });
  if (!s || (!s.proverbsEnabled && !s.ideasEnabled)) return null;
  const proverbsHere = s.proverbsEnabled && placesMatchScreen(parsePlaces(s.proverbPlaces), place);
  const [proverbIds, allIdeas] = await Promise.all([
    proverbsHere ? prisma.proverb.findMany({ where: { organizationId: orgId, active: true }, select: { id: true } }) : Promise.resolve([]),
    s.ideasEnabled
      ? prisma.dailyIdea.findMany({
          where: {
            organizationId: orgId,
            active: true,
            AND: [{ OR: [{ startAt: null }, { startAt: { lte: now } }] }, { OR: [{ endAt: null }, { endAt: { gte: now } }] }],
          },
          orderBy: { createdAt: 'desc' },
        })
      : Promise.resolve([]),
  ]);
  const ideas = allIdeas.filter((i) => placesMatchScreen(parsePlaces(i.places), place));
  // Tirage au hasard : chaque écran voit des proverbes variés.
  const picked = proverbIds
    .map((p) => p.id)
    .sort(() => Math.random() - 0.5)
    .slice(0, PROVERBS_PER_SNAPSHOT);
  const proverbs = picked.length ? await prisma.proverb.findMany({ where: { id: { in: picked } } }) : [];
  if (proverbs.length === 0 && ideas.length === 0) return null;
  return {
    everyNContents: s.everyNContents,
    proverbsInRow: s.proverbsEnabled ? s.proverbsInRow : 0,
    ideasInRow: s.ideasEnabled ? s.ideasInRow : 0,
    durationSec: s.durationSec,
    proverbs: proverbs
      .sort(() => Math.random() - 0.5)
      .map((p) => ({ id: p.id, text: p.text, author: p.author, language: asLanguage(p.language), online: p.source === 'ONLINE' })),
    ideas: ideas.map((i) => ({ id: i.id, text: i.text, employeeName: i.employeeName, department: i.department, language: asLanguage(i.language) })),
    ideaEmail: s.ideaEmail,
    qrImageUrl: mediaUrl(s.qrImageId),
  };
}

/** Lauréats « employé du mois » à afficher en ce moment sur cet écran (selon leurs lieux d'affichage). */
async function employeesOfMonthFor(orgId: string, now: Date, place: ScreenPlace | 'ALL'): Promise<PlayerEmployeeOfMonth[]> {
  const rows = await prisma.employeeNomination.findMany({
    where: { organizationId: orgId, status: 'SELECTED', displayEnabled: true, displayFrom: { lte: now }, displayUntil: { gte: now } },
    orderBy: [{ month: 'desc' }, { decidedAt: 'asc' }],
  });
  return rows.filter((r) => placesMatchScreen(parsePlaces(r.displayPlaces), place)).map((r) => ({
    id: r.id,
    month: r.month,
    fullName: r.fullName,
    jobTitle: r.jobTitle,
    department: r.department,
    photoUrl: mediaUrl(r.photoId),
    reason: (NOMINATION_REASONS.includes(r.reason as NominationReason) ? r.reason : 'OTHER') as NominationReason,
    details: r.details,
  }));
}
const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** Lieu d'un écran (ou d'une prévisualisation) : area, zone et emplacement exact ; listes vides = aucun lieu. */
export interface ScreenPlace {
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
}

/** Lieu d'un écran : sa zone, l'area de cette zone et son emplacement exact. */
export async function placeOfScreen(screen: { zoneId: string | null; locationId: string | null }): Promise<ScreenPlace> {
  const zone = screen.zoneId ? await prisma.zone.findUnique({ where: { id: screen.zoneId }, select: { areaId: true } }) : null;
  return {
    areaIds: zone ? [zone.areaId] : [],
    zoneIds: screen.zoneId ? [screen.zoneId] : [],
    locationIds: screen.locationId ? [screen.locationId] : [],
  };
}

export interface SnapshotOptions {
  organizationId: string;
  /** Lieu de l'écran ; 'ALL' = tous les lieux (prévisualisation de toute l'entité). */
  place: ScreenPlace | 'ALL';
  /** Prévisualisation : inclure aussi les contenus en attente de validation. */
  includePending?: boolean;
  /** Planning de veille de l'écran (le sien, sinon celui de sa zone) ; null = toujours allumé. */
  sleepScheduleId?: string | null;
  /** Écran précis : les contenus retirés de cet écran (exceptions au ciblage) ne sont pas envoyés. */
  screenId?: string | null;
}

/** Planning de veille effectif d'un écran : le sien, sinon celui de sa zone. */
export async function effectiveScheduleId(screen: { sleepScheduleId: string | null; zoneId: string | null }) {
  if (screen.sleepScheduleId) return screen.sleepScheduleId;
  if (!screen.zoneId) return null;
  return (await prisma.zone.findUnique({ where: { id: screen.zoneId }, select: { sleepScheduleId: true } }))?.sleepScheduleId ?? null;
}

/**
 * Condition « diffusé sur cet écran » (contenus et bandeau ont la même structure de ciblage) :
 * toute l'entité, ou « certains lieux » visant l'area, la zone ou l'emplacement exact de l'écran.
 */
export function targeting(orgId: string, place: ScreenPlace | 'ALL') {
  const own: Array<Record<string, unknown>> =
    place === 'ALL'
      ? [{ organizationId: orgId }]
      : [
          { organizationId: orgId, targetMode: 'ENTITY' },
          ...placesMatch(place.areaIds, place.zoneIds, place.locationIds).map((m) => ({ organizationId: orgId, targetMode: 'ZONES', ...m })),
          { organizationId: orgId, targetMode: 'GROUP' },
        ];
  return { OR: [...own, { targetMode: 'GROUP', organizations: { some: { organizationId: orgId } } }] };
}

/** Alerte urgente en cours pour cet écran (la plus récente) : toute l'entité ou un de ses lieux. */
export async function activeAlertFor(orgId: string, place: ScreenPlace | 'ALL'): Promise<PlayerAlert | null> {
  const zoneFilter: Prisma.EmergencyAlertWhereInput =
    place === 'ALL'
      ? {}
      : {
          OR: [
            { areas: { none: {} }, zones: { none: {} }, locations: { none: {} } },
            ...placesMatch(place.areaIds, place.zoneIds, place.locationIds),
          ],
        };
  const a = await prisma.emergencyAlert.findFirst({
    where: { organizationId: orgId, status: 'ACTIVE', ...zoneFilter },
    orderBy: { activatedAt: 'desc' },
  });
  return a ? toPlayerAlert(a) : null;
}

export async function buildSnapshot({ organizationId, place, includePending = false, sleepScheduleId = null, screenId = null }: SnapshotOptions): Promise<PlayerSnapshot> {
  const now = new Date();
  const horizon = new Date(now.getTime() + LOOKAHEAD_DAYS * 24 * 3600 * 1000);
  const target = targeting(organizationId, place);

  const [contents, ticker, alert, safety, rules] = await Promise.all([
    prisma.content.findMany({
      where: {
        status: includePending ? { in: ['APPROVED', 'PENDING'] } : 'APPROVED',
        // Affichage désactivé par les RH : retiré des écrans.
        enabled: true,
        // Retiré de cet écran précis depuis « Écrans et zones ».
        ...(screenId && { screenExclusions: { none: { screenId } } }),
        startAt: { lte: horizon },
        AND: [
          { OR: [{ endAt: null }, { endAt: { gte: now } }] },
          // Vidéos et présentations : seulement une fois le traitement terminé.
          { OR: [{ kind: 'ANNOUNCEMENT' }, { kind: 'VIDEO', video: { status: 'READY' } }, { kind: 'DOCUMENT', document: { status: 'READY' } }] },
          target as Prisma.ContentWhereInput,
        ],
      },
      include: { persons: { orderBy: { sortOrder: 'asc' } }, document: { select: { pageCount: true } } },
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
    activeAlertFor(organizationId, place),
    safetyFor(organizationId, place),
    sleepScheduleId
      ? prisma.sleepRule.findMany({ where: { scheduleId: sleepScheduleId }, orderBy: [{ dayOfWeek: 'asc' }, { onTime: 'asc' }] })
      : Promise.resolve(null),
  ]);

  const [inspiration, employeesOfMonth, org] = await Promise.all([
    inspirationFor(organizationId, now, place),
    employeesOfMonthFor(organizationId, now, place),
    prisma.organization.findUnique({ where: { id: organizationId }, select: { tickerEnabled: true } }),
  ]);
  // Bandeau désactivé pour toute l'entité : il disparaît des écrans.
  const tickerEnabled = org?.tickerEnabled ?? true;

  return {
    generatedAt: now.toISOString(),
    inspiration,
    employeesOfMonth,
    contents: contents.map(toPlayerContent),
    tickerEnabled,
    ticker: (tickerEnabled ? ticker : [])
      .sort((a, b) => Number(a.organizationId !== organizationId) - Number(b.organizationId !== organizationId))
      .map((t) => ({ id: t.id, text: t.text, language: t.language as Language, startAt: iso(t.startAt), endAt: iso(t.endAt) })),
    alert,
    safety: safety.visible ? { lastAccidentAt: safety.lastAccidentAt.toISOString(), recordDays: safety.recordDays } : null,
    sleep: rules && rules.length ? rules.map((r) => ({ dayOfWeek: r.dayOfWeek, onTime: r.onTime, offTime: r.offTime })) : null,
  };
}
