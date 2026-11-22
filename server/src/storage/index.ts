/**
 * Couche de stockage des médias.
 *
 * Tout le code passe par l'interface StorageDriver : aujourd'hui les fichiers
 * sont écrits sur le disque local ; demain on pourra brancher un stockage
 * cloud (S3) en ajoutant un nouveau "driver", sans rien changer ailleurs.
 */
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';
import { config } from '../config';

export interface StorageDriver {
  /** Enregistre un fichier sous une clé (chemin relatif, ex. images/2026/11/abc.webp). */
  put(key: string, data: Buffer): Promise<void>;
  /** Ouvre un fichier en lecture. */
  read(key: string): Readable;
  /** Indique si le fichier existe. */
  exists(key: string): Promise<boolean>;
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

  read(key: string): Readable {
    return createReadStream(this.pathFor(key));
  }

  async exists(key: string): Promise<boolean> {
    try {
      await stat(this.pathFor(key));
      return true;
    } catch {
      return false;
    }
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathFor(key), { force: true });
  }
}

export const storage: StorageDriver = new LocalDiskStorage(config.storageLocalDir);
