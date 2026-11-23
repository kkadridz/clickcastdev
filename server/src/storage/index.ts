/**
 * Couche de stockage des médias.
 *
 * Tout le code passe par l'interface StorageDriver : aujourd'hui les fichiers
 * sont écrits sur le disque local ; demain on pourra brancher un stockage
 * cloud (S3) en ajoutant un nouveau "driver", sans rien changer ailleurs.
 */
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';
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

export const storage: StorageDriver = new LocalDiskStorage(config.storageLocalDir);
