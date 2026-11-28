-- Privilèges détaillés (nouveaux privilèges pour des fonctions qui dépendaient d'autres privilèges).
-- Chaque rôle existant reçoit le nouveau privilège s'il avait déjà le droit correspondant :
-- personne ne perd ni ne gagne de droit ; chaque droit devient ensuite réglable séparément.

-- Interrupteur général du bandeau : jusqu'ici réservé à « ticker.manage ».
INSERT OR IGNORE INTO "RolePermission" ("roleId", "permission")
  SELECT DISTINCT "roleId", 'ticker.toggleAll' FROM "RolePermission" WHERE "permission" = 'ticker.manage';

-- Retirer / remettre un contenu sur un écran précis : jusqu'ici réservé à qui valide ou publie.
INSERT OR IGNORE INTO "RolePermission" ("roleId", "permission")
  SELECT DISTINCT "roleId", 'screens.contents' FROM "RolePermission"
  WHERE "permission" IN ('announcements.approve', 'announcements.publish', 'videos.approve', 'videos.publish');

-- Suggestions de contenu : jusqu'ici liées à la création / publication d'annonces.
INSERT OR IGNORE INTO "RolePermission" ("roleId", "permission")
  SELECT DISTINCT "roleId", 'suggestions.use' FROM "RolePermission"
  WHERE "permission" IN ('announcements.edit', 'announcements.publish');
INSERT OR IGNORE INTO "RolePermission" ("roleId", "permission")
  SELECT DISTINCT "roleId", 'suggestions.configure' FROM "RolePermission" WHERE "permission" = 'announcements.publish';

-- Adresses IP autorisées des écrans : jusqu'ici « screens.manage » sur toutes les entités
-- (rôles multi-entités seulement, hors Administrateur qui est limité à son entité).
INSERT OR IGNORE INTO "RolePermission" ("roleId", "permission")
  SELECT DISTINCT rp."roleId", 'screens.networks' FROM "RolePermission" rp
  JOIN "Role" r ON r."id" = rp."roleId"
  WHERE rp."permission" = 'screens.manage' AND r."scope" = 'GLOBAL' AND (r."key" IS NULL OR r."key" <> 'ADMIN');
