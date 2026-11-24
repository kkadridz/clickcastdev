-- Adresses IP autorisées pour l'appairage des écrans.
-- CreateTable
CREATE TABLE "AllowedScreenNetwork" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "createdById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "AllowedScreenNetwork_value_key" ON "AllowedScreenNetwork"("value");


-- En local : ce PC uniquement (à compléter avec les adresses IP publiques une fois dans le cloud).
INSERT INTO "AllowedScreenNetwork" ("id", "value", "label", "createdAt") VALUES
  ('net_localhost_v4', '127.0.0.1', 'Ce PC (localhost)', CURRENT_TIMESTAMP),
  ('net_localhost_v6', '::1', 'Ce PC (localhost, IPv6)', CURRENT_TIMESTAMP);
