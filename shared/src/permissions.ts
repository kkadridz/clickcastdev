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
export const PERMISSION_GROUPS = [
  {
    key: 'announcements',
    label: 'Annonces',
    permissions: [
      { key: 'announcements.view', label: 'Voir' },
      { key: 'announcements.edit', label: 'Créer et modifier (soumettre à validation)' },
      { key: 'announcements.delete', label: 'Supprimer' },
      { key: 'announcements.approve', label: 'Valider / refuser' },
      { key: 'announcements.publish', label: 'Publier sans validation' },
    ],
  },
  {
    key: 'videos',
    label: 'Vidéos',
    permissions: [
      { key: 'videos.view', label: 'Voir' },
      { key: 'videos.edit', label: 'Créer et modifier (soumettre à validation)' },
      { key: 'videos.delete', label: 'Supprimer' },
      { key: 'videos.approve', label: 'Valider / refuser' },
      { key: 'videos.publish', label: 'Publier sans validation' },
    ],
  },
  {
    key: 'ticker',
    label: 'Bandeau défilant',
    permissions: [
      { key: 'ticker.view', label: 'Voir' },
      { key: 'ticker.manage', label: 'Ajouter, modifier, activer, supprimer' },
    ],
  },
  {
    key: 'group',
    label: 'Messages de groupe',
    permissions: [{ key: 'content.group', label: 'Diffuser un contenu sur plusieurs entités' }],
  },
  {
    key: 'inspiration',
    label: 'Proverbes et idée du jour',
    permissions: [{ key: 'inspiration.manage', label: 'Gérer les proverbes, les idées du jour et leur enchaînement' }],
  },
  {
    key: 'employeeOfMonth',
    label: 'Employé du mois',
    permissions: [
      { key: 'employeeOfMonth.propose', label: 'Proposer un employé (avec motif)' },
      { key: 'employeeOfMonth.decide', label: 'Voir toutes les propositions et choisir les lauréats' },
    ],
  },
  {
    key: 'alerts',
    label: 'Alerte urgente',
    permissions: [
      { key: 'alerts.trigger', label: 'Déclencher (soumis à validation)' },
      { key: 'alerts.approve', label: 'Valider / refuser, déclencher sans validation' },
      { key: 'alerts.clear', label: 'Retirer' },
    ],
  },
  {
    key: 'screens',
    label: 'Écrans',
    permissions: [
      { key: 'screens.view', label: 'Voir la supervision' },
      { key: 'screens.manage', label: 'Associer, modifier, retirer' },
    ],
  },
  { key: 'zones', label: 'Zones', permissions: [{ key: 'zones.manage', label: 'Créer, modifier, supprimer' }] },
  { key: 'schedules', label: 'Mise en veille', permissions: [{ key: 'schedules.manage', label: 'Gérer les plannings' }] },
  {
    key: 'safety',
    label: 'Jours sans accident',
    permissions: [
      { key: 'safety.view', label: 'Voir' },
      { key: 'safety.manage', label: 'Modifier, déclarer un accident' },
    ],
  },
  { key: 'audit', label: 'Historique', permissions: [{ key: 'audit.view', label: 'Consulter' }] },
  { key: 'users', label: 'Utilisateurs', permissions: [{ key: 'users.manage', label: 'Gérer les comptes et leurs rôles' }] },
  { key: 'roles', label: 'Rôles', permissions: [{ key: 'roles.manage', label: 'Créer et modifier les rôles' }] },
  { key: 'organizations', label: 'Entités', permissions: [{ key: 'organizations.manage', label: 'Créer et modifier les entités' }] },
] as const;

export type Permission = (typeof PERMISSION_GROUPS)[number]['permissions'][number]['key'];
export const ALL_PERMISSIONS: Permission[] = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));
export const isPermission = (p: string): p is Permission => (ALL_PERMISSIONS as string[]).includes(p);

/** Privilèges qui n'ont de sens que pour un rôle utilisable dans toutes les entités. */
export const GLOBAL_ONLY_PERMISSIONS: Permission[] = ['organizations.manage', 'content.group'];

