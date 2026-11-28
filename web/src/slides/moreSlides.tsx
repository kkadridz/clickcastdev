/**
 * Modèles de diapositives des types d'annonce ajoutés après les 6 premiers.
 * Chaque type a sa propre mise en scène (et non un simple changement de couleur) :
 *
 *  - Sécurité         : check-list « avant d'entrer, je vérifie », cases cochées une à une
 *  - Visite / audit   : badge visiteur qui tombe puis se balance au bout de son cordon
 *  - Record d'équipe  : trophée, rayons dorés, confettis
 *  - Nouveau produit  : couleurs de la saveur choisie, éclaboussure de lait, pastille « Nouveau » tournante
 *  - Menu de cantine  : ardoise de restaurant, vapeur qui s'élève
 *  - Formation        : violet vif, page de calendrier détachable, ampoule qui s'allume
 *  - Offre d'emploi   : affiche de recrutement en deux volets
 *  - Rappel           : lettre officielle qui sort de son enveloppe, date soulignée au stylo
 *  - Compte à rebours : chiffres qui basculent dans un anneau de progression
 *  - Retraite         : hommage bleu nuit et or, couronne de laurier, « Merci »
 *  - Condoléances     : sobre, cadre fin, sans aucune animation
 *  - Fêtes            : nuit étoilée et lanternes, feux d'artifice ou confettis selon l'occasion
 *  - Action solidaire : battement de cœur et tracé d'électrocardiogramme
 *
 * Toutes les dimensions sont pensées pour la zone principale d'un écran 1920x1080.
 * Les champs propres à chaque type sont dans content.details (cf. announcementDetailsSchema).
 */
import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react';
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarX,
  Check,
  CircleDashed,
  ClipboardCheck,
  Clock,
  Droplet,
  Ear,
  Flower2,
  Footprints,
  Gift,
  GraduationCap,
  Glasses,
  Hand,
  HandHeart,
  HardHat,
  Leaf,
  Lightbulb,
  Link2,
  MapPin,
  Medal,
  PackageOpen,
  Phone,
  ScanFace,
  ShieldCheck,
  Shirt,
  Soup,
  Sparkles,
  Trophy,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { Flavor, Language, OccasionKind, PlayerContent, PpeItem, SolidarityKind } from '@baladna/shared';
import { Avatar, Rise, cn } from './parts';
import {
  LOCALES,
  daysUntil,
  daysWord,
  dirOf,
  formatDate,
  formatTime,
  inlineDate,
  occasionGreeting,
  ppeLabel,
  relativeDay,
  solidarityLabel,
  typeLabel,
  visitLabel,
  word,
  yearsOfService,
} from './i18n';
import type { SlideProps } from './slides';
import './designs.css';

// ---------------------------------------------------------------------
// Outils communs
// ---------------------------------------------------------------------

/** Fond de la diapositive, dans le sens de lecture de sa langue. */
export function Canvas({ content, className, style, children }: { content: PlayerContent; className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div dir={dirOf(content.language)} lang={content.language} className={cn('absolute inset-0 overflow-hidden', className)} style={style}>
      {children}
    </div>
  );
}

/** Nombre pseudo-aléatoire stable (mêmes décorations à chaque affichage). */
export const seeded = (i: number, salt = 1) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Retire le « : » final d'un libellé (« Formateur : » → « Formateur »). */
export const bare = (text: string) => text.replace(/\s*:\s*$/, '');

export const ms = (n: number): CSSProperties => ({ animationDelay: `${n}ms` });

/** Espace insécable avant « : ! ? ; » pour que le signe ne passe jamais seul à la ligne. */
const tidy = (text: string) => text.replace(/ ([:!?;»])/g, ' $1').replace(/« /g, '« ');

