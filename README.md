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

## Commandes utiles

| Commande | Rôle |
|---|---|
| `npm run dev` | Lance le serveur (port 3000) et l'interface (port 5173) |
| `npm run typecheck` | Vérifie le code TypeScript |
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
