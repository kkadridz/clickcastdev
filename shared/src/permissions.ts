/**
 * Privilèges et rôles.
 *
 * Un rôle est une liste de privilèges (ex. "announcements.approve").
 * Un utilisateur reçoit des rôles par des « attributions » : pour une entité
 * (ou toutes) et pour toutes les zones de l'entité (ou certaines seulement).
 *
 * La classe Access (ci-dessous) répond à la question « cet utilisateur peut-il
 * faire telle action, dans telle entité, sur telles zones ? ». Elle est utilisée
 * à l'identique par le serveur (qui fait foi) et par l'interface (qui masque
 * les boutons inutiles).
 */

// ---------------------------------------------------------------------
// Catalogue des privilèges (affiché dans « Rôles et privilèges »)
// ---------------------------------------------------------------------
export const PERMISSION_SECTIONS = [
  { key: 'content', label: 'Contenus diffusés' },
  { key: 'devices', label: 'Écrans et lieux' },
  { key: 'safety', label: 'Sécurité' },
  { key: 'admin', label: 'Administration' },
] as const;
export type PermissionSection = (typeof PERMISSION_SECTIONS)[number]['key'];

export const PERMISSION_GROUPS = [
  {
    key: 'announcements',
    section: 'content',
    label: 'Annonces',
    permissions: [
      { key: 'announcements.view', label: 'Voir', hint: 'Consulter la liste des annonces et leur aperçu.' },
      { key: 'announcements.edit', label: 'Créer et modifier (soumettre à validation)', hint: 'Les annonces créées attendent la validation d’une personne autorisée.' },
      { key: 'announcements.delete', label: 'Supprimer', hint: 'Une annonce déjà diffusée ne peut être supprimée que par une personne qui peut aussi la valider ou la publier.' },
      { key: 'announcements.approve', label: 'Valider / refuser', hint: 'Valider ou refuser les annonces des autres, et activer / désactiver leur affichage.' },
      { key: 'announcements.publish', label: 'Publier sans validation', hint: 'Les annonces de cette personne sont diffusées directement, sans passer par la validation.' },
    ],
  },
  {
    key: 'suggestions',
    section: 'content',
    label: 'Suggestions et calendrier',
    permissions: [
      { key: 'suggestions.use', label: 'Utiliser les suggestions', hint: 'Voir les suggestions de contenu (fêtes, journées mondiales…), en faire des annonces, ajouter ses propres dates.' },
      { key: 'suggestions.configure', label: 'Régler les suggestions et le calendrier en ligne', hint: 'Choisir les pays et les catégories suivis, lancer la synchronisation du calendrier.' },
    ],
  },
  {
    key: 'videos',
    section: 'content',
    label: 'Vidéos',
    permissions: [
      { key: 'videos.view', label: 'Voir', hint: 'Consulter la liste des vidéos.' },
      { key: 'videos.edit', label: 'Créer et modifier (soumettre à validation)', hint: 'Envoyer une vidéo et la soumettre à validation.' },
      { key: 'videos.delete', label: 'Supprimer', hint: 'Une vidéo déjà diffusée ne peut être supprimée que par une personne qui peut aussi la valider ou la publier.' },
      { key: 'videos.approve', label: 'Valider / refuser', hint: 'Valider ou refuser les vidéos des autres, et activer / désactiver leur affichage.' },
      { key: 'videos.publish', label: 'Publier sans validation', hint: 'Les vidéos de cette personne sont diffusées directement.' },
    ],
  },
  {
    key: 'documents',
    section: 'content',
    label: 'Présentations (PDF)',
    permissions: [
      { key: 'documents.view', label: 'Voir', hint: 'Consulter la liste des présentations et les présenter en plein écran.' },
      { key: 'documents.edit', label: 'Créer et modifier (soumettre à validation)', hint: 'Envoyer un PDF et le soumettre à validation.' },
      { key: 'documents.delete', label: 'Supprimer', hint: 'Une présentation déjà diffusée ne peut être supprimée que par une personne qui peut aussi la valider ou la publier.' },
      { key: 'documents.approve', label: 'Valider / refuser', hint: 'Valider ou refuser les présentations des autres, et activer / désactiver leur affichage.' },
      { key: 'documents.publish', label: 'Publier sans validation', hint: 'Les présentations de cette personne sont diffusées directement.' },
    ],
  },
  {
    key: 'ticker',
    section: 'content',
    label: 'Bandeau défilant',
    permissions: [
      { key: 'ticker.view', label: 'Voir', hint: 'Consulter les messages du bandeau.' },
      { key: 'ticker.manage', label: 'Ajouter, modifier, activer, supprimer', hint: 'Gérer les messages du bandeau et leur ordre.' },
      { key: 'ticker.toggleAll', label: 'Activer / désactiver tout le bandeau', hint: 'Interrupteur général : afficher ou masquer le bandeau sur tous les écrans de l’entité.' },
    ],
  },
  {
    key: 'group',
    section: 'content',
    label: 'Messages de groupe',
    permissions: [{ key: 'content.group', label: 'Diffuser un contenu sur plusieurs entités', hint: 'Envoyer une même annonce ou vidéo dans plusieurs entités à la fois.' }],
  },
  {
    key: 'inspiration',
    section: 'content',
    label: 'Proverbes et idée du jour',
    permissions: [{ key: 'inspiration.manage', label: 'Gérer les proverbes, les idées du jour et leur enchaînement', hint: 'Ajouter, importer, activer les proverbes et idées du jour, et régler leur fréquence.' }],
  },
  {
    key: 'employeeOfMonth',
    section: 'content',
    label: 'Employé du mois',
    permissions: [
      { key: 'employeeOfMonth.propose', label: 'Proposer un employé (avec motif)', hint: 'Proposer un collaborateur ; la personne ne voit que ses propres propositions.' },
      { key: 'employeeOfMonth.decide', label: 'Voir toutes les propositions et choisir les lauréats', hint: 'Choisir les lauréats, qui sont alors affichés sur les écrans.' },
    ],
  },
  {
    key: 'screens',
    section: 'devices',
    label: 'Écrans',
    permissions: [
      { key: 'screens.view', label: 'Voir la supervision', hint: 'Voir les écrans, s’ils sont en ligne ou hors ligne, et l’historique des coupures.' },
      { key: 'screens.manage', label: 'Associer, modifier, retirer', hint: 'Associer un nouvel écran avec son code, le renommer, changer sa zone, le retirer.' },
      { key: 'screens.contents', label: 'Retirer / remettre un contenu sur un écran précis', hint: 'Dans « Contenus » d’un écran : enlever une annonce ou une vidéo de cet écran seulement.' },
      { key: 'screens.networks', label: 'Gérer les adresses IP autorisées', hint: 'Choisir depuis quels réseaux les écrans peuvent se connecter (toutes les entités).' },
    ],
  },
  { key: 'zones', section: 'devices', label: 'Zones', permissions: [{ key: 'zones.manage', label: 'Créer, modifier, supprimer', hint: 'Gérer les areas, les zones et les emplacements exacts de l’entité.' }] },
  { key: 'schedules', section: 'devices', label: 'Mise en veille', permissions: [{ key: 'schedules.manage', label: 'Gérer les plannings', hint: 'Créer les plannings qui éteignent les écrans (écran noir) la nuit ou hors heures de travail.' }] },
  {
    key: 'alerts',
    section: 'safety',
    label: 'Alerte urgente',
    permissions: [
      { key: 'alerts.trigger', label: 'Déclencher (soumis à validation)', hint: 'Préparer une alerte ; elle s’affiche après validation.' },
      { key: 'alerts.approve', label: 'Valider / refuser, déclencher sans validation', hint: 'Afficher immédiatement une alerte sur les écrans, ou valider celle d’un autre.' },
      { key: 'alerts.clear', label: 'Retirer', hint: 'Retirer l’alerte en cours pour revenir à l’affichage normal.' },
    ],
  },
  {
    key: 'safety',
    section: 'safety',
    label: 'Jours sans accident',
    permissions: [
      { key: 'safety.view', label: 'Voir', hint: 'Consulter les compteurs de jours sans accident.' },
      { key: 'safety.manage', label: 'Modifier, déclarer un accident', hint: 'Créer et modifier les compteurs, remettre un compteur à zéro.' },
    ],
  },
  { key: 'audit', section: 'admin', label: 'Historique', permissions: [{ key: 'audit.view', label: 'Consulter', hint: 'Voir qui a fait quoi et quand.' }] },
  { key: 'users', section: 'admin', label: 'Utilisateurs', permissions: [{ key: 'users.manage', label: 'Gérer les comptes et leurs rôles', hint: 'Créer les comptes, leur attribuer des rôles, les désactiver.' }] },
  { key: 'roles', section: 'admin', label: 'Rôles', permissions: [{ key: 'roles.manage', label: 'Créer et modifier les rôles', hint: 'Modifier cette page. On ne peut donner que des privilèges que l’on possède soi-même.' }] },
  { key: 'organizations', section: 'admin', label: 'Entités', permissions: [{ key: 'organizations.manage', label: 'Créer et modifier les entités', hint: 'Créer, renommer ou supprimer les entités (pays, sites).' }] },
] as const;

