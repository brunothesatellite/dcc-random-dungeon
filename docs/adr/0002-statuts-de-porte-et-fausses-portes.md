# Statuts de porte indicatifs, Fausse porte démasquée

Les statuts de porte (verrouillée, obstruée, piégée, ouverte, déverrouillée, arche) restent purement indicatifs : l'application ne simule pas les jets de Crochetage ou de Force, et toute porte à statut ou arche franchissable génère la zone voisine au clic. Seule exception : une **Fausse porte** ne génère rien ; au premier clic, elle est démasquée comme mur plein, sans coût en tour, et l'action est enregistrée comme réalisée. Cela évite d'inventer de nouvelles règles de porte tout en donnant un sens au statut « Fausse porte », qui contredirait sinon sa nature.

## Options considérées

- **Comportement historique** : toutes les portes, y compris les Fausses portes, génèrent une zone. Simple, mais une « Fausse porte » qui mène quelque part est incohérente.
- **Simuler Crochetage / Force / pièges de porte** : hors périmètre ; l'application fournit des indices et laisse les jets aux joueurs.
