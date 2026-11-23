/**
 * Conversion des annonces de la base vers les formats envoyés par l'API
 * (back-office : ContentDto ; écrans : PlayerContent).
 */
import type {
  AnnouncementType,
  CongratsCategory,
  ContentDto,
  ContentKind,
  ContentStatus,
  Language,
  PlayerContent,
} from '@baladna/shared';
import type { Prisma } from '../../generated/prisma/client';

export const contentInclude = {
  persons: { orderBy: { sortOrder: 'asc' } },
  video: { select: { id: true, status: true, thumbnailKey: true, durationSec: true } },
  zones: { select: { zoneId: true } },
  createdBy: { select: { id: true, name: true } },
  validatedBy: { select: { id: true, name: true } },
} satisfies Prisma.ContentInclude;

export type ContentWithRelations = Prisma.ContentGetPayload<{ include: typeof contentInclude }>;
type ContentWithPersons = Prisma.ContentGetPayload<{ include: { persons: true } }>;

export const mediaUrl = (id: string | null) => (id ? `/api/media/${id}` : null);
const iso = (d: Date | null) => (d ? d.toISOString() : null);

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
  };
}

export function toContentDto(c: ContentWithRelations): ContentDto {
  const base = toPlayerContent(c);
  return {
    ...base,
    imageId: c.imageId,
    videoId: c.videoId,
    video: c.video
      ? {
          status: c.video.status as NonNullable<ContentDto['video']>['status'],
          thumbnailUrl: c.video.thumbnailKey ? `/api/media/${c.video.id}/thumbnail` : null,
          durationSec: c.video.durationSec,
        }
      : null,
    persons: base.persons.map((p, i) => ({ ...p, photoId: c.persons[i]!.photoId })),
    status: c.status as ContentStatus,
    rejectionReason: c.rejectionReason,
    targetAll: c.targetAll,
    zoneIds: c.zones.map((z) => z.zoneId),
    createdBy: c.createdBy,
    validatedBy: c.validatedBy,
    validatedAt: iso(c.validatedAt),
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}
