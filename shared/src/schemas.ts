/**
 * Règles de validation (Zod) partagées : le formulaire du back-office et le
 * serveur appliquent exactement les mêmes contrôles.
 */
import { z } from 'zod';
import {
  ADVANCE_MODES,
  DISPLAY_MODES,
  MAX_PAGE_SEC,
  MIN_PAGE_SEC,
  ALERT_LEVELS,
  ALERT_SOUNDS,
  ANNOUNCEMENT_TYPES,
  BODY_MAX,
  CONGRATS_CATEGORIES,
  FLAVORS,
  LANGUAGES,
  MAX_DETAIL_ROWS,
  NOMINATION_REASONS,
  OCCASION_KINDS,
  PERSON_TYPES,
  PPE_ITEMS,
  PROFILE_BODY_MAX,
  SOLIDARITY_KINDS,
  VISIT_KINDS,
  WELCOME_LAYOUTS,
  type AnnouncementType,
} from './constants';
import { COUNTRY_CODES, SUGGESTION_MONTHS_MAX, SUGGESTION_MONTHS_MIN } from './occasions';
import { TARGET_MODES } from './permissions';

/** Texte facultatif : les chaînes vides deviennent null. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max} caractères maximum`)
    .nullish()
    .transform((v) => (v ? v : null));

const isoDate = z.iso.datetime({ message: 'Date invalide' });
const optionalDate = isoDate.nullish().transform((v) => v ?? null);
const optionalId = z.string().min(1).nullish().transform((v) => v ?? null);

// ---------------------------------------------------------------------
// Ciblage : toute l'entité, certaines zones, ou plusieurs entités (message de groupe)
// ---------------------------------------------------------------------
const targetingShape = {
  targetMode: z.enum(TARGET_MODES).default('ENTITY'),
  /** Mode « certains lieux » : areas, zones et/ou emplacements exacts */
  areaIds: z.array(z.string().min(1)).max(100).default([]),
  zoneIds: z.array(z.string().min(1)).max(100).default([]),
  locationIds: z.array(z.string().min(1)).max(200).default([]),
  /** Message de groupe : autres entités visées */
  organizationIds: z.array(z.string().min(1)).max(50).default([]),
};
function checkTargeting(
  v: { targetMode: string; areaIds: string[]; zoneIds: string[]; locationIds: string[]; organizationIds: string[] },
  ctx: z.RefinementCtx,
) {
  if (v.targetMode === 'ZONES' && v.areaIds.length + v.zoneIds.length + v.locationIds.length === 0)
    ctx.addIssue({ code: 'custom', path: ['zoneIds'], message: 'Choisissez au moins une area, une zone ou un emplacement' });
  if (v.targetMode === 'GROUP' && v.organizationIds.length === 0)
    ctx.addIssue({ code: 'custom', path: ['organizationIds'], message: 'Choisissez au moins une autre entité' });
}

// ---------------------------------------------------------------------
// Connexion
// ---------------------------------------------------------------------
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Adresse e-mail invalide'),
  password: z.string().min(1, 'Mot de passe obligatoire').max(200),
});
export type LoginInput = z.infer<typeof loginSchema>;

// ---------------------------------------------------------------------
// Annonces
// ---------------------------------------------------------------------
export const MAX_PERSONS = 8;

export const personInputSchema = z.object({
  fullName: z.string().trim().min(1, 'Nom obligatoire').max(80, '80 caractères maximum'),
  photoId: optionalId,
  jobTitle: optionalText(80),
  newJobTitle: optionalText(80),
  department: optionalText(60),
  arrivalDate: optionalDate,
  message: optionalText(160),
});
export type PersonInput = z.input<typeof personInputSchema>;

// ---------------------------------------------------------------------
// Champs propres aux nouveaux types d'annonce (sécurité, menu, chiffres clés…).
// Ils sont rangés ensemble dans un seul champ « details » (JSON) en base.
// ---------------------------------------------------------------------
const nullableEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.enum(values).nullish().transform((v) => v ?? null);

