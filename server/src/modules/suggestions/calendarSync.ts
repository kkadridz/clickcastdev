/**
 * Vérification du calendrier en ligne (suggestions de contenu).
 *
 * Chaque matin (CALENDAR_SYNC_HOUR, heure du serveur) et à la demande (bouton
 * « Vérifier en ligne »), le serveur récupère sur Internet :
 *  - les dates des fêtes islamiques (Ramadan, Aïd…) pour les 13 prochains mois,
 *    sur api.aladhan.com (calendrier officiel saoudien, mis à jour en ligne) ;
 *  - les jours fériés officiels des pays couverts par date.nager.at
 *    (Algérie ; le Qatar n'y figure pas : son calendrier intégré est utilisé).
 *
 * Les dates trouvées sont enregistrées (table CalendarEntry) et remplacent les
 * dates calculées. Sans Internet, rien ne change : le calendrier intégré
 * (shared/src/occasions.ts) continue de fonctionner.
 * Les sources sont configurables dans le fichier .env.
 */
import {
  addMonths,
  CALENDAR_SYNC_ERROR_LABELS,
  hijriOf,
  OCCASIONS,
  todayIn,
  type CalendarSyncDto,
  type CountryCode,
} from '@baladna/shared';
import { config } from '../../config';
import { prisma } from '../../db';

/** Pays dont les jours fériés officiels sont disponibles sur date.nager.at. */
export const HOLIDAY_COUNTRIES: readonly CountryCode[] = ['DZ'];

const REQUEST_TIMEOUT_MS = 15_000;
/** Délai minimal entre deux vérifications demandées par bouton. */
export const MANUAL_MIN_INTERVAL_MS = 60_000;

// Messages (traduits dans le back-office)
const HIJRI_UNREACHABLE = CALENDAR_SYNC_ERROR_LABELS.HIJRI;
const HOLIDAYS_UNREACHABLE = CALENDAR_SYNC_ERROR_LABELS.HOLIDAYS;

