/**
 * Compression automatique des images envoyées (bibliothèque sharp).
 *
 *  - "image"  : image d'annonce → 1920 px maximum (sans agrandir), format WebP ;
 *  - "photo"  : photo de personne → carré 600x600 recadré sur le sujet, WebP.
 * La rotation des photos de téléphone (EXIF) est corrigée automatiquement et
 * les métadonnées (position GPS…) sont supprimées.
 */
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';

export const IMAGE_VARIANTS = ['image', 'photo'] as const;
export type ImageVariant = (typeof IMAGE_VARIANTS)[number];

export interface ProcessedImage {
  data: Buffer;
  width: number;
  height: number;
  mimeType: string;
  storageKey: string;
}

export async function processImage(input: Buffer, variant: ImageVariant): Promise<ProcessedImage> {
  let pipeline = sharp(input, { failOn: 'error' }).rotate();

  pipeline =
    variant === 'photo'
      ? pipeline.resize(600, 600, { fit: 'cover', position: sharp.strategy.attention })
      : pipeline.resize(1920, 1920, { fit: 'inside', withoutEnlargement: true });

  const { data, info } = await pipeline.webp({ quality: 82 }).toBuffer({ resolveWithObject: true });

  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return {
    data,
    width: info.width,
    height: info.height,
    mimeType: 'image/webp',
    storageKey: `images/${now.getFullYear()}/${month}/${randomUUID()}.webp`,
  };
}