// ---------------------------------------------------------------------
// Rôles système (créés automatiquement ; privilèges modifiables sauf Super Admin)
// ---------------------------------------------------------------------
export const SYSTEM_ROLE_KEYS = ['SUPER_ADMIN', 'ADMIN', 'PUBLISHER', 'EDITOR', 'VIEWER', 'DEVICE_MANAGER', 'MANAGER', 'DIRECTION'] as const;
export type SystemRoleKey = (typeof SYSTEM_ROLE_KEYS)[number];

const VIEW: Permission[] = ['announcements.view', 'videos.view', 'ticker.view', 'screens.view', 'safety.view'];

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
      'ticker.manage', 'alerts.trigger', 'alerts.approve', 'alerts.clear', 'safety.manage', 'audit.view',
      'inspiration.manage', 'employeeOfMonth.decide',
    ],
  },
  EDITOR: {
    name: 'Editor',
    label: 'Éditeur',
    description: 'Crée annonces, vidéos et alertes et les soumet à validation ; gère le bandeau, les proverbes et les idées du jour',
    permissions: [
      ...VIEW,
      'announcements.edit', 'announcements.delete', 'videos.edit', 'videos.delete', 'ticker.manage', 'alerts.trigger', 'alerts.clear',
      'inspiration.manage',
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
  allZones: boolean;
  zoneIds: string[];
  permissions: Permission[];
}

/** Ciblage d'un contenu : toute l'entité, certaines zones, ou plusieurs entités (groupe). */
export const TARGET_MODES = ['ENTITY', 'ZONES', 'GROUP'] as const;
export type TargetMode = (typeof TARGET_MODES)[number];
export interface Target {
  organizationId: string;
  targetMode: TargetMode;
  zoneIds: string[];
  organizationIds: string[];
}

/** Zones accessibles : toutes, une liste, ou aucune (null). */
export type ZoneScope = 'ALL' | string[] | null;

export class Access {
  constructor(public readonly grants: GrantDto[]) {}

  private matching(perm: Permission, orgId: string) {
    return this.grants.filter((g) => g.permissions.includes(perm) && (g.organizationId === null || g.organizationId === orgId));
  }

  /** A le privilège dans cette entité (sur au moins une zone). */
  can(perm: Permission, orgId: string): boolean {
    return this.matching(perm, orgId).length > 0;
  }

  /** A le privilège dans TOUTES les entités (attribution « toutes les entités », toutes zones). */
  canGlobally(perm: Permission): boolean {
    return this.grants.some((g) => g.organizationId === null && g.allZones && g.permissions.includes(perm));
  }

  /** Zones de l'entité où le privilège s'applique. */
  zoneScope(perm: Permission, orgId: string): ZoneScope {
    const grants = this.matching(perm, orgId);
    if (grants.length === 0) return null;
    if (grants.some((g) => g.allZones)) return 'ALL';
    return [...new Set(grants.flatMap((g) => g.zoneIds))];
  }

  /** A le privilège sur toute l'entité (toutes les zones). */
  canWholeOrg(perm: Permission, orgId: string): boolean {
    return this.zoneScope(perm, orgId) === 'ALL';
  }

  /** Peut agir (créer, modifier, valider…) sur un contenu ayant ce ciblage. */
  canActOn(perm: Permission, target: Target): boolean {
    const scope = this.zoneScope(perm, target.organizationId);
    if (scope === null) return false;
    if (target.targetMode === 'ZONES') return scope === 'ALL' || target.zoneIds.every((z) => scope.includes(z));
    if (target.targetMode === 'ENTITY') return scope === 'ALL';
    // Message de groupe : privilège "groupe" + droit complet dans chaque entité visée.
    return (
      this.can('content.group', target.organizationId) &&
      [target.organizationId, ...target.organizationIds].every((o) => this.canWholeOrg(perm, o))
    );
  }

  /** Peut voir un contenu diffusé dans cette entité (dont ceux qui passent sur ses écrans). */
  canSee(perm: Permission, orgId: string, target: Pick<Target, 'targetMode' | 'zoneIds'>): boolean {
    const scope = this.zoneScope(perm, orgId);
    if (scope === null) return false;
    if (scope === 'ALL' || target.targetMode !== 'ZONES') return true;
    return target.zoneIds.some((z) => scope.includes(z));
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
