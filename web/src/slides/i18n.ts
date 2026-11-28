/**
 * Textes fixes et formats de date des diapositives, dans les 3 langues.
 * Chaque annonce est affichée dans SA langue (champ "language").
 */
import {
  RTL_LANGUAGES,
  type AnnouncementType,
  type CongratsCategory,
  type Language,
  type OccasionKind,
  type PpeItem,
  type SolidarityKind,
  type VisitKind,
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
  SAFETY: { fr: 'Consigne de sécurité', ar: 'تعليمات السلامة', en: 'Safety instruction' },
  VISIT: { fr: 'Visite', ar: 'زيارة', en: 'Visit' },
  TEAM_RECORD: { fr: 'Record d’équipe', ar: 'إنجاز الفريق', en: 'Team record' },
  NEW_PRODUCT: { fr: 'Nouveau produit', ar: 'منتج جديد', en: 'New product' },
  CANTEEN_MENU: { fr: 'Menu de la cantine', ar: 'قائمة الطعام', en: 'Canteen menu' },
  TRAINING: { fr: 'Formation', ar: 'تكوين', en: 'Training' },
  JOB_OFFER: { fr: 'Offre d’emploi interne', ar: 'عرض عمل داخلي', en: 'Internal job opening' },
  ADMIN_REMINDER: { fr: 'Rappel administratif', ar: 'تذكير إداري', en: 'Admin reminder' },
  COUNTDOWN: { fr: 'Compte à rebours', ar: 'العد التنازلي', en: 'Countdown' },
  RETIREMENT: { fr: 'Départ à la retraite', ar: 'التقاعد', en: 'Retirement' },
  CONDOLENCES: { fr: 'Condoléances', ar: 'تعزية', en: 'Condolences' },
  OCCASION: { fr: 'Bonne fête', ar: 'مناسبة سعيدة', en: 'Celebration' },
  SOLIDARITY: { fr: 'Action solidaire', ar: 'عمل تضامني', en: 'Solidarity' },
};

const PPE_TEXT: Record<PpeItem, Record<Language, string>> = {
  HELMET: { fr: 'Casque', ar: 'خوذة', en: 'Helmet' },
  GLASSES: { fr: 'Lunettes', ar: 'نظارات واقية', en: 'Safety glasses' },
  EARPLUGS: { fr: 'Protection auditive', ar: 'واقي السمع', en: 'Hearing protection' },
  MASK: { fr: 'Masque', ar: 'كمامة', en: 'Mask' },
  GLOVES: { fr: 'Gants', ar: 'قفازات', en: 'Gloves' },
  VEST: { fr: 'Gilet haute visibilité', ar: 'سترة عاكسة', en: 'Hi-vis vest' },
  SHOES: { fr: 'Chaussures de sécurité', ar: 'حذاء الأمان', en: 'Safety shoes' },
  HAIRNET: { fr: 'Charlotte', ar: 'غطاء الشعر', en: 'Hairnet' },
  HARNESS: { fr: 'Harnais', ar: 'حزام الأمان', en: 'Harness' },
};

const VISIT_TEXT: Record<VisitKind, Record<Language, string>> = {
  CLIENT: { fr: 'Visite client', ar: 'زيارة زبون', en: 'Customer visit' },
  AUDIT: { fr: 'Audit', ar: 'تدقيق', en: 'Audit' },
  DELEGATION: { fr: 'Délégation officielle', ar: 'وفد رسمي', en: 'Official delegation' },
  OTHER: { fr: 'Visite', ar: 'زيارة', en: 'Visit' },
};

/** Vœux affichés en grand pour chaque occasion. */
const OCCASION_TEXT: Record<OccasionKind, Record<Language, string>> = {
  RAMADAN: { fr: 'Ramadan Moubarak', ar: 'رمضان مبارك', en: 'Ramadan Mubarak' },
  EID_FITR: { fr: 'Aïd Moubarak', ar: 'عيد فطر مبارك', en: 'Eid Mubarak' },
  EID_ADHA: { fr: 'Aïd Moubarak', ar: 'عيد أضحى مبارك', en: 'Eid Mubarak' },
  MAWLID: { fr: 'Mawlid Ennabaoui', ar: 'مولد نبوي شريف', en: 'Mawlid al-Nabi' },
  HIJRI_NEW_YEAR: { fr: 'Bonne année de l’Hégire', ar: 'سنة هجرية سعيدة', en: 'Happy Hijri New Year' },
  ACHURA: { fr: 'Achoura', ar: 'عاشوراء', en: 'Ashura' },
  YENNAYER: { fr: 'Assegas Ameggaz', ar: 'أسقاس أمقاز', en: 'Happy Yennayer' },
  NEW_YEAR: { fr: 'Bonne année', ar: 'سنة سعيدة', en: 'Happy New Year' },
  WOMEN_DAY: { fr: 'Bonne fête à toutes les femmes', ar: 'عيد سعيد لكل النساء', en: 'Happy Women’s Day' },
  LABOUR_DAY: { fr: 'Bonne fête du travail', ar: 'عيد عمال سعيد', en: 'Happy Labour Day' },
  INDEPENDENCE_DAY: { fr: 'Fête de l’indépendance', ar: 'عيد الاستقلال', en: 'Independence Day' },
  REVOLUTION_DAY: { fr: '1er Novembre 1954', ar: 'أول نوفمبر 1954', en: '1 November 1954' },
  NATIONAL_DAY: { fr: 'Fête nationale', ar: 'اليوم الوطني', en: 'National Day' },
  OTHER: { fr: 'Bonne fête', ar: 'عيد سعيد', en: 'Happy holidays' },
};

