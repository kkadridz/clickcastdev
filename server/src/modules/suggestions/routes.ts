/**
 * Suggestions de contenu : les dates importantes des prochains mois (1 à 12, au choix) pour le
 * pays de l'entité (Ramadan, Aïd, fête de l'Indépendance, journée de la
 * sécurité…), avec une annonce modèle prête à valider.
 *
 *  GET    /api/suggestions               dates à venir (calendrier intégré + dates des RH)
 *  PUT    /api/suggestions/settings      période des suggestions (1 à 12 mois)
 *  POST   /api/suggestions/sync          vérification du calendrier en ligne (aussi chaque matin)
 *  POST   /api/suggestions/decision      suggestion utilisée, ignorée, ou remise dans la liste
 *  GET    /api/suggestions/custom        dates ajoutées par les RH
 *  POST   /api/suggestions/custom        ajout
 *  PUT    /api/suggestions/custom/:id    modification
 *  DELETE /api/suggestions/custom/:id    suppression
 *
 * Accès : personnes qui peuvent créer des annonces dans l'entité courante
 * (announcements.edit ou announcements.publish).
 * Le calendrier intégré est dans shared/src/occasions.ts.
 */
import { Router, type Request } from 'express';
import {
  addDays,
  customOccasionSchema,
  daysBetween,
  fieldErrors,
  isCountryCode,
  LANGUAGES,
  SUGGESTION_MONTHS_MAX,
  SUGGESTION_MONTHS_MIN,
  SUGGESTION_SOON_DAYS,
  suggestionSettingsSchema,
  addMonths,
  hijriOf,
  suggestionDecisionSchema,
  todayIn,
  upcomingOccasions,
  type CountryCode,
  type CustomOccasionDto,
  type Language,
  type SuggestionDto,
  type SuggestionsDto,
  type SuggestionType,
} from '@baladna/shared';
import type { CustomOccasion } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { forbidden, requireOrg } from '../access/access';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';
import { calendarSyncStatus, HOLIDAY_COUNTRIES, lastSyncStartedAt, MANUAL_MIN_INTERVAL_MS, runCalendarSync } from './calendarSync';

export const suggestionsRouter = Router();
suggestionsRouter.use(requireAuth, requireOrg);

/** Changer la période : personnes qui publient sans validation dans l'entité. */
const canConfigure = (req: Request) => req.access!.can('announcements.publish', req.orgId!);

const canUse = (req: Request) => req.access!.can('announcements.edit', req.orgId!) || req.access!.can('announcements.publish', req.orgId!);

const toCustomDto = (c: CustomOccasion): CustomOccasionDto => ({
  id: c.id,
  name: c.name,
  date: c.date,
  yearly: c.yearly,
  type: c.type as SuggestionType,
  daysOff: c.daysOff,
  language: (LANGUAGES.includes(c.language as Language) ? c.language : 'fr') as Language,
  title: c.title,
  body: c.body,
});

/** Prochaine date d'une date des RH dans la période [from ; to] (ou null). */
function nextCustomDate(c: CustomOccasion, from: string, to: string): string | null {
  if (!c.yearly) return c.date >= from && c.date <= to ? c.date : null;
  const monthDay = c.date.slice(5);
  for (const year of [Number(from.slice(0, 4)), Number(from.slice(0, 4)) + 1]) {
    const date = `${year}-${monthDay}`;
    if (date >= from && date <= to) return date;
  }
  return null;
}

/** Textes d'un jour férié trouvé en ligne mais absent du calendrier intégré. */
const onlineHolidayTexts = (name: string) => ({
  fr: { title: `Jour férié : ${name}`, body: 'Journée chômée et payée. Bonne fête à toutes et à tous !' },
  ar: { title: `عطلة رسمية: ${name}`, body: 'يوم عطلة مدفوع الأجر. عيد سعيد للجميع!' },
  en: { title: `Public holiday: ${name}`, body: 'Paid public holiday. Happy holiday to everyone!' },
});

/**
 * Suggestions de l'entité pour la période choisie (1 à 12 mois).
 * Les dates vérifiées en ligne (fêtes islamiques, jours fériés officiels)
 * remplacent les dates calculées ; un jour férié officiel absent du calendrier
 * intégré est proposé lui aussi.
 */
