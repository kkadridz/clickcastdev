-- Langue de l'interface enregistrée dans le compte de chaque utilisateur
-- (null = pas encore choisie : le back-office s'affiche en anglais).
ALTER TABLE "User" ADD COLUMN "language" TEXT;