/** Une ligne « libellé → texte » (jour du menu, ligne de bus, horaire…). */
export const detailRowSchema = z.object({
  label: z.string().trim().max(60, '60 caractères maximum').default(''),
  value: z.string().trim().max(240, '240 caractères maximum').default(''),
});
export type DetailRow = z.output<typeof detailRowSchema>;

export const announcementDetailsSchema = z.object({
  /** Consigne de sécurité : équipements obligatoires */
  ppe: z.array(z.enum(PPE_ITEMS)).max(PPE_ITEMS.length).default([]),
  /** Visite ou audit */
  visitKind: nullableEnum(VISIT_KINDS),
  visitors: optionalText(160),
  /** Record d'équipe */
  team: optionalText(80),
  achievement: optionalText(80),
  /** Nouveau produit : nom et saveur (couleurs de la diapositive) */
  productName: optionalText(80),
  flavor: nullableEnum(FLAVORS),
  /** Menu de la cantine, lignes de bus, horaires spéciaux */
  rows: z.array(detailRowSchema).max(MAX_DETAIL_ROWS, `${MAX_DETAIL_ROWS} lignes maximum`).default([]),
  /** Formation */
  trainer: optionalText(80),
  audience: optionalText(120),
  /** Offre d'emploi interne */
  position: optionalText(80),
  department: optionalText(60),
  contact: optionalText(120),
  /** Date utile selon le type : date limite, date de lancement, date d'effet… */
  date: optionalDate,
  /** Départ à la retraite : années de service */
  years: z.number().int().min(0).max(70, '70 ans maximum').nullish().transform((v) => v ?? null),
  /** Fêtes et occasions */
  occasion: nullableEnum(OCCASION_KINDS),
  /** Action solidaire */
  solidarityKind: nullableEnum(SOLIDARITY_KINDS),
  howTo: optionalText(200),
});
export type AnnouncementDetailsInput = z.input<typeof announcementDetailsSchema>;
export type AnnouncementDetails = z.output<typeof announcementDetailsSchema>;

/** Champs « details » utilisés par chaque type (les autres sont ignorés à l'enregistrement). */
export const DETAIL_KEYS: Record<AnnouncementType, Array<keyof AnnouncementDetails>> = {
  NEW_JOINER: [],
  DAY_OFF: [],
  PROMOTION: [],
  IMPORTANT: [],
  CONGRATS: [],
  EVENT: [],
  SAFETY: ['ppe'],
  VISIT: ['visitKind', 'visitors'],
  TEAM_RECORD: ['team', 'achievement'],
  NEW_PRODUCT: ['productName', 'flavor', 'date'],
  CANTEEN_MENU: ['rows'],
  TRAINING: ['trainer', 'audience'],
  JOB_OFFER: ['position', 'department', 'contact', 'date'],
  ADMIN_REMINDER: ['date'],
  COUNTDOWN: [],
  RETIREMENT: ['years'],
  CONDOLENCES: [],
  OCCASION: ['occasion', 'rows'],
  SOLIDARITY: ['solidarityKind', 'howTo'],
};

/** Types qui utilisent la date et l'heure (eventAt) et le lieu (eventLocation) de l'événement. */
export const EVENT_AT_TYPES: readonly AnnouncementType[] = ['EVENT', 'VISIT', 'TRAINING', 'COUNTDOWN', 'SOLIDARITY'];
export const EVENT_LOCATION_TYPES: readonly AnnouncementType[] = ['EVENT', 'VISIT', 'TRAINING', 'SOLIDARITY', 'SAFETY'];

/** Détails vides (toutes les valeurs par défaut). */
export const emptyDetails = (): AnnouncementDetails => announcementDetailsSchema.parse({});

/** Ne garde que les détails utiles au type (le reste reprend sa valeur par défaut). */
export function pickDetails(type: AnnouncementType, details: AnnouncementDetails): AnnouncementDetails {
  const out = emptyDetails() as Record<string, unknown>;
  for (const key of DETAIL_KEYS[type]) out[key] = details[key];
  return out as AnnouncementDetails;
}

