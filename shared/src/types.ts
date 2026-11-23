import type {
  AlertLevel,
  AnnouncementType,
  CongratsCategory,
  ContentKind,
  ContentStatus,
  Language,
  Role,
} from './constants';

// ---------------------------------------------------------------------
// Back-office
// ---------------------------------------------------------------------

/** Utilisateur connecté. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/** Réponse d'erreur de l'API. `fields` : erreurs par champ de formulaire. */
export interface ApiErrorBody {
  error: string;
  fields?: Record<string, string>;
}

/** Personne d'une annonce, côté back-office (avec l'identifiant de la photo). */
export interface ContentPersonDto extends PlayerPerson {
  photoId: string | null;
}

/** Annonce complète, côté back-office. Compatible avec PlayerContent (aperçu). */
export interface ContentDto extends Omit<PlayerContent, 'persons'> {
  imageId: string | null;
  videoId: string | null;
  /** Vidéos : miniature et état de la compression. */
  video: { status: 'PROCESSING' | 'READY' | 'FAILED'; thumbnailUrl: string | null; durationSec: number | null } | null;
  persons: ContentPersonDto[];
  status: ContentStatus;
  rejectionReason: string | null;
  /** Ciblage : tous les écrans, ou seulement les zones listées. */
  targetAll: boolean;
  zoneIds: string[];
  createdBy: { id: string; name: string };
  validatedBy: { id: string; name: string } | null;
  validatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Média envoyé. */
export interface MediaDto {
  id: string;
  url: string;
  width: number | null;
  height: number | null;
}

/** État d'un média (vidéo en cours de compression…). */
export interface MediaInfoDto extends MediaDto {
  kind: 'IMAGE' | 'VIDEO';
  status: 'PROCESSING' | 'READY' | 'FAILED';
  /** Avancement de la compression, de 0 à 100 (vidéos en cours de traitement). */
  progress: number | null;
  durationSec: number | null;
  sizeBytes: number;
  originalName: string;
  thumbnailUrl: string | null;
  errorMessage: string | null;
}

/** Message du bandeau, côté back-office. */
export interface TickerMessageDto {
  id: string;
  text: string;
  language: Language;
  active: boolean;
  sortOrder: number;
  startAt: string | null;
  endAt: string | null;
  targetAll: boolean;
  zoneIds: string[];
  createdBy: { id: string; name: string } | null;
  updatedAt: string;
}

/** Réponse de GET /api/health : état de santé du serveur. */
export interface HealthResponse {
  status: 'ok' | 'degraded';
  version: string;
  environment: string;
  database: 'ok' | 'error';
  time: string;
}

// ---------------------------------------------------------------------
// Lecteur d'affichage : "paquet" de contenu envoyé aux écrans
// (GET /api/player/snapshot). Les dates sont au format ISO 8601.
// ---------------------------------------------------------------------

/** Personne citée dans une annonce. */
export interface PlayerPerson {
  id: string;
  fullName: string;
  photoUrl: string | null;
  jobTitle: string | null;
  newJobTitle: string | null;
  department: string | null;
  arrivalDate: string | null;
  message: string | null;
}

/** Élément de la rotation principale (annonce ou vidéo). */
export interface PlayerContent {
  id: string;
  kind: ContentKind;
  type: AnnouncementType | null;
  title: string;
  body: string;
  language: Language;
  startAt: string;
  endAt: string | null;
  durationSec: number;
  priority: number;
  imageUrl: string | null;
  videoUrl: string | null;
  muted: boolean;
  eventAt: string | null;
  eventLocation: string | null;
  offFrom: string | null;
  offTo: string | null;
  congratsCategory: CongratsCategory | null;
  persons: PlayerPerson[];
}

/** Message du bandeau défilant. */
export interface PlayerTickerMessage {
  id: string;
  text: string;
  language: Language;
  startAt: string | null;
  endAt: string | null;
}

/** Alerte urgente affichée en plein écran. */
export interface PlayerAlert {
  id: string;
  level: AlertLevel;
  title: string;
  message: string;
  activatedAt: string;
}

/** Paquet complet reçu par un écran. */
export interface PlayerSnapshot {
  generatedAt: string;
  contents: PlayerContent[];
  ticker: PlayerTickerMessage[];
  /** Alerte urgente en cours (null si aucune). */
  alert: PlayerAlert | null;
}

/** Réponse à une demande d'appairage (écran neuf). */
export interface PairRequestResponse {
  /** Jeton secret de l'écran : à conserver, il ne sera plus jamais renvoyé. */
  token: string;
  code: string;
  expiresAt: string;
}

/** Identité de l'écran (GET /api/player/me). */
export type PlayerMe =
  | { status: 'PENDING'; code: string; expiresAt: string }
  | { status: 'ACTIVE'; screen: { id: string; name: string; location: string | null; zoneName: string | null } };

/** Événements temps réel envoyés aux écrans (espace Socket.IO /player). */
export const PLAYER_EVENTS = {
  /** Le contenu a changé : l'écran doit recharger son paquet. */
  contentChanged: 'content:changed',
  /** Alerte urgente déclenchée (contenu : PlayerAlert) ou retirée (null). */
  alert: 'alert',
  /** L'écran vient d'être appairé ou modifié (zone…) : relire son identité. */
  screenUpdated: 'screen:updated',
  /** L'écran a été retiré du back-office : oublier le jeton, redemander un code. */
  screenRemoved: 'screen:removed',
  /** Signal de vie envoyé PAR l'écran (contenu : HeartbeatPayload). */
  heartbeat: 'heartbeat',
} as const;

export interface HeartbeatPayload {
  appVersion: string;
  resolution: string;
}

/** Événements temps réel envoyés au back-office (espace Socket.IO /admin). */
export const ADMIN_EVENTS = {
  /** Un écran s'est connecté, déconnecté ou a envoyé un signal de vie. */
  screensChanged: 'screens:changed',
  /** L'alerte urgente a changé (contenu : AlertDto ou null). */
  alert: 'alert',
} as const;

// ---------------------------------------------------------------------
// Écrans, zones, alertes (back-office)
// ---------------------------------------------------------------------

export interface ZoneDto {
  id: string;
  name: string;
  description: string | null;
  screenCount: number;
}

export interface ScreenDto {
  id: string;
  name: string;
  location: string | null;
  zone: { id: string; name: string } | null;
  /** En ligne : connecté en temps réel et signal de vie reçu depuis moins de 2 minutes. */
  online: boolean;
  lastSeenAt: string | null;
  ipAddress: string | null;
  appVersion: string | null;
  resolution: string | null;
  createdAt: string;
}

export interface AlertDto extends PlayerAlert {
  activatedBy: { id: string; name: string } | null;
  clearedAt: string | null;
  clearedBy: { id: string; name: string } | null;
}
