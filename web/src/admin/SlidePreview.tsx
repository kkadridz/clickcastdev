/**
 * Aperçu réduit d'une diapositive, exactement comme sur l'écran
 * (zone principale de 1920x844 px mise à l'échelle de la largeur disponible).
 */
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { PlayerContent } from '@baladna/shared';
import { Slide } from '../slides';

const WIDTH = 1920;
const HEIGHT = 844; // 1080 - en-tête (140) - bandeau (96)

export function SlidePreview({ content }: { content: PlayerContent }) {
  return (
    <ScaledSlide>
      <Slide content={content} now={new Date()} />
    </ScaledSlide>
  );
}

/** Cadre réduit à l'échelle pour n'importe quelle diapositive (proverbe, idée, employé du mois…). */
export function ScaledSlide({ children }: { children: ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(() => setScale(box.clientWidth / WIDTH));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={boxRef} className="relative w-full overflow-hidden rounded-lg bg-slate-900 shadow-inner" style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}>
      <div className="absolute top-0 left-0 origin-top-left" style={{ width: WIDTH, height: HEIGHT, transform: `scale(${scale})` }}>
        {children}
      </div>
    </div>
  );
}
