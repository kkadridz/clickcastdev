/**
 * Éléments « spéciaux » de la rotation : proverbes / idées du jour et employés du mois.
 *
 * Proverbes et idées : une case « inspiration » est intercalée toutes les N
 * diapositives (réglage de l'entité). À chaque passage, la case affiche
 * l'élément suivant de l'enchaînement choisi, par exemple
 * 3 proverbes → 1 idée → 3 proverbes → 1 idée…
 * Les compteurs continuent d'un tour de rotation à l'autre : on ne revoit pas
 * toujours les mêmes proverbes.
 */
import { createContext, useCallback, useContext, useMemo, useRef, type ReactNode } from 'react';
import type { PlayerContent, PlayerEmployeeOfMonth, PlayerIdea, PlayerInspiration, PlayerProverb } from '@baladna/shared';
import { Slide } from '../slides';
import { EmployeeOfMonthSlide, IdeaSlide, ProverbSlide } from '../slides/special';

export interface SpecialItem {
  id: string;
  kind: 'SPECIAL';
  durationSec: number;
  special: { type: 'INSPIRATION' } | { type: 'EMPLOYEE'; employee: PlayerEmployeeOfMonth };
}
export type RotationItem = PlayerContent | SpecialItem;

export const isSpecial = (item: RotationItem): item is SpecialItem => item.kind === 'SPECIAL';

const EMPLOYEE_DURATION_SEC = 15;

/** Peut-on afficher au moins un proverbe ou une idée ? */
export const hasInspiration = (i: PlayerInspiration | null | undefined): i is PlayerInspiration =>
  !!i && ((i.proverbsInRow > 0 && i.proverbs.length > 0) || (i.ideasInRow > 0 && i.ideas.length > 0));

/**
 * Liste de la rotation : contenus, employés du mois, et cases « inspiration »
 * intercalées toutes les N diapositives.
 */
export function buildRotation(
  contents: PlayerContent[],
  employees: PlayerEmployeeOfMonth[],
  inspiration: PlayerInspiration | null,
): RotationItem[] {
  const base: RotationItem[] = [
    ...contents,
    ...employees.map<SpecialItem>((e) => ({ id: `eom-${e.id}`, kind: 'SPECIAL', durationSec: EMPLOYEE_DURATION_SEC, special: { type: 'EMPLOYEE', employee: e } })),
  ];
  if (!hasInspiration(inspiration)) return base;
  let slot = 0;
  const makeSlot = (): SpecialItem => ({ id: `insp-${slot++}`, kind: 'SPECIAL', durationSec: inspiration.durationSec, special: { type: 'INSPIRATION' } });
  // Rien d'autre à afficher : proverbes et idées tournent seuls (2 cases pour que la rotation avance).
  if (base.length === 0) return [makeSlot(), makeSlot()];
  const every = Math.max(1, inspiration.everyNContents);
  const out: RotationItem[] = [];
  base.forEach((item, index) => {
    out.push(item);
    if ((index + 1) % every === 0) out.push(makeSlot());
  });
  if (slot === 0) out.push(makeSlot()); // au moins une case par tour
  return out;
}

// ---------------------------------------------------------------------
// Choix du proverbe / de l'idée à afficher dans chaque case
// ---------------------------------------------------------------------
type Pick = { kind: 'PROVERB'; proverb: PlayerProverb } | { kind: 'IDEA'; idea: PlayerIdea };

interface InspirationApi {
  /** Élément à afficher pour un passage donné (même résultat pour la même clé). */
  pick: (slotKey: string) => Pick | null;
  email: string;
  qrImageUrl: string | null;
}

const InspirationContext = createContext<InspirationApi | null>(null);

export function InspirationProvider({ data, children }: { data: PlayerInspiration | null; children: ReactNode }) {
  const dataRef = useRef(data);
  dataRef.current = data;
  const state = useRef({ step: 0, proverb: 0, idea: 0, cache: new Map<string, Pick | null>() });

  const pick = useCallback((slotKey: string): Pick | null => {
    const s = state.current;
    if (s.cache.has(slotKey)) return s.cache.get(slotKey)!;
    const d = dataRef.current;
    let result: Pick | null = null;
    if (hasInspiration(d)) {
      const nP = d.proverbs.length ? d.proverbsInRow : 0;
      const nI = d.ideas.length ? d.ideasInRow : 0;
      const position = s.step % (nP + nI);
      s.step++;
      if (position < nP) result = { kind: 'PROVERB', proverb: d.proverbs[s.proverb++ % d.proverbs.length]! };
      else result = { kind: 'IDEA', idea: d.ideas[s.idea++ % d.ideas.length]! };
    }
    s.cache.set(slotKey, result);
    // On ne garde que les derniers passages (diapositive affichée + celle qui s'efface).
    if (s.cache.size > 20) s.cache.delete(s.cache.keys().next().value!);
    return result;
  }, []);

  const value = useMemo<InspirationApi>(
    () => ({ pick, email: data?.ideaEmail ?? '', qrImageUrl: data?.qrImageUrl ?? null }),
    [pick, data?.ideaEmail, data?.qrImageUrl],
  );
  return <InspirationContext.Provider value={value}>{children}</InspirationContext.Provider>;
}

function InspirationSlot({ slotKey }: { slotKey: string }) {
  const api = useContext(InspirationContext);
  const chosen = api?.pick(slotKey) ?? null;
  if (!api || !chosen) return <div className="absolute inset-0 bg-slate-900" />;
  return chosen.kind === 'PROVERB' ? (
    <ProverbSlide proverb={chosen.proverb} />
  ) : (
    <IdeaSlide idea={chosen.idea} email={api.email} qrImageUrl={api.qrImageUrl} />
  );
}

/** Affiche n'importe quel élément de la rotation (sauf les vidéos, gérées par Rotation). */
export function ItemSlide({ item, slotKey, now }: { item: RotationItem; slotKey: string; now: Date }) {
  if (!isSpecial(item)) return <Slide content={item} now={now} />;
  if (item.special.type === 'EMPLOYEE') return <EmployeeOfMonthSlide employee={item.special.employee} />;
  return <InspirationSlot slotKey={slotKey} />;
}
