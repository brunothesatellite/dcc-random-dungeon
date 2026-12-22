# Donjon spatial sur grille 9×9

Le générateur linéaire historique est remplacé par une carte 9×9 où chaque **zone** (Salle ou Couloir) occupe exactement une case, la première étant posée au centre. Chaque nouvelle zone reçoit une **porte arrière** garantie vers la zone précédente ; les tirages DCC sont conservés (2 issues pour une Salle, 1 pour un Couloir), mais toute direction d'entrée ou en doublon est ignorée sans relance, et la première zone est garantie avec au moins une porte. La taille et la forme restent descriptives : une zone n'occupe jamais plusieurs cases.

## Portes convergentes et boucles

Plusieurs **portes en attente** peuvent viser la même case vide. Quand une nouvelle zone Z est générée dans cette case, toutes les portes existantes qui la visaient sont conservées : chacune devient un passage vers Z sur le bord opposé, même si le tirage propre de Z n'a pas produit cette direction ; un tirage identique fusionne avec le passage existant. Z tire malgré tout ses propres portes. Un tirage de Z vers une zone déjà visitée qui n'avait aucune porte en attente vers la case est ignoré (mur plein). Les **Fausses portes** ne sont pas des ouvertures et ne relient rien ; un **passage secret** suit la même règle de convergence et ne réserve pas sa case cible (si une autre porte génère la zone avant lui, le passage secret est relié automatiquement).

## Conséquences

- Aucune porte déjà affichée n'est retirée lorsqu'une case est occupée.
- Une nouvelle zone peut posséder plus de portes que son propre tirage (porte arrière + portes tirées + portes convergentes), dans la limite des 4 bords.
- Les boucles naissent naturellement de la convergence de plusieurs portes vers une même case.
- Une porte non explorée (hors Fausse porte) pointe toujours vers une case vide.

## Options considérées

- **7×7** : cases plus grandes sur Pixel 7A, mais bordure atteinte plus souvent pour les donjons de 12–15 zones.
- **11×11** : plus d'espace, mais cases plus petites ou pan/zoom obligatoire sur mobile.
- **Empreinte multi-cases selon la taille de la Salle** : plus fidèle visuellement, mais packing, collisions et cibles tactiles beaucoup plus complexes.
- **Arbre strict** (toute porte vers une case occupée ignorée) : plus simple, mais supprime les boucles que le placement spatial permet naturellement.
- **Faire disparaître les portes en attente non réciproques** : rejeté, car une porte visible ne doit jamais s'évaporer quand une case voisine est remplie.
- **Réserver les cases cibles des passages secrets** : rejeté, la convergence des portes vers la nouvelle zone suffit et garde le modèle uniforme.
