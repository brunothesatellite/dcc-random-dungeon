# Sauvegarde par snapshot locale versionnée

Toute l'**exploration** (flavor, réglages, grille, zones, portes, actions et résultats, tour, lumière, tension, journal, oracle, zone sélectionnée) est sérialisée dans un unique snapshot JSON versionné stocké dans `localStorage`, réécrit après chaque action. La réinitialisation confirmée revient à l'étape I et efface l'exploration, mais conserve le thème et les réglages Niveau/PJ/Profondeur. Ce choix donne une reprise immédiate après rechargement sans backend ni complexité d'historique d'événements.

## Conséquences

- Un snapshot corrompu ou d'une version inconnue repart d'une exploration neuve plutôt que de planter.
- Les évolutions de schéma se gèrent par version et migration, pas par rejeu d'événements.

## Options considérées

- **Event sourcing local** : permet un undo complet et un audit, mais surdimensionné pour une exploration solo et coûteux à faire évoluer.
- **IndexedDB** : plus de capacité et transactions, inutile pour un snapshot de quelques dizaines de zones.
- **Serveur / compte utilisateur** : hors périmètre d'une webapp statique locale.
