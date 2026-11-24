/**
 * Suggestions de contenu : calendrier des dates importantes, par pays.
 *
 * Chaque date importante (« occasion ») a :
 *  - une règle de calcul : date fixe (5 juillet), date du calendrier de l'Hégire
 *    (1er Ramadan) ou « n-ième jour de la semaine d'un mois » (2e mardi de février) ;
 *  - les pays concernés, et pour chaque pays le nombre de jours fériés ;
 *  - une annonce modèle prête à valider, en français, arabe et anglais.
 *
 * Les dates de l'Hégire sont calculées avec le calendrier Umm al-Qura (intégré
 * au navigateur et à Node.js). Elles peuvent varier d'un jour selon
 * l'observation de la lune : elles sont signalées « approximatives ».
 *
 * Pour ajouter une date : ajoutez un élément à OCCASIONS (les textes des trois
 * langues sont obligatoires).
 */
import type { AnnouncementType, Language } from './constants';

// ---------------------------------------------------------------------
// Pays
// ---------------------------------------------------------------------
export const COUNTRY_CODES = ['DZ', 'QA'] as const;
export type CountryCode = (typeof COUNTRY_CODES)[number];
export const COUNTRY_LABELS: Record<CountryCode, string> = {
  DZ: 'Algérie',
  QA: 'Qatar',
};
export const isCountryCode = (v: unknown): v is CountryCode => COUNTRY_CODES.includes(v as CountryCode);

// ---------------------------------------------------------------------
// Catalogue
// ---------------------------------------------------------------------
export type OccasionRule =
  | { kind: 'fixed'; month: number; day: number }
  | { kind: 'hijri'; month: number; day: number }
  /** weekday : 0 = dimanche … 6 = samedi ; n : 1 = premier, 2 = deuxième… */
  | { kind: 'nthWeekday'; month: number; weekday: number; n: number };

type Texts = Record<Language, { title: string; body: string }>;

export interface Occasion {
  key: string;
  name: Record<Language, string>;
  /** Pays concernés ('ALL' : tous les pays, journées internationales). */
  countries: readonly CountryCode[] | 'ALL';
  rule: OccasionRule;
  /** Modèle d'annonce quand ce n'est pas un jour férié dans le pays. */
  type: Exclude<AnnouncementType, 'NEW_JOINER' | 'PROMOTION'>;
  /** Jours fériés par pays : l'annonce devient alors une « journée off ». */
  daysOff?: Partial<Record<CountryCode, number>>;
  /** Affichage à l'écran : nombre de jours avant la date… */
  showBefore: number;
  /** … et après la date (en plus des jours fériés). */
  showAfter: number;
  text: Texts;
}

const hijri = (month: number, day: number): OccasionRule => ({ kind: 'hijri', month, day });
const fixed = (month: number, day: number): OccasionRule => ({ kind: 'fixed', month, day });

