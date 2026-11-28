/**
 * Gestion des éléments de la rotation : annonces ET vidéos (back-office).
 * Toutes les routes travaillent dans l'entité courante (en-tête X-Organization-Id).
 *
 *  GET    /api/contents?kind=ANNOUNCEMENT|VIDEO|DOCUMENT   liste (contenus de l'entité + messages de groupe qui la visent)
 *  GET    /api/contents/stats                     contenus en attente que l'utilisateur peut valider
 *  GET    /api/contents/:id                       détail
 *  POST   /api/contents                           création (annonce, ou vidéo si kind = "VIDEO")
 *  PUT    /api/contents/:id                       modification
 *  DELETE /api/contents/:id                       suppression
 *  POST   /api/contents/:id/approve               validation
 *  POST   /api/contents/:id/reject                refus avec motif
 *  POST   /api/contents/bulk-enabled              activer / désactiver l'affichage de plusieurs contenus
 *
 * Droits (voir shared/src/permissions.ts) : chaque action exige le privilège
 * correspondant (ex. announcements.approve) sur TOUTES les zones visées par
 * le contenu. Un utilisateur limité à certaines zones ne peut donc ni cibler
 * toute l'entité, ni valider un contenu qui déborde de ses zones.
 *
 * Circuit de validation :
 *  - DRAFT (brouillon) et PENDING (en attente) ne sont pas diffusés ;
 *  - seuls les contenus APPROVED passent sur les écrans ;
 *  - sans le privilège « publier sans validation », on soumet à validation.
 *    Modifier un contenu déjà validé sans ce privilège le remet en attente.
 */
import { Router, type Request, type Response } from 'express';
import {
  announcementInputSchema,
  documentInputSchema,
  bulkEnabledSchema,
  CONTENT_KINDS,
  DETAIL_KEYS,
  EVENT_AT_TYPES,
  EVENT_LOCATION_TYPES,
  PERSON_TYPES,
  pickDetails,
  fieldErrors,
  rejectSchema,
  videoInputSchema,
  type AnnouncementData,
  type BulkEnabledResult,
  type ContentKind,
  type ContentStatsDto,
  type DocumentData,
  type SaveAction,
  type Target,
  type VideoData,
} from '@baladna/shared';
import { pendingAlertsCount } from '../alerts/routes';
import { newSuggestionsCount } from '../suggestions/routes';
import { offlineScreensCount } from '../screens/routes';
import { pendingNominationsCount } from '../nominations/routes';
import { prisma } from '../../db';
import { notifyPlayers } from '../../realtime';
import { storage } from '../../storage';
import { forbidden, requireOrg } from '../access/access';
import { normalizeTarget, targetOf, targetProblem, targetRows, visibleInOrg } from '../access/targeting';
import { audit } from '../audit/audit';
import { requireAuth } from '../auth/session';
import { contentInclude, contentRights, perm, toContentDto, type ContentWithRelations } from './mapper';

export const contentsRouter = Router();
contentsRouter.use(requireAuth, requireOrg);

const toDate = (v: string | null) => (v ? new Date(v) : null);

type Parsed =
  | { kind: 'ANNOUNCEMENT'; data: AnnouncementData }
  | { kind: 'VIDEO'; data: VideoData }
  | { kind: 'DOCUMENT'; data: DocumentData };

/** Lit et valide le formulaire reçu (annonce, vidéo ou présentation selon "kind"). */
function parseBody(req: Request, res: Response): Parsed | null {
  const kind = (req.body as { kind?: unknown } | undefined)?.kind;
  const parsed =
    kind === 'VIDEO'
      ? videoInputSchema.safeParse(req.body)
      : kind === 'DOCUMENT'
        ? documentInputSchema.safeParse(req.body)
        : announcementInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Certains champs sont à corriger', fields: fieldErrors(parsed.error) });
    return null;
  }
  if (kind === 'VIDEO') return { kind: 'VIDEO', data: parsed.data as VideoData };
  if (kind === 'DOCUMENT') return { kind: 'DOCUMENT', data: parsed.data as DocumentData };
  return { kind: 'ANNOUNCEMENT', data: parsed.data as AnnouncementData };
}

