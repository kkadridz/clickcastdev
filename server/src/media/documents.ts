/**
 * Présentations envoyées (fichiers PDF).
 *
 * Aucun logiciel à installer sur le serveur : on accepte uniquement des PDF
 * (un PowerPoint s'enregistre en PDF depuis PowerPoint : Fichier → Enregistrer sous → PDF).
 * Le fichier est vérifié (lisible, non protégé par mot de passe), ses pages sont comptées
 * par pdf.js, puis il est rangé dans le stockage des médias. Les écrans l'affichent page par page.
 */
import { randomUUID } from 'node:crypto';
import { readFile, rm } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { prisma } from '../db';
import { notifyPlayers } from '../realtime';
import { storage } from '../storage';

/** Nombre de pages d'un PDF (null si illisible ou protégé). */
export async function countPdfPages(data: Uint8Array): Promise<number | null> {
  try {
    const task = getDocument({ data, useSystemFonts: false, verbosity: 0 });
    const doc = await task.promise;
    const n = doc.numPages;
    await task.destroy();
    return n;
  } catch {
    return null;
  }
}

async function processDocument(mediaId: string, inputPath: string) {
  try {
    const data = await readFile(inputPath);
    // pdf.js peut « transférer » le tableau qu'on lui donne : on lui passe une copie.
    const pageCount = await countPdfPages(new Uint8Array(data));
    if (!pageCount) {
      await prisma.mediaFile.update({
        where: { id: mediaId },
        data: { status: 'FAILED', errorMessage: 'Fichier PDF illisible ou protégé par un mot de passe' },
      });
      return;
    }
    const now = new Date();
    const storageKey = `documents/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${randomUUID()}.pdf`;
    await storage.put(storageKey, data);
    await prisma.mediaFile.update({
      where: { id: mediaId },
      data: { status: 'READY', storageKey, mimeType: 'application/pdf', sizeBytes: data.length, pageCount },
    });
    // Durée d'une présentation à l'écran = nombre de pages × délai par page.
    const contents = await prisma.content.findMany({ where: { documentId: mediaId }, select: { id: true, pageSec: true, status: true } });
    for (const c of contents) await prisma.content.update({ where: { id: c.id }, data: { durationSec: pageCount * c.pageSec } });
    console.log(`[présentation] ${mediaId} prête (${pageCount} page(s))`);
    if (contents.some((c) => c.status === 'APPROVED')) notifyPlayers();
  } catch (err) {
    console.error(`[présentation] échec ${mediaId} :`, err);
    await prisma.mediaFile.update({ where: { id: mediaId }, data: { status: 'FAILED', errorMessage: 'Fichier PDF illisible ou protégé par un mot de passe' } });
  } finally {
    await rm(inputPath, { force: true });
  }
}

/** Les fichiers sont traités un par un (file d'attente). */
let queue: Promise<void> = Promise.resolve();
export function enqueueDocument(mediaId: string, inputPath: string) {
  queue = queue.then(() => processDocument(mediaId, inputPath));
}
