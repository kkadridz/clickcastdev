/**
 * Temps réel du back-office (une seule connexion partagée par toutes les pages).
 * Sert à afficher en direct l'état des écrans et l'alerte urgente.
 */
import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { ADMIN_EVENTS, type AlertDto, type ZoneDto } from '@baladna/shared';
import { api } from '../lib/api';

let socket: Socket | null = null;
export function adminSocket(): Socket {
  socket ??= io('/admin', { withCredentials: true });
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

/** Alerte urgente en cours (mise à jour en direct). */
export function useActiveAlert() {
  const [alert, setAlert] = useState<AlertDto | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    api<AlertDto | null>('/alerts/active')
      .then((a) => !cancelled && setAlert(a))
      .catch(() => !cancelled && setAlert(null));
    const s = adminSocket();
    const onAlert = (a: AlertDto | null) => setAlert(a);
    s.on(ADMIN_EVENTS.alert, onAlert);
    return () => {
      cancelled = true;
      s.off(ADMIN_EVENTS.alert, onAlert);
    };
  }, []);
  return [alert, setAlert] as const;
}

/** Liste des zones (rechargeable). */
export function useZones() {
  const [zones, setZones] = useState<ZoneDto[] | null>(null);
  const reload = () =>
    api<ZoneDto[]>('/zones')
      .then(setZones)
      .catch(() => setZones([]));
  useEffect(() => {
    void reload();
  }, []);
  return { zones, reload };
}
