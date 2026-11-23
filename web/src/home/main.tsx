/**
 * Page d'accueil (développement) : liens vers les deux interfaces
 * et vérification que tout fonctionne.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/cairo';
import '../styles.css';
import { SystemStatus } from '../lib/SystemStatus';

function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-8 px-6 py-12 text-slate-800">
      <header>
        <h1 className="text-3xl font-bold text-brand">Baladna – Affichage dynamique</h1>
        <p className="mt-2 text-slate-600">Base du projet installée. Choisissez une interface :</p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <a href="/admin/" className="rounded-lg bg-brand p-6 text-white shadow hover:bg-brand-dark">
          <div className="text-xl font-semibold">Back-office RH</div>
          <div className="mt-1 text-sm opacity-90">Gestion des annonces, écrans…</div>
        </a>
        <a href="/player/" className="rounded-lg bg-slate-900 p-6 text-white shadow hover:bg-slate-700">
          <div className="text-xl font-semibold">Lecteur d'affichage</div>
          <div className="mt-1 text-sm opacity-90">Ce qu'affichent les écrans</div>
        </a>
      </div>

      <section>
        <h2 className="mb-2 font-semibold">État du système</h2>
        <SystemStatus />
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Home />
  </StrictMode>,
);