export const OCCASIONS: readonly Occasion[] = [
  // --- Fêtes religieuses (Algérie et Qatar) ------------------------------
  {
    key: 'ramadan',
    name: { fr: 'Début du Ramadan', ar: 'بداية شهر رمضان', en: 'Start of Ramadan' },
    countries: 'ALL',
    rule: hijri(9, 1),
    type: 'CONGRATS',
    showBefore: 3,
    showAfter: 6,
    text: {
      fr: {
        title: 'Ramadan Moubarak !',
        body: 'La Direction souhaite à tous les collaborateurs et à leurs familles un mois de Ramadan béni. Les horaires de travail aménagés vous seront communiqués par vos responsables.',
      },
      ar: {
        title: 'رمضان مبارك!',
        body: 'تتمنى الإدارة لجميع الموظفين وعائلاتهم شهر رمضان مباركاً. سيُبلغكم مسؤولوكم بمواقيت العمل الخاصة بهذا الشهر.',
      },
      en: {
        title: 'Ramadan Mubarak!',
        body: 'Management wishes all employees and their families a blessed month of Ramadan. Your managers will share the adjusted working hours.',
      },
    },
  },
  {
    key: 'eid-al-fitr',
    name: { fr: 'Aïd el-Fitr', ar: 'عيد الفطر', en: 'Eid al-Fitr' },
    countries: 'ALL',
    rule: hijri(10, 1),
    type: 'CONGRATS',
    daysOff: { DZ: 2, QA: 3 },
    showBefore: 4,
    showAfter: 1,
    text: {
      fr: {
        title: 'Aïd Moubarak !',
        body: 'À l’occasion de l’Aïd el-Fitr, la Direction présente ses meilleurs vœux à tous les collaborateurs et à leurs familles. Les dates exactes du congé seront confirmées selon l’annonce officielle.',
      },
      ar: {
        title: 'عيد مبارك!',
        body: 'بمناسبة عيد الفطر المبارك، تتقدم الإدارة بأحرّ التهاني لجميع الموظفين وعائلاتهم. سيتم تأكيد تواريخ العطلة حسب الإعلان الرسمي.',
      },
      en: {
        title: 'Eid Mubarak!',
        body: 'On the occasion of Eid al-Fitr, Management extends its warmest wishes to all employees and their families. Exact holiday dates will be confirmed after the official announcement.',
      },
    },
  },
  {
    key: 'eid-al-adha',
    name: { fr: 'Aïd el-Adha', ar: 'عيد الأضحى', en: 'Eid al-Adha' },
    countries: 'ALL',
    rule: hijri(12, 10),
    type: 'CONGRATS',
    daysOff: { DZ: 2, QA: 3 },
    showBefore: 4,
    showAfter: 1,
    text: {
      fr: {
        title: 'Aïd el-Adha Moubarak !',
        body: 'À l’occasion de l’Aïd el-Adha, la Direction souhaite à tous les collaborateurs et à leurs familles une fête pleine de joie et de partage. Les dates exactes du congé seront confirmées selon l’annonce officielle.',
      },
      ar: {
        title: 'عيد أضحى مبارك!',
        body: 'بمناسبة عيد الأضحى المبارك، تتمنى الإدارة لجميع الموظفين وعائلاتهم عيداً سعيداً مليئاً بالفرح. سيتم تأكيد تواريخ العطلة حسب الإعلان الرسمي.',
      },
      en: {
        title: 'Eid al-Adha Mubarak!',
        body: 'On the occasion of Eid al-Adha, Management wishes all employees and their families a joyful celebration. Exact holiday dates will be confirmed after the official announcement.',
      },
    },
  },
  {
    key: 'hijri-new-year',
    name: { fr: 'Nouvel An de l’Hégire', ar: 'رأس السنة الهجرية', en: 'Islamic New Year' },
    countries: 'ALL',
    rule: hijri(1, 1),
    type: 'CONGRATS',
    daysOff: { DZ: 1 },
    showBefore: 3,
    showAfter: 1,
    text: {
      fr: {
        title: 'Bonne année de l’Hégire !',
        body: 'À l’occasion du 1er Moharram, la Direction souhaite à tous les collaborateurs une nouvelle année pleine de santé et de réussite.',
      },
      ar: {
        title: 'كل عام وأنتم بخير',
        body: 'بمناسبة حلول السنة الهجرية الجديدة، تتمنى الإدارة لجميع الموظفين عاماً مليئاً بالصحة والنجاح.',
      },
      en: {
        title: 'Happy Islamic New Year!',
        body: 'On the occasion of the 1st of Muharram, Management wishes all employees a new year full of health and success.',
      },
    },
  },
  {
    key: 'ashura',
    name: { fr: 'Achoura', ar: 'عاشوراء', en: 'Ashura' },
    countries: ['DZ'],
    rule: hijri(1, 10),
    type: 'CONGRATS',
    daysOff: { DZ: 1 },
    showBefore: 3,
    showAfter: 0,
    text: {
      fr: {
        title: 'Achoura',
        body: 'À l’occasion de l’Achoura, journée chômée et payée, la Direction présente ses meilleurs vœux à tous les collaborateurs et à leurs familles.',
      },
      ar: {
        title: 'عاشوراء',
        body: 'بمناسبة يوم عاشوراء، يوم عطلة مدفوع الأجر، تتقدم الإدارة بأطيب التمنيات لجميع الموظفين وعائلاتهم.',
      },
      en: {
        title: 'Ashura',
        body: 'On the occasion of Ashura, a paid public holiday, Management extends its best wishes to all employees and their families.',
      },
    },
  },
  {
    key: 'mawlid',
    name: { fr: 'Mawlid Ennabaoui', ar: 'المولد النبوي الشريف', en: 'Mawlid (Prophet’s Birthday)' },
    countries: ['DZ'],
    rule: hijri(3, 12),
    type: 'CONGRATS',
    daysOff: { DZ: 1 },
    showBefore: 3,
    showAfter: 0,
    text: {
      fr: {
        title: 'Mawlid Ennabaoui Echarif',
        body: 'À l’occasion du Mawlid, journée chômée et payée, la Direction souhaite à tous les collaborateurs et à leurs familles une belle fête.',
      },
      ar: {
        title: 'المولد النبوي الشريف',
        body: 'بمناسبة المولد النبوي الشريف، يوم عطلة مدفوع الأجر، تتمنى الإدارة لجميع الموظفين وعائلاتهم عيداً سعيداً.',
      },
      en: {
        title: 'Mawlid al-Nabawi',
        body: 'On the occasion of the Prophet’s Birthday, a paid public holiday, Management wishes all employees and their families a happy celebration.',
      },
    },
  },

  // --- Algérie --------------------------------------------------------------
  {
    key: 'new-year',
    name: { fr: 'Nouvel An', ar: 'رأس السنة الميلادية', en: 'New Year’s Day' },
    countries: ['DZ'],
    rule: fixed(1, 1),
    type: 'CONGRATS',
    daysOff: { DZ: 1 },
    showBefore: 4,
    showAfter: 1,
    text: {
      fr: {
        title: 'Bonne année !',
        body: 'Toute la Direction vous souhaite une excellente nouvelle année, pleine de santé, de sécurité et de réussite. Le 1er janvier est une journée chômée et payée.',
      },
      ar: {
        title: 'سنة سعيدة!',
        body: 'تتمنى لكم الإدارة سنة جديدة مليئة بالصحة والسلامة والنجاح. يوم الفاتح من جانفي يوم عطلة مدفوع الأجر.',
      },
      en: {
        title: 'Happy New Year!',
        body: 'Management wishes you an excellent new year, full of health, safety and success. January 1st is a paid public holiday.',
      },
    },
  },
  {
    key: 'yennayer',
    name: { fr: 'Yennayer (Nouvel An amazigh)', ar: 'يناير (رأس السنة الأمازيغية)', en: 'Yennayer (Amazigh New Year)' },
    countries: ['DZ'],
    rule: fixed(1, 12),
    type: 'CONGRATS',
    daysOff: { DZ: 1 },
    showBefore: 3,
    showAfter: 0,
    text: {
      fr: {
        title: 'Assegas amegas !',
        body: 'Bonne année amazighe à toutes et à tous ! Le 12 janvier, Yennayer, est une journée chômée et payée.',
      },
      ar: {
        title: 'أسقاس أمقاز!',
        body: 'سنة أمازيغية سعيدة للجميع! يوم 12 جانفي، يناير، يوم عطلة مدفوع الأجر.',
      },
      en: {
        title: 'Assegas amegas!',
        body: 'Happy Amazigh New Year to everyone! January 12th, Yennayer, is a paid public holiday.',
      },
    },
  },
  {
    key: 'labour-day',
    name: { fr: 'Fête du Travail', ar: 'عيد العمال', en: 'Labour Day' },
    countries: ['DZ'],
    rule: fixed(5, 1),
    type: 'CONGRATS',
    daysOff: { DZ: 1 },
    showBefore: 3,
    showAfter: 0,
    text: {
      fr: {
        title: 'Bonne fête du Travail !',
        body: 'Merci à chacune et chacun pour son engagement au quotidien. Le 1er mai est une journée chômée et payée.',
      },
      ar: {
        title: 'عيد عمال سعيد!',
        body: 'شكراً لكل واحد منكم على التزامه اليومي. يوم الفاتح من ماي يوم عطلة مدفوع الأجر.',
      },
      en: {
        title: 'Happy Labour Day!',
        body: 'Thank you all for your daily commitment. May 1st is a paid public holiday.',
      },
    },
  },
  {
    key: 'dz-independence',
    name: { fr: 'Fête de l’Indépendance', ar: 'عيد الاستقلال', en: 'Independence Day' },
    countries: ['DZ'],
    rule: fixed(7, 5),
    type: 'CONGRATS',
    daysOff: { DZ: 1 },
    showBefore: 3,
    showAfter: 0,
    text: {
      fr: {
        title: 'Bonne fête de l’Indépendance !',
        body: 'Le 5 juillet, l’Algérie célèbre son indépendance. En hommage à nos martyrs, la Direction souhaite à tous une belle fête. Journée chômée et payée.',
      },
      ar: {
        title: 'عيد استقلال سعيد!',
        body: 'في الخامس من جويلية، تحتفل الجزائر بعيد استقلالها. إجلالاً لشهدائنا الأبرار، تتمنى الإدارة للجميع عيداً سعيداً. يوم عطلة مدفوع الأجر.',
      },
      en: {
        title: 'Happy Independence Day!',
        body: 'On July 5th, Algeria celebrates its independence. In tribute to our martyrs, Management wishes everyone a happy celebration. Paid public holiday.',
      },
    },
  },
  {
    key: 'dz-revolution',
    name: { fr: 'Anniversaire du 1er Novembre 1954', ar: 'ذكرى اندلاع ثورة أول نوفمبر', en: 'Revolution Day (1 November)' },
    countries: ['DZ'],
    rule: fixed(11, 1),
    type: 'CONGRATS',
    daysOff: { DZ: 1 },
    showBefore: 3,
    showAfter: 0,
    text: {
      fr: {
        title: 'Anniversaire du déclenchement de la Révolution',
        body: 'Le 1er novembre, nous commémorons le déclenchement de la Révolution de 1954. Gloire à nos martyrs. Journée chômée et payée.',
      },
      ar: {
        title: 'ذكرى اندلاع الثورة التحريرية',
        body: 'في الفاتح من نوفمبر، نحيي ذكرى اندلاع ثورة 1954 المجيدة. المجد والخلود لشهدائنا الأبرار. يوم عطلة مدفوع الأجر.',
      },
      en: {
        title: 'Anniversary of the 1954 Revolution',
        body: 'On November 1st, we commemorate the start of the 1954 Revolution. Glory to our martyrs. Paid public holiday.',
      },
    },
  },

  // --- Qatar -------------------------------------------------------------
  {
    key: 'qa-national-day',
    name: { fr: 'Fête nationale du Qatar', ar: 'اليوم الوطني لدولة قطر', en: 'Qatar National Day' },
    countries: ['QA'],
    rule: fixed(12, 18),
    type: 'CONGRATS',
    daysOff: { QA: 1 },
    showBefore: 4,
    showAfter: 0,
    text: {
      fr: {
        title: 'Bonne fête nationale !',
        body: 'Le 18 décembre, le Qatar célèbre sa fête nationale. La Direction souhaite à tous une très belle fête. Journée chômée et payée.',
      },
      ar: {
        title: 'كل عام وقطر بخير',
        body: 'في الثامن عشر من ديسمبر، تحتفل دولة قطر بيومها الوطني. تتمنى الإدارة للجميع يوماً وطنياً سعيداً. يوم عطلة مدفوع الأجر.',
      },
      en: {
        title: 'Happy National Day!',
        body: 'On December 18th, Qatar celebrates its National Day. Management wishes everyone a wonderful celebration. Paid public holiday.',
      },
    },
  },
  {
    key: 'qa-sport-day',
    name: { fr: 'Journée nationale du sport', ar: 'اليوم الرياضي للدولة', en: 'National Sport Day' },
    countries: ['QA'],
    rule: { kind: 'nthWeekday', month: 2, weekday: 2, n: 2 },
    type: 'EVENT',
    daysOff: { QA: 1 },
    showBefore: 5,
    showAfter: 0,
    text: {
      fr: {
        title: 'Journée nationale du sport',
        body: 'Le deuxième mardi de février, tout le Qatar bouge ! Profitez de cette journée chômée pour pratiquer une activité sportive en famille.',
      },
      ar: {
        title: 'اليوم الرياضي للدولة',
        body: 'في الثلاثاء الثاني من شهر فبراير، تتحرك قطر كلها! استفيدوا من هذا اليوم لممارسة نشاط رياضي مع العائلة.',
      },
      en: {
        title: 'National Sport Day',
        body: 'On the second Tuesday of February, all of Qatar gets moving! Enjoy this public holiday to practise a sport with your family.',
      },
    },
  },

  // --- Journées internationales (tous les pays) -------------------------
  {
    key: 'womens-day',
    name: { fr: 'Journée internationale des droits des femmes', ar: 'اليوم العالمي للمرأة', en: 'International Women’s Day' },
    countries: 'ALL',
    rule: fixed(3, 8),
    type: 'CONGRATS',
    showBefore: 2,
    showAfter: 0,
    text: {
      fr: {
        title: 'Bonne fête à toutes les femmes !',
        body: 'En ce 8 mars, merci à toutes nos collaboratrices pour leur talent et leur engagement, qui font chaque jour la force de Baladna.',
      },
      ar: {
        title: 'عيد سعيد لكل النساء!',
        body: 'في الثامن من مارس، شكراً لكل زميلاتنا على كفاءتهن والتزامهن الذي يصنع كل يوم قوة بلدنا.',
      },
      en: {
        title: 'Happy International Women’s Day!',
        body: 'This March 8th, thank you to all our female colleagues for the talent and commitment that make Baladna stronger every day.',
      },
    },
  },
  {
    key: 'safety-day',
    name: { fr: 'Journée mondiale de la sécurité et de la santé au travail', ar: 'اليوم العالمي للسلامة والصحة المهنية', en: 'World Day for Safety and Health at Work' },
    countries: 'ALL',
    rule: fixed(4, 28),
    type: 'IMPORTANT',
    showBefore: 3,
    showAfter: 0,
    text: {
      fr: {
        title: 'La sécurité, c’est l’affaire de tous',
        body: 'Journée mondiale de la sécurité au travail : portez vos EPI, respectez les consignes et signalez toute situation dangereuse. Ensemble, zéro accident !',
      },
      ar: {
        title: 'السلامة مسؤولية الجميع',
        body: 'اليوم العالمي للسلامة في العمل: ارتدوا معدات الحماية، احترموا التعليمات وبلّغوا عن أي وضعية خطيرة. معاً من أجل صفر حوادث!',
      },
      en: {
        title: 'Safety is everyone’s business',
        body: 'World Day for Safety at Work: wear your PPE, follow the instructions and report any dangerous situation. Together, zero accidents!',
      },
    },
  },
  {
    key: 'hand-hygiene-day',
    name: { fr: 'Journée mondiale de l’hygiène des mains', ar: 'اليوم العالمي لنظافة اليدين', en: 'World Hand Hygiene Day' },
    countries: 'ALL',
    rule: fixed(5, 5),
    type: 'IMPORTANT',
    showBefore: 2,
    showAfter: 0,
    text: {
      fr: {
        title: 'Des mains propres, des produits sûrs',
        body: 'Lavez-vous les mains avant chaque entrée en zone de production, après chaque pause et après avoir touché une surface sale. Un geste simple qui protège nos consommateurs.',
      },
      ar: {
        title: 'أيادٍ نظيفة، منتجات آمنة',
        body: 'اغسلوا أيديكم قبل كل دخول إلى منطقة الإنتاج، بعد كل استراحة وبعد لمس أي سطح متسخ. حركة بسيطة تحمي مستهلكينا.',
      },
      en: {
        title: 'Clean hands, safe products',
        body: 'Wash your hands before entering the production area, after every break and after touching a dirty surface. A simple gesture that protects our consumers.',
      },
    },
  },
  {
    key: 'world-milk-day',
    name: { fr: 'Journée mondiale du lait', ar: 'اليوم العالمي للحليب', en: 'World Milk Day' },
    countries: 'ALL',
    rule: fixed(6, 1),
    type: 'IMPORTANT',
    showBefore: 2,
    showAfter: 0,
    text: {
      fr: {
        title: 'Joyeuse Journée mondiale du lait !',
        body: 'Aujourd’hui, nous célébrons le lait et toutes les équipes qui, de la ferme à l’usine, font chaque jour la qualité Baladna. Merci à vous !',
      },
      ar: {
        title: 'يوم عالمي للحليب سعيد!',
        body: 'نحتفل اليوم بالحليب وبكل الفرق التي تصنع جودة بلدنا كل يوم، من المزرعة إلى المصنع. شكراً لكم!',
      },
      en: {
        title: 'Happy World Milk Day!',
        body: 'Today we celebrate milk and all the teams who, from farm to factory, deliver Baladna quality every day. Thank you!',
      },
    },
  },
  {
    key: 'environment-day',
    name: { fr: 'Journée mondiale de l’environnement', ar: 'اليوم العالمي للبيئة', en: 'World Environment Day' },
    countries: 'ALL',
    rule: fixed(6, 5),
    type: 'IMPORTANT',
    showBefore: 2,
    showAfter: 0,
    text: {
      fr: {
        title: 'Agissons pour l’environnement',
        body: 'Économisons l’eau et l’énergie, trions nos déchets et évitons le gaspillage. Chaque petit geste compte pour notre planète.',
      },
      ar: {
        title: 'لنعمل من أجل البيئة',
        body: 'لنقتصد في الماء والطاقة، ونفرز نفاياتنا ونتجنب التبذير. كل حركة صغيرة مهمة من أجل كوكبنا.',
      },
      en: {
        title: 'Let’s act for the environment',
        body: 'Save water and energy, sort your waste and avoid wastage. Every small action counts for our planet.',
      },
    },
  },
  {
    key: 'food-safety-day',
    name: { fr: 'Journée mondiale de la sécurité sanitaire des aliments', ar: 'اليوم العالمي لسلامة الأغذية', en: 'World Food Safety Day' },
    countries: 'ALL',
    rule: fixed(6, 7),
    type: 'IMPORTANT',
    showBefore: 2,
    showAfter: 0,
    text: {
      fr: {
        title: 'La sécurité des aliments, notre priorité',
        body: 'Hygiène, chaîne du froid, traçabilité : chacun de nous garantit la sécurité de nos produits. Respectons les bonnes pratiques à chaque étape.',
      },
      ar: {
        title: 'سلامة الأغذية أولويتنا',
        body: 'النظافة، سلسلة التبريد، التتبع: كل واحد منا يضمن سلامة منتجاتنا. لنحترم الممارسات الجيدة في كل مرحلة.',
      },
      en: {
        title: 'Food safety, our priority',
        body: 'Hygiene, cold chain, traceability: each of us guarantees the safety of our products. Let’s follow good practices at every step.',
      },
    },
  },
];

