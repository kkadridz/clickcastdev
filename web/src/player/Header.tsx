/**
 * En-tête du lecteur : logo à gauche, compteur "jours sans accident" au centre,
 * heure et date (français + arabe) à droite.
 */
import { ShieldCheck } from 'lucide-react';
import { daysSince, type PlayerSafety } from '@baladna/shared';
import { formatDate } from '../slides/i18n';
import { useNow } from './useNow';

export const HEADER_HEIGHT = 140;

function SafetyCounter({ safety, now }: { safety: PlayerSafety; now: Date }) {
  const days = daysSince(safety.lastAccidentAt, now);
  return (
    <div className="flex items-center gap-5 rounded-3xl bg-emerald-600 px-7 py-2 text-white shadow-md">
      <ShieldCheck className="size-14 shrink-0" strokeWidth={2} />
      <div className="text-7xl leading-none font-extrabold tabular-nums">{days}</div>
      <div className="leading-tight">
        <div className="text-2xl font-bold">{days <= 1 ? 'jour sans accident' : 'jours sans accident'}</div>
        <div dir="rtl" lang="ar" className="text-xl opacity-90">
          يوم بدون حوادث
        </div>
      </div>
      {safety.recordDays > 0 && (
        <div className="ms-2 border-s border-white/30 ps-5 text-center leading-tight">
          <div className="text-sm font-semibold tracking-wide uppercase opacity-80">Record</div>
          <div className="text-3xl font-extrabold tabular-nums">{Math.max(safety.recordDays, days)}</div>
        </div>
      )}
    </div>
  );
}

export function Header({ online, safety }: { online: boolean; safety: PlayerSafety | null }) {
  const now = useNow(1000);

  const fullDate: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  const time = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const dateFr = formatDate(now, 'fr', fullDate);
  const dateAr = formatDate(now, 'ar', fullDate);

  return (
    <header className="relative z-10 flex items-center justify-between gap-8 border-b-[6px] border-gold bg-white px-16 shadow-lg" style={{ height: HEADER_HEIGHT }}>
      <img src="/logo-baladna.png" alt="Baladna" className="h-[112px] drop-shadow-md" />

      {safety && <SafetyCounter safety={safety} now={now} />}

      <div className="flex items-center gap-10">
        <div className="text-end leading-tight">
          <div className="text-3xl font-bold text-slate-800">{dateFr}</div>
          <div dir="rtl" lang="ar" className="text-2xl text-slate-500">{dateAr}</div>
        </div>
        <div className="h-20 w-px bg-slate-200" />
        <div className="relative">
          <div className="text-7xl font-extrabold text-brand tabular-nums">{time}</div>
          {/* Petit voyant discret : rouge si l'écran a perdu le contact avec le serveur */}
          {!online && <span title="Hors ligne" className="absolute -top-1 -end-5 size-4 rounded-full bg-red-500 ring-4 ring-white" />}
        </div>
      </div>
    </header>
  );
}
