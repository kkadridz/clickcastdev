/**
 * Bandeau défilant en bas de l'écran, en boucle continue (style chaîne d'info).
 *
 * Principe : la piste contient DEUX copies identiques côte à côte ; on la
 * fait glisser de la largeur d'une copie (-50 %), puis l'animation
 * recommence : le raccord est invisible. Si les messages sont courts, ils
 * sont répétés dans chaque copie pour qu'une copie soit au moins aussi large
 * que l'écran. La durée dépend de la longueur pour garder une vitesse constante.
 */
import { useLayoutEffect, useRef, useState } from 'react';
import { Megaphone } from 'lucide-react';
import type { PlayerTickerMessage } from '@baladna/shared';

export const TICKER_HEIGHT = 96;
/** Vitesse de défilement en pixels par seconde. */
const SPEED_PX_PER_SEC = 130;

function Copy({ messages, repeat }: { messages: PlayerTickerMessage[]; repeat: number }) {
  const items = Array.from({ length: repeat }, () => messages).flat();
  return (
    <div className="flex shrink-0 items-center">
      {items.map((m, i) => (
        <span key={`${i}-${m.id}`} className="flex items-center">
          <span dir="auto" lang={m.language} className="px-12 whitespace-nowrap">
            {m.text}
          </span>
          <span className="size-3 rounded-full bg-gold" aria-hidden />
        </span>
      ))}
    </div>
  );
}

export function Ticker({ messages }: { messages: PlayerTickerMessage[] }) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [repeat, setRepeat] = useState(1);
  const [durationSec, setDurationSec] = useState(30);
  const contentKey = messages.map((m) => `${m.id}:${m.text}`).join('|');

  // Mesure (après chargement de la police) : nombre de répétitions et durée.
  useLayoutEffect(() => {
    const measure = () => {
      const copyWidth = trackRef.current?.firstElementChild?.getBoundingClientRect().width ?? 0;
      const viewportWidth = viewportRef.current?.getBoundingClientRect().width ?? 0;
      if (copyWidth <= 0) return;
      // getBoundingClientRect tient compte de la mise à l'échelle de la scène : on raisonne en proportions.
      const unitWidth = copyWidth / repeat;
      const needed = Math.max(1, Math.ceil(viewportWidth / unitWidth));
      if (needed !== repeat) {
        setRepeat(needed);
        return; // nouvelle mesure au prochain rendu
      }
      const scale = trackRef.current!.getBoundingClientRect().height / trackRef.current!.offsetHeight || 1;
      setDurationSec(copyWidth / scale / SPEED_PX_PER_SEC);
    };
    measure();
    void document.fonts?.ready.then(measure);
  }, [contentKey, repeat]);

  return (
    <footer className="relative z-10 flex items-center bg-brand-dark text-white" style={{ height: TICKER_HEIGHT }}>
      <div className="z-10 flex h-full shrink-0 items-center gap-4 bg-brand px-10 text-3xl font-extrabold text-gold-light shadow-[12px_0_24px_rgba(0,0,0,0.25)]">
        <Megaphone className="size-10" strokeWidth={2.4} />
        INFOS
      </div>

      <div ref={viewportRef} className="relative h-full flex-1 overflow-hidden" dir="ltr">
        {messages.length > 0 && (
          <div
            key={`${contentKey}#${repeat}`}
            ref={trackRef}
            className="absolute inset-y-0 start-0 flex items-center text-4xl font-semibold"
            style={{ animation: `ticker ${durationSec}s linear infinite` }}
          >
            <Copy messages={messages} repeat={repeat} />
            <Copy messages={messages} repeat={repeat} />
          </div>
        )}
      </div>
    </footer>
  );
}
