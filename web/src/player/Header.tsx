/**
 * En-tête du lecteur : logo à gauche, heure et date (français + arabe) à droite.
 */
import { formatDate } from '../slides/i18n';
import { useNow } from './useNow';

export const HEADER_HEIGHT = 140;

export function Header({ online }: { online: boolean }) {
  const now = useNow(1000);

  const fullDate: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  const time = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const dateFr = formatDate(now, 'fr', fullDate);
  const dateAr = formatDate(now, 'ar', fullDate);

  return (
    <header
      className="relative z-10 flex items-center justify-between bg-white px-16 shadow-lg"
      style={{ height: HEADER_HEIGHT }}
    >
      <img src="/logo-baladna.svg" alt="Baladna" className="h-24" />

      <div className="flex items-center gap-10">
        <div className="text-end leading-tight">
          <div className="text-3xl font-bold text-slate-800">{dateFr}</div>
          <div dir="rtl" lang="ar" className="text-2xl text-slate-500">{dateAr}</div>
        </div>
        <div className="h-20 w-px bg-slate-200" />
        <div className="relative">
          <div className="text-7xl font-extrabold text-brand tabular-nums">{time}</div>
          {/* Petit voyant discret : rouge si l'écran a perdu le contact avec le serveur */}
          {!online && (
            <span
              title="Hors ligne"
              className="absolute -top-1 -end-5 size-4 rounded-full bg-red-500 ring-4 ring-white"
            />
          )}
        </div>
      </div>
    </header>
  );
}
