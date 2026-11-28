/**
 * Compression automatique des vidéos envoyées (ffmpeg, fourni par le paquet
 * npm "ffmpeg-static" : rien à installer à la main).
 *
 * Chaque vidéo est convertie en MP4 lisible partout :
 *  - image H.264, 1920x1080 maximum (jamais agrandie), qualité constante (CRF 23) ;
 *  - son AAC conservé (la lecture reste sans son par défaut sur les écrans) ;
 *  - "faststart" : la lecture commence avant la fin du téléchargement.
 * Une miniature est extraite pour le back-office.
 *
 * Les conversions passent une par une (file d'attente) pour ne pas saturer
 * le serveur ; l'avancement est consultable pendant le traitement.
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import sharp from 'sharp';
import { prisma } from '../db';
import { notifyPlayers } from '../realtime';
import { storage } from '../storage';

/** Dossier temporaire des envois et conversions. */
export const UPLOAD_TMP_DIR = join(tmpdir(), 'baladna-uploads');

/** Avancement (0-100) des vidéos en cours de traitement, par identifiant de média. */
const progress = new Map<string, number>();
export const videoProgress = (mediaId: string) => progress.get(mediaId) ?? null;

/** Lance ffmpeg ; `onStderr` reçoit la sortie au fil de l'eau (avancement). */
function runFfmpeg(args: string[], onStderr?: (chunk: string) => void): Promise<string> {
  return new Promise((resolvePromise, reject) => {
    if (!ffmpegPath) return reject(new Error('ffmpeg introuvable'));
    const child = spawn(ffmpegPath as unknown as string, ['-hide_banner', '-y', ...args], { windowsHide: true });
    let stderr = '';
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-20_000); // on garde la fin (messages d'erreur)
      onStderr?.(chunk);
    });
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? resolvePromise(stderr) : reject(new Error(`ffmpeg a échoué (code ${code}) : ${stderr.slice(-500)}`)),
    );
  });
}

/** "01:02:03.45" → secondes. */
const toSeconds = (h: string, m: string, s: string) => Number(h) * 3600 + Number(m) * 60 + Number(s);

async function transcode(mediaId: string, inputPath: string) {
  const workDir = join(UPLOAD_TMP_DIR, `work-${mediaId}`);
  await mkdir(workDir, { recursive: true });
  const outPath = join(workDir, 'video.mp4');
  const thumbPath = join(workDir, 'thumb.jpg');

  try {
    let duration = 0;
    let head = ''; // début de la sortie de ffmpeg, jusqu'à trouver la durée
    progress.set(mediaId, 0);
    const log = await runFfmpeg(
      [
        '-i', inputPath,
        '-map', '0:v:0', '-map', '0:a:0?',
        '-vf', "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '128k',
        '-movflags', '+faststart',
        outPath,
      ],
      (chunk) => {
        // ffmpeg écrit par morceaux : une ligne peut être coupée en deux, on accumule.
        if (!duration && head.length < 100_000) {
          head += chunk;
          const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(head);
          if (d) duration = toSeconds(d[1]!, d[2]!, d[3]!);
        }
        const t = [...chunk.matchAll(/time=(\d+):(\d+):([\d.]+)/g)].at(-1);
        if (t && duration > 0) progress.set(mediaId, Math.min(99, Math.round((toSeconds(t[1]!, t[2]!, t[3]!) / duration) * 100)));
      },
    );
    const dims = /Stream #\S+.*Video: .*?, (\d{2,5})x(\d{2,5})/.exec(log.split('Output #0')[1] ?? '');

    // Miniature (image au quart de la vidéo, 1 s au plus tard au-delà de 4 s)
    await runFfmpeg(['-ss', String(Math.min(1, duration / 4)), '-i', outPath, '-frames:v', '1', '-vf', 'scale=640:-2', thumbPath]);
    const thumb = await sharp(await readFile(thumbPath)).webp({ quality: 75 }).toBuffer();

    const now = new Date();
    const folder = `videos/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`;
    const id = randomUUID();
    const storageKey = `${folder}/${id}.mp4`;
    const thumbnailKey = `${folder}/${id}-thumb.webp`;
    await storage.putFile(storageKey, outPath);
    await storage.put(thumbnailKey, thumb);

    await prisma.mediaFile.update({
      where: { id: mediaId },
      data: {
        status: 'READY',
        storageKey,
        thumbnailKey,
        mimeType: 'video/mp4',
        sizeBytes: (await storage.size(storageKey)) ?? 0,
        durationSec: duration || null,
        width: dims ? Number(dims[1]) : null,
        height: dims ? Number(dims[2]) : null,
      },
    });
    // La durée d'affichage des contenus qui utilisent cette vidéo = durée réelle.
    if (duration > 0) {
      await prisma.content.updateMany({ where: { videoId: mediaId }, data: { durationSec: Math.ceil(duration) } });
    }
    console.log(`[vidéo] ${mediaId} prête (${Math.round(duration)} s)`);

    // Si une vidéo déjà validée attendait la fin de la compression : on prévient les écrans.
    if ((await prisma.content.count({ where: { videoId: mediaId, status: 'APPROVED' } })) > 0) notifyPlayers();
  } catch (err) {
    console.error(`[vidéo] échec de la conversion ${mediaId} :`, err);
    await prisma.mediaFile.update({
      where: { id: mediaId },
      data: { status: 'FAILED', errorMessage: 'Vidéo illisible ou format non pris en charge' },
    });
  } finally {
    progress.delete(mediaId);
    await rm(workDir, { recursive: true, force: true });
    await rm(inputPath, { force: true });
  }
}

// --- File d'attente : une conversion à la fois --------------------------------
let queue: Promise<void> = Promise.resolve();

export function enqueueVideo(mediaId: string, inputPath: string) {
  progress.set(mediaId, 0);
  queue = queue.then(() => transcode(mediaId, inputPath));
}

/**
 * Au démarrage : une vidéo restée "en cours" vient d'un traitement interrompu
 * (arrêt du serveur) → on la marque en échec pour que l'utilisateur la renvoie.
 */
export async function recoverInterruptedVideos() {
  const { count } = await prisma.mediaFile.updateMany({
    where: { kind: { in: ['VIDEO', 'DOCUMENT'] }, status: 'PROCESSING' },
    data: { status: 'FAILED', errorMessage: 'Traitement interrompu (redémarrage du serveur) : renvoyez le fichier' },
  });
  if (count) console.log(`[vidéo] ${count} traitement(s) interrompu(s) marqué(s) en échec`);
  await mkdir(UPLOAD_TMP_DIR, { recursive: true });
}
