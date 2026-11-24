-- Proverbes / idées, employé du mois et jours sans accident : ciblage par lieux
-- (areas, zones, emplacements exacts). Lieux enregistrés en JSON ; vide = toute l'entité.
ALTER TABLE "DailyIdea" ADD COLUMN "places" TEXT NOT NULL DEFAULT '';
ALTER TABLE "InspirationSettings" ADD COLUMN "proverbPlaces" TEXT NOT NULL DEFAULT '';
ALTER TABLE "EmployeeNomination" ADD COLUMN "workplace" TEXT NOT NULL DEFAULT '';
ALTER TABLE "EmployeeNomination" ADD COLUMN "displayPlaces" TEXT NOT NULL DEFAULT '';

-- Compteurs « jours sans accident » : le compteur actuel devient le compteur général de l'entité,
-- et on peut en ajouter un par area, zone ou emplacement exact.
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SafetyCounter" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "placeKind" TEXT NOT NULL DEFAULT 'ENTITY',
    "placeId" TEXT,
    "lastAccidentAt" DATETIME NOT NULL,
    "recordDays" INTEGER NOT NULL DEFAULT 0,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SafetyCounter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SafetyCounter" ("id", "organizationId", "placeKind", "placeId", "lastAccidentAt", "recordDays", "updatedAt", "visible")
  SELECT 'safety_' || "organizationId", "organizationId", 'ENTITY', NULL, "lastAccidentAt", "recordDays", "updatedAt", "visible" FROM "SafetyCounter";
DROP TABLE "SafetyCounter";
ALTER TABLE "new_SafetyCounter" RENAME TO "SafetyCounter";
CREATE INDEX "SafetyCounter_organizationId_idx" ON "SafetyCounter"("organizationId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