let running = false;
export const isCalendarSyncRunning = () => running;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'BaladnaClickCast/1.0' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (res.status === 204) return null; // aucune donnée pour ce pays
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/** « JJ-MM-AAAA » → « AAAA-MM-JJ » (null si invalide). */
function fromDayFirst(v: unknown): string | null {
  const m = typeof v === 'string' ? /^(\d{2})-(\d{2})-(\d{4})$/.exec(v) : null;
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** Fêtes islamiques du calendrier intégré, pour les années de l'Hégire des 13 prochains mois. */
async function syncHijri(today: string): Promise<{ count: number; failed: boolean }> {
  const years = new Set([hijriOf(today)?.year, hijriOf(addMonths(today, 13))?.year].filter((y): y is number => !!y));
  let count = 0;
  let failed = false;
  for (const occasion of OCCASIONS) {
    if (occasion.rule.kind !== 'hijri') continue;
    const { month, day } = occasion.rule;
    for (const year of years) {
      try {
        const pad = (n: number) => String(n).padStart(2, '0');
        const body = (await getJson(`${config.CALENDAR_HIJRI_API_URL}/hToG/${pad(day)}-${pad(month)}-${year}`)) as {
          data?: { gregorian?: { date?: string } };
        } | null;
        const date = fromDayFirst(body?.data?.gregorian?.date);
        if (!date) throw new Error('réponse inattendue');
        const ref = `${occasion.key}:${year}`;
        await prisma.calendarEntry.upsert({
          where: { source_ref: { source: 'hijri', ref } },
          create: { source: 'hijri', ref, date, name: occasion.name.fr },
          update: { date, name: occasion.name.fr, fetchedAt: new Date() },
        });
        count++;
      } catch (err) {
        failed = true;
        console.warn(`[calendrier] ${occasion.key} ${year} :`, (err as Error).message);
      }
    }
  }
  return { count, failed };
}

/** Jours fériés officiels (année en cours et suivante) des pays des entités. */
async function syncHolidays(today: string): Promise<{ count: number; failed: boolean }> {
  const orgs = await prisma.organization.findMany({ where: { active: true }, select: { country: true } });
  const countries = HOLIDAY_COUNTRIES.filter((c) => orgs.some((o) => o.country === c));
  const year = Number(today.slice(0, 4));
  let count = 0;
  let failed = false;
  for (const country of countries) {
    for (const y of [year, year + 1]) {
      try {
        const list = ((await getJson(`${config.CALENDAR_HOLIDAYS_API_URL}/PublicHolidays/${y}/${country}`)) ?? []) as Array<{
          date?: string;
          name?: string;
          localName?: string;
        }>;
        if (!Array.isArray(list)) throw new Error('réponse inattendue');
        const dates: string[] = [];
        for (const h of list) {
          if (!h.date || !/^\d{4}-\d{2}-\d{2}$/.test(h.date)) continue;
          const ref = `${country}:${h.date}`;
          const name = h.name || h.localName || h.date;
          await prisma.calendarEntry.upsert({
            where: { source_ref: { source: 'holiday', ref } },
            create: { source: 'holiday', ref, country, date: h.date, name },
            update: { name, fetchedAt: new Date() },
          });
          dates.push(h.date);
          count++;
        }
        // Jour férié supprimé de la liste officielle : on l'oublie.
        await prisma.calendarEntry.deleteMany({
          where: { source: 'holiday', country, date: { startsWith: `${y}-` }, NOT: { date: { in: dates } } },
        });
      } catch (err) {
        failed = true;
        console.warn(`[calendrier] jours fériés ${country} ${y} :`, (err as Error).message);
      }
    }
  }
  return { count, failed };
}

/**
 * Lance une vérification. Renvoie false si une vérification est déjà en cours.
 * Les erreurs réseau n'interrompent rien : elles sont notées dans le journal.
 */
export async function runCalendarSync(trigger: 'AUTO' | 'MANUAL', userId: string | null = null): Promise<boolean> {
  if (running) return false;
  running = true;
  const run = await prisma.calendarSync.create({ data: { trigger, userId } });
  try {
    const today = todayIn(config.TZ);
    const [hijri, holidays] = [await syncHijri(today), await syncHolidays(today)];
    const errors = [...(hijri.failed ? [HIJRI_UNREACHABLE] : []), ...(holidays.failed ? [HOLIDAYS_UNREACHABLE] : [])];
    await prisma.calendarSync.update({
      where: { id: run.id },
      data: {
        finishedAt: new Date(),
        ok: errors.length === 0,
        message: JSON.stringify({ hijri: hijri.count, holidays: holidays.count, errors }),
      },
    });
    console.log(`[calendrier] vérification ${trigger} : ${hijri.count} fêtes islamiques, ${holidays.count} jours fériés${errors.length ? ` (${errors.join(', ')})` : ''}`);
  } catch (err) {
    await prisma.calendarSync.update({
      where: { id: run.id },
      data: { finishedAt: new Date(), ok: false, message: JSON.stringify({ hijri: 0, holidays: 0, errors: [CALENDAR_SYNC_ERROR_LABELS.FAILED] }) },
    });
    console.error('[calendrier] vérification impossible :', err);
  } finally {
    running = false;
  }
  await pruneCalendarSyncLog().catch(() => undefined);
  return true;
}

/** État de la dernière vérification (pour le back-office). */
export async function calendarSyncStatus(): Promise<CalendarSyncDto> {
  const last = await prisma.calendarSync.findFirst({ where: { finishedAt: { not: null } }, orderBy: { startedAt: 'desc' } });
  let report: { hijri?: number; holidays?: number; errors?: string[] } = {};
  try {
    report = last?.message ? JSON.parse(last.message) : {};
  } catch {
    // ancien format : ignoré
  }
  return {
    lastRunAt: last?.finishedAt?.toISOString() ?? null,
    ok: last ? last.ok : null,
    hijriCount: report.hijri ?? 0,
    holidayCount: report.holidays ?? 0,
    errors: report.errors ?? [],
    autoEnabled: config.CALENDAR_SYNC_ENABLED,
    autoHour: config.CALENDAR_SYNC_HOUR,
    running,
  };
}

/** Dernière vérification demandée (pour limiter les clics répétés). */
export async function lastSyncStartedAt(): Promise<Date | null> {
  return (await prisma.calendarSync.findFirst({ orderBy: { startedAt: 'desc' }, select: { startedAt: true } }))?.startedAt ?? null;
}

/**
 * Vérification automatique chaque matin à CALENDAR_SYNC_HOUR (heure du serveur).
 * Au démarrage, si la dernière vérification réussie date de plus de 24 h, on en lance une.
 */
export function scheduleCalendarSync() {
  if (!config.CALENDAR_SYNC_ENABLED) return;

  const scheduleNext = () => {
    const now = new Date();
    const next = new Date(now);
    next.setHours(config.CALENDAR_SYNC_HOUR, 0, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    const timer = setTimeout(() => {
      void runCalendarSync('AUTO').finally(scheduleNext);
    }, next.getTime() - now.getTime());
    timer.unref();
  };
  scheduleNext();

  const startup = setTimeout(async () => {
    const lastOk = await prisma.calendarSync.findFirst({ where: { ok: true }, orderBy: { startedAt: 'desc' } });
    if (!lastOk || Date.now() - lastOk.startedAt.getTime() > 24 * 3600 * 1000) await runCalendarSync('AUTO');
  }, 20_000);
  startup.unref();
}

/** Ne pas garder indéfiniment le journal : 90 derniers jours. */
export async function pruneCalendarSyncLog() {
  await prisma.calendarSync.deleteMany({ where: { startedAt: { lt: new Date(Date.now() - 90 * 24 * 3600 * 1000) } } });
}

