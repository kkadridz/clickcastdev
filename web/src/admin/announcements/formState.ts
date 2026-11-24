/**
 * État du formulaire d'annonce et conversions :
 *  formulaire (textes saisis) ⇄ API (AnnouncementInput / ContentDto) → aperçu (PlayerContent).
 *
 * Les dates sont saisies en heure locale de l'usine et envoyées au format ISO.
 */
import type {
  AnnouncementInput,
  AnnouncementType,
  CongratsCategory,
  ContentDto,
  Language,
  PlayerContent,
  SaveAction,
  TargetMode,
  WelcomeLayout,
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
  if (type === 'PROMOTION') return [persons[0] ?? newPerson()];
  if (type === 'CONGRATS') return persons.slice(0, 1);
  return persons;
}

export const hasPersons = (type: AnnouncementType | null) =>
  type === 'NEW_JOINER' || type === 'PROMOTION' || type === 'CONGRATS';

// --- Envoi à l'API -------------------------------------------------------
export function toInput(s: FormState, action: SaveAction): AnnouncementInput {
  return {
    type: s.type as AnnouncementType,
    language: s.language,
    title: s.title,
    body: s.body,
    imageId: s.imageId,
    startAt: fromDateTimeInput(s.startAt) ?? '',
    endAt: fromDateTimeInput(s.endAt),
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
const mediaUrl = (id: string | null) => (id ? `/api/media/${id}` : null);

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
    imageUrl: mediaUrl(s.imageId),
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
  };
}
