-- Suggestions : période réglable par entité et vérification du calendrier en ligne.
-- CreateTable
CREATE TABLE "CalendarEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "source" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "country" TEXT NOT NULL DEFAULT '',
    "date" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "CalendarSync" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "trigger" TEXT NOT NULL,
    "userId" TEXT,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" DATETIME,
    "ok" BOOLEAN NOT NULL DEFAULT false,
    "message" TEXT NOT NULL DEFAULT ''
);

-- Période des suggestions (en mois), par entité
ALTER TABLE "Organization" ADD COLUMN "suggestionMonths" INTEGER NOT NULL DEFAULT 6;

-- CreateIndex
CREATE UNIQUE INDEX "CalendarEntry_source_ref_key" ON "CalendarEntry"("source", "ref");

