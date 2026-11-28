/**
 * « Logo seul » : une touche du clavier de l'écran (LOGO_MODE_KEY, « L ») remplace tout
 * l'affichage par le logo Baladna avec un effet d’éclairage doux ; une nouvelle pression
 * rétablit l'affichage normal.
 *
 * Le choix est mémorisé dans le navigateur de l'écran : il reste en place après un
 * rechargement (redémarrage, rechargement de nuit). Une alerte urgente passe toujours devant.
 */
import { useCallback, useEffect, useState } from 'react';
import { LOGO_MODE_KEY } from '@baladna/shared';

const STORAGE_KEY = 'baladna.player.logoMode';

const readStored = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

/** État « logo seul » de cet écran, basculé par la touche du clavier. */
export function useLogoMode(): boolean {
  const [on, setOn] = useState(readStored);
  const toggle = useCallback(() => {
    setOn((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* stockage indisponible : le mode reste valable jusqu'au prochain rechargement */
      }
      return next;
    });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key.toUpperCase() === LOGO_MODE_KEY) {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);
  // Souris : cachée pendant l'affichage normal (cf. player/index.html), visible en « logo seul »
  // pour pouvoir intervenir sur le mini PC ; elle disparaît de nouveau au retour de l'affichage.
  useEffect(() => {
    document.documentElement.style.cursor = on ? 'default' : '';
    document.body.style.cursor = on ? 'default' : '';
    return () => {
      document.documentElement.style.cursor = '';
      document.body.style.cursor = '';
    };
  }, [on]);
  return on;
}


/**
 * Plein écran sobre : fond noir et logo Baladna au centre (même rendu que l'écran de secours
 * du lecteur), avec un éclairage très doux : le logo s'allume et s'atténue lentement.
 */
export function LogoScreen() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-black" aria-label="Baladna">
      <img src="/logo-baladna.png" alt="Baladna" className="logo-glow h-[420px]" />
    </div>
  );
}
