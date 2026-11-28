/**
 * Couche de stockage des médias.
 *
 * Tout le code passe par l'interface StorageDriver. Deux « drivers », choisis par
 * STORAGE_DRIVER (fichier .env) :
 *  - local : fichiers sur le disque du serveur (développement) ;
 *  - s3    : stockage cloud compatible S3 (Cloudflare R2, AWS S3, Backblaze…), indispensable
 *            chez un hébergeur dont le disque est effacé à chaque redémarrage (Render…).
 */
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { PassThrough, type Readable } from 'node:stream';
import { config } from '../config';

export interface ByteRange {
  start: number;
  end: number; // inclus
}

export interface StorageDriver {
  /** Enregistre des données sous une clé (chemin relatif, ex. images/2026/11/abc.webp). */
  put(key: string, data: Buffer): Promise<void>;
  /** Enregistre un fichier local (gros fichiers : sans tout charger en mémoire). */
  putFile(key: string, localPath: string): Promise<void>;
  /** Ouvre un fichier en lecture (en entier, ou une partie pour la lecture vidéo). */
  read(key: string, range?: ByteRange): Readable;
  /** Taille en octets, ou null si le fichier n'existe pas. */
  size(key: string): Promise<number | null>;
  /** Supprime un fichier (sans erreur s'il n'existe pas). */
  remove(key: string): Promise<void>;
}

/** Stockage sur le disque local, dans STORAGE_LOCAL_DIR. */
class LocalDiskStorage implements StorageDriver {
  constructor(private readonly baseDir: string) {}

  /** Chemin absolu d'une clé, en interdisant de sortir du dossier de base. */
  private pathFor(key: string): string {
    const full = resolve(this.baseDir, key);
    if (!full.startsWith(this.baseDir + sep)) {
      throw new Error(`Clé de stockage invalide : ${key}`);
    }
    return full;
  }

  async put(key: string, data: Buffer): Promise<void> {
    const full = this.pathFor(key);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, data);
  }

  async putFile(key: string, localPath: string): Promise<void> {
    const full = this.pathFor(key);
    await mkdir(dirname(full), { recursive: true });
    await copyFile(localPath, full);
  }

  read(key: string, range?: ByteRange): Readable {
    return createReadStream(this.pathFor(key), range);
  }

  async size(key: string): Promise<number | null> {
    try {
      return (await stat(this.pathFor(key))).size;
    } catch {
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }
}

/**
 * Stockage compatible S3. Les fichiers restent privés : le serveur les lit et les
 * renvoie aux écrans (avec la lecture « par morceaux » des vidéos).
 */
class S3Storage implements StorageDriver {
  private readonly bucket = config.S3_BUCKET!;
  private client: Promise<typeof import('@aws-sdk/client-s3') & { s3: import('@aws-sdk/client-s3').S3Client }>;

  constructor() {
    // Chargé seulement si ce stockage est utilisé.
    this.client = import('@aws-sdk/client-s3').then((sdk) => ({
      ...sdk,
      s3: new sdk.S3Client({
        region: config.S3_REGION,
        endpoint: config.S3_ENDPOINT || undefined,
        credentials: { accessKeyId: config.S3_ACCESS_KEY_ID!, secretAccessKey: config.S3_SECRET_ACCESS_KEY! },
        // Cloudflare R2 et la plupart des services compatibles : adresses du type endpoint/bucket/clé.
        forcePathStyle: !!config.S3_ENDPOINT,
      }),
    }));
  }

  async put(key: string, data: Buffer): Promise<void> {
    const { s3, PutObjectCommand } = await this.client;
    await s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data }));
  }

  async putFile(key: string, localPath: string): Promise<void> {
    // Gros fichiers (vidéos) : envoi en plusieurs morceaux, sans tout charger en mémoire.
    const [{ s3 }, { Upload }] = await Promise.all([this.client, import('@aws-sdk/lib-storage')]);
    await new Upload({ client: s3, params: { Bucket: this.bucket, Key: key, Body: createReadStream(localPath) } }).done();
  }

  read(key: string, range?: ByteRange): Readable {
    // L'interface demande un flux tout de suite : on le remplit dès que S3 répond.
    const out = new PassThrough();
    void (async () => {
      try {
        const { s3, GetObjectCommand } = await this.client;
        const res = await s3.send(
          new GetObjectCommand({ Bucket: this.bucket, Key: key, Range: range ? `bytes=${range.start}-${range.end}` : undefined }),
        );
        (res.Body as Readable).on('error', (err) => out.destroy(err)).pipe(out);
      } catch (err) {
        out.destroy(err as Error);
      }
    })();
    return out;
  }

  async size(key: string): Promise<number | null> {
    try {
      const { s3, HeadObjectCommand } = await this.client;
      const res = await s3.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return res.ContentLength ?? null;
    } catch {
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    const { s3, DeleteObjectCommand } = await this.client;
    await s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key })).catch(() => undefined);
  }
}

export const storage: StorageDriver = config.STORAGE_DRIVER === 's3' ? new S3Storage() : new LocalDiskStorage(config.storageLocalDir);
