/**
 * Connexion / déconnexion du back-office.
 *
 * Sécurité :
 *  - mots de passe chiffrés (bcrypt), jamais stockés en clair ;
 *  - au-delà de 5 échecs, le compte est bloqué 15 minutes ;
 *  - au plus 20 tentatives par adresse IP toutes les 15 minutes ;
 *  - message d'erreur identique que l'e-mail existe ou non.
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { fieldErrors, loginSchema, passwordChangeSchema, userLanguageSchema, type AuthUser } from '@baladna/shared';
import { prisma } from '../../db';
import { loadGrants } from '../access/access';
import { audit } from '../audit/audit';
import { closeSession, openSession, requireAuth, toLanguage } from './session';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const INVALID = 'E-mail ou mot de passe incorrect';
// Empreinte factice : on compare quand même si l'e-mail est inconnu (même durée de réponse).
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 12);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Trop de tentatives de connexion. Réessayez dans quelques minutes.' },
});

export const authRouter = Router();

authRouter.post('/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Formulaire incomplet', fields: fieldErrors(parsed.error) });
    return;
  }
  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({ where: { email } });

  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    const minutes = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
    res.status(423).json({ error: `Compte temporairement bloqué après plusieurs échecs. Réessayez dans ${minutes} min.` });
    return;
  }

  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok || !user.active) {
    if (user) {
      const failed = user.failedLoginCount + 1;
      const lock = failed >= MAX_FAILED_ATTEMPTS;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: lock ? 0 : failed,
          lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
        },
      });
      await audit(req, lock ? 'LOGIN_LOCKED' : 'LOGIN_FAILED', 'User', user.id, undefined, user.id);
    }
    res.status(401).json({ error: INVALID });
    return;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await audit(req, 'LOGIN', 'User', user.id, undefined, user.id);
  const token = openSession(res, user.id);

  const body: AuthUser & { token: string } = {
    token,
    id: user.id,
    email: user.email,
    name: user.name,
    language: toLanguage(user.language),
    grants: await loadGrants(user.id),
  };
  res.json(body);
});

authRouter.post('/logout', (_req, res) => {
  closeSession(res);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json(req.user);
});

/** Langue de l'interface : enregistrée dans le compte, retrouvée sur tous les postes. */
authRouter.put('/language', requireAuth, async (req, res) => {
  const parsed = userLanguageSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Langue inconnue' });
    return;
  }
  await prisma.user.update({ where: { id: req.user!.id }, data: { language: parsed.data.language } });
  res.status(204).end();
});

/** Changement de son propre mot de passe (mot de passe actuel exigé). */
authRouter.post('/password', requireAuth, loginLimiter, async (req, res) => {
  const parsed = passwordChangeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!(await bcrypt.compare(parsed.data.current, user.passwordHash))) {
    res.status(400).json({ error: 'Mot de passe actuel incorrect', fields: { current: 'Mot de passe actuel incorrect' } });
    return;
  }
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(parsed.data.next, 12) } });
  await audit(req, 'PASSWORD_CHANGE', 'User', user.id);
  res.status(204).end();
});
