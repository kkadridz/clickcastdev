/**
 * État du formulaire d'annonce et conversions :
 *  formulaire (textes saisis) ⇄ API (AnnouncementInput / ContentDto) → aperçu (PlayerContent).
 *
 * Les dates sont saisies en heure locale de l'usine et envoyées au format ISO.
 */
import { mediaUrl as mediaLink } from '../../lib/api';
import {
  PERSON_TYPES,
  type AnnouncementDetails,
  type AnnouncementDetailsInput,
  type AnnouncementInput,
  type AnnouncementType,
  type CongratsCategory,
  type ContentDto,
  type Flavor,
  type Language,
  type OccasionKind,
  type PlayerContent,
  type PpeItem,
  type SaveAction,
  type SolidarityKind,
  type TargetMode,
  type VisitKind,
  type WelcomeLayout,
} from '@baladna/shared';

export interface PersonForm {
  /** Clé locale (pour React), sans rapport avec la base. */
  key: string;
  fullName: string;
  photoId: string | null;
  jobTitle: string;
  newJobTitle: string;
  department: string;
  /** AAAA-MM-JJ */
  arrivalDate: string;
  message: string;
}

/** Une ligne « libellé → texte » (menu, ligne de bus, horaire). */
export interface RowForm {
  key: string;
  label: string;
  value: string;
}

/** Champs propres aux autres types d'annonce, tels que saisis. */
export interface DetailsForm {
  ppe: PpeItem[];
  visitKind: VisitKind | '';
  visitors: string;
  team: string;
  achievement: string;
  productName: string;
  flavor: Flavor | '';
  rows: RowForm[];
  trainer: string;
  audience: string;
  position: string;
  department: string;
  contact: string;
  /** AAAA-MM-JJ : date limite, de lancement, d'effet… */
  date: string;
  years: string;
  occasion: OccasionKind | '';
  solidarityKind: SolidarityKind | '';
  howTo: string;
}

export interface FormState {
  type: AnnouncementType | null;
  language: Language;
  title: string;
  body: string;
  imageId: string | null;
  /** AAAA-MM-JJTHH:MM (heure locale) */
  startAt: string;
  endAt: string;
  durationSec: string;
  priority: string;
  eventAt: string;
  eventLocation: string;
  /** AAAA-MM-JJ */
  offFrom: string;
  offTo: string;
  congratsCategory: CongratsCategory | '';
  /** Modèle de « Bienvenue » : cartes ou portrait et parcours. */
  layout: WelcomeLayout;
  persons: PersonForm[];
  details: DetailsForm;
  /** Ciblage : toute l'entité, certaines zones, ou plusieurs entités (groupe). */
  targetMode: TargetMode;
  areaIds: string[];
  zoneIds: string[];
  locationIds: string[];
  organizationIds: string[];
}

