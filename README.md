# Baladna ClickCast — *One click, every screen*

Application web d'affichage dynamique (Digital Signage) pour les écrans de l'usine, avec un back-office RH.
Le nom et le slogan sont définis dans `web/src/brand.ts`.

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
| http://localhost:5173/ | Page d'entrée : connexion au back-office ou ouverture du lecteur |
| http://localhost:5173/admin/ | Back-office RH |
| http://localhost:5173/player/ | Lecteur d'affichage (écrans) |

Pour arrêter : `Ctrl + C` dans le terminal.

Au premier `npm run dev`, le fichier `.env` est créé automatiquement à partir de
`.env.example`, et la base SQLite (`server/prisma/dev.db`) est mise à jour.

## Données de démonstration

Au premier lancement, la base est remplie avec des exemples : deux entités (Baladna El Djazair,
Baladna Qatar) et leurs zones, des annonces des 6 types (en français, arabe et anglais), un message
de groupe diffusé dans les deux entités, des messages pour le bandeau et 4 comptes :

| Compte | Rôle | Mot de passe |
|---|---|---|
| admin@demo.local | Super Admin (toutes les entités) | `Baladna@2026` |
| validateur@demo.local | Publisher – Baladna El Djazair | `Baladna@2026` |
| rh@demo.local | Editor – Baladna El Djazair | `Baladna@2026` |
| editeur.qatar@demo.local | Editor – Baladna Qatar, zone Production seulement | `Baladna@2026` |
| manager@demo.local | Manager – Baladna El Djazair (propose l'employé du mois) | `Baladna@2026` |
| direction@demo.local | Direction – Baladna El Djazair (choisit l'employé du mois) | `Baladna@2026` |

Pour tout effacer et recréer la démo : `npm run db:reset` (⚠️ supprime toutes les données).

## Back-office RH

Adresse : http://localhost:5173/admin/ (connexion avec un compte ci-dessus).

- **Annonces** : création, modification, suppression ; dates de début/fin, durée à l'écran,
  priorité, langue, image et photos des personnes (compressées automatiquement).
- **Aperçu en direct** de la diapositive pendant la saisie.
- **Validation** : sans le privilège « publier sans validation », on soumet à validation ;
  un Publisher (ou tout rôle ayant « valider ») valide ou refuse avec un motif.
  Seuls les contenus validés sont diffusés.
- **Suggestions de contenu** : la page *Suggestions* rappelle les dates importantes des
  prochains mois (période réglable de 1 à 12 mois par entité, 6 par défaut ; regroupées par mois) pour le **pays de l'entité** (choisi dans *Entités*) : fêtes religieuses
  (Ramadan, Aïd el-Fitr, Aïd el-Adha, Mawlid…, dates de l'Hégire calculées automatiquement et
  signalées « approximatives »), fêtes nationales (Algérie : Indépendance, 1er Novembre,
  Yennayer… ; Qatar : fête nationale, journée du sport) et journées internationales (sécurité au
  travail, hygiène des mains, lait, sécurité des aliments…). Chaque date propose une annonce
  modèle en français, arabe ou anglais : « Préparer l'annonce » ouvre le formulaire déjà rempli
  (texte, modèle, dates d'affichage, journée off), à relire puis publier ou soumettre à validation.
  La pastille du menu compte les dates des 15 prochains jours pas encore traitées.
  Les RH peuvent ajouter leurs propres dates (anniversaire de l'usine…). Aucun service externe :
  le calendrier et les textes sont dans `shared/src/occasions.ts` (facile à compléter).
- **Calendrier vérifié en ligne** : chaque matin (`CALENDAR_SYNC_HOUR`, 6 h par défaut) et à la
  demande (bouton *Vérifier en ligne*), le serveur récupère sur Internet les dates des fêtes
  islamiques (api.aladhan.com) et les jours fériés officiels de l'Algérie (date.nager.at ; le Qatar
  n'y figure pas). Les dates confirmées portent le badge « Vérifiée en ligne » ; un jour férié
  officiel absent du calendrier intégré est proposé lui aussi. Sans Internet, le calendrier intégré
  continue de fonctionner. Sources et horaire réglables dans le fichier `.env`
  (`CALENDAR_SYNC_ENABLED`, `CALENDAR_SYNC_HOUR`, `CALENDAR_HIJRI_API_URL`, `CALENDAR_HOLIDAYS_API_URL`).
- **Proverbes et idée du jour** (*Proverbes et idées*, par entité) : des diapositives « proverbe »
  et « idée du jour » s'intercalent entre les annonces. **Enchaînement** réglable : N proverbes puis
  M idées (3+1, 2+1, 1+2…), proverbes seuls, idées seules ou désactivé, une diapositive toutes les
  N annonces. **Proverbes** : saisie, **import Excel** via un canevas téléchargeable (proverbe, qui
  l'a dit, langue ; doublons ignorés), bibliothèque intégrée (fr / ar / en) et citations en ligne
  (ZenQuotes, en anglais, mention affichée ; synchronisation chaque matin si activée).
  **Idées du jour** : un QR code ouvre un e-mail vers `idea@baladna-algeria.com` (adresse
  modifiable) ; il est généré automatiquement (téléchargeable en PNG pour une affiche) ou remplacé
  par votre propre image. Les RH saisissent les idées retenues, qui s'affichent avec le QR code.
  **Lieux** : chaque idée a ses propres lieux d'affichage (toute l'entité par défaut) et les
  proverbes ont les leurs (onglet *Enchaînement*). Un utilisateur limité à certains lieux ne voit
  que l'onglet *Idées du jour* et ne gère que les idées de ses lieux.
- **Employé du mois** (par entité) : les managers proposent un employé (photo, poste, service,
  motif et « pourquoi ») ; la Direction et les RH voient toutes les propositions, désignent le ou
  les lauréats et choisissent la période d'affichage sur les écrans. Un manager ne voit que ses
  propositions et leur état. Pastille du menu : propositions en attente de décision.
  **Lieux** : le manager indique le lieu de travail de l'employé (obligatoire s'il est limité à
  certains lieux) ; à la désignation, on choisit les lieux d'affichage (par défaut le lieu de
  travail). Un décideur limité à certains lieux ne voit et ne décide que pour les employés de ses
  lieux.
- **Bandeau défilant** : ajout, modification, ordre (flèches), activation/désactivation,
  dates de validité, aperçu du bandeau. Diffusé immédiatement (sans validation).
- **Vidéos** : envoi de fichiers MP4 (MOV/WebM acceptés, 500 Mo max) avec barre de progression,
  compression automatique en arrière-plan (H.264, 1080p max), lecture sans son par défaut,
  dates de validité, même circuit de validation que les annonces.
  Les fichiers envoyés mais jamais utilisés sont supprimés automatiquement après 24 h.
- **Temps réel** : dès qu'un contenu diffusé change, les écrans se mettent à jour
  sans recharger la page.
- **Écrans et zones** : appairage par code, nom, emplacement, zone ;
  supervision en direct (en ligne / hors ligne, dernier signal, résolution, adresse IP) ;
  retrait d'un écran ; création / renommage / suppression des zones ; prévisualisation.
- **Supervision** (menu *Écrans*) : chiffres clés (écrans associés, en ligne, en veille, hors
  ligne), disponibilité, répartition par zone et par emplacement, et détail de chaque écran
  (zone, emplacement, hors ligne depuis…, dernier signal, adresse IP). Mise à jour en direct ;
  la pastille du menu indique le nombre d'écrans hors ligne.
  **Historique des déconnexions** : chaque coupure d'un écran est enregistrée (date et heure de
  déconnexion = dernier signal reçu, date et heure de reconnexion, durée), avec filtre par période
  (24 h, 7 jours, 30 jours) et par écran, et export Excel / CSV. Le serveur vérifie les écrans
  toutes les 30 secondes ; l'historique est conservé 30 jours puis supprimé automatiquement.
- **Adresses IP autorisées** (*Écrans et zones*, réservé aux administrateurs de toutes les
  entités) : seuls les appareils dont l'adresse IP (ou plage, ex. `41.200.10.0/24`) figure dans
  la liste peuvent afficher un code d'appairage. En local : `127.0.0.1` et `::1`. Une fois dans le
  cloud, ajoutez les adresses IP publiques de vos sites. Un appareil refusé affiche son adresse
  IP ; il apparaît dans *Appareils refusés récemment* avec un bouton *Autoriser*. Les écrans déjà
  associés ne sont pas concernés. Derrière un hébergeur, réglez `TRUST_PROXY` (fichier `.env`)
  pour que le serveur voie la vraie adresse des appareils.
- **Lieux à trois niveaux** : chaque entité contient des **areas**, chaque area des **zones**,
  chaque zone des **emplacements exacts** ; un écran est rattaché à une zone (et éventuellement à
  un emplacement exact).
- **Ciblage** : chaque annonce, vidéo, message du bandeau ou alerte va sur toute l'entité, sur
  certains lieux (arbre à cocher : cocher une area coche ses zones et emplacements, que l'on peut
  ensuite décocher), ou — **message de groupe** — sur plusieurs entités choisies. Les rôles d'un
  utilisateur peuvent aussi être limités à des areas, zones ou emplacements.
- **Alerte urgente** : remplace immédiatement l'affichage de toute l'entité (par défaut) ou de
  certaines zones, jusqu'à son retrait ; modèles prêts à l'emploi, aperçu, historique. Un bandeau
  rouge le rappelle sur toutes les pages du back-office tant qu'elle est active.
  - **Validation** : une alerte demandée par un Editor reste « en attente » jusqu'à sa validation
    par un Publisher (ou Admin), qui la voit avec une pastille dans le menu ; un Publisher la
    déclenche directement. Refus avec motif obligatoire ; l'auteur peut annuler sa demande.
  - **Message sonore** (activable / désactivable à chaque alerte) : sirène d'évacuation,
    alarme de sécurité ou carillon d'information, répété en boucle sur les écrans jusqu'au
    retrait. Sons générés par le navigateur (aucun fichier, fonctionne hors ligne), bouton
    « Écouter » dans le back-office. Sur les mini PC, lancer le navigateur avec l'option
    `--autoplay-policy=no-user-gesture-required` pour que le son démarre sans clic.
- **Jours sans accident** : un compteur général par entité, plus un compteur facultatif par
  area, zone ou emplacement exact. Chaque écran affiche le compteur du lieu le plus précis qui le
  concerne (emplacement, puis zone, puis area, sinon le compteur général), calculé chaque jour même
  hors ligne. Bouton « Déclarer un accident », record, correction manuelle. Un utilisateur limité
  à certains lieux ne gère que les compteurs de ses lieux (le compteur général reste en lecture).
- **Activer / désactiver l'affichage** (annonces, proverbes, idées du jour, lauréats « employé
  du mois », compteurs « jours sans accident ») : un bouton marche / arrêt par élément, ou des
  cases à cocher avec « Tout sélectionner » pour en activer ou désactiver plusieurs en une fois.
  Un élément désactivé est retiré des écrans sans être supprimé : une annonce garde sa validation,
  un lauréat reste désigné ; un compteur de lieu désactivé laisse ses écrans afficher le compteur
  du lieu au-dessus. Réservé à qui peut valider / publier (annonces), décider (employé du mois) ou
  gérer les éléments concernés, dans son périmètre.
