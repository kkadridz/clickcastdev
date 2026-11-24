/**
 * QR code généré dans le navigateur (aucun service externe : fonctionne hors ligne).
 * Utilisé pour l'idée du jour : le QR code ouvre un e-mail vers l'adresse des idées.
 */
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** Lien « mailto: » encodé dans le QR code des idées. */
export const ideaMailto = (email: string) => `mailto:${email}?subject=${encodeURIComponent('Idée du jour – فكرة اليوم')}`;

/** QR code au format SVG (texte), ou null pendant le calcul. */
export function useQrSvg(text: string | null): string | null {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!text) {
      setSvg(null);
      return;
    }
    QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1e293b', light: '#ffffff' } })
      .then((s) => !cancelled && setSvg(s))
      .catch(() => !cancelled && setSvg(null));
    return () => {
      cancelled = true;
    };
  }, [text]);
  return svg;
}

/** QR code en image PNG (pour le télécharger et l'imprimer sur une affiche). */
export const qrPngDataUrl = (text: string, width = 1024) => QRCode.toDataURL(text, { width, margin: 2, errorCorrectionLevel: 'M' });
