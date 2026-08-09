# ANALYSTE — site mobile web

Site mobile web reproduisant le design **« ANALYSTE — Extraction & analyse forensique mobile »** :
une application de forensique mobile (extraction et analyse de données d'un téléphone dans le
cadre d'un dossier d'enquête). Les 9 maquettes du design d'origine sont ici transformées en un
**vrai parcours mobile navigable et interactif**.

> ⚠️ Contenu de démonstration. Toutes les données (dossier `CASE-2024-0417`, messages, IMEI,
> hashs…) sont fictives et servent uniquement à illustrer l'interface.

## Aperçu

| Écran | Contenu |
|------|---------|
| 01 · Connexion appareil | Choix de la méthode de connexion (USB/Wi‑Fi/Bluetooth), appareil détecté |
| 02 · Type d'extraction | Sélection (complète / rapide / ciblée) + modules de données |
| 03 · Progression | Anneau de progression animé, étapes, journal terminal en direct |
| 04 · Tableau de bord | Statistiques, catégories, dossiers récents |
| 05 · Messages | Recherche, filtres de statut, liste des messages |
| 06 · Filtres avancés | Feuille inférieure (statut, période, application, mot‑clé) |
| 07 · Détail | Message + métadonnées forensiques (source, offset, hash…) |
| 08 · Rapport / export | Sections à inclure, format, traçabilité, signature |
| 09 · Appareil verrouillé | Méthodes alternatives (ISP, JTAG, chip‑off…) |

## Interactivité

- Navigation par barre d'onglets (Connexion · Dossier · Données · Rapport) et parcours pas‑à‑pas.
- Sélection du type d'extraction et bascule des modules.
- Progression **animée** (pourcentage, temps restant, étapes, terminal), avec pause/reprise.
- Filtrage des messages par statut, recherche plein texte et feuille de filtres avancés.
- Ouverture du détail d'un message avec ses métadonnées.
- Sélection des sections et du format de rapport.

## Structure

Projet statique autonome, à la racine du dépôt :

```
index.html      # point d'entrée
styles.css       # thème et mise en page
app.js           # données, écrans, navigation, interactions
manifest.json    # métadonnées PWA
```

## Technique

- **HTML / CSS / JavaScript** natifs, sans dépendance ni build.
- Design fidèle : thème sombre `#0b0e13`, accent cyan `#22d3ee`, polices *IBM Plex Sans / Mono*.
- Mobile‑first : plein écran sur téléphone, cadre d'appareil centré sur grand écran.
  Zones sûres (`env(safe-area-inset-*)`), installable en PWA via le manifeste.

## Lancer en local

Ouvrez `index.html` dans un navigateur, ou servez le dossier :

```bash
python3 -m http.server 8000
# puis http://localhost:8000  (idéalement en mode responsive / téléphone)
```