export type Permission = (typeof PERMISSION_GROUPS)[number]['permissions'][number]['key'];
export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));
export const isPermission = (p: string): p is Permission => (ALL_PERMISSIONS as string[]).includes(p);

/** Privilèges qui n'ont de sens que pour un rôle utilisable dans toutes les entités. */
export const GLOBAL_ONLY_PERMISSIONS: Permission[] = ['organizations.manage', 'content.group', 'screens.networks'];

/**
 * Dépendances : un privilège n'est utile qu'avec ceux qu'il demande (ex. « Modifier »
 * sans « Voir » n'a pas de sens). L'écran des rôles coche automatiquement les
 * privilèges demandés, et décoche ceux qui en dépendent.
 */
export const PERMISSION_REQUIRES: Partial<Record<Permission, Permission[]>> = {
  'announcements.edit': ['announcements.view'],
  'announcements.delete': ['announcements.view'],
  'announcements.approve': ['announcements.view'],
  'announcements.publish': ['announcements.view'],
  'suggestions.use': ['announcements.view'],
  'suggestions.configure': ['suggestions.use'],
  'videos.edit': ['videos.view'],
  'videos.delete': ['videos.view'],
  'videos.approve': ['videos.view'],
  'videos.publish': ['videos.view'],
  'documents.edit': ['documents.view'],
  'documents.delete': ['documents.view'],
  'documents.approve': ['documents.view'],
  'documents.publish': ['documents.view'],
  'ticker.manage': ['ticker.view'],
  'ticker.toggleAll': ['ticker.manage'],
  'screens.manage': ['screens.view'],
  'screens.contents': ['screens.view'],
  'screens.networks': ['screens.manage'],
  'safety.manage': ['safety.view'],
};

