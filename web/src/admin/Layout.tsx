/**
 * Mise en page du back-office : menu à gauche (à droite en arabe), barre du haut, contenu.
 *  - le menu dépend des privilèges dans l'entité courante ;
 *  - ceux qui peuvent valider voient le nombre de contenus en attente ;
 *  - un bandeau rouge rappelle sur toutes les pages qu'une alerte urgente est en cours.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import {
  Presentation,
  Activity,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Eye,
  History,
  KeyRound,
  Lightbulb,
  LogOut,
  Megaphone,
  MonitorSmartphone,
  Moon,
  Newspaper,
  Quote,
  ShieldCheck,
  Siren,
  Trophy,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { ADMIN_EVENTS, type ContentStatsDto, type Permission } from '@baladna/shared';
import { api } from '../lib/api';
import { cn } from '../slides/parts';
import { useAccess, useAuth, useUser } from './auth';
import { LanguageSwitcher, useT } from './i18n';
import { OrgSwitcher, useOrg } from './org';
import { closeAdminSocket, useActiveAlerts, useAdminEvent } from './realtime';
import { APP_NAME, APP_SLOGAN } from '../brand';


interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Affiché si l'un de ces privilèges est détenu dans l'entité courante. */
  perms: Permission[];
  /** Privilège à détenir pour toutes les entités (ex. gestion des entités). */
  global?: boolean;
  badge?: keyof ContentStatsDto;
  /** Élément en rouge (alerte urgente). */
  danger?: boolean;
  /** Lien hors back-office, ouvert dans un nouvel onglet (l'entité courante est ajoutée). */
  external?: boolean;
}

/** Menu regroupé par rubriques, comme dans les autres applications Baladna. */
const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Contenus',
    items: [
      { to: '/annonces', label: 'Annonces', icon: Megaphone, perms: ['announcements.view'], badge: 'pendingAnnouncements' },
      { to: '/suggestions', label: 'Suggestions', icon: Lightbulb, perms: ['suggestions.use'], badge: 'suggestions' },
      { to: '/bandeau', label: 'Bandeau défilant', icon: Newspaper, perms: ['ticker.view', 'ticker.manage'] },
      { to: '/videos', label: 'Vidéos', icon: Clapperboard, perms: ['videos.view'], badge: 'pendingVideos' },
      { to: '/presentations', label: 'Présentations', icon: Presentation, perms: ['documents.view'], badge: 'pendingDocuments' },
      { to: '/proverbes-idees', label: 'Proverbes et idées', icon: Quote, perms: ['inspiration.manage'] },
      { to: '/employe-du-mois', label: 'Employé du mois', icon: Trophy, perms: ['employeeOfMonth.propose', 'employeeOfMonth.decide'], badge: 'pendingNominations' },
      { to: '/securite', label: 'Jours sans accident', icon: ShieldCheck, perms: ['safety.view', 'safety.manage'] },
    ],
  },
  {
    title: 'Écrans',
    items: [
      { to: '/supervision', label: 'Supervision', icon: Activity, perms: ['screens.view', 'screens.manage'], badge: 'offlineScreens' },
      { to: '/ecrans', label: 'Écrans et zones', icon: MonitorSmartphone, perms: ['screens.view', 'screens.manage', 'zones.manage'] },
      { to: '/veille', label: 'Mise en veille', icon: Moon, perms: ['schedules.manage'] },
      // Aperçu du rendu d'un écran : s'ouvre dans un nouvel onglet
      { to: '/player/?preview=all', label: 'Aperçu de l’écran', icon: Eye, perms: ['announcements.view', 'screens.view'], external: true },
    ],
  },
  {
    title: 'Sécurité',
    items: [{ to: '/alerte', label: 'Alerte urgente', icon: Siren, perms: ['alerts.trigger', 'alerts.approve', 'alerts.clear'], danger: true, badge: 'pendingAlerts' }],
  },
  {
    title: 'Administration',
    items: [
      { to: '/utilisateurs', label: 'Utilisateurs', icon: Users, perms: ['users.manage'] },
      { to: '/roles', label: 'Rôles et privilèges', icon: KeyRound, perms: ['roles.manage'] },
      { to: '/entites', label: 'Entités', icon: Building2, perms: ['organizations.manage'], global: true },
      { to: '/historique', label: 'Historique', icon: History, perms: ['audit.view'] },
    ],
  },
];

