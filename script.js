// Données chargées depuis les fichiers JSON du dossier
let dungeonData = null;
let treasureData = null;
let bestiaryData = null;

const DATA_URLS = {
  dungeon: './dungeon_generator_dcc.json',
  treasure: './dungeon_generator_dcc_loot.json',
  bestiary: './dungeon_generator_dcc_monsters.json'
};

async function fetchJson(url) {
  let res;
  try {
    res = await fetch(url, { cache: 'no-store' });
  } catch (err) {
    throw new Error(`Impossible de charger ${url} : ${err.message}`);
  }
  if (!res.ok) {
    throw new Error(`Erreur HTTP ${res.status} lors du chargement de ${url}`);
  }
  try {
    return await res.json();
  } catch (err) {
    throw new Error(`JSON invalide dans ${url} : ${err.message}`);
  }
}

// Charge les 3 fichiers JSON via fetch()
export async function initData() {
  if (dungeonData && treasureData && bestiaryData) return dungeonData;

  const [d, t, b] = await Promise.all([
    fetchJson(DATA_URLS.dungeon),
    fetchJson(DATA_URLS.treasure),
    fetchJson(DATA_URLS.bestiary)
  ]);

  if (!d || !d.tables) {
    throw new Error('dungeon_generator_dcc.json : clé "tables" manquante');
  }
  if (!t || !t.treasure_by_tier) {
    throw new Error('dungeon_generator_dcc_loot.json : clé "treasure_by_tier" manquante');
  }
  if (!b || !b.categories) {
    throw new Error('dungeon_generator_dcc_monsters.json : clé "categories" manquante');
  }

  dungeonData = d;
  treasureData = t;
  bestiaryData = b;
  return dungeonData;
}

export function rollDice(diceStr) {
  if (diceStr === null || diceStr === undefined || diceStr === '') return 1;

  const str = String(diceStr).trim().toLowerCase().replace(/\s+/g, '');
  if (/^\d+$/.test(str)) return Number(str);

  const match = str.match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!match) {
    throw new Error(`Expression de dés invalide : "${diceStr}"`);
  }

  const count = match[1] === '' ? 1 : Number(match[1]);
  const sides = Number(match[2]);
  const modifier = match[3] ? Number(match[3]) : 0;
  if (count <= 0 || sides <= 0) {
    throw new Error(`Expression de dés invalide : "${diceStr}"`);
  }

  let total = modifier;
  for (let i = 0; i < count; i++) {
    total += Math.floor(Math.random() * sides) + 1;
  }
  return total;
}

export function rollOnTable(tableKey) {
  if (!dungeonData) {
    throw new Error('Données non chargées : appelez initData() avant de lancer les dés.');
  }

  const table = dungeonData.tables[tableKey];
  if (!table) {
    throw new Error(`Table introuvable dans dungeon_generator_dcc.json : "${tableKey}"`);
  }

  const roll = rollDice(table.dice);
  const entry = (table.entries || []).find(e => roll >= e.min && roll <= e.max);
  if (!entry) {
    throw new Error(`Aucun résultat dans la table "${tableKey}" pour un jet de ${roll} (${table.dice})`);
  }

  return { roll, table: table.name_fr, ...entry };
}

function getTreasureTier(partyLevel) {
  if (partyLevel <= 2) return 'tier_1_2';
  if (partyLevel <= 4) return 'tier_3_4';
  if (partyLevel <= 6) return 'tier_5_6';
  return 'tier_7_9';
}

// Le fichier de butin utilise des clés courtes (ex. "Jewelry") alors que
// treasure_type utilise le libellé complet ("Jewelry (ring, necklace, ...)").
function findTreasureTable(tierKey, typeName) {
  const tier = treasureData.treasure_by_tier[tierKey];
  if (!tier) return null;
  if (tier[typeName]) return tier[typeName];

  const normalized = String(typeName).toLowerCase();
  const match = Object.keys(tier).find(key =>
    key !== 'levels' &&
    (normalized === key.toLowerCase() || normalized.startsWith(key.toLowerCase()))
  );
  return match ? tier[match] : null;
}

function rollTableEntry(tableKey, dice, entries) {
  const roll = rollDice(dice);
  const entry = (entries || []).find(e => roll >= e.min && roll <= e.max);
  if (!entry) {
    throw new Error(`Aucun résultat dans la table "${tableKey}" pour un jet de ${roll} (${dice})`);
  }
  return entry;
}

