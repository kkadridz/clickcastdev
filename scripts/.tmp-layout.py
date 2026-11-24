def edit(p, pairs):
    s = open(p, encoding='utf8').read()
    for a, b in pairs:
        assert a in s, (p, a[:70])
        s = s.replace(a, b, 1)
    open(p, 'w', encoding='utf8', newline='\n').write(s)


edit('server/prisma/schema.prisma', [
("  congratsCategory String?\n", "  congratsCategory String?\n  /// Modèle de « Bienvenue » : STANDARD (cartes) | PROFILE (portrait et parcours)\n  layout           String?\n"),
])

edit('shared/src/constants.ts', [
("export type CongratsCategory = (typeof CONGRATS_CATEGORIES)[number];\n",
 """export type CongratsCategory = (typeof CONGRATS_CATEGORIES)[number];

/** Modèles de l'annonce « Bienvenue ». */
export const WELCOME_LAYOUTS = ['STANDARD', 'PROFILE'] as const;
export type WelcomeLayout = (typeof WELCOME_LAYOUTS)[number];
export const WELCOME_LAYOUT_LABELS: Record<WelcomeLayout, string> = {
  STANDARD: 'Cartes de bienvenue',
  PROFILE: 'Portrait et parcours',
};
export const WELCOME_LAYOUT_HINTS: Record<WelcomeLayout, string> = {
  STANDARD: 'Un ou plusieurs nouveaux collaborateurs, avec un message de bienvenue',
  PROFILE: 'Une personne : grande photo et parcours professionnel détaillé, comme une annonce de nomination',
};
/** Longueur maximale du texte : modèle « portrait et parcours » / autres annonces. */
export const PROFILE_BODY_MAX = 1800;
export const BODY_MAX = 600;
"""),
])

edit('shared/src/schemas.ts', [
("import { ALERT_LEVELS, ALERT_SOUNDS, ANNOUNCEMENT_TYPES, CONGRATS_CATEGORIES, LANGUAGES, NOMINATION_REASONS } from './constants';",
 "import {\n  ALERT_LEVELS,\n  ALERT_SOUNDS,\n  ANNOUNCEMENT_TYPES,\n  BODY_MAX,\n  CONGRATS_CATEGORIES,\n  LANGUAGES,\n  NOMINATION_REASONS,\n  PROFILE_BODY_MAX,\n  WELCOME_LAYOUTS,\n} from './constants';"),
("    body: z.string().trim().max(600, '600 caractères maximum').default(''),\n    imageId: optionalId,\n    startAt: isoDate,",
 "    // 600 caractères, ou 1800 pour le modèle « portrait et parcours » (vérifié plus bas).\n    body: z.string().trim().max(PROFILE_BODY_MAX, `${PROFILE_BODY_MAX} caractères maximum`).default(''),\n    /** Modèle de « Bienvenue » (ignoré pour les autres types). */\n    layout: z.enum(WELCOME_LAYOUTS).nullish().transform((v) => v ?? null),\n    imageId: optionalId,\n    startAt: isoDate,"),
("""      case 'NEW_JOINER':
        if (v.persons.length === 0) issue('persons', 'Ajoutez au moins une personne');
        break;""", """      case 'NEW_JOINER':
        if (v.persons.length === 0) issue('persons', 'Ajoutez au moins une personne');
        if (v.layout === 'PROFILE' && v.persons.length > 1) issue('persons', 'Une seule personne pour le modèle « Portrait et parcours »');
        break;"""),
("""    if (v.endAt && v.endAt <= v.startAt) issue('endAt', 'La fin doit être après le début');
""", """    if (v.endAt && v.endAt <= v.startAt) issue('endAt', 'La fin doit être après le début');
    const profile = v.type === 'NEW_JOINER' && v.layout === 'PROFILE';
    if (!profile && v.body.length > BODY_MAX) issue('body', `${BODY_MAX} caractères maximum`);
"""),
])

edit('shared/src/types.ts', [
("  congratsCategory: CongratsCategory | null;\n  persons: PlayerPerson[];\n}",
 "  congratsCategory: CongratsCategory | null;\n  /** Modèle de « Bienvenue » (null pour les autres types). */\n  layout: WelcomeLayout | null;\n  persons: PlayerPerson[];\n}"),
("  ProverbSource,\n} from './constants';", "  ProverbSource,\n  WelcomeLayout,\n} from './constants';"),
])

edit('server/src/modules/contents/mapper.ts', [
("    congratsCategory: c.congratsCategory as CongratsCategory | null,\n    persons: c.persons.map((p) => ({",
 "    congratsCategory: c.congratsCategory as CongratsCategory | null,\n    layout: c.type === 'NEW_JOINER' ? ((c.layout === 'PROFILE' ? 'PROFILE' : 'STANDARD') as WelcomeLayout) : null,\n    persons: c.persons.map((p) => ({"),
])
s = open('server/src/modules/contents/mapper.ts', encoding='utf8').read()
import re
m = re.search(r"import \{([^}]*)\} from '@baladna/shared';", s)
assert m
inner = m.group(1)
if 'WelcomeLayout' not in inner:
    s = s.replace(m.group(0), m.group(0).replace('} from', ' type WelcomeLayout,\n} from') if inner.endswith('\n') else m.group(0).replace(" } from", ", type WelcomeLayout } from"), 1)
open('server/src/modules/contents/mapper.ts', 'w', encoding='utf8', newline='\n').write(s)

edit('server/src/modules/contents/routes.ts', [
("      congratsCategory: null,\n    };\n  }", "      congratsCategory: null,\n      layout: null,\n    };\n  }"),
("    congratsCategory: d.type === 'CONGRATS' ? d.congratsCategory : null,\n  };",
 "    congratsCategory: d.type === 'CONGRATS' ? d.congratsCategory : null,\n    layout: d.type === 'NEW_JOINER' ? (d.layout ?? 'STANDARD') : null,\n  };"),
])
print('ok')