- **Mise en veille planifiée** : plannings hebdomadaires (plages pouvant passer
  minuit), affectés à une zone ou à un écran ; écran noir hors des plages ; une alerte urgente
  réveille l'écran ; état « En veille » dans la supervision.
- **Historique** : toutes les actions de l'entité (qui, quoi, quand), avec filtres.
- **Mon compte** : rôles attribués, langue, changement de mot de passe.

## Entités, rôles et privilèges

- **Entités** (Baladna El Djazair, Baladna Qatar…) : chaque entité a ses zones, écrans, contenus,
  plannings, compteur sécurité et historique. Un sélecteur en haut du back-office permet de changer
  d'entité. Les entités se gèrent dans *Entités* (Super Admin).
- **Rôles** (*Rôles et privilèges*) : un rôle est une liste de privilèges cochés module par module
  (annonces, vidéos, bandeau, alertes, écrans, zones, veille, sécurité, historique, utilisateurs…).
  Un rôle est **multi-entité** (utilisable partout) ou **propre à une entité**.
- **Attributions** (*Utilisateurs*) : chaque compte reçoit un ou plusieurs rôles, chacun pour une
  entité (ou toutes) et pour **toutes les zones ou certaines seulement** (ex. un Editor limité à la
  zone Production du Qatar, un Publisher qui ne valide que pour la zone Cantine).
