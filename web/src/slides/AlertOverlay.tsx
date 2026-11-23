/**
 * Alerte urgente : remplace TOUT l'affichage de l'écran (1920x1080)
 * jusqu'à ce qu'elle soit retirée depuis le back-office.
 * Utilisée par le lecteur et par l'aperçu du back-office.
 */
import { Info, Siren, TriangleAlert, Volume2, VolumeX, type LucideIcon } from 'lucide-react';
import type { AlertLevel, PlayerAlert } from '@baladna/shared';

const LEVELS: Record<AlertLevel, { fr: string; ar: string; color: string; dark: string; icon: LucideIcon; flash: boolean }> = {
  EVACUATION: { fr: 'ÉVACUATION', ar: 'إخلاء فوري', color: '#dc2626', dark: '#7f1d1d', icon: Siren, flash: true },
  SAFETY: { fr: 'ALERTE SÉCURITÉ', ar: 'تنبيه أمني', color: '#ea580c', dark: '#7c2d12', icon: TriangleAlert, flash: true },
  INFO: { fr: 'INFORMATION URGENTE', ar: 'معلومة عاجلة', color: '#2563eb', dark: '#1e3a8a', icon: Info, flash: false },
};

/** soundBlocked : le navigateur de l'écran bloque le son (affiché pour le technicien). */
export function AlertOverlay({ alert, soundBlocked = false }: { alert: PlayerAlert; soundBlocked?: boolean }) {
  const level = LEVELS[alert.level] ?? LEVELS.SAFETY;
  const Icon = level.icon;
  const since = new Date(alert.activatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  return (
    <div
      role="alert"
      className="absolute inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-24 text-center text-white"
      style={{ background: `radial-gradient(circle at center, ${level.color} 0%, ${level.dark} 100%)` }}
    >
      {/* Clignotement (évacuation / sécurité) pour attirer l'attention de loin */}
      {level.flash && <div className="alert-flash pointer-events-none absolute inset-0 bg-black" />}
      {/* Bandes de signalisation en haut et en bas */}
      <div className="alert-stripes absolute inset-x-0 top-0 h-6" />
      <div className="alert-stripes absolute inset-x-0 bottom-0 h-6" />

      <div className="relative flex flex-col items-center">
        <div className="pulse-ring flex size-48 items-center justify-center rounded-full bg-white/20">
          <Icon className="size-28" strokeWidth={2.2} />
        </div>
        <div className="mt-10 flex items-center gap-8 text-5xl font-extrabold tracking-wide">
          <span>{level.fr}</span>
          <span className="opacity-60">·</span>
          <span dir="rtl" lang="ar">{level.ar}</span>
        </div>
        <h1 dir="auto" className="mt-10 max-w-[1700px] text-[110px] leading-[1.1] font-extrabold">
          {alert.title}
        </h1>
        {alert.message && (
          <p dir="auto" className="mt-10 max-w-[1600px] text-5xl leading-snug font-semibold opacity-95">
            {alert.message}
          </p>
        )}
        <div className="mt-14 flex items-center gap-4 rounded-full bg-black/25 px-8 py-3 text-3xl font-semibold">
          {alert.sound && <Volume2 className="size-9 animate-pulse" aria-label="Alerte sonore" />}
          Alerte en cours depuis {since}
        </div>
        {soundBlocked && (
          <div className="mt-6 flex items-center gap-3 rounded-xl bg-black/50 px-6 py-2 text-2xl">
            <VolumeX className="size-7" /> Son bloqué par le navigateur : touchez l’écran ou appuyez sur une touche pour l’activer
          </div>
        )}
      </div>
    </div>
  );
}