/** Lit les détails enregistrés en base (texte JSON) ; valeurs par défaut si absents ou abîmés. */
export function parseDetails(json: string | null | undefined): AnnouncementDetails {
  if (!json) return emptyDetails();
  try {
    const r = announcementDetailsSchema.safeParse(JSON.parse(json));
    return r.success ? r.data : emptyDetails();
  } catch {
    return emptyDetails();
  }
}

/**
 * Action demandée à l'enregistrement :
 *  - DRAFT   : brouillon (non diffusé)
 *  - SUBMIT  : soumis à validation
 *  - PUBLISH : publié directement (Administrateur / Validateur uniquement)
 */
export const SAVE_ACTIONS = ['DRAFT', 'SUBMIT', 'PUBLISH'] as const;
export type SaveAction = (typeof SAVE_ACTIONS)[number];

export const announcementInputSchema = z
  .object({
    type: z.enum(ANNOUNCEMENT_TYPES, { message: 'Type d’annonce invalide' }),
    language: z.enum(LANGUAGES),
    title: z.string().trim().min(1, 'Titre obligatoire').max(120, '120 caractères maximum'),
    // 600 caractères, ou 1800 pour le modèle « portrait et parcours » (vérifié plus bas).
    body: z.string().trim().max(PROFILE_BODY_MAX, `${PROFILE_BODY_MAX} caractères maximum`).default(''),
    /** Modèle de « Bienvenue » (ignoré pour les autres types). */
    layout: z.enum(WELCOME_LAYOUTS).nullish().transform((v) => v ?? null),
    imageId: optionalId,
    startAt: isoDate,
    endAt: optionalDate,
    durationSec: z.number().int().min(5, '5 secondes minimum').max(120, '120 secondes maximum'),
    priority: z.number().int().min(0).max(10, 'Priorité entre 0 et 10'),
    eventAt: optionalDate,
    eventLocation: optionalText(120),
    offFrom: optionalDate,
    offTo: optionalDate,
    congratsCategory: z.enum(CONGRATS_CATEGORIES).nullish().transform((v) => v ?? null),
    persons: z.array(personInputSchema).max(MAX_PERSONS, `${MAX_PERSONS} personnes maximum`).default([]),
    /** Champs propres aux autres types (cf. DETAIL_KEYS) */
    details: announcementDetailsSchema.prefault({}),
    ...targetingShape,
    action: z.enum(SAVE_ACTIONS),
  })
  .superRefine((v, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    checkTargeting(v, ctx);

    if (v.endAt && v.endAt <= v.startAt) issue('endAt', 'La fin doit être après le début');
    const profile = v.type === 'NEW_JOINER' && v.layout === 'PROFILE';
    const d = v.details;
    if (!profile && v.body.length > BODY_MAX) issue('body', `${BODY_MAX} caractères maximum`);

    switch (v.type) {
      case 'NEW_JOINER':
        if (v.persons.length === 0) issue('persons', 'Ajoutez au moins une personne');
        if (v.layout === 'PROFILE' && v.persons.length > 1) issue('persons', 'Une seule personne pour le modèle « Portrait et parcours »');
        break;
      case 'PROMOTION':
        if (v.persons.length !== 1) issue('persons', 'Indiquez la personne promue');
        else if (!v.persons[0]!.newJobTitle) issue('persons.0.newJobTitle', 'Nouveau poste obligatoire');
        break;
      case 'CONGRATS':
        if (!v.congratsCategory) issue('congratsCategory', 'Choisissez une catégorie');
        if (v.persons.length > 1) issue('persons', 'Une seule personne pour des félicitations');
        break;
      case 'DAY_OFF':
        if (!v.offFrom) issue('offFrom', 'Date de début du congé obligatoire');
        if (v.offFrom && v.offTo && v.offTo < v.offFrom) issue('offTo', 'La fin doit être après le début');
        break;
      case 'EVENT':
        if (!v.eventAt) issue('eventAt', 'Date et heure de l’événement obligatoires');
        break;
      case 'VISIT':
        if (!d.visitKind) issue('details.visitKind', 'Choisissez le type de visite');
        if (!v.eventAt) issue('eventAt', 'Date et heure de la visite obligatoires');
        break;
      case 'TEAM_RECORD':
        if (!d.achievement) issue('details.achievement', 'Indiquez la performance réalisée');
        break;
      case 'NEW_PRODUCT':
        if (!d.productName) issue('details.productName', 'Nom du produit obligatoire');
        break;
      case 'CANTEEN_MENU':
        if (!d.rows.some((r) => r.value)) issue('details.rows', 'Ajoutez au moins un plat');
        break;
      case 'TRAINING':
        if (!v.eventAt) issue('eventAt', 'Date et heure de la formation obligatoires');
        break;
      case 'JOB_OFFER':
        if (!d.position) issue('details.position', 'Intitulé du poste obligatoire');
        break;
      case 'COUNTDOWN':
        if (!v.eventAt) issue('eventAt', 'Date visée obligatoire');
        break;
      case 'RETIREMENT':
        if (v.persons.length !== 1) issue('persons', 'Indiquez la personne qui part à la retraite');
        break;
      case 'CONDOLENCES':
        if (v.persons.length > 1) issue('persons', 'Une seule personne');
        break;
      case 'OCCASION':
        if (!d.occasion) issue('details.occasion', 'Choisissez l’occasion');
        break;
      case 'SOLIDARITY':
        if (!d.solidarityKind) issue('details.solidarityKind', 'Choisissez le type d’action');
        break;
    }
  });