/** Champs propres aux annonces, vides pour les vidéos et les présentations. */
const NO_ANNOUNCEMENT_FIELDS = {
  type: null,
  body: '',
  imageId: null,
  eventAt: null,
  eventLocation: null,
  offFrom: null,
  offTo: null,
  congratsCategory: null,
  layout: null,
  details: null,
};

/** Champs de la table Content à partir des données validées. */
async function contentFields(p: Parsed) {
  if (p.kind === 'DOCUMENT') {
    const d = p.data;
    const media = await prisma.mediaFile.findUnique({ where: { id: d.documentId } });
    return {
      ...NO_ANNOUNCEMENT_FIELDS,
      kind: 'DOCUMENT',
      language: d.language,
      title: d.title,
      videoId: null,
      documentId: d.documentId,
      advanceMode: d.advanceMode,
      displayMode: d.displayMode,
      pageSec: d.pageSec,
      muted: true,
      startAt: new Date(d.startAt),
      endAt: toDate(d.endAt),
      // Durée à l'écran = pages × délai (recalculée à la fin de la conversion si besoin).
      durationSec: (media?.pageCount ?? 1) * d.pageSec,
      priority: d.priority,
    };
  }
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
      documentId: null,
      muted: d.muted,
      startAt: new Date(d.startAt),
      endAt: toDate(d.endAt),
      // Durée réelle de la vidéo (mise à jour à la fin de la compression si besoin).
      durationSec: media?.durationSec ? Math.ceil(media.durationSec) : 30,
      priority: d.priority,
      eventAt: null,
      eventLocation: null,
      offFrom: null,
      offTo: null,
      congratsCategory: null,
      layout: null,
      details: null,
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
    documentId: null,
    startAt: new Date(d.startAt),
    endAt: toDate(d.endAt),
    durationSec: d.durationSec,
    priority: d.priority,
    eventAt: EVENT_AT_TYPES.includes(d.type) ? toDate(d.eventAt) : null,
    eventLocation: EVENT_LOCATION_TYPES.includes(d.type) ? d.eventLocation : null,
    offFrom: d.type === 'DAY_OFF' ? toDate(d.offFrom) : null,
    offTo: d.type === 'DAY_OFF' ? toDate(d.offTo ?? d.offFrom) : null,
    congratsCategory: d.type === 'CONGRATS' ? d.congratsCategory : null,
    layout: d.type === 'NEW_JOINER' ? (d.layout ?? 'STANDARD') : null,
    // Seuls les champs utiles au type sont gardés.
    details: DETAIL_KEYS[d.type].length ? JSON.stringify(pickDetails(d.type, d.details)) : null,
  };
}

/** Personnes de l'annonce (seulement pour les types qui en ont). */
function personRows(p: Parsed) {
  if (p.kind !== 'ANNOUNCEMENT') return [];
  const d = p.data;
  if (!PERSON_TYPES.includes(d.type)) return [];
  return d.persons.map((person, i) => ({
    fullName: person.fullName,
    photoId: person.photoId,
    jobTitle: person.jobTitle,
    newJobTitle: d.type === 'PROMOTION' ? person.newJobTitle : null,
    department: person.department,
    arrivalDate: d.type === 'NEW_JOINER' ? toDate(person.arrivalDate) : null,
    message: d.type === 'NEW_JOINER' || d.type === 'PROMOTION' ? person.message : null,
    sortOrder: i,
  }));
}