/** Menu réduit (icônes seules) ou complet ; le choix est mémorisé dans le navigateur. */
function useCollapsed(): [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('baladna.menuCollapsed') === '1';
    } catch {
      return false;
    }
  });
  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem('baladna.menuCollapsed', c ? '0' : '1');
      } catch {
        /* stockage indisponible : le choix ne sera simplement pas mémorisé */
      }
      return !c;
    });
  return [collapsed, toggle];
}

/** Contenus en attente que l'utilisateur peut valider (rafraîchi à chaque page et toutes les minutes). */
const MENU_BADGES_EVENT = 'baladna:menu-badges';
/** Demande la mise à jour immédiate des pastilles du menu. */
export const refreshMenuBadges = () => window.dispatchEvent(new Event(MENU_BADGES_EVENT));

function usePendingStats(enabled: boolean) {
  const [stats, setStats] = useState<ContentStatsDto | null>(null);
  const location = useLocation();
  const load = useCallback(() => {
    if (enabled) api<ContentStatsDto>('/contents/stats').then(setStats).catch(() => undefined);
  }, [enabled]);
  useEffect(load, [load, location.pathname, location.state]);
  // Une alerte demandée / validée ailleurs : mise à jour immédiate de la pastille.
  useAdminEvent(ADMIN_EVENTS.alert, load);
  // Un écran se connecte ou se déconnecte : pastille « Supervision » à jour.
  // Les signaux de vie des écrans arrivent souvent : au plus une mise à jour toutes les 15 s.
  const lastScreensLoad = useRef(0);
  const loadAfterScreenChange = useCallback(() => {
    if (Date.now() - lastScreensLoad.current < 15_000) return;
    lastScreensLoad.current = Date.now();
    load();
  }, [load]);
  useAdminEvent(ADMIN_EVENTS.screensChanged, loadAfterScreenChange);
  // Une page a changé ce que comptent les pastilles (ex. suggestion traitée).
  useEffect(() => {
    window.addEventListener(MENU_BADGES_EVENT, load);
    return () => window.removeEventListener(MENU_BADGES_EVENT, load);
  }, [load]);
  useEffect(() => {
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [load]);
  return stats;
}

export function Layout() {
  const user = useUser();
  const access = useAccess();
  const { logout } = useAuth();
  const { org, can } = useOrg();
  const { t } = useT();
  const { alerts } = useActiveAlerts();
  const stats = usePendingStats(
    can('announcements.approve') || can('videos.approve') || can('documents.approve') || can('alerts.approve') || can('suggestions.use') || can('screens.view') || can('employeeOfMonth.decide'),
  );

  const [collapsed, toggleCollapsed] = useCollapsed();

  // Rôle(s) dans l'entité courante, affiché(s) sous le nom.
  const roles = [...new Set(user.grants.filter((g) => g.organizationId === null || g.organizationId === org.id).map((g) => t(g.roleName)))];

  // Rubriques visibles selon les privilèges ; une rubrique vide n'est pas affichée.
  const sections = NAV_SECTIONS.map((s) => ({
    ...s,
    items: s.items.filter((n) => (n.global ? n.perms.some((p) => access.canGlobally(p)) : n.perms.some(can))),
  })).filter((s) => s.items.length > 0);

  const itemClass = (isActive: boolean, danger = false) =>
    cn(
      'relative flex items-center rounded-xl text-[15px] font-semibold transition-colors',
      collapsed ? 'mx-auto size-11 justify-center' : 'gap-3 px-3 py-2.5',
      danger
        ? isActive
          ? 'bg-red-600 text-white shadow-md'
          : 'text-red-600 hover:bg-red-50'
        : isActive
          ? 'bg-brand text-white shadow-md'
          : 'text-brand-dark hover:bg-brand/5',
    );
  const iconClass = (isActive: boolean, danger = false) =>
    cn('size-5 shrink-0', isActive ? 'text-white' : danger ? 'text-red-600' : 'text-slate-500');

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800">
      <aside
        className={cn(
          'sticky top-0 flex h-screen shrink-0 flex-col border-e border-slate-200 bg-white transition-[width] duration-200',
          collapsed ? 'w-[76px]' : 'w-72',
        )}
      >
        {/* En-tête : logo + nom de l'application, bouton pour réduire / agrandir le menu */}
        <div className={cn('flex shrink-0 items-center', collapsed ? 'flex-col gap-3 px-2 pt-5 pb-3' : 'gap-3 px-4 pt-5 pb-3')}>
          <img src="/logo-baladna.png" alt="Baladna" className={collapsed ? 'h-9' : 'h-11'} />
          {/* Nom + slogan collés au logo (comme dans les autres applications Baladna) */}
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <div className="text-[17px] font-extrabold whitespace-nowrap text-brand-darker">{APP_NAME}</div>
              <div className="mt-0.5 text-xs whitespace-nowrap text-slate-500">{APP_SLOGAN}</div>
            </div>
          )}
          <button
            type="button"
            onClick={toggleCollapsed}
            title={collapsed ? t('Agrandir le menu') : t('Réduire le menu')}
            aria-label={collapsed ? t('Agrandir le menu') : t('Réduire le menu')}
            className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl border-2 border-brand text-brand hover:bg-brand/5', !collapsed && 'ms-auto')}
          >
            {collapsed ? <ChevronRight className="size-4 rtl:rotate-180" /> : <ChevronLeft className="size-4 rtl:rotate-180" />}
          </button>
        </div>

        <nav className={cn('flex-1 overflow-y-auto pb-4', collapsed ? 'px-2' : 'px-4')}>
          {sections.map((section, i) => (
            <div key={section.title} className={cn(collapsed ? 'space-y-2 py-3' : 'space-y-1 pt-4', collapsed && i > 0 && 'border-t border-slate-200')}>
              {!collapsed && <div className="px-3 pb-2 text-xs font-bold tracking-wider text-slate-500 uppercase">{t(section.title)}</div>}
              {section.items.map(({ to, label, icon: Icon, badge, danger, external }) => {
                const count = badge && stats ? stats[badge] : 0;
                if (external) {
                  return (
                    <a key={to} href={`${to}&org=${org.id}`} target="_blank" rel="noreferrer" title={collapsed ? t(label) : undefined} className={itemClass(false)}>
                      <Icon className={iconClass(false)} strokeWidth={2} />
                      {!collapsed && <span className="truncate">{t(label)}</span>}
                    </a>
                  );
                }
                return (
                  <NavLink key={to} to={to} title={collapsed ? t(label) : undefined} className={({ isActive }) => itemClass(isActive, danger)}>
                    {({ isActive }) => (
                      <>
                        <Icon className={iconClass(isActive, danger)} strokeWidth={2} />
                        {!collapsed && <span className="truncate">{t(label)}</span>}
                        {count > 0 && (
                          <span
                            title={t('En attente de validation')}
                            className={cn(
                              'rounded-full px-2 text-xs leading-5 font-bold',
                              isActive ? 'bg-white text-brand' : 'bg-brand text-white',
                              collapsed ? 'absolute -top-1.5 -end-2 ring-2 ring-white' : 'ms-auto',
                            )}
                          >
                            {count}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Pied du menu : environnement + version */}
        <div className={cn('flex shrink-0 items-center gap-3 border-t border-slate-200 py-3', collapsed ? 'justify-center px-2' : 'px-5')}>
          <span className="rounded-md bg-brand/10 px-2 py-0.5 text-xs font-extrabold tracking-wide text-brand">{import.meta.env.PROD ? 'PROD' : 'DEV'}</span>
          {!collapsed && <span className="text-xs text-slate-500">v{__APP_VERSION__}</span>}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {alerts && alerts.length > 0 && (
          <Link to="/alerte" className="flex items-center justify-center gap-3 bg-red-600 px-6 py-2 text-sm font-semibold text-white hover:bg-red-700">
            <Siren className="size-4 animate-pulse" />
            {t('ALERTE EN COURS : « {title} » — cliquez pour la gérer', { title: alerts[0]!.title })}
            {alerts.length > 1 && ` (+${alerts.length - 1})`}
          </Link>
        )}
        <header className="flex h-14 items-center justify-end gap-4 border-b border-slate-200 bg-white px-6">
          <div className="me-auto flex items-center gap-4">
            <OrgSwitcher />
            <LanguageSwitcher className="flex gap-1" />
          </div>
          <Link to="/compte" className="flex items-center gap-2 rounded-lg px-2 py-1 text-end text-sm leading-tight hover:bg-slate-100" title={t('Mon compte')}>
            <UserRound className="size-5 text-slate-400" />
            <span>
              <span className="block font-semibold">{user.name}</span>
              <span className="block text-xs text-slate-500">{roles.join(' · ') || t('Aucun rôle')}</span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => {
              closeAdminSocket();
              void logout();
            }}
            className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
          >
            <LogOut className="size-4 rtl:rotate-180" /> {t('Déconnexion')}
          </button>
        </header>
        <main className="flex-1 p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
