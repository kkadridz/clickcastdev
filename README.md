# Baladna – Affichage dynamique (Digital Signage)

Application web d'affichage dynamique pour les écrans de l'usine, avec un back-office RH.

## Prérequis

- [Node.js](https://nodejs.org/) 20.19 ou plus récent
- Git

## Lancer le projet en local

Ouvrez un terminal dans le dossier du projet, puis :

```bash
npm install     # installe les dépendances (à faire une seule fois, ou après une mise à jour)
npm run dev     # démarre l'application
```

Ouvrez ensuite **http://localhost:5173** dans votre navigateur :

| Adresse | Contenu |
|---|---|
| http://localhost:5173/ | Accueil + état du système |
| http://localhost:5173/admin/ | Back-office RH |
| http://localhost:5173/player/ | Lecteur d'affichage (écrans) |

Pour arrêter : `Ctrl + C` dans le terminal.

Au premier `npm run dev`, le fichier `.env` est créé automatiquement à partir de
`.env.example`, et la base SQLite (`server/prisma/dev.db`) est mise à jour.

## Données de démonstration

Au premier lancement, la base est remplie avec des exemples : des annonces des 6 types
(en français, arabe et anglais), des messages pour le bandeau, des zones et 3 comptes :

| Compte | Rôle | Mot de passe |
|---|---|---|
| admin@demo.local | Administrateur | `Baladna@2026` |
| rh@demo.local | Éditeur RH | `Baladna@2026` |
| validateur@demo.local | Validateur | `Baladna@2026` |

Pour tout effacer et recréer la démo : `npm run db:reset` (⚠️ supprime toutes les données).

## Back-office RH

Adresse : http://localhost:5173/admin/ (connexion avec un compte ci-dessus).

- **Annonces** : création, modification, suppression ; dates de début/fin, durée à l'écran,
  priorité, langue, image et photos des personnes (compressées automatiquement).
- **Aperçu en direct** de la diapositive pendant la saisie.
- **Validation** : un Éditeur RH soumet ses annonces ; un Validateur ou un Administrateur
  les valide (ou les refuse avec un motif). Seules les annonces validées sont diffusées.
- **Bandeau défilant** : ajout, modification, ordre (flèches), activation/désactivation,
  dates de validité, aperçu du bandeau. Diffusé immédiatement (sans validation).
- **Vidéos** : envoi de fichiers MP4 (MOV/WebM acceptés, 500 Mo max) avec barre de progression,
  compression automatique en arrière-plan (H.264, 1080p max), lecture sans son par défaut,
  dates de validité, même circuit de validation que les annonces.
  Les fichiers envoyés mais jamais utilisés sont supprimés automatiquement après 24 h.
- **Temps réel** : dès qu'un contenu diffusé change, les écrans se mettent à jour
  sans recharger la page.
- **Écrans et zones** (Administrateur) : appairage par code, nom, emplacement, zone ;
  supervision en direct (en ligne / hors ligne, dernier signal, résolution, adresse IP) ;
  retrait d'un écran ; création / renommage / suppression des zones ; prévisualisation.
- **Ciblage** : chaque annonce, vidéo ou message du bandeau va sur « Tous les écrans »
  ou sur les zones choisies.
- **Alerte urgente** (tous les rôles) : remplace immédiatement l'affichage de **tous** les
  écrans jusqu'à son retrait ; modèles prêts à l'emploi, aperçu, historique. Un bandeau
  rouge le rappelle sur toutes les pages du back-office tant qu'elle est active.
- **Jours sans accident** : compteur affiché en haut des écrans (calculé chaque jour, même
  hors ligne), bouton « Déclarer un accident », record, correction manuelle.
- **Mise en veille planifiée** (Administrateur) : plannings hebdomadaires (plages pouvant passer
  minuit), affectés à une zone ou à un écran ; écran noir hors des plages ; une alerte urgente
  réveille l'écran ; état « En veille » dans la supervision.
- **Utilisateurs et rôles** (Administrateur) : création de comptes, rôle, désactivation,
  réinitialisation du mot de passe. Chacun peut changer son mot de passe dans « Mon compte ».
  Les Validateurs voient le nombre de contenus en attente dans le menu.

  | Rôle | Peut… |
  |---|---|
  | Éditeur RH | créer annonces, vidéos, messages ; soumettre à validation ; déclencher une alerte |
  | Validateur | + valider / refuser, publier directement, compteur sécurité, historique |
  | Administrateur | + écrans, zones, veille, utilisateurs |

- **Historique** (Administrateur, Validateur) : toutes les actions (qui, quoi, quand), avec filtres.
- **Multilingue** : interface en français, arabe (de droite à gauche) et anglais, au choix de
  chaque utilisateur (sélecteur en haut de page). Les contenus affichés sur les écrans ont
  chacun leur propre langue (fr / ar / en).
- **Sécurité** : mots de passe chiffrés (10 caractères min., lettre + chiffre), compte bloqué
  15 min après 5 échecs, 20 tentatives de connexion max par 15 min et par adresse IP.

## Traductions

Les textes du back-office sont écrits en français dans le code, entourés de `t('…')`.
Leurs traductions sont dans `web/src/admin/i18n/ar.ts` et `en.ts`.
Après avoir ajouté ou modifié un texte : `npm run i18n:check` liste les traductions manquantes.

## Lecteur d'affichage (écrans)

- **Appairage** : à la première ouverture de `/player/`, l'écran affiche un code de 6 caractères
  (valable 15 min, renouvelé automatiquement). Saisissez-le dans *Écrans et zones → Associer un écran* :
  l'écran démarre aussitôt. Sans appairage, aucun contenu n'est accessible (jeton d'écran).
- Conçu pour du **1920x1080** ; s'adapte à toute taille d'écran en gardant les proportions.
- **Hors ligne** (version compilée uniquement, voir ci-dessous) : l'application, les images et les
  vidéos sont gardées sur le mini PC ; l'écran fonctionne même s'il redémarre sans réseau.
- Plein écran sur un mini PC : touche **F11** (le mode kiosque sera décrit dans le guide de déploiement).
- **Aperçu** depuis le back-office : `/player/?preview=all&pending=1` (ou `preview=<zone>`),
  contenus en attente de validation compris, sans appairage.
- Pour tester un seul type d'annonce : `/player/?type=EVENT`
  (types : `NEW_JOINER`, `DAY_OFF`, `PROMOTION`, `IMPORTANT`, `CONGRATS`, `EVENT`, ou `VIDEO`).
- Logo : remplacez le fichier provisoire `web/public/logo-baladna.svg` par le vrai logo.

## Tester avec de vrais écrans (version compilée)

```bash
npm run build   # compile l'interface (dossier web/dist)
npm start       # lance le serveur seul, qui sert aussi l'interface compilée
```

Ouvrez ensuite **http://localhost:3000** (ou `http://<adresse-IP-du-PC>:3000/player/` depuis
un mini PC du même réseau). C'est dans cette version que le fonctionnement hors ligne est actif.
Après une modification du code, refaites `npm run build`.

## Commandes utiles

| Commande | Rôle |
|---|---|
| `npm run dev` | Lance le serveur (port 3000) et l'interface (port 5173) |
| `npm run build` puis `npm start` | Version compilée sur le port 3000 (hors ligne actif) |
| `npm run typecheck` | Vérifie le code TypeScript |
| `npm run i18n:check` | Vérifie que tous les textes sont traduits (arabe, anglais) |
| `npm run db:migrate` | Après modification de `server/prisma/schema.prisma` : met à jour la base |
| `npm run db:studio` | Ouvre un explorateur visuel de la base de données |

## Organisation

```
shared/   Code partagé (constantes, types)
server/   API Express, temps réel Socket.IO, base Prisma (SQLite)
web/      Interface React : back-office (/admin) et lecteur (/player)
```

La configuration (ports, base, secrets, stockage) se trouve dans `.env`.
Aucune adresse n'est écrite en dur, ce qui prépare le déploiement dans le cloud.