/** Ajoute les privilèges demandés (récursivement). */
export function withRequirements(perms: Iterable<string>): Permission[] {
  const out = new Set<Permission>();
  const add = (p: Permission) => {
    if (out.has(p)) return;
    out.add(p);
    for (const r of PERMISSION_REQUIRES[p] ?? []) add(r);
  };
  for (const p of perms) if (isPermission(p)) add(p);
  return [...out];
}

/** Privilèges qui dépendent (directement ou non) de « perm ». */
export function dependentsOf(perm: Permission): Permission[] {
  const out = new Set<Permission>();
  const walk = (p: Permission) => {
    for (const [k, reqs] of Object.entries(PERMISSION_REQUIRES) as [Permission, Permission[]][]) {
      if (reqs.includes(p) && !out.has(k)) {
        out.add(k);
        walk(k);
      }
    }
  };
  walk(perm);
  return [...out];
}

// ---------------------------------------------------------------------
// Rôles système (créés automatiquement ; privilèges modifiables sauf Super Admin)
// ---------------------------------------------------------------------
export const SYSTEM_ROLE_KEYS = ['SUPER_ADMIN', 'ADMIN', 'PUBLISHER', 'EDITOR', 'VIEWER', 'DEVICE_MANAGER', 'MANAGER', 'DIRECTION'] as const;
export type SystemRoleKey = (typeof SYSTEM_ROLE_KEYS)[number];

