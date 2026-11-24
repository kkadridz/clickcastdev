-- Proverbes, idée du jour et employé du mois (par entité).
-- CreateTable
CREATE TABLE "Proverb" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "author" TEXT NOT NULL DEFAULT '',
    "language" TEXT NOT NULL DEFAULT 'fr',
    "source" TEXT NOT NULL DEFAULT 'MANUAL',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Proverb_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "DailyIdea" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "employeeName" TEXT NOT NULL DEFAULT '',
    "department" TEXT NOT NULL DEFAULT '',
    "language" TEXT NOT NULL DEFAULT 'fr',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "startAt" DATETIME,
    "endAt" DATETIME,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "DailyIdea_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InspirationSettings" (
    "organizationId" TEXT NOT NULL PRIMARY KEY,
    "proverbsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "ideasEnabled" BOOLEAN NOT NULL DEFAULT true,
    "proverbsInRow" INTEGER NOT NULL DEFAULT 3,
    "ideasInRow" INTEGER NOT NULL DEFAULT 1,
    "everyNContents" INTEGER NOT NULL DEFAULT 3,
    "durationSec" INTEGER NOT NULL DEFAULT 12,
    "ideaEmail" TEXT NOT NULL DEFAULT 'idea@baladna-algeria.com',
    "qrImageId" TEXT,
    "onlineSyncEnabled" BOOLEAN NOT NULL DEFAULT false,
    "lastOnlineSyncAt" DATETIME,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "InspirationSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "InspirationSettings_qrImageId_fkey" FOREIGN KEY ("qrImageId") REFERENCES "MediaFile" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "EmployeeNomination" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "jobTitle" TEXT NOT NULL DEFAULT '',
    "department" TEXT NOT NULL DEFAULT '',
    "photoId" TEXT,
    "reason" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "proposedById" TEXT NOT NULL,
    "decidedById" TEXT,
    "decidedAt" DATETIME,
    "decisionNote" TEXT NOT NULL DEFAULT '',
    "displayFrom" DATETIME,
    "displayUntil" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EmployeeNomination_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EmployeeNomination_photoId_fkey" FOREIGN KEY ("photoId") REFERENCES "MediaFile" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "EmployeeNomination_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "EmployeeNomination_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Proverb_organizationId_active_idx" ON "Proverb"("organizationId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "Proverb_organizationId_text_key" ON "Proverb"("organizationId", "text");

-- CreateIndex
CREATE INDEX "DailyIdea_organizationId_active_idx" ON "DailyIdea"("organizationId", "active");

-- CreateIndex
CREATE INDEX "EmployeeNomination_organizationId_month_idx" ON "EmployeeNomination"("organizationId", "month");

-- CreateIndex
CREATE INDEX "EmployeeNomination_organizationId_status_idx" ON "EmployeeNomination"("organizationId", "status");


-- Nouveaux privilèges pour les rôles système déjà configurés (les rôles neufs les reçoivent au démarrage).
INSERT OR IGNORE INTO "RolePermission" ("roleId", "permission")
  SELECT r."id", p.permission FROM "Role" r
  JOIN (SELECT 'inspiration.manage' AS permission UNION ALL SELECT 'employeeOfMonth.propose' UNION ALL SELECT 'employeeOfMonth.decide') p
  WHERE r."key" = 'ADMIN' AND EXISTS (SELECT 1 FROM "RolePermission" rp WHERE rp."roleId" = r."id");
INSERT OR IGNORE INTO "RolePermission" ("roleId", "permission")
  SELECT r."id", p.permission FROM "Role" r
  JOIN (SELECT 'inspiration.manage' AS permission UNION ALL SELECT 'employeeOfMonth.decide') p
  WHERE r."key" = 'PUBLISHER' AND EXISTS (SELECT 1 FROM "RolePermission" rp WHERE rp."roleId" = r."id");
INSERT OR IGNORE INTO "RolePermission" ("roleId", "permission")
  SELECT r."id", 'inspiration.manage' FROM "Role" r
  WHERE r."key" = 'EDITOR' AND EXISTS (SELECT 1 FROM "RolePermission" rp WHERE rp."roleId" = r."id");
