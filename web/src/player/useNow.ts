import { useEffect, useState } from 'react';

/** Heure actuelle, rafraîchie toutes les `intervalMs` millisecondes. */
export function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Vrai si la date "maintenant" est dans la période [start, end] (bornes facultatives). */
export function isActive(now: Date, startAt: string | null, endAt: string | null): boolean {
  const t = now.getTime();
  if (startAt && new Date(startAt).getTime() > t) return false;
  if (endAt && new Date(endAt).getTime() < t) return false;
  return true;
}