/** Confettis qui tombent en continu. */
function Confetti({ colors, count = 22 }: { colors: string[]; count?: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="ds-confetti"
          style={{
            insetInlineStart: `${seeded(i, 3) * 100}%`,
            background: colors[i % colors.length],
            animationDuration: `${6 + seeded(i, 5) * 6}s`,
            animationDelay: `${-seeded(i, 7) * 10}s`,
            width: 10 + seeded(i, 9) * 10,
            height: 16 + seeded(i, 11) * 14,
          }}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// Consigne de sécurité : check-list « avant d'entrer, je vérifie »
// ---------------------------------------------------------------------
const PPE_ICONS: Record<PpeItem, LucideIcon> = {
  HELMET: HardHat,
  GLASSES: Glasses,
  EARPLUGS: Ear,
  MASK: ScanFace,
  GLOVES: Hand,
  VEST: Shirt,
  SHOES: Footprints,
  HAIRNET: CircleDashed,
  HARNESS: Link2,
};

export function SafetySlide({ content }: SlideProps) {
  const lang = content.language;
  const ppe = content.details.ppe;
  const dense = ppe.length > 6;
  // Chaque équipement est coché l'un après l'autre, puis le message « prêt » apparaît.
  const tickAt = (i: number) => 900 + i * 420;
  const readyAt = tickAt(ppe.length) + 200;
  return (
    <Canvas content={content} className="text-white" style={{ background: 'radial-gradient(circle at 15% 10%, #16a34a 0%, #065f46 40%, #022c22 100%)' }}>
      <div aria-hidden className="absolute inset-0 opacity-[0.06]" style={{ backgroundImage: 'repeating-linear-gradient(-45deg, #fff 0 2px, transparent 2px 28px)' }} />
      <div className="relative flex h-full items-center gap-16 px-24">
        {/* Consigne */}
        <div className={cn('flex min-w-0 flex-col', ppe.length ? 'w-[46%] shrink-0' : 'flex-1')}>
          <Rise className="flex items-center gap-3 self-start rounded-full bg-white/15 px-6 py-2 text-3xl font-bold">
            <HardHat className="size-9 text-[#facc15]" strokeWidth={2.4} /> {typeLabel('SAFETY', lang)}
          </Rise>
          <Rise as="h1" delay={140} className={cn('mt-8 leading-[1.12] font-black text-balance', ppe.length ? 'line-clamp-3 text-[64px]' : 'line-clamp-2 text-8xl')}>
            {tidy(content.title)}
          </Rise>
          {content.body && (
            <Rise as="p" delay={260} className={cn('mt-6 whitespace-pre-line text-emerald-50/85', ppe.length ? 'line-clamp-3 text-[34px] leading-snug' : 'line-clamp-4 text-5xl leading-snug')}>
              {content.body}
            </Rise>
          )}
          {content.eventLocation && (
            <Rise delay={380} className="mt-8 flex items-center gap-3 self-start rounded-2xl bg-[#facc15] px-6 py-3 text-3xl font-black text-[#14532d]">
              <MapPin className="size-9" strokeWidth={2.6} /> {content.eventLocation}
            </Rise>
          )}
        </div>

        {/* Check-list */}
        {ppe.length > 0 && (
          <Rise delay={300} className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[2.5rem] bg-white/[0.07] shadow-[0_40px_80px_rgb(0_0_0_/_0.35)] ring-1 ring-white/15">
            <div className="bg-white/10 px-10 py-5 text-3xl font-black tracking-wide uppercase">{word('checkBefore', lang)}</div>
            <ul className={cn('flex flex-col px-10', dense ? 'gap-1 py-4' : 'gap-3 py-6')}>
              {ppe.map((item, i) => {
                const Icon = PPE_ICONS[item];
                return (
                  <li key={item} className={cn('flex items-center gap-6', dense ? 'py-1.5' : 'py-2')}>
                    {/* Case qui se coche */}
                    <span className={cn('ds-boxfill flex shrink-0 items-center justify-center rounded-xl border-4', dense ? 'size-12' : 'size-14')} style={ms(tickAt(i))}>
                      <svg viewBox="0 0 24 24" className={dense ? 'size-8' : 'size-10'} aria-hidden>
                        <path className="ds-draw" style={ms(tickAt(i) + 120)} pathLength={1} d="M5 12.5 L10 17.5 L19 7" fill="none" stroke="white" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </span>
                    <span className={cn('flex shrink-0 items-center justify-center rounded-full bg-white text-[#15803d]', dense ? 'size-14' : 'size-16')}>
                      <Icon className={dense ? 'size-8' : 'size-10'} strokeWidth={2.2} />
                    </span>
                    <span className={cn('min-w-0 font-bold', dense ? 'text-[30px]' : 'text-4xl')}>{ppeLabel(item, lang)}</span>
                  </li>
                );
              })}
            </ul>
            <div className="ds-stamp mx-10 mb-8 flex items-center justify-center gap-4 rounded-2xl bg-[#22c55e] px-6 py-4 text-3xl font-black text-[#052e16] uppercase" style={ms(readyAt)}>
              <ShieldCheck className="size-10" strokeWidth={2.6} /> {word('readyToWork', lang)}
            </div>
          </Rise>
        )}
        {ppe.length === 0 && (
          <Rise delay={400} className="flex size-[420px] shrink-0 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/20">
            <ShieldCheck className="size-56 text-[#4ade80]" strokeWidth={1.4} />
          </Rise>
        )}
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Visite ou audit : badge visiteur au bout de son cordon
// ---------------------------------------------------------------------
export function VisitSlide({ content, now }: SlideProps) {
  const lang = content.language;
  const at = content.eventAt ?? content.startAt;
  const relative = relativeDay(at, lang, now);
  const kind = content.details.visitKind ?? 'OTHER';
  return (
    <Canvas
      content={content}
      className="text-white"
      style={{
        backgroundColor: '#1e1b4b',
        backgroundImage: 'radial-gradient(rgb(255 255 255 / 0.09) 2px, transparent 2px), radial-gradient(circle at 15% 0%, #4f46e5 0%, transparent 55%)',
        backgroundSize: '36px 36px, 100% 100%',
      }}
    >
      <div className="relative flex h-full gap-20 px-24">
        {/* Badge suspendu */}
        <div className="ds-badge-drop w-[440px] shrink-0">
          <div className="ds-swing flex flex-col items-center">
            <div className="flex h-24 w-14 justify-between">
              <span className="w-5 bg-[repeating-linear-gradient(0deg,#6366f1_0_10px,#818cf8_10px_20px)]" />
              <span className="w-5 bg-[repeating-linear-gradient(0deg,#6366f1_0_10px,#818cf8_10px_20px)]" />
            </div>
            <div className="h-8 w-24 rounded-md bg-gradient-to-b from-slate-200 to-slate-400 shadow" />
            <div className="w-full overflow-hidden rounded-[2rem] bg-white text-slate-900 shadow-[0_40px_80px_rgb(0_0_0_/_0.5)]">
              <div className="relative bg-[#4338ca] px-8 pt-8 pb-6 text-center text-white">
                <span className="absolute start-1/2 top-3 h-3 w-20 -translate-x-1/2 rounded-full bg-[#1e1b4b]/60 rtl:translate-x-1/2" />
                <div className="mt-3 text-[26px] font-bold tracking-[0.25em] uppercase opacity-80">{word('visitor', lang)}</div>
                <div className="text-5xl font-black">{visitLabel(kind, lang)}</div>
              </div>
              <div className="flex flex-col items-center px-8 pt-6 pb-4 text-center">
                {content.imageUrl ? (
                  <img src={content.imageUrl} alt="" className="h-28 max-w-full object-contain" />
                ) : (
                  <span className="flex size-24 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
                    <ClipboardCheck className="size-14" strokeWidth={2} />
                  </span>
                )}
                <div className="mt-3 text-3xl font-semibold text-slate-500">{formatDate(at, lang, { weekday: 'long' })}</div>
                <div className="text-[120px] leading-none font-black text-[#4338ca]">{formatDate(at, lang, { day: 'numeric' })}</div>
                <div className="text-3xl font-bold text-slate-600">{formatDate(at, lang, { month: 'long', year: 'numeric' })}</div>
                <div className="mt-3 rounded-full bg-indigo-50 px-6 py-1 text-4xl font-black text-[#4338ca]" dir="ltr">
                  {formatTime(at, lang)}
                </div>
              </div>
              {/* Code-barres décoratif */}
              <div className="mx-8 mb-6 h-12 bg-[repeating-linear-gradient(90deg,#0f172a_0_3px,transparent_3px_7px,#0f172a_7px_8px,transparent_8px_12px)] opacity-80" />
            </div>
          </div>
        </div>

        {/* Texte */}
        <div className="flex min-w-0 flex-1 flex-col justify-center py-14">
          {relative && (
            <Rise className="self-start rounded-full bg-indigo-400/25 px-6 py-2 text-3xl font-bold text-indigo-100">
              {relative}
            </Rise>
          )}
          <Rise as="h1" delay={150} className="text-balance mt-6 line-clamp-2 text-7xl leading-[1.15] font-black">
            {content.title}
          </Rise>
          {content.body && (
            <Rise as="p" delay={280} className="mt-6 line-clamp-3 text-[34px] leading-snug whitespace-pre-line text-indigo-100/85">
              {content.body}
            </Rise>
          )}
          <div className="mt-10 flex flex-col gap-4">
            {content.details.visitors && (
              <Rise delay={420} className="flex items-center gap-5 rounded-2xl border border-white/10 bg-white/5 px-7 py-4 text-[34px] font-semibold">
                <Users className="size-10 shrink-0 text-indigo-300" />
                <span className="min-w-0">{content.details.visitors}</span>
              </Rise>
            )}
            {content.eventLocation && (
              <Rise delay={540} className="flex items-center gap-5 rounded-2xl border border-white/10 bg-white/5 px-7 py-4 text-[34px] font-semibold">
                <MapPin className="size-10 shrink-0 text-indigo-300" />
                <span className="min-w-0">{content.eventLocation}</span>
              </Rise>
            )}
          </div>
        </div>
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Record d'équipe : trophée, rayons dorés, confettis
// ---------------------------------------------------------------------
export function TeamRecordSlide({ content }: SlideProps) {
  const { team, achievement } = content.details;
  const photo = content.imageUrl;
  const text = (
    <div className={cn('relative flex min-w-0 flex-col', photo ? 'flex-1 items-start' : 'items-center text-center')}>
      <Rise delay={100}>
        <span className="flex size-36 items-center justify-center rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-amber-700 shadow-[0_0_80px_rgb(251_191_36_/_0.55)]">
          <Trophy className="size-20 text-amber-950" strokeWidth={2} />
        </span>
      </Rise>
      {team && (
        <Rise delay={220} className="mt-8 text-3xl font-bold tracking-[0.25em] text-amber-200 uppercase">
          {team}
        </Rise>
      )}
      <Rise as="h1" delay={320} className="text-balance mt-3 line-clamp-2 text-6xl leading-[1.15] font-black text-white">
        {content.title}
      </Rise>
      {achievement && (
        <Rise delay={460} className="mt-6">
          <span className="ds-gold-text line-clamp-2 text-[104px] leading-[1.05] font-black">{achievement}</span>
        </Rise>
      )}
      {content.body && (
        <Rise as="p" delay={600} className="mt-6 line-clamp-2 max-w-[1400px] text-3xl leading-snug text-amber-50/80">
          {content.body}
        </Rise>
      )}
    </div>
  );
  return (
    <Canvas content={content} style={{ background: 'radial-gradient(circle at 50% 38%, #3d2a07 0%, #1a1204 45%, #080602 100%)' }}>
      <div
        aria-hidden
        className="ds-spin absolute top-1/2 left-1/2 -mt-[1100px] -ml-[1100px] size-[2200px] opacity-60"
        style={{ background: 'repeating-conic-gradient(from 0deg, rgb(251 191 36 / 0.12) 0deg 7deg, transparent 7deg 18deg)' }}
      />
      <Confetti colors={['#fbbf24', '#fde68a', '#ffffff', '#f59e0b', '#fcd34d']} />
      <div className={cn('relative flex h-full items-center px-24 py-12', photo ? 'gap-20' : 'justify-center')}>
        {text}
        {photo && (
          <Rise delay={400} className="w-[38%] shrink-0 rotate-2">
            <img src={photo} alt="" className="max-h-[640px] w-full rounded-[2rem] border-[10px] border-amber-200 object-cover shadow-[0_30px_80px_rgb(0_0_0_/_0.6)]" />
          </Rise>
        )}
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Nouveau produit : couleurs de la saveur, éclaboussure de lait animée
// ---------------------------------------------------------------------
/** Palette de chaque saveur : fond, couleur d'accent, couleur du fruit, couleur du texte. */
const FLAVOR_STYLE: Record<Flavor, { bg: string; accent: string; fruit: string; ink: string }> = {
  NATURE: { bg: 'radial-gradient(ellipse at 72% 48%, #ffffff 0%, #f0f9ff 35%, #bae6fd 80%, #7dd3fc 120%)', accent: '#0369a1', fruit: '#bae6fd', ink: '#0c2a4a' },
  STRAWBERRY: { bg: 'radial-gradient(ellipse at 72% 48%, #ffffff 0%, #fff1f5 30%, #fbcfe8 72%, #f472b6 120%)', accent: '#be185d', fruit: '#f43f5e', ink: '#4a0d24' },
  CHOCOLATE: { bg: 'radial-gradient(ellipse at 72% 48%, #fffaf3 0%, #f3e3d0 35%, #d6b08c 78%, #8b5a3c 125%)', accent: '#6b3a1f', fruit: '#7c4a2d', ink: '#2e1a0e' },
  MANGO: { bg: 'radial-gradient(ellipse at 72% 48%, #ffffff 0%, #fffbeb 30%, #fde68a 72%, #fb923c 120%)', accent: '#c2410c', fruit: '#f59e0b', ink: '#431407' },
  VANILLA: { bg: 'radial-gradient(ellipse at 72% 48%, #ffffff 0%, #fffdf5 30%, #fef3c7 72%, #e9d5a1 120%)', accent: '#a16207', fruit: '#f5deb3', ink: '#3f2d0c' },
  RED_FRUITS: { bg: 'radial-gradient(ellipse at 72% 48%, #ffffff 0%, #fdf2f8 30%, #f9a8d4 72%, #9d174d 125%)', accent: '#831843', fruit: '#be123c', ink: '#3b0a1e' },
  BANANA: { bg: 'radial-gradient(ellipse at 72% 48%, #ffffff 0%, #fffef0 30%, #fef08a 72%, #facc15 120%)', accent: '#a16207', fruit: '#fde047', ink: '#3f3005' },
  APRICOT: { bg: 'radial-gradient(ellipse at 72% 48%, #ffffff 0%, #fff7ed 30%, #fed7aa 72%, #fb923c 120%)', accent: '#c2410c', fruit: '#fdba74', ink: '#431407' },
};

function NewBadge({ lang, color }: { lang: Language; color: string }) {
  const id = useId().replace(/:/g, '');
  const ring = `${word('newWord', lang)} • `.repeat(4).toLocaleUpperCase(LOCALES[lang]);
  return (
    <div className="relative size-60">
      <div className="absolute inset-0 rounded-full shadow-[0_20px_40px_rgb(0_0_0_/_0.25)]" style={{ background: color }} />
      <svg viewBox="0 0 200 200" className="ds-spin-fast absolute inset-0" aria-hidden>
        <defs>
          <path id={`ring-${id}`} d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0" />
        </defs>
        <text fill="white" fontSize="20" fontWeight="800" letterSpacing="2">
          <textPath href={`#ring-${id}`}>{ring}</textPath>
        </text>
      </svg>
      <Sparkles className="absolute top-1/2 left-1/2 size-20 -translate-x-1/2 -translate-y-1/2 text-white" strokeWidth={1.8} />
    </div>
  );
}

/** Éclaboussure : une vague de la couleur du fruit, une vague de lait, et des gouttes qui flottent. */
function Splash({ fruit }: { fruit: string }) {
  return (
    <svg aria-hidden viewBox="0 0 800 800" className="absolute size-[820px]">
      <g className="ds-splash" style={{ transformOrigin: '400px 400px' }}>
        <path
          d="M400 120 C 520 110, 640 190, 660 300 C 690 420, 760 470, 700 560 C 640 650, 520 640, 440 690 C 340 750, 230 690, 170 600 C 110 510, 60 430, 120 330 C 170 240, 280 130, 400 120 Z"
          fill={fruit}
          opacity="0.85"
        />
      </g>
      <g className="ds-splash" style={{ transformOrigin: '400px 400px', animationDelay: '-3s', animationDirection: 'reverse' }}>
        <path
          d="M400 190 C 500 180, 590 240, 600 330 C 615 430, 660 470, 610 540 C 560 610, 470 600, 410 640 C 330 690, 250 640, 210 570 C 170 500, 140 430, 190 350 C 230 280, 310 200, 400 190 Z"
          fill="#ffffff"
          opacity="0.95"
        />
      </g>
      {[
        { cx: 140, cy: 210, r: 22, d: 0 },
        { cx: 690, cy: 200, r: 16, d: 1.2 },
        { cx: 720, cy: 650, r: 26, d: 2.1 },
        { cx: 110, cy: 640, r: 14, d: 0.6 },
        { cx: 600, cy: 110, r: 12, d: 1.7 },
      ].map((g, i) => (
        <circle key={i} className="ds-float" style={{ animationDelay: `${g.d}s` }} cx={g.cx} cy={g.cy} r={g.r} fill={i % 2 ? '#ffffff' : fruit} />
      ))}
    </svg>
  );
}

export function NewProductSlide({ content, now }: SlideProps) {
  const lang = content.language;
  const { productName, date } = content.details;
  const flavor = content.details.flavor ?? 'NATURE';
  const st = FLAVOR_STYLE[flavor];
  const relative = date ? relativeDay(date, lang, now) : null;
  return (
    <Canvas content={content} style={{ background: st.bg, color: st.ink }}>
      <div className="relative flex h-full items-center gap-10 ps-24 pe-16">
        <div className="flex min-w-0 flex-1 flex-col">
          <Rise className="text-3xl font-bold tracking-[0.2em] uppercase" style={{ color: st.accent }}>
            {content.title}
          </Rise>
          <Rise as="h1" delay={150} className={cn('mt-4 line-clamp-3 leading-[1.04] font-black tracking-tight text-balance', (productName ?? '').length > 22 ? 'text-[84px]' : 'text-[104px]')}>
            {productName}
          </Rise>
          <div className="ds-wipe mt-6 h-2 w-40 rounded-full" style={{ ...ms(500), background: st.accent }} />
          {content.body && (
            <Rise as="p" delay={380} className="mt-6 line-clamp-3 text-[34px] leading-snug opacity-75">
              {content.body}
            </Rise>
          )}
          {date && (
            <Rise delay={520} className="mt-10 flex flex-wrap items-center gap-4">
              <span className="rounded-full px-7 py-3 text-3xl font-bold text-white" style={{ background: st.accent }}>
                {word('launch', lang)} {inlineDate(date, lang, { day: 'numeric', month: 'long', year: 'numeric' })}
              </span>
              {relative && (
                <span className="rounded-full bg-white/70 px-6 py-3 text-3xl font-bold" style={{ color: st.accent }}>
                  {relative}
                </span>
              )}
            </Rise>
          )}
        </div>
        {/* Produit posé sur son éclaboussure */}
        <div className="relative flex h-full w-[760px] shrink-0 items-center justify-center">
          <Splash fruit={st.fruit} />
          <div className="relative flex flex-col items-center">
            <div className="ds-float relative">
              {content.imageUrl ? (
                <img src={content.imageUrl} alt="" className="max-h-[560px] max-w-[600px] object-contain drop-shadow-[0_40px_40px_rgb(0_0_0_/_0.3)]" />
              ) : (
                <span className="flex size-[360px] items-center justify-center rounded-[4rem] text-white shadow-2xl" style={{ background: st.accent }}>
                  <PackageOpen className="size-52" strokeWidth={1.4} />
                </span>
              )}
            </div>
            <div className="ds-float-shadow mt-6 h-10 w-[400px] rounded-[50%] bg-black/25 blur-md" />
          </div>
          <Rise delay={700} className="absolute end-4 top-10">
            <NewBadge lang={lang} color={st.accent} />
          </Rise>
        </div>
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Menu de la cantine : ardoise
// ---------------------------------------------------------------------
const chalk: CSSProperties = { textShadow: '0 0 1px rgb(255 255 255 / 0.6), 0 0 8px rgb(255 255 255 / 0.15)' };

export function CanteenMenuSlide({ content }: SlideProps) {
  const rows = content.details.rows.filter((r) => r.value);
  const n = Math.max(rows.length, 1);
  const cols = n <= 4 ? n : Math.ceil(n / 2);
  const dense = n > 4;
  return (
    <Canvas content={content} style={{ background: 'linear-gradient(135deg, #8a5526, #5b3412 60%, #3f230b)' }}>
      {/* Ardoise dans son cadre en bois */}
      <div
        className="absolute inset-5 overflow-hidden rounded-[1.6rem] text-white shadow-[inset_0_0_80px_rgb(0_0_0_/_0.65)]"
        style={{ background: 'radial-gradient(ellipse at 25% 15%, rgb(255 255 255 / 0.07), transparent 45%), radial-gradient(ellipse at 80% 85%, rgb(255 255 255 / 0.05), transparent 40%), #1f2b25' }}
      >
        <div className="relative flex h-full flex-col px-20 pt-10 pb-10">
          <div className="flex items-start gap-10">
            <div className="min-w-0 flex-1">
              <Rise as="h1" className="line-clamp-1 text-7xl leading-[1.2] font-bold" style={chalk}>
                {content.title}
              </Rise>
              <svg viewBox="0 0 600 24" className="mt-2 h-6 w-[560px] max-w-full text-white/70" aria-hidden preserveAspectRatio="none">
                <path className="ds-draw" pathLength={1} d="M4 14 C 80 4, 160 22, 240 12 S 400 6, 480 14 S 560 18, 596 10" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
              </svg>
              {content.body && (
                <Rise as="p" delay={200} className="mt-3 line-clamp-1 text-3xl text-white/70 italic" style={chalk}>
                  {content.body}
                </Rise>
              )}
            </div>
            {content.imageUrl ? (
              <Rise delay={300} className="shrink-0">
                <img src={content.imageUrl} alt="" className="size-56 rounded-full border-4 border-dashed border-white/60 object-cover p-1.5" />
              </Rise>
            ) : (
              <div className="relative mt-6 shrink-0 text-white/85" aria-hidden>
                <svg viewBox="0 0 120 70" className="absolute -top-20 start-1/2 h-20 w-36 -translate-x-1/2 rtl:translate-x-1/2">
                  {[20, 60, 100].map((x, i) => (
                    <path
                      key={x}
                      className="ds-steam"
                      style={ms(i * 900)}
                      d={`M${x} 68 C ${x - 12} 52, ${x + 12} 40, ${x} 24 S ${x - 8} 8, ${x} 2`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  ))}
                </svg>
                <Soup className="size-36" strokeWidth={1.4} />
              </div>
            )}
          </div>
          <div className="grid flex-1 content-center gap-x-0 gap-y-10 pt-6" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {rows.map((r, i) => (
              <Rise key={i} delay={300 + i * 140} className={cn('min-w-0 px-10 py-4', i % cols !== 0 && 'border-s-2 border-dashed border-white/25')}>
                {r.label && (
                  <div className={cn('flex items-center gap-3 font-bold tracking-wider text-[#fde68a] uppercase', dense ? 'text-2xl' : 'text-4xl')} style={chalk}>
                    <Sparkles className="size-7 shrink-0" /> {r.label}
                  </div>
                )}
                <div className={cn('mt-3 leading-snug whitespace-pre-line', dense ? 'line-clamp-3 text-[28px]' : 'line-clamp-5 text-[50px]')} style={chalk}>
                  {r.value}
                </div>
              </Rise>
            ))}
          </div>
        </div>
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Formation : violet vif, page de calendrier détachable et ampoule qui s'allume
// ---------------------------------------------------------------------
export function TrainingSlide({ content, now }: SlideProps) {
  const lang = content.language;
  const at = content.eventAt ?? content.startAt;
  const relative = relativeDay(at, lang, now);
  const { trainer, audience } = content.details;
  const infos = [
    content.eventLocation ? { icon: MapPin, text: content.eventLocation } : null,
    trainer ? { icon: GraduationCap, text: `${bare(word('trainer', lang))} : ${trainer}` } : null,
    audience ? { icon: Users, text: `${bare(word('audience', lang))} : ${audience}` } : null,
  ].filter((x): x is { icon: LucideIcon; text: string } => !!x);
  return (
    <Canvas content={content} className="text-white" style={{ background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 45%, #4c1d95 100%)' }}>
      <div className="relative flex h-full items-center gap-16 px-24">
        {/* Page de calendrier */}
        <Rise delay={150} className="w-[380px] shrink-0 overflow-hidden rounded-3xl bg-white text-center text-violet-950 shadow-[0_40px_70px_-20px_rgb(0_0_0_/_0.5)]">
          <div className="flex justify-center gap-10 bg-violet-950 py-3">
            {[0, 1, 2, 3].map((k) => (
              <span key={k} className="size-5 rounded-full bg-violet-300" />
            ))}
          </div>
          <div className="py-2 text-3xl font-bold text-violet-700 uppercase">{formatDate(at, lang, { month: 'long' })}</div>
          <div className="text-[170px] leading-none font-black">{formatDate(at, lang, { day: 'numeric' })}</div>
          <div className="text-3xl font-semibold">{formatDate(at, lang, { weekday: 'long' })}</div>
          <div className="mx-6 my-5 rounded-2xl bg-violet-100 py-3 text-5xl font-black" dir="ltr">
            {formatTime(at, lang)}
          </div>
        </Rise>
        <div className="relative flex min-w-0 flex-1 flex-col">
          {/* Ampoule qui s'allume : apprendre */}
          <span aria-hidden className="ds-rays absolute -end-6 -top-24 flex size-44 items-center justify-center rounded-full bg-yellow-300/25 shadow-[0_0_80px_30px_rgb(253_224_71_/_0.35)]">
            <Lightbulb className="size-24 text-yellow-200" strokeWidth={1.8} />
          </span>
          <Rise className="self-start rounded-full bg-white/20 px-6 py-2 text-3xl font-bold">
            {typeLabel('TRAINING', lang)}
            {relative ? ` · ${relative}` : ''}
          </Rise>
          <Rise as="h1" delay={120} className="mt-5 line-clamp-2 max-w-[1000px] text-7xl leading-[1.12] font-black text-balance">
            {content.title}
          </Rise>
          {content.body && (
            <Rise as="p" delay={220} className="mt-5 line-clamp-2 text-[34px] leading-snug text-violet-100/85">
              {content.body}
            </Rise>
          )}
          <div className="mt-8 flex flex-wrap gap-4">
            {infos.map((l, i) => (
              <Rise key={i} delay={350 + i * 140} className="flex items-center gap-3 rounded-2xl bg-white/15 px-6 py-3 text-[30px] font-semibold">
                <l.icon className="size-9 text-yellow-200" /> {l.text}
              </Rise>
            ))}
          </div>
        </div>
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Offre d'emploi interne : affiche de recrutement en deux volets
// ---------------------------------------------------------------------
export function JobOfferSlide({ content, now }: SlideProps) {
  const lang = content.language;
  const { position, department, contact, date } = content.details;
  const relative = date ? relativeDay(date, lang, now) : null;
  return (
    <Canvas content={content} className="flex bg-[#fffaf5]">
      {/* Volet coloré : « Nous recrutons » */}
      <div className="relative flex w-[42%] shrink-0 flex-col justify-center overflow-hidden px-20 text-white" style={{ background: 'linear-gradient(160deg, #c2410c, #7c2d12 55%, #431407)' }}>
        {content.imageUrl && <img src={content.imageUrl} alt="" className="absolute inset-0 size-full object-cover opacity-25 mix-blend-luminosity" />}
        <BriefcaseBusiness aria-hidden className="absolute -end-24 -bottom-24 size-[520px] opacity-10" strokeWidth={1.2} />
        <div className="relative">
          <div className="ds-wipe text-[96px] leading-none font-black uppercase" style={{ ...ms(200), WebkitTextStroke: '3px white', color: 'transparent' }}>
            {word('hiring1', lang)}
          </div>
          <div className="ds-wipe mt-2 text-[120px] leading-none font-black uppercase" style={ms(450)}>
            {word('hiring2', lang)}
          </div>
          <div className="ds-wipe mt-8 h-3 w-48 rounded-full bg-orange-300" style={ms(800)} />
          <Rise as="p" delay={900} className="mt-8 line-clamp-2 text-4xl leading-snug font-semibold text-orange-50/90">
            {content.title}
          </Rise>
        </div>
      </div>
      {/* Volet clair : le poste */}
      <div className="flex min-w-0 flex-1 flex-col px-20 py-14 text-stone-900">
        {department && (
          <Rise delay={300} className="self-start rounded-full bg-orange-100 px-6 py-2 text-2xl font-bold tracking-wider text-orange-800 uppercase">
            {department}
          </Rise>
        )}
        <Rise as="h1" delay={420} className="text-balance mt-6 line-clamp-2 text-[84px] leading-[1.05] font-black">
          {position}
        </Rise>
        {content.body && (
          <Rise as="p" delay={540} className="mt-8 line-clamp-4 border-s-8 border-orange-300 ps-8 text-[34px] leading-snug whitespace-pre-line text-stone-600">
            {content.body}
          </Rise>
        )}
        <div className="mt-auto flex flex-wrap gap-5 pt-6">
          {date && (
            <Rise delay={680} className="flex items-center gap-4 rounded-3xl bg-stone-900 px-8 py-5 text-white">
              <CalendarX className="size-11 shrink-0 text-orange-300" />
              <span>
                <span className="block text-2xl text-white/60">{bare(word('deadline', lang))}</span>
                <span className="block text-[32px] font-bold">
                  {formatDate(date, lang, { weekday: 'long', day: 'numeric', month: 'long' })}
                  {relative && <span className="font-normal text-orange-200"> · {relative}</span>}
                </span>
              </span>
            </Rise>
          )}
          {contact && (
            <Rise delay={780} className="flex items-center gap-4 rounded-3xl border-2 border-stone-200 px-8 py-5">
              <Phone className="size-11 shrink-0 text-orange-600" />
              <span>
                <span className="block text-2xl text-stone-500">{bare(word('contact', lang))}</span>
                <span className="block text-[32px] font-bold">{contact}</span>
              </span>
            </Rise>
          )}
        </div>
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Rappel administratif : lettre officielle qui sort de son enveloppe
// ---------------------------------------------------------------------
export function AdminReminderSlide({ content, now }: SlideProps) {
  const lang = content.language;
  const date = content.details.date;
  const relative = date ? relativeDay(date, lang, now) : null;
  const kraft = '#c9a46c';
  return (
    <Canvas content={content} style={{ background: 'radial-gradient(ellipse at 50% 30%, #f5efe4 0%, #e3d9c6 60%, #cdbfa4 100%)' }}>
      <div className="relative mx-auto flex h-full w-[1360px] flex-col justify-end pt-8">
        {/* Dos de l'enveloppe et rabat ouvert (derrière la lettre) */}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-[250px] rounded-b-2xl" style={{ background: '#b38d55' }} />
        <div aria-hidden className="absolute inset-x-0 bottom-[250px] h-[150px]" style={{ background: '#a88049', clipPath: 'polygon(0 100%, 50% 0, 100% 100%)' }} />

        {/* La lettre */}
        <div className="ds-letter relative z-10 mx-16 mb-[90px] rounded-md bg-[#fffdf8] px-20 pt-12 pb-[170px] text-stone-900 shadow-[0_-10px_40px_rgb(0_0_0_/_0.15)]" style={ms(300)}>
          <div className="flex items-center justify-between border-b-4 border-[#97262c] pb-4">
            <div className="flex items-center gap-4">
              <span className="text-4xl font-black tracking-[0.2em] text-[#97262c]">BALADNA</span>
              <span className="text-3xl font-semibold text-stone-500">· {word('hrDept', lang)}</span>
            </div>
            <span className="text-2xl text-stone-500">{formatDate(now, lang, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
          </div>
          <h1 className="mt-6 line-clamp-2 text-6xl leading-[1.15] font-black text-balance">
            <span className="text-stone-500">{word('subject', lang)} </span>
            {tidy(content.title)}
          </h1>
          {content.body && <p className="mt-5 line-clamp-3 text-[34px] leading-[1.5] whitespace-pre-line text-stone-700">{content.body}</p>}
          {date && (
            <div className="mt-6 flex flex-wrap items-center gap-5">
              <span className="relative text-4xl font-black text-[#b91c1c]">
                {bare(word('deadline', lang))} : {formatDate(date, lang, { weekday: 'long', day: 'numeric', month: 'long' })}
                {/* Soulignement au stylo rouge */}
                <svg viewBox="0 0 600 20" preserveAspectRatio="none" className="absolute -bottom-4 start-0 h-4 w-full" aria-hidden>
                  <path className="ds-draw" style={ms(1500)} pathLength={1} d="M4 12 C 150 4, 300 18, 450 8 S 580 10, 596 9" fill="none" stroke="#dc2626" strokeWidth="5" strokeLinecap="round" />
                </svg>
              </span>
              {relative && <span className="rounded-full bg-stone-900 px-6 py-2 text-3xl font-bold text-white">{relative}</span>}
            </div>
          )}
        </div>

        {/* Poche avant de l'enveloppe (devant la lettre) */}
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 z-20 h-[250px] rounded-b-2xl shadow-[0_30px_60px_-20px_rgb(0_0_0_/_0.45)]"
          style={{ background: `linear-gradient(180deg, ${kraft}, #b8925a)`, clipPath: 'polygon(0 0, 50% 46%, 100% 0, 100% 100%, 0 100%)' }}
        />
        {/* Cachet de cire */}
        <span aria-hidden className="absolute bottom-[70px] left-1/2 z-30 flex size-28 -translate-x-1/2 items-center justify-center rounded-full bg-gradient-to-br from-[#b91c1c] to-[#7f1d1d] text-5xl font-black text-[#fde68a] shadow-[0_10px_20px_rgb(0_0_0_/_0.35)] ring-4 ring-[#991b1b]/60">
          B
        </span>
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Compte à rebours : chiffres qui basculent dans un anneau
// ---------------------------------------------------------------------
export function CountdownSlide({ content, now }: SlideProps) {
  const lang = content.language;
  const at = content.eventAt ?? content.startAt;
  const days = Math.max(0, daysUntil(at, now));
  // Avancement : de la date de début d'affichage jusqu'au jour J.
  const total = Math.max(1, daysUntil(at, new Date(content.startAt)));
  const progress = days === 0 ? 1 : Math.min(1, Math.max(0.04, 1 - days / total));
  const [shownProgress, setShownProgress] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setShownProgress(progress), 300);
    return () => clearTimeout(t);
  }, [progress]);
  const digits = String(days).split('');
  const cardW = digits.length > 2 ? 118 : 150;
  const R = 300;
  const C = 2 * Math.PI * R;
  return (
    <Canvas content={content} className="text-white" style={{ background: 'radial-gradient(circle at 28% 50%, #6b21a8 0%, #2e1065 45%, #0c0420 100%)' }}>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {Array.from({ length: 34 }, (_, i) => (
          <span
            key={i}
            className="ds-twinkle absolute rounded-full bg-white"
            style={{ top: `${seeded(i, 13) * 100}%`, insetInlineStart: `${seeded(i, 17) * 100}%`, width: 3 + seeded(i, 19) * 5, height: 3 + seeded(i, 19) * 5, animationDelay: `${-seeded(i, 23) * 3}s` }}
          />
        ))}
      </div>
      <div className="relative flex h-full items-center gap-20 px-24">
        <div className="relative flex size-[680px] shrink-0 items-center justify-center">
          <svg viewBox="0 0 680 680" className="absolute inset-0 -rotate-90" aria-hidden>
            <defs>
              <linearGradient id="cd-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#f0abfc" />
                <stop offset="100%" stopColor="#8b5cf6" />
              </linearGradient>
            </defs>
            <circle cx="340" cy="340" r={R} fill="none" stroke="rgb(255 255 255 / 0.1)" strokeWidth="22" />
            <circle
              className="ds-ring"
              cx="340"
              cy="340"
              r={R}
              fill="none"
              stroke="url(#cd-ring)"
              strokeWidth="22"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - shownProgress)}
            />
          </svg>
          <div className="flex flex-col items-center text-center">
            {days > 0 ? (
              <>
                <Rise className="text-4xl font-bold text-fuchsia-200">{word('onlyLeft', lang)}</Rise>
                <div className="mt-4 flex gap-3" dir="ltr">
                  {digits.map((d, i) => (
                    <span
                      key={i}
                      className="ds-flipdigit relative flex items-center justify-center rounded-3xl bg-gradient-to-b from-[#3b1d7a] to-[#1e0b4b] font-black tabular-nums shadow-[0_20px_40px_rgb(0_0_0_/_0.5)]"
                      style={{ ...ms(300 + i * 180), width: cardW, height: cardW * 1.4, fontSize: cardW * 1.15 }}
                    >
                      {d}
                      <span className="absolute inset-x-0 top-1/2 h-1 bg-black/40" />
                    </span>
                  ))}
                </div>
                <Rise delay={700} className="mt-4 text-5xl font-black">
                  {daysWord(days, lang)}
                </Rise>
              </>
            ) : (
              <Rise className="max-w-[460px] text-7xl leading-tight font-black">{word('itsToday', lang)}</Rise>
            )}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          {days > 0 && (
            <Rise delay={200} className="text-4xl font-bold text-fuchsia-200">
              {word('before', lang)}
            </Rise>
          )}
          <Rise as="h1" delay={320} className="text-balance mt-3 line-clamp-3 text-7xl leading-[1.15] font-black">
            {content.title}
          </Rise>
          <Rise delay={440} className="mt-6 inline-flex rounded-full bg-white/10 px-7 py-3 text-4xl font-semibold">
            {formatDate(at, lang, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </Rise>
          {content.body && (
            <Rise as="p" delay={560} className="mt-8 line-clamp-3 text-[34px] leading-snug text-violet-100/80">
              {content.body}
            </Rise>
          )}
        </div>
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Départ à la retraite : hommage bleu nuit et or, couronne de laurier
// ---------------------------------------------------------------------
/** Couronne de laurier dessinée autour de la photo (feuilles qui apparaissent une à une). */
function Laurel({ size }: { size: number }) {
  const c = size / 2;
  const r = size / 2 - 26;
  const leaves: Array<{ x: number; y: number; rot: number; i: number }> = [];
  // Deux branches qui partent du bas et remontent de chaque côté (ouvertes en haut).
  // θ = angle depuis le bas du cercle ; chaque feuille suit la tangente, légèrement inclinée vers l'extérieur.
  const per = 12;
  for (let k = 0; k < per; k++) {
    const theta = ((12 + k * 12) * Math.PI) / 180; // de 12° à 144°
    for (const side of [-1, 1]) {
      const rr = r + (k % 2 === 0 ? 16 : -16);
      const x = c + side * rr * Math.sin(theta);
      const y = c + rr * Math.cos(theta);
      // Direction de la branche (vers le haut le long du cercle)
      const dx = side * Math.cos(theta);
      const dy = -Math.sin(theta);
      const phi = (Math.atan2(dy, dx) * 180) / Math.PI;
      const tilt = (k % 2 === 0 ? -1 : 1) * side * 38;
      leaves.push({ x, y, rot: phi - 90 + tilt, i: k });
    }
  }
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0" aria-hidden>
      <defs>
        <linearGradient id="laurel-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="55%" stopColor="#d4a017" />
          <stop offset="100%" stopColor="#92400e" />
        </linearGradient>
      </defs>
      {/* Tiges */}
      {[-1, 1].map((side) => (
        <path
          key={side}
          className="ds-draw"
          style={ms(350)}
          pathLength={1}
          d={`M ${c + side * r * Math.sin(0.12)} ${c + r * Math.cos(0.12)} A ${r} ${r} 0 0 ${side === 1 ? 0 : 1} ${c + side * r * Math.sin(2.6)} ${c + r * Math.cos(2.6)}`}
          fill="none"
          stroke="#b8860b"
          strokeWidth="4"
          strokeLinecap="round"
        />
      ))}
      {leaves.map((l, j) => (
        <g key={j} transform={`translate(${l.x} ${l.y}) rotate(${l.rot})`}>
          <path className="ds-leaf" style={ms(500 + l.i * 90)} d="M0 -30 C 13 -14, 13 12, 0 30 C -13 12, -13 -14, 0 -30 Z" fill="url(#laurel-gold)" />
          <path className="ds-leaf" style={ms(500 + l.i * 90)} d="M0 -24 L0 24" stroke="#92400e" strokeWidth="1.5" opacity="0.55" />
        </g>
      ))}
    </svg>
  );
}

export function RetirementSlide({ content }: SlideProps) {
  const lang = content.language;
  const p = content.persons[0];
  const years = content.details.years;
  const details = p ? [p.jobTitle, p.department].filter(Boolean).join(' · ') : '';
  return (
    <Canvas content={content} className="text-white" style={{ background: 'radial-gradient(circle at 28% 45%, #1e2a5a 0%, #0b1330 50%, #040814 100%)' }}>
      {/* Poussière d'or */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        {Array.from({ length: 30 }, (_, i) => (
          <span
            key={i}
            className="ds-twinkle absolute rounded-full bg-[#fcd34d]"
            style={{ top: `${seeded(i, 43) * 100}%`, insetInlineStart: `${seeded(i, 47) * 100}%`, width: 2 + seeded(i, 53) * 4, height: 2 + seeded(i, 53) * 4, animationDelay: `${-seeded(i, 59) * 3}s` }}
          />
        ))}
      </div>
      <div aria-hidden className="absolute inset-8 rounded-sm border border-[#d4a017]/25" />
      <div className="relative flex h-full items-center gap-20 px-28">
        {/* Photo dans sa couronne */}
        <Rise delay={150} className="relative flex size-[520px] shrink-0 items-center justify-center">
          <Laurel size={520} />
          {p ? (
            <div className="rounded-full bg-gradient-to-br from-[#fde68a] via-[#d4a017] to-[#92400e] p-2.5 shadow-[0_0_80px_rgb(212_160_23_/_0.35)]">
              <Avatar person={p} size={330} color="#1e2a5a" className="ring-4 ring-[#0b1330]" />
            </div>
          ) : (
            <Medal className="size-48 text-[#d4a017]" strokeWidth={1.4} />
          )}
        </Rise>
        {/* Hommage */}
        <div className="flex min-w-0 flex-1 flex-col">
          <Rise delay={300}>
            <span className="ds-gold-text text-[150px] leading-none font-black tracking-[0.12em] uppercase">{word('thanksBig', lang)}</span>
          </Rise>
          <Rise as="h1" delay={450} className="mt-4 line-clamp-2 text-6xl leading-[1.15] font-bold text-balance">
            {content.title}
          </Rise>
          {p && (
            <Rise delay={580} className="mt-4">
              <div className="text-5xl font-semibold text-[#fde68a]">{p.fullName}</div>
              {details && <div className="mt-1 text-3xl text-white/70">{details}</div>}
            </Rise>
          )}
          {years ? (
            <Rise delay={700} className="mt-6 flex items-center gap-5 text-3xl font-bold tracking-wide text-[#fcd34d]">
              <span className="h-px w-16 bg-[#d4a017]" />
              {yearsOfService(years, lang)}
              <span className="h-px w-16 bg-[#d4a017]" />
            </Rise>
          ) : null}
          {content.body && (
            <Rise as="p" delay={820} className="mt-6 line-clamp-3 max-w-[1000px] text-[32px] leading-snug whitespace-pre-line text-white/80">
              {content.body}
            </Rise>
          )}
        </div>
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Condoléances : sobre, cadre fin, aucune animation
// ---------------------------------------------------------------------
export function CondolencesSlide({ content }: SlideProps) {
  const p = content.persons[0];
  const details = p ? [p.jobTitle, p.department].filter(Boolean).join(' · ') : '';
  return (
    <Canvas content={content} className="bg-[#0b0f14] text-white">
      <div aria-hidden className="absolute inset-10 rounded-sm border border-[#c9a96e]/40" />
      <div aria-hidden className="absolute inset-[52px] rounded-sm border border-[#c9a96e]/15" />
      <div className="relative flex h-full flex-col items-center justify-center px-40 text-center">
        <Flower2 aria-hidden className="size-20 text-[#c9a96e]" strokeWidth={1.2} />
        <h1 className="text-balance mt-8 line-clamp-2 text-7xl leading-[1.2] font-semibold tracking-wide text-white/95">{content.title}</h1>
        <div className="mt-8 flex items-center gap-4" aria-hidden>
          <span className="h-px w-32 bg-[#c9a96e]/60" />
          <span className="size-2 rotate-45 bg-[#c9a96e]" />
          <span className="h-px w-32 bg-[#c9a96e]/60" />
        </div>
        {p && (
          <div className="mt-8 text-5xl font-medium text-white/95">
            {p.fullName}
            {details && <div className="mt-2 text-3xl font-normal text-white/60">{details}</div>}
          </div>
        )}
        {content.body && <p className="mt-8 line-clamp-4 max-w-[1400px] text-[38px] leading-[1.55] whitespace-pre-line text-white/75">{content.body}</p>}
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Fêtes et occasions : décor selon l'occasion
// ---------------------------------------------------------------------
type OccasionTheme = 'night' | 'fireworks' | 'confetti';
const OCCASION_THEME: Record<OccasionKind, OccasionTheme> = {
  RAMADAN: 'night',
  EID_FITR: 'night',
  EID_ADHA: 'night',
  MAWLID: 'night',
  HIJRI_NEW_YEAR: 'night',
  ACHURA: 'night',
  INDEPENDENCE_DAY: 'fireworks',
  REVOLUTION_DAY: 'fireworks',
  NATIONAL_DAY: 'fireworks',
  LABOUR_DAY: 'fireworks',
  NEW_YEAR: 'confetti',
  WOMEN_DAY: 'confetti',
  YENNAYER: 'confetti',
  OTHER: 'confetti',
};
const CONFETTI_STYLE: Partial<Record<OccasionKind, { bg: string; colors: string[] }>> = {
  NEW_YEAR: { bg: 'radial-gradient(circle at 70% 20%, #1e3a8a, #0b1020 70%)', colors: ['#fbbf24', '#fde68a', '#ffffff', '#f59e0b'] },
  WOMEN_DAY: { bg: 'linear-gradient(135deg, #be185d, #7e22ce)', colors: ['#fbcfe8', '#f9a8d4', '#ffffff', '#e9d5ff'] },
  YENNAYER: { bg: 'linear-gradient(135deg, #0369a1, #047857 60%, #a16207)', colors: ['#facc15', '#22c55e', '#38bdf8', '#ef4444'] },
};

/** Lanterne orientale suspendue. */
function Lantern({ height, delay, scale = 1 }: { height: number; delay: number; scale?: number }) {
  return (
    <div style={{ transform: `scale(${scale})`, transformOrigin: '50% 0' }}>
      <div className="ds-lantern flex flex-col items-center" style={{ animationDelay: `${delay}s` }}>
        <span className="w-0.5 bg-amber-200/60" style={{ height }} />
        <svg viewBox="0 0 80 150" className="w-24" aria-hidden>
          <path d="M30 4 h20 l6 14 h-32 z" fill="#d4a017" />
          <path d="M22 20 h36 l10 30 v46 l-10 30 h-36 l-10 -30 v-46 z" fill="#b45309" />
          <path className="ds-glow" d="M26 26 h28 l8 26 v40 l-8 26 h-28 l-8 -26 v-40 z" fill="#fde68a" />
          <path d="M40 26 v92 M18 52 h44 M18 92 h44" stroke="#b45309" strokeWidth="3" />
          <path d="M30 126 h20 l-4 14 h-12 z" fill="#d4a017" />
        </svg>
      </div>
    </div>
  );
}

/** Gerbe de feu d'artifice. */
function Firework({ x, y, color, delay }: { x: string; y: string; color: string; delay: number }) {
  return (
    <div aria-hidden className="absolute" style={{ insetInlineStart: x, top: y }}>
      {Array.from({ length: 14 }, (_, i) => (
        <span
          key={i}
          className="ds-spark"
          style={{ background: color, boxShadow: `0 0 10px ${color}`, animationDelay: `${delay}s`, ['--a' as string]: `${(360 / 14) * i}deg` } as CSSProperties}
        />
      ))}
    </div>
  );
}

export function OccasionSlide({ content }: SlideProps) {
  const lang = content.language;
  const kind = content.details.occasion ?? 'OTHER';
  const theme = OCCASION_THEME[kind];
  const rows = content.details.rows.filter((r) => r.label || r.value);
  const confetti = CONFETTI_STYLE[kind] ?? { bg: 'linear-gradient(135deg, #047857, #064e3b 60%, #022c22)', colors: ['#fde68a', '#ffffff', '#6ee7b7', '#fbbf24'] };
  const background =
    theme === 'night'
      ? 'radial-gradient(circle at 85% 0%, #115e59 0%, #022c22 45%, #020617 100%)'
      : theme === 'fireworks'
        ? 'radial-gradient(circle at 50% 120%, #14532d 0%, #0b1020 60%, #05070d 100%)'
        : confetti.bg;
  return (
    <Canvas content={content} className="text-white" style={{ background }}>
      {theme === 'night' && (
        <>
          {/* Motif géométrique discret */}
          <svg aria-hidden className="absolute inset-0 size-full opacity-[0.07]">
            <defs>
              <pattern id="occ-star" width="120" height="120" patternUnits="userSpaceOnUse">
                <rect x="35" y="35" width="50" height="50" fill="none" stroke="#fde68a" strokeWidth="2" />
                <rect x="35" y="35" width="50" height="50" fill="none" stroke="#fde68a" strokeWidth="2" transform="rotate(45 60 60)" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#occ-star)" />
          </svg>
          {Array.from({ length: 26 }, (_, i) => (
            <span
              key={i}
              aria-hidden
              className="ds-twinkle absolute rounded-full bg-amber-100"
              style={{ top: `${seeded(i, 29) * 70}%`, insetInlineStart: `${seeded(i, 31) * 100}%`, width: 3 + seeded(i, 37) * 4, height: 3 + seeded(i, 37) * 4, animationDelay: `${-seeded(i, 41) * 3}s` }}
            />
          ))}
          {/* Croissant de lune */}
          <span aria-hidden className="ds-glow absolute end-[34%] top-14 size-40 rounded-full" style={{ boxShadow: 'inset -34px 18px 0 0 #fde68a', filter: 'drop-shadow(0 0 24px rgb(253 230 138 / 0.6))' }} />
          {/* Lanternes */}
          <div aria-hidden className="absolute end-20 top-0 flex items-start gap-10">
            <Lantern height={60} delay={0} scale={0.8} />
            <Lantern height={160} delay={-1.5} />
            <Lantern height={30} delay={-3} scale={0.7} />
          </div>
        </>
      )}
      {theme === 'fireworks' && (
        <>
          <Firework x="72%" y="22%" color="#22c55e" delay={0} />
          <Firework x="86%" y="40%" color="#ffffff" delay={0.9} />
          <Firework x="62%" y="48%" color="#ef4444" delay={1.7} />
          <Firework x="90%" y="14%" color="#fbbf24" delay={2.3} />
        </>
      )}
      {theme === 'confetti' && <Confetti colors={confetti.colors} count={26} />}

      <div className="relative flex h-full items-center gap-16 px-24">
        <div className={cn('min-w-0', theme === 'confetti' && rows.length === 0 ? 'flex-1 text-center' : 'max-w-[1050px] flex-1')}>
          <Rise delay={100} className={cn('text-[112px] leading-[1.05] font-black', theme === 'confetti' ? 'text-white' : 'ds-gold-text')}>
            {occasionGreeting(kind, lang)}
          </Rise>
          <Rise as="h1" delay={260} className="text-balance mt-6 line-clamp-2 text-6xl leading-[1.2] font-bold">
            {content.title}
          </Rise>
          {content.body && (
            <Rise as="p" delay={400} className="mt-6 line-clamp-3 text-[34px] leading-snug whitespace-pre-line text-white/80">
              {content.body}
            </Rise>
          )}
        </div>
        {rows.length > 0 && (
          <Rise delay={560} className={cn('w-[540px] shrink-0 overflow-hidden rounded-[2rem] border border-white/15 bg-white/10 shadow-2xl', theme === 'night' && 'mt-64')}>
            <div className="flex items-center gap-3 border-b border-white/15 px-8 py-4 text-3xl font-black text-amber-200">
              <Clock className="size-9" /> {word('specialHours', lang)}
            </div>
            {rows.map((r, i) => (
              <div key={i} className={cn('flex items-center gap-4 px-8 py-4', i > 0 && 'border-t border-white/10')}>
                <span className="min-w-0 flex-1 text-3xl font-semibold">{r.label}</span>
                <span dir="auto" className="shrink-0 text-3xl font-black text-amber-200 tabular-nums">
                  {r.value}
                </span>
              </div>
            ))}
          </Rise>
        )}
      </div>
    </Canvas>
  );
}

// ---------------------------------------------------------------------
// Action solidaire : battement de cœur
// ---------------------------------------------------------------------
const SOLIDARITY_STYLE: Record<SolidarityKind, { icon: LucideIcon; from: string; to: string; accent: string }> = {
  BLOOD: { icon: Droplet, from: '#e11d48', to: '#4c0519', accent: '#fecdd3' },
  COLLECTION: { icon: Gift, from: '#d97706', to: '#451a03', accent: '#fde68a' },
  GREEN: { icon: Leaf, from: '#16a34a', to: '#052e16', accent: '#bbf7d0' },
  OTHER: { icon: HandHeart, from: '#db2777', to: '#500724', accent: '#fbcfe8' },
};

export function SolidaritySlide({ content, now }: SlideProps) {
  const lang = content.language;
  const kind = content.details.solidarityKind ?? 'OTHER';
  const st = SOLIDARITY_STYLE[kind];
  const Icon = st.icon;
  const at = content.eventAt;
  const relative = at ? relativeDay(at, lang, now) : null;
  return (
    <Canvas content={content} className="text-white" style={{ background: `radial-gradient(circle at 22% 50%, ${st.from} 0%, ${st.to} 75%)` }}>
      {/* Tracé d'électrocardiogramme */}
      <svg aria-hidden viewBox="0 0 1920 300" preserveAspectRatio="none" className="absolute inset-x-0 top-1/2 h-[300px] w-full -translate-y-1/2 opacity-30">
        <path
          className="ds-ecg"
          pathLength={1}
          d="M0 150 H520 l30 -20 l25 20 H640 l25 -130 l35 260 l30 -170 l22 40 H900 l30 -25 l30 25 H1920"
          fill="none"
          stroke={st.accent}
          strokeWidth="6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      <div className="relative flex h-full items-center gap-20 px-24">
        <Rise delay={100} className="shrink-0">
          <span className="pulse-ring flex size-[300px] items-center justify-center rounded-full bg-white">
            <Icon className="ds-heartbeat size-40" style={{ color: st.from }} strokeWidth={2} fill={kind === 'BLOOD' ? st.from : 'none'} />
          </span>
        </Rise>
        <div className="flex min-w-0 flex-1 flex-col">
          <Rise className="self-start rounded-full bg-white/15 px-6 py-2 text-3xl font-bold" style={{ color: st.accent }}>
            {solidarityLabel(kind, lang)}
          </Rise>
          <Rise as="h1" delay={140} className="text-balance mt-6 line-clamp-2 text-7xl leading-[1.15] font-black">
            {content.title}
          </Rise>
          {content.body && (
            <Rise as="p" delay={260} className="mt-5 line-clamp-3 text-[34px] leading-snug whitespace-pre-line text-white/85">
              {content.body}
            </Rise>
          )}
          <div className="mt-8 flex flex-wrap gap-4">
            {at && (
              <Rise delay={380} className="flex items-center gap-4 rounded-2xl bg-black/20 px-6 py-3 text-[32px] font-semibold">
                <Clock className="size-9 shrink-0" style={{ color: st.accent }} />
                {formatDate(at, lang, { weekday: 'long', day: 'numeric', month: 'long' })} · {formatTime(at, lang)}
                {relative && <span className="opacity-70">({relative})</span>}
              </Rise>
            )}
            {content.eventLocation && (
              <Rise delay={460} className="flex items-center gap-4 rounded-2xl bg-black/20 px-6 py-3 text-[32px] font-semibold">
                <MapPin className="size-9 shrink-0" style={{ color: st.accent }} />
                {content.eventLocation}
              </Rise>
            )}
          </div>
          {content.details.howTo && (
            <Rise delay={580} className="mt-8 flex items-center gap-5 self-start rounded-3xl bg-white px-8 py-5 text-slate-800 shadow-2xl">
              <ArrowRight className="size-11 shrink-0 rtl:rotate-180" style={{ color: st.from }} strokeWidth={2.8} />
              <span className="min-w-0">
                <span className="block text-2xl font-bold tracking-wide uppercase" style={{ color: st.from }}>
                  {word('howTo', lang)}
                </span>
                <span className="block line-clamp-2 text-[32px] font-semibold">{content.details.howTo}</span>
              </span>
            </Rise>
          )}
        </div>
      </div>
    </Canvas>
  );
}