export type AnnouncementInput = z.input<typeof announcementInputSchema>;
export type AnnouncementData = z.output<typeof announcementInputSchema>;

// ---------------------------------------------------------------------
// Vidéos (élément de la rotation, même circuit de validation que les annonces)
// ---------------------------------------------------------------------
export const videoInputSchema = z
  .object({
    kind: z.literal('VIDEO'),
    title: z.string().trim().min(1, 'Titre obligatoire').max(120, '120 caractères maximum'),
    language: z.enum(LANGUAGES).default('fr'),
    videoId: z.string().min(1, 'Envoyez une vidéo'),
    startAt: isoDate,
    endAt: optionalDate,
    priority: z.number().int().min(0).max(10, 'Priorité entre 0 et 10'),
    muted: z.boolean().default(true),
    ...targetingShape,
    action: z.enum(SAVE_ACTIONS),
  })
  .superRefine((v, ctx) => {
    checkTargeting(v, ctx);
    if (v.endAt && v.endAt <= v.startAt)
      ctx.addIssue({ code: 'custom', path: ['endAt'], message: 'La fin doit être après le début' });
  });
export type VideoInput = z.input<typeof videoInputSchema>;
export type VideoData = z.output<typeof videoInputSchema>;

// ---------------------------------------------------------------------
// Présentations (PDF / PowerPoint)
// ---------------------------------------------------------------------
export const documentInputSchema = z
  .object({
    kind: z.literal('DOCUMENT'),
    title: z.string().trim().min(1, 'Titre obligatoire').max(120, '120 caractères maximum'),
    language: z.enum(LANGUAGES).default('fr'),
    documentId: z.string().min(1, 'Envoyez un fichier PDF'),
    advanceMode: z.enum(ADVANCE_MODES).default('AUTO'),
    displayMode: z.enum(DISPLAY_MODES).default('ROTATION'),
    pageSec: z
      .number()
      .int('Nombre entier de secondes')
      .min(MIN_PAGE_SEC, `${MIN_PAGE_SEC} secondes minimum`)
      .max(MAX_PAGE_SEC, '60 minutes maximum'),
    startAt: isoDate,
    endAt: optionalDate,
    priority: z.number().int().min(0).max(10, 'Priorité entre 0 et 10'),
    ...targetingShape,
    action: z.enum(SAVE_ACTIONS),
  })
  .superRefine((v, ctx) => {
    checkTargeting(v, ctx);
    if (v.endAt && v.endAt <= v.startAt)
      ctx.addIssue({ code: 'custom', path: ['endAt'], message: 'La fin doit être après le début' });
  });
