/**
 * Calculs de dates partagés (écrans, serveur, back-office).
 * Toujours en heure locale : celle du mini PC / de l'usine.
 */

/** Plage d'allumage d'un planning : ex. dimanche (0) de 07:00 à 19:00. */
export interface SleepRuleDto {
  /** 0 = dimanche … 6 = samedi */
  dayOfWeek: number;
  /** HH:MM */
  onTime: string;
  /** HH:MM — si ≤ onTime, la plage passe minuit (ex. 22:00 → 06:00) */
  offTime: string;
}

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/**
 * L'écran doit-il être allumé maintenant ?
 * Sans planning (null ou liste vide) : toujours allumé.
 */
export function isAwake(rules: SleepRuleDto[] | null | undefined, now: Date): boolean {
  if (!rules || rules.length === 0) return true;
  const day = now.getDay();
  const yesterday = (day + 6) % 7;
  const t = now.getHours() * 60 + now.getMinutes();
  return rules.some((r) => {
    const on = toMinutes(r.onTime);
    const off = toMinutes(r.offTime);
    if (off > on) return r.dayOfWeek === day && t >= on && t < off;
    // Plage qui passe minuit (ou 24 h si début = fin)
    return (r.dayOfWeek === day && t >= on) || (r.dayOfWeek === yesterday && t < off);
  });
}

/** Nombre de jours calendaires écoulés depuis une date (0 = aujourd'hui). */
export function daysSince(iso: string, now: Date): number {
  const d = new Date(iso);
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  return Math.max(0, Math.round((start(now) - start(d)) / 86_400_000));
}
