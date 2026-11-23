/**
 * Filet de sécurité React : si l'affichage plante, on montre un écran neutre
 * et on programme un rechargement automatique de la page.
 */
import { Component, type ReactNode } from 'react';
import { scheduleReload } from './resilience';

export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    scheduleReload(error instanceof Error ? error.message : String(error));
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-black">
          <img src="/logo-baladna.svg" alt="Baladna" className="h-32 opacity-60" />
        </div>
      );
    }
    return this.props.children;
  }
}
