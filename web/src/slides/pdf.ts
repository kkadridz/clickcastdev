/**
 * pdf.js (bibliothèque de Mozilla) : ouverture des PDF des présentations.
 * Le travail lourd (lecture du fichier) se fait dans un « worker », hors de la page.
 */
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

export { pdfjs };

/** Documents déjà ouverts (pas de nouveau téléchargement à chaque passage dans la rotation). */
const documents = new Map<string, Promise<pdfjs.PDFDocumentProxy>>();

export function openDocument(url: string) {
  let doc = documents.get(url);
  if (!doc) {
    doc = pdfjs.getDocument({ url }).promise;
    doc.catch(() => documents.delete(url));
    documents.set(url, doc);
  }
  return doc;
}

/** Image d'une page (vignette du back-office), en « data URL » PNG. */
export async function renderPageImage(url: string, pageNumber: number, width: number): Promise<string> {
  const doc = await openDocument(url);
  const page = await doc.getPage(Math.min(Math.max(1, pageNumber), doc.numPages));
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: (width / base.width) * Math.min(2, window.devicePixelRatio || 1) });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return canvas.toDataURL('image/png');
}
