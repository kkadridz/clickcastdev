/**
 * Utilisateurs du back-office (Administrateur uniquement).
 *
 *  GET  /api/users        liste
 *  POST /api/users        création (nom, e-mail, rôle, mot de passe provisoire)
 *  PUT  /api/users/:id    modification (nom, rôle, actif) + nouveau mot de passe facultatif
 *
 * Protections : un administrateur ne peut ni se désactiver ni retirer son
 * propre rôle d'administrateur, et il reste toujours au moins un
 * administrateur actif. Un compte n'est jamais supprimé (l'historique doit
 * garder la trace de ses actions) : on le désactive.
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { fieldErrors, userCreateSchema, userUpdateSchema, type Role, type UserDto } from '@baladna/shared';
import type { User } from '../../generated/prisma/client';
import { prisma } from '../../db';
import { audit } from '../audit/audit';
import { requireAuth, requireRole } from '../auth/session';

const toDto = (u: User): UserDto => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role as Role,
  active: u.active,
  lockedUntil: u.lockedUntil && u.lockedUntil > new Date() ? u.lockedUntil.toISOString() : null,
  lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
  createdAt: u.createdAt.toISOString(),
});

export const usersRouter = Router();
usersRouter.use(requireAuth, requireRole('ADMIN'));

usersRouter.get('/', async (_req, res) => {
  const users = await prisma.user.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }] });
  res.json(users.map(toDto));
});

usersRouter.post('/', async (req, res) => {
  const parsed = userCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const { name, email, role, password } = parsed.data;
  if (await prisma.user.findUnique({ where: { email } })) {
    res.status(409).json({ error: 'Cette adresse e-mail est déjà utilisée', fields: { email: 'Adresse déjà utilisée' } });
    return;
  }
  const user = await prisma.user.create({ data: { name, email, role, passwordHash: await bcrypt.hash(password, 12) } });
  await audit(req, 'CREATE', 'User', user.id, { name, email, role });
  res.status(201).json(toDto(user));
});

usersRouter.put('/:id', async (req, res) => {
  const parsed = userUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return;
  }
  const existing = await prisma.user.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Utilisateur introuvable' });
    return;
  }
  const { name, role, active, password } = parsed.data;
  const self = existing.id === req.user!.id;
  if (self && (!active || role !== 'ADMIN')) {
    res.status(400).json({ error: 'Vous ne pouvez pas vous désactiver ni retirer votre propre rôle d’administrateur' });
    return;
  }
  const losesAdmin = existing.role === 'ADMIN' && existing.active && (role !== 'ADMIN' || !active);
  if (losesAdmin && (await prisma.user.count({ where: { role: 'ADMIN', active: true } })) <= 1) {
    res.status(400).json({ error: 'Il doit rester au moins un administrateur actif' });
    return;
  }

  const updated = await prisma.user.update({
    where: { id: existing.id },
    data: {
      name,
      role,
      active,
      // Nouveau mot de passe : on débloque aussi le compte.
      ...(password && { passwordHash: await bcrypt.hash(password, 12), failedLoginCount: 0, lockedUntil: null }),
    },
  });
  await audit(req, 'UPDATE', 'User', updated.id, {
    name,
    ...(existing.role !== role && { role: { from: existing.role, to: role } }),
    ...(existing.active !== active && { active }),
    ...(password && { passwordReset: true }),
  });
  res.json(toDto(updated));
});