export type DocumentInput = z.input<typeof documentInputSchema>;
export type DocumentData = z.output<typeof documentInputSchema>;

// ---------------------------------------------------------------------
// Bandeau défilant
// ---------------------------------------------------------------------
export const TICKER_MAX_LENGTH = 200;

export const tickerInputSchema = z
  .object({
    text: z.string().trim().min(1, 'Message obligatoire').max(TICKER_MAX_LENGTH, `${TICKER_MAX_LENGTH} caractères maximum`),
    language: z.enum(LANGUAGES).default('fr'),
    active: z.boolean().default(true),
    startAt: optionalDate,
    endAt: optionalDate,
    ...targetingShape,
  })
  .superRefine((v, ctx) => {
    checkTargeting(v, ctx);
    if (v.startAt && v.endAt && v.endAt <= v.startAt)
      ctx.addIssue({ code: 'custom', path: ['endAt'], message: 'La fin doit être après le début' });
  });
export type TickerInput = z.input<typeof tickerInputSchema>;

export const tickerOrderSchema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(500),
});

// ---------------------------------------------------------------------
// Écrans, zones, alerte urgente
// ---------------------------------------------------------------------

/** Alphabet des codes d'appairage : sans 0/O, 1/I/L pour éviter les confusions. */
export const PAIRING_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const PAIRING_CODE_LENGTH = 6;

const screenFields = {
  name: z.string().trim().min(1, 'Nom obligatoire').max(60, '60 caractères maximum'),
  zoneId: optionalId,
  /** Emplacement exact (dans la zone choisie). */
  locationId: optionalId,
  /** Planning propre à l'écran ; null = celui de sa zone. */
  sleepScheduleId: optionalId,
};
export const screenUpdateSchema = z.object(screenFields);
export const pairScreenSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .transform((v) => v.replace(/[\s-]/g, ''))
    .pipe(z.string().length(PAIRING_CODE_LENGTH, `Le code contient ${PAIRING_CODE_LENGTH} caractères`)),
  ...screenFields,
});
export type PairScreenInput = z.input<typeof pairScreenSchema>;

export const areaSchema = z.object({
  name: z.string().trim().min(1, 'Nom obligatoire').max(40, '40 caractères maximum'),
  description: optionalText(120),
});

export const exactLocationSchema = z.object({
  zoneId: z.string().min(1, 'Choisissez une zone'),
  name: z.string().trim().min(1, 'Nom obligatoire').max(60, '60 caractères maximum'),
});

export const zoneSchema = z.object({
  areaId: z.string().min(1, 'Choisissez une area'),
  name: z.string().trim().min(1, 'Nom obligatoire').max(40, '40 caractères maximum'),
  description: optionalText(120),
  sleepScheduleId: optionalId,
});

// ---------------------------------------------------------------------
// Mise en veille planifiée
// ---------------------------------------------------------------------
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Heure invalide (HH:MM)');
export const sleepRuleSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  onTime: hhmm,
  offTime: hhmm,
});
export const sleepScheduleSchema = z.object({
  name: z.string().trim().min(1, 'Nom obligatoire').max(60, '60 caractères maximum'),
  rules: z.array(sleepRuleSchema).min(1, 'Ajoutez au moins une plage d’allumage').max(50),
});
export type SleepScheduleInput = z.input<typeof sleepScheduleSchema>;

// ---------------------------------------------------------------------
// Utilisateurs et mots de passe
// ---------------------------------------------------------------------
export const PASSWORD_MIN_LENGTH = 10;
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `${PASSWORD_MIN_LENGTH} caractères minimum`)
  .max(200)
  .regex(/\p{L}/u, 'Au moins une lettre')
  .regex(/\d/, 'Au moins un chiffre');

