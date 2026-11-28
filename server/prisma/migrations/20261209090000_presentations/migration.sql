-- Présentations (PDF / PowerPoint) : fichier, défilement des pages, nombre de pages.

-- AlterTable
ALTER TABLE "MediaFile" ADD COLUMN "pageCount" INTEGER;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Content" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "type" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "language" TEXT NOT NULL DEFAULT 'fr',
    "startAt" DATETIME NOT NULL,
    "endAt" DATETIME,
    "durationSec" INTEGER NOT NULL DEFAULT 10,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "targetMode" TEXT NOT NULL DEFAULT 'ENTITY',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "rejectionReason" TEXT,
    "createdById" TEXT NOT NULL,
    "validatedById" TEXT,
    "validatedAt" DATETIME,
    "imageId" TEXT,
    "videoId" TEXT,
    "muted" BOOLEAN NOT NULL DEFAULT true,
    "documentId" TEXT,
    "advanceMode" TEXT NOT NULL DEFAULT 'AUTO',
    "pageSec" INTEGER NOT NULL DEFAULT 10,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "eventAt" DATETIME,
    "eventLocation" TEXT,
    "offFrom" DATETIME,
    "offTo" DATETIME,
    "congratsCategory" TEXT,
    "layout" TEXT,
    "details" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Content_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Content_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Content_validatedById_fkey" FOREIGN KEY ("validatedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Content_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "MediaFile" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Content_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "MediaFile" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Content_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "MediaFile" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Content" ("body", "congratsCategory", "createdAt", "createdById", "details", "durationSec", "enabled", "endAt", "eventAt", "eventLocation", "id", "imageId", "kind", "language", "layout", "muted", "offFrom", "offTo", "organizationId", "priority", "rejectionReason", "startAt", "status", "targetMode", "title", "type", "updatedAt", "validatedAt", "validatedById", "videoId") SELECT "body", "congratsCategory", "createdAt", "createdById", "details", "durationSec", "enabled", "endAt", "eventAt", "eventLocation", "id", "imageId", "kind", "language", "layout", "muted", "offFrom", "offTo", "organizationId", "priority", "rejectionReason", "startAt", "status", "targetMode", "title", "type", "updatedAt", "validatedAt", "validatedById", "videoId" FROM "Content";
DROP TABLE "Content";
ALTER TABLE "new_Content" RENAME TO "Content";
CREATE INDEX "Content_organizationId_status_startAt_endAt_idx" ON "Content"("organizationId", "status", "startAt", "endAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;


-- Privilèges « Présentations » : chaque rôle reçoit l'équivalent de ses privilèges « Vidéos ».
INSERT OR IGNORE INTO "RolePermission" ("roleId", "permission")
  SELECT DISTINCT "roleId", 'documents.' || substr("permission", 8) FROM "RolePermission"
  WHERE "permission" IN ('videos.view', 'videos.edit', 'videos.delete', 'videos.approve', 'videos.publish');
