-- Affichage activé / désactivé (annonces, vidéos et lauréats « employé du mois »)
ALTER TABLE "Content" ADD COLUMN "enabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "EmployeeNomination" ADD COLUMN "displayEnabled" BOOLEAN NOT NULL DEFAULT true;

-- Historique des déconnexions des écrans (gardé 30 jours)
CREATE TABLE "ScreenOutage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "screenId" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL,
    "endedAt" DATETIME,
    CONSTRAINT "ScreenOutage_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ScreenOutage_screenId_fkey" FOREIGN KEY ("screenId") REFERENCES "Screen" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ScreenOutage_organizationId_startedAt_idx" ON "ScreenOutage"("organizationId", "startedAt");
CREATE INDEX "ScreenOutage_screenId_endedAt_idx" ON "ScreenOutage"("screenId", "endedAt");