// Rencontre normale de la profondeur du groupe
// (utilisée par les dangers de salle/couloir ET par les rencontres errantes).
export function rollEncounter(partyLevel = 1, partySize = 4) {
  const level = Number.isFinite(Number(partyLevel))
    ? Math.min(9, Math.max(1, Number(partyLevel)))
    : 1;
  const sizePJ = Number.isFinite(Number(partySize))
    ? Math.min(8, Math.max(1, Number(partySize)))
    : 4;

  const catRoll = rollOnTable('encounter');
  const category = catRoll.en;
  const candidates = (bestiaryData.categories && bestiaryData.categories[category]) || [];
  if (candidates.length === 0) {
    throw new Error(`Aucun monstre pour la catégorie "${category}" dans le bestiaire`);
  }

  const monster = candidates.find(
    m => level >= m.level_range[0] && level <= m.level_range[1]
  ) || candidates[0];

  const countRoll = rollOnTable('number_of_monsters');
  let count = sizePJ;
  if (countRoll.formula === 'max(1, party_size - 1)') count = Math.max(1, sizePJ - 1);
  if (countRoll.formula === 'party_size + 1') count = sizePJ + 1;
  if (countRoll.formula === 'party_size + 2') count = sizePJ + 2;

  // Règle de sécurité DCC : un boss solo est toujours seul face au groupe
  if (monster.solo_boss && level <= monster.level_range[1]) {
    count = 1;
  }

  const reaction = rollOnTable('monster_reaction');

  return {
    type: 'Rencontre',
    category: catRoll.fr,
    count,
    monster,
    reaction: reaction.fr
  };
}

function resolveDanger(partyLevel, partySize) {
  const danger = rollOnTable('dangers');

  if (danger.en === 'Encounter') {
    return rollEncounter(partyLevel, partySize);
  }

  const trapType = rollOnTable('trap_type');
  const trigger = rollOnTable('trap_trigger');
  const stats = rollOnTable('trap_dcc_stats');

  return {
    type: 'Piège potentiel',
    trap: trapType.fr,
    trigger: trigger.fr,
    dcc_stats: stats
  };
}

function resolveTreasure(partyLevel) {
  const tType = rollOnTable('treasure_type');
  const tierKey = getTreasureTier(partyLevel);
  const tierTable = findTreasureTable(tierKey, tType.en);
  const hasEntries = !!(tierTable && Array.isArray(tierTable.entries) && tierTable.entries.length > 0);

  // Objet magique aux niveaux 1-2 : la table de palier n'a pas de dé,
  // on utilise directement dcc_magical_item (ou la table chaînée indiquée).
  if (tType.en === 'Magical item' && !hasEntries) {
    const nextKey = tierTable && tierTable.next_table
      ? (Array.isArray(tierTable.next_table) ? tierTable.next_table[0] : tierTable.next_table)
      : 'dcc_magical_item';
    const magicItem = rollOnTable(nextKey);
    return { category: tType.fr, detail: magicItem.fr };
  }

  if (!hasEntries) {
    const nextKey = (tierTable && tierTable.next_table) || tType.next_table;
    if (nextKey) {
      const key = Array.isArray(nextKey) ? nextKey[0] : nextKey;
      const next = rollOnTable(key);
      return { category: tType.fr, detail: next.fr };
    }
    if (tierTable && tierTable.fallback_fr) {
      return { category: tType.fr, detail: tierTable.fallback_fr };
    }
    return { category: tType.fr, detail: 'Aucun objet trouvé.' };
  }

  const entry = rollTableEntry(`trésor ${tierKey}/${tType.en}`, tierTable.dice, tierTable.entries);
  return { category: tType.fr, detail: entry.fr };
}

// Butin de victoire : tire un trésor selon le niveau du groupe
// (même table que le contenu "Trésor" d'une salle).
export function rollTreasure(partyLevel = 1) {
  const level = Number.isFinite(Number(partyLevel))
    ? Math.min(9, Math.max(1, Number(partyLevel)))
    : 1;
  return resolveTreasure(level);
}

// Résout une table spéciale et ses éventuelles tables chaînées
// (ex. Fountain -> fountain_effect -> fountain_positive/neutral/negative).
function resolveSpecialDetail(spec) {
  if (!spec || !spec.next_table) return null;

  let nextKey = Array.isArray(spec.next_table) ? spec.next_table[0] : spec.next_table;
  let current = rollOnTable(nextKey);
  const parts = [current.fr];
  let guard = 0;

  while (current && current.next_table && guard < 5) {
    guard++;
    nextKey = Array.isArray(current.next_table) ? current.next_table[0] : current.next_table;
    current = rollOnTable(nextKey);
    parts.push(current.fr);
  }

  return parts.join(' → ');
}

const SHAPE_KEYS = {
  Rectangle: 'rect',
  Circle: 'circle',
  Triangle: 'triangle',
  Cross: 'cross',
  Pentagon: 'pentagon',
  Hexagon: 'hexagon'
};

