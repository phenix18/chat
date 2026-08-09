# SecureChat

Messagerie web mobile-first pour chat instantané et éphémère (façon WhatsApp) — application Next.js réelle avec base PostgreSQL, inscription, approbation administrateur, salons et droits d'accès. Aucune donnée de démo : tout est persisté en base et fonctionnel de bout en bout.

## Fonctionnement

- **Utilisateurs** : créent un compte avec un pseudo + un code PIN à 6 chiffres (haché en base, jamais stocké en clair). Le compte reste « en attente » tant que l'admin ne l'approuve pas.
- **Admin** : pas de bouton visible sur l'accueil — l'accès est caché : il faut taper 5 fois sur le logo de l'app pour faire apparaître l'écran de connexion administrateur, puis entrer le code PIN admin (`763609` par défaut, modifiable ensuite). Le compte admin est créé automatiquement au premier login.
- **Droits d'accès** : l'admin peut approuver/refuser/bannir des comptes, promouvoir un utilisateur au rôle administrateur (ou le rétrograder — impossible de rétrograder le dernier admin), autoriser un utilisateur précis à créer des salons, créer directement un compte pré-approuvé, et supprimer un compte.
- **Réglages du site** : depuis le panneau d'administration, l'admin peut changer le nom du site, la durée des messages éphémères, activer/désactiver l'inscription libre, et changer le code PIN administrateur — le tout stocké en base, sans variable d'environnement à modifier.
- **Messagerie réelle** : messages persistés en base (messages directs + salons), partagés entre tous les comptes approuvés, avec liste de conversations, salons ouverts/verrouillés et création de salons pour les utilisateurs autorisés.
- **Messages éphémères** : supprimés côté serveur après la durée configurée par l'admin (10 s par défaut).
- **Sécurité** : PIN haché (bcrypt), session JWT en cookie httpOnly, verrouillage 15 min après 5 tentatives échouées, PIN admin haché en base et changeable uniquement en le confirmant.

## Déploiement (Vercel)

1. Importer le repo dans Vercel
2. Ajouter une base **Postgres** au projet (Storage → Create Database) — `POSTGRES_URL` est injectée automatiquement
3. Déployer. C'est tout : les tables sont créées automatiquement au premier accès.

### Variables d'environnement (optionnelles)

| Variable | Rôle | Défaut |
|---|---|---|
| `ADMIN_PIN` | Code PIN admin utilisé uniquement à la toute première connexion (avant qu'un PIN ne soit enregistré en base) | `763609` |
| `JWT_SECRET` | Secret de signature des sessions | dérivé de l'URL de la base |

**Recommandé en production** : définir `JWT_SECRET` (chaîne aléatoire longue), puis changer le code PIN admin depuis le panneau d'administration dès la première connexion (le nouveau PIN est stocké haché en base et prend le pas sur `ADMIN_PIN`).

## Développement local

```
npm install
cp .env.example .env.local   # renseigner POSTGRES_URL
npm run dev
```

## Autres projets de ce dépôt

- [`argus-osint-extension/`](argus-osint-extension/) — **Argus**, extension navigateur
  (Manifest V3) de pivot OSINT : détection d'indicateurs, ouverture des bonnes sources
  publiques en un clic, dossier d'enquête exportable (Markdown, CSV, JSON, STIX 2.1).
  Projet indépendant de SecureChat, sans dépendance et entièrement local.