const VIEW: Permission[] = ['announcements.view', 'videos.view', 'documents.view', 'ticker.view', 'screens.view', 'safety.view'];

export const SYSTEM_ROLES: Record<SystemRoleKey, { name: string; label: string; description: string; permissions: Permission[] }> = {
  SUPER_ADMIN: {
    name: 'Super Admin',
    label: 'Super administrateur',
    description: 'Tout, sur toutes les entités (rôle verrouillé)',
    permissions: ALL_PERMISSIONS,
  },
  ADMIN: {
    name: 'Admin',
    label: 'Administrateur',
    description: 'Tout dans son entité : contenus, écrans, zones, veille, utilisateurs, rôles',
    permissions: ALL_PERMISSIONS.filter((p) => !GLOBAL_ONLY_PERMISSIONS.includes(p)),
  },
  PUBLISHER: {
    name: 'Publisher',
    label: 'Publieur',
    description: 'Valide ou refuse les contenus et les alertes, publie directement, gère bandeau, alertes, compteur sécurité, proverbes ; choisit l’employé du mois',
    permissions: [
      ...VIEW,
      'announcements.edit', 'announcements.delete', 'announcements.approve', 'announcements.publish',
      'videos.edit', 'videos.delete', 'videos.approve', 'videos.publish',
      'documents.edit', 'documents.delete', 'documents.approve', 'documents.publish',
      'ticker.manage', 'ticker.toggleAll', 'alerts.trigger', 'alerts.approve', 'alerts.clear', 'safety.manage', 'audit.view',
      'inspiration.manage', 'employeeOfMonth.decide', 'suggestions.use', 'suggestions.configure', 'screens.contents',
    ],
  },
  EDITOR: {
    name: 'Editor',
    label: 'Éditeur',
    description: 'Crée annonces, vidéos et alertes et les soumet à validation ; gère le bandeau, les proverbes et les idées du jour',
    permissions: [
      ...VIEW,
      'announcements.edit', 'announcements.delete', 'videos.edit', 'videos.delete', 'documents.edit', 'documents.delete', 'ticker.manage', 'alerts.trigger', 'alerts.clear',
      'inspiration.manage', 'suggestions.use',
    ],
  },
  VIEWER: {
    name: 'Viewer',
    label: 'Lecteur',
    description: 'Consultation seule : contenus et état des écrans',
    permissions: VIEW,
  },
  DEVICE_MANAGER: {
    name: 'Device Manager',
    label: 'Gestionnaire d’écrans',
    description: 'Écrans, zones et mise en veille, sans modifier les contenus',
    permissions: [...VIEW, 'screens.manage', 'zones.manage', 'schedules.manage'],
  },
  MANAGER: {
    name: 'Manager',
    label: 'Manager',
    description: 'Propose des employés du mois, avec motif',
    permissions: ['employeeOfMonth.propose'],
  },
  DIRECTION: {
    name: 'Direction',
    label: 'Direction',
    description: 'Choisit l’employé du mois parmi les propositions des managers',
    permissions: [...VIEW, 'employeeOfMonth.propose', 'employeeOfMonth.decide'],
  },
};

// ---------------------------------------------------------------------
// Calcul des droits
// ---------------------------------------------------------------------

