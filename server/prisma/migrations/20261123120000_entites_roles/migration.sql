-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "country" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Africa/Algiers',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'GLOBAL',
    "organizationId" TEXT,
    "locked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Role_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permission" TEXT NOT NULL,

    PRIMARY KEY ("roleId", "permission"),
    CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "RoleAssignment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "organizationId" TEXT,
    "allZones" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RoleAssignment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RoleAssignment_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "RoleAssignment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AssignmentZone" (
    "assignmentId" TEXT NOT NULL,
    "zoneId" TEXT NOT NULL,

    PRIMARY KEY ("assignmentId", "zoneId"),
    CONSTRAINT "AssignmentZone_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "RoleAssignment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AssignmentZone_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ContentOrganization" (
    "contentId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,

    PRIMARY KEY ("contentId", "organizationId"),
    CONSTRAINT "ContentOrganization_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ContentOrganization_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TickerOrganization" (
    "tickerMessageId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,

    PRIMARY KEY ("tickerMessageId", "organizationId"),
    CONSTRAINT "TickerOrganization_tickerMessageId_fkey" FOREIGN KEY ("tickerMessageId") REFERENCES "TickerMessage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TickerOrganization_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AlertZone" (
    "alertId" TEXT NOT NULL,
    "zoneId" TEXT NOT NULL,

    PRIMARY KEY ("alertId", "zoneId"),
    CONSTRAINT "AlertZone_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "EmergencyAlert" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AlertZone_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- =====================================================================
-- Reprise des données existantes (ajouté à la main) :
--  - deux entités : Baladna El Djazair (toutes les données actuelles) et Baladna Qatar (vide) ;
--  - rôles système (leurs privilèges sont complétés au démarrage du serveur) ;
--  - anciens rôles : Administrateur → Super Admin (toutes entités),
--    Validateur → Publisher (El Djazair), Éditeur RH → Editor (El Djazair).
-- =====================================================================
INSERT INTO "Organization" ("id", "code", "name", "country", "timezone", "active", "createdAt", "updatedAt") VALUES
  ('org_dz', 'DZ', 'Baladna El Djazair', 'Algérie', 'Africa/Algiers', true, strftime('%Y-%m-%dT%H:%M:%f+00:00','now'), strftime('%Y-%m-%dT%H:%M:%f+00:00','now')),
  ('org_qa', 'QA', 'Baladna Qatar', 'Qatar', 'Asia/Qatar', true, strftime('%Y-%m-%dT%H:%M:%f+00:00','now'), strftime('%Y-%m-%dT%H:%M:%f+00:00','now'));
INSERT INTO "Role" ("id", "key", "name", "scope", "locked", "createdAt", "updatedAt") VALUES
  ('role_super_admin', 'SUPER_ADMIN', 'Super Admin', 'GLOBAL', true, strftime('%Y-%m-%dT%H:%M:%f+00:00','now'), strftime('%Y-%m-%dT%H:%M:%f+00:00','now')),
  ('role_admin', 'ADMIN', 'Admin', 'GLOBAL', false, strftime('%Y-%m-%dT%H:%M:%f+00:00','now'), strftime('%Y-%m-%dT%H:%M:%f+00:00','now')),
  ('role_publisher', 'PUBLISHER', 'Publisher', 'GLOBAL', false, strftime('%Y-%m-%dT%H:%M:%f+00:00','now'), strftime('%Y-%m-%dT%H:%M:%f+00:00','now')),
  ('role_editor', 'EDITOR', 'Editor', 'GLOBAL', false, strftime('%Y-%m-%dT%H:%M:%f+00:00','now'), strftime('%Y-%m-%dT%H:%M:%f+00:00','now')),
  ('role_viewer', 'VIEWER', 'Viewer', 'GLOBAL', false, strftime('%Y-%m-%dT%H:%M:%f+00:00','now'), strftime('%Y-%m-%dT%H:%M:%f+00:00','now')),
  ('role_device_manager', 'DEVICE_MANAGER', 'Device Manager', 'GLOBAL', false, strftime('%Y-%m-%dT%H:%M:%f+00:00','now'), strftime('%Y-%m-%dT%H:%M:%f+00:00','now'));
INSERT INTO "RoleAssignment" ("id", "userId", "roleId", "organizationId", "allZones", "createdAt")
  SELECT 'asg_' || "id", "id",
         CASE "role" WHEN 'ADMIN' THEN 'role_super_admin' WHEN 'VALIDATOR' THEN 'role_publisher' ELSE 'role_editor' END,
         CASE "role" WHEN 'ADMIN' THEN NULL ELSE 'org_dz' END,
         true, strftime('%Y-%m-%dT%H:%M:%f+00:00','now')
  FROM "User";

-- RedefineTablesPRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AuditLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "organizationId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "details" TEXT,
    "ipAddress" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_AuditLog" ("action", "createdAt", "details", "entityId", "entityType", "id", "ipAddress", "userId", "organizationId") SELECT "action", "createdAt", "details", "entityId", "entityType", "id", "ipAddress", "userId", 'org_dz' FROM "AuditLog";
DROP TABLE "AuditLog";
ALTER TABLE "new_AuditLog" RENAME TO "AuditLog";
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");
CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");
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
    "eventAt" DATETIME,
    "eventLocation" TEXT,
    "offFrom" DATETIME,
    "offTo" DATETIME,
    "congratsCategory" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Content_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Content_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Content_validatedById_fkey" FOREIGN KEY ("validatedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Content_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "MediaFile" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Content_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "MediaFile" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Content" ("body", "congratsCategory", "createdAt", "createdById", "durationSec", "endAt", "eventAt", "eventLocation", "id", "imageId", "kind", "language", "muted", "offFrom", "offTo", "priority", "rejectionReason", "startAt", "status", "title", "type", "updatedAt", "validatedAt", "validatedById", "videoId", "organizationId", "targetMode") SELECT "body", "congratsCategory", "createdAt", "createdById", "durationSec", "endAt", "eventAt", "eventLocation", "id", "imageId", "kind", "language", "muted", "offFrom", "offTo", "priority", "rejectionReason", "startAt", "status", "title", "type", "updatedAt", "validatedAt", "validatedById", "videoId", 'org_dz', CASE WHEN "targetAll" THEN 'ENTITY' ELSE 'ZONES' END FROM "Content";
DROP TABLE "Content";
ALTER TABLE "new_Content" RENAME TO "Content";
CREATE INDEX "Content_organizationId_status_startAt_endAt_idx" ON "Content"("organizationId", "status", "startAt", "endAt");
CREATE TABLE "new_EmergencyAlert" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'SAFETY',
    "activatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activatedById" TEXT,
    "clearedAt" DATETIME,
    "clearedById" TEXT,
    CONSTRAINT "EmergencyAlert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EmergencyAlert_activatedById_fkey" FOREIGN KEY ("activatedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "EmergencyAlert_clearedById_fkey" FOREIGN KEY ("clearedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_EmergencyAlert" ("activatedAt", "activatedById", "clearedAt", "clearedById", "id", "level", "message", "title", "organizationId") SELECT "activatedAt", "activatedById", "clearedAt", "clearedById", "id", "level", "message", "title", 'org_dz' FROM "EmergencyAlert";
DROP TABLE "EmergencyAlert";
ALTER TABLE "new_EmergencyAlert" RENAME TO "EmergencyAlert";
CREATE INDEX "EmergencyAlert_organizationId_clearedAt_idx" ON "EmergencyAlert"("organizationId", "clearedAt");
CREATE TABLE "new_SafetyCounter" (
    "organizationId" TEXT NOT NULL PRIMARY KEY,
    "lastAccidentAt" DATETIME NOT NULL,
    "recordDays" INTEGER NOT NULL DEFAULT 0,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SafetyCounter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SafetyCounter" ("lastAccidentAt", "recordDays", "updatedAt", "visible", "organizationId") SELECT "lastAccidentAt", "recordDays", "updatedAt", "visible", 'org_dz' FROM "SafetyCounter";
DROP TABLE "SafetyCounter";
ALTER TABLE "new_SafetyCounter" RENAME TO "SafetyCounter";
CREATE TABLE "new_Screen" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT,
    "name" TEXT NOT NULL,
    "location" TEXT,
    "zoneId" TEXT,
    "pairingCode" TEXT,
    "pairingExpiresAt" DATETIME,
    "tokenHash" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "lastSeenAt" DATETIME,
    "appVersion" TEXT,
    "ipAddress" TEXT,
    "resolution" TEXT,
    "sleepScheduleId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Screen_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Screen_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Screen_sleepScheduleId_fkey" FOREIGN KEY ("sleepScheduleId") REFERENCES "SleepSchedule" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Screen" ("appVersion", "createdAt", "id", "ipAddress", "lastSeenAt", "location", "name", "pairingCode", "pairingExpiresAt", "resolution", "sleepScheduleId", "status", "tokenHash", "updatedAt", "zoneId", "organizationId") SELECT "appVersion", "createdAt", "id", "ipAddress", "lastSeenAt", "location", "name", "pairingCode", "pairingExpiresAt", "resolution", "sleepScheduleId", "status", "tokenHash", "updatedAt", "zoneId", CASE WHEN "status" = 'PENDING' THEN NULL ELSE 'org_dz' END FROM "Screen";
DROP TABLE "Screen";
ALTER TABLE "new_Screen" RENAME TO "Screen";
CREATE UNIQUE INDEX "Screen_pairingCode_key" ON "Screen"("pairingCode");
CREATE UNIQUE INDEX "Screen_tokenHash_key" ON "Screen"("tokenHash");
CREATE TABLE "new_SleepSchedule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SleepSchedule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SleepSchedule" ("createdAt", "id", "name", "updatedAt", "organizationId") SELECT "createdAt", "id", "name", "updatedAt", 'org_dz' FROM "SleepSchedule";
DROP TABLE "SleepSchedule";
ALTER TABLE "new_SleepSchedule" RENAME TO "SleepSchedule";
CREATE UNIQUE INDEX "SleepSchedule_organizationId_name_key" ON "SleepSchedule"("organizationId", "name");
CREATE TABLE "new_TickerMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'fr',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "startAt" DATETIME,
    "endAt" DATETIME,
    "targetMode" TEXT NOT NULL DEFAULT 'ENTITY',
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "TickerMessage_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TickerMessage_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_TickerMessage" ("active", "createdAt", "createdById", "endAt", "id", "language", "sortOrder", "startAt", "text", "updatedAt", "organizationId", "targetMode") SELECT "active", "createdAt", "createdById", "endAt", "id", "language", "sortOrder", "startAt", "text", "updatedAt", 'org_dz', CASE WHEN "targetAll" THEN 'ENTITY' ELSE 'ZONES' END FROM "TickerMessage";
DROP TABLE "TickerMessage";
ALTER TABLE "new_TickerMessage" RENAME TO "TickerMessage";
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" DATETIME,
    "lastLoginAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_User" ("active", "createdAt", "email", "failedLoginCount", "id", "lastLoginAt", "lockedUntil", "name", "passwordHash", "updatedAt") SELECT "active", "createdAt", "email", "failedLoginCount", "id", "lastLoginAt", "lockedUntil", "name", "passwordHash", "updatedAt" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE TABLE "new_Zone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sleepScheduleId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Zone_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Zone_sleepScheduleId_fkey" FOREIGN KEY ("sleepScheduleId") REFERENCES "SleepSchedule" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Zone" ("createdAt", "description", "id", "name", "sleepScheduleId", "updatedAt", "organizationId") SELECT "createdAt", "description", "id", "name", "sleepScheduleId", "updatedAt", 'org_dz' FROM "Zone";
DROP TABLE "Zone";
ALTER TABLE "new_Zone" RENAME TO "Zone";
CREATE UNIQUE INDEX "Zone_organizationId_name_key" ON "Zone"("organizationId", "name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Organization_code_key" ON "Organization"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_name_key" ON "Organization"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Role_key_key" ON "Role"("key");

-- CreateIndex
CREATE INDEX "RoleAssignment_userId_idx" ON "RoleAssignment"("userId");
