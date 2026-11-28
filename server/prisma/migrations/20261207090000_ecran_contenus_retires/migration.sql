-- Contenus retirés d’un écran précis (exception au ciblage des annonces et vidéos).
-- CreateTable
CREATE TABLE "ScreenContentExclusion" (
    "screenId" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("screenId", "contentId"),
    CONSTRAINT "ScreenContentExclusion_screenId_fkey" FOREIGN KEY ("screenId") REFERENCES "Screen" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ScreenContentExclusion_contentId_fkey" FOREIGN KEY ("contentId") REFERENCES "Content" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "ScreenContentExclusion_contentId_idx" ON "ScreenContentExclusion"("contentId");

