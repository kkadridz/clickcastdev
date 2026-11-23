/**
 * Lecteur d'affichage – point d'entrée (page ouverte en plein écran par les mini PC).
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/cairo';
import '../styles.css';
import { ErrorBoundary } from './ErrorBoundary';
import { PlayerApp } from './PlayerApp';
import { registerServiceWorker } from './offline';
import { installResilience } from './resilience';

installResilience();
registerServiceWorker();
// Pas de menu contextuel (clic droit) sur un écran d'affichage.
document.addEventListener('contextmenu', (e) => e.preventDefault());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <PlayerApp />
    </ErrorBoundary>
  </StrictMode>,
);
