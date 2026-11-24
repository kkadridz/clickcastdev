/**
 * Transforme une suggestion (date importante) en formulaire d'annonce pré-rempli :
 * modèle, texte, dates d'affichage et, pour un jour férié, dates de la journée off.
 * Les RH relisent ensuite le formulaire avant de publier ou de soumettre à validation.
 */
import { addDays, type Language, type SuggestionDto } from '@baladna/shared';
import { emptyForm, type FormState } from '../announcements/formState';

/** Données transmises au formulaire d'annonce (via la navigation). */
export interface SuggestionPrefill {
  key: string;
  date: string;
  /** Nom de la date importante, dans la langue de l'interface. */
  name: string;
  form: FormState;
}

/** Langues dans lesquelles une annonce modèle existe. */
export const languagesOf = (s: SuggestionDto) => (Object.keys(s.texts) as Language[]).filter((l) => s.texts[l]);

export function suggestionToForm(s: SuggestionDto, language: Language): FormState {
  const text = s.texts[language] ?? s.texts[languagesOf(s)[0]!]!;
  const base = emptyForm();
  const lastOffDay = s.daysOff > 0 ? addDays(s.date, s.daysOff - 1) : s.date;
  // Début d'affichage : quelques jours avant (mais pas dans le passé).
  const start = `${addDays(s.date, -s.showBefore)}T00:00`;
  return {
    ...base,
    type: s.type,
    language,
    title: text.title,
    body: text.body,
    startAt: start > base.startAt ? start : base.startAt,
    endAt: `${addDays(lastOffDay, s.showAfter)}T23:59`,
    priority: s.type === 'DAY_OFF' ? '1' : '0',
    offFrom: s.type === 'DAY_OFF' ? s.date : '',
    offTo: s.type === 'DAY_OFF' ? lastOffDay : '',
    eventAt: s.type === 'EVENT' ? `${s.date}T09:00` : '',
    congratsCategory: s.type === 'CONGRATS' ? 'OTHER' : '',
  };
}
