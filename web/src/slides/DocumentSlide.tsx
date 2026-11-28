/**
 * Diapositive « Présentation » : un PDF (PowerPoint converti) affiché page par page,
 * dans un cadre « Baladna ClickCast ».
 *
 *  - Défilement AUTO : chaque page reste `pageSec` secondes ; après la dernière page,
 *    la rotation continue (`onDone`), ou la présentation recommence (`loop`).
 *  - Défilement MANUAL : les pages changent avec le clavier. Sans touche pressée
 *    pendant MANUAL_IDLE_SEC, la rotation reprend (l'écran ne reste jamais bloqué).
 *  - Clavier, dans les deux modes : → ↓ Page suiv. Espace Entrée = page suivante ;
 *    ← ↑ Page préc. Retour arrière = page précédente ; Début / Fin = première / dernière.
 *    En mode présentateur : P = pause / reprise du défilement automatique.
 *
 * Le PDF est dessiné par pdf.js (bibliothèque de Mozilla) dans un <canvas>, à la taille
 * exacte de la zone : texte net quelle que soit la taille de l'écran.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Keyboard, Pause, Play, Timer } from 'lucide-react';
import { MANUAL_IDLE_SEC, type PlayerContent } from '@baladna/shared';
import { dirOf, word } from './i18n';
import { cn } from './parts';
import { openDocument, type pdfjs } from './pdf';

const NEXT_KEYS = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'];
const PREV_KEYS = ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'];
/** Au-delà, la barre de progression est continue (plus de pastille par page). */
const MAX_SEGMENTS = 40;

interface Props {
  content: PlayerContent;
  /** Fin de la présentation (rotation : contenu suivant). */
  onDone?: () => void;
  /** Recommencer au début après la dernière page (seul contenu de la rotation, aperçu). */
  loop?: boolean;
  /** Mode présentateur (back-office) : boutons à l'écran et touche P (pause). */
  presenter?: boolean;
  /** Écoute du clavier (désactivée pour une diapositive qui s'efface). */
  keyboard?: boolean;
}

