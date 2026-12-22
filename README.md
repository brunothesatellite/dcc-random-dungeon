# DCC Random Dungeon — Générateur de donjon solo (Dungeon Crawl Classics)

Générateur procédural de donjon pour **Dungeon Crawl Classics (DCC RPG)** en solo, pensé pour un groupe de 4 aventuriers (Guerrier, Voleur, Mage, Clerc). L'application est une page web statique (HTML/CSS/JavaScript) accompagnée d'un mini serveur Python local pour servir les fichiers JSON et ouvrir la page dans le navigateur.

Les tables de génération sont dérivées du **Dungeon Generator v1.0.3** de **Gustavo Coelho**, adaptées pour DCC (voir la section [Attribution des tables et licences](#attribution-des-tables-et-licences)).

---

## Fonctionnalités

- **Enveloppe du donjon** : type de donjon (2d6), type de construction (1d6), état (1d8), localisation (2d6) et profondeur cible (Court 6–8, Moyen 9–11, Grand 12–15 salles) avec suivi de progression.
- **Exploration salle par salle** :
  - structure couloir / salle (`dungeon_element` 1d6), taille, forme (et forme spéciale) ;
  - contenu des salles en 1d3 tirages (un couloir : 1 tirage), atmosphère obligatoire avec table `sounds` si nécessaire ;
  - éléments spéciaux avec tables chaînées (fontaines, autels/runes, salles meublées, etc.) ;
  - rencontres, pièges potentiels et trésors.
- **Bestiaire DCC** : catégories de rencontres (2d8), monstres filtrés par niveau (1–9), effectifs (1d6), règle de sécurité `solo_boss`, réaction initiale (1d10) et indication lorsque le monstre n'attaque pas à vue.
- **Trésors** : `treasure_type` (1d8), paliers de niveau, objet magique dédié aux niveaux 1–2, et bouton **Butin de victoire** sur chaque rencontre.
- **Issues** : portes (matériau, état, piège), arches/passages libres, indices de Crochetage (DD 12–14) et de Force (DD 12), bouton **Franchir** qui tient compte du mur d'entrée.
- **Culs-de-sac** : fouille des murs (1 tour), puis 2d6 sur 10+ pour ouvrir un passage secret.
- **Pièges potentiels** : fouille (1 tour, test de Détection réussi) puis 2d6 sur 10+ pour confirmer le piège ou conclure à une fausse alerte ; bouton de déclenchement avec jet de sauvegarde, DD et dégâts.
- **Temps et lumière** : 1 tour = 10 minutes, torche = 6 tours, lanterne = 24 tours, malus sans lumière, pas de recherche de pièges dans l'obscurité.
- **Jet de tension (1d6)** : sur 1, génère une rencontre errante de la profondeur du groupe ; sur 2, tire un bruit/signe inquiétant.
- **Oracle solo (1d20)** : probabilités de −4 à +4, verdicts gradués et rebondissements sur 1, 10 ou 20 naturel.

La logique complète de la boucle de jeu est décrite dans [`regles.md`](regles.md).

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
| `index.html` | Interface et logique de jeu côté navigateur |
| `script.js` | Moteur de tables, dés, rencontres, trésors et génération de salles |
| `dungeon_generator_dcc.json` | Tables principales du donjon (adaptées DCC) |
| `dungeon_generator_dcc_loot.json` | Tables de trésors par palier de niveau |
| `dungeon_generator_dcc_monsters.json` | Bestiaire DCC par catégorie |
| `server.py` | Mini serveur HTTP local (MIME explicites, port de repli, ouverture du navigateur) |
| `start.cmd` | Lanceur Windows |
| `regles.md` | Règles d'utilisation et d'enchaînement de la boucle solo |
| `archive/` | Documents sources locaux (non publiés dans le dépôt) |

---

## Tests

Le moteur a été vérifié avec :

- des tests logiques Node.js : 18 000 salles générées (niveaux 1–9, groupes 1–8), validation des tables, des rencontres, des pièges, des issues et des trésors ;
- un scénario complet dans Chrome headless : génération du donjon, profondeur cible, entrée par une issue, rencontres, butin de victoire, pièges, fouille des murs, rencontre errante et oracle.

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

### Dungeon Crawl Classics

**Dungeon Crawl Classics (DCC RPG)** est une marque de **Goodman Games**. Ce projet est un outil de fan **non officiel**, sans affiliation ni approbation de Goodman Games.

---

## Notes d'utilisation

- Les jets de compétence des PJ (Détection des pièges, Crochetage, Force, jets de sauvegarde) ne sont pas simulés : l'application fournit les DD, les dés de confirmation et les résultats de tables.
- Le jet de tension reste un bouton manuel ; il est conseillé tous les 2 tours ou après un combat bruyant.
- La profondeur cible est suivie et signalée, mais la salle du Boss n'a pas de règle de génération dédiée dans `regles.md`.
- Les documents PDF présents localement dans `archive/` ne sont pas publiés dans ce dépôt.
