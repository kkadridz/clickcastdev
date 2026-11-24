/**
 * Bibliothèque intégrée de proverbes et citations (pour démarrer sans saisie).
 * Thèmes : travail, sécurité, qualité, esprit d'équipe, persévérance.
 * Les RH l'ajoutent à leur entité en un clic (« Ajouter la bibliothèque »),
 * puis activent / désactivent / suppriment ce qu'ils veulent.
 *
 * Pour compléter : ajoutez une ligne { text, author, language }.
 * L'auteur n'est indiqué que lorsqu'il est certain ; sinon « Proverbe … ».
 */
import type { Language } from '@baladna/shared';

export const PROVERB_LIBRARY: ReadonlyArray<{ text: string; author: string; language: Language }> = [
  // --- Français ------------------------------------------------------------
  { language: 'fr', text: 'Petit à petit, l’oiseau fait son nid.', author: 'Proverbe français' },
  { language: 'fr', text: 'L’union fait la force.', author: 'Proverbe' },
  { language: 'fr', text: 'Mieux vaut prévenir que guérir.', author: 'Proverbe français' },
  { language: 'fr', text: 'Qui va lentement va sûrement.', author: 'Proverbe français' },
  { language: 'fr', text: 'Seul on va plus vite, ensemble on va plus loin.', author: 'Proverbe africain' },
  { language: 'fr', text: 'Les petits ruisseaux font les grandes rivières.', author: 'Proverbe français' },
  { language: 'fr', text: 'Il faut battre le fer pendant qu’il est chaud.', author: 'Proverbe français' },
  { language: 'fr', text: 'Rien ne sert de courir ; il faut partir à point.', author: 'Jean de La Fontaine' },
  { language: 'fr', text: 'Le travail éloigne de nous trois grands maux : l’ennui, le vice et le besoin.', author: 'Voltaire' },
  { language: 'fr', text: 'Mieux vaut allumer une bougie que maudire l’obscurité.', author: 'Proverbe chinois' },
  { language: 'fr', text: 'Un voyage de mille lieues commence toujours par un premier pas.', author: 'Lao Tseu' },
  { language: 'fr', text: 'La qualité n’est jamais un accident ; c’est toujours le résultat d’un effort intelligent.', author: 'John Ruskin' },
  { language: 'fr', text: 'Ce que l’on conçoit bien s’énonce clairement.', author: 'Nicolas Boileau' },
  { language: 'fr', text: 'Patience et longueur de temps font plus que force ni que rage.', author: 'Jean de La Fontaine' },
  { language: 'fr', text: 'À cœur vaillant rien d’impossible.', author: 'Jacques Cœur' },

  // --- Arabe ---------------------------------------------------------------
  { language: 'ar', text: 'من جدّ وجد، ومن زرع حصد.', author: 'مثل عربي' },
  { language: 'ar', text: 'يد واحدة لا تصفّق.', author: 'مثل عربي' },
  { language: 'ar', text: 'الوقاية خير من العلاج.', author: 'مثل عربي' },
  { language: 'ar', text: 'في التأنّي السلامة، وفي العجلة الندامة.', author: 'مثل عربي' },
  { language: 'ar', text: 'العلم في الصغر كالنقش على الحجر.', author: 'مثل عربي' },
  { language: 'ar', text: 'الصبر مفتاح الفرج.', author: 'مثل عربي' },
  { language: 'ar', text: 'خير الكلام ما قلّ ودلّ.', author: 'مثل عربي' },
  { language: 'ar', text: 'الوقت كالسيف، إن لم تقطعه قطعك.', author: 'مثل عربي' },
  { language: 'ar', text: 'ما ضاع حقّ وراءه مطالب.', author: 'مثل عربي' },
  { language: 'ar', text: 'الاتحاد قوّة.', author: 'مثل عربي' },
  { language: 'ar', text: 'لا تؤجّل عمل اليوم إلى الغد.', author: 'مثل عربي' },
  { language: 'ar', text: 'من سار على الدرب وصل.', author: 'مثل عربي' },
  { language: 'ar', text: 'العقل السليم في الجسم السليم.', author: 'مثل عربي' },
  { language: 'ar', text: 'الجار قبل الدار، والرفيق قبل الطريق.', author: 'مثل عربي' },
  { language: 'ar', text: 'رحلة الألف ميل تبدأ بخطوة.', author: 'لاو تسو' },

  // --- Anglais -------------------------------------------------------------
  { language: 'en', text: 'Alone we can do so little; together we can do so much.', author: 'Helen Keller' },
  { language: 'en', text: 'An ounce of prevention is worth a pound of cure.', author: 'Benjamin Franklin' },
  { language: 'en', text: 'Well done is better than well said.', author: 'Benjamin Franklin' },
  { language: 'en', text: 'Many hands make light work.', author: 'English proverb' },
  { language: 'en', text: 'Rome wasn’t built in a day.', author: 'English proverb' },
  { language: 'en', text: 'Practice makes perfect.', author: 'English proverb' },
  { language: 'en', text: 'Better safe than sorry.', author: 'English proverb' },
  { language: 'en', text: 'Great things are done by a series of small things brought together.', author: 'Vincent van Gogh' },
  { language: 'en', text: 'If you want to go fast, go alone. If you want to go far, go together.', author: 'African proverb' },
  { language: 'en', text: 'A journey of a thousand miles begins with a single step.', author: 'Lao Tzu' },
  { language: 'en', text: 'The best time to plant a tree was 20 years ago. The second best time is now.', author: 'Chinese proverb' },
  { language: 'en', text: 'Hard work beats talent when talent doesn’t work hard.', author: 'Tim Notke' },
  { language: 'en', text: 'Safety is no accident.', author: 'Safety saying' },
  { language: 'en', text: 'Quality is never an accident; it is always the result of intelligent effort.', author: 'John Ruskin' },
  { language: 'en', text: 'Little strokes fell great oaks.', author: 'Benjamin Franklin' },
];
