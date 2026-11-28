import type {
  AdvanceMode,
  DisplayMode,
  AlertLevel,
  AlertSound,
  AlertStatus,
  AnnouncementType,
  CongratsCategory,
  ContentKind,
  ContentStatus,
  Language,
  NominationReason,
  NominationStatus,
  ProverbSource,
  WelcomeLayout,
} from './constants';
import type { CountryCode } from './occasions';
import type { AnnouncementDetails } from './schemas';
import type { GrantDto, PlaceSet, TargetMode } from './permissions';
import type { SleepRuleDto } from './time';

// ---------------------------------------------------------------------
// Back-office
// ---------------------------------------------------------------------

/** Utilisateur connecté, avec ses attributions de rôles (droits). */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  /** Langue de l'interface choisie par l'utilisateur ; null = pas encore choisie (anglais). */
  language: Language | null;
  grants: GrantDto[];
}

/** Ciblage d'un contenu ou d'un message du bandeau. */
export interface TargetDto {
  /** Entité propriétaire */
  organizationId: string;
  targetMode: TargetMode;
  /** Mode ZONES (« certains lieux ») : areas, zones et emplacements exacts visés */
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
  /** Mode GROUP : autres entités visées (en plus de l'entité propriétaire) */
  organizationIds: string[];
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
export interface ContentDto extends Omit<PlayerContent, 'persons'>, TargetDto {
  imageId: string | null;
  videoId: string | null;
  /** Vidéos : miniature et état de la compression. */
  video: { status: 'PROCESSING' | 'READY' | 'FAILED'; thumbnailUrl: string | null; durationSec: number | null } | null;
  documentId: string | null;
  /** Présentations : état de la conversion, nombre de pages, fichier d'origine. */
  document: { status: 'PROCESSING' | 'READY' | 'FAILED'; pageCount: number | null; originalName: string; errorMessage: string | null } | null;
  persons: ContentPersonDto[];
  status: ContentStatus;
  rejectionReason: string | null;
  createdBy: { id: string; name: string };
  validatedBy: { id: string; name: string } | null;
  validatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Actions permises à l'utilisateur connecté (calculées par le serveur). */
  /** Affichage activé (false = retiré des écrans sans être supprimé). */
  enabled: boolean;
  /** Écrans dont ce contenu a été retiré (exception au ciblage, réglée depuis « Écrans et zones »). */
  excludedScreenIds: string[];
  can: { edit: boolean; delete: boolean; approve: boolean; publish: boolean; toggle: boolean };
}

/** Contenu qui vise un écran donné, avec son état sur cet écran. */
export interface ScreenContentDto extends ContentDto {
  /** Retiré de cet écran seulement (il reste diffusé sur ses autres écrans). */
  excludedHere: boolean;
  /** L'utilisateur peut retirer / remettre ce contenu sur cet écran (privilège « screens.contents »). */
  canToggleHere: boolean;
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
  kind: 'IMAGE' | 'VIDEO' | 'DOCUMENT';
  status: 'PROCESSING' | 'READY' | 'FAILED';
  /** Présentations : nombre de pages du PDF. */
  pageCount: number | null;
  /** Avancement de la compression, de 0 à 100 (vidéos en cours de traitement). */
  progress: number | null;
  durationSec: number | null;
  sizeBytes: number;
  originalName: string;
  thumbnailUrl: string | null;
  errorMessage: string | null;
}

/** Message du bandeau, côté back-office. */
export interface TickerMessageDto extends TargetDto {
  id: string;
  text: string;
  language: Language;
  active: boolean;
  sortOrder: number;
  startAt: string | null;
  endAt: string | null;
  createdBy: { id: string; name: string } | null;
  updatedAt: string;
  /** Actions permises à l'utilisateur connecté. */
  can: { edit: boolean };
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
  /** Modèle de « Bienvenue » (null pour les autres types). */
  layout: WelcomeLayout | null;
  persons: PlayerPerson[];
  /** Champs propres aux autres types (menu, chiffres clés, EPI…). */
  details: AnnouncementDetails;
  /** Présentations : fichier PDF, nombre de pages, défilement. */
  documentUrl: string | null;
  pageCount: number | null;
  pageSec: number;
  advanceMode: AdvanceMode;
  /** ROTATION (avec les annonces) ou EXCLUSIVE (la présentation seule, en plein écran). */
  displayMode: DisplayMode;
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
  /** Son répété tant que l'alerte est affichée (null = silencieuse) */
  sound: AlertSound | null;
  activatedAt: string;
}

/** Compteur "jours sans accident" (le nombre de jours est calculé par l'écran). */
export interface PlayerSafety {
  lastAccidentAt: string;
  recordDays: number;
}

/** Paquet complet reçu par un écran. */
export interface PlayerSnapshot {
  generatedAt: string;
  contents: PlayerContent[];
  ticker: PlayerTickerMessage[];
  /** Bandeau défilant affiché (false = retiré complètement de l'écran). Absent = affiché. */
  tickerEnabled?: boolean;
  /** Alerte urgente en cours (null si aucune). */
  alert: PlayerAlert | null;
  /** Compteur sécurité (null si masqué). */
  safety: PlayerSafety | null;
  /** Plages d'allumage de l'écran (null = toujours allumé). */
  sleep: SleepRuleDto[] | null;
  /** Proverbes et idées du jour à intercaler dans la rotation (null = désactivé). */
  inspiration: PlayerInspiration | null;
  /** Lauréats « employé du mois » en cours d'affichage. */
  employeesOfMonth: PlayerEmployeeOfMonth[];
}

export interface PlayerProverb {
  id: string;
  text: string;
  author: string;
  language: Language;
  /** Citation récupérée en ligne : mention « ZenQuotes » obligatoire. */
  online: boolean;
}

export interface PlayerIdea {
  id: string;
  text: string;
  employeeName: string;
  department: string;
  language: Language;
}

export interface PlayerInspiration {
  /** Une diapositive « proverbe / idée » toutes les N diapositives. */
  everyNContents: number;
  /** Enchaînement : N proverbes puis M idées (0 = désactivé). */
  proverbsInRow: number;
  ideasInRow: number;
  durationSec: number;
  proverbs: PlayerProverb[];
  ideas: PlayerIdea[];
  /** Adresse e-mail encodée dans le QR code des idées. */
  ideaEmail: string;
  /** QR code personnalisé (sinon généré automatiquement à partir de l'adresse). */
  qrImageUrl: string | null;
}

export interface PlayerEmployeeOfMonth {
  id: string;
  /** AAAA-MM */
  month: string;
  fullName: string;
  jobTitle: string;
  department: string;
  photoUrl: string | null;
  reason: NominationReason;
  details: string;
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
  /** Écran en veille (planning) au moment du signal. */
  sleeping: boolean;
  /** Logo seul affiché (touche du clavier de l'écran, cf. LOGO_MODE_KEY). */
  logoMode?: boolean;
}

/** Événements temps réel envoyés au back-office (espace Socket.IO /admin). */
export const ADMIN_EVENTS = {
  /** Un écran s'est connecté, déconnecté ou a envoyé un signal de vie. */
  screensChanged: 'screens:changed',
  /** Les alertes urgentes ont changé (le back-office les recharge). */
  alert: 'alert',
} as const;

// ---------------------------------------------------------------------
// Écrans, zones, alertes (back-office)
// ---------------------------------------------------------------------

/** Area : premier niveau de lieu (Entité → Area → Zone → Emplacement exact). */
export interface AreaDto {
  id: string;
  organizationId: string;
  name: string;
  description: string | null;
  zoneCount: number;
  screenCount: number;
}

/** Emplacement exact dans une zone. */
export interface ExactLocationDto {
  id: string;
  zoneId: string;
  name: string;
  screenCount: number;
}

/** Tous les lieux de l'entité, en une fois (formulaires de ciblage, écrans, supervision). */
export interface PlacesDto {
  areas: AreaDto[];
  zones: ZoneDto[];
  locations: ExactLocationDto[];
}

export interface ZoneDto {
  id: string;
  organizationId: string;
  areaId: string;
  name: string;
  description: string | null;
  screenCount: number;
  sleepSchedule: { id: string; name: string } | null;
}

/** Bandeau défilant de l'entité : activé ou retiré complètement des écrans. */
export interface TickerSettingsDto {
  enabled: boolean;
  /** L'utilisateur peut changer ce réglage (gestion du bandeau sur toute l'entité). */
  canManage: boolean;
}

/** Résultat d'une activation / désactivation groupée. */
export interface BulkEnabledResult {
  /** Éléments modifiés */
  updated: number;
  /** Éléments ignorés (hors de votre périmètre ou introuvables) */
  skipped: number;
}

/** Une déconnexion d'écran (historique de 30 jours). */
export interface ScreenOutageDto {
  id: string;
  screen: { id: string; name: string };
  /** Lieu de l'écran (au moment de la consultation) */
  area: { id: string; name: string } | null;
  zone: { id: string; name: string } | null;
  location: { id: string; name: string } | null;
  /** Déconnexion (dernier signal reçu) */
  startedAt: string;
  /** Reconnexion (null = toujours hors ligne) */
  endedAt: string | null;
  /** Durée en secondes (jusqu'à maintenant si toujours hors ligne) */
  durationSec: number;
}

export interface ScreenDto {
  id: string;
  organizationId: string | null;
  name: string;
  /** Lieu de l'écran : area (déduite de la zone), zone, emplacement exact. */
  area: { id: string; name: string } | null;
  zone: { id: string; name: string } | null;
  location: { id: string; name: string } | null;
  /** Planning propre à l'écran (sinon : celui de sa zone). */
  sleepSchedule: { id: string; name: string } | null;
  /** En veille selon son planning (dernier signal reçu). */
  sleeping: boolean;
  /** Logo seul affiché sur l'écran (touche du clavier, cf. LOGO_MODE_KEY). */
  logoMode: boolean;
  /** En ligne : connecté en temps réel et signal de vie reçu depuis moins de 2 minutes. */
  online: boolean;
  lastSeenAt: string | null;
  ipAddress: string | null;
  appVersion: string | null;
  resolution: string | null;
  createdAt: string;
}

export interface SleepScheduleDto {
  id: string;
  organizationId: string;
  name: string;
  rules: SleepRuleDto[];
  zoneCount: number;
  screenCount: number;
}

export interface AssignmentDto {
  id: string;
  roleId: string;
  roleKey: string | null;
  roleName: string;
  /** null = toutes les entités */
  organizationId: string | null;
  allZones: boolean;
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
}

export interface UserDto {
  id: string;
  email: string;
  name: string;
  active: boolean;
  assignments: AssignmentDto[];
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuditLogDto {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: Record<string, unknown> | null;
  user: { id: string; name: string } | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface AuditPageDto {
  items: AuditLogDto[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SafetyDto {
  id: string;
  /** ENTITY = compteur général de l'entité ; sinon compteur d'une area, d'une zone ou d'un emplacement */
  placeKind: 'ENTITY' | 'area' | 'zone' | 'location';
  placeId: string | null;
  /** Peut modifier ce compteur (droits sur ce lieu). */
  canManage: boolean;
  lastAccidentAt: string;
  recordDays: number;
  visible: boolean;
  /** Jours sans accident à ce jour (calculé par le serveur). */
  currentDays: number;
}

/** Compteurs pour le menu (contenus en attente de validation). */
export interface ContentStatsDto {
  pendingAnnouncements: number;
  pendingVideos: number;
  pendingDocuments: number;
  pendingAlerts: number;
  /** Dates importantes à venir pas encore traitées (suggestions de contenu). */
  suggestions: number;
  /** Écrans hors ligne (supervision). */
  offlineScreens: number;
  /** Propositions « employé du mois » en attente de décision. */
  pendingNominations: number;
}

export interface RoleDto {
  id: string;
  /** Rôle système (SUPER_ADMIN, ADMIN…) ; null = rôle personnalisé */
  key: string | null;
  name: string;
  description: string | null;
  /** GLOBAL : utilisable dans toutes les entités ; ENTITY : propre à une entité */
  scope: 'GLOBAL' | 'ENTITY';
  organizationId: string | null;
  locked: boolean;
  permissions: string[];
  /** Nombre d'attributions (utilisateurs) */
  userCount: number;
}

export interface OrganizationDto {
  id: string;
  code: string;
  name: string;
  /** Pays (code DZ, QA…) : détermine les dates importantes proposées. */
  country: CountryCode | null;
  timezone: string;
  active: boolean;
  zoneCount: number;
  screenCount: number;
}

export interface AlertDto extends Omit<PlayerAlert, 'activatedAt'> {
  organizationId: string;
  status: AlertStatus;
  /** Lieux visés (tout vide = toute l'entité) */
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
  createdAt: string;
  createdBy: { id: string; name: string } | null;
  /** Mise à l'écran (null tant qu'elle n'est pas validée) ; activatedBy = valideur */
  activatedAt: string | null;
  activatedBy: { id: string; name: string } | null;
  /** Retrait, refus ou annulation */
  clearedAt: string | null;
  clearedBy: { id: string; name: string } | null;
  rejectReason: string | null;
  /** Actions permises à l'utilisateur connecté */
  can: { approve: boolean; reject: boolean; cancel: boolean; clear: boolean };
}

// ---------------------------------------------------------------------
// Suggestions de contenu (dates importantes à venir)
// ---------------------------------------------------------------------
export type SuggestionStatus = 'NEW' | 'USED' | 'DISMISSED';
export type SuggestionType = 'IMPORTANT' | 'CONGRATS' | 'DAY_OFF' | 'EVENT';

export interface SuggestionDto {
  /** Identifiant de l'occasion (catalogue) ou « custom:<id> » (date ajoutée par les RH). */
  key: string;
  /** AAAA-MM-JJ */
  date: string;
  /** Dans combien de jours (0 = aujourd'hui). */
  daysLeft: number;
  name: Record<Language, string>;
  /** Date ajoutée par les RH (et non issue du calendrier intégré). */
  custom: boolean;
  /** Date de l'Hégire : peut varier d'un jour. */
  approximate: boolean;
  /** Modèle d'annonce proposé. */
  type: SuggestionType;
  /** Jours fériés (journée off) ; 0 sinon. */
  daysOff: number;
  /** Affichage proposé : du jour (date - showBefore) au jour (date + showAfter). */
  showBefore: number;
  showAfter: number;
  /** Annonce modèle par langue (une date ajoutée par les RH n'en a qu'une). */
  texts: Partial<Record<Language, { title: string; body: string }>>;
  /** Date confirmée par la vérification en ligne du calendrier. */
  verified: boolean;
  /** Jour férié trouvé en ligne, absent du calendrier intégré (nouvelle fête officielle…). */
  online: boolean;
  status: SuggestionStatus;
  /** Annonce créée à partir de cette suggestion. */
  contentId: string | null;
}

export interface SuggestionsDto {
  country: CountryCode | null;
  /** Période couverte, en mois (1 à 12, réglable par entité). */
  horizonMonths: number;
  /** Dates « proches » (pastille du menu) : 15 jours. */
  soonDays: number;
  /** Peut changer la période (droit « publier sans validation »). */
  canConfigure: boolean;
  /** Vérification en ligne du calendrier (chaque matin ou à la demande). */
  sync: CalendarSyncDto;
  items: SuggestionDto[];
}

export interface CalendarSyncDto {
  /** Dernière vérification (null : jamais faite). */
  lastRunAt: string | null;
  /** Vrai si toutes les sources ont répondu. */
  ok: boolean | null;
  /** Fêtes islamiques et jours fériés vérifiés lors de la dernière vérification. */
  hijriCount: number;
  holidayCount: number;
  /** Problèmes rencontrés (textes en français, traduits à l'affichage). */
  errors: string[];
  /** Vérification automatique chaque matin. */
  autoEnabled: boolean;
  /** Heure de la vérification automatique (heure du serveur). */
  autoHour: number;
  /** Une vérification est en cours. */
  running: boolean;
}

/** Date importante ajoutée par les RH (répétée chaque année ou non). */
export interface CustomOccasionDto {
  id: string;
  name: string;
  /** AAAA-MM-JJ */
  date: string;
  yearly: boolean;
  type: SuggestionType;
  daysOff: number;
  language: Language;
  title: string;
  body: string;
}

// ---------------------------------------------------------------------
// Adresses IP autorisées pour l'appairage des écrans
// ---------------------------------------------------------------------
export interface AllowedNetworkDto {
  id: string;
  /** Adresse (192.168.1.20) ou plage CIDR (41.200.10.0/24) */
  value: string;
  label: string;
  createdAt: string;
}

export interface AllowedNetworksDto {
  items: AllowedNetworkDto[];
  /** Appareils refusés récemment (adresses absentes de la liste), pour les autoriser en un clic. */
  refused: Array<{ ip: string; at: string; count: number }>;
  /** Adresse IP vue par le serveur pour la personne connectée. */
  yourIp: string | null;
}

// ---------------------------------------------------------------------
// Proverbes et idée du jour (back-office)
// ---------------------------------------------------------------------
export interface ProverbDto {
  id: string;
  text: string;
  author: string;
  language: Language;
  source: ProverbSource;
  active: boolean;
  createdAt: string;
}

export interface ProverbListDto {
  items: ProverbDto[];
  /** Nombre total correspondant à la recherche (la liste est limitée). */
  total: number;
  /** Proverbes actifs de l'entité (tous). */
  activeCount: number;
}

export interface DailyIdeaDto {
  id: string;
  text: string;
  employeeName: string;
  department: string;
  language: Language;
  active: boolean;
  startAt: string | null;
  endAt: string | null;
  /** Lieux où l'idée s'affiche (tout vide = toute l'entité). */
  places: PlaceSet;
  /** Peut modifier / supprimer cette idée (droits sur ses lieux). */
  canEdit: boolean;
  createdAt: string;
}

export interface InspirationSettingsDto {
  proverbsEnabled: boolean;
  ideasEnabled: boolean;
  proverbsInRow: number;
  ideasInRow: number;
  everyNContents: number;
  durationSec: number;
  ideaEmail: string;
  qrImageId: string | null;
  qrImageUrl: string | null;
  onlineSyncEnabled: boolean;
  lastOnlineSyncAt: string | null;
  /** Lieux où s'affichent les proverbes (tout vide = toute l'entité). */
  proverbPlaces: PlaceSet;
  /** Peut gérer proverbes et enchaînement (droit sur toute l'entité). */
  canManageAll: boolean;
}

/** Résultat d'un import (Excel, bibliothèque, en ligne). */
export interface ProverbImportResult {
  added: number;
  /** Déjà présents (même texte) */
  duplicates: number;
  /** Lignes ignorées (texte vide, langue inconnue…) */
  invalid: number;
}

// ---------------------------------------------------------------------
// Employé du mois (back-office)
// ---------------------------------------------------------------------
export interface NominationDto {
  id: string;
  month: string;
  fullName: string;
  jobTitle: string;
  department: string;
  photoId: string | null;
  photoUrl: string | null;
  reason: NominationReason;
  details: string;
  /** Lieu de travail de l'employé (tout vide = non précisé). */
  workplace: PlaceSet;
  /** Lieux d'affichage du lauréat (tout vide = toute l'entité). */
  displayPlaces: PlaceSet;
  status: NominationStatus;
  proposedBy: { id: string; name: string };
  createdAt: string;
  decidedBy: { id: string; name: string } | null;
  decidedAt: string | null;
  decisionNote: string;
  displayFrom: string | null;
  displayUntil: string | null;
  /** Actions permises à l'utilisateur connecté. */
  /** Affichage du lauréat activé (false = retiré des écrans sans annuler la décision). */
  displayEnabled: boolean;
  can: { edit: boolean; delete: boolean; decide: boolean };
}
