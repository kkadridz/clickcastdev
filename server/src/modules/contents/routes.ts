/**
 * Gestion des éléments de la rotation : annonces ET vidéos (back-office).
 *
 *  GET    /api/contents?kind=ANNOUNCEMENT|VIDEO&status=…   liste
 *  GET    /api/contents/:id           détail
 *  POST   /api/contents               création (annonce, ou vidéo si kind = "VIDEO")
 *  PUT    /api/contents/:id           modification
 *  DELETE /api/contents/:id           suppression
 *  POST   /api/contents/:id/approve   validation (Administrateur, Validateur)
 *  POST   /api/contents/:id/reject    refus avec motif (Administrateur, Validateur)
 *
 * Circuit de validation (identique pour les annonces et les vidéos) :
 *  - "Brouillon" (DRAFT) et "En attente" (PENDING) ne sont pas diffusés ;
 *  - seuls les contenus "Validés" (APPROVED) passent sur les écrans ;
 *  - un Éditeur RH ne peut pas publier directement : il soumet à validation.
 *    S'il modifie un contenu déjà validé, celui-ci repasse en attente.
 *
 * Chaque changement qui touche un contenu validé prévient les écrans
 * (temps réel), qui rechargent alors leur contenu.
 */
import { Router, type Request, type Response } from 'express';
import {
  announcementInputSchema,
  canPublish,
  CONTENT_KINDS,
  CONTENT_STATUSES,
  fieldErrors,
  rejectSchema,
  videoInputSchema,
  type AnnouncementData,
  type ContentKind,
  type ContentStatsDto,
  type ContentStatus,
  type SaveAction,
  type VideoData,
} from '@baladna/shared';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { storage } from '../../storage';
import { audit } from '../audit/audit';
import { requireAuth, requireRole } from '../auth/session';
import { contentInclude, toContentDto } from './mapper';

export const contentsRouter = Router();
contentsRouter.use(requireAuth);

const toDate = (v: string | null) => (v ? new Date(v) : null);

type Parsed = { kind: 'ANNOUNCEMENT'; data: AnnouncementData } | { kind: 'VIDEO'; data: VideoData };

/** Lit et valide le formulaire reçu (annonce ou vidéo selon "kind"). */
function parseBody(req: Request, res: Response): Parsed | null {
  const isVideo = (req.body as { kind?: unknown } | undefined)?.kind === 'VIDEO';
  const parsed = isVideo ? videoInputSchema.safeParse(req.body) : announcementInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return null;
  }
  return isVideo
    ? { kind: 'VIDEO', data: parsed.data as VideoData }
    : { kind: 'ANNOUNCEMENT', data: parsed.data as AnnouncementData };
}

/** Champs de la table Content à partir des données validées. */
async function contentFields(p: Parsed) {
  if (p.kind === 'VIDEO') {
    const d = p.data;
    const media = await prisma.mediaFile.findUnique({ where: { id: d.videoId } });
    return {
      kind: 'VIDEO',
      type: null,
      language: d.language,
      title: d.title,
      body: '',
      imageId: null,
      videoId: d.videoId,
      muted: d.muted,
      startAt: new Date(d.startAt),
      endAt: toDate(d.endAt),
      targetAll: d.targetAll,
      // Durée réelle de la vidéo (mise à jour à la fin de la compression si besoin).
      durationSec: media?.durationSec ? Math.ceil(media.durationSec) : 30,
      priority: d.priority,
      eventAt: null,
      eventLocation: null,
      offFrom: null,
      offTo: null,
      congratsCategory: null,
    };
  }
  const d = p.data;
  return {
    kind: 'ANNOUNCEMENT',
    type: d.type,
    language: d.language,
    title: d.title,
    body: d.body,
    imageId: d.imageId,
    videoId: null,
    startAt: new Date(d.startAt),
    endAt: toDate(d.endAt),
    targetAll: d.targetAll,
    durationSec: d.durationSec,
    priority: d.priority,
    eventAt: d.type === 'EVENT' ? toDate(d.eventAt) : null,
    eventLocation: d.type === 'EVENT' ? d.eventLocation : null,
    offFrom: d.type === 'DAY_OFF' ? toDate(d.offFrom) : null,
    offTo: d.type === 'DAY_OFF' ? toDate(d.offTo ?? d.offFrom) : null,
    congratsCategory: d.type === 'CONGRATS' ? d.congratsCategory : null,
  };
}

/** Personnes de l'annonce (seulement pour les types qui en ont). */
function personRows(p: Parsed) {
  if (p.kind === 'VIDEO') return [];
  const d = p.data;
  if (!['NEW_JOINER', 'PROMOTION', 'CONGRATS'].includes(d.type)) return [];
  return d.persons.map((person, i) => ({
    fullName: person.fullName,
    photoId: person.photoId,
    jobTitle: person.jobTitle,
    newJobTitle: d.type === 'PROMOTION' ? person.newJobTitle : null,
    department: person.department,
    arrivalDate: d.type === 'NEW_JOINER' ? toDate(person.arrivalDate) : null,
    message: d.type === 'CONGRATS' ? null : person.message,
    sortOrder: i,
  }));
}

