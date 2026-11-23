/**
 * Listes de valeurs autorisées, partagées entre le serveur et l'interface.
 *
 * SQLite ne connaît pas les "enums" : en base, ces champs sont stockés en
 * texte. Ces listes font foi et seront utilisées par les validations Zod.
 */

/** Langues d'affichage. L'arabe s'affiche de droite à gauche. */
export const LANGUAGES = ['fr', 'ar', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export const RTL_LANGUAGES: readonly Language[] = ['ar'];

/** Genre d'un élément de la rotation principale. */
export const CONTENT_KINDS = ['ANNOUNCEMENT', 'VIDEO'] as const;
export type ContentKind = (typeof CONTENT_KINDS)[number];

/** Types d'annonce. */
export const ANNOUNCEMENT_TYPES = [
  'NEW_JOINER',
  'DAY_OFF',
  'PROMOTION',
  'IMPORTANT',
  'CONGRATS',
  'EVENT',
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
export const MEDIA_KINDS = ['IMAGE', 'VIDEO'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];
export const MEDIA_STATUSES = ['PROCESSING', 'READY', 'FAILED'] as const;
/** Taille maximale d'une vidéo envoyée (Mo). */
export const MAX_VIDEO_MB = 500;
export const ACCEPTED_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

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
