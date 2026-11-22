/**
 * Back-office RH – point d'entrée.
 * (Écran provisoire : les vraies pages arrivent à l'étape 2.)
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { SystemStatus } from '../lib/SystemStatus';

function AdminApp() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-brand px-6 py-4 text-white">
        <h1 className="text-xl font-semibold">Baladna – Back-office RH</h1>
      </header>
      <main className="mx-auto max-w-2xl px-6 py-10">
        <p className="mb-6 text-slate-600">
          Interface d'administration en construction (étape 2 : gestion des annonces).
        </p>
        <SystemStatus namespace="/admin" />
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>,
);
