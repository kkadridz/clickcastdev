/**
 * Listes de valeurs autorisées, partagées entre le serveur et l'interface.
 *
 * SQLite ne connaît pas les "enums" : en base, ces champs sont stockés en
 * texte. Ces listes font foi et seront utilisées par les validations Zod.
 */

/** Rôles des utilisateurs du back-office. */
export const ROLES = ['ADMIN', 'EDITOR', 'VALIDATOR'] as const;
export type Role = (typeof ROLES)[number];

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

/** Médias. */
export const MEDIA_KINDS = ['IMAGE', 'VIDEO'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];
export const MEDIA_STATUSES = ['PROCESSING', 'READY', 'FAILED'] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];

/** États d'un écran. */
export const SCREEN_STATUSES = ['PENDING', 'ACTIVE', 'DISABLED'] as const;
export type ScreenStatus = (typeof SCREEN_STATUSES)[number];

/** Niveaux d'alerte urgente. */
export const ALERT_LEVELS = ['SAFETY', 'EVACUATION', 'INFO'] as const;
export type AlertLevel = (typeof ALERT_LEVELS)[number];

/** Supervision : intervalle du signal de vie et délai avant "hors ligne". */
export const HEARTBEAT_INTERVAL_MS = 30_000;
export const OFFLINE_AFTER_MS = 120_000;