export function DocumentSlide({ content, onDone, loop = false, presenter = false, keyboard = true }: Props) {
  const lang = content.language;
  const auto = content.advanceMode === 'AUTO';
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [paused, setPaused] = useState(false);
  /** Numéro de « passage » sur la page : relance la minuterie et l'animation même sur la même page. */
  const [turn, setTurn] = useState(0);
  const total = doc?.numPages ?? content.pageCount ?? 1;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!content.documentUrl) return;
    let alive = true;
    setFailed(false);
    openDocument(content.documentUrl)
      .then((d) => alive && setDoc(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [content.documentUrl]);

  // Document illisible : on passe à la suite après quelques secondes.
  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(() => onDoneRef.current?.(), 4000);
    return () => clearTimeout(timer);
  }, [failed]);

  const go = useCallback(
    (target: number | 'next' | 'prev') => {
      setTurn((n) => n + 1);
      setPage((p) => {
        const want = target === 'next' ? p + 1 : target === 'prev' ? p - 1 : target;
        if (want > total) {
          // Après la dernière page : contenu suivant, ou retour au début.
          if (!loop && onDoneRef.current) {
            queueMicrotask(() => onDoneRef.current?.());
            return p;
          }
          return 1;
        }
        return Math.max(1, want);
      });
    },
    [total, loop],
  );

  // Défilement automatique.
  useEffect(() => {
    if (!auto || paused || !doc) return;
    const timer = setTimeout(() => go('next'), Math.max(1, content.pageSec) * 1000);
    return () => clearTimeout(timer);
  }, [auto, paused, doc, page, turn, content.pageSec, go]);

  // Mode manuel : sans action pendant un moment, la rotation reprend.
  useEffect(() => {
    if (auto || presenter || !onDone) return;
    const timer = setTimeout(() => onDoneRef.current?.(), MANUAL_IDLE_SEC * 1000);
    return () => clearTimeout(timer);
  }, [auto, presenter, onDone, page, turn]);

  // Clavier.
  useEffect(() => {
    if (!keyboard) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (NEXT_KEYS.includes(e.key)) go('next');
      else if (PREV_KEYS.includes(e.key)) go('prev');
      else if (e.key === 'Home') go(1);
      else if (e.key === 'End') go(total);
      else if (presenter && (e.key === 'p' || e.key === 'P')) setPaused((v) => !v);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keyboard, go, total, presenter]);

  return (
    <div className="doc-frame absolute inset-0 flex flex-col overflow-hidden text-white" dir={dirOf(lang)}>
      {/* Fond : bordeaux profond, lueur dorée et fines lignes */}
      <div aria-hidden className="absolute inset-0" style={{ background: 'radial-gradient(ellipse at 50% 40%, #4a1216 0%, #250709 55%, #0d0203 100%)' }} />
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.06]"
        style={{ backgroundImage: 'repeating-linear-gradient(135deg, #f2c691 0 1px, transparent 1px 22px)' }}
      />

      {/* Bandeau du haut : marque et titre */}
      <header className="relative z-10 flex h-[68px] shrink-0 items-center gap-5 border-b border-[#c9924f]/30 bg-black/25 px-10 backdrop-blur-sm">
        <img src="/logo-baladna.png" alt="Baladna" className="h-12 drop-shadow-[0_2px_6px_rgb(0_0_0_/_0.5)]" />
        <div className="leading-none" dir="ltr">
          <div className="text-[26px] font-extrabold tracking-tight">
            Baladna <span className="text-[#f2c691]">ClickCast</span>
          </div>
          <div className="mt-1 text-[12px] font-medium tracking-[0.25em] text-white/50 uppercase">One click, every screen</div>
        </div>
        <span className="mx-2 h-9 w-px bg-[#c9924f]/40" />
        <h2 className="min-w-0 flex-1 truncate text-[24px] font-semibold text-white/90" dir="auto">
          {content.title}
        </h2>
        <span className="rounded-full border border-[#f2c691]/60 px-4 py-1 text-[14px] font-bold tracking-[0.18em] text-[#f2c691] uppercase">
          {word('presentation', lang)}
        </span>
      </header>

      {/* Page du document dans son cadre doré */}
      <div className="relative z-0 min-h-0 flex-1 px-12 py-6">
        {failed ? (
          <div className="flex h-full items-center justify-center text-2xl text-white/60">—</div>
        ) : (
          <PageView doc={doc} page={page} turn={turn} lang={lang} />
        )}
      </div>

      {/* Bandeau du bas : progression, numéro de page, mode */}
      <footer className="relative z-10 flex h-[60px] shrink-0 items-center gap-6 border-t border-[#c9924f]/30 bg-black/30 px-10 backdrop-blur-sm">
        {presenter && (
          <div className="flex items-center gap-1" dir="ltr">
            <FooterButton label="←" onClick={() => go('prev')}>
              <ChevronLeft className="size-6" />
            </FooterButton>
            {auto && (
              <FooterButton label="P" onClick={() => setPaused((v) => !v)}>
                {paused ? <Play className="size-5" /> : <Pause className="size-5" />}
              </FooterButton>
            )}
            <FooterButton label="→" onClick={() => go('next')}>
              <ChevronRight className="size-6" />
            </FooterButton>
          </div>
        )}
        <Progress total={total} page={page} turn={turn} running={auto && !paused && !!doc} pageSec={content.pageSec} />
        <div className="shrink-0 text-[22px] font-bold tabular-nums" dir="ltr">
          <span className="text-[#f2c691]">{word('page', lang)}</span> {page} <span className="text-white/40">/ {total}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2 text-[15px] text-white/60">
          {auto && !paused ? (
            <>
              <Timer className="size-5 text-[#f2c691]" /> <span dir="ltr">{formatPageSec(content.pageSec)}</span>
            </>
          ) : (
            <>
              <Keyboard className="size-5 text-[#f2c691]" /> {word('keysHint', lang)}
            </>
          )}
        </div>
      </footer>

      {/* Coins dorés du cadre */}
      {(['top-[76px] start-4 border-s-2 border-t-2', 'top-[76px] end-4 border-e-2 border-t-2', 'bottom-[68px] start-4 border-s-2 border-b-2', 'bottom-[68px] end-4 border-e-2 border-b-2'] as const).map((c) => (
        <span key={c} aria-hidden className={cn('pointer-events-none absolute z-10 size-10 border-[#f2c691]/70', c)} />
      ))}
    </div>
  );
}

const formatPageSec = (sec: number) => (sec % 60 === 0 && sec >= 60 ? `${sec / 60} min / page` : `${sec} s / page`);

