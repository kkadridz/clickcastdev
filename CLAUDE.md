# Projet : Application d'affichage dynamique (Digital Signage) – Baladna Food Industries

## 1. Contexte
Nous voulons une application web d'affichage dynamique pour communiquer avec
les employés dans toute notre usine. Des écrans sont fixés aux murs, chacun
branché en HDMI à un mini PC allumé 24h/24. Chaque mini PC ouvre l'application
web en plein écran. L'équipe RH gère tout le contenu depuis une interface
d'administration.

## 2. Deux parties dans l'application

### A. Back-office RH (interface d'administration)
Accessible par login/mot de passe. Les RH peuvent :

1. Créer / modifier / supprimer des annonces de 6 types, chacune avec
   un modèle visuel (couleur + icône) propre :
   - Bienvenue aux nouveaux collaborateurs (new joiners) : nom, photo,
     poste, service, date d'arrivée, court message de bienvenue.
     Possibilité de regrouper plusieurs nouveaux arrivants sur une même annonce.
   - Journée off / congé
   - Promotion (nom, photo, nouveau poste)
   - Annonce importante
   - Félicitations (naissance, mariage, réussite, ancienneté…)
   - Événement important (date, heure, lieu)
   Champs communs : titre, texte, image optionnelle, date/heure de début et
   de fin d'affichage, durée à l'écran (secondes), priorité, langue.

2. Gérer le bandeau défilant (ticker) : une liste de messages courts qui
   défilent en boucle en bas de l'écran, comme sur les chaînes d'info.
   Ajout, ordre, activation/désactivation, dates de validité.

3. Gérer les vidéos : envoi de fichiers vidéo (MP4), ajout à la
   rotation, lecture sans son par défaut, avec dates de validité.

4. Gérer les écrans et les zones : déclarer chaque écran (nom, emplacement :
   production, cantine, entrée, bureaux…) et choisir quel contenu
   s'affiche sur quelle zone (tous les écrans ou certains seulement).

5. Prévisualiser le rendu d'un écran avant publication.

6. Envoyer une alerte urgente qui remplace immédiatement l'affichage sur
   tous les écrans (sécurité, évacuation…) jusqu'à ce qu'elle soit retirée.

### B. Lecteur d'affichage (côté écrans / mini PC)
Page web plein écran, optimisée pour 1920x1080 (Full HD) :
- Zone principale : rotation automatique des annonces et vidéos actives
  (diaporama avec transitions fluides).
- Bandeau défilant en bas de l'écran, en boucle continue.
- Un coin en haut avec heure, date et logo Baladna.
- Mise à jour en temps réel : quand les RH publient, les écrans se mettent à
  jour sans recharger la page (WebSocket ou polling).
- Fonctionnement hors ligne : le contenu est mis en cache localement ; si
  le réseau tombe, l'écran continue d'afficher le dernier contenu.
- Redémarrage automatique en cas d'erreur, pas de curseur visible,
  aucune intervention humaine nécessaire.
- Appairage simple : à la première ouverture, l'écran affiche un code
  que les RH saisissent dans le back-office pour l'associer à une zone.

## 3. Fonctionnalités supplémentaires souhaitées
- Multilingue : arabe (lecture de droite à gauche), français et anglais.
- Supervision : les écrans envoient un signal régulier ; le back-office montre
  quels écrans sont en ligne ou hors ligne.
- Rôles : Administrateur, Éditeur RH, Validateur (une annonce doit être
  validée avant d'être publiée).
- Historique des actions (qui a publié quoi et quand).
- Compteur « X jours sans accident » (sécurité) modifiable.
- Anniversaires des employés du jour (optionnel, import Excel).
- Planning d'affichage : mise en veille de l'écran (écran noir) la nuit ou hors heures
  de travail si nécessaire.

## 4. Contraintes techniques
- PHASE ACTUELLE : développement et tests uniquement en local sur mon PC Windows.
  Pas de Docker pour l'instant. Seuls Node.js et Git sont installés.
- PHASE SUIVANTE : déploiement dans le cloud. Le code doit être prêt pour ça dès
  maintenant : configuration par variables d'environnement (fichier .env),
  aucune adresse "localhost" écrite en dur, médias stockés via une couche
  qu'on pourra brancher plus tard sur un stockage cloud (type S3).
- Stack : Node.js + TypeScript, backend Express ou NestJS, frontend React + Vite
  + Tailwind, ORM Prisma avec SQLite en local (passage à PostgreSQL dans le
  cloud en changeant seulement la configuration), WebSocket (Socket.IO) pour le
  temps réel, service worker (PWA) pour le cache hors ligne côté écrans.
- Un seul lancement simple en local : `npm install` puis `npm run dev`.
- Comme l'application sera exposée sur Internet plus tard : HTTPS prévu,
  mots de passe chiffrés, limitation des tentatives de connexion, accès au
  lecteur protégé par un jeton d'écran (appairage).
- Compression automatique des images et vidéos envoyées.

## 5. Livrables attendus
1. Code source complet et commenté.
2. README expliquant comment lancer le projet en local.
3. Guide d'utilisation pour l'équipe RH (simple, en français).
4. Données de démonstration (quelques annonces de chaque type).
5. (Plus tard) guide de déploiement cloud et configuration des mini PC.

## 6. Méthode
Je suis débutant : explique-moi simplement chaque commande à taper.
Commence par me proposer l'architecture et le modèle de données, et attends
ma validation. Ensuite, développe par étapes : (1) lecteur d'affichage,
(2) back-office des annonces, (3) bandeau et vidéos, (4) gestion des écrans,
(5) fonctionnalités supplémentaires.