/** Zones ciblées (aucune si "tous les écrans"). */
const zoneRows = (p: Parsed) => (p.data.targetAll ? [] : [...new Set(p.data.zoneIds)].map((zoneId) => ({ zoneId })));

/** Statut résultant de l'action demandée ; null si l'action est interdite pour ce rôle. */
function statusFor(req: Request, action: SaveAction) {
  if (action === 'PUBLISH') {
    if (!canPublish(req.user!.role)) return null;
    return { status: 'APPROVED', validatedById: req.user!.id, validatedAt: new Date(), rejectionReason: null };
  }
  return { status: action === 'SUBMIT' ? 'PENDING' : 'DRAFT', validatedById: null, validatedAt: null, rejectionReason: null };
}

/** Message d'erreur si un média cité n'existe pas (ou plus), sinon null. */
async function mediaProblem(p: Parsed): Promise<string | null> {
  if (p.kind === 'VIDEO') {
    const video = await prisma.mediaFile.findUnique({ where: { id: p.data.videoId } });
    if (!video || video.kind !== 'VIDEO') return 'Vidéo introuvable : renvoyez-la';
    if (video.status === 'FAILED') return video.errorMessage ?? 'La compression de cette vidéo a échoué : renvoyez-la';
    return null; // PROCESSING accepté : diffusée automatiquement une fois prête
  }
  const ids = [p.data.imageId, ...p.data.persons.map((x) => x.photoId)].filter((x): x is string => !!x);
  if (ids.length === 0) return null;
  const found = await prisma.mediaFile.count({ where: { id: { in: ids }, status: 'READY' } });
  return found !== new Set(ids).size ? 'Une image est introuvable : renvoyez-la' : null;
}

/** Vérifications communes à la création et à la modification. */
async function prepare(req: Request, res: Response) {
  const parsed = parseBody(req, res);
  if (!parsed) return null;
  const status = statusFor(req, parsed.data.action);
  if (!status) {
    res.status(403).json({ error: 'Votre rôle ne permet pas de publier directement : soumettez à validation' });
    return null;
  }
  const problem = await mediaProblem(parsed);
  if (problem) {
    res.status(400).json({ error: problem });
    return null;
  }
  const zones = zoneRows(parsed);
  if (zones.length && (await prisma.zone.count({ where: { id: { in: zones.map((z) => z.zoneId) } } })) !== zones.length) {
    res.status(400).json({ error: 'Une zone choisie n’existe plus', fields: { zoneIds: 'Zone introuvable' } });
    return null;
  }
  return { parsed, status, fields: await contentFields(parsed) };
}

const auditAction = (action: SaveAction, fallback: string) =>
  action === 'PUBLISH' ? 'PUBLISH' : action === 'SUBMIT' ? 'SUBMIT' : fallback;

/** Supprime une vidéo (fichiers + fiche) si plus aucun contenu ne l'utilise. */
async function removeVideoIfUnused(mediaId: string) {
  if ((await prisma.content.count({ where: { videoId: mediaId } })) > 0) return;
  const media = await prisma.mediaFile.findUnique({ where: { id: mediaId } });
  if (!media) return;
  await storage.remove(media.storageKey);
  if (media.thumbnailKey) await storage.remove(media.thumbnailKey);
  await prisma.mediaFile.delete({ where: { id: mediaId } });
}

// --- Liste -------------------------------------------------------------
contentsRouter.get('/', async (req, res) => {
  const status = CONTENT_STATUSES.includes(req.query.status as ContentStatus) ? (req.query.status as ContentStatus) : undefined;
  const kind = CONTENT_KINDS.includes(req.query.kind as ContentKind) ? (req.query.kind as ContentKind) : 'ANNOUNCEMENT';
  const items = await prisma.content.findMany({
    where: { kind, ...(status && { status }) },
    include: contentInclude,
    orderBy: [{ updatedAt: 'desc' }],
  });
  res.json(items.map(toContentDto));
});

// --- Compteurs pour le menu (contenus en attente de validation) ----------
// Placée avant "/:id" pour ne pas être confondue avec un identifiant.
contentsRouter.get('/stats', async (_req, res) => {
  const [pendingAnnouncements, pendingVideos] = await Promise.all([
    prisma.content.count({ where: { kind: 'ANNOUNCEMENT', status: 'PENDING' } }),
    prisma.content.count({ where: { kind: 'VIDEO', status: 'PENDING' } }),
  ]);
  const body: ContentStatsDto = { pendingAnnouncements, pendingVideos };
  res.json(body);
});

