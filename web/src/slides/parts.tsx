/**
 * Éléments réutilisables des diapositives : cadre commun, titre, texte,
 * avatar, carte calendrier…
 *
 * Toutes les tailles sont en pixels pour un écran 1920x1080 : le lecteur
 * met ensuite l'ensemble à l'échelle de l'écran réel.
 */
import type { CSSProperties, ElementType, ReactNode } from 'react';
import {
  BriefcaseBusiness,
  CalendarClock,
  CalendarOff,
  ClipboardCheck,
  FileClock,
  Flower2,
  GraduationCap,
  HandHeart,
  HardHat,
  Hourglass,
  Medal,
  Megaphone,
  MoonStar,
  PackageOpen,
  PartyPopper,
  Sunset,
  TrendingUp,
  UserPlus,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import {
  ANNOUNCEMENT_TEMPLATES,
  type AnnouncementType,
  type Language,
  type PlayerContent,
  type PlayerPerson,
} from '@baladna/shared';
import { dirOf, formatDate, typeLabel } from './i18n';

/** Icône de chaque type d'annonce (cf. ANNOUNCEMENT_TEMPLATES). */
export const TYPE_ICONS: Record<AnnouncementType, LucideIcon> = {
  NEW_JOINER: UserPlus,
  DAY_OFF: CalendarOff,
  PROMOTION: TrendingUp,
  IMPORTANT: Megaphone,
  CONGRATS: PartyPopper,
  EVENT: CalendarClock,
  SAFETY: HardHat,
  VISIT: ClipboardCheck,
  TEAM_RECORD: Medal,
  NEW_PRODUCT: PackageOpen,
  CANTEEN_MENU: UtensilsCrossed,
  TRAINING: GraduationCap,
  JOB_OFFER: BriefcaseBusiness,
  ADMIN_REMINDER: FileClock,
  COUNTDOWN: Hourglass,
  RETIREMENT: Sunset,
  CONDOLENCES: Flower2,
  OCCASION: MoonStar,
  SOLIDARITY: HandHeart,
};

export const cn = (...classes: Array<string | false | null | undefined>) =>
  classes.filter(Boolean).join(' ');

/** Couleur du modèle visuel d'une annonce. */
export const colorOf = (content: PlayerContent) =>
  ANNOUNCEMENT_TEMPLATES[content.type ?? 'IMPORTANT'].color;

/** Version assombrie d'une couleur (pour les dégradés). */
export const darker = (color: string, amount = 40) =>
  `color-mix(in oklab, ${color} ${100 - amount}%, black)`;

/** Élément qui apparaît en glissant vers le haut, avec un délai (ms). */
export function Rise({
  as: Tag = 'div',
  delay = 0,
  className,
  style,
  children,
}: {
  as?: ElementType;
  delay?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <Tag className={cn('rise', className)} style={{ animationDelay: `${delay}ms`, ...style }}>
      {children}
    </Tag>
  );
}

/**
 * Cadre commun : fond coloré du modèle, pastille du type, grande icône décorative.
 *  - label : texte de la pastille (par défaut, le nom du type) ;
 *  - icon  : icône de la pastille et du filigrane (par défaut, celle du type) ;
 *  - calm  : aucune animation (ex. condoléances).
 */
export function SlideFrame({
  content,
  children,
  label,
  icon,
  calm = false,
}: {
  content: PlayerContent;
  children: ReactNode;
  label?: string;
  icon?: LucideIcon;
  calm?: boolean;
}) {
  const type = content.type ?? 'IMPORTANT';
  const color = colorOf(content);
  const Icon = icon ?? TYPE_ICONS[type];

  return (
    <div
      dir={dirOf(content.language)}
      lang={content.language}
      className={cn('absolute inset-0 overflow-hidden text-white', calm && 'calm')}
      style={{ backgroundImage: `linear-gradient(135deg, ${color} 0%, ${darker(color, 45)} 100%)` }}
    >
      {/* Grande icône décorative en filigrane */}
      <Icon
        aria-hidden
        strokeWidth={1.2}
        className="pointer-events-none absolute -end-28 -bottom-36 size-[760px] opacity-[0.09]"
      />

      <div className="relative flex h-full flex-col px-24 pt-14 pb-16">
        <Rise className="flex items-center gap-4 self-start rounded-full bg-white/20 px-8 py-3 text-3xl font-bold">
          <Icon className="size-10" strokeWidth={2.2} />
          {label ?? typeLabel(type, content.language)}
        </Rise>

        <div className="mt-10 flex min-h-0 flex-1 gap-16">
          <div className="flex min-w-0 flex-1 flex-col">{children}</div>
          {content.imageUrl && (
            <Rise delay={300} className="w-[38%] shrink-0">
              <img
                src={content.imageUrl}
                alt=""
                className="h-full w-full rounded-[2.5rem] object-cover shadow-2xl"
              />
            </Rise>
          )}
        </div>
      </div>
    </div>
  );
}

/** Titre principal. */
export function Title({ children, className, delay = 120 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <Rise as="h1" delay={delay} className={cn('text-7xl leading-[1.2] font-extrabold', className)}>
      {children}
    </Rise>
  );
}

/** Texte de l'annonce (4 lignes maximum). */
export function Body({ children, className, delay = 260 }: { children: ReactNode; className?: string; delay?: number }) {
  if (!children) return null;
  return (
    <Rise
      as="p"
      delay={delay}
      className={cn('line-clamp-4 text-4xl leading-[1.45] whitespace-pre-line opacity-95', className)}
    >
      {children}
    </Rise>
  );
}

/** Pastille claire (ex. "dans 3 jours"). */
export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-3 rounded-full bg-white/20 px-6 py-2 text-3xl font-semibold', className)}>
      {children}
    </span>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** Photo ronde d'une personne, ou ses initiales si pas de photo. */
export function Avatar({
  person,
  size,
  color,
  className,
}: {
  person: PlayerPerson;
  size: number;
  color: string;
  className?: string;
}) {
  const style: CSSProperties = { width: size, height: size };
  if (person.photoUrl) {
    return <img src={person.photoUrl} alt="" style={style} className={cn('shrink-0 rounded-full object-cover', className)} />;
  }
  return (
    <div
      style={{ ...style, fontSize: size * 0.38, backgroundImage: `linear-gradient(135deg, ${color}, ${darker(color, 35)})` }}
      className={cn('flex shrink-0 items-center justify-center rounded-full font-bold text-white', className)}
    >
      {initials(person.fullName)}
    </div>
  );
}

/** Carte façon calendrier mural : jour de la semaine, numéro, mois. */
export function CalendarCard({
  iso,
  lang,
  color,
  width = 300,
  footer,
}: {
  iso: string;
  lang: Language;
  color: string;
  width?: number;
  footer?: ReactNode;
}) {
  return (
    <div style={{ width }} className="overflow-hidden rounded-[2.5rem] bg-white text-center text-slate-800 shadow-2xl">
      <div className="py-4 text-3xl font-bold text-white" style={{ background: darker(color, 25) }}>
        {formatDate(iso, lang, { weekday: 'long' })}
      </div>
      <div className="pt-4 text-[150px] leading-none font-extrabold" style={{ color }}>
        {formatDate(iso, lang, { day: 'numeric' })}
      </div>
      <div className="pt-2 pb-6 text-3xl font-semibold text-slate-600">
        {formatDate(iso, lang, { month: 'long', year: 'numeric' })}
      </div>
      {footer && <div className="border-t border-slate-200 py-4 text-4xl font-bold" style={{ color }}>{footer}</div>}
    </div>
  );
}
