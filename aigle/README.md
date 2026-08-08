# Aigle — Outil d'analyse forensique CDR & Orange Money

**Aigle** est un moteur d'analyse multidimensionnelle pour fichiers **CDR** (appels téléphoniques)
et **transactions Orange Money**. Il importe des fichiers CSV, sélectionne un **numéro pivot**
(appelant ou appelé, émetteur ou destinataire) et produit automatiquement statistiques, relations,
temporalité, géographie, terminaux, anomalies et graphe relationnel.

L'outil fonctionne **100 % côté navigateur** : aucun fichier n'est transmis à un serveur.
Les CDR étant des données sensibles, cette conception garantit qu'elles ne quittent jamais le poste de l'analyste.

## Lancement

Aucune installation, aucun build. Ouvrez simplement **`index.html`** dans un navigateur récent
(Chrome, Edge, Firefox). Trois fichiers suffisent :

```
aigle/
├─ index.html      # interface + tokens de design + base du moteur
├─ engine.js       # calculs (qualité, pivot, réseau, anomalies, exports…)
├─ views.js        # rendu des onglets
└─ exemples/       # jeux de données fictifs pour tester
   ├─ cdr_demo.csv
   └─ orange_money_demo.csv
```

Pour tester : onglet **Import & qualité** → charger les deux fichiers de `exemples/`,
puis choisir le pivot `70010203`.

## Principes d'analyse (garde-fous)

Aigle produit des **constatations factuelles**, jamais des conclusions criminelles.

- « Le numéro a été observé dans cette zone » — pas « cette personne habite ici ».
- Les scores et profils (relais, force de relation…) sont des **indicateurs de priorisation
  de l'analyse humaine**, ni preuve de fraude ni d'infraction.
- On ne confond pas *transaction*, *compte*, *numéro* et *personne*.
- Les données originales ne sont jamais modifiées : `numero_original` et `numero_normalise`
  sont conservés côte à côte.

## Fonctionnalités par onglet

| Onglet | Contenu |
|---|---|
| **Dossiers** | Affaires → protagonistes → numéros multiples. Un pivot peut agréger tous les numéros d'un protagoniste. |
| **Import & qualité** | Import CSV CDR + OM, détection automatique des colonnes (alias), rapport qualité (dates illisibles, doublons, % IMEI, % géoloc…), table des types de transactions observés. |
| **Recherche** | Recherche normalisée par numéro, protagoniste ou dossier. |
| **Fiche pivot** | Volumétrie appels IN/OUT, durées, contacts distincts, jours actifs, réciprocité, flux OM, force de relation par contact. |
| **Corrélations** | Numéros partagés et contacts communs entre dossiers. |
| **Chronologie** | Timeline unifiée appels + transactions, triée, filtrée par pivot. |
| **Graphe relationnel** | NODES/EDGES niveau 1, épaisseur ∝ interactions. |
| **Localisation** | Cellules/localités distinctes positionnées, zone de présence estimée. |
| **Analyse temporelle** | Heatmap jour × heure, tranches horaires (00–04…20–24), zone de présence nocturne / diurne. |
| **IMEI / IMSI** | MSISDN↔IMEI↔IMSI, détection multi-IMEI (changement de terminal) et IMEI partagé. |
| **Flux Orange Money** | Solde net par compte, réciprocité, détection de **profil compte relais**. |
| **Anomalies & scores** | Indicateurs (nocturne, retransfert rapide, relais, IMEI multiples…) + **score analytique de priorité 0–100**. |
| **Rapport** | Synthèse imprimable (PDF via impression) + export JSON. |

## Normalisation des numéros (Burkina Faso)

Les formats `+226XXXXXXXX`, `00226XXXXXXXX`, `226XXXXXXXX`, `0XXXXXXXX` et `XXXXXXXX`
sont ramenés à une forme canonique à 8 chiffres pour le rapprochement, **sans détruire la valeur
originale**. Le code pays est configurable (`A.state.countryCode`).

## Exports

- **CDR normalisé** (CSV) — original + normalisé côte à côte.
- **Flux Orange Money** (CSV) — envoyé/reçu/net, correspondants, retransferts, profil relais.
- **Scores** (CSV).
- **Export JSON** — pivot, statistiques, nodes/edges, qualité, anomalies, scores, corrélations,
  exploitable par D3.js, Cytoscape.js, Gephi, Neo4j…

## Format des fichiers attendus

CSV délimité par `;`, `,` ou tabulation (détection automatique, guillemets gérés).
Les en-têtes sont reconnus via des **alias** (voir `A.cdrAliases` / `A.omAliases` dans `index.html`) :

- **CDR** : date, heure, appelant, appelé, durée, type, IMEI, IMSI, cellule, MAT, localité, latitude, longitude, opérateur.
- **Orange Money** : date, heure, expéditeur, destinataire, montant, frais, type/code, canal, agent, solde, référence, statut.

L'ordre des colonnes est libre.

## Correspondance avec les cahiers des charges

Aigle implémente les deux prompts fournis :

- *Moteur d'analyse CDR Forensic* — importation & normalisation, table CDR normalisée, analyse
  pivot, correspondants, force de relation, réciprocité, temporalité, communications nocturnes,
  IMEI/IMSI, cellule/MAT, localisation, zones de présence, patterns, réseau niveau 1, graphe
  NODES/EDGES, exports, tableau de bord, timeline, filtres, qualité des données, rapport.
- *Analyse forensique des CDR Orange Money* — inspection de structure, normalisation, types de
  transactions observés, profil par numéro, relations émetteur→destinataire, flux réciproques,
  comptes relais, transactions rapides, analyse des montants, temporelle et nocturne, anomalies,
  score analytique de priorité, qualité des données, rapport final.

Les évolutions serveur/mobile décrites dans les prompts (API REST, PostgreSQL, écrans mobiles)
constituent une cible ultérieure ; la présente version couvre le moteur d'analyse complet en local.
