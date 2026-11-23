/**
 * Écran d'attente : affiché quand aucune annonce n'est à diffuser
 * (ou au tout premier démarrage, avant de recevoir le contenu).
 */
export function IdleScreen() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-10 bg-[radial-gradient(circle_at_center,var(--color-brand)_0%,var(--color-brand-darker)_100%)] text-white">
      <img src="/logo-baladna.png" alt="Baladna" className="h-80 drop-shadow-2xl" />
      <div className="text-6xl font-bold text-gold-light">Bonne journée à tous !</div>
      <div dir="rtl" lang="ar" className="text-5xl font-semibold opacity-90">
        يوماً سعيداً للجميع
      </div>
    </div>
  );
}
