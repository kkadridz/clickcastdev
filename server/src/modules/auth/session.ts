/**
 * Sessions du back-office.
 *
 * Après connexion, le serveur dépose un cookie "httpOnly" contenant un jeton
 * signé (JWT). Le navigateur le renvoie automatiquement, mais le code de la
 * page ne peut pas le lire (protection contre le vol de session). En
 * production, le cookie n'est envoyé qu'en HTTPS.
 */
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Access, LANGUAGES, type AuthUser, type Language } from '@baladna/shared';
import { config } from '../../config';
import { prisma } from '../../db';
import { loadGrants } from '../access/access';

export const SESSION_COOKIE = 'baladna_session';
const SESSION_HOURS = 10;

declare module 'express-serve-static-core' {
  interface Request {
    /** Utilisateur connecté (rempli par requireAuth). */
    user?: AuthUser;
  }
}

/**
 * Ouvre une session : cookie httpOnly (interface et API à la même adresse) ET jeton renvoyé
 * à l'interface (interface hébergée ailleurs, ex. Vercel : le navigateur bloque alors les cookies
 * d'un autre site ; l'interface envoie le jeton dans l'en-tête « Authorization: Bearer … »).
 */
export function openSession(res: Response, userId: string): string {
  const token = jwt.sign({ sub: userId }, config.JWT_SECRET, { expiresIn: `${SESSION_HOURS}h` });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: config.isProduction,
    maxAge: SESSION_HOURS * 3600 * 1000,
    path: '/',
  });
  return token;
}

/** Jeton de session envoyé dans « Authorization: Bearer … » (interface hébergée ailleurs). */
function bearerToken(req: Request): string | null {
  const h = req.headers.authorization;
  return h?.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

export function closeSession(res: Response) {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
}

/** Vérifie un jeton de session ; renvoie l'identifiant de l'utilisateur ou null. */
export function verifySessionToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, config.JWT_SECRET) as jwt.JwtPayload;
    return payload.sub ? String(payload.sub) : null;
  } catch {
    return null;
  }
}

/** Extrait le cookie de session d'un en-tête "Cookie" brut (connexions temps réel). */
export function sessionFromCookieHeader(header: string | undefined): string | null {
  const match = header?.split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  return match ? decodeURIComponent(match.slice(SESSION_COOKIE.length + 1)) : null;
}

/** Langue enregistrée dans le compte (valeur inconnue ou absente → null, soit l'anglais). */
export function toLanguage(value: string | null): Language | null {
  return LANGUAGES.includes(value as Language) ? (value as Language) : null;
}

/** Exige un utilisateur connecté et actif ; sinon répond 401. */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const cookie: unknown = req.cookies?.[SESSION_COOKIE];
  const token = typeof cookie === 'string' ? cookie : bearerToken(req);
  if (typeof token !== 'string') {
    res.status(401).json({ error: 'Veuillez vous connecter' });
    return;
  }
  let userId: string;
  try {
    const payload = jwt.verify(token, config.JWT_SECRET) as jwt.JwtPayload;
    userId = String(payload.sub);
  } catch {
    closeSession(res);
    res.status(401).json({ error: 'Session expirée, veuillez vous reconnecter' });
    return;
  }

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.active) {
    closeSession(res);
    res.status(401).json({ error: 'Compte désactivé' });
    return;
  }
  const grants = await loadGrants(user.id);
  req.user = { id: user.id, email: user.email, name: user.name, language: toLanguage(user.language), grants };
  req.access = new Access(grants);
  next();
}
