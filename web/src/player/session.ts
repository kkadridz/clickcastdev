/**
 * Identité de l'écran et appairage.
 *
 * Au premier démarrage, l'écran demande un jeton secret et un code
 * d'appairage au serveur ; il garde le jeton dans le navigateur (localStorage).
 * Tant qu'il n'est pas appairé, il affiche le code et vérifie régulièrement
 * s'il a été associé dans le back-office (ou est prévenu en temps réel).
 *
 * Seuls les appareils dont l'adresse IP est autorisée peuvent demander un code ;
 * sinon l'écran affiche son adresse IP (à ajouter dans le back-office) et réessaie.
 *
 * Hors ligne : si l'écran a déjà été appairé et possède un contenu en
 * mémoire, il démarre directement l'affichage sans attendre le serveur.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PairRequestResponse, PlayerMe } from '@baladna/shared';
import { api, ApiError } from '../lib/api';

const TOKEN_KEY = 'baladna.player.token';
const PAIRED_KEY = 'baladna.player.paired';
export const SNAPSHOT_KEY = 'baladna.player.snapshot';

const PENDING_POLL_MS = 5000;
const RETRY_MS = 15_000;

const storage = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      // stockage indisponible
    }
  },
  remove: (k: string) => {
    try {
      localStorage.removeItem(k);
    } catch {
      // stockage indisponible
    }
  },
};

export const authHeader = (token: string) => ({ Authorization: `Bearer ${token}` });

export type SessionState =
  | { state: 'starting' }
  | { state: 'pairing'; code: string; expiresAt: string }
  /** Adresse IP de l'appareil absente de la liste autorisée (Écrans et zones → Adresses IP autorisées). */
  | { state: 'blocked'; ip: string }
  | { state: 'active'; screen: Extract<PlayerMe, { status: 'ACTIVE' }>['screen'] | null };

export function useScreenSession() {
  const [token, setToken] = useState<string | null>(() => storage.get(TOKEN_KEY));
  // Déjà appairé auparavant + contenu en mémoire : on affiche sans attendre (hors ligne possible).
  const [session, setSession] = useState<SessionState>(() =>
    storage.get(TOKEN_KEY) && storage.get(PAIRED_KEY) && storage.get(SNAPSHOT_KEY)
      ? { state: 'active', screen: null }
      : { state: 'starting' },
  );
  const busy = useRef(false);

  /** Oublie tout (écran retiré du back-office) : un nouveau code sera demandé. */
  const reset = useCallback(() => {
    storage.remove(TOKEN_KEY);
    storage.remove(PAIRED_KEY);
    storage.remove(SNAPSHOT_KEY);
    setToken(null);
    setSession({ state: 'starting' });
  }, []);

  /** Interroge le serveur : qui suis-je ? (ou demande un code si l'écran est neuf) */
  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      let current = storage.get(TOKEN_KEY);
      if (!current) {
        const pair = await api<PairRequestResponse>('/player/pair/request', {
          method: 'POST',
          body: { resolution: `${screen.width}x${screen.height}`, appVersion: __APP_VERSION__ },
        });
        storage.set(TOKEN_KEY, pair.token);
        setToken(pair.token);
        setSession({ state: 'pairing', code: pair.code, expiresAt: pair.expiresAt });
        return;
      }
      const me = await api<PlayerMe>('/player/me', { headers: authHeader(current) });
      if (me.status === 'ACTIVE') {
        storage.set(PAIRED_KEY, '1');
        setSession({ state: 'active', screen: me.screen });
      } else {
        storage.remove(PAIRED_KEY);
        setSession({ state: 'pairing', code: me.code, expiresAt: me.expiresAt });
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        busy.current = false;
        reset();
        return;
      }
      if (err instanceof ApiError && err.status === 403 && 'ip' in err.fields) {
        // Appareil non autorisé : on affiche son adresse IP et on réessaie régulièrement.
        setSession({ state: 'blocked', ip: err.fields.ip ?? '' });
        return;
      }
      // Réseau indisponible : on garde l'état actuel et on réessaiera.
    } finally {
      busy.current = false;
    }
  }, [reset]);

  // Au démarrage, puis : toutes les 5 s en attente d'appairage, toutes les 15 s si le serveur ne répond pas.
  useEffect(() => {
    void refresh();
  }, [token, refresh]);
  useEffect(() => {
    if (session.state === 'active') return;
    const timer = setInterval(() => void refresh(), session.state === 'pairing' ? PENDING_POLL_MS : RETRY_MS);
    return () => clearInterval(timer);
  }, [session.state, refresh]);

  return { token, session, refresh, reset };
}