const SOLIDARITY_TEXT: Record<SolidarityKind, Record<Language, string>> = {
  BLOOD: { fr: 'Don du sang', ar: 'تبرع بالدم', en: 'Blood donation' },
  COLLECTION: { fr: 'Collecte solidaire', ar: 'حملة تضامنية', en: 'Charity drive' },
  GREEN: { fr: 'Journée verte', ar: 'يوم أخضر', en: 'Green day' },
  OTHER: { fr: 'Action solidaire', ar: 'عمل تضامني', en: 'Solidarity action' },
};

const CONGRATS_LABELS: Record<CongratsCategory, Record<Language, string>> = {
  BIRTH: { fr: 'Naissance', ar: 'مولود جديد', en: 'New baby' },
  WEDDING: { fr: 'Mariage', ar: 'زواج', en: 'Wedding' },
  ACHIEVEMENT: { fr: 'Réussite', ar: 'نجاح', en: 'Achievement' },
  SENIORITY: { fr: 'Ancienneté', ar: 'أقدمية', en: 'Work anniversary' },
  OTHER: { fr: 'Félicitations', ar: 'تهانينا', en: 'Congratulations' },
};

const WORDS = {
  page: { fr: 'Page', ar: 'صفحة', en: 'Page' },
  presentation: { fr: 'Présentation', ar: 'عرض تقديمي', en: 'Presentation' },
  keysHint: { fr: 'Flèches du clavier : page suivante / précédente', ar: 'أسهم لوحة المفاتيح: الصفحة التالية / السابقة', en: 'Arrow keys: next / previous page' },
  loadingDocument: { fr: 'Chargement de la présentation…', ar: 'جارٍ تحميل العرض…', en: 'Loading presentation…' },
  arrivedOn: { fr: 'Parmi nous depuis le', ar: 'معنا منذ', en: 'With us since' },
  previousRole: { fr: 'Auparavant :', ar: 'سابقاً:', en: 'Previously:' },
  newRole: { fr: 'Nouveau poste', ar: 'المنصب الجديد', en: 'New role' },
  location: { fr: 'Lieu', ar: 'المكان', en: 'Location' },
  mandatoryPpe: { fr: 'Équipements obligatoires', ar: 'معدات الحماية الإلزامية', en: 'Mandatory equipment' },
  zone: { fr: 'Zone :', ar: 'المنطقة:', en: 'Area:' },
  visitors: { fr: 'Visiteurs :', ar: 'الزوار:', en: 'Visitors:' },
  launch: { fr: 'Lancement :', ar: 'الإطلاق:', en: 'Launch:' },
  trainer: { fr: 'Formateur :', ar: 'المكوّن:', en: 'Trainer:' },
  audience: { fr: 'Pour :', ar: 'لفائدة:', en: 'For:' },
  deadline: { fr: 'Date limite :', ar: 'آخر أجل:', en: 'Deadline:' },
  contact: { fr: 'Contact :', ar: 'للاتصال:', en: 'Contact:' },
  effectiveFrom: { fr: 'À partir du', ar: 'ابتداءً من', en: 'From' },
  specialHours: { fr: 'Horaires spéciaux', ar: 'مواعيد خاصة', en: 'Special hours' },
  howTo: { fr: 'Comment participer', ar: 'كيف تشارك', en: 'How to take part' },
  onlyLeft: { fr: 'Plus que', ar: 'لم يتبقَّ سوى', en: 'Only' },
  itsToday: { fr: 'C’est aujourd’hui !', ar: 'إنه اليوم!', en: 'It’s today!' },
  before: { fr: 'avant', ar: 'قبل', en: 'until' },
  hiring1: { fr: 'Nous', ar: 'نحن', en: 'We’re' },
  hiring2: { fr: 'recrutons', ar: 'نوظّف', en: 'hiring' },
  newWord: { fr: 'Nouveau', ar: 'جديد', en: 'New' },
  visitor: { fr: 'Visiteur', ar: 'زائر', en: 'Visitor' },
  session: { fr: 'Session', ar: 'الدورة', en: 'Session' },
  checkBefore: { fr: 'Avant d’entrer, je vérifie :', ar: 'قبل الدخول، أتحقق من:', en: 'Before entering, I check:' },
  readyToWork: { fr: 'Prêt à travailler en sécurité', ar: 'جاهز للعمل بأمان', en: 'Ready to work safely' },
  hrDept: { fr: 'Ressources humaines', ar: 'الموارد البشرية', en: 'Human Resources' },
  subject: { fr: 'Objet :', ar: 'الموضوع:', en: 'Subject:' },
  thanksBig: { fr: 'Merci', ar: 'شكراً', en: 'Thank you' },
} satisfies Record<string, Record<Language, string>>;