- **Sécurité** : personne ne peut donner un privilège qu'il n'a pas ; le Super Admin est verrouillé ;
  il reste toujours au moins un Super Admin actif ; un compte n'est jamais supprimé (désactivé).

| Rôle système | Par défaut |
|---|---|
| **Super Admin** | tout, sur toutes les entités (verrouillé) |
| **Admin** | tout dans son entité (sauf entités et messages de groupe) |
| **Publisher** | valider / refuser (contenus et alertes), publier, bandeau, alertes, compteur sécurité, proverbes et idées, choisir l'employé du mois, historique |
| **Editor** | créer annonces, vidéos et alertes (soumises à validation), bandeau, proverbes et idées |
| **Device Manager** | écrans, zones, mise en veille (sans toucher aux contenus) |
| **Viewer** | consultation seule |
| **Manager** | proposer un employé du mois (avec motif) |
| **Direction** | voir toutes les propositions et choisir l'employé du mois |

Les privilèges des rôles système (sauf Super Admin) sont modifiables, et on peut créer ses propres
rôles (bouton « Dupliquer » pour partir d'un rôle existant).
- **Multilingue** : interface en français, arabe (de droite à gauche) et anglais, au choix de
  chaque utilisateur. **Anglais par défaut** ; la langue choisie (sélecteur en haut de page ou
  « Mon compte ») est enregistrée dans le compte et retrouvée sur tous les postes. Les contenus affichés sur les écrans ont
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
- Logo et charte graphique : voir la section « Charte graphique » ci-dessous.

## Charte graphique

- Logo officiel : `web/public/logo-baladna.png` (fond transparent). L'original reçu est
  conservé dans `docs/charte/logo-baladna-original.png`. Pour changer de logo, remplacez
  simplement le fichier PNG (même nom).
- Couleurs (relevées sur le logo), définies une seule fois dans `web/src/styles.css` :

  | Rôle | Classe Tailwind | Code |
  |---|---|---|
  | Rouge Baladna (principal) | `brand` | `#97262c` |
  | Rouge foncé | `brand-dark` | `#6b1a1f` |
  | Rouge très foncé (fonds) | `brand-darker` | `#4a1215` |
  | Or (liserés, accents) | `gold` | `#f2c691` |
  | Or clair (textes sur rouge) | `gold-light` | `#f8e6cc` |
  | Or foncé | `gold-dark` | `#c9924f` |

- Police : Cairo (latin + arabe).
- Le vert reste réservé aux états « positifs » (validé, en ligne, jours sans accident) et le
  rouge vif aux alertes : ce sont des codes de signalisation, pas des couleurs de marque.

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