// --- Détail ------------------------------------------------------------
contentsRouter.get('/:id', async (req, res) => {
  const item = await prisma.content.findUnique({ where: { id: String(req.params.id) }, include: contentInclude });
  if (!item) {
    res.status(404).json({ error: 'Contenu introuvable' });
    return;
  }
  res.json(toContentDto(item));
});

// --- Création ----------------------------------------------------------
contentsRouter.post('/', async (req, res) => {
  const prepared = await prepare(req, res);
  if (!prepared) return;
  const { parsed, status, fields } = prepared;

  const created = await prisma.content.create({
    data: {
      ...fields,
      ...status,
      createdById: req.user!.id,
      persons: { create: personRows(parsed) },
      zones: { create: zoneRows(parsed) },
    },
    include: contentInclude,
  });
  await audit(req, auditAction(parsed.data.action, 'CREATE'), 'Content', created.id, { kind: created.kind, title: created.title });
  if (created.status === 'APPROVED') notifyPlayers();
  res.status(201).json(toContentDto(created));
});

// --- Modification ------------------------------------------------------
contentsRouter.put('/:id', async (req, res) => {
  const existing = await prisma.content.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Contenu introuvable' });
    return;
  }
  const prepared = await prepare(req, res);
  if (!prepared) return;
  const { parsed, status, fields } = prepared;
  if (fields.kind !== existing.kind) {
    res.status(400).json({ error: 'Impossible de transformer une annonce en vidéo (ou l’inverse)' });
    return;
  }

  // On remplace les personnes et les zones ciblées en une seule transaction.
  const [, , updated] = await prisma.$transaction([
    prisma.contentPerson.deleteMany({ where: { contentId: existing.id } }),
    prisma.contentZone.deleteMany({ where: { contentId: existing.id } }),
    prisma.content.update({
      where: { id: existing.id },
      data: { ...fields, ...status, persons: { create: personRows(parsed) }, zones: { create: zoneRows(parsed) } },
      include: contentInclude,
    }),
  ]);
  await audit(req, auditAction(parsed.data.action, 'UPDATE'), 'Content', updated.id, {
    kind: updated.kind,
    title: updated.title,
    from: existing.status,
    to: updated.status,
  });
  // Vidéo remplacée : l'ancien fichier est supprimé s'il ne sert plus.
  if (existing.videoId && existing.videoId !== updated.videoId) await removeVideoIfUnused(existing.videoId);
  // Les écrans sont concernés si le contenu était ou devient diffusé.
  if (existing.status === 'APPROVED' || updated.status === 'APPROVED') notifyPlayers();
  res.json(toContentDto(updated));
});

// --- Suppression -------------------------------------------------------
contentsRouter.delete('/:id', async (req, res) => {
  const existing = await prisma.content.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Contenu introuvable' });
    return;
  }
  if (existing.status === 'APPROVED' && !canPublish(req.user!.role)) {
    res.status(403).json({ error: 'Seul un Validateur ou un Administrateur peut supprimer un contenu diffusé' });
    return;
  }
  await prisma.content.delete({ where: { id: existing.id } });
  if (existing.videoId) await removeVideoIfUnused(existing.videoId);
  await audit(req, 'DELETE', 'Content', existing.id, { kind: existing.kind, title: existing.title });
  if (existing.status === 'APPROVED') notifyPlayers();
  res.status(204).end();
});

// --- Validation / refus ------------------------------------------------
contentsRouter.post('/:id/approve', requireRole('ADMIN', 'VALIDATOR'), async (req, res) => {
  const existing = await prisma.content.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Contenu introuvable' });
    return;
  }
  const updated = await prisma.content.update({
    where: { id: existing.id },
    data: { status: 'APPROVED', validatedById: req.user!.id, validatedAt: new Date(), rejectionReason: null },
    include: contentInclude,
  });
  await audit(req, 'APPROVE', 'Content', updated.id, { kind: updated.kind, title: updated.title });
  notifyPlayers();
  res.json(toContentDto(updated));
});

contentsRouter.post('/:id/reject', requireRole('ADMIN', 'VALIDATOR'), async (req, res) => {
  const parsed = rejectSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Motif obligatoire', fields: fieldErrors(parsed.error) });
    return;
  }
  const existing = await prisma.content.findUnique({ where: { id: String(req.params.id) } });
  if (!existing) {
    res.status(404).json({ error: 'Contenu introuvable' });
    return;
  }
  const updated = await prisma.content.update({
    where: { id: existing.id },
    data: { status: 'REJECTED', rejectionReason: parsed.data.reason, validatedById: req.user!.id, validatedAt: new Date() },
    include: contentInclude,
  });
  await audit(req, 'REJECT', 'Content', updated.id, { kind: updated.kind, title: updated.title, reason: parsed.data.reason });
  if (existing.status === 'APPROVED') notifyPlayers();
  res.json(toContentDto(updated));
});
