# DCC Random Dungeon

Générateur de donjon solo pour Dungeon Crawl Classics : une exploration spatiale où chaque zone visitée prend place sur une grille et s'ouvre à partir des portes découvertes.

## Exploration

**Flavor** (Enveloppe du donjon) :
Ensemble des traits identitaires du donjon — type, construction, état, localisation et profondeur cible — tirés à l'étape I. Le mot « flavor » est conservé à l'écran.
_Avoid_: Thème (réservé à l'interface clair/sombre), ambiance.

**Étape I** :
Phase de préparation où le joueur règle le niveau du groupe, le nombre de PJ et la profondeur, puis tire le flavor. Le flavor peut être relancé tant que la première zone n'est pas tirée.
_Avoid_: Setup, création.

**Étape II** :
Phase d'exploration qui commence avec le tirage de la première zone. Le flavor et les réglages de l'étape I sont alors verrouillés jusqu'à la réinitialisation.
_Avoid_: Jeu, partie.

**Exploration** :
Session de jeu en cours, de l'étape I jusqu'à la réinitialisation ; c'est l'ensemble sauvegardé et effacé par Réinitialiser.
_Avoid_: Run, session, partie.

**Profondeur cible** :
Nombre de zones que le groupe cherche à explorer avant de pouvoir affronter la salle du Boss.
_Avoid_: Étage, niveau (réservé au niveau du groupe).

## Espace

**Grille** :
Carte carrée de 9×9 cases où chaque zone visitée occupe une case. La première zone est placée au centre ; le nord est en haut.
_Avoid_: Plan, carte (pour la structure de cases).

**Zone** :
Élément du donjon — une Salle ou un Couloir — occupant exactement une case de la grille.
_Avoid_: Pièce, room, salle (pour le concept générique).

**Salle** :
Zone de type Salle, caractérisée par une forme (rectangle, cercle, triangle, croix, pentagone, hexagone) et une taille.
_Avoid_: Utiliser « salle » pour désigner une zone en général.

**Couloir** :
Zone de type Couloir, de forme linéaire.
_Avoid_: Passage (réservé à une ouverture franche).

**Zone visitée** :
Zone déjà générée et présente sur la grille.
_Avoid_: Salle découverte, case explorée.

**Zone sélectionnée** :
Zone visitée dont le descriptif et les actions sont affichés sous la grille.
_Avoid_: Zone active, zone courante.

## Portes

**Porte** :
Marqueur de passage sur un bord de zone, menant à une zone visitée ou à générer. Les portes à statut, arches et passages secrets en font partie ; une Fausse porte en a l'apparence jusqu'à son démasquage.
_Avoid_: Issue, sortie, exit.

**Porte arrière** :
Porte garantie d'une nouvelle zone vers la zone d'où le groupe vient.
_Avoid_: Porte d'entrée, porte précédente.

**Direction d'entrée** :
Direction de la porte arrière dans une nouvelle zone ; tout tirage de porte sur cette direction est ignoré sans relance.
_Avoid_: Mur d'entrée, came from.

**Passage secret** :
Ouverture cachée révélée par « Fouiller les murs », menant à une case voisine vide tirée au sort ; elle se franchit comme une porte et reste valide même si une autre porte génère la zone avant elle.
_Avoid_: Porte secrète.

**Porte en attente** :
Porte ou passage secret déjà présent sur une zone visitée et pointant vers une case vide, en attente d'être franchi ou relié à une future zone. Toutes les portes en attente visant une case sont conservées et reliées quand cette case est occupée.
_Avoid_: Porte non découverte, porte fantôme.

**Boucle** :
Connexion supplémentaire entre deux zones adjacentes, créée lorsqu'une porte en attente relie une zone existante à une nouvelle zone (ou lorsque plusieurs portes convergent vers la même case).
_Avoid_: Raccourci, cycle.

**Aucune issue** :
Résultat de tirage d'issues qui ne produit pas de porte et confère à la zone une opportunité « Fouiller les murs ».
_Avoid_: Cul-de-sac (état de la zone après tous les tirages, pas le résultat lui-même).

**Fausse porte** :
Porte factice qui, au premier clic, se révèle être un mur plein sans générer de zone ni coûter de tour.
_Avoid_: Faux passage, porte bloquée.

## Actions et rythme

**Action de zone** :
Opération proposée par la fiche d'une zone — explorer une porte, Butin de victoire, Fouiller ou Déclencher un piège, Fouiller les murs — dont l'état (à faire ou réalisée) est conservé.
_Avoid_: Bouton, commande.

**Tour** :
Unité de temps de l'exploration (10 minutes). Tirer la première zone, explorer une nouvelle zone, fouiller un piège ou fouiller les murs coûte 1 tour ; revenir sur une zone visitée n'en coûte aucun.
_Avoid_: Action, pas de temps.

**Lumière** :
Réserve de tours restants avant l'extinction (6 pour une torche, 24 pour une lanterne) ; sans lumière, le groupe subit −1d sur la chaîne de dés et le Voleur ne peut plus chercher de pièges.
_Avoid_: Torche (pour la réserve elle-même).