export type WordKey = keyof typeof WORDS;

export const typeLabel = (type: AnnouncementType, lang: Language) => TYPE_LABELS[type][lang];
export const congratsLabel = (cat: CongratsCategory, lang: Language) => CONGRATS_LABELS[cat][lang];
export const word = (key: WordKey, lang: Language) => WORDS[key][lang];
export const ppeLabel = (item: PpeItem, lang: Language) => PPE_TEXT[item][lang];
export const visitLabel = (kind: VisitKind, lang: Language) => VISIT_TEXT[kind][lang];
export const occasionGreeting = (kind: OccasionKind, lang: Language) => OCCASION_TEXT[kind][lang];
export const solidarityLabel = (kind: SolidarityKind, lang: Language) => SOLIDARITY_TEXT[kind][lang];

/** « jour(s) » accordé au nombre, dans la langue de l'annonce. */
export function daysWord(n: number, lang: Language): string {
  if (lang === 'fr') return n > 1 ? 'jours' : 'jour';
  if (lang === 'en') return n === 1 ? 'day' : 'days';
  const r = n % 100;
  if (n === 1) return 'يوم';
  if (n === 2) return 'يومان';
  if (r >= 3 && r <= 10) return 'أيام';
  return 'يوماً';
}

/** « 25 ans de service » dans la langue de l'annonce. */
export function yearsOfService(n: number, lang: Language): string {
  if (lang === 'fr') return `${n} ${n > 1 ? 'ans' : 'an'} de service`;
  if (lang === 'en') return `${n} ${n === 1 ? 'year' : 'years'} of service`;
  const r = n % 100;
  const unit = n === 1 ? 'سنة' : n === 2 ? 'سنتان' : r >= 3 && r <= 10 ? 'سنوات' : 'سنة';
  return `${n} ${unit} من العطاء`;
}

/** Met un texte entre guillemets selon les usages de la langue. */
export const quote = (text: string, lang: Language) =>
  lang === 'en' ? `“${text}”` : `« ${text} »`;

/** Met une majuscule au premier mot seulement ("mardi 25 novembre" → "Mardi 25 novembre"). */
export const capitalizeFirst = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** Formate une date ISO dans la langue de l'annonce (première lettre en majuscule). */
export function formatDate(iso: string | Date, lang: Language, options: Intl.DateTimeFormatOptions): string {
  return capitalizeFirst(new Intl.DateTimeFormat(LOCALES[lang], options).format(new Date(iso)));
}

/** Date en milieu de phrase : minuscule en français (« À partir du lundi 30 novembre »). */
export const inlineDate = (iso: string | Date, lang: Language, options: Intl.DateTimeFormatOptions) => {
  const text = formatDate(iso, lang, options);
  return lang === 'fr' ? text.charAt(0).toLocaleLowerCase('fr') + text.slice(1) : text;
};

/** Heure au format 24 h (ex. 14:00). */
export const formatTime = (iso: string, lang: Language) =>
  formatDate(iso, lang, { hour: '2-digit', minute: '2-digit', hour12: false });

/** Nombre de jours calendaires entre aujourd'hui et une date. */
export function daysUntil(iso: string, now: Date): number {
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  return Math.round((start(new Date(iso)) - start(now)) / 86_400_000);
}

/** "aujourd'hui", "demain", "dans 3 jours"… ; null si la date est passée. */
export function relativeDay(iso: string, lang: Language, now: Date): string | null {
  const days = daysUntil(iso, now);
  if (days < 0) return null;
  return new Intl.RelativeTimeFormat(LOCALES[lang], { numeric: 'auto' }).format(days, 'day');
}
