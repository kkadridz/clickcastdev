/**
 * Jetons d'écran et codes d'appairage.
 *
 * Chaque écran reçoit, à sa première ouverture, un jeton secret long et
 * aléatoire qu'il garde en mémoire. Le serveur n'en conserve qu'une empreinte
 * (hash SHA-256) : même en cas de fuite de la base, les jetons ne sont pas
 * réutilisables. Le jeton n'ouvre l'accès au contenu qu'une fois l'écran
 * appairé (statut ACTIVE) par un administrateur.
 */
import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { PAIRING_ALPHABET, PAIRING_CODE_LENGTH } from '@baladna/shared';
import type { Screen } from '../../generated/prisma/client';
import { prisma } from '../../db';

export const PAIRING_CODE_MINUTES = 15;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

export function newPairingCode(): string {
  let code = '';
  for (let i = 0; i < PAIRING_CODE_LENGTH; i++) code += PAIRING_ALPHABET[randomInt(PAIRING_ALPHABET.length)];
  return code;
}

/** Attribue un nouveau code d'appairage (unique) à un écran en attente. */
export async function assignPairingCode(screenId: string): Promise<Screen> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.screen.update({
        where: { id: screenId },
        data: { pairingCode: newPairingCode(), pairingExpiresAt: new Date(Date.now() + PAIRING_CODE_MINUTES * 60_000) },
      });
    } catch {
      // Code déjà pris (très rare) : on en tire un autre.
    }
  }
  throw new Error('Impossible de générer un code d’appairage');
}

export async function findScreenByToken(token: string | undefined | null): Promise<Screen | null> {
  if (!token) return null;
  return prisma.screen.findUnique({ where: { tokenHash: hashToken(token) } });
}

declare module 'express-serve-static-core' {
  interface Request {
    /** Écran authentifié par son jeton (rempli par requireScreen). */
    screen?: Screen;
  }
}

/** Exige un jeton d'écran valide (en-tête "Authorization: Bearer …"). */
export async function requireScreen(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const screen = await findScreenByToken(token);
  if (!screen) {
    res.status(401).json({ error: 'Écran inconnu : appairage nécessaire' });
    return;
  }
  req.screen = screen;
  next();
}