/** Attribution d'un rôle : entité (null = toutes) et zones (toutes ou certaines). */
export const assignmentInputSchema = z
  .object({
    roleId: z.string().min(1, 'Choisissez un rôle'),
    organizationId: z.string().min(1).nullable(),
    /** false : seulement les lieux choisis (areas, zones, emplacements exacts) */
    allZones: z.boolean().default(true),
    areaIds: z.array(z.string().min(1)).max(100).default([]),
    zoneIds: z.array(z.string().min(1)).max(100).default([]),
    locationIds: z.array(z.string().min(1)).max(200).default([]),
  })
  .superRefine((v, ctx) => {
    if (!v.allZones && v.areaIds.length + v.zoneIds.length + v.locationIds.length === 0)
      ctx.addIssue({ code: 'custom', path: ['zoneIds'], message: 'Choisissez au moins une area, une zone ou un emplacement' });
    if (!v.organizationId && !v.allZones)
      ctx.addIssue({ code: 'custom', path: ['zoneIds'], message: 'Choisissez une entité pour limiter à certains lieux' });
  });
export type AssignmentInput = z.input<typeof assignmentInputSchema>;

const userFields = {
  name: z.string().trim().min(1, 'Nom obligatoire').max(80, '80 caractères maximum'),
  assignments: z.array(assignmentInputSchema).max(50).default([]),
};
export const userCreateSchema = z.object({
  ...userFields,
  email: z.string().trim().toLowerCase().email('Adresse e-mail invalide'),
  password: passwordSchema,
});
export const userUpdateSchema = z.object({
  ...userFields,
  active: z.boolean(),
  /** Nouveau mot de passe (facultatif : vide = inchangé). */
  password: z.union([z.literal(''), passwordSchema]).nullish().transform((v) => v || null),
});
export const passwordChangeSchema = z.object({
  current: z.string().min(1, 'Mot de passe actuel obligatoire'),
  next: passwordSchema,
});
/** Langue de l'interface choisie dans « Mon compte ». */
export const userLanguageSchema = z.object({ language: z.enum(LANGUAGES) });

// ---------------------------------------------------------------------
// Rôles et entités
// ---------------------------------------------------------------------
export const roleSchema = z
  .object({
    name: z.string().trim().min(1, 'Nom obligatoire').max(60, '60 caractères maximum'),
    description: optionalText(200),
    scope: z.enum(['GLOBAL', 'ENTITY']),
    organizationId: z.string().min(1).nullish().transform((v) => v ?? null),
    permissions: z.array(z.string().min(1)).max(100),
  })
  .superRefine((v, ctx) => {
    if (v.scope === 'ENTITY' && !v.organizationId)
      ctx.addIssue({ code: 'custom', path: ['organizationId'], message: 'Choisissez l’entité du rôle' });
  });
export type RoleInput = z.input<typeof roleSchema>;

export const organizationSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,10}$/, 'Code de 2 à 10 lettres ou chiffres (ex. DZ, QA)'),
  name: z.string().trim().min(1, 'Nom obligatoire').max(80, '80 caractères maximum'),
  country: z.enum(COUNTRY_CODES).nullish().transform((v) => v ?? null),
  timezone: z.string().trim().min(1).max(60).default('Africa/Algiers'),
  active: z.boolean().default(true),
});
export type OrganizationInput = z.input<typeof organizationSchema>;

// ---------------------------------------------------------------------
// Compteur "jours sans accident"
// ---------------------------------------------------------------------
export const safetySchema = z.object({
  lastAccidentAt: isoDate,
  recordDays: z.number().int().min(0, 'Nombre positif').max(100_000),
  visible: z.boolean(),
});

/** Nouveau compteur pour un lieu (area, zone ou emplacement exact). */
/** Bandeau défilant : activé ou retiré complètement des écrans de l'entité. */
export const tickerSettingsSchema = z.object({ enabled: z.boolean() });

/** Activation / désactivation de l'affichage de plusieurs éléments à la fois. */
export const bulkEnabledSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, 'Sélectionnez au moins un élément').max(1000),
  enabled: z.boolean(),
});
export type BulkEnabledInput = z.infer<typeof bulkEnabledSchema>;

/** Retirer d'un écran précis (ou y remettre) des contenus qui le visent. */
export const screenContentExclusionSchema = z.object({
  contentIds: z.array(z.string().min(1)).min(1, 'Sélectionnez au moins un contenu').max(500),
  excluded: z.boolean(),
});
export type ScreenContentExclusionInput = z.infer<typeof screenContentExclusionSchema>;

