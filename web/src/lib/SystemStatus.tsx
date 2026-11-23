/**
 * Panneau de vérification : affiche si le serveur, la base de données et
 * le temps réel répondent. Sert à valider l'installation.
 */
import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import type { HealthResponse } from '@baladna/shared';
import { apiGet } from './api';

type State = 'loading' | 'ok' | 'error';

function Line({ label, state, detail }: { label: string; state: State; detail?: string }) {
  const icon = state === 'ok' ? '🟢' : state === 'error' ? '🔴' : '⏳';
  return (
    <li className="flex items-center justify-between gap-4 py-2">
      <span>
        {icon} {label}
      </span>
      {detail && <span className="text-sm text-slate-500">{detail}</span>}
    </li>
  );
}

export function SystemStatus() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [apiState, setApiState] = useState<State>('loading');
  const [socketState, setSocketState] = useState<State>('loading');

  useEffect(() => {
    apiGet<HealthResponse>('/health')
      .then((h) => {
        setHealth(h);
        setApiState('ok');
      })
      .catch(() => setApiState('error'));

    // Espace par défaut ("/") : public, sert uniquement à vérifier que le temps réel répond.
    // (/admin et /player exigent une session ou un jeton d'écran.)
    const socket = io('/');
    socket.on('connect', () => setSocketState('ok'));
    socket.on('connect_error', () => setSocketState('error'));
    socket.on('disconnect', () => setSocketState('error'));
    return () => {
      socket.disconnect();
    };
  }, []);

  return (
    <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white px-4 text-slate-800">
      <Line label="Serveur (API)" state={apiState} detail={health ? `v${health.version} · ${health.environment}` : undefined} />
      <Line
        label="Base de données"
        state={apiState === 'loading' ? 'loading' : health?.database === 'ok' ? 'ok' : 'error'}
      />
      <Line label="Temps réel (Socket.IO)" state={socketState} />
    </ul>
  );
}
