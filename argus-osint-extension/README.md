# Argus — extension OSINT de pivot

Extension navigateur (Manifest V3) pour analystes : elle **reconnaît un indicateur**
(IP, domaine, URL, e-mail, hash, portefeuille crypto, CVE, ASN, pseudonyme…),
propose **les bons outils OSINT pour ce type précis**, **extrait tous les indicateurs
d'une page ou d'un texte collé**, et construit un **dossier d'enquête exportable**
en Markdown, CSV, JSON ou STIX 2.1.

Tout se passe dans le navigateur : **aucun serveur, aucune télémétrie, aucune clé d'API**.

| Clair | Sombre |
|---|---|
| ![Panneau Argus en thème clair](docs/capture-panneau-clair.png) | ![Panneau Argus en thème sombre](docs/capture-panneau-sombre.png) |

---

## Pourquoi

Un pivot OSINT, en pratique, c'est toujours la même corvée : copier une valeur,
deviner de quel type elle est, se souvenir de l'outil adapté, reconstruire l'URL à
la main, recommencer pour la source suivante — et finir par perdre la trace de ce
qu'on a déjà consulté.

Argus supprime les quatre étapes intermédiaires. Vous sélectionnez, il détecte, il
propose, il archive.

## Ce que ça fait

- **Détection de type** sur 21 familles d'indicateurs (plus le texte libre), avec validation réelle :
  somme de contrôle bech32 pour les adresses Bitcoin, mod-97 pour les IBAN, bornes
  géographiques pour les coordonnées, plages réservées signalées pour les IPv4.
- **Dé-neutralisation automatique** : `hxxps://mechant[.]xyz`, `victime[at]cible[.]fr`
  ou `1.2.3[.]4` sont compris tels quels — et re-neutralisés d'un clic pour être
  recollés sans risque dans un ticket.
- **129 sources publiques** classées par usage (réputation, infrastructure,
  enregistrement, archives, réseaux sociaux, blockchain, vulnérabilités,
  géolocalisation, bacs à sable, dorks Google), filtrées selon le type détecté.
- **Extraction en masse** : « Analyser la page active » ratisse le texte visible,
  les liens, les métadonnées *et les commentaires HTML* ; « Extraire du texte collé »
  fait de même sur un journal, un e-mail ou un rapport.
