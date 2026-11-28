/**
 * Choisit le bon modèle de diapositive selon le type d'annonce.
 * Utilisé par le lecteur et par les aperçus du back-office.
 */
import { emptyDetails, type AnnouncementType } from '@baladna/shared';
import {
  CongratsSlide,
  DayOffSlide,
  EventSlide,
  ImportantSlide,
  NewJoinerSlide,
  PromotionSlide,
  type SlideProps,
} from './slides';
import {
  AdminReminderSlide,
  CanteenMenuSlide,
  CondolencesSlide,
  CountdownSlide,
  JobOfferSlide,
  NewProductSlide,
  OccasionSlide,
  RetirementSlide,
  SafetySlide,
  SolidaritySlide,
  TeamRecordSlide,
  TrainingSlide,
  VisitSlide,
} from './moreSlides';

const SLIDES: Record<AnnouncementType, (props: SlideProps) => React.JSX.Element> = {
  NEW_JOINER: NewJoinerSlide,
  DAY_OFF: DayOffSlide,
  PROMOTION: PromotionSlide,
  IMPORTANT: ImportantSlide,
  CONGRATS: CongratsSlide,
  EVENT: EventSlide,
  SAFETY: SafetySlide,
  VISIT: VisitSlide,
  TEAM_RECORD: TeamRecordSlide,
  NEW_PRODUCT: NewProductSlide,
  CANTEEN_MENU: CanteenMenuSlide,
  TRAINING: TrainingSlide,
  JOB_OFFER: JobOfferSlide,
  ADMIN_REMINDER: AdminReminderSlide,
  COUNTDOWN: CountdownSlide,
  RETIREMENT: RetirementSlide,
  CONDOLENCES: CondolencesSlide,
  OCCASION: OccasionSlide,
  SOLIDARITY: SolidaritySlide,
};

export function Slide(props: SlideProps) {
  // Type inconnu (écran resté sur une ancienne version du code) : modèle « annonce importante ».
  // Type inconnu (contenu gardé en cache d'une version précédente, ou type supprimé depuis) :
  // affiché comme une « annonce importante » plutôt que de faire planter l'écran.
  const known = !!props.content.type && Object.hasOwn(SLIDES, props.content.type);
  const type = known ? props.content.type! : 'IMPORTANT';
  const Component = SLIDES[type];
  // Contenu mis en cache par une ancienne version (sans « details ») : valeurs par défaut.
  const content = { ...props.content, type, details: props.content.details ?? emptyDetails() };
  return <Component {...props} content={content} />;
}

export type { SlideProps };
