-- Alertes urgentes : validation par un Publisher et son répété sur les écrans.
--  - status : PENDING (à valider) | ACTIVE (à l'écran) | CLEARED (retirée) | REJECTED (refusée/annulée)
--  - sound  : EVACUATION | SAFETY | INFO, ou NULL (silencieuse)
--  - createdAt/createdBy : auteur de la demande ; activatedAt devient vide tant que l'alerte n'est pas validée.

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_EmergencyAlert" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'SAFETY',
    "sound" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "activatedAt" DATETIME,
    "activatedById" TEXT,
    "clearedAt" DATETIME,
    "clearedById" TEXT,
    "rejectReason" TEXT,
    CONSTRAINT "EmergencyAlert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EmergencyAlert_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "EmergencyAlert_activatedById_fkey" FOREIGN KEY ("activatedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "EmergencyAlert_clearedById_fkey" FOREIGN KEY ("clearedById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
-- Alertes existantes : déjà diffusées (ACTIVE si encore en cours, sinon CLEARED), sans son.
INSERT INTO "new_EmergencyAlert" ("id", "organizationId", "title", "message", "level", "sound", "status", "createdAt", "createdById", "activatedAt", "activatedById", "clearedAt", "clearedById")
SELECT "id", "organizationId", "title", "message", "level", NULL,
       CASE WHEN "clearedAt" IS NULL THEN 'ACTIVE' ELSE 'CLEARED' END,
       "activatedAt", "activatedById", "activatedAt", "activatedById", "clearedAt", "clearedById"
FROM "EmergencyAlert";
DROP TABLE "EmergencyAlert";
ALTER TABLE "new_EmergencyAlert" RENAME TO "EmergencyAlert";
CREATE INDEX "EmergencyAlert_organizationId_status_idx" ON "EmergencyAlert"("organizationId", "status");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Nouveau privilège « alerts.approve » (valider / diffuser sans validation) pour les rôles
-- Admin et Publisher déjà configurés. (Sur une base neuve, les rôles reçoivent leurs
-- privilèges par défaut au démarrage du serveur : on ne touche pas aux rôles encore vides.)
INSERT OR IGNORE INTO "RolePermission" ("roleId", "permission")
SELECT r."id", 'alerts.approve' FROM "Role" r
WHERE r."key" IN ('ADMIN', 'PUBLISHER')
  AND EXISTS (SELECT 1 FROM "RolePermission" rp WHERE rp."roleId" = r."id");
