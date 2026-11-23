/**
 * Écran d'appairage : affiché par un écran neuf (ou retiré du back-office).
 * Le code est à saisir dans le back-office : Écrans et zones → Associer un écran.
 */
import { MonitorSmartphone } from 'lucide-react';
import { useNow } from './useNow';

export function PairingScreen({ code, expiresAt }: { code: string; expiresAt: string }) {
  const now = useNow(1000);
  const left = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now.getTime()) / 1000));
  const countdown = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_center,var(--color-brand)_0%,var(--color-brand-darker)_100%)] text-white">
      <img src="/logo-baladna.png" alt="Baladna" className="h-44 drop-shadow-2xl" />

      <div className="mt-14 flex items-center gap-5 text-5xl font-bold">
        <MonitorSmartphone className="size-14 text-gold" /> Nouvel écran à associer
      </div>
      <div dir="rtl" lang="ar" className="mt-3 text-4xl opacity-80">
        شاشة جديدة في انتظار الربط
      </div>

      <div className="mt-14 flex gap-5" aria-label={`Code d’appairage : ${code}`}>
        {code.split('').map((char, i) => (
          <span
            key={i}
            className="flex h-44 w-36 items-center justify-center rounded-3xl border-4 border-gold bg-white text-[120px] font-extrabold text-brand shadow-2xl"
          >
            {char}
          </span>
        ))}
      </div>

      <p className="mt-14 max-w-[1300px] text-center text-4xl leading-snug opacity-95">
        Dans le back-office RH, ouvrez <strong>Écrans et zones</strong>, cliquez sur <strong>Associer un écran</strong> et saisissez
        ce code.
      </p>
      <p className="mt-6 text-3xl opacity-70">
        {left > 0 ? `Code valable encore ${countdown}` : 'Nouveau code en cours…'} · {screen.width}×{screen.height}
      </p>
    </div>
  );
}
