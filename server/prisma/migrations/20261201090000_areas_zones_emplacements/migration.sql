-- Lieux à trois niveaux : Entité → Area → Zone → Emplacement exact ; ciblage à chaque niveau.
-- CreateTable
CREATE TABLE "ContentArea" (
    "contentId" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,

    PRIMARY KEY ("contentId", "areaId"),
    CONSTRAINT "ContentArea_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ContentArea_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ContentLocation" (
    "contentId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,

    PRIMARY KEY ("contentId", "locationId"),
    CONSTRAINT "ContentLocation_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ContentLocation_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "ExactLocation" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TickerArea" (
    "tickerMessageId" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,

    PRIMARY KEY ("tickerMessageId", "areaId"),
    CONSTRAINT "TickerArea_tickerMessageId_fkey" FOREIGN KEY ("tickerMessageId") REFERENCES "TickerMessage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TickerArea_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TickerLocation" (
    "tickerMessageId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,

    PRIMARY KEY ("tickerMessageId", "locationId"),
    CONSTRAINT "TickerLocation_tickerMessageId_fkey" FOREIGN KEY ("tickerMessageId") REFERENCES "TickerMessage" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TickerLocation_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "ExactLocation" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AlertArea" (
    "alertId" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,

    PRIMARY KEY ("alertId", "areaId"),
    CONSTRAINT "AlertArea_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "EmergencyAlert" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AlertArea_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AlertLocation" (
    "alertId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,

    PRIMARY KEY ("alertId", "locationId"),
    CONSTRAINT "AlertLocation_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "EmergencyAlert" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AlertLocation_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "ExactLocation" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Area" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Area_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExactLocation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "zoneId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExactLocation_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "Zone" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Données existantes : une area « Site principal » par entité, qui reçoit toutes ses zones.
INSERT INTO "Area" ("id", "organizationId", "name", "description", "createdAt", "updatedAt")
  SELECT 'area_' || "id", "id", 'Site principal', 'Area créée automatiquement : renommez-la ou répartissez vos zones', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM "Organization";

-- L'ancien texte « Emplacement » des écrans devient un emplacement exact de leur zone.
INSERT INTO "ExactLocation" ("id", "zoneId", "name", "createdAt", "updatedAt")
  SELECT 'loc_' || lower(hex(randomblob(8))), "zoneId", "name", CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM (SELECT DISTINCT "zoneId", trim("location") AS "name" FROM "Screen"
        WHERE "zoneId" IS NOT NULL AND "location" IS NOT NULL AND trim("location") <> '');

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Screen" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT,
    "name" TEXT NOT NULL,
    "zoneId" TEXT,
    "locationId" TEXT,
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
    CONSTRAINT "Screen_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "ExactLocation" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Screen_sleepScheduleId_fkey" FOREIGN KEY ("sleepScheduleId") REFERENCES "SleepSchedule" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Screen" ("appVersion", "createdAt", "id", "ipAddress", "lastSeenAt", "name", "organizationId", "pairingCode", "pairingExpiresAt", "resolution", "sleepScheduleId", "status", "tokenHash", "updatedAt", "zoneId", "locationId") SELECT "appVersion", "createdAt", "id", "ipAddress", "lastSeenAt", "name", "organizationId", "pairingCode", "pairingExpiresAt", "resolution", "sleepScheduleId", "status", "tokenHash", "updatedAt", "zoneId",
  (SELECT l."id" FROM "ExactLocation" l WHERE l."zoneId" = "Screen"."zoneId" AND l."name" = trim("Screen"."location")) FROM "Screen";
DROP TABLE "Screen";
ALTER TABLE "new_Screen" RENAME TO "Screen";
CREATE UNIQUE INDEX "Screen_pairingCode_key" ON "Screen"("pairingCode");
CREATE UNIQUE INDEX "Screen_tokenHash_key" ON "Screen"("tokenHash");
CREATE TABLE "new_Zone" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "sleepScheduleId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Zone_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Zone_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Zone_sleepScheduleId_fkey" FOREIGN KEY ("sleepScheduleId") REFERENCES "SleepSchedule" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Zone" ("createdAt", "description", "id", "name", "organizationId", "sleepScheduleId", "updatedAt", "areaId") SELECT "createdAt", "description", "id", "name", "organizationId", "sleepScheduleId", "updatedAt", 'area_' || "organizationId" FROM "Zone";
DROP TABLE "Zone";
ALTER TABLE "new_Zone" RENAME TO "Zone";
CREATE INDEX "Zone_organizationId_idx" ON "Zone"("organizationId");
CREATE UNIQUE INDEX "Zone_areaId_name_key" ON "Zone"("areaId", "name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "Area_organizationId_name_key" ON "Area"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "ExactLocation_zoneId_name_key" ON "ExactLocation"("zoneId", "name");

