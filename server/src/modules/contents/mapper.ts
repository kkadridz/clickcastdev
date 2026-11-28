/**
 * Conversion des contenus de la base vers les formats envoyés par l'API
 * (back-office : ContentDto ; écrans : PlayerContent).
 */
import { parseDetails } from '@baladna/shared';
import { config } from '../../config';
import type {
  Access,
  AdvanceMode,
  DisplayMode,
  AnnouncementType,
  CongratsCategory,
  ContentDto,
  ContentKind,
  ContentStatus,
  Language,
  Permission,
  PlayerContent,
  WelcomeLayout,
} from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';
import { targetOf } from '../access/targeting';

export const contentInclude = {
  persons: { orderBy: { sortOrder: 'asc' } },
  createdBy: { select: { id: true, name: true } },
  validatedBy: { select: { id: true, name: true } },
  video: { select: { id: true, status: true, thumbnailKey: true, durationSec: true } },
  document: { select: { id: true, status: true, pageCount: true, originalName: true, errorMessage: true } },
  areas: { select: { areaId: true } },
  zones: { select: { zoneId: true } },
  locations: { select: { locationId: true } },
  organizations: { select: { organizationId: true } },
  screenExclusions: { select: { screenId: true } },
} satisfies Prisma.ContentInclude;

export type ContentWithRelations = Prisma.ContentGetPayload<{ include: typeof contentInclude }>;
type ContentWithPersons = Prisma.ContentGetPayload<{ include: { persons: true } }> & {
  document?: { pageCount: number | null } | null;
};

/** Lien d'un média (absolu dans le cloud, quand l'interface est servie par une autre adresse). */
export const mediaUrl = (id: string | null) => (id ? `${config.publicApiUrl}/api/media/${id}` : null);
const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** Préfixe des privilèges selon le genre : "announcements", "videos" ou "documents". */
export const permPrefix = (kind: string) => (kind === 'VIDEO' ? 'videos' : kind === 'DOCUMENT' ? 'documents' : 'announcements');
export const perm = (kind: string, action: 'view' | 'edit' | 'delete' | 'approve' | 'publish') =>
  `${permPrefix(kind)}.${action}` as Permission;

export function toPlayerContent(c: ContentWithPersons): PlayerContent {
  return {
    id: c.id,
    kind: c.kind as ContentKind,
    type: c.type as AnnouncementType | null,
    title: c.title,
    body: c.body,
    language: c.language as Language,
    startAt: c.startAt.toISOString(),
    endAt: iso(c.endAt),
    durationSec: c.durationSec,
    priority: c.priority,
    imageUrl: mediaUrl(c.imageId),
    videoUrl: mediaUrl(c.videoId),
    muted: c.muted,
    eventAt: iso(c.eventAt),
    eventLocation: c.eventLocation,
    offFrom: iso(c.offFrom),
    offTo: iso(c.offTo),
    congratsCategory: c.congratsCategory as CongratsCategory | null,
    layout: c.type === 'NEW_JOINER' ? ((c.layout === 'PROFILE' ? 'PROFILE' : 'STANDARD') as WelcomeLayout) : null,
    persons: c.persons.map((p) => ({
      id: p.id,
      fullName: p.fullName,
      photoUrl: mediaUrl(p.photoId),
      jobTitle: p.jobTitle,
      newJobTitle: p.newJobTitle,
      department: p.department,
      arrivalDate: iso(p.arrivalDate),
      message: p.message,
    })),
    details: parseDetails(c.details),
    documentUrl: mediaUrl(c.documentId),
    pageCount: c.document?.pageCount ?? null,
    pageSec: c.pageSec,
    advanceMode: (c.advanceMode === 'MANUAL' ? 'MANUAL' : 'AUTO') as AdvanceMode,
    displayMode: (c.displayMode === 'EXCLUSIVE' ? 'EXCLUSIVE' : 'ROTATION') as DisplayMode,
  };
}

/** Ce que l'utilisateur peut faire sur ce contenu (calculé par le serveur, affiché par l'interface). */
export function contentRights(c: ContentWithRelations, access: Access) {
  const target = targetOf(c);
  const approve = access.canActOn(perm(c.kind, 'approve'), target);
  const publish = access.canActOn(perm(c.kind, 'publish'), target);
  return {
    edit: access.canActOn(perm(c.kind, 'edit'), target) || publish,
    // Un contenu diffusé ne peut être supprimé que par quelqu'un qui peut aussi valider ou publier.
    delete: access.canActOn(perm(c.kind, 'delete'), target) && (c.status !== 'APPROVED' || approve || publish),
    approve,
    publish,
    // Activer / désactiver l'affichage revient à publier ou retirer : réservé à qui peut valider ou publier.
    toggle: approve || publish,
  };
}

export function toContentDto(c: ContentWithRelations, access: Access): ContentDto {
  const base = toPlayerContent(c);
  const target = targetOf(c);
  return {
    ...base,
    ...target,
    imageId: c.imageId,
    videoId: c.videoId,
    video: c.video
      ? {
          status: c.video.status as NonNullable<ContentDto['video']>['status'],
          thumbnailUrl: c.video.thumbnailKey ? `${config.publicApiUrl}/api/media/${c.video.id}/thumbnail` : null,
          durationSec: c.video.durationSec,
        }
      : null,
    documentId: c.documentId,
    document: c.document
      ? {
          status: c.document.status as NonNullable<ContentDto['document']>['status'],
          pageCount: c.document.pageCount,
          originalName: c.document.originalName,
          errorMessage: c.document.errorMessage,
        }
      : null,
    persons: base.persons.map((p, i) => ({ ...p, photoId: c.persons[i]!.photoId })),
    status: c.status as ContentStatus,
    rejectionReason: c.rejectionReason,
    createdBy: c.createdBy,
    validatedBy: c.validatedBy,
    validatedAt: iso(c.validatedAt),
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    enabled: c.enabled,
    excludedScreenIds: c.screenExclusions.map((e) => e.screenId),
    can: contentRights(c, access),
  };
}
