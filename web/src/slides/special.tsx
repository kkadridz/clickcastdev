/**
 * Diapositives « spéciales » : proverbe, idée du jour (avec QR code) et employé du mois.
 * Elles s'intercalent dans la rotation des annonces (voir player/specialItems.ts).
 * Chaque proverbe / idée est affiché dans SA langue (sens de lecture compris).
 */
import { Lightbulb, Quote, ScanLine, Trophy } from 'lucide-react';
import type { Language, NominationReason, PlayerEmployeeOfMonth, PlayerIdea, PlayerProverb } from '@baladna/shared';
import { ideaMailto, useQrSvg } from '../lib/qr';
import { Avatar, Rise, cn } from './parts';
import { capitalizeFirst, dirOf, formatDate } from './i18n';

const TEXTS = {
  proverb: { fr: 'Proverbe du jour', ar: 'حكمة اليوم', en: 'Saying of the day' },
  idea: { fr: 'Idée du jour', ar: 'فكرة اليوم', en: 'Idea of the day' },
  ideaBy: { fr: 'Proposée par', ar: 'اقترحها', en: 'Suggested by' },
  shareIdea: { fr: 'Vous aussi, proposez votre idée !', ar: 'شاركونا أفكاركم أنتم أيضاً!', en: 'Share your idea too!' },
  scan: { fr: 'Scannez ce code pour l’envoyer par e-mail', ar: 'امسحوا الرمز لإرسالها عبر البريد الإلكتروني', en: 'Scan this code to send it by email' },
  employee: { fr: 'Employé du mois', ar: 'موظف الشهر', en: 'Employee of the month' },
  bravo: { fr: 'Bravo et merci !', ar: 'برافو وشكراً!', en: 'Well done and thank you!' },
  credit: { fr: 'Citation : ZenQuotes.io', ar: 'المصدر: ZenQuotes.io', en: 'Quote: ZenQuotes.io' },
} satisfies Record<string, Record<Language, string>>;

const REASONS: Record<NominationReason, Record<Language, string>> = {
  SAFETY: { fr: 'Exemplaire en sécurité', ar: 'قدوة في السلامة', en: 'Safety role model' },
  QUALITY: { fr: 'Qualité du travail', ar: 'جودة العمل', en: 'Quality of work' },
  TEAMWORK: { fr: 'Esprit d’équipe', ar: 'روح الفريق', en: 'Team spirit' },
  INNOVATION: { fr: 'Idée ou amélioration', ar: 'فكرة أو تحسين', en: 'Idea or improvement' },
  PERFORMANCE: { fr: 'Performance remarquable', ar: 'أداء متميز', en: 'Outstanding performance' },
  ATTENDANCE: { fr: 'Assiduité et ponctualité', ar: 'المواظبة والانضباط', en: 'Attendance and punctuality' },
  CUSTOMER: { fr: 'Au service des autres', ar: 'في خدمة الآخرين', en: 'Service to others' },
  OTHER: { fr: 'Engagement exemplaire', ar: 'التزام مثالي', en: 'Outstanding commitment' },
};

const t = (key: keyof typeof TEXTS, lang: Language) => TEXTS[key][lang];

// Couleurs de la charte Baladna
const BRAND = '#97262c';
const BRAND_DARKER = '#4a1215';
const GOLD = '#f2c691';
const GOLD_DARK = '#c9924f';

/** Pastille du type de diapositive, en haut à gauche (à droite en arabe). */
function Label({ icon: Icon, children, className }: { icon: typeof Quote; children: string; className?: string }) {
  return (
    <Rise className={cn('flex items-center gap-4 self-start rounded-full px-8 py-3 text-3xl font-bold', className)}>
      <Icon className="size-10" strokeWidth={2.2} />
      {children}
    </Rise>
  );
}

