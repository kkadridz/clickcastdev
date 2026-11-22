/**
 * Lecteur d'affichage – point d'entrée.
 * (Écran provisoire 1920x1080 : le vrai lecteur arrive à l'étape 1.)
 */
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { SystemStatus } from '../lib/SystemStatus';

function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="text-right">
      <div className="text-5xl font-bold tabular-nums">
        {now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
      </div>
      <div className="text-xl opacity-80">
        {now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </div>
    </div>
  );
}

function PlayerApp() {
  return (
    <div className="flex h-screen w-screen cursor-none flex-col overflow-hidden bg-slate-900 text-white">
      <header className="flex items-start justify-between p-8">
        <div className="text-3xl font-bold text-emerald-400">BALADNA</div>
        <Clock />
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-8">
        <p className="text-4xl font-light">Lecteur d'affichage – en construction</p>
        <div className="w-[32rem]">
          <SystemStatus namespace="/player" />
        </div>
      </main>
      <footer className="bg-brand px-8 py-4 text-2xl">Bandeau défilant (étape 3)</footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PlayerApp />
  </StrictMode>,
);
