-- Bandeau défilant : activation / désactivation complète par entité
ALTER TABLE "Organization" ADD COLUMN "tickerEnabled" BOOLEAN NOT NULL DEFAULT true;