export const safetyCounterCreateSchema = z.object({
  placeKind: z.enum(['area', 'zone', 'location']),
  placeId: z.string().min(1, 'Choisissez un lieu'),
});

export const alertSchema = z.object({
  level: z.enum(ALERT_LEVELS),
  /** Lieux visés (areas, zones, emplacements exacts) ; tout vide = toute l'entité */
  areaIds: z.array(z.string().min(1)).max(100).default([]),
  zoneIds: z.array(z.string().min(1)).max(100).default([]),
  locationIds: z.array(z.string().min(1)).max(200).default([]),
  title: z.string().trim().min(1, 'Titre obligatoire').max(80, '80 caractères maximum'),
  message: z.string().trim().max(300, '300 caractères maximum').default(''),
  /** Son répété sur les écrans ; null = alerte silencieuse */
  sound: z.enum(ALERT_SOUNDS).nullable().default(null),
});
export type AlertInput = z.input<typeof alertSchema>;

export const rejectSchema = z.object({
  reason: z.string().trim().min(1, 'Indiquez le motif du refus').max(300),
});

/** Refus d'une alerte (motif obligatoire pour le valideur, facultatif pour l'auteur qui annule). */
export const alertRejectSchema = z.object({ reason: z.string().trim().max(300).default('') });

/** Transforme les erreurs Zod en { "champ": "message" } (premier message par champ). */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || '_';
    out[key] ??= issue.message;
  }
  return out;
}

// ---------------------------------------------------------------------
// Suggestions de contenu
// ---------------------------------------------------------------------
export const SUGGESTION_TYPES = ['IMPORTANT', 'CONGRATS', 'DAY_OFF', 'EVENT'] as const;
const dayDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date invalide');

/** Date importante ajoutée par les RH. */
export const customOccasionSchema = z.object({
  name: z.string().trim().min(1, 'Nom obligatoire').max(80, '80 caractères maximum'),
  date: dayDate,
  yearly: z.boolean().default(true),
  type: z.enum(SUGGESTION_TYPES),
  daysOff: z.number().int().min(1).max(15).default(1),
  language: z.enum(LANGUAGES),
  title: z.string().trim().min(1, 'Titre obligatoire').max(120, '120 caractères maximum'),
  body: z.string().trim().max(600, '600 caractères maximum').default(''),
});
export type CustomOccasionInput = z.input<typeof customOccasionSchema>;

/** Adresse IP (ou plage CIDR) autorisée pour l'appairage des écrans. */
export const allowedNetworkSchema = z.object({
  value: z.string().trim().min(1, 'Adresse obligatoire').max(60, '60 caractères maximum'),
  label: z.string().trim().max(80, '80 caractères maximum').default(''),
});

/** Période des suggestions de l'entité. */
export const suggestionSettingsSchema = z.object({
  months: z.number().int().min(SUGGESTION_MONTHS_MIN).max(SUGGESTION_MONTHS_MAX),
});

/** Suggestion utilisée (annonce créée), ignorée, ou remise dans la liste (status null). */
export const suggestionDecisionSchema = z.object({
  key: z.string().min(1).max(80),
  date: dayDate,
  status: z.enum(['USED', 'DISMISSED']).nullable(),
  contentId: z.string().max(40).nullish().transform((v) => v ?? null),
});

/** Ensemble de lieux (areas, zones, emplacements exacts) ; tout vide = toute l'entité. */
export const placeSetSchema = z.object({
  areaIds: z.array(z.string().min(1)).max(100).default([]),
  zoneIds: z.array(z.string().min(1)).max(100).default([]),
  locationIds: z.array(z.string().min(1)).max(200).default([]),
});

