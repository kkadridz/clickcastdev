# Déploiement cloud de Baladna ClickCast

Architecture :

| Rôle | Service | Ce qu'il fait |
|---|---|---|
| Interface (back-office `/admin/`, écrans `/player/`) | **Vercel** | Sert les pages web |
| Serveur Node (API, temps réel, compression des vidéos) | **Render** | Toujours allumé, connexions temps réel des écrans |
| Base de données PostgreSQL | **Neon** | Annonces, écrans, comptes… |
| Médias (photos, vidéos, PDF) | **Cloudflare R2** (compatible S3) | Fichiers envoyés |

L'interface (Vercel) parle **directement** au serveur (Render) : l'adresse du serveur est donnée
à Vercel par la variable `VITE_API_URL`, et le serveur n'accepte que l'adresse de l'interface
(`WEB_ORIGINS`). La connexion au back-office se fait par un jeton (et non par cookie, que les
navigateurs bloquent entre deux sites différents).

> Coûts indicatifs : Vercel **Pro** (≈ 20 $/mois — l'offre gratuite est réservée à un usage
> personnel non commercial), Render **Starter** (≈ 7 $/mois — l'offre gratuite s'endort après
> 15 minutes), Neon et Cloudflare R2 : offres gratuites suffisantes pour démarrer (0,5 Go de base,
> 10 Go de médias).

Le code doit d'abord être sur GitHub (dépôt `kkadridz/clickcastdev`) : Vercel et Render
déploient automatiquement à chaque `git push`.

---

## Étape 1 — Base de données Neon

1. Créez un compte sur <https://neon.tech> puis **Create project** :
   nom `clickcast`, version PostgreSQL proposée. Le serveur Render doit être dans la **même
   région** que la base (`render.yaml` : `region: ohio` pour une base Neon `us-east-2`).
2. Dans **Connect**, copiez la *connection string* et prenez la connexion **directe** :
   retirez `-pooler` du nom du serveur et `&channel_binding=require`, et terminez par
   `?sslmode=verify-full`. Elle ressemble à :
   `postgresql://neondb_owner:xxxx@ep-xxxx.c-8.us-east-2.aws.neon.tech/neondb?sslmode=verify-full`
3. Gardez-la de côté : c'est `DATABASE_URL`. **Ne la mettez jamais dans le code ni sur GitHub.**

## Étape 2 — Stockage des médias Cloudflare R2

1. Sur <https://dash.cloudflare.com> → **R2 Object Storage** → **Create bucket** :
   nom `clickcast-medias`, emplacement automatique. Laissez-le **privé** (le serveur lit les fichiers).
2. **R2 → Manage API tokens → Create API token** : permission *Object Read & Write*, limité au
   bucket `clickcast-medias`. Notez :
   - *Access Key ID* → `S3_ACCESS_KEY_ID`
   - *Secret Access Key* → `S3_SECRET_ACCESS_KEY`
   - l'adresse *S3 API* `https://<id-de-compte>.r2.cloudflarestorage.com` → `S3_ENDPOINT`

## Étape 3 — Serveur sur Render

1. Créez un compte sur <https://render.com> (connexion avec GitHub).
2. **New → Blueprint** → choisissez le dépôt `clickcastdev`. Render lit le fichier `render.yaml`
   et propose le service `clickcast-api`.
3. Renseignez les valeurs demandées :

   | Variable | Valeur |
   |---|---|
   | `DATABASE_URL` | l'adresse Neon de l'étape 1 |
   | `SEED_PASSWORD` | un mot de passe solide : celui des comptes créés au premier démarrage |
   | `PUBLIC_API_URL` | `https://clickcast-api.onrender.com` (l'adresse affichée par Render pour ce service) |
   | `WEB_ORIGINS` | l'adresse Vercel (étape 4) ; mettez provisoirement `https://exemple.vercel.app` |
   | `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | valeurs de l'étape 2 (`S3_BUCKET` = `clickcast-medias`) |

   `JWT_SECRET` est généré automatiquement par Render.
4. **Apply**. Au premier démarrage, le serveur crée les tables (migrations) puis les données de
   démonstration. Vérifiez : `https://clickcast-api.onrender.com/api/health` doit afficher
   `"status":"ok"` et `"database":"ok"`.

## Étape 4 — Interface sur Vercel

1. Sur <https://vercel.com> → **Add New → Project** → importez `clickcastdev`.
2. Laissez *Root Directory* à la racine et *Framework Preset* sur **Other** : le fichier
   `vercel.json` contient déjà la commande d'installation, la compilation et le dossier `web/dist`.
3. **Environment Variables** : `VITE_API_URL` = `https://clickcast-api.onrender.com`
   (adresse Render, **sans** `/` à la fin).
4. **Deploy**. Notez l'adresse obtenue, par exemple `https://clickcastdev.vercel.app`.
5. Retournez sur Render → `clickcast-api` → **Environment** → `WEB_ORIGINS` = cette adresse
   (plusieurs adresses possibles, séparées par des virgules, ex. avec votre domaine) → **Save**
   (Render redémarre le serveur).

## Étape 5 — Premiers pas

1. Ouvrez `https://<adresse-vercel>/admin/` et connectez-vous avec `admin@demo.local` et le
   `SEED_PASSWORD` choisi.
2. **Immédiatement** : créez les vrais comptes (*Utilisateurs*), puis désactivez les comptes de
   démonstration (`…@demo.local`) ou changez leur mot de passe. Supprimez les contenus de démo.
3. **Écrans et zones → Adresses IP autorisées** : ajoutez l'adresse IP **publique** de l'usine
   (celle de la box Internet ; un écran refusé l'affiche à l'écran). Sans cela, les écrans voient
   « Appareil non autorisé ».
4. Sur chaque mini PC : ouvrez `https://<adresse-vercel>/player/` en plein écran, puis saisissez le
   code d'appairage dans *Écrans et zones*.

## Mettre à jour l'application

- Un simple `git push` sur `main` redéploie automatiquement Vercel **et** Render.
- **Si le modèle de données change** (`server/prisma/schema.prisma`) :
  1. en local : `npm run db:migrate` (migration SQLite, comme d'habitude) ;
  2. puis `npm run db:postgres:sync -w server` (copie le schéma pour PostgreSQL) ;
  3. puis créez la migration PostgreSQL correspondante, depuis `server/` :
     ```
     npx prisma migrate diff --from-migrations prisma/postgres/migrations --to-schema prisma/postgres/schema.prisma --script > migration.sql
     ```
     et rangez ce fichier dans un nouveau dossier `prisma/postgres/migrations/<date>_<nom>/migration.sql` ;
  4. `git push` : Render applique la migration au démarrage (`prisma migrate deploy`).

## En cas de problème

| Symptôme | Cause probable |
|---|---|
| Le back-office affiche « Serveur injoignable » | `VITE_API_URL` absent ou faux sur Vercel (redéployez après correction) |
| Erreur CORS dans la console du navigateur | `WEB_ORIGINS` sur Render ne contient pas l'adresse exacte de Vercel |
| Images ou vidéos absentes | `PUBLIC_API_URL` faux, ou identifiants R2 incorrects (journal Render) |
| Les écrans affichent « Appareil non autorisé » | adresse IP de l'usine non autorisée (étape 5.3) |
| Render ne démarre pas : « SEED_PASSWORD » | base vide : définissez `SEED_PASSWORD` |