function FooterButton({ children, onClick, label }: { children: React.ReactNode; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-[#c9924f] hover:text-black"
    >
      {children}
    </button>
  );
}

/** Une pastille par page (la page en cours se remplit pendant son délai), ou une barre continue. */
function Progress({ total, page, turn, running, pageSec }: { total: number; page: number; turn: number; running: boolean; pageSec: number }) {
  if (total > MAX_SEGMENTS) {
    return (
      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/15" dir="ltr">
        <div className="h-full rounded-full bg-gradient-to-r from-[#c9924f] to-[#f2c691] transition-all duration-500" style={{ width: `${(page / total) * 100}%` }} />
      </div>
    );
  }
  return (
    <div className="flex min-w-0 flex-1 gap-1.5" dir="ltr">
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        return (
          <div key={n} className={cn('relative h-2 flex-1 overflow-hidden rounded-full', n < page ? 'bg-white/70' : 'bg-white/15')}>
            {n === page && (
              <div
                key={`${page}-${turn}`}
                className="absolute inset-0 origin-left rounded-full bg-gradient-to-r from-[#c9924f] to-[#f2c691]"
                style={running ? { animation: `progress ${Math.max(1, pageSec)}s linear both` } : undefined}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Page dessinée à la taille de la zone disponible, dans un cadre doré.
 * La page précédente reste visible pendant le fondu vers la nouvelle.
 */
function PageView({ doc, page, turn, lang }: { doc: pdfjs.PDFDocumentProxy | null; page: number; turn: number; lang: PlayerContent['language'] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [frames, setFrames] = useState<Array<{ key: string; canvas: HTMLCanvasElement; w: number; h: number }>>([]);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const update = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!doc || !box.w || !box.h) return;
    let cancelled = false;
    let task: pdfjs.RenderTask | null = null;
    void (async () => {
      const p = await doc.getPage(Math.min(page, doc.numPages));
      if (cancelled) return;
      const base = p.getViewport({ scale: 1 });
      const BORDER = 12; // cadre doré autour de la page
      const fit = Math.min((box.w - BORDER * 2) / base.width, (box.h - BORDER * 2) / base.height);
      // Rendu plus fin que la taille affichée : net sur les grands écrans (la scène est agrandie).
      const quality = Math.min(2.5, Math.max(1.5, (window.devicePixelRatio || 1) * 1.5));
      const viewport = p.getViewport({ scale: fit * quality });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      task = p.render({ canvas, viewport });
      try {
        await task.promise;
      } catch {
        return; // rendu annulé (page changée entre-temps)
      }
      if (cancelled) return;
      const w = Math.floor(base.width * fit);
      const h = Math.floor(base.height * fit);
      setFrames((list) => [...list.slice(-1), { key: `${page}-${turn}-${box.w}`, canvas, w, h }]);
    })();
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, page, turn, box.w, box.h]);

  // Une fois le fondu terminé, seule la dernière page reste.
  useEffect(() => {
    if (frames.length < 2) return;
    const timer = setTimeout(() => setFrames((list) => list.slice(-1)), 700);
    return () => clearTimeout(timer);
  }, [frames]);

  return (
    <div ref={boxRef} className="relative h-full w-full">
      {frames.length === 0 && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 text-[22px] text-white/60">
          <span className="size-12 animate-spin rounded-full border-4 border-[#f2c691]/30 border-t-[#f2c691]" />
          {word('loadingDocument', lang)}
        </div>
      )}
      {frames.map((f, i) => (
        <div key={f.key} className={cn('absolute inset-0 flex items-center justify-center', i === frames.length - 1 ? 'doc-page-in' : 'doc-page-out')}>
          <div
            className="rounded-[10px] p-[6px] shadow-[0_30px_80px_rgb(0_0_0_/_0.6),0_0_60px_rgb(242_198_145_/_0.15)]"
            style={{ background: 'linear-gradient(135deg, #f8e6cc 0%, #c9924f 35%, #8a5a2b 60%, #f2c691 100%)' }}
          >
            <div className="overflow-hidden rounded-[5px] bg-white ring-1 ring-black/20">
              <CanvasHost canvas={f.canvas} w={f.w} h={f.h} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Insère un <canvas> déjà dessiné dans la page (sans le redessiner). */
function CanvasHost({ canvas, w, h }: { canvas: HTMLCanvasElement; w: number; h: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    canvas.style.display = 'block';
    host.replaceChildren(canvas);
  }, [canvas, w, h]);
  return <div ref={ref} style={{ width: w, height: h }} />;
}
