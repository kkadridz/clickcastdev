/**
 * Listes de valeurs autorisées, partagées entre le serveur et l'interface.
 *
 * SQLite ne connaît pas les "enums" : en base, ces champs sont stockés en
 * texte. Ces listes font foi et seront utilisées par les validations Zod.
 */

/**
 * Touche du clavier branché sur l'écran (mini PC) : affiche uniquement le logo Baladna
 * avec un effet d'éclairage ; une nouvelle pression rétablit l'affichage normal.
 */
export const LOGO_MODE_KEY = 'L';

/** Langues d'affichage. L'arabe s'affiche de droite à gauche. */
export const LANGUAGES = ['fr', 'ar', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const RTL_LANGUAGES: readonly Language[] = ['ar'];

/** Genre d'un élément de la rotation principale. */
export const CONTENT_KINDS = ['ANNOUNCEMENT', 'VIDEO', 'DOCUMENT'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

/** Types d'annonce. */
export const ANNOUNCEMENT_TYPES = [
  'NEW_JOINER',
  'DAY_OFF',
  'PROMOTION',
  'IMPORTANT',
  'CONGRATS',
  'EVENT',
  // Sécurité et qualité
  'SAFETY',
  'VISIT',
  // Production et performance
  'TEAM_RECORD',
  'NEW_PRODUCT',
  // Vie au travail
  'CANTEEN_MENU',
  'TRAINING',
  'JOB_OFFER',
  'ADMIN_REMINDER',
  'COUNTDOWN',
  // Moments humains
  'RETIREMENT',
  'CONDOLENCES',
  'OCCASION',
  'SOLIDARITY',
] as const;
export type AnnouncementType = (typeof ANNOUNCEMENT_TYPES)[number];

/** Modèle visuel (couleur + icône) propre à chaque type d'annonce. */
export const ANNOUNCEMENT_TEMPLATES: Record<
  AnnouncementType,
  { label: string; color: string; icon: string }
> = {
  NEW_JOINER: { label: 'Bienvenue', color: '#16a34a', icon: 'user-plus' },
  DAY_OFF: { label: 'Journée off / congé', color: '#0284c7', icon: 'calendar-off' },
  PROMOTION: { label: 'Promotion', color: '#7c3aed', icon: 'trending-up' },
  IMPORTANT: { label: 'Annonce importante', color: '#dc2626', icon: 'megaphone' },
  CONGRATS: { label: 'Félicitations', color: '#db2777', icon: 'party-popper' },
  EVENT: { label: 'Événement', color: '#ea580c', icon: 'calendar-clock' },
  SAFETY: { label: 'Consigne de sécurité', color: '#d97706', icon: 'hard-hat' },
  VISIT: { label: 'Visite ou audit', color: '#4338ca', icon: 'clipboard-check' },
  TEAM_RECORD: { label: 'Record d’équipe', color: '#854d0e', icon: 'medal' },
  NEW_PRODUCT: { label: 'Nouveau produit', color: '#0891b2', icon: 'package-open' },
  CANTEEN_MENU: { label: 'Menu de la cantine', color: '#65a30d', icon: 'utensils-crossed' },
  TRAINING: { label: 'Formation', color: '#c026d3', icon: 'graduation-cap' },
  JOB_OFFER: { label: 'Offre d’emploi interne', color: '#7c2d12', icon: 'briefcase-business' },
  ADMIN_REMINDER: { label: 'Rappel administratif', color: '#57534e', icon: 'file-clock' },
  COUNTDOWN: { label: 'Compte à rebours', color: '#7e22ce', icon: 'hourglass' },
  RETIREMENT: { label: 'Départ à la retraite', color: '#9f1239', icon: 'sunset' },
  CONDOLENCES: { label: 'Condoléances', color: '#334155', icon: 'flower-2' },
  OCCASION: { label: 'Fêtes et occasions', color: '#047857', icon: 'moon-star' },
  SOLIDARITY: { label: 'Action solidaire', color: '#e11d48', icon: 'hand-heart' },
};

/** Familles de types, pour présenter le choix du type par thème. */
export const ANNOUNCEMENT_GROUPS: Array<{ label: string; types: AnnouncementType[] }> = [
  { label: 'Annonces générales', types: ['NEW_JOINER', 'DAY_OFF', 'PROMOTION', 'IMPORTANT', 'CONGRATS', 'EVENT'] },
  { label: 'Sécurité et qualité', types: ['SAFETY', 'VISIT'] },
  { label: 'Production et performance', types: ['TEAM_RECORD', 'NEW_PRODUCT'] },
  { label: 'Vie au travail', types: ['CANTEEN_MENU', 'TRAINING', 'JOB_OFFER', 'ADMIN_REMINDER', 'COUNTDOWN'] },
  { label: 'Moments humains', types: ['RETIREMENT', 'CONDOLENCES', 'OCCASION', 'SOLIDARITY'] },
];

/** Types d'annonce qui citent des personnes (photo, nom, poste…). */
export const PERSON_TYPES: readonly AnnouncementType[] = ['NEW_JOINER', 'PROMOTION', 'CONGRATS', 'RETIREMENT', 'CONDOLENCES'];

/** Équipements de protection individuelle (consigne de sécurité). */
export const PPE_ITEMS = ['HELMET', 'GLASSES', 'EARPLUGS', 'MASK', 'GLOVES', 'VEST', 'SHOES', 'HAIRNET', 'HARNESS'] as const;
export type PpeItem = (typeof PPE_ITEMS)[number];
export const PPE_LABELS: Record<PpeItem, string> = {
  HELMET: 'Casque',
  GLASSES: 'Lunettes de protection',
  EARPLUGS: 'Protection auditive',
  MASK: 'Masque',
  GLOVES: 'Gants',
  VEST: 'Gilet haute visibilité',
  SHOES: 'Chaussures de sécurité',
  HAIRNET: 'Charlotte',
  HARNESS: 'Harnais',
};

/** Visite ou audit : nature de la visite. */
export const VISIT_KINDS = ['CLIENT', 'AUDIT', 'DELEGATION', 'OTHER'] as const;
export type VisitKind = (typeof VISIT_KINDS)[number];
export const VISIT_KIND_LABELS: Record<VisitKind, string> = {
  CLIENT: 'Visite client',
  AUDIT: 'Audit',
  DELEGATION: 'Délégation officielle',
  OTHER: 'Autre visite',
};

/** Fêtes et occasions. */
export const OCCASION_KINDS = [
  'RAMADAN',
  'EID_FITR',
  'EID_ADHA',
  'MAWLID',
  'HIJRI_NEW_YEAR',
  'ACHURA',
  'YENNAYER',
  'NEW_YEAR',
  'WOMEN_DAY',
  'LABOUR_DAY',
  'INDEPENDENCE_DAY',
  'REVOLUTION_DAY',
  'NATIONAL_DAY',
  'OTHER',
] as const;
export type OccasionKind = (typeof OCCASION_KINDS)[number];
export const OCCASION_LABELS: Record<OccasionKind, string> = {
  RAMADAN: 'Ramadan',
  EID_FITR: 'Aïd el-Fitr',
  EID_ADHA: 'Aïd el-Adha',
  MAWLID: 'Mawlid Ennabaoui',
  HIJRI_NEW_YEAR: 'Nouvel an de l’Hégire',
  ACHURA: 'Achoura',
  YENNAYER: 'Yennayer',
  NEW_YEAR: 'Nouvel an',
  WOMEN_DAY: 'Journée de la femme (8 mars)',
  LABOUR_DAY: 'Fête du travail (1er mai)',
  INDEPENDENCE_DAY: 'Fête de l’indépendance (5 juillet)',
  REVOLUTION_DAY: 'Anniversaire du 1er Novembre',
  NATIONAL_DAY: 'Fête nationale',
  OTHER: 'Autre occasion',
};

/** Action solidaire : nature de l'action. */
export const SOLIDARITY_KINDS = ['BLOOD', 'COLLECTION', 'GREEN', 'OTHER'] as const;
export type SolidarityKind = (typeof SOLIDARITY_KINDS)[number];
export const SOLIDARITY_KIND_LABELS: Record<SolidarityKind, string> = {
  BLOOD: 'Don du sang',
  COLLECTION: 'Collecte solidaire',
  GREEN: 'Journée verte / environnement',
  OTHER: 'Autre action',
};

/** Nouveau produit : saveur (donne les couleurs de la diapositive). */
export const FLAVORS = ['NATURE', 'STRAWBERRY', 'CHOCOLATE', 'MANGO', 'VANILLA', 'RED_FRUITS', 'BANANA', 'APRICOT'] as const;
export type Flavor = (typeof FLAVORS)[number];
export const FLAVOR_LABELS: Record<Flavor, string> = {
  NATURE: 'Nature',
  STRAWBERRY: 'Fraise',
  CHOCOLATE: 'Chocolat',
  MANGO: 'Mangue',
  VANILLA: 'Vanille',
  RED_FRUITS: 'Fruits rouges',
  BANANA: 'Banane',
  APRICOT: 'Abricot',
};

/** Nombre maximal de lignes (menu, horaires spéciaux…). */
export const MAX_DETAIL_ROWS = 8;

/** Proverbes : provenance. */
export const PROVERB_SOURCES = ['LIBRARY', 'EXCEL', 'ONLINE', 'MANUAL'] as const;
export type ProverbSource = (typeof PROVERB_SOURCES)[number];
export const PROVERB_SOURCE_LABELS: Record<ProverbSource, string> = {
  LIBRARY: 'Bibliothèque intégrée',
  EXCEL: 'Import Excel',
  ONLINE: 'En ligne (ZenQuotes)',
  MANUAL: 'Saisi à la main',
};

/** Adresse par défaut à laquelle les employés envoient leurs idées (QR code). */
export const DEFAULT_IDEA_EMAIL = 'idea@baladna-algeria.com';

/** Employé du mois : motifs de proposition. */
export const NOMINATION_REASONS = ['SAFETY', 'QUALITY', 'TEAMWORK', 'INNOVATION', 'PERFORMANCE', 'ATTENDANCE', 'CUSTOMER', 'OTHER'] as const;
export type NominationReason = (typeof NOMINATION_REASONS)[number];
export const NOMINATION_REASON_LABELS: Record<NominationReason, string> = {
  SAFETY: 'Exemplaire en sécurité',
  QUALITY: 'Qualité du travail',
  TEAMWORK: 'Esprit d’équipe',
  INNOVATION: 'Idée ou amélioration',
  PERFORMANCE: 'Performance remarquable',
  ATTENDANCE: 'Assiduité et ponctualité',
  CUSTOMER: 'Service aux clients / collègues',
  OTHER: 'Autre',
};
export const NOMINATION_STATUSES = ['PROPOSED', 'SELECTED', 'NOT_SELECTED'] as const;
export type NominationStatus = (typeof NOMINATION_STATUSES)[number];
export const NOMINATION_STATUS_LABELS: Record<NominationStatus, string> = {
  PROPOSED: 'En attente de décision',
  SELECTED: 'Lauréat',
  NOT_SELECTED: 'Non retenu',
};

/** Catégories de félicitations. */
export const CONGRATS_CATEGORIES = [
  'BIRTH',
  'WEDDING',
  'ACHIEVEMENT',
  'SENIORITY',
  'OTHER',
] as const;
export type CongratsCategory = (typeof CONGRATS_CATEGORIES)[number];

/** Modèles de l'annonce « Bienvenue ». */
export const WELCOME_LAYOUTS = ['STANDARD', 'PROFILE'] as const;
export type WelcomeLayout = (typeof WELCOME_LAYOUTS)[number];
export const WELCOME_LAYOUT_LABELS: Record<WelcomeLayout, string> = {
  STANDARD: 'Cartes de bienvenue',
  PROFILE: 'Portrait et parcours',
};
export const WELCOME_LAYOUT_HINTS: Record<WelcomeLayout, string> = {
  STANDARD: 'Un ou plusieurs nouveaux collaborateurs, avec un message de bienvenue',
  PROFILE: 'Une personne : grande photo et parcours professionnel détaillé, comme une annonce de nomination',
};
/** Longueur maximale du texte : modèle « portrait et parcours » / autres annonces. */
export const PROFILE_BODY_MAX = 1800;
export const BODY_MAX = 600;

/** Circuit de validation d'un contenu. */
export const CONTENT_STATUSES = [
  'DRAFT',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'ARCHIVED',
] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = {
  DRAFT: 'Brouillon',
  PENDING: 'En attente de validation',
  APPROVED: 'Validée',
  REJECTED: 'Refusée',
  ARCHIVED: 'Archivée',
};

export const LANGUAGE_LABELS: Record<Language, string> = {
  fr: 'Français',
  ar: 'العربية (arabe)',
  en: 'English (anglais)',
};

export const CONGRATS_CATEGORY_LABELS: Record<CongratsCategory, string> = {
  BIRTH: 'Naissance',
  WEDDING: 'Mariage',
  ACHIEVEMENT: 'Réussite',
  SENIORITY: 'Ancienneté',
  OTHER: 'Autre',
};

/** Médias. */
export const MEDIA_KINDS = ['IMAGE', 'VIDEO', 'DOCUMENT'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];
export const MEDIA_STATUSES = ['PROCESSING', 'READY', 'FAILED'] as const;
/** Taille maximale d'une vidéo envoyée (Mo). */
export const MAX_VIDEO_MB = 500;
export const ACCEPTED_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

/**
 * Présentations : fichiers PDF uniquement (aucun logiciel à installer sur le serveur).
 * Un PowerPoint s'enregistre en PDF depuis PowerPoint : Fichier → Enregistrer sous → PDF.
 */
export const MAX_DOCUMENT_MB = 100;
export const ACCEPTED_DOCUMENT_EXTENSIONS = ['.pdf'] as const;
/** Défilement des pages : automatique (délai par page) ou manuel (touches du clavier). */
export const ADVANCE_MODES = ['AUTO', 'MANUAL'] as const;
export type AdvanceMode = (typeof ADVANCE_MODES)[number];
/**
 * Mode d'affichage d'une présentation :
 *  - ROTATION  : elle passe dans la rotation, avec les annonces et les vidéos ;
 *  - EXCLUSIVE : priorité absolue — tant qu'elle est diffusée, les écrans visés n'affichent
 *    QUE la présentation, en plein écran (seule une alerte urgente passe devant).
 */
export const DISPLAY_MODES = ['ROTATION', 'EXCLUSIVE'] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];
/** Délai par page (secondes) : bornes. */
export const MIN_PAGE_SEC = 3;
export const MAX_PAGE_SEC = 3600;
/** Mode manuel : sans touche pressée pendant ce délai, la rotation reprend (écran jamais bloqué). */
export const MANUAL_IDLE_SEC = 300;

/** États d'un écran. */
export const SCREEN_STATUSES = ['PENDING', 'ACTIVE', 'DISABLED'] as const;
export type ScreenStatus = (typeof SCREEN_STATUSES)[number];

/** Niveaux d'alerte urgente. */
export const ALERT_LEVELS = ['EVACUATION', 'SAFETY', 'INFO'] as const;
export type AlertLevel = (typeof ALERT_LEVELS)[number];
export const ALERT_LEVEL_LABELS: Record<AlertLevel, string> = {
  EVACUATION: 'Évacuation',
  SAFETY: 'Alerte sécurité',
  INFO: 'Information urgente',
};

/** Sons d'alerte (répétés en boucle sur les écrans tant que l'alerte est affichée). */
export const ALERT_SOUNDS = ['EVACUATION', 'SAFETY', 'INFO'] as const;
export type AlertSound = (typeof ALERT_SOUNDS)[number];
export const ALERT_SOUND_LABELS: Record<AlertSound, string> = {
  EVACUATION: 'Sirène d’évacuation',
  SAFETY: 'Alarme de sécurité',
  INFO: 'Carillon d’information urgente',
};

/** Cycle de vie d'une alerte. */
export const ALERT_STATUSES = ['PENDING', 'ACTIVE', 'CLEARED', 'REJECTED'] as const;
export type AlertStatus = (typeof ALERT_STATUSES)[number];
export const ALERT_STATUS_LABELS: Record<AlertStatus, string> = {
  PENDING: 'En attente de validation',
  ACTIVE: 'À l’écran',
  CLEARED: 'Retirée',
  REJECTED: 'Refusée',
};

/** Emplacements proposés pour les écrans (saisie libre possible). */
export const SCREEN_LOCATIONS = ['Production', 'Cantine', 'Entrée', 'Bureaux', 'Logistique', 'Vestiaires'];

/** Supervision : intervalle du signal de vie et délai avant "hors ligne". */
export const HEARTBEAT_INTERVAL_MS = 30_000;
export const OFFLINE_AFTER_MS = 120_000;
/** Durée de conservation de l'historique des déconnexions d'écrans (jours). */
export const OUTAGE_HISTORY_DAYS = 30;