/** Une attribution, vue par le calcul des droits. */
export interface GrantDto {
  roleId: string;
  roleKey: string | null;
  roleName: string;
  /** null = toutes les entités */
  organizationId: string | null;
  /** true = tous les lieux de l'entité ; sinon seulement les areas / zones / emplacements listés */
  allZones: boolean;
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
  permissions: Permission[];
}

/**
 * Ciblage d'un contenu : toute l'entité, certains lieux (mode « ZONES » : areas,
 * zones et/ou emplacements exacts), ou plusieurs entités (groupe).
 */
export const TARGET_MODES = ['ENTITY', 'ZONES', 'GROUP'] as const;
export type TargetMode = (typeof TARGET_MODES)[number];

/** Ensemble de lieux : areas, zones et emplacements exacts. */
export interface PlaceSet {
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
}

export interface Target extends PlaceSet {
  organizationId: string;
  targetMode: TargetMode;
  organizationIds: string[];
}

/** Lieux de l'entité : qui contient quoi (Area → Zone → Emplacement exact). */
export interface PlacesIndex {
  zonesOfArea: Record<string, string[]>;
  areaOfZone: Record<string, string>;
  locationsOfZone: Record<string, string[]>;
  zoneOfLocation: Record<string, string>;
}

/** Construit l'index à partir des zones et emplacements de l'entité. */
export function buildPlacesIndex(zones: Array<{ id: string; areaId: string }>, locations: Array<{ id: string; zoneId: string }>): PlacesIndex {
  const index: PlacesIndex = { zonesOfArea: {}, areaOfZone: {}, locationsOfZone: {}, zoneOfLocation: {} };
  for (const z of zones) {
    (index.zonesOfArea[z.areaId] ??= []).push(z.id);
    index.areaOfZone[z.id] = z.areaId;
  }
  for (const l of locations) {
    (index.locationsOfZone[l.zoneId] ??= []).push(l.id);
    index.zoneOfLocation[l.id] = l.zoneId;
  }
  return index;
}

/** Zones concernées par un ensemble de lieux (une area → ses zones, un emplacement → sa zone). */
export function targetZones(target: PlaceSet, places: PlacesIndex | null): string[] {
  const zones = new Set(target.zoneIds);
  for (const a of target.areaIds ?? []) for (const z of places?.zonesOfArea[a] ?? []) zones.add(z);
  for (const l of target.locationIds ?? []) {
    const z = places?.zoneOfLocation[l];
    if (z) zones.add(z);
  }
  return [...zones];
}

export type PlaceKind = 'area' | 'zone' | 'location';
export const emptyPlaces = (): PlaceSet => ({ areaIds: [], zoneIds: [], locationIds: [] });
/** Ensemble vide = toute l'entité. */
export const isEmptyPlaces = (p: PlaceSet) => p.areaIds.length + p.zoneIds.length + p.locationIds.length === 0;

/** Lieux enregistrés en texte JSON (proverbes, idées, employé du mois) ; vide ou invalide = toute l'entité. */
export function parsePlaces(text: string | null | undefined): PlaceSet {
  if (!text) return emptyPlaces();
  try {
    const v = JSON.parse(text) as Partial<PlaceSet>;
    const ids = (x: unknown) => (Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : []);
    return { areaIds: ids(v.areaIds), zoneIds: ids(v.zoneIds), locationIds: ids(v.locationIds) };
  } catch {
    return emptyPlaces();
  }
}
export const serializePlaces = (p: PlaceSet) => (isEmptyPlaces(p) ? '' : JSON.stringify({ areaIds: p.areaIds, zoneIds: p.zoneIds, locationIds: p.locationIds }));

/**
 * Un contenu destiné à « set » passe-t-il sur un écran situé en « screen » (son area, sa zone,
 * son emplacement) ? Ensemble vide = toute l'entité ; screen = 'ALL' : prévisualisation de tout.
 */
