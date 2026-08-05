# SecureShare

Plateforme web mobile-first de partage de fichiers (Word, PDF, image, audio, vidéo) protégés par un code PIN — application Next.js réelle avec base PostgreSQL, inscription, approbation administrateur et consultation en ligne des fichiers reçus. Aucune donnée de démo : tout est persisté en base et fonctionnel de bout en bout.

## Fonctionnement

- **Utilisateurs** : créent un compte avec un pseudo + un code PIN à 6 chiffres (haché en base, jamais stocké en clair). Le compte reste « en attente » tant que l'admin ne l'approuve pas — seuls les comptes approuvés peuvent s'envoyer des fichiers entre eux.
- **Admin** : pas de bouton visible sur l'accueil — l'accès est caché : il faut taper 5 fois sur le logo de l'app pour faire apparaître l'écran de connexion administrateur, puis entrer le code PIN admin (`763609` par défaut, modifiable ensuite). Le compte admin est créé automatiquement au premier login.
- **Droits d'accès** : l'admin peut approuver/refuser/bannir des comptes, promouvoir un utilisateur au rôle administrateur (ou le rétrograder — impossible de rétrograder le dernier admin), créer directement un compte pré-approuvé, bloquer des adresses IP et supprimer un compte.
- **Envoi de fichiers** : un utilisateur approuvé choisit un destinataire (parmi les comptes approuvés), un fichier (Word, PDF, image, audio ou vidéo), et définit un **code PIN de partage à 6 chiffres** propre à cet envoi (différent du PIN de connexion). Options : autoriser ou non le téléchargement (sinon aperçu seul), lecture unique (le fichier devient inaccessible après la première consultation), expiration (jamais / 1h / 24h / 3j / 7j).
- **Réception & consultation** : le destinataire voit le fichier apparaître dans « Reçus », entre le code PIN pour le déverrouiller, puis le consulte directement dans le navigateur — image, audio et vidéo en lecteur intégré, PDF en aperçu intégré ; les fichiers Word proposent un téléchargement (pas d'aperçu natif dans le navigateur).
- **Révocation** : l'expéditeur peut révoquer un partage à tout moment depuis « Envoyés », coupant immédiatement l'accès du destinataire.
- **Sécurité** : PIN de compte et PIN de partage hachés (bcrypt), session JWT en cookie httpOnly, verrouillage 15 min après 5 tentatives échouées (sur le compte comme sur un partage donné), blocage par IP, fichiers stockés en base (pas de lien public devinable).

### Limite importante — taille des fichiers

Pour rester « zéro configuration » (aucun stockage externe à brancher pour démarrer), les fichiers sont stockés directement dans PostgreSQL. La taille maximale par fichier est réglable par l'admin (1 à 20 Mo, 4 Mo par défaut) mais reste contrainte par la limite de taille de requête des fonctions serverless Vercel. Pour des vidéos plus lourdes en production, il est recommandé de brancher un stockage blob externe (Vercel Blob, S3...) à la place de la colonne `file_data`.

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