// ---------------------------------------------------------------------
// Proverbes et idée du jour
// ---------------------------------------------------------------------
export const proverbSchema = z.object({
  text: z.string().trim().min(1, 'Texte obligatoire').max(300, '300 caractères maximum'),
  author: z.string().trim().max(80, '80 caractères maximum').default(''),
  language: z.enum(LANGUAGES),
  active: z.boolean().default(true),
});
export type ProverbInput = z.input<typeof proverbSchema>;

export const dailyIdeaSchema = z
  .object({
    text: z.string().trim().min(1, 'Texte obligatoire').max(300, '300 caractères maximum'),
    employeeName: z.string().trim().max(80, '80 caractères maximum').default(''),
    department: z.string().trim().max(80, '80 caractères maximum').default(''),
    language: z.enum(LANGUAGES),
    active: z.boolean().default(true),
    startAt: optionalDate,
    endAt: optionalDate,
    /** Lieux où l'idée s'affiche (vide = toute l'entité). */
    places: placeSetSchema.default({ areaIds: [], zoneIds: [], locationIds: [] }),
  })
  .superRefine((v, ctx) => {
    if (v.startAt && v.endAt && v.endAt <= v.startAt) ctx.addIssue({ code: 'custom', path: ['endAt'], message: 'La fin doit être après le début' });
  });
export type DailyIdeaInput = z.input<typeof dailyIdeaSchema>;

export const inspirationSettingsSchema = z.object({
  proverbsEnabled: z.boolean(),
  ideasEnabled: z.boolean(),
  proverbsInRow: z.number().int().min(1, '1 minimum').max(5, '5 maximum'),
  ideasInRow: z.number().int().min(1, '1 minimum').max(5, '5 maximum'),
  everyNContents: z.number().int().min(1, '1 minimum').max(10, '10 maximum'),
  durationSec: z.number().int().min(5, '5 secondes minimum').max(60, '60 secondes maximum'),
  ideaEmail: z.email({ message: 'Adresse e-mail invalide' }).max(120),
  qrImageId: optionalId,
  onlineSyncEnabled: z.boolean(),
  /** Lieux où s'affichent les proverbes (vide = toute l'entité). */
  proverbPlaces: placeSetSchema.default({ areaIds: [], zoneIds: [], locationIds: [] }),
});
export type InspirationSettingsInput = z.input<typeof inspirationSettingsSchema>;

// ---------------------------------------------------------------------
// Employé du mois
// ---------------------------------------------------------------------
const monthText = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mois invalide');

export const nominationSchema = z.object({
  month: monthText,
  fullName: z.string().trim().min(1, 'Nom obligatoire').max(80, '80 caractères maximum'),
  jobTitle: z.string().trim().max(80, '80 caractères maximum').default(''),
  department: z.string().trim().max(80, '80 caractères maximum').default(''),
  photoId: optionalId,
  reason: z.enum(NOMINATION_REASONS, { message: 'Choisissez un motif' }),
  /** Lieu de travail de l'employé (vide = non précisé). */
  workplace: placeSetSchema.default({ areaIds: [], zoneIds: [], locationIds: [] }),
  details: z.string().trim().min(10, 'Expliquez pourquoi (10 caractères minimum)').max(800, '800 caractères maximum'),
});
export type NominationInput = z.input<typeof nominationSchema>;

export const nominationDecisionSchema = z
  .object({
    status: z.enum(['PROPOSED', 'SELECTED', 'NOT_SELECTED']),
    note: z.string().trim().max(300, '300 caractères maximum').default(''),
    /** Lieux où le lauréat s'affiche (vide = toute l'entité). */
    displayPlaces: placeSetSchema.default({ areaIds: [], zoneIds: [], locationIds: [] }),
    displayFrom: optionalDate,
    displayUntil: optionalDate,
  })
  .superRefine((v, ctx) => {
    if (v.status === 'SELECTED' && (!v.displayFrom || !v.displayUntil))
      ctx.addIssue({ code: 'custom', path: ['displayUntil'], message: 'Indiquez la période d’affichage du lauréat' });
    if (v.displayFrom && v.displayUntil && v.displayUntil <= v.displayFrom)
      ctx.addIssue({ code: 'custom', path: ['displayUntil'], message: 'La fin doit être après le début' });
  });
