/**
 * Mise en page du back-office : menu à gauche, barre du haut, contenu.
 * Un bandeau rouge rappelle sur toutes les pages qu'une alerte urgente est en cours.
 */
import { Link, NavLink, Outlet } from 'react-router';
import { Clapperboard, Eye, LogOut, Megaphone, MonitorSmartphone, Newspaper, Siren } from 'lucide-react';
import { ROLE_LABELS } from '@baladna/shared';
import { cn } from '../slides/parts';
import { useAuth, useUser } from './auth';
import { closeAdminSocket, useActiveAlert } from './realtime';

const NAV = [
  { to: '/annonces', label: 'Annonces', icon: Megaphone },
  { to: '/bandeau', label: 'Bandeau défilant', icon: Newspaper },
  { to: '/videos', label: 'Vidéos', icon: Clapperboard },
  { to: '/ecrans', label: 'Écrans et zones', icon: MonitorSmartphone },
];

export function Layout() {
  const user = useUser();
  const { logout } = useAuth();
  const [alert] = useActiveAlert();

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-800">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <img src="/logo-baladna.svg" alt="Baladna" className="h-9" />
          <div className="mt-1 text-xs font-medium tracking-wide text-slate-500 uppercase">Affichage dynamique</div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-brand/10 text-brand' : 'text-slate-600 hover:bg-slate-100')
              }
            >
              <Icon className="size-4" /> {label}
            </NavLink>
          ))}
          <NavLink
            to="/alerte"
            className={({ isActive }) =>
              cn(
                'mt-4 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold',
                isActive ? 'bg-red-600 text-white' : 'text-red-600 ring-1 ring-red-200 hover:bg-red-50',
              )
            }
          >
            <Siren className="size-4" /> Alerte urgente
          </NavLink>
        </nav>
        <a href="/player/?preview=all" target="_blank" rel="noreferrer" className="mx-3 mb-3 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-100">
          <Eye className="size-4" /> Aperçu de l’écran
        </a>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {alert && (
          <Link to="/alerte" className="flex items-center justify-center gap-3 bg-red-600 px-6 py-2 text-sm font-semibold text-white hover:bg-red-700">
            <Siren className="size-4 animate-pulse" />
            ALERTE EN COURS sur tous les écrans : « {alert.title} » — cliquez pour la gérer
          </Link>
        )}
        <header className="flex h-14 items-center justify-end gap-4 border-b border-slate-200 bg-white px-6">
          <div className="text-end text-sm leading-tight">
            <div className="font-semibold">{user.name}</div>
            <div className="text-xs text-slate-500">{ROLE_LABELS[user.role]}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              closeAdminSocket();
              void logout();
            }}
            className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
          >
            <LogOut className="size-4" /> Déconnexion
          </button>
        </header>
        <main className="flex-1 p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
