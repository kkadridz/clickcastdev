/**
 * Son de l'alerte urgente sur l'écran : joué en boucle tant que l'alerte est
 * affichée, arrêté dès qu'elle est retirée (ou si elle est silencieuse).
 * Renvoie true si le navigateur bloque le son (voir alertSounds.ts).
 */
import { useEffect, useRef, useState } from 'react';
import type { PlayerAlert } from '@baladna/shared';
import { AlertSoundPlayer } from '../slides/alertSounds';

export function useAlertSound(alert: PlayerAlert | null | undefined, enabled: boolean): boolean {
  const [blocked, setBlocked] = useState(false);
  const player = useRef<AlertSoundPlayer | null>(null);

  useEffect(() => {
    player.current = new AlertSoundPlayer(setBlocked);
    return () => player.current?.dispose();
  }, []);

  const sound = enabled && alert?.sound ? alert.sound : null;
  const alertId = alert?.id;
  useEffect(() => {
    if (sound) player.current?.play(sound);
    else player.current?.stop();
  }, [sound, alertId]);

  return blocked;
}
