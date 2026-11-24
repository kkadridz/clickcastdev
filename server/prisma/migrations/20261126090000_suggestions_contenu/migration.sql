-- Suggestions de contenu : dates importantes ajoutées par les RH et suite donnée aux suggestions.
-- CreateTable
CREATE TABLE "CustomOccasion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "yearly" BOOLEAN NOT NULL DEFAULT true,
    "type" TEXT NOT NULL,
    "daysOff" INTEGER NOT NULL DEFAULT 1,
    "language" TEXT NOT NULL DEFAULT 'fr',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "CustomOccasion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "OccasionDecision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "occasionKey" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "contentId" TEXT,
    "userId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OccasionDecision_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "CustomOccasion_organizationId_idx" ON "CustomOccasion"("organizationId");

-- CreateIndex
CREATE UNIQUE INDEX "OccasionDecision_organizationId_occasionKey_date_key" ON "OccasionDecision"("organizationId", "occasionKey", "date");


-- Pays des entités : texte libre → code (DZ, QA). Valeur inconnue → vide (à choisir dans « Entités »).
UPDATE "Organization" SET "country" = 'DZ' WHERE lower(trim("country")) IN ('dz', 'algérie', 'algerie', 'algeria', 'الجزائر');
UPDATE "Organization" SET "country" = 'QA' WHERE lower(trim("country")) IN ('qa', 'qatar', 'قطر');
UPDATE "Organization" SET "country" = NULL WHERE "country" IS NOT NULL AND "country" NOT IN ('DZ', 'QA');