export function placesMatchScreen(set: PlaceSet, screen: PlaceSet | 'ALL'): boolean {
  if (isEmptyPlaces(set) || screen === 'ALL') return true;
  return (
    set.areaIds.some((a) => screen.areaIds.includes(a)) ||
    set.zoneIds.some((z) => screen.zoneIds.includes(z)) ||
    set.locationIds.some((l) => screen.locationIds.includes(l))
  );
}

/** Périmètre d'un privilège : tous les lieux, certains lieux, ou aucun (null). */
export type PlaceScope = 'ALL' | PlaceSet | null;

export class Access {
  /** Lieux de l'entité courante (nécessaire dès qu'un périmètre ou un ciblage porte sur des lieux). */
  places: PlacesIndex | null = null;

  constructor(public readonly grants: GrantDto[]) {}

  /** Renseigne les lieux de l'entité. */
  withPlaces(places: PlacesIndex | null): this {
    this.places = places;
    return this;
  }

  private matching(perm: Permission, orgId: string) {
    return this.grants.filter((g) => g.permissions.includes(perm) && (g.organizationId === null || g.organizationId === orgId));
  }

  /** A le privilège dans cette entité (sur au moins un lieu). */
  can(perm: Permission, orgId: string): boolean {
    return this.matching(perm, orgId).length > 0;
  }

  /** A le privilège dans TOUTES les entités (attribution « toutes les entités », tous lieux). */
  canGlobally(perm: Permission): boolean {
    return this.grants.some((g) => g.organizationId === null && g.allZones && g.permissions.includes(perm));
  }

  /** Lieux de l'entité où le privilège s'applique. */
  placeScope(perm: Permission, orgId: string): PlaceScope {
    const grants = this.matching(perm, orgId);
    if (grants.length === 0) return null;
    if (grants.some((g) => g.allZones)) return 'ALL';
    const set = emptyPlaces();
    for (const g of grants) {
      set.areaIds.push(...g.areaIds);
      set.zoneIds.push(...g.zoneIds);
      set.locationIds.push(...g.locationIds);
    }
    return { areaIds: [...new Set(set.areaIds)], zoneIds: [...new Set(set.zoneIds)], locationIds: [...new Set(set.locationIds)] };
  }

  /** A le privilège sur toute l'entité (tous les lieux). */
  canWholeOrg(perm: Permission, orgId: string): boolean {
    return this.placeScope(perm, orgId) === 'ALL';
  }

  /**
   * Un lieu est-il entièrement dans le périmètre ?
   *  - area : donnée dans le périmètre, ou toutes ses zones le sont ;
   *  - zone : donnée, ou son area l'est ;
   *  - emplacement : donné, ou sa zone l'est.
   */
  private covered(scope: PlaceScope, kind: PlaceKind, id: string): boolean {
    if (scope === 'ALL') return true;
    if (scope === null) return false;
    const idx = this.places;
    if (kind === 'location') return scope.locationIds.includes(id) || (!!idx?.zoneOfLocation[id] && this.covered(scope, 'zone', idx.zoneOfLocation[id]));
    if (kind === 'zone') return scope.zoneIds.includes(id) || (!!idx?.areaOfZone[id] && scope.areaIds.includes(idx.areaOfZone[id]));
    if (scope.areaIds.includes(id)) return true;
    const zones = idx?.zonesOfArea[id] ?? [];
    return zones.length > 0 && zones.every((z) => this.covered(scope, 'zone', z));
  }

  /** Un lieu touche-t-il le périmètre (lui-même, un lieu qu'il contient, ou un lieu qui le contient) ? */
  private overlaps(scope: PlaceScope, kind: PlaceKind, id: string): boolean {
    if (this.covered(scope, kind, id)) return true;
    if (scope === null || scope === 'ALL') return scope === 'ALL';
    const idx = this.places;
    if (kind === 'zone') return (idx?.locationsOfZone[id] ?? []).some((l) => scope.locationIds.includes(l));
    if (kind === 'area') return (idx?.zonesOfArea[id] ?? []).some((z) => this.overlaps(scope, 'zone', z));
    return false;
  }

