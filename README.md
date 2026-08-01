# SecureChat

Messagerie web avec inscription, approbation administrateur et salons — application Next.js réelle avec base PostgreSQL. Aucune donnée de démo.

## Fonctionnement

- **Utilisateurs** : créent un compte avec un pseudo + un code PIN à 6 chiffres (haché en base). Le compte reste « en attente » tant que l'admin ne l'approuve pas.
- **Admin** : pas de création de compte — il se connecte avec le code PIN administrateur (onglet « Admin » sur l'accueil). Le compte admin est créé automatiquement au premier login. Il a accès à tout : approbation/refus des demandes, bannissement, création de salons.
- **Messagerie réelle** : messages persistés en base (DM + salons), partagés entre tous les comptes approuvés.
- **Messages éphémères** : supprimés côté serveur 10 secondes après l'envoi.
- **Sécurité** : PIN haché (bcrypt), session JWT en cookie httpOnly, verrouillage 15 min après 5 tentatives échouées.

## Déploiement (Vercel)

1. Importer le repo dans Vercel
2. Ajouter une base **Postgres** au projet (Storage → Create Database) — `POSTGRES_URL` est injectée automatiquement
3. Déployer. C'est tout : les tables sont créées automatiquement au premier accès.

### Variables d'environnement (optionnelles)

| Variable | Rôle | Défaut |
|---|---|---|
| `ADMIN_PIN` | Code PIN de connexion admin (6 chiffres) | `763609` |
| `JWT_SECRET` | Secret de signature des sessions | dérivé de l'URL de la base |

**Recommandé en production** : définir `ADMIN_PIN` (pour ne pas garder le PIN par défaut) et `JWT_SECRET` (chaîne aléatoire longue).

## Développement local

```
npm install
cp .env.example .env.local   # renseigner POSTGRES_URL
npm run dev
```
