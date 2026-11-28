/**
 * Médias (images et vidéos).
 *
 *  POST /api/media?variant=image|photo  (connecté) : envoi d'une image, compressée tout de suite.
 *  POST /api/media/video                (connecté) : envoi d'une vidéo, compressée en arrière-plan.
 *  POST /api/media/document             (connecté) : envoi d'une présentation (PDF), pages comptées
 *       en arrière-plan.
 *  GET  /api/media/:id/info             (connecté) : état du média (avancement de la compression…).
 *  GET  /api/media/:id/thumbnail        : miniature d'une vidéo.
 *  GET  /api/media/:id                  : lecture du fichier (écrans). Gère la lecture
 *       "par morceaux" (en-tête Range) indispensable aux vidéos.
 */
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { extname } from 'node:path';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import multer from 'multer';
import { ACCEPTED_DOCUMENT_EXTENSIONS, ACCEPTED_VIDEO_TYPES, MAX_DOCUMENT_MB, MAX_VIDEO_MB, type MediaDto, type MediaInfoDto } from '@baladna/shared';
import { config } from '../../config';
import { prisma } from '../../db';
import { IMAGE_VARIANTS, processImage, type ImageVariant } from '../../media/images';
import { enqueueDocument } from '../../media/documents';
import { enqueueVideo, UPLOAD_TMP_DIR, videoProgress } from '../../media/videos';
import { storage } from '../../storage';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';

const MAX_IMAGE_MB = 15;
const ACCEPTED_IMAGES = ['image/jpeg', 'image/png', 'image/webp'];

/** Images : petites, gardées en mémoire. */
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_MB * 1024 * 1024, files: 1 },
});

/** Vidéos : volumineuses, écrites directement dans un dossier temporaire. */
const videoUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_TMP_DIR,
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase().slice(0, 8)}`),
  }),
  limits: { fileSize: MAX_VIDEO_MB * 1024 * 1024, files: 1 },
});

/** Exécute un "middleware" multer et traduit ses erreurs en messages clairs. */
function receive(handler: RequestHandler, maxMb: number) {
  return (req: Request, res: Response) =>
    new Promise<boolean>((resolve, reject) => {
      handler(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ error: `Fichier trop lourd (${maxMb} Mo maximum)` });
          return resolve(false);
        }
        if (err) return reject(err);
        if (!req.file) {
          res.status(400).json({ error: 'Aucun fichier reçu' });
          return resolve(false);
        }
        resolve(true);
      });
    });
}
/** Présentations (PDF) : écrites sur disque. */
const documentUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_TMP_DIR,
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${extname(file.originalname).toLowerCase().slice(0, 8)}`),
  }),
  limits: { fileSize: MAX_DOCUMENT_MB * 1024 * 1024, files: 1 },
});
const receiveImage = receive(imageUpload.single('file'), MAX_IMAGE_MB);
const receiveDocument = receive(documentUpload.single('file'), MAX_DOCUMENT_MB);
const receiveVideo = receive(videoUpload.single('file'), MAX_VIDEO_MB);

const thumbUrl = (m: { id: string; thumbnailKey: string | null }) => (m.thumbnailKey ? `${config.publicApiUrl}/api/media/${m.id}/thumbnail` : null);

export const mediaRouter = Router();

// --- Envoi d'une image ---------------------------------------------------------
mediaRouter.post('/', requireAuth, async (req, res) => {
  if (!(await receiveImage(req, res))) return;
  const file = req.file!;
  if (!ACCEPTED_IMAGES.includes(file.mimetype)) {
    res.status(415).json({ error: 'Format non accepté : utilisez une image JPEG, PNG ou WebP' });
    return;
  }
  const variant: ImageVariant = IMAGE_VARIANTS.includes(req.query.variant as ImageVariant)
    ? (req.query.variant as ImageVariant)
    : 'image';

  let processed;
  try {
    processed = await processImage(file.buffer, variant);
  } catch {
    res.status(422).json({ error: 'Image illisible ou endommagée' });
    return;
  }

  await storage.put(processed.storageKey, processed.data);
  const media = await prisma.mediaFile.create({
    data: {
      kind: 'IMAGE',
      originalName: file.originalname.slice(0, 200),
      storageKey: processed.storageKey,
      mimeType: processed.mimeType,
      sizeBytes: processed.data.length,
      width: processed.width,
      height: processed.height,
      status: 'READY',
      uploadedById: req.user!.id,
    },
  });
  await audit(req, 'UPLOAD', 'MediaFile', media.id, {
    name: media.originalName,
    originalBytes: file.size,
    compressedBytes: media.sizeBytes,
  });

  const body: MediaDto = { id: media.id, url: `${config.publicApiUrl}/api/media/${media.id}`, width: media.width, height: media.height };
  res.status(201).json(body);
});