/** Message d'erreur si un média cité n'existe pas (ou plus), sinon null. */
async function mediaProblem(p: Parsed): Promise<string | null> {
  if (p.kind === 'DOCUMENT') {
    const doc = await prisma.mediaFile.findUnique({ where: { id: p.data.documentId } });
    if (!doc || doc.kind !== 'DOCUMENT') return 'Fichier introuvable : renvoyez-le';
    if (doc.status === 'FAILED') return doc.errorMessage ?? 'La conversion de ce fichier a échoué : renvoyez-le';
    return null; // PROCESSING accepté : diffusée automatiquement une fois prête
  }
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

/**
 * Vérifications communes à la création et à la modification : formulaire,
 * droits sur le ciblage demandé, médias. Renvoie null (réponse déjà envoyée) en cas de refus.
 */
async function prepare(req: Request, res: Response, ownerOrgId: string) {
  const parsed = parseBody(req, res);
  if (!parsed) return null;
  const access = req.access!;
  const target = normalizeTarget(ownerOrgId, parsed.data);
  const action = parsed.data.action;

  if (action === 'PUBLISH' && !access.canActOn(perm(parsed.kind, 'publish'), target)) {
    forbidden(res, 'Votre rôle ne permet pas de publier directement sur ces écrans : soumettez à validation');
    return null;
  }
  if (action !== 'PUBLISH' && !access.canActOn(perm(parsed.kind, 'edit'), target) && !access.canActOn(perm(parsed.kind, 'publish'), target)) {
    forbidden(res, target.targetMode === 'GROUP' ? 'Vous n’avez pas les droits sur toutes les entités choisies' : 'Vous n’avez pas les droits sur les écrans choisis');
    return null;
  }
  const problem = (await targetProblem(target)) ?? (await mediaProblem(parsed));
  if (problem) {
    res.status(400).json({ error: problem });
    return null;
  }
  const status =
    action === 'PUBLISH'
      ? { status: 'APPROVED', validatedById: req.user!.id, validatedAt: new Date(), rejectionReason: null }
      : { status: action === 'SUBMIT' ? 'PENDING' : 'DRAFT', validatedById: null, validatedAt: null, rejectionReason: null };
  return { parsed, target, status, fields: await contentFields(parsed) };
}

const auditAction = (action: SaveAction, fallback: string) => (action === 'PUBLISH' ? 'PUBLISH' : action === 'SUBMIT' ? 'SUBMIT' : fallback);

/** Supprime une vidéo ou une présentation (fichiers + fiche) si plus aucun contenu ne l'utilise. */
async function removeMediaIfUnused(mediaId: string) {
  if ((await prisma.content.count({ where: { OR: [{ videoId: mediaId }, { documentId: mediaId }] } })) > 0) return;
  const media = await prisma.mediaFile.findUnique({ where: { id: mediaId } });
  if (!media) return;
  await storage.remove(media.storageKey);
  if (media.thumbnailKey) await storage.remove(media.thumbnailKey);
  await prisma.mediaFile.delete({ where: { id: mediaId } });
}

/** Charge un contenu visible dans l'entité courante (sinon répond 404). */
async function loadVisible(req: Request, res: Response): Promise<ContentWithRelations | null> {
  const item = await prisma.content.findFirst({
    where: { id: String(req.params.id), ...visibleInOrg(req.orgId!) },
    include: contentInclude,
  });
  if (!item || !req.access!.canSee(perm(item.kind, 'view'), req.orgId!, targetOf(item))) {
    res.status(404).json({ error: 'Contenu introuvable' });
    return null;
  }
  return item;
}

// --- Liste -------------------------------------------------------------
contentsRouter.get('/', async (req, res) => {
  const kind = CONTENT_KINDS.includes(req.query.kind as ContentKind) ? (req.query.kind as ContentKind) : 'ANNOUNCEMENT';
  const access = req.access!;
  if (!access.can(perm(kind, 'view'), req.orgId!)) return forbidden(res);
  const items = await prisma.content.findMany({
    where: { kind, ...visibleInOrg(req.orgId!) },
    include: contentInclude,
    orderBy: [{ updatedAt: 'desc' }],
  });
  res.json(items.filter((c) => access.canSee(perm(kind, 'view'), req.orgId!, targetOf(c))).map((c) => toContentDto(c, access)));
});

// --- Compteurs pour le menu : contenus en attente que l'utilisateur peut valider ---
// Placée avant "/:id" pour ne pas être confondue avec un identifiant.
contentsRouter.get('/stats', async (req, res) => {
  const pending = await prisma.content.findMany({
    where: { status: 'PENDING', organizationId: req.orgId! },
    include: contentInclude,
  });
  const approvable = pending.filter((c) => contentRights(c, req.access!).approve);
  const body: ContentStatsDto = {
    pendingAnnouncements: approvable.filter((c) => c.kind === 'ANNOUNCEMENT').length,
    pendingVideos: approvable.filter((c) => c.kind === 'VIDEO').length,
    pendingDocuments: approvable.filter((c) => c.kind === 'DOCUMENT').length,
    pendingAlerts: await pendingAlertsCount(req),
    suggestions: await newSuggestionsCount(req),
    offlineScreens: await offlineScreensCount(req),
    pendingNominations: await pendingNominationsCount(req),
  };
  res.json(body);
});

// --- Détail ------------------------------------------------------------
contentsRouter.get('/:id', async (req, res) => {
  const item = await loadVisible(req, res);
  if (item) res.json(toContentDto(item, req.access!));
});

// --- Création (dans l'entité courante) --------------------------------------
contentsRouter.post('/', async (req, res) => {
  const prepared = await prepare(req, res, req.orgId!);
  if (!prepared) return;
  const { parsed, target, status, fields } = prepared;

  const created = await prisma.content.create({
    data: {
      ...fields,
      ...status,
      organizationId: target.organizationId,
      targetMode: target.targetMode,
      createdById: req.user!.id,
      persons: { create: personRows(parsed) },
      ...targetRows(target),
    },
    include: contentInclude,
  });
  await audit(req, auditAction(parsed.data.action, 'CREATE'), 'Content', created.id, {
    kind: created.kind,
    title: created.title,
    ...(target.targetMode === 'GROUP' && { group: target.organizationIds.length + 1 }),
  });
  if (created.status === 'APPROVED') notifyPlayers();
  res.status(201).json(toContentDto(created, req.access!));
});

// --- Modification ------------------------------------------------------
contentsRouter.put('/:id', async (req, res) => {
  const existing = await loadVisible(req, res);
  if (!existing) return;
  // Il faut les droits sur le contenu tel qu'il est ET sur le nouveau ciblage.
  if (!contentRights(existing, req.access!).edit) return forbidden(res);
  const prepared = await prepare(req, res, existing.organizationId);
  if (!prepared) return;
  const { parsed, target, status, fields } = prepared;
  if (fields.kind !== existing.kind) {
    res.status(400).json({ error: 'Impossible de changer le genre d’un contenu (annonce, vidéo, présentation)' });
    return;
  }

  // On remplace les personnes et le ciblage en une seule transaction.
  const [, , , updated] = await prisma.$transaction([
    prisma.contentPerson.deleteMany({ where: { contentId: existing.id } }),
    prisma.contentZone.deleteMany({ where: { contentId: existing.id } }),
    prisma.contentOrganization.deleteMany({ where: { contentId: existing.id } }),
    prisma.content.update({
      where: { id: existing.id },
      data: { ...fields, ...status, targetMode: target.targetMode, persons: { create: personRows(parsed) }, ...targetRows(target) },
      include: contentInclude,
    }),
  ]);
  await audit(
    req,
    auditAction(parsed.data.action, 'UPDATE'),
    'Content',
    updated.id,
    { kind: updated.kind, title: updated.title, from: existing.status, to: updated.status },
    undefined,
    existing.organizationId,
  );
  // Vidéo remplacée : l'ancien fichier est supprimé s'il ne sert plus.
  if (existing.videoId && existing.videoId !== updated.videoId) await removeMediaIfUnused(existing.videoId);
  if (existing.documentId && existing.documentId !== updated.documentId) await removeMediaIfUnused(existing.documentId);
  if (existing.status === 'APPROVED' || updated.status === 'APPROVED') notifyPlayers();
  res.json(toContentDto(updated, req.access!));
});

// --- Suppression -------------------------------------------------------
contentsRouter.delete('/:id', async (req, res) => {
  const existing = await loadVisible(req, res);
  if (!existing) return;
  if (!contentRights(existing, req.access!).delete) {
    return forbidden(res, existing.status === 'APPROVED' ? 'Un contenu diffusé ne peut être supprimé que par une personne qui peut le valider' : undefined);
  }
  await prisma.content.delete({ where: { id: existing.id } });
  if (existing.videoId) await removeMediaIfUnused(existing.videoId);
  if (existing.documentId) await removeMediaIfUnused(existing.documentId);
  await audit(req, 'DELETE', 'Content', existing.id, { kind: existing.kind, title: existing.title }, undefined, existing.organizationId);
  if (existing.status === 'APPROVED') notifyPlayers();
  res.status(204).end();
});

// --- Validation / refus ------------------------------------------------
async function review(req: Request, res: Response, approve: boolean) {
  let reason: string | null = null;
  if (!approve) {
    const parsed = rejectSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Motif obligatoire', fields: fieldErrors(parsed.error) });
      return;
    }
    reason = parsed.data.reason;
  }
  const existing = await loadVisible(req, res);
  if (!existing) return;
  const target: Target = targetOf(existing);
  if (!req.access!.canActOn(perm(existing.kind, 'approve'), target)) {
    return forbidden(res, 'Vous ne pouvez pas valider ce contenu (zones ou entités hors de votre périmètre)');
  }
  const updated = await prisma.content.update({
    where: { id: existing.id },
    data: approve
      ? { status: 'APPROVED', validatedById: req.user!.id, validatedAt: new Date(), rejectionReason: null }
      : { status: 'REJECTED', rejectionReason: reason, validatedById: req.user!.id, validatedAt: new Date() },
    include: contentInclude,
  });
  await audit(
    req,
    approve ? 'APPROVE' : 'REJECT',
    'Content',
    updated.id,
    { kind: updated.kind, title: updated.title, ...(reason && { reason }) },
    undefined,
    existing.organizationId,
  );
  if (approve || existing.status === 'APPROVED') notifyPlayers();
  res.json(toContentDto(updated, req.access!));
}

