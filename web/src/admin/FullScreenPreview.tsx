/**
 * Aperçu réel en plein écran, avant publication : l'écran complet de 1920x1080 tel que le
 * verront les employés — en-tête (logo, compteur sécurité, heure et date), la diapositive en
 * cours de saisie au centre et le vrai bandeau défilant de l'entité en bas.
 *
 * La diapositive est fournie par le formulaire (children) : elle reflète donc exactement ce qui
 * est en train d'être saisi, même si rien n'est encore enregistré.
 */
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, X } from 'lucide-react';
import type { PlayerSnapshot } from '@baladna/shared';
import { api } from '../lib/api';
import { Header, HEADER_HEIGHT } from '../player/Header';
import { STAGE_HEIGHT, STAGE_WIDTH } from '../player/Stage';
import { Ticker, TICKER_HEIGHT } from '../player/Ticker';
import { useT } from './i18n';
import { useOrg } from './org';
import { Button } from './ui';

/** Bouton « Aperçu réel (plein écran) » + fenêtre d'aperçu. */
export function FullScreenPreviewButton({ children, className }: { children: ReactNode; className?: string }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" className={className} onClick={() => setOpen(true)}>
        <Maximize2 className="size-4" /> {t('Aperçu réel (plein écran)')}
      </Button>
      {open && <FullScreenPreview onClose={() => setOpen(false)}>{children}</FullScreenPreview>}
    </>
  );
}

const MARGIN_X = 48;
const MARGIN_Y = 120; // place pour le titre et le bouton Fermer

export function FullScreenPreview({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const { t } = useT();
  const { org } = useOrg();
  const [snapshot, setSnapshot] = useState<PlayerSnapshot | null>(null);
  const [scale, setScale] = useState(0.5);
  // Bandeau retiré complètement pour l'entité : il n'apparaît pas non plus dans l'aperçu.
  const tickerShown = snapshot?.tickerEnabled !== false;

  // Compteur sécurité et bandeau réels de l'entité (comme sur un écran de toute l'entité).
  useEffect(() => {
    api<PlayerSnapshot>(`/player/preview?org=${encodeURIComponent(org.id)}&zone=all`)
      .then(setSnapshot)
      .catch(() => setSnapshot(null));
  }, [org.id]);

  // Mise à l'échelle pour tenir dans la fenêtre du navigateur.
  useLayoutEffect(() => {
    const update = () => setScale(Math.min((window.innerWidth - MARGIN_X) / STAGE_WIDTH, (window.innerHeight - MARGIN_Y) / STAGE_HEIGHT));
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Échap ferme l'aperçu ; la page derrière ne défile plus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('Aperçu réel (plein écran)')} className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-4 bg-slate-950 p-6" onClick={onClose}>
      <div className="flex w-full max-w-[1920px] items-center justify-between gap-4 text-white" style={{ width: STAGE_WIDTH * scale }}>
        <p className="text-sm text-slate-300">{t('Aperçu réel : voici exactement ce qu’affichera un écran Full HD (1920 × 1080). Rien n’est encore publié.')}</p>
        <Button variant="secondary" onClick={onClose} className="shrink-0">
          <X className="size-4" /> {t('Fermer')}
        </Button>
      </div>
      {/* Cadre réduit à l'échelle : la scène garde ses 1920x1080 pixels « réels ». */}
      <div dir="ltr" className="relative shrink-0 overflow-hidden rounded-md shadow-2xl ring-1 ring-white/20" style={{ width: STAGE_WIDTH * scale, height: STAGE_HEIGHT * scale }} onClick={(e) => e.stopPropagation()}>
        <div className="absolute top-0 left-0 origin-top-left overflow-hidden bg-slate-100 font-sans" style={{ width: STAGE_WIDTH, height: STAGE_HEIGHT, transform: `scale(${scale})` }}>
          <div className="flex h-full flex-col">
            <Header online safety={snapshot?.safety ?? null} />
            <main className="relative" style={{ height: STAGE_HEIGHT - HEADER_HEIGHT - (tickerShown ? TICKER_HEIGHT : 0) }}>
              {children}
            </main>
            {tickerShown && <Ticker messages={snapshot?.ticker ?? []} />}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