// Génère le socle d'une zone (sans ses issues) : élément, taille, forme,
// atmosphère et contenu. Utilisé par le moteur spatial sur grille.
export function generateZoneBase(partyLevel = 1, partySize = 4) {
  const level = Number.isFinite(Number(partyLevel))
    ? Math.min(9, Math.max(1, Number(partyLevel)))
    : 1;
  const sizePJ = Number.isFinite(Number(partySize))
    ? Math.min(8, Math.max(1, Number(partySize)))
    : 4;

  const element = rollOnTable('dungeon_element');
  const isRoom = element.en === 'Room';
  const size = rollOnTable('corridor_room_size');

  let shape = null;
  if (isRoom) {
    shape = rollOnTable('room_shape');
    if (shape.en === 'Special' || shape.next_table === 'room_special_shape') {
      shape = rollOnTable('room_special_shape');
    }
  }

  let atmosphere = rollOnTable('atmosphere');
  let sound = null;
  if (atmosphere.en === 'Sounds' || atmosphere.next_table === 'sounds') {
    sound = rollOnTable('sounds');
  }

  const contentTableKey = isRoom ? 'room_content' : 'corridor_content';
  const iterations = isRoom ? rollDice('1d3') : 1;
  const contents = [];

  for (let i = 0; i < iterations; i++) {
    const c = rollOnTable(contentTableKey);
    if (c.en === 'Empty') {
      contents.push({ type: 'Vide' });
    } else if (c.en === 'Special') {
      const specKey = isRoom ? 'room_special_content' : 'corridor_special_content';
      const spec = rollOnTable(specKey);
      contents.push({
        type: 'Spécial',
        element: spec.fr,
        detail: resolveSpecialDetail(spec)
      });
    } else if (c.en === 'Danger') {
      contents.push(resolveDanger(level, sizePJ));
    } else if (c.en === 'Treasure') {
      contents.push({ type: 'Trésor', ...resolveTreasure(level) });
    }
  }

  return {
    level,
    partySize: sizePJ,
    element: element.fr,
    elementEn: element.en,
    size: size.fr,
    shape: shape ? shape.fr : 'Linéaire',
    shapeKey: shape ? (SHAPE_KEYS[shape.en] || 'rect') : 'line',
    atmosphere: sound ? `${atmosphere.fr} (${sound.fr})` : atmosphere.fr,
    contents,
    contentRolls: iterations
  };
}

export function generateNextRoom(partyLevel = 1, partySize = 4, entryDirection = null) {
  const base = generateZoneBase(partyLevel, partySize);
  const { level, partySize: sizePJ } = base;
  const cameFrom = typeof entryDirection === 'string' && entryDirection.trim()
    ? entryDirection.trim()
    : null;

  const isRoom = base.elementEn === 'Room';
  const exitRolls = isRoom ? 2 : 1;
  const exits = [];
  for (let i = 0; i < exitRolls; i++) {
    const dir = rollOnTable('corridor_room_exits');
    const direction = dir.fr;

    // En salle : ignorer le mur d'où l'on vient et les sorties déjà tirées
    if (isRoom && cameFrom && direction === cameFrom) continue;
    if (exits.some(ex => ex.direction === direction)) continue;

    const nextKey = Array.isArray(dir.next_table) ? dir.next_table[0] : dir.next_table;
    if (nextKey === 'exit_type') {
      const exType = rollOnTable('exit_type');
      if (exType.en === 'Door') {
        const dType = rollOnTable('door_type');
        const dMat = rollOnTable('door_material');
        let doorTrap = null;
        if (dType.en === 'With a trap') {
          doorTrap = {
            trap: rollOnTable('trap_type').fr,
            trigger: rollOnTable('trap_trigger').fr,
            stats: rollOnTable('trap_dcc_stats')
          };
        }
        exits.push({
          direction,
          type: 'Porte',
          material: dMat.fr,
          status: dType.fr,
          trap: doorTrap
        });
      } else {
        exits.push({ direction, type: 'Arche / Passage libre' });
      }
    } else {
      exits.push({ direction });
    }
  }

  // Si toutes les sorties ont été ignorées (mur d'entrée / doublons), cul-de-sac
  if (exits.length === 0) {
    exits.push({ direction: 'Aucune issue (possible porte secrète)' });
  }

  return {
    element: base.element,
    elementEn: base.elementEn,
    size: base.size,
    shape: base.shape,
    shapeKey: base.shapeKey,
    atmosphere: base.atmosphere,
    contents: base.contents,
    contentRolls: base.contentRolls,
    entry: isRoom ? cameFrom : null,
    exits
  };
}
