# DCC Random Dungeon — Générateur de donjon solo (Dungeon Crawl Classics)

Générateur procédural de donjon pour **Dungeon Crawl Classics (DCC RPG)** en solo, pensé pour un groupe de 4 aventuriers (Guerrier, Voleur, Mage, Clerc). L'application est une webapp statique (HTML/CSS/JavaScript) accompagnée d'un mini serveur Python local pour servir les fichiers JSON et ouvrir la page dans le navigateur.

Le donjon se construit **sur une grille 9×9** au fil de l'exploration : on tire d'abord le *flavor* du donjon (étape I), puis la première zone, et chaque porte franchie génère la zone voisine au bon endroit. L'interface est conçue **mobile d'abord** pour un Google Pixel 7A (viewport 412 × 915 px) tout en restant confortable sur desktop.

Les tables de génération sont dérivées du **Dungeon Generator v1.0.3** de **Gustavo Coelho**, adaptées pour DCC (voir la section [Attribution des tables et licences](#attribution-des-tables-et-licences)).

---

## Fonctionnalités

- **Étape I — Flavor & réglages** : niveau du groupe (1–9), nombre de PJ (1–8), profondeur (Court 6–8, Moyen 9–11, Grand 12–15 zones) puis tirage de l'enveloppe du donjon — type (`dungeon_type` 2d6), construction (`construction_type` 1d6), état (`construction_status` 1d8), localisation (`dungeon_location` 2d6) et profondeur cible. Le flavor est relançable tant que la première zone n'est pas tirée ; il est ensuite verrouillé avec les réglages (changer la profondeur avant le départ invalide le flavor).
- **Carte 9×9** : une zone par case, première zone au centre `(4,4)`, icône selon le type (Salle/Couloir) et la forme (rectangle, cercle, triangle, croix, pentagone, hexagone, linéaire) avec numéro de zone. Grille pleine largeur sur mobile (≈ 45 px par case sur Pixel 7A), portes en médaillons avec badges de statut.
- **Portes et exploration** :
  - taper une porte en attente génère la zone voisine (1 tour) et la sélectionne ; la nouvelle zone garde une porte arrière garantie vers la précédente ;
  - 2 tirages d'issues pour une Salle, 1 pour un Couloir ; direction d'entrée, doublons, hors-grille et murs pleins sans porte en attente sont ignorés ;
  - **toutes les portes en attente qui visaient la même case sont conservées** quand la zone est générée : elles deviennent des passages vers la nouvelle zone, même sans tirage réciproque, ce qui crée naturellement des boucles ;
  - la première zone est relancée tant qu'elle n'a aucune porte réelle ;
  - **Fausse porte** : indiscernable d'une porte normale jusqu'au clic, où elle se révèle être un mur plein (0 tour, aucune zone) ;
  - **passage secret** : Fouiller les murs (1 tour, relançable) puis 2d6 sur 10+ ouvre un passage vers une case voisine vide, cliquable comme une porte.
- **Actions de zone** : la fiche sous la grille liste d'abord les **actions à faire** (portes non explorées en grands boutons, Butin de victoire, Fouiller/Déclencher un piège, Fouiller les murs) puis les **actions réalisées** avec leurs résultats et les passages explorés vers les zones voisines, avant le descriptif détaillé. Toutes les zones visitées restent cliquables.
- **Contenu DCC** : structure couloir/salle (`dungeon_element` 1d6), taille, forme spéciale, contenu des salles en 1d3 tirages (couloir : 1 tirage), atmosphère avec table `sounds` si nécessaire, éléments spéciaux chaînés (fontaines, autels/runes, salles meublées…).
- **Bestiaire et trésors** : catégories de rencontres (2d8), monstres filtrés par niveau (1–9), effectifs (1d6), règle `solo_boss`, réaction initiale (1d10) et note de négociation ; butin de victoire par palier de niveau (`treasure_type` 1d8, objet magique dédié aux niveaux 1–2).
- **Temps, lumière et tension** : 1 tour = 10 minutes, torche = 6 tours, lanterne = 24 tours, malus sans lumière, recherche de pièges impossible dans l'obscurité ; jet de tension 1d6 (1 = rencontre errante avec butin, 2 = bruit inquiétant). Bandeau de statut collant et feuilles « Temps & Lumière » / « Tension ».
- **Oracle solo (1d20)** : probabilités de −4 à +4, verdicts gradués et rebondissements sur 1, 10 ou 20 naturel, accessible par un bouton flottant d20 ouvrant une feuille dédiée ; dernier résultat conservé.
- **Journal et flavor détaillé** : consultables dans des feuilles coulissantes (bottom sheets) avec fermeture par bouton, Échap ou tap sur le fond.
- **Sauvegarde locale** : snapshot JSON versionné dans `localStorage` (`dcc-exploration-v1`), réécrit après chaque action (flavor, grille, portes, actions, compteurs, tension, journal, oracle, zone sélectionnée). Une sauvegarde illisible ou d'une version inconnue repart proprement sur une nouvelle exploration. **Réinitialiser** (dès l'étape II, modale de confirmation) revient à l'étape I en effaçant l'exploration, mais conserve le thème et les réglages Niveau/PJ/Profondeur.
- **Thèmes clair / sombre** : thème clair **« Parchemin »** par défaut et thème sombre **« Torche »**, interrupteur accessible dans l'en-tête, choix mémorisé (`dcc-theme`).

Le vocabulaire du domaine est fixé dans [`GLOSSARY.md`](GLOSSARY.md) et les décisions structurantes dans [`docs/adr/`](docs/adr/). La logique complète de la boucle de jeu DCC reste décrite dans [`regles.md`](regles.md).

---

## Lancement

### Prérequis

- **Python 3** (testé avec Python 3.11 et 3.13)
- Un navigateur web moderne (Chrome, Edge, Firefox)

### Windows

Double-cliquez sur **`start.cmd`** ou lancez-le depuis un terminal :

```bat
start.cmd
```

Le script démarre le mini serveur local et ouvre automatiquement `http://127.0.0.1:8000/index.html`. Si le port 8000 est occupé, le serveur essaie automatiquement les ports suivants (8001, 8002, …).

### Autres systèmes / ligne de commande

```bash
python server.py
```

Options disponibles :

```bash
python server.py 8080            # choisir le port de départ
python server.py --no-browser    # ne pas ouvrir le navigateur
```

> **Important** : ne pas ouvrir `index.html` directement en `file://`. Les modules ES et `fetch()` des fichiers JSON nécessitent un serveur HTTP local.

---

## Structure du projet

| Fichier | Rôle |
| --- | --- |
| `index.html` | Coquille HTML, sprite d'icônes SVG et conteneurs des vues |
| `app.js` | Interface : rendu de la grille et des fiches, feuilles, modale, événements, thème |
| `exploration.js` | Moteur d'exploration pur : état, portes convergentes, actions, oracle, snapshot |
| `styles.css` | Thèmes « Parchemin » / « Torche », polices et composants de contenu |
| `styles-app.css` | Mise en page mobile-first : en-tête, statut collant, grille 9×9, fiches, feuilles |
| `script.js` | Tables, dés, rencontres, trésors et génération du socle des zones |
| `assets/` | Favicon et polices embarquées (Alegreya, Cinzel) avec leurs licences |
| `tests/` | Tests Node.js du moteur d'exploration (`exploration.test.mjs`) |
| `GLOSSARY.md` | Langage ubiquitaire du projet (zone, porte en attente, flavor…) |
| `docs/adr/` | Décisions d'architecture (grille 9×9, portes, sauvegarde locale) |
| `dungeon_generator_dcc.json` | Tables principales du donjon (adaptées DCC) |
| `dungeon_generator_dcc_loot.json` | Tables de trésors par palier de niveau |
| `dungeon_generator_dcc_monsters.json` | Bestiaire DCC par catégorie |
| `server.py` | Mini serveur HTTP local (MIME explicites dont `.woff2`, port de repli, ouverture du navigateur) |
| `start.cmd` | Lanceur Windows |
| `regles.md` | Règles d'utilisation et d'enchaînement de la boucle solo |
| `archive/` | Documents sources locaux (non publiés dans le dépôt) |

---

## Tests

```bash
node --test tests/exploration.test.mjs
```

Le moteur et l'interface ont été vérifiés avec :

- **10 tests Node.js** du moteur (`exploration.js`) : étape I et verrouillage, première zone garantie, invariants de grille sur exploration aléatoire (une zone par case, portes réciproques, portes en attente vers des cases vides), convergence de portes et boucles, passage secret convergent, fausses portes, pièges, butin, fouille des murs relançable, tension, oracle, reset et snapshot versionné ;
- **3000 générations** de zones via l'ancien `generateNextRoom` pour vérifier la non-régression des tables ;
- **parcours complet dans Chrome headless** en viewport Pixel 7A 412 × 915 : réglages, flavor, changement de profondeur, exploration de 8 zones, fausse porte, piège sans lumière puis avec torche, butin, piège, fouille des murs et passage secret, feuilles Temps/Tension/Oracle/Journal/Flavor, annulation puis confirmation du reset, persistance après rechargement et récupération d'une sauvegarde corrompue ;
- **audit axe-core** (WCAG 2.0/2.1/2.2 A/AA) sans violation sur les étapes I et II, les feuilles et la modale, en thèmes clair et sombre ; aucun débordement horizontal à 360 px ;
- rendu contrôlé à 360 px, 412 × 915 (Pixel 7A), 768 px et 1440 px, dans les deux thèmes.

---

## Attribution des tables et licences

### Tables originales

Les tables de base, la structure du donjon et la compilation initiale sont issues de :

- **Dungeon Generator v1.0.3** — compilé par **Gustavo Coelho**
- Source indiquée dans les métadonnées : <http://casalgeek.com>
- Licence : **Creative Commons Attribution – Partage dans les mêmes conditions 4.0 International (CC BY-SA 4.0)**
- Texte de la licence : <https://creativecommons.org/licenses/by-sa/4.0/>

### Adaptation DCC

Les fichiers JSON de ce dépôt (`dungeon_generator_dcc.json`, `dungeon_generator_dcc_loot.json`, `dungeon_generator_dcc_monsters.json`) sont des **œuvres dérivées** des tables de Gustavo Coelho, adaptées pour *Dungeon Crawl Classics* :

- **Dungeon Generator (DCC Solo Edition)** — compilation et adaptation DCC, d'après les métadonnées `compiled_by: Gustavo Coelho`, `adapted_by: DCC Solo Extension Module` ;
- **DCC Treasure Generator Mapped to Dungeon Generator** — tables de trésors par palier ;
- **DCC Bestiary Mapped to Dungeon Generator** — bestiaire DCC par catégorie et niveau.

Conformément à la licence **CC BY-SA 4.0** :

- l'attribution aux auteurs d'origine est conservée ;
- les fichiers dérivés sont distribués sous la même licence **CC BY-SA 4.0** ;
- toute redistribution ou adaptation doit conserver cette attribution et cette licence.

L'ensemble du projet (code et données) est distribué sous **CC BY-SA 4.0**. Le texte complet de la licence se trouve dans le fichier [`LICENSE`](LICENSE).

### Polices embarquées

Les polices **Alegreya** (Huerta Tipográfica) et **Cinzel** (Natanael Gama) sont distribuées sous **SIL Open Font License 1.1**. Leurs fichiers de licence respectifs se trouvent dans `assets/fonts/OFL-Alegreya.txt` et `assets/fonts/OFL-Cinzel.txt`.

### Dungeon Crawl Classics

**Dungeon Crawl Classics (DCC RPG)** est une marque de **Goodman Games**. Ce projet est un outil de fan **non officiel**, sans affiliation ni approbation de Goodman Games.

---

## Notes d'utilisation

- Les jets de compétence des PJ (Détection des pièges, Crochetage, Force, jets de sauvegarde) ne sont pas simulés : l'application fournit les DD, les dés de confirmation et les résultats de tables. Les statuts de porte sont indicatifs ; seule une Fausse porte ne génère rien.
- Les portes non explorées se tapent sur la grille (médaillon avec zone tactile élargie) ou, plus confortablement, via les grands boutons de la fiche de zone.
- Le jet de tension reste un bouton manuel dans le bandeau de statut ; il est conseillé tous les 2 tours ou après un combat bruyant.
- La profondeur cible est suivie dans le bandeau de flavor et signalée quand elle est atteinte (« Boss possible »), mais la salle du Boss n'a pas de règle de génération dédiée dans `regles.md` ; l'exploration peut continuer au-delà.
- Le rendu cible le viewport 412 × 915 px du Google Pixel 7A ; les feuilles coulissantes respectent les zones sûres (`safe-area-inset-*`).
- Les documents PDF présents localement dans `archive/` ne sont pas publiés dans ce dépôt.
