/**
 * Paquet de contenu de l'écran, gardé à jour en temps réel.
 *
 *  - Au démarrage, on affiche tout de suite le dernier paquet mémorisé
 *    (localStorage), puis on demande le paquet à jour au serveur.
 *  - Temps réel (Socket.IO, authentifié par le jeton d'écran) :
 *      · contenu modifié → rechargement du paquet ;
 *      · alerte urgente → affichée immédiatement ;
 *      · écran modifié (zone…) ou retiré → prise en compte immédiate.
 *  - Signal de vie toutes les 30 s (supervision dans le back-office).
 *  - Filet de sécurité : rechargement toutes les 5 minutes.
 *  - Si le réseau tombe, on continue avec le dernier paquet reçu.
 *
 * Mode "aperçu" (back-office) : paquet d'une zone, avec la session RH, sans temps réel.
 */
import { useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { HEARTBEAT_INTERVAL_MS, PLAYER_EVENTS, type PlayerAlert, type PlayerSnapshot } from '@baladna/shared';
import { API_ORIGIN, api, ApiError } from '../lib/api';
import { syncMediaCache } from './offline';
import { authHeader, SNAPSHOT_KEY } from './session';

const REFRESH_INTERVAL_MS = 5 * 60 * 1000;
const PREVIEW_REFRESH_MS = 15_000;

/** État de veille courant, transmis avec le signal de vie (supervision). */
let sleepingNow = false;
const SLEEP_EVENT = 'baladna:sleep-changed';
/** Appelé par l'affichage quand l'écran entre en veille ou en sort. */
export function reportSleeping(sleeping: boolean) {
  if (sleeping === sleepingNow) return;
  sleepingNow = sleeping;
  window.dispatchEvent(new Event(SLEEP_EVENT)); // signal de vie immédiat
}

/** Logo seul affiché (touche du clavier), transmis lui aussi avec le signal de vie. */
let logoModeNow = false;
export function reportLogoMode(on: boolean) {
  if (on === logoModeNow) return;
  logoModeNow = on;
  window.dispatchEvent(new Event(SLEEP_EVENT)); // signal de vie immédiat
}

function loadCached(): PlayerSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    return raw ? (JSON.parse(raw) as PlayerSnapshot) : null;
  } catch {
    return null;
  }
}
function saveCached(snapshot: PlayerSnapshot) {
  try {
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // stockage plein ou indisponible : on continue sans cache
  }
}

export type SnapshotSource =
  | { kind: 'screen'; token: string; onUnauthorized: () => void; onScreenUpdated: () => void }
  | { kind: 'preview'; query: string };

export interface SnapshotState {
  snapshot: PlayerSnapshot | null;
  /** Faux si le contact avec le serveur est perdu. */
  online: boolean;
}

export function useSnapshot(source: SnapshotSource | null): SnapshotState {
  const isScreen = source?.kind === 'screen';
  const [snapshot, setSnapshot] = useState<PlayerSnapshot | null>(() => (isScreen ? loadCached() : null));
  const [online, setOnline] = useState(true);

  const token = source?.kind === 'screen' ? source.token : null;
  const query = source?.kind === 'preview' ? source.query : null;
  const onUnauthorized = source?.kind === 'screen' ? source.onUnauthorized : null;
  const onScreenUpdated = source?.kind === 'screen' ? source.onScreenUpdated : null;

  const apply = useCallback(
    (next: PlayerSnapshot) => {
      setSnapshot(next);
      if (token) {
        saveCached(next);
        syncMediaCache(next); // images et vidéos gardées sur l'écran pour le hors-ligne
      }
    },
    [token],
  );

  const refresh = useCallback(async () => {
    if (!token && query === null) return;
    try {
      const fresh = token
        ? await api<PlayerSnapshot>('/player/snapshot', { headers: authHeader(token) })
        : await api<PlayerSnapshot>(`/player/preview?${query}`);
      apply(fresh);
      setOnline(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401 && onUnauthorized) onUnauthorized();
      else setOnline(false);
    }
  }, [token, query, apply, onUnauthorized]);

  // --- Aperçu : simple rechargement régulier ---------------------------------------
  useEffect(() => {
    if (query === null) return;
    void refresh();
    const timer = setInterval(() => void refresh(), PREVIEW_REFRESH_MS);
    return () => clearInterval(timer);
  }, [query, refresh]);

  // --- Écran : temps réel + signal de vie ----------------------------------------------
  useEffect(() => {
    if (!token) return;
    void refresh();
    const timer = setInterval(() => void refresh(), REFRESH_INTERVAL_MS);

    const socket = io(`${API_ORIGIN}/player`, { auth: { token } });
    const heartbeat = () =>
      socket.emit(PLAYER_EVENTS.heartbeat, {
        appVersion: __APP_VERSION__,
        resolution: `${screen.width}x${screen.height}`,
        sleeping: sleepingNow,
        logoMode: logoModeNow,
      });
    const beat = setInterval(heartbeat, HEARTBEAT_INTERVAL_MS);
    window.addEventListener(SLEEP_EVENT, heartbeat);

    socket.on('connect', () => {
      setOnline(true);
      heartbeat();
      void refresh(); // aussi après une reconnexion : on rattrape ce qui a été manqué
    });
    socket.on('disconnect', () => setOnline(false));
    socket.on('connect_error', () => setOnline(false));
    socket.on(PLAYER_EVENTS.contentChanged, () => void refresh());
    socket.on(PLAYER_EVENTS.alert, (alert: PlayerAlert | null) => {
      // Alerte : affichage immédiat, sans attendre le rechargement du paquet.
      setSnapshot((s) => {
        if (!s) return s;
        const next = { ...s, alert };
        saveCached(next);
        return next;
      });
    });
    socket.on(PLAYER_EVENTS.screenUpdated, () => {
      onScreenUpdated?.();
      void refresh();
    });
    socket.on(PLAYER_EVENTS.screenRemoved, () => onUnauthorized?.());

    const onNetworkBack = () => void refresh();
    window.addEventListener('online', onNetworkBack);

    return () => {
      clearInterval(timer);
      clearInterval(beat);
      window.removeEventListener(SLEEP_EVENT, heartbeat);
      socket.disconnect();
      window.removeEventListener('online', onNetworkBack);
    };
  }, [token, refresh, onScreenUpdated, onUnauthorized]);

  return { snapshot, online };
}

/** Connexion temps réel pendant l'attente d'appairage : démarrage immédiat une fois associé. */
export function usePairingSocket(token: string | null, enabled: boolean, onPaired: () => void) {
  useEffect(() => {
    if (!token || !enabled) return;
    const socket = io(`${API_ORIGIN}/player`, { auth: { token } });
    socket.on(PLAYER_EVENTS.screenUpdated, onPaired);
    return () => {
      socket.disconnect();
    };
  }, [token, enabled, onPaired]);
}