export async function buildSuggestions(orgId: string) {
  const org = await prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
  const country: CountryCode | null = isCountryCode(org.country) ? org.country : null;
  const months = Math.min(SUGGESTION_MONTHS_MAX, Math.max(SUGGESTION_MONTHS_MIN, org.suggestionMonths));
  const today = todayIn(org.timezone);
  const until = addMonths(today, months);
  const inPeriod = (date: string) => date >= today && date <= until;

  const [customs, decisions, online] = await Promise.all([
    prisma.customOccasion.findMany({ where: { organizationId: orgId } }),
    prisma.occasionDecision.findMany({ where: { organizationId: orgId, date: { gte: today } } }),
    prisma.calendarEntry.findMany({
      where: { OR: [{ source: 'hijri' }, ...(country && HOLIDAY_COUNTRIES.includes(country) ? [{ source: 'holiday', country }] : [])] },
    }),
  ]);
  const decisionOf = (key: string, date: string) => decisions.find((d) => d.occasionKey === key && d.date === date);
  const hijriOnline = new Map(online.filter((e) => e.source === 'hijri').map((e) => [e.ref, e.date]));
  const holidays = online.filter((e) => e.source === 'holiday');

  // Calcul avec 3 jours de marge : une date vérifiée en ligne peut décaler d'un jour ou deux.
  const from = addDays(today, -3);
  const occurrences = upcomingOccasions(country, from, daysBetween(from, until) + 3);

  const items: SuggestionDto[] = [];
  for (const { occasion, date: computed, daysOff, approximate } of occurrences) {
    let date = computed;
    let verified = false;
    if (occasion.rule.kind === 'hijri') {
      const year = hijriOf(computed)?.year;
      const found = year ? hijriOnline.get(`${occasion.key}:${year}`) : undefined;
      if (found) {
        date = found;
        verified = true;
      }
    } else if (holidays.some((h) => h.date === computed)) {
      verified = true; // jour férié confirmé par la liste officielle
    }
    if (!inPeriod(date)) continue;
    items.push({
      key: occasion.key,
      date,
      daysLeft: daysBetween(today, date),
      name: occasion.name,
      custom: false,
      approximate,
      type: daysOff > 0 ? 'DAY_OFF' : occasion.type,
      daysOff,
      showBefore: occasion.showBefore,
      showAfter: occasion.showAfter,
      texts: occasion.text,
      verified,
      online: false,
      status: 'NEW',
      contentId: null,
    });
  }

  // Jours fériés officiels absents du calendrier intégré (nouvelle fête, date déplacée…).
  for (const h of holidays) {
    if (!inPeriod(h.date) || items.some((i) => i.date === h.date && i.daysOff > 0)) continue;
    items.push({
      key: `online:${h.date}`,
      date: h.date,
      daysLeft: daysBetween(today, h.date),
      name: { fr: h.name, ar: h.name, en: h.name },
      custom: false,
      approximate: false,
      type: 'DAY_OFF',
      daysOff: 1,
      showBefore: 3,
      showAfter: 0,
      texts: onlineHolidayTexts(h.name),
      verified: true,
      online: true,
      status: 'NEW',
      contentId: null,
    });
  }

  for (const c of customs) {
    const date = nextCustomDate(c, today, until);
    if (!date) continue;
    const dto = toCustomDto(c);
    items.push({
      key: `custom:${c.id}`,
      date,
      daysLeft: daysBetween(today, date),
      name: { fr: c.name, ar: c.name, en: c.name },
      custom: true,
      approximate: false,
      type: dto.type,
      daysOff: dto.type === 'DAY_OFF' ? c.daysOff : 0,
      showBefore: 3,
      showAfter: 0,
      texts: { [dto.language]: { title: c.title, body: c.body } },
      verified: false,
      online: false,
      status: 'NEW',
      contentId: null,
    });
  }

  for (const item of items) {
    const d = decisionOf(item.key, item.date);
    if (d) {
      item.status = d.status === 'USED' ? 'USED' : 'DISMISSED';
      item.contentId = d.contentId;
    }
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
  return { country, horizonMonths: months, soonDays: SUGGESTION_SOON_DAYS, items };
}

/**
 * Pastille du menu : suggestions à traiter dans les 15 prochains jours
 * (les dates plus lointaines restent visibles dans la page) ; 0 sans droit de création.
 */
export async function newSuggestionsCount(req: Request): Promise<number> {
  if (!canUse(req)) return 0;
  return (await buildSuggestions(req.orgId!)).items.filter((s) => s.status === 'NEW' && s.daysLeft <= SUGGESTION_SOON_DAYS).length;
}

// --- Liste --------------------------------------------------------------------
/** Réponse complète de la page (suggestions + réglages + état de la vérification en ligne). */
async function pageData(req: Request): Promise<SuggestionsDto> {
  return {
    ...(await buildSuggestions(req.orgId!)),
    canConfigure: canConfigure(req),
    sync: await calendarSyncStatus(),
  };
}

suggestionsRouter.get('/', async (req, res) => {
  if (!canUse(req)) return forbidden(res);
  res.json(await pageData(req));
});

// --- Période des suggestions (1 à 12 mois), propre à l'entité -----------------------
suggestionsRouter.put('/settings', async (req, res) => {
  if (!canConfigure(req)) return forbidden(res);
  const parsed = suggestionSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Période invalide (1 à 12 mois)' });
    return;
  }
  await prisma.organization.update({ where: { id: req.orgId! }, data: { suggestionMonths: parsed.data.months } });
  await audit(req, 'UPDATE', 'Organization', req.orgId!, { suggestionMonths: parsed.data.months });
  res.json(await pageData(req));
});

