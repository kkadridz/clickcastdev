/**
 * Traduction du back-office : français (langue de référence), arabe (de droite
 * à gauche) et anglais.
 *
 * Principe : chaque texte est écrit en français dans le code, entouré de t(…).
 * Le texte français sert de clé dans les dictionnaires ar.ts et en.ts.
 *   t('Nouvelle annonce')                      → « إعلان جديد » en arabe
 *   t('« {title} » est publiée.', { title })   → avec une valeur insérée
 * Un texte absent d'un dictionnaire s'affiche en français (jamais de page cassée).
 * Vérification des oublis : npm run i18n:check
 *
 * Langue : anglais par défaut. Une fois connecté, l'utilisateur retrouve la
 * langue enregistrée dans son compte (« Mon compte » ou sélecteur du haut),
 * quel que soit le poste. Sur la page de connexion, le sélecteur ne change
 * que l'affichage du moment.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ar } from './ar';
import { en } from './en';

export const UI_LANGS = ['fr', 'ar', 'en'] as const;
export type UiLang = (typeof UI_LANGS)[number];
export const UI_LANG_NAMES: Record<UiLang, string> = { fr: 'Français', ar: 'العربية', en: 'English' };

const DICTS: Record<Exclude<UiLang, 'fr'>, Record<string, string>> = { ar, en };
const LOCALES: Record<UiLang, string> = { fr: 'fr-FR', ar: 'ar-DZ', en: 'en-GB' };

/** Messages contenant un nombre (erreurs de validation) : traduits par motif. */
const PATTERNS: Array<[RegExp, Record<Exclude<UiLang, 'fr'>, string>]> = [
  [/^(\d+) caractères maximum$/, { en: '{1} characters maximum', ar: '{1} حرفاً كحد أقصى' }],
  [/^(\d+) caractères minimum$/, { en: '{1} characters minimum', ar: '{1} أحرف على الأقل' }],
  [/^(\d+) secondes minimum$/, { en: '{1} seconds minimum', ar: '{1} ثوانٍ على الأقل' }],
  [/^(\d+) secondes maximum$/, { en: '{1} seconds maximum', ar: '{1} ثانية كحد أقصى' }],
  [/^(\d+) personnes maximum$/, { en: '{1} people maximum', ar: '{1} أشخاص كحد أقصى' }],
  [/^Le code contient (\d+) caractères$/, { en: 'The code has {1} characters', ar: 'يتكون الرمز من {1} أحرف' }],
  [/^Fichier trop lourd \((\d+) Mo maximum\)$/, { en: 'File too large ({1} MB maximum)', ar: 'الملف كبير جداً ({1} ميغابايت كحد أقصى)' }],
  [
    /^Vous ne pouvez pas attribuer le rôle « (.+) » : il contient des privilèges que vous n’avez pas$/,
    { en: 'You cannot assign the role “{1}”: it contains privileges you do not have', ar: 'لا يمكنك منح الدور «{1}»: يتضمن صلاحيات لا تملكها' },
  ],
  [
    /^Vous ne pouvez pas retirer le rôle « (.+) » : il contient des privilèges que vous n’avez pas$/,
    { en: 'You cannot remove the role “{1}”: it contains privileges you do not have', ar: 'لا يمكنك سحب الدور «{1}»: يتضمن صلاحيات لا تملكها' },
  ],
  [/^Le rôle « (.+) » est propre à une autre entité$/, { en: 'The role “{1}” belongs to another entity', ar: 'الدور «{1}» خاص بكيان آخر' }],
  [
    /^Ce rôle est attribué à (\d+) utilisateur\(s\) : retirez-le d’abord$/,
    { en: 'This role is assigned to {1} user(s): remove it first', ar: 'هذا الدور ممنوح لـ {1} مستخدم: اسحبه أولاً' },
  ],
  [
    /^Compte temporairement bloqué après plusieurs échecs\. Réessayez dans (\d+) min\.$/,
    { en: 'Account temporarily locked after several failed attempts. Try again in {1} min.', ar: 'الحساب مقفل مؤقتاً بعد عدة محاولات فاشلة. أعد المحاولة بعد {1} دقيقة.' },
  ],
];

type Vars = Record<string, string | number>;
const interpolate = (s: string, vars?: Vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m)) : s);

export function translate(lang: UiLang, text: string, vars?: Vars): string {
  if (lang === 'fr' || !text) return interpolate(text, vars);
  const direct = DICTS[lang][text];
  if (direct !== undefined) return interpolate(direct, vars);
  for (const [re, out] of PATTERNS) {
    const m = re.exec(text);
    if (m) return out[lang].replace(/\{(\d)\}/g, (_x, i: string) => m[Number(i)] ?? '');
  }
  if (import.meta.env.DEV) console.debug(`[i18n] texte non traduit (${lang}) :`, text);
  return interpolate(text, vars);
}

/** Langue par défaut : l'anglais, tant que l'utilisateur n'en a pas choisi une dans son compte. */
export const DEFAULT_UI_LANG: UiLang = 'en';

interface I18n {
  lang: UiLang;
  /** Change la langue affichée (sans l'enregistrer). */
  setLang: (lang: UiLang) => void;
  /**
   * Choix de l'utilisateur (sélecteur de langue) : affiché tout de suite et,
   * s'il est connecté, enregistré dans son compte.
   */
  chooseLang: (lang: UiLang) => void;
  /** Branche l'enregistrement du choix dans le compte (fourni par la session). */
  setLangSaver: (saver: ((lang: UiLang) => void) | null) => void;
  /** Traduit un texte français (avec valeurs {nom} facultatives). */
  t: (text: string, vars?: Vars) => string;
  /** Code de langue pour les dates (Intl). */
  locale: string;
  dir: 'ltr' | 'rtl';
  /** Date (et heure) formatée dans la langue choisie. */
  fmtDate: (iso: string | Date, options?: Intl.DateTimeFormatOptions) => string;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<UiLang>(DEFAULT_UI_LANG);
  const saverRef = useRef<((lang: UiLang) => void) | null>(null);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  // Sens d'écriture et langue de toute la page (l'arabe s'affiche de droite à gauche).
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const chooseLang = useCallback((l: UiLang) => {
    setLang(l);
    saverRef.current?.(l);
  }, []);
  const setLangSaver = useCallback((saver: ((lang: UiLang) => void) | null) => {
    saverRef.current = saver;
  }, []);

  const value = useMemo<I18n>(() => {
    const locale = LOCALES[lang];
    return {
      lang,
      setLang,
      chooseLang,
      setLangSaver,
      dir,
      locale,
      t: (text, vars) => translate(lang, text, vars),
      fmtDate: (iso, options = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) =>
        new Intl.DateTimeFormat(locale, options).format(new Date(iso)),
    };
  }, [lang, chooseLang, setLangSaver, dir]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useT doit être utilisé dans <I18nProvider>');
  return ctx;
}

/** Sélecteur de langue (barre du haut, page de connexion). */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { lang, chooseLang, t } = useT();
  return (
    <div className={className} role="group" aria-label={t('Langue de l’interface')}>
      {UI_LANGS.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => chooseLang(l)}
          aria-pressed={lang === l}
          lang={l}
          className={
            lang === l
              ? 'rounded-md bg-brand px-2 py-1 text-xs font-semibold text-white'
              : 'rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100'
          }
        >
          {UI_LANG_NAMES[l]}
        </button>
      ))}
    </div>
  );
}