// --- Activer / désactiver l'affichage (un ou plusieurs contenus) -------------------
// Le contenu reste tel quel (validation comprise) : il est seulement retiré des écrans ou remis.
contentsRouter.post('/bulk-enabled', async (req, res) => {
  const parsed = bulkEnabledSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Sélection invalide', fields: fieldErrors(parsed.error) });
    return;
  }
  const { ids, enabled } = parsed.data;
  const items = await prisma.content.findMany({ where: { id: { in: ids }, ...visibleInOrg(req.orgId!) }, include: contentInclude });
  const allowed = items.filter((c) => req.access!.canSee(perm(c.kind, 'view'), req.orgId!, targetOf(c)) && contentRights(c, req.access!).toggle);
  const changed = allowed.filter((c) => c.enabled !== enabled);
  if (changed.length) {
    await prisma.content.updateMany({ where: { id: { in: changed.map((c) => c.id) } }, data: { enabled } });
    for (const c of changed) {
      await audit(req, enabled ? 'ACTIVATE' : 'DEACTIVATE', 'Content', c.id, { kind: c.kind, title: c.title }, undefined, c.organizationId);
    }
    if (changed.some((c) => c.status === 'APPROVED')) notifyPlayers();
  }
  const body: BulkEnabledResult = { updated: allowed.length, skipped: ids.length - allowed.length };
  res.json(body);
});

contentsRouter.post('/:id/approve', (req, res) => review(req, res, true));
contentsRouter.post('/:id/reject', (req, res) => review(req, res, false));