// --- Vérification du calendrier en ligne (bouton) -------------------------------------
suggestionsRouter.post('/sync', async (req, res) => {
  if (!canUse(req)) return forbidden(res);
  const last = await lastSyncStartedAt();
  if (last && Date.now() - last.getTime() < MANUAL_MIN_INTERVAL_MS) {
    res.status(429).json({ error: 'Une vérification vient d’être faite : réessayez dans une minute' });
    return;
  }
  if (!(await runCalendarSync('MANUAL', req.user!.id))) {
    res.status(409).json({ error: 'Une vérification est déjà en cours' });
    return;
  }
  res.json(await pageData(req));
});

// --- Suite donnée à une suggestion --------------------------------------------
suggestionsRouter.post('/decision', async (req, res) => {
  if (!canUse(req)) return forbidden(res);
  const parsed = suggestionDecisionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Demande invalide' });
    return;
  }
  const { key, date, status, contentId } = parsed.data;
  const where = { organizationId_occasionKey_date: { organizationId: req.orgId!, occasionKey: key, date } };
  if (status === null) {
    await prisma.occasionDecision.deleteMany({ where: { organizationId: req.orgId!, occasionKey: key, date } });
  } else {
    await prisma.occasionDecision.upsert({
      where,
      create: { organizationId: req.orgId!, occasionKey: key, date, status, contentId, userId: req.user!.id },
      update: { status, contentId, userId: req.user!.id },
    });
  }
  res.status(204).end();
});

// --- Dates ajoutées par les RH -------------------------------------------------
suggestionsRouter.get('/custom', async (req, res) => {
  if (!canUse(req)) return forbidden(res);
  const rows = await prisma.customOccasion.findMany({ where: { organizationId: req.orgId! }, orderBy: [{ date: 'asc' }] });
  // Dates répétées chaque année : classées par mois et jour.
  rows.sort((a, b) => (a.yearly ? a.date.slice(5) : a.date).localeCompare(b.yearly ? b.date.slice(5) : b.date));
  res.json(rows.map(toCustomDto));
});

suggestionsRouter.post('/custom', async (req, res) => {
  if (!canUse(req)) return forbidden(res);
  const parsed = customOccasionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const row = await prisma.customOccasion.create({ data: { ...parsed.data, organizationId: req.orgId!, createdById: req.user!.id } });
  await audit(req, 'CREATE', 'CustomOccasion', row.id, { name: row.name, date: row.date });
  res.status(201).json(toCustomDto(row));
});

suggestionsRouter.put('/custom/:id', async (req, res) => {
  if (!canUse(req)) return forbidden(res);
  const existing = await prisma.customOccasion.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId! } });
  if (!existing) {
    res.status(404).json({ error: 'Date introuvable' });
    return;
  }
  const parsed = customOccasionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const row = await prisma.customOccasion.update({ where: { id: existing.id }, data: parsed.data });
  await audit(req, 'UPDATE', 'CustomOccasion', row.id, { name: row.name, date: row.date });
  res.json(toCustomDto(row));
});

suggestionsRouter.delete('/custom/:id', async (req, res) => {
  if (!canUse(req)) return forbidden(res);
  const existing = await prisma.customOccasion.findFirst({ where: { id: String(req.params.id), organizationId: req.orgId! } });
  if (!existing) {
    res.status(404).json({ error: 'Date introuvable' });
    return;
  }
  await prisma.$transaction([
    prisma.occasionDecision.deleteMany({ where: { organizationId: req.orgId!, occasionKey: `custom:${existing.id}` } }),
    prisma.customOccasion.delete({ where: { id: existing.id } }),
  ]);
  await audit(req, 'DELETE', 'CustomOccasion', existing.id, { name: existing.name, date: existing.date });
  res.status(204).end();
});
