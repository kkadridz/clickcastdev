/**
 * Temps réel du back-office (une seule connexion partagée par toutes les pages).
 * Sert à afficher en direct l'état des écrans et les alertes urgentes.
 */
import { useCallback, useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { ADMIN_EVENTS, type AlertDto, type PlacesDto, type ZoneDto } from '@baladna/shared';
import { API_ORIGIN, api, getAuthToken } from '../lib/api';

let socket: Socket | null = null;
export function adminSocket(): Socket {
  // Jeton relu à chaque (re)connexion : il change après une nouvelle connexion au back-office.
  socket ??= io(`${API_ORIGIN}/admin`, { withCredentials: !API_ORIGIN, auth: (cb) => cb({ token: getAuthToken() }) });
  return socket;
}
export function closeAdminSocket() {
  socket?.disconnect();
  socket = null;
}

/** Abonnement à un événement du back-office pendant la vie du composant. */
export function useAdminEvent<T = void>(event: string, handler: (payload: T) => void) {
  useEffect(() => {
    const s = adminSocket();
    s.on(event, handler);
    return () => {
      s.off(event, handler);
    };
  }, [event, handler]);
}

/** Alertes urgentes en cours dans l'entité courante (mises à jour en direct). */
export function useActiveAlerts() {
  const [alerts, setAlerts] = useState<AlertDto[] | undefined>(undefined);
  const reload = useCallback(() => {
    api<AlertDto[]>('/alerts/active')
      .then(setAlerts)
      .catch(() => setAlerts([]));
  }, []);
  useEffect(reload, [reload]);
  useAdminEvent(ADMIN_EVENTS.alert, reload);
  return { alerts, reload };
}

/** Zones de l'entité courante (rechargeable). */
/** Tous les lieux de l'entité : areas, zones et emplacements exacts. */
export function usePlaces() {
  const [places, setPlaces] = useState<PlacesDto | null>(null);
  const reload = useCallback(
    () =>
      api<PlacesDto>('/places')
        .then(setPlaces)
        .catch(() => setPlaces({ areas: [], zones: [], locations: [] })),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return { places, setPlaces, reload };
}

export function useZones() {
  const [zones, setZones] = useState<ZoneDto[] | null>(null);
  const reload = useCallback(
    () =>
      api<ZoneDto[]>('/zones')
        .then(setZones)
        .catch(() => setZones([])),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return { zones, reload };
}
