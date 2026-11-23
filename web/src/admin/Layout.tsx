/**
 * Mise en page du back-office : menu à gauche (à droite en arabe), barre du haut, contenu.
 *  - le menu dépend du rôle (Utilisateurs, Veille : Administrateur ; Historique : + Validateur) ;
 *  - les Validateurs voient le nombre de contenus en attente de validation ;
 *  - un bandeau rouge rappelle sur toutes les pages qu'une alerte urgente est en cours.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import {
  Clapperboard,
  Eye,
  History,
  LogOut,
  Megaphone,
  MonitorSmartphone,
  Moon,
  Newspaper,
  ShieldCheck,
  Siren,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { canPublish, ROLE_LABELS, type ContentStatsDto, type Role } from '@baladna/shared';
import { api } from '../lib/api';
import { cn } from '../slides/parts';
import { useAuth, useUser } from './auth';
import { LanguageSwitcher, useT } from './i18n';
import { closeAdminSocket, useActiveAlert } from './realtime';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: Role[];
  badge?: keyof ContentStatsDto;
}

const NAV: NavItem[] = [
  { to: '/annonces', label: 'Annonces', icon: Megaphone, badge: 'pendingAnnouncements' },
  { to: '/bandeau', label: 'Bandeau défilant', icon: Newspaper },
  { to: '/videos', label: 'Vidéos', icon: Clapperboard, badge: 'pendingVideos' },
  { to: '/ecrans', label: 'Écrans et zones', icon: MonitorSmartphone },
  { to: '/veille', label: 'Mise en veille', icon: Moon, roles: ['ADMIN'] },
  { to: '/securite', label: 'Jours sans accident', icon: ShieldCheck },
  { to: '/utilisateurs', label: 'Utilisateurs', icon: Users, roles: ['ADMIN'] },
  { to: '/historique', label: 'Historique', icon: History, roles: ['ADMIN', 'VALIDATOR'] },
];

/** Contenus en attente de validation (rafraîchi à chaque changement de page et toutes les minutes). */
function usePendingStats(enabled: boolean) {
  const [stats, setStats] = useState<ContentStatsDto | null>(null);
  const location = useLocation();
  const load = useCallback(() => {
    if (enabled) api<ContentStatsDto>('/contents/stats').then(setStats).catch(() => undefined);
  }, [enabled]);
  useEffect(load, [load, location.pathname, location.state]);
  useEffect(() => {
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [load]);
  return stats;
}

export function Layout() {
  const user = useUser();
  const { logout } = useAuth();
  const { t } = useT();
  const [alert] = useActiveAlert();
  const stats = usePendingStats(canPublish(user.role));

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-brand/10 text-brand' : 'text-slate-600 hover:bg-slate-100');

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-e border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <img src="/logo-baladna.svg" alt="Baladna" className="h-9" />
          <div className="mt-1 text-xs font-medium tracking-wide text-slate-500 uppercase">{t('Affichage dynamique')}</div>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV.filter((n) => !n.roles || n.roles.includes(user.role)).map(({ to, label, icon: Icon, badge }) => {
            const count = badge && stats ? stats[badge] : 0;
            return (
              <NavLink key={to} to={to} className={linkClass}>
                <Icon className="size-4 shrink-0" /> {t(label)}
                {count > 0 && (
                  <span className="ms-auto rounded-full bg-amber-500 px-1.5 text-xs font-bold text-white" title={t('En attente de validation')}>
                    {count}
                  </span>
                )}
              </NavLink>
            );
          })}
          <NavLink
            to="/alerte"
            className={({ isActive }) =>
              cn(
                'mt-4 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold',
                isActive ? 'bg-red-600 text-white' : 'text-red-600 ring-1 ring-red-200 hover:bg-red-50',
              )
            }
          >
            <Siren className="size-4" /> {t('Alerte urgente')}
          </NavLink>
        </nav>
        <a href="/player/?preview=all" target="_blank" rel="noreferrer" className="mx-3 mb-3 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
          <Eye className="size-4" /> {t('Aperçu de l’écran')}
        </a>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {alert && (
          <Link to="/alerte" className="flex items-center justify-center gap-3 bg-red-600 px-6 py-2 text-sm font-semibold text-white hover:bg-red-700">
            <Siren className="size-4 animate-pulse" />
            {t('ALERTE EN COURS sur tous les écrans : « {title} » — cliquez pour la gérer', { title: alert.title })}
          </Link>
        )}
        <header className="flex h-14 items-center justify-end gap-4 border-b border-slate-200 bg-white px-6">
          <LanguageSwitcher className="me-auto flex gap-1" />
          <Link to="/compte" className="flex items-center gap-2 rounded-lg px-2 py-1 text-end text-sm leading-tight hover:bg-slate-100" title={t('Mon compte')}>
            <UserRound className="size-5 text-slate-400" />
            <span>
              <span className="block font-semibold">{user.name}</span>
              <span className="block text-xs text-slate-500">{t(ROLE_LABELS[user.role])}</span>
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
