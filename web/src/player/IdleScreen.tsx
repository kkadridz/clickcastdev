/**
 * Écran d'attente : affiché quand aucune annonce n'est à diffuser
 * (ou au tout premier démarrage, avant de recevoir le contenu).
 */
export function IdleScreen() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-10 bg-gradient-to-br from-brand to-brand-dark text-white">
      <div className="rounded-[3rem] bg-white px-16 py-10 shadow-2xl">
        <img src="/logo-baladna.svg" alt="Baladna" className="h-36" />
      </div>
      <div className="text-6xl font-bold">Bonne journée à tous !</div>
      <div dir="rtl" lang="ar" className="text-5xl font-semibold opacity-90">
        يوماً سعيداً للجميع
      </div>
    </div>
  );
}