  /** Le privilège s'applique-t-il entièrement à ce lieu ? (pour activer une case dans un arbre de lieux) */
  coversPlace(perm: Permission, orgId: string, kind: PlaceKind, id: string): boolean {
    return this.covered(this.placeScope(perm, orgId), kind, id);
  }

  /** Le privilège s'applique-t-il à tous ces lieux ? (ensemble vide = toute l'entité) */
  coversPlaces(perm: Permission, orgId: string, set: PlaceSet): boolean {
    const scope = this.placeScope(perm, orgId);
    if (scope === 'ALL') return true;
    if (scope === null || isEmptyPlaces(set)) return false;
    return (
      set.areaIds.every((a) => this.covered(scope, 'area', a)) &&
      set.zoneIds.every((z) => this.covered(scope, 'zone', z)) &&
      set.locationIds.every((l) => this.covered(scope, 'location', l))
    );
  }

  /** Le privilège touche-t-il au moins un de ces lieux ? (ensemble vide = toute l'entité : oui) */
  overlapsPlaces(perm: Permission, orgId: string, set: PlaceSet): boolean {
    const scope = this.placeScope(perm, orgId);
    if (scope === null) return false;
    if (scope === 'ALL' || isEmptyPlaces(set)) return true;
    return (
      set.areaIds.some((a) => this.overlaps(scope, 'area', a)) ||
      set.zoneIds.some((z) => this.overlaps(scope, 'zone', z)) ||
      set.locationIds.some((l) => this.overlaps(scope, 'location', l))
    );
  }

  /** Un écran (sa zone et son emplacement exact) est-il dans le périmètre ? Sans zone : toute l'entité requise. */
  coversScreen(perm: Permission, orgId: string, screen: { zoneId: string | null; locationId: string | null }): boolean {
    const scope = this.placeScope(perm, orgId);
    if (scope === 'ALL') return true;
    if (scope === null || !screen.zoneId) return false;
    return screen.locationId ? this.covered(scope, 'location', screen.locationId) : this.covered(scope, 'zone', screen.zoneId);
  }

  /** Peut agir (créer, modifier, valider…) sur un contenu ayant ce ciblage. */
  canActOn(perm: Permission, target: Target): boolean {
    if (target.targetMode === 'ZONES') return this.coversPlaces(perm, target.organizationId, target);
    if (target.targetMode === 'ENTITY') return this.canWholeOrg(perm, target.organizationId);
    // Message de groupe : privilège "groupe" + droit complet dans chaque entité visée.
    return (
      this.can('content.group', target.organizationId) &&
      [target.organizationId, ...target.organizationIds].every((o) => this.canWholeOrg(perm, o))
    );
  }

  /** Peut voir un contenu diffusé dans cette entité (dont ceux qui passent sur ses écrans). */
  canSee(perm: Permission, orgId: string, target: Pick<Target, 'targetMode' | 'areaIds' | 'zoneIds' | 'locationIds'>): boolean {
    if (!this.can(perm, orgId)) return false;
    if (target.targetMode !== 'ZONES') return true;
    return this.overlapsPlaces(perm, orgId, target);
  }

  /** Entités où l'utilisateur a au moins un droit ('ALL' = toutes). */
  organizations(): 'ALL' | string[] {
    if (this.grants.some((g) => g.organizationId === null)) return 'ALL';
    return [...new Set(this.grants.map((g) => g.organizationId!))];
  }

  hasOrganization(orgId: string): boolean {
    const orgs = this.organizations();
    return orgs === 'ALL' || orgs.includes(orgId);
  }

  /** Liste de tous les privilèges détenus dans une entité (toutes zones confondues). */
  permissionsIn(orgId: string): Set<Permission> {
    return new Set(this.grants.filter((g) => g.organizationId === null || g.organizationId === orgId).flatMap((g) => g.permissions));
  }

  isSuperAdmin(): boolean {
    return this.grants.some((g) => g.roleKey === 'SUPER_ADMIN' && g.organizationId === null);
  }
}
