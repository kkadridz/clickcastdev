/**
 * Textes fixes et formats de date des diapositives, dans les 3 langues.
 * Chaque annonce est affichée dans SA langue (champ "language").
 */
import {
  RTL_LANGUAGES,
  type AnnouncementType,
  type CongratsCategory,
  type Language,
} from '@baladna/shared';

/** Code de langue utilisé pour formater les dates (Intl). */
export const LOCALES: Record<Language, string> = {
  fr: 'fr-FR',
  ar: 'ar-DZ',
  en: 'en-GB',
};

export const dirOf = (lang: Language): 'rtl' | 'ltr' =>
  RTL_LANGUAGES.includes(lang) ? 'rtl' : 'ltr';

const TYPE_LABELS: Record<AnnouncementType, Record<Language, string>> = {
  NEW_JOINER: { fr: 'Bienvenue', ar: 'مرحباً بكم', en: 'Welcome' },
  DAY_OFF: { fr: 'Journée off', ar: 'يوم عطلة', en: 'Day off' },
  PROMOTION: { fr: 'Promotion', ar: 'ترقية', en: 'Promotion' },
  IMPORTANT: { fr: 'Annonce importante', ar: 'إعلان هام', en: 'Important notice' },
  CONGRATS: { fr: 'Félicitations', ar: 'تهانينا', en: 'Congratulations' },
  EVENT: { fr: 'Événement', ar: 'فعالية', en: 'Event' },
};

const CONGRATS_LABELS: Record<CongratsCategory, Record<Language, string>> = {
  BIRTH: { fr: 'Naissance', ar: 'مولود جديد', en: 'New baby' },
  WEDDING: { fr: 'Mariage', ar: 'زواج', en: 'Wedding' },
  ACHIEVEMENT: { fr: 'Réussite', ar: 'نجاح', en: 'Achievement' },
  SENIORITY: { fr: 'Ancienneté', ar: 'أقدمية', en: 'Work anniversary' },
  OTHER: { fr: 'Félicitations', ar: 'تهانينا', en: 'Congratulations' },
};

const WORDS = {
  arrivedOn: { fr: 'Parmi nous depuis le', ar: 'معنا منذ', en: 'With us since' },
  previousRole: { fr: 'Auparavant :', ar: 'سابقاً:', en: 'Previously:' },
  newRole: { fr: 'Nouveau poste', ar: 'المنصب الجديد', en: 'New role' },
  location: { fr: 'Lieu', ar: 'المكان', en: 'Location' },
} satisfies Record<string, Record<Language, string>>;

export type WordKey = keyof typeof WORDS;

export const typeLabel = (type: AnnouncementType, lang: Language) => TYPE_LABELS[type][lang];
export const congratsLabel = (cat: CongratsCategory, lang: Language) => CONGRATS_LABELS[cat][lang];
export const word = (key: WordKey, lang: Language) => WORDS[key][lang];

/** Met un texte entre guillemets selon les usages de la langue. */
export const quote = (text: string, lang: Language) =>
  lang === 'en' ? `“${text}”` : `« ${text} »`;

/** Met une majuscule au premier mot seulement ("mardi 25 novembre" → "Mardi 25 novembre"). */
export const capitalizeFirst = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** Formate une date ISO dans la langue de l'annonce (première lettre en majuscule). */
export function formatDate(iso: string | Date, lang: Language, options: Intl.DateTimeFormatOptions): string {
  return capitalizeFirst(new Intl.DateTimeFormat(LOCALES[lang], options).format(new Date(iso)));
}

/** Heure au format 24 h (ex. 14:00). */
export const formatTime = (iso: string, lang: Language) =>
  formatDate(iso, lang, { hour: '2-digit', minute: '2-digit', hour12: false });

/** Nombre de jours calendaires entre aujourd'hui et une date. */
function daysUntil(iso: string, now: Date): number {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((start(new Date(iso)) - start(now)) / 86_400_000);
}

/** "aujourd'hui", "demain", "dans 3 jours"… ; null si la date est passée. */
export function relativeDay(iso: string, lang: Language, now: Date): string | null {
  const days = daysUntil(iso, now);
  if (days < 0) return null;
  return new Intl.RelativeTimeFormat(LOCALES[lang], { numeric: 'auto' }).format(days, 'day');
}