// --- Dates ---------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, '0');
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** ISO → valeur d'un champ "date et heure" (heure locale). */
export const toDateTimeInput = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${localDate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** ISO → valeur d'un champ "date". */
export const toDateInput = (iso: string | null) => (iso ? localDate(new Date(iso)) : '');

/** Champ "date et heure" → ISO (null si vide ou invalide). */
const fromDateTimeInput = (v: string) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
/** Champ "date" → ISO à minuit heure locale. */
const fromDateInput = (v: string) => (v ? fromDateTimeInput(`${v}T00:00`) : null);

// --- Création / chargement ----------------------------------------------
let keySeq = 0;
export const newPerson = (): PersonForm => ({
  key: `p${++keySeq}`,
  fullName: '',
  photoId: null,
  jobTitle: '',
  newJobTitle: '',
  department: '',
  arrivalDate: localDate(new Date()),
  message: '',
});

export const newRow = (label = '', value = ''): RowForm => ({ key: `r${++keySeq}`, label, value });

export const emptyDetailsForm = (): DetailsForm => ({
  ppe: [],
  visitKind: '',
  visitors: '',
  team: '',
  achievement: '',
  productName: '',
  flavor: '',
  rows: [],
  trainer: '',
  audience: '',
  position: '',
  department: '',
  contact: '',
  date: '',
  years: '',
  occasion: '',
  solidarityKind: '',
  howTo: '',
});

function detailsFromDto(d: AnnouncementDetails | undefined): DetailsForm {
  if (!d) return emptyDetailsForm();
  return {
    ppe: d.ppe,
    visitKind: d.visitKind ?? '',
    visitors: d.visitors ?? '',
    team: d.team ?? '',
    achievement: d.achievement ?? '',
    productName: d.productName ?? '',
    flavor: d.flavor ?? '',
    rows: d.rows.map((r) => newRow(r.label, r.value)),
    trainer: d.trainer ?? '',
    audience: d.audience ?? '',
    position: d.position ?? '',
    department: d.department ?? '',
    contact: d.contact ?? '',
    date: toDateInput(d.date),
    years: d.years == null ? '' : String(d.years),
    occasion: d.occasion ?? '',
    solidarityKind: d.solidarityKind ?? '',
    howTo: d.howTo ?? '',
  };
}

/** Pré-remplit quelques lignes utiles quand on choisit un type (menu, transport, chiffres clés). */
export function adaptDetailsToType(d: DetailsForm, type: AnnouncementType): DetailsForm {
  if (type === 'CANTEEN_MENU' && d.rows.length === 0) return { ...d, rows: [newRow('Entrée'), newRow('Plat principal'), newRow('Dessert')] };
  return d;
}

const splitLines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Détails envoyés à l'API (le serveur ne garde que ceux du type). */
function detailsToInput(d: DetailsForm): AnnouncementDetailsInput {
  return {
    ppe: d.ppe,
    visitKind: d.visitKind || null,
    visitors: d.visitors,
    // Les lignes laissées entièrement vides sont ignorées.
    team: d.team,
    achievement: d.achievement,
    productName: d.productName,
    flavor: d.flavor || null,
    rows: d.rows.filter((r) => r.label.trim() || r.value.trim()).map((r) => ({ label: r.label, value: r.value })),
    trainer: d.trainer,
    audience: d.audience,
    position: d.position,
    department: d.department,
    contact: d.contact,
    date: fromDateInput(d.date),
    years: d.years.trim() === '' ? null : Number(d.years),
    occasion: d.occasion || null,
    solidarityKind: d.solidarityKind || null,
    howTo: d.howTo,
  };
}

/** Détails pour l'aperçu (sans validation : on montre ce qui est saisi). */
function detailsToPreview(d: DetailsForm): AnnouncementDetails {
  return {
    ppe: d.ppe,
    visitKind: d.visitKind || null,
    visitors: orNull(d.visitors),
    team: orNull(d.team),
    achievement: orNull(d.achievement),
    productName: orNull(d.productName) ?? 'Nom du produit',
    flavor: d.flavor || null,
    rows: d.rows.filter((r) => r.label.trim() || r.value.trim()).map((r) => ({ label: r.label.trim(), value: r.value.trim() })),
    trainer: orNull(d.trainer),
    audience: orNull(d.audience),
    position: orNull(d.position) ?? 'Intitulé du poste',
    department: orNull(d.department),
    contact: orNull(d.contact),
    date: fromDateInput(d.date),
    years: d.years.trim() && Number.isFinite(Number(d.years)) ? Number(d.years) : null,
    occasion: d.occasion || null,
    solidarityKind: d.solidarityKind || null,
    howTo: orNull(d.howTo),
  };
}

export function emptyForm(): FormState {
  const now = new Date();
  now.setSeconds(0, 0);
  return {
    type: null,
    language: 'fr',
    title: '',
    body: '',
    imageId: null,
    startAt: toDateTimeInput(now.toISOString()),
    endAt: '',
    durationSec: '10',
    priority: '0',
    eventAt: '',
    eventLocation: '',
    offFrom: '',
    offTo: '',
    congratsCategory: '',
    layout: 'STANDARD',
    persons: [],
    details: emptyDetailsForm(),
    targetMode: 'ENTITY',
    areaIds: [],
    zoneIds: [],
    locationIds: [],
    organizationIds: [],
  };
}

export function fromDto(c: ContentDto): FormState {
  return {
    type: c.type,
    language: c.language,
    title: c.title,
    body: c.body,
    imageId: c.imageId,
    startAt: toDateTimeInput(c.startAt),
    endAt: toDateTimeInput(c.endAt),
    durationSec: String(c.durationSec),
    priority: String(c.priority),
    eventAt: toDateTimeInput(c.eventAt),
    eventLocation: c.eventLocation ?? '',
    offFrom: toDateInput(c.offFrom),
    offTo: toDateInput(c.offTo),
    congratsCategory: c.congratsCategory ?? '',
    layout: c.layout ?? 'STANDARD',
    details: detailsFromDto(c.details),
    targetMode: c.targetMode,
    areaIds: c.areaIds,
    zoneIds: c.zoneIds,
    locationIds: c.locationIds,
    organizationIds: c.organizationIds,
    persons: c.persons.map((p) => ({
      key: `p${++keySeq}`,
      fullName: p.fullName,
      photoId: p.photoId,
      jobTitle: p.jobTitle ?? '',
      newJobTitle: p.newJobTitle ?? '',
      department: p.department ?? '',
      arrivalDate: toDateInput(p.arrivalDate),
      message: p.message ?? '',
    })),
  };
}

/** Ajuste la liste des personnes quand on change de type d'annonce. */
export function adaptPersonsToType(persons: PersonForm[], type: AnnouncementType): PersonForm[] {
  if (type === 'NEW_JOINER') return persons.length ? persons : [newPerson()];
  if (type === 'PROMOTION' || type === 'RETIREMENT') return [persons[0] ?? newPerson()];
  if (type === 'CONGRATS' || type === 'CONDOLENCES') return persons.slice(0, 1);
  return persons;
}

/** Types dont le modèle d'écran n'affiche pas d'image (le champ « Image » est masqué). */
export const NO_IMAGE_TYPES: readonly AnnouncementType[] = [
  'SAFETY',
  'TRAINING',
  'ADMIN_REMINDER',
  'COUNTDOWN',
  'RETIREMENT',
  'CONDOLENCES',
  'OCCASION',
  'SOLIDARITY',
];
const imageOf = (s: FormState) => (s.type && NO_IMAGE_TYPES.includes(s.type) ? null : s.imageId);

export const hasPersons = (type: AnnouncementType | null) => !!type && PERSON_TYPES.includes(type);

/** Compte à rebours sans date de fin : il quitte les écrans le soir du jour J. */
function endOfEventDay(s: FormState): string | null {
  if (s.type !== 'COUNTDOWN' || s.endAt || !s.eventAt) return null;
  const d = new Date(s.eventAt);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(23, 59, 0, 0);
  return d.toISOString();
}

// --- Envoi à l'API -------------------------------------------------------
export function toInput(s: FormState, action: SaveAction): AnnouncementInput {
  return {
    type: s.type as AnnouncementType,
    language: s.language,
    title: s.title,
    body: s.body,
    imageId: imageOf(s),
    startAt: fromDateTimeInput(s.startAt) ?? '',
    endAt: fromDateTimeInput(s.endAt) ?? endOfEventDay(s),
    durationSec: Number(s.durationSec),
    priority: Number(s.priority),
    eventAt: fromDateTimeInput(s.eventAt),
    eventLocation: s.eventLocation,
    offFrom: fromDateInput(s.offFrom),
    offTo: fromDateInput(s.offTo),
    congratsCategory: s.congratsCategory || null,
    layout: s.type === 'NEW_JOINER' ? s.layout : null,
    // Seuls ces types comportent des personnes (les autres ignorent la liste).
    persons: (hasPersons(s.type) ? s.persons : []).map((p) => ({
      fullName: p.fullName,
      photoId: p.photoId,
      jobTitle: p.jobTitle,
      newJobTitle: p.newJobTitle,
      department: p.department,
      arrivalDate: fromDateInput(p.arrivalDate),
      message: p.message,
    })),
    details: detailsToInput(s.details),
    targetMode: s.targetMode,
    areaIds: s.areaIds,
    zoneIds: s.zoneIds,
    locationIds: s.locationIds,
    organizationIds: s.organizationIds,
    action,
  };
}

// --- Aperçu --------------------------------------------------------------
const orNull = (v: string) => (v.trim() ? v.trim() : null);
const mediaUrl = (id: string | null) => (id ? mediaLink(id) : null);

export function toPreview(s: FormState): PlayerContent {
  const now = new Date().toISOString();
  return {
    id: 'preview',
    kind: 'ANNOUNCEMENT',
    type: s.type,
    title: s.title.trim() || 'Titre de l’annonce',
    body: s.body,
    language: s.language,
    startAt: fromDateTimeInput(s.startAt) ?? now,
    endAt: fromDateTimeInput(s.endAt),
    durationSec: Number(s.durationSec) || 10,
    priority: Number(s.priority) || 0,
    imageUrl: mediaUrl(imageOf(s)),
    videoUrl: null,
    muted: true,
    eventAt: fromDateTimeInput(s.eventAt),
    eventLocation: orNull(s.eventLocation),
    offFrom: fromDateInput(s.offFrom),
    offTo: fromDateInput(s.offTo),
    congratsCategory: s.congratsCategory || null,
    layout: s.type === 'NEW_JOINER' ? s.layout : null,
    persons: (hasPersons(s.type) ? s.persons : []).map((p) => ({
      id: p.key,
      fullName: p.fullName.trim() || 'Prénom Nom',
      photoUrl: mediaUrl(p.photoId),
      jobTitle: orNull(p.jobTitle),
      newJobTitle: orNull(p.newJobTitle),
      department: orNull(p.department),
      arrivalDate: fromDateInput(p.arrivalDate),
      message: orNull(p.message),
    })),
    details: detailsToPreview(s.details),
    documentUrl: null,
    pageCount: null,
    pageSec: 10,
    advanceMode: 'AUTO',
    displayMode: 'ROTATION',
  };
}
