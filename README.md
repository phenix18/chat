# SecureChat

Messagerie instantanée mobile sécurisée avec authentification PIN, panneau administrateur, messages éphémères, salons et envoi de médias.

## Fonctionnalités

- **Verrouillage PIN** : écran de verrouillage au démarrage avec clavier numérique
- **Rôles utilisateur** : admin (`0000`) et utilisateur standard (`1234`)
- **Panneau admin** : bannir/débloquer des utilisateurs, fermer le site pour tous
- **Messages éphémères** : auto-destruction après 10 secondes avec barre de progression
- **Salons** : canaux de groupe avec statut ouvert/verrouillé
- **Envoi de médias** : simulation de fichiers médias dans les conversations
- **Protections** : anti-capture d'écran, anti-copier/coller, menu contextuel désactivé
- **PWA** : Progressive Web App prête à être installée

## Utilisation

1. Ouvrir `index.html` dans un navigateur
2. Saisir le PIN :
   - **Admin** : `0000` → accès au panneau de gestion
   - **User** : `1234` → accès limité aux conversations
3. Naviguer entre les onglets Messages / Salons / Réglages
4. Ouvrir une conversation, envoyer des messages (texte, éphémère ou média)

## Structure

```
secure-chat-app/
├── index.html      # Point d'entrée
├── style.css       # Styles responsive
├── app.js          # Logique JavaScript
├── manifest.json   # Configuration PWA
└── README.md       # Documentation
```

## Déploiement

Ce projet est 100% frontend (HTML/CSS/JS vanilla). Il peut être hébergé sur :
- GitHub Pages
- Netlify
- Vercel
- N'importe quel serveur web statique

## Avertissement

Cette application est un prototype de démonstration. Les protections anti-copie sont implémentées côté client et ne constituent pas une sécurité absolue. Pour une utilisation en production, un backend avec chiffrement E2E réel (Signal Protocol, etc.) et une authentification serveur sont nécessaires.