- **Dossier d'enquête** : indicateurs dédoublonnés, annotés, horodatés, avec notes
  libres, puis export **Markdown** (rapport prêt à coller), **CSV** (tableur, avec
  neutralisation de l'injection de formule), **JSON**, **STIX 2.1** (MISP/OpenCTI)
  ou **liste d'IOC neutralisés**.
- **Sources personnalisées** : branchez votre instance CTI interne avec un gabarit
  `https://cti.interne/recherche?q={q}`.
- **Menu contextuel et raccourcis** : clic droit sur une sélection, un lien ou une
  image ; `Alt+Shift+A` ouvre le panneau, `Alt+Shift+E` analyse la page.

## Installation

```bash
git clone https://github.com/phenix18/chat.git
cd chat/argus-osint-extension
npm run build          # produit dist/chrome et dist/firefox (+ archives .zip)
```

- **Chrome / Edge / Brave / Opera** : `chrome://extensions` → activer le *mode
  développeur* → **Charger l'extension non empaquetée** → choisir `dist/chrome`.
- **Firefox 115+** *(support expérimental)* : `about:debugging#/runtime/this-firefox`
  → **Charger un module complémentaire temporaire** → choisir `dist/firefox/manifest.json`.
  Firefox n'implémente pas `chrome.sidePanel` : le panneau s'ouvre dans la barre
  latérale native ou, à défaut, dans un onglet.

Aucune étape d'installation de dépendances : le projet est en JavaScript natif,
sans bundler et sans `node_modules` (Node n'est utilisé que pour les scripts).

## Utilisation

1. Sélectionnez une valeur dans une page → **clic droit → Argus OSINT → Analyser**.
2. Le panneau s'ouvre, le type est identifié, les pivots pertinents s'affichent
   groupés par catégorie. Un clic ouvre la source dans un onglet d'arrière-plan.
3. Onglet **Extraction** → « Analyser la page active » pour récolter tous les
   indicateurs, cocher ceux qui comptent, **Ajouter au dossier**.
4. Onglet **Dossier** → annotez, puis exportez au format voulu.

### Permissions demandées

| Permission | Pourquoi |
|---|---|
| `contextMenus` | entrée « Argus OSINT » au clic droit |
| `storage` | dossiers, réglages et historique, **en local uniquement** |
| `sidePanel` | panneau d'enquête |
| `scripting` + `activeTab` | lire le contenu de l'onglet **au moment où vous cliquez** |
| `optional_host_permissions` | *facultatif* : rend « Analyser la page » fiable sur tous les onglets, à accorder depuis les réglages |

Il n'y a **aucune** `host_permissions` large par défaut — c'est vérifié
automatiquement par `npm run check`.

## Confidentialité

Argus n'émet aucune requête réseau de lui-même. Une source n'est jamais interrogée
en arrière-plan : elle est **ouverte dans un onglet** quand vous le demandez, avec
la visibilité et les cookies de votre navigateur habituel. Concrètement :

- pas de serveur, pas de compte, pas de télémétrie, pas de mise à jour distante ;
- les dossiers, notes et l'historique restent dans `chrome.storage.local` ;
- « Tout effacer » (réglages → Données) purge réellement l'ensemble.

Corollaire à connaître : ouvrir un pivot vous expose auprès du service consulté,
comme n'importe quelle visite. Pour une investigation sensible, utilisez un profil
navigateur dédié.

## Cadre d'usage

Argus n'ouvre que des sources publiques et ne contourne aucun contrôle d'accès.
Deux exclusions sont volontaires dans le catalogue :

- **la reconnaissance faciale de personnes physiques** ;
- **les services dont la finalité est de restituer des mots de passe en clair**
  issus de fuites (les services de *notification* de compromission, comme Have I
  Been Pwned, restent présents).

La collecte de données personnelles reste soumise au RGPD : limitez-vous au
nécessaire, documentez la finalité dans les notes du dossier, purgez à la clôture.

## Développement

```bash
npm run check     # syntaxe JS, cohérence du manifeste, locales, conformité CSP des pages
npm test          # 42 tests unitaires (node:test) sur la détection, les sources, l'export, le stockage
npm run verify    # les deux
npm run build     # paquets dist/chrome et dist/firefox
npm run icons     # régénère les icônes PNG (générateur maison, sans dépendance)
node scripts/smoke.mjs   # charge réellement l'extension dans Chromium (Playwright, facultatif)
```

Le test de fumée est le garde-fou le plus utile : il démarre Chromium avec
l'extension chargée, vérifie l'enregistrement du service worker, l'aller-retour de
messages, la persistance, le rendu des trois pages et l'absence d'erreur console.
Il s'ignore proprement si Playwright n'est pas installé.

### Organisation

```
manifest.json              manifeste MV3 (Chrome) ; la variante Firefox est générée au build
_locales/{fr,en}/          libellés du magasin et du gestionnaire d'extensions
src/lib/
  patterns.js              regex, validateurs (bech32, IBAN, plages privées), refang/defang
  detectors.js             détection de type + extraction en masse avec masquage des plages
  sources.js               catalogue des 129 sources et des dorks
  storage.js               chrome.storage.local + repli mémoire (donc testable sous Node)
  export.js                Markdown, CSV, JSON, STIX 2.1, liste neutralisée
  ui.js                    aides DOM sans innerHTML
src/background/            service worker : menus, raccourcis, routage, ouverture d'onglets
src/content/collector.js   fonction injectée à la demande (activeTab), sans état
src/sidepanel/             panneau d'enquête (4 onglets)
src/popup/                 accès rapide
src/options/               réglages, catalogue, sources maison, sauvegarde/restauration
scripts/                   gen-icons, check, build, smoke
tests/                     node:test
```

### Choix techniques

- **Aucune dépendance d'exécution ni de build.** Les modules ES sont chargés
  directement par le navigateur ; le service worker est déclaré `"type": "module"`.
- **Le contenu analysé n'est jamais injecté en HTML** : l'interface se construit
  par `document.createElement`, jamais par `innerHTML` — une page piégée ne peut
  pas exécuter de code dans le panneau.
- **L'extraction masque les plages déjà consommées** : un SHA-256 n'est jamais
  redécoupé en MD5, un domaine n'est pas ré-extrait de l'URL qui le contient.
- **Le collecteur de page est volontairement bête** (il ne fait que collecter du
  texte) : toute la logique d'extraction vit côté service worker, avec le même
  moteur que le reste — donc testée une seule fois.

### Limites connues

- Les adresses Bitcoin *legacy* (`1…`, `3…`) sont validées par jeu de caractères et
  longueur, pas par somme de contrôle base58 (elle exige un double SHA-256, dont
  l'API navigateur est asynchrone). Les adresses bech32 (`bc1…`), elles, sont
  entièrement vérifiées.
- Les suffixes `.md`, `.sh`, `.py`, `.pl`, `.rs`, `.zip` et `.mov` sont lus comme
  des extensions de fichier, pas comme des TLD : arbitrage assumé et documenté dans
  `src/lib/patterns.js`.
- Téléphones, IBAN, coordonnées, ASN et adresses MAC sont exclus de l'extraction en
  masse par défaut (trop de faux positifs) ; à activer dans les réglages.
- Support Firefox expérimental : le manifeste est généré, mais l'ergonomie du
  panneau reste pensée pour le *side panel* de Chromium.

## Licence

MIT — voir [LICENSE](LICENSE).
