/**
 * Choisit le bon modèle de diapositive selon le type d'annonce.
 * Utilisé par le lecteur et, plus tard, par la prévisualisation du back-office.
 */
import type { AnnouncementType } from '@baladna/shared';
import {
  CongratsSlide,
  DayOffSlide,
  EventSlide,
  ImportantSlide,
  NewJoinerSlide,
  PromotionSlide,
  type SlideProps,
} from './slides';

const SLIDES: Record<AnnouncementType, (props: SlideProps) => React.JSX.Element> = {
  NEW_JOINER: NewJoinerSlide,
  DAY_OFF: DayOffSlide,
  PROMOTION: PromotionSlide,
  IMPORTANT: ImportantSlide,
  CONGRATS: CongratsSlide,
  EVENT: EventSlide,
};

export function Slide(props: SlideProps) {
  const Component = SLIDES[props.content.type ?? 'IMPORTANT'];
  return <Component {...props} />;
}

export type { SlideProps };
