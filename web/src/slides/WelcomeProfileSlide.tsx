/**
 * Bienvenue – modèle « Portrait et parcours » (annonce de nomination).
 *
 *  ┌──────────────┬─────────────────────────────────────────────┐
 *  │              │  — BIENVENUE                                │
 *  │   PHOTO      │  Titre de l'annonce                         │
 *  │   pleine     │  ──────◆                                    │
 *  │   hauteur    │  ▌Premier paragraphe mis en avant           │
 *  │              │  Parcours professionnel détaillé…           │
 *  │ Nom          │                                             │
 *  │ Poste · Svc  │                                  (logo)     │
 *  └──────────────┴─────────────────────────────────────────────┘
 *
 * Mise en forme du texte : une ligne vide sépare deux paragraphes,
 * **deux astérisques** autour d'un mot l'écrivent en gras.
 * La taille du texte s'ajuste automatiquement pour remplir l'espace sans déborder.
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import type { PlayerContent } from '@baladna/shared';
import { dirOf, typeLabel } from './i18n';
import { Avatar, Rise } from './parts';

const BRAND = '#97262c';
const BRAND_DARKER = '#4a1215';
const GOLD = '#f2c691';
const GOLD_DARK = '#c9924f';
const PAPER = '#fbf7f0';

/** « Texte avec **gras** » → éléments React (aucun HTML interprété : pas de risque d'injection). */
function withBold(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={i} className="font-bold" style={{ color: BRAND_DARKER }}>
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

/**
 * Bloc de texte qui choisit la plus grande taille de police (entre min et max)
 * permettant d'afficher tout le texte dans la hauteur disponible.
 */
function AutoFit({ children, max, min, watch, className }: { children: ReactNode; max: number; min: number; watch: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      let size = max;
      el.style.fontSize = `${size}px`;
      while (size > min && el.scrollHeight > el.clientHeight + 1) {
        size -= 1;
        el.style.fontSize = `${size}px`;
      }
    };
    fit();
    // La police peut finir de se charger après le premier calcul.
    let cancelled = false;
    void document.fonts?.ready.then(() => !cancelled && fit());
    return () => {
      cancelled = true;
    };
  }, [watch, max, min]);
  return (
    <div ref={ref} className={className} style={{ fontSize: max }}>
      {children}
    </div>
  );
}

/** Taille du titre selon sa longueur (2 lignes au plus, pour laisser la place au parcours). */
const titleSize = (length: number) => (length <= 50 ? 54 : length <= 80 ? 46 : 40);

export function WelcomeProfileSlide({ content }: { content: PlayerContent }) {
  const lang = content.language;
  const person = content.persons[0];
  const [lead, ...rest] = content.body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const role = person ? [person.jobTitle, person.department].filter(Boolean).join(' · ') : '';

  return (
    <div dir={dirOf(lang)} lang={lang} className="absolute inset-0 flex overflow-hidden" style={{ background: PAPER }}>
      {/* ------------------------------ Portrait ------------------------------ */}
      <Rise delay={0} className="relative h-full w-[560px] shrink-0 overflow-hidden" style={{ background: BRAND_DARKER }}>
        {person?.photoUrl ? (
          <img src={person.photoUrl} alt={person.fullName} className="absolute inset-0 size-full object-cover object-[center_18%]" />
        ) : (
          person && (
            <div className="absolute inset-0 flex items-center justify-center" style={{ background: `radial-gradient(circle at 50% 35%, ${BRAND} 0%, ${BRAND_DARKER} 80%)` }}>
              <Avatar person={person} size={340} color={GOLD_DARK} className="ring-[10px] ring-[#f2c691]" />
            </div>
          )
        )}

        {/* Pastille « Bienvenue » */}
        <div
          className="absolute start-10 top-10 flex items-center gap-3 rounded-full px-6 py-2.5 text-2xl font-bold shadow-lg"
          style={{ background: GOLD, color: BRAND_DARKER }}
        >
          <Sparkles className="size-7" strokeWidth={2.4} /> {typeLabel('NEW_JOINER', lang)}
        </div>

        {/* Nom et poste sur un dégradé, en bas de la photo */}
        {person && (
          <div
            className="absolute inset-x-0 bottom-0 px-10 pt-40 pb-10 text-white"
            style={{ background: `linear-gradient(to top, ${BRAND_DARKER} 0%, ${BRAND_DARKER}e6 35%, transparent 100%)` }}
          >
            <div dir="auto" className="text-[52px] leading-[1.1] font-extrabold drop-shadow">
              {person.fullName}
            </div>
            {role && (
              <div dir="auto" className="mt-3 text-[28px] leading-snug font-semibold" style={{ color: GOLD }}>
                {role}
              </div>
            )}
          </div>
        )}
      </Rise>

      {/* Filet doré entre la photo et le texte */}
      <div className="w-3 shrink-0" style={{ background: `linear-gradient(to bottom, ${GOLD} 0%, ${GOLD_DARK} 50%, ${GOLD} 100%)` }} />

      {/* ------------------------------ Texte ------------------------------ */}
      <div className="relative flex min-w-0 flex-1 flex-col px-[72px] pt-9 pb-10">
        {/* Logo en filigrane */}
        <img src="/logo-baladna.png" alt="" aria-hidden className="pointer-events-none absolute -end-16 -bottom-20 w-[420px] opacity-[0.06]" />

        <Rise
          delay={120}
          // Espacement des lettres : pas en arabe (les lettres doivent rester liées).
          className={`flex items-center gap-4 text-2xl font-bold ${lang === 'ar' ? '' : 'tracking-[0.25em] uppercase'}`}
          style={{ color: GOLD_DARK }}
        >
          <span className="h-[3px] w-14 rounded-full" style={{ background: GOLD_DARK }} />
          {typeLabel('NEW_JOINER', lang)}
        </Rise>

        <Rise as="h1" delay={200} className="mt-3 leading-[1.15] font-extrabold" style={{ color: BRAND, fontSize: titleSize(content.title.length) }}>
          {content.title}
        </Rise>

        <Rise delay={280} className="mt-5 flex items-center gap-3">
          <span className="h-1 w-28 rounded-full" style={{ background: GOLD_DARK }} />
          <span className="size-3.5 rotate-45" style={{ background: BRAND }} />
          <span className="h-px flex-1" style={{ background: `${GOLD_DARK}55` }} />
        </Rise>

        <Rise delay={380} className="relative mt-6 flex min-h-0 flex-1 flex-col">
          <AutoFit watch={`${content.body}|${content.title}`} max={34} min={17} className="h-full overflow-hidden text-justify leading-[1.5] text-slate-600">
            {lead && (
              <p className="border-s-[5px] ps-6 text-[1.12em] leading-[1.5] font-medium text-slate-800" style={{ borderColor: GOLD_DARK }}>
                {withBold(lead)}
              </p>
            )}
            {rest.map((p, i) => (
              <p key={i} className="mt-[0.6em] whitespace-pre-line">
                {withBold(p)}
              </p>
            ))}
          </AutoFit>
        </Rise>
      </div>
    </div>
  );
}
