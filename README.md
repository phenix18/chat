# SecureChat

Messagerie web avec inscription, approbation administrateur et salons — application Next.js réelle (pas de démo, pas de comptes en dur), avec base de données PostgreSQL.

## Fonctionnalités

- **Inscription réelle** : pseudo + code PIN à 6 chiffres (haché en base, jamais stocké en clair)
- **Approbation admin** : tout nouveau compte reste `pending` tant qu'un administrateur ne l'approuve pas
- **Premier compte = admin** : le tout premier compte créé sur une base vide est automatiquement admin et approuvé
- **Panneau admin** : approuver/refuser les demandes, bannir/débloquer des comptes, créer des salons
- **Messagerie réelle** : messages persistés en base, échangés entre comptes approuvés (DM et salons)
- **Messages éphémères** : suppression automatique côté serveur 10 secondes après l'envoi
- **Sécurité** : PIN haché (bcrypt), session signée (JWT en cookie httpOnly), verrouillage du compte après 5 tentatives échouées

## Architecture

- **Frontend/Backend** : Next.js (App Router), routes API sous `app/api/*`
- **Base de données** : PostgreSQL (Vercel Postgres en production)

## Configuration

1. Copier `.env.example` en `.env.local` et renseigner :
   - `POSTGRES_URL` — fournie automatiquement si une base Vercel Postgres est liée au projet
   - `JWT_SECRET` — chaîne aléatoire longue pour signer les sessions
2. Installer les dépendances : `npm install`
3. Initialiser le schéma de base de données : `npm run db:init`
4. Lancer en local : `npm run dev`

## Déploiement (Vercel)

1. Importer le repo dans Vercel
2. Ajouter une base **Vercel Postgres** au projet (Storage → Create Database) — `POSTGRES_URL` est injectée automatiquement
3. Définir la variable d'environnement `JWT_SECRET`
4. Après le premier déploiement, exécuter `npm run db:init` (localement avec `POSTGRES_URL` pointant vers la base de prod, ou via `vercel env pull` + le script) pour créer les tables
5. Créer le premier compte depuis l'app : il devient automatiquement administrateur