// ---------------------------------------------------------------------
// Calcul des dates
// ---------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, '0');
/** Date du jour « AAAA-MM-JJ » dans un fuseau horaire (celui de l'entité). */
export function todayIn(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }
}

/** Ajoute des jours à une date « AAAA-MM-JJ ». */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Nombre de jours entre deux dates « AAAA-MM-JJ ». */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** Ajoute des mois à une date « AAAA-MM-JJ » (31 janvier + 1 mois → fin février). */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1, 12));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0, 12)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

let hijriFormat: Intl.DateTimeFormat | null = null;
/** Date du calendrier de l'Hégire (Umm al-Qura) pour une date « AAAA-MM-JJ ». */
export function hijriOf(date: string): { year: number; month: number; day: number } | null {
  try {
    hijriFormat ??= new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
    const parts = hijriFormat.formatToParts(new Date(`${date}T12:00:00Z`));
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    return { year: get('year'), month: get('month'), day: get('day') };
  } catch {
    return null; // calendrier indisponible : les fêtes religieuses ne sont pas proposées
  }
}

function matches(rule: OccasionRule, date: string): boolean {
  const d = new Date(`${date}T12:00:00Z`);
  const month = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  switch (rule.kind) {
    case 'fixed':
      return rule.month === month && rule.day === day;
    case 'nthWeekday':
      return rule.month === month && d.getUTCDay() === rule.weekday && Math.ceil(day / 7) === rule.n;
    case 'hijri': {
      const h = hijriOf(date);
      return !!h && h.month === rule.month && h.day === rule.day;
    }
  }
}

