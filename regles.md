
Règles complètes d'utilisation et d'enchaînement (Boucle Solo DCC)

Voici la procédure exacte que ton application (et toi-même à table) devez suivre de la création du donjon jusqu'à l'exploration salle par salle.

Étape A : Générer l'enveloppe du donjon (1 seule fois au début)

1. Tire sur dungeon_type (2d6) → Donne la nature du lieu (ex. : Mausolée / Tombe).
2. Tire sur construction_type (1d6) et construction_status (1d8) → Donne l'architecture et l'état (ex. : Pierre taillée, En ruines).
3. Tire sur dungeon_location (2d6) → Donne l'environnement extérieur (ex. : Marais).
4. Définis la profondeur cible (ex. : un donjon court fait 6 à 8 salles ; un grand donjon en fait 10 à 15 avant la salle du Boss).

Étape B : La boucle d'exploration (À chaque nouvelle porte ou passage)

Quand ton groupe de 4 PJ (Guerrier, Voleur, Mage, Clerc) franchit une sortie non explorée :
1. Déterminer la structure (dungeon_element - 1d6) :
	• 1–2 (Couloir) : Tire corridor_room_size, puis corridor_content (1 fois) + atmosphere, puis corridor_room_exits (1 fois).
	• 3–6 (Salle) : Tire corridor_room_size, room_shape (si Special → room_special_shape), puis room_content (1d3 fois) + atmosphere, puis corridor_room_exits (2 fois, en ignorant une sortie qui tomberait sur le mur d'où vous venez ou sur une sortie déjà tirée).
2. Résoudre le contenu (room_content / corridor_content) :
	• Empty : Rien ici, mais ne néglige pas le jet obligatoire sur atmosphere (si 8 : Sounds, tire sur sounds pour créer un indice sur la pièce voisine).
	• Special :
		• Si c'est un couloir : tire sur corridor_special_content.
		• Si c'est une salle : tire sur room_special_content (2d10).
		• Si le résultat a un next_table (Altar / Runes → altar_or_runes, Furnished → furnished_room, Fountain → fountain_effect → fountain_negative/neutral/positive), résous-le immédiatement.
	• Danger : Tire sur dangers (1d6) :
		• 1–4 (Rencontre) :
			1. Tire la catégorie sur encounter (2d8).
			2. Va dans ton fichier Bestiaire → filtre sur cette catégorie et sur le level_range correspondant au niveau moyen de ton équipe.
			3. Tire l'effectif sur number_of_monsters (1d6). Règle de sécurité DCC : si le monstre a "solo_boss": true et que son niveau est égal ou supérieur au niveau de ton groupe, force l'effectif à 1.
			4. Tire l'attitude initiale sur monster_reaction (1d10) : sur Effrayé, Amical ou Neutre, les monstres n'attaquent pas à vue (opportunité de négocier, soudoyer ou contourner).
		• 5–6 (Piège potentiel) :
			1. Tire trap_type (2d8), trap_trigger (1d10) et trap_dcc_stats (1d6 pour le DD et les dégâts).
			2. Procédure Voleur DCC : Si ton Voleur cherche activement les pièges (1 tour d'exploration), il fait son jet de Détection des pièges contre le dc tiré. Si tu veux garder l'incertitude du PDF original, lance 2d6 après un jet réussi : sur 10+, il y a effectivement un piège prêt à être désamorcé ; sinon, c'était une fausse alerte. Si personne ne cherche et qu'un PJ active le trap_trigger, le piège se déclenche (jet de Sauvegarde DCC contre le dc).
	• Treasure :
		1. Tire sur treasure_type (1d8).
		2. Va dans ton fichier Trésors → sélectionne le palier (tier_1_2, tier_3_4, tier_5_6 ou tier_7_9) puis la clé correspondant au résultat (Coins, Gemstones, etc.).
		3. Si tu tires Magical item au niveau 1–2, utilise directement la table dcc_magical_item intégrée dans ton fichier 1.
3. Résoudre les issues (corridor_room_exits) :
	• Pour chaque direction cardinale obtenue (Nord, Sud, Est, Ouest), tire sur exit_type (1d6) :
		• 5–6 : Passage ouvert / Arche (tu vois directement la suite ou tu passes sans test).
		• 1–4 : Porte → tire door_material et door_type (si Locked, jet de Crochetage du Voleur DD 12-14 ; si Obstructed, jet de Force du Guerrier DD 12 ; si With a trap, résous trap_type + trap_trigger + trap_dcc_stats avant d'ouvrir).
	• Si tu obtiens No way out sur toutes les sorties (cul-de-sac) : ton Voleur (ou ton Elfe/Mage) peut fouiller les murs (1 tour). En cas de test d'Intelligence/Détection réussi, lance 2d6 : sur 10+, un passage secret s'ouvre !

Étape C : Le rythme du donjon (Entre deux salles)

Pour que tes 4 PJ ressentent la pression creepy typique de DCC sans surcharger ton appli :
• 1 salle explorée ou 1 fouille approfondie = 1 Tour (10 minutes).
• Lumière : Une torche dure 6 tours (une lanterne dure 24 tours). Sans lumière, tout le groupe subit -1d sur la chaîne de dés (d20 → d16) et le Voleur ne peut plus chercher de pièges.
• Jet de tension (tous les 2 tours ou après un combat bruyant) : Lance 1d6.
	• 1 : Rencontre errante (rejoue une rencontre normale de ta profondeur).
	• 2 : Bruit ou signe inquiétant (tire sur sounds).
• Pas de repos long dans le donjon : Les sorts perdus, les points de Chance brûlés et le Désaveu du Clerc ne se récupèrent qu'une fois remontés à la surface.
