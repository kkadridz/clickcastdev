/**
 * Modèles de diapositives des 6 premiers types d'annonce (les autres : moreSlides.tsx).
 * Chaque modèle reçoit l'annonce et l'heure actuelle (pour "dans 3 jours"…).
 */
import {
  ArrowRight,
  Award,
  Baby,
  Clock,
  Heart,
  MapPin,
  Megaphone,
  PartyPopper,
  Sparkles,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import type { CongratsCategory, PlayerContent } from '@baladna/shared';
import {
  Avatar,
  Body,
  CalendarCard,
  Chip,
  Rise,
  SlideFrame,
  Title,
  cn,
  colorOf,
} from './parts';
import { congratsLabel, formatDate, formatTime, quote, relativeDay, word } from './i18n';
import { WelcomeProfileSlide } from './WelcomeProfileSlide';

export interface SlideProps {
  content: PlayerContent;
  now: Date;
}

// ---------------------------------------------------------------------
// Bienvenue aux nouveaux collaborateurs
// ---------------------------------------------------------------------
export function NewJoinerSlide({ content }: SlideProps) {
  // Modèle « Portrait et parcours » (annonce de nomination).
  if (content.layout === 'PROFILE') return <WelcomeProfileSlide content={content} />;
  const color = colorOf(content);
  const lang = content.language;
  const persons = content.persons;

  // Une seule personne : grande carte horizontale.
  if (persons.length === 1) {
    const p = persons[0]!;
    return (
      <SlideFrame content={content}>
        <Title>{content.title}</Title>
        <Body className="mt-4">{content.body}</Body>
        <Rise delay={420} className="mt-auto flex items-center gap-12 rounded-[2.5rem] bg-white p-10 text-slate-800 shadow-2xl">
          <Avatar person={p} size={220} color={color} />
          <div className="min-w-0 flex-1">
            <div className="text-6xl font-extrabold">{p.fullName}</div>
            {p.jobTitle && <div className="mt-2 text-4xl text-slate-600">{p.jobTitle}</div>}
            <div className="mt-4 flex flex-wrap items-center gap-4 text-2xl">
              {p.department && (
                <span className="rounded-full px-5 py-1 font-semibold" style={{ background: `${color}1f`, color }}>
                  {p.department}
                </span>
              )}
              {p.arrivalDate && (
                <span className="text-slate-500">
                  {word('arrivedOn', lang)} {formatDate(p.arrivalDate, lang, { day: 'numeric', month: 'long' })}
                </span>
              )}
            </div>
            {p.message && <div className="mt-4 text-3xl text-slate-700 italic">{quote(p.message, lang)}</div>}
          </div>
        </Rise>
      </SlideFrame>
    );
  }

  // Plusieurs personnes : une carte par personne (4 par ligne maximum).
  const cols = Math.min(persons.length, 4);
  const compact = persons.length > 3;
  return (
    <SlideFrame content={content}>
      <Title className="text-6xl">{content.title}</Title>
      <Body className="mt-3 line-clamp-2 text-3xl">{content.body}</Body>
      <div className="mt-auto grid gap-8" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {persons.map((p, i) => (
          <Rise
            key={p.id}
            delay={400 + i * 160}
            className="flex flex-col items-center rounded-[2rem] bg-white px-6 py-8 text-center text-slate-800 shadow-2xl"
          >
            <Avatar person={p} size={compact ? 110 : 140} color={color} />
            <div className={cn('mt-4 font-extrabold', compact ? 'text-3xl' : 'text-4xl')}>{p.fullName}</div>
            {p.jobTitle && <div className="mt-1 text-2xl text-slate-600">{p.jobTitle}</div>}
            {p.department && (
              <div className="mt-3 rounded-full px-4 py-1 text-xl font-semibold" style={{ background: `${color}1f`, color }}>
                {p.department}
              </div>
            )}
            {p.message && !compact && (
              <div className="mt-3 line-clamp-2 text-2xl text-slate-600 italic">{quote(p.message, lang)}</div>
            )}
          </Rise>
        ))}
      </div>
    </SlideFrame>
  );
}

// ---------------------------------------------------------------------
// Journée off / congé
// ---------------------------------------------------------------------
export function DayOffSlide({ content, now }: SlideProps) {
  const color = colorOf(content);
  const lang = content.language;
  const from = content.offFrom ?? content.startAt;
  const to = content.offTo;
  const isRange = !!to && formatDate(to, lang, { dateStyle: 'short' }) !== formatDate(from, lang, { dateStyle: 'short' });
  const relative = relativeDay(from, lang, now);

  return (
    <SlideFrame content={content}>
      <div className="flex flex-1 items-center gap-20">
        <Rise delay={200} className="flex shrink-0 items-center gap-6">
          <CalendarCard iso={from} lang={lang} color={color} width={isRange ? 270 : 320} />
          {isRange && (
            <>
              <ArrowRight className="size-16 opacity-80 rtl:rotate-180" strokeWidth={2.5} />
              <CalendarCard iso={to} lang={lang} color={color} width={270} />
            </>
          )}
        </Rise>
        <div className="min-w-0 flex-1">
          <Title>{content.title}</Title>
          <Body className="mt-6">{content.body}</Body>
          {relative && (
            <Rise delay={420} className="mt-10">
              <Chip>{relative}</Chip>
            </Rise>
          )}
        </div>
      </div>
    </SlideFrame>
  );
}

// ---------------------------------------------------------------------
// Promotion
// ---------------------------------------------------------------------
export function PromotionSlide({ content }: SlideProps) {
  const color = colorOf(content);
  const lang = content.language;
  const p = content.persons[0];

  if (!p) return <ImportantSlide content={content} now={new Date()} />;

  return (
    <SlideFrame content={content}>
      <div className="flex flex-1 items-center gap-20">
        <Rise delay={200}>
          <Avatar person={p} size={360} color={color} className="shadow-2xl ring-[14px] ring-white/30" />
        </Rise>
        <div className="min-w-0 flex-1">
          <Rise delay={100} className="text-4xl font-semibold opacity-90">
            {content.title}
          </Rise>
          <Rise delay={240} className="mt-2 text-8xl leading-[1.15] font-extrabold">
            {p.fullName}
          </Rise>
          {p.jobTitle && (
            <Rise delay={380} className="mt-8 text-3xl opacity-80">
              {word('previousRole', lang)} {p.jobTitle}
            </Rise>
          )}
          {p.newJobTitle && (
            <Rise delay={520} className="mt-4">
              <div className="inline-flex items-center gap-5 rounded-3xl bg-white px-10 py-5 text-5xl font-extrabold shadow-2xl" style={{ color }}>
                <TrendingUp className="size-14 shrink-0" strokeWidth={2.5} />
                {p.newJobTitle}
              </div>
            </Rise>
          )}
          <Body delay={660} className="mt-8 line-clamp-3 text-3xl">
            {content.body}
          </Body>
        </div>
      </div>
    </SlideFrame>
  );
}

// ---------------------------------------------------------------------
// Annonce importante
// ---------------------------------------------------------------------
export function ImportantSlide({ content }: SlideProps) {
  return (
    <SlideFrame content={content}>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <Rise delay={150}>
          <div className="pulse-ring flex size-40 items-center justify-center rounded-full bg-white/20">
            <Megaphone className="size-20" strokeWidth={2} />
          </div>
        </Rise>
        <Title delay={280} className="mt-10 text-8xl">
          {content.title}
        </Title>
        <Body delay={420} className="mt-8 max-w-[1500px] text-5xl">
          {content.body}
        </Body>
      </div>
    </SlideFrame>
  );
}

// ---------------------------------------------------------------------
// Félicitations
// ---------------------------------------------------------------------
const CONGRATS_ICONS: Record<CongratsCategory, LucideIcon> = {
  BIRTH: Baby,
  WEDDING: Heart,
  ACHIEVEMENT: Trophy,
  SENIORITY: Award,
  OTHER: PartyPopper,
};

/** Positions des étincelles décoratives (en % de la diapositive). */
const SPARKLES = [
  // Placées dans les marges (haut, bas, bord) pour ne jamais passer sur le texte.
  { top: 4, left: 62, size: 70, delay: 0 },
  { top: 8, left: 90, size: 50, delay: 1.5 },
  { top: 86, left: 46, size: 44, delay: 3 },
  { top: 84, left: 92, size: 60, delay: 2.2 },
];

export function CongratsSlide({ content }: SlideProps) {
  const color = colorOf(content);
  const lang = content.language;
  const category = content.congratsCategory ?? 'OTHER';
  const CatIcon = CONGRATS_ICONS[category];
  const p = content.persons[0];
  const details = p ? [p.jobTitle, p.department].filter(Boolean).join(' · ') : '';

  return (
    <SlideFrame content={content}>
      {SPARKLES.map((s, i) => (
        <Sparkles
          key={i}
          aria-hidden
          className="float pointer-events-none absolute opacity-30"
          style={{ top: `${s.top}%`, insetInlineStart: `${s.left}%`, width: s.size, height: s.size, animationDelay: `${s.delay}s` }}
        />
      ))}
      <div className="flex flex-1 items-center gap-20">
        {p && (
          <Rise delay={200}>
            <Avatar person={p} size={340} color={color} className="shadow-2xl ring-[14px] ring-white/30" />
          </Rise>
        )}
        <div className="min-w-0 flex-1">
          <Rise delay={100}>
            <span className="inline-flex items-center gap-3 rounded-full bg-white px-7 py-2 text-3xl font-bold" style={{ color }}>
              <CatIcon className="size-9" strokeWidth={2.4} />
              {congratsLabel(category, lang)}
            </span>
          </Rise>
          <Title delay={240} className="mt-6 text-8xl">
            {content.title}
          </Title>
          {p && (
            <Rise delay={360} className="mt-4 text-4xl font-semibold opacity-90">
              {p.fullName}
              {details && <span className="font-normal opacity-80"> — {details}</span>}
            </Rise>
          )}
          <Body delay={480} className="mt-8">
            {content.body}
          </Body>
        </div>
      </div>
    </SlideFrame>
  );
}

// ---------------------------------------------------------------------
// Événement
// ---------------------------------------------------------------------
export function EventSlide({ content, now }: SlideProps) {
  const color = colorOf(content);
  const lang = content.language;
  const at = content.eventAt ?? content.startAt;
  const relative = relativeDay(at, lang, now);

  return (
    <SlideFrame content={content}>
      <div className="flex flex-1 items-center gap-20">
        <Rise delay={200} className="shrink-0">
          <CalendarCard iso={at} lang={lang} color={color} width={320} footer={formatTime(at, lang)} />
        </Rise>
        <div className="min-w-0 flex-1">
          <Title>{content.title}</Title>
          <Body className="mt-6 line-clamp-3">{content.body}</Body>
          <div className="mt-10 flex flex-col gap-5 text-4xl font-semibold">
            <Rise delay={400} className="flex items-center gap-5">
              <Clock className="size-12 shrink-0" strokeWidth={2.2} />
              <span>
                {formatDate(at, lang, { weekday: 'long', day: 'numeric', month: 'long' })} · {formatTime(at, lang)}
              </span>
            </Rise>
            {content.eventLocation && (
              <Rise delay={520} className="flex items-center gap-5">
                <MapPin className="size-12 shrink-0" strokeWidth={2.2} />
                <span>{content.eventLocation}</span>
              </Rise>
            )}
          </div>
          {relative && (
            <Rise delay={640} className="mt-10">
              <Chip>{relative}</Chip>
            </Rise>
          )}
        </div>
      </div>
    </SlideFrame>
  );
}