export const appliesTo = (o: Occasion, country: CountryCode | null) => o.countries === 'ALL' || (!!country && o.countries.includes(country));

export interface OccasionOccurrence {
  occasion: Occasion;
  /** AAAA-MM-JJ */
  date: string;
  /** Jours fériés dans le pays (0 = pas férié). */
  daysOff: number;
  /** Date calculée sur le calendrier de l'Hégire : peut varier d'un jour. */
  approximate: boolean;
}

/**
 * Dates importantes du pays entre « from » (inclus) et from + days (inclus).
 * Sans pays : seulement les journées internationales.
 */
export function upcomingOccasions(country: CountryCode | null, from: string, days: number): OccasionOccurrence[] {
  const list = OCCASIONS.filter((o) => appliesTo(o, country));
  const out: OccasionOccurrence[] = [];
  for (let i = 0; i <= days; i++) {
    const date = addDays(from, i);
    for (const occasion of list) {
      if (matches(occasion.rule, date)) {
        out.push({
          occasion,
          date,
          daysOff: (country && occasion.daysOff?.[country]) || 0,
          approximate: occasion.rule.kind === 'hijri',
        });
      }
    }
  }
  return out;
}

/** Période pendant laquelle une date à venir est proposée aux RH (réglable par entité). */
export const SUGGESTION_MONTHS_MIN = 1;
export const SUGGESTION_MONTHS_MAX = 12;
export const SUGGESTION_MONTHS_DEFAULT = 6;
/** Dates « proches » (à préparer bientôt) : comptées dans la pastille du menu. */
export const SUGGESTION_SOON_DAYS = 15;

/** Problèmes possibles lors de la vérification du calendrier en ligne (traduits dans le back-office). */
export const CALENDAR_SYNC_ERROR_LABELS: Record<'HIJRI' | 'HOLIDAYS' | 'FAILED', string> = {
  HIJRI: 'Service des fêtes islamiques injoignable',
  HOLIDAYS: 'Service des jours fériés injoignable',
  FAILED: 'Vérification impossible',
};