// ---------------------------------------------------------------------
// Proverbe
// ---------------------------------------------------------------------
export function ProverbSlide({ proverb }: { proverb: PlayerProverb }) {
  const lang = proverb.language;
  // Taille du texte adaptée à sa longueur.
  const size = proverb.text.length > 200 ? 'text-5xl' : proverb.text.length > 110 ? 'text-6xl' : 'text-7xl';
  return (
    <div
      dir={dirOf(lang)}
      lang={lang}
      className="absolute inset-0 overflow-hidden text-white"
      style={{ backgroundImage: `linear-gradient(135deg, ${BRAND} 0%, ${BRAND_DARKER} 100%)` }}
    >
      <Quote aria-hidden strokeWidth={1} className="pointer-events-none absolute -end-24 -bottom-32 size-[760px] opacity-[0.08]" />
      <div className="relative flex h-full flex-col px-24 pt-14 pb-16">
        <Label icon={Quote} className="bg-white/15 text-[#f8e6cc]">
          {t('proverb', lang)}
        </Label>
        <div className="flex flex-1 flex-col justify-center">
          <Rise delay={150}>
            <Quote className="size-24 rtl:-scale-x-100" style={{ color: GOLD }} strokeWidth={2.4} />
          </Rise>
          <Rise as="p" delay={280} className={cn('mt-6 max-w-[1500px] leading-[1.3] font-extrabold', size)}>
            {proverb.text}
          </Rise>
          {proverb.author && (
            <Rise delay={480} className="mt-10 flex items-center gap-5 text-4xl font-semibold" style={{ color: GOLD }}>
              <span className="h-1 w-20 rounded-full" style={{ background: GOLD }} />
              {proverb.author}
            </Rise>
          )}
        </div>
        {proverb.online && <div className="text-xl opacity-60">{t('credit', lang)}</div>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Idée du jour (avec QR code pour proposer la sienne ; l'adresse n'est pas affichée,
// elle est seulement contenue dans le QR code)
// ---------------------------------------------------------------------
export function IdeaSlide({ idea, email, qrImageUrl }: { idea: PlayerIdea; email: string; qrImageUrl: string | null }) {
  const lang = idea.language;
  const generated = useQrSvg(qrImageUrl ? null : ideaMailto(email));
  const size = idea.text.length > 200 ? 'text-5xl' : idea.text.length > 110 ? 'text-6xl' : 'text-7xl';
  return (
    <div
      dir={dirOf(lang)}
      lang={lang}
      className="absolute inset-0 overflow-hidden text-white"
      style={{ backgroundImage: `linear-gradient(135deg, ${GOLD_DARK} 0%, #7a4b1e 100%)` }}
    >
      <Lightbulb aria-hidden strokeWidth={1} className="pointer-events-none absolute -start-32 -bottom-40 size-[700px] opacity-[0.08]" />
      <div className="relative flex h-full gap-16 px-24 pt-14 pb-16">
        <div className="flex min-w-0 flex-1 flex-col">
          <Label icon={Lightbulb} className="bg-white/20">
            {t('idea', lang)}
          </Label>
          <div className="flex flex-1 flex-col justify-center">
            <Rise as="p" delay={200} className={cn('leading-[1.3] font-extrabold', size)}>
              {idea.text}
            </Rise>
            {idea.employeeName && (
              <Rise delay={420} className="mt-10 text-4xl">
                <span className="opacity-80">{t('ideaBy', lang)} </span>
                <span className="font-bold">{idea.employeeName}</span>
                {idea.department && <span className="opacity-80"> · {idea.department}</span>}
              </Rise>
            )}
          </div>
        </div>

        {/* Appel à proposer son idée */}
        <Rise delay={350} className="flex w-[520px] shrink-0 flex-col items-center justify-center self-center rounded-[2.5rem] bg-white p-10 text-center text-slate-800 shadow-2xl">
          <div className="text-4xl leading-tight font-extrabold" style={{ color: BRAND }}>
            {t('shareIdea', lang)}
          </div>
          <div className="mt-6 size-[380px] overflow-hidden rounded-2xl border-4 p-2" style={{ borderColor: GOLD }}>
            {qrImageUrl ? (
              <img src={qrImageUrl} alt="QR code" className="size-full object-contain" />
            ) : generated ? (
              <div className="size-full [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: generated }} />
            ) : null}
          </div>
          <div className="mt-5 flex items-center gap-3 text-2xl text-slate-600">
            <ScanLine className="size-7 shrink-0" style={{ color: GOLD_DARK }} />
            {t('scan', lang)}
          </div>
        </Rise>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------
// Employé du mois
// ---------------------------------------------------------------------
export function EmployeeOfMonthSlide({ employee, lang = 'fr' }: { employee: PlayerEmployeeOfMonth; lang?: Language }) {
  const month = capitalizeFirst(formatDate(`${employee.month}-15T12:00:00`, lang, { month: 'long', year: 'numeric' }));
  return (
    <div
      dir={dirOf(lang)}
      lang={lang}
      className="absolute inset-0 overflow-hidden text-white"
      style={{ backgroundImage: `radial-gradient(circle at 30% 40%, ${BRAND} 0%, ${BRAND_DARKER} 75%)` }}
    >
      <Trophy aria-hidden strokeWidth={1} className="pointer-events-none absolute -end-28 -bottom-36 size-[760px] opacity-[0.08]" />
      <div className="relative flex h-full flex-col px-24 pt-14 pb-16">
        <Label icon={Trophy} className="bg-white/15">
          {`${t('employee', lang)} · ${month}`}
        </Label>
        <div className="flex flex-1 items-center gap-20">
          <Rise delay={200}>
            <Avatar
              person={{ id: employee.id, fullName: employee.fullName, photoUrl: employee.photoUrl, jobTitle: null, newJobTitle: null, department: null, arrivalDate: null, message: null }}
              size={400}
              color={GOLD_DARK}
              className="shadow-2xl ring-[14px] ring-[#f2c691]"
            />
          </Rise>
          <div className="min-w-0 flex-1">
            <Rise delay={320} className="inline-flex items-center gap-4 rounded-full px-7 py-2 text-3xl font-bold text-[#4a1215]" style={{ background: GOLD }}>
              <Trophy className="size-8" /> {REASONS[employee.reason][lang]}
            </Rise>
            <Rise delay={420} className="mt-6 text-8xl leading-[1.1] font-extrabold">
              <span dir="auto">{employee.fullName}</span>
            </Rise>
            {(employee.jobTitle || employee.department) && (
              <Rise delay={520} className="mt-4 text-4xl opacity-85">
                {[employee.jobTitle, employee.department].filter(Boolean).join(' · ')}
              </Rise>
            )}
            <Rise as="p" delay={640} className="mt-8 line-clamp-4 text-4xl leading-[1.45] opacity-95">
              <span dir="auto">{employee.details}</span>
            </Rise>
            <Rise delay={760} className="mt-8 text-4xl font-bold" style={{ color: GOLD }}>
              {t('bravo', lang)}
            </Rise>
          </div>
        </div>
      </div>
    </div>
  );
}