// --- Envoi d'une vidéo -----------------------------------------------------------
mediaRouter.post('/video', requireAuth, async (req, res) => {
  if (!(await receiveVideo(req, res))) return;
  const file = req.file!;
  if (!(ACCEPTED_VIDEO_TYPES as readonly string[]).includes(file.mimetype)) {
    await rm(file.path, { force: true });
    res.status(415).json({ error: 'Format non accepté : utilisez une vidéo MP4 (ou MOV / WebM)' });
    return;
  }

  const media = await prisma.mediaFile.create({
    data: {
      kind: 'VIDEO',
      originalName: file.originalname.slice(0, 200),
      storageKey: `pending/${randomUUID()}`, // remplacé à la fin de la compression
      mimeType: file.mimetype,
      sizeBytes: file.size,
      status: 'PROCESSING',
      uploadedById: req.user!.id,
    },
  });
  await audit(req, 'UPLOAD', 'MediaFile', media.id, { name: media.originalName, originalBytes: file.size });
  enqueueVideo(media.id, file.path);

  const body: MediaDto = { id: media.id, url: `${config.publicApiUrl}/api/media/${media.id}`, width: null, height: null };
  res.status(202).json(body);
});

// --- Envoi d'une présentation (PDF) ------------------------------------------------
mediaRouter.post('/document', requireAuth, async (req, res) => {
  if (!(await receiveDocument(req, res))) return;
  const file = req.file!;
  const ext = extname(file.originalname).toLowerCase();
  if (!(ACCEPTED_DOCUMENT_EXTENSIONS as readonly string[]).includes(ext)) {
    await rm(file.path, { force: true });
    res.status(415).json({ error: 'Format non accepté : envoyez un fichier PDF (dans PowerPoint : Fichier → Enregistrer sous → PDF)' });
    return;
  }
  const media = await prisma.mediaFile.create({
    data: {
      kind: 'DOCUMENT',
      originalName: file.originalname.slice(0, 200),
      storageKey: `pending/${randomUUID()}`, // remplacé à la fin du traitement
      mimeType: 'application/pdf',
      sizeBytes: file.size,
      status: 'PROCESSING',
      uploadedById: req.user!.id,
    },
  });
  await audit(req, 'UPLOAD', 'MediaFile', media.id, { name: media.originalName, originalBytes: file.size });
  enqueueDocument(media.id, file.path);
  const body: MediaDto = { id: media.id, url: `${config.publicApiUrl}/api/media/${media.id}`, width: null, height: null };
  res.status(202).json(body);
});

// --- État d'un média -----------------------------------------------------------
mediaRouter.get('/:id/info', requireAuth, async (req, res) => {
  const m = await prisma.mediaFile.findUnique({ where: { id: String(req.params.id) } });
  if (!m) {
    res.status(404).json({ error: 'Média introuvable' });
    return;
  }
  const body: MediaInfoDto = {
    id: m.id,
    url: `${config.publicApiUrl}/api/media/${m.id}`,
    kind: m.kind as MediaInfoDto['kind'],
    status: m.status as MediaInfoDto['status'],
    progress: m.status === 'PROCESSING' ? videoProgress(m.id) : null,
    width: m.width,
    height: m.height,
    durationSec: m.durationSec,
    pageCount: m.pageCount,
    sizeBytes: m.sizeBytes,
    originalName: m.originalName,
    thumbnailUrl: thumbUrl(m),
    errorMessage: m.errorMessage,
  };
  res.json(body);
});

// --- Miniature d'une vidéo -----------------------------------------------------
mediaRouter.get('/:id/thumbnail', async (req, res, next) => {
  const m = await prisma.mediaFile.findUnique({ where: { id: req.params.id } });
  if (!m?.thumbnailKey || (await storage.size(m.thumbnailKey)) === null) {
    res.status(404).json({ error: 'Miniature introuvable' });
    return;
  }
  res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' });
  storage.read(m.thumbnailKey).on('error', next).pipe(res);
});

// --- Lecture d'un média (avec prise en charge des plages d'octets) ---------------
mediaRouter.get('/:id', async (req, res, next) => {
  const media = await prisma.mediaFile.findUnique({ where: { id: req.params.id } });
  const size = media?.status === 'READY' ? await storage.size(media.storageKey) : null;
  if (!media || size === null) {
    res.status(404).json({ error: 'Média introuvable' });
    return;
  }
  res.set({
    'Content-Type': media.mimeType,
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Accept-Ranges': 'bytes',
  });

  // Ex. "Range: bytes=1000-" : le lecteur vidéo demande une partie du fichier.
  const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (match && (match[1] || match[2])) {
    let start = match[1] ? Number(match[1]) : size - Number(match[2]);
    let end = match[1] && match[2] ? Number(match[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end) {
      res.status(416).set('Content-Range', `bytes */${size}`).end();
      return;
    }
    res.status(206).set({ 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) });
    storage.read(media.storageKey, { start, end }).on('error', next).pipe(res);
    return;
  }

  res.set('Content-Length', String(size));
  storage.read(media.storageKey).on('error', next).pipe(res);
});
