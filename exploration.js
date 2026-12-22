// Moteur d'exploration spatiale DCC : état, transitions et sauvegarde.
// Module pur : aucune dépendance au DOM ni à localStorage (testable sous Node).

import {
  generateZoneBase,
  rollDice,
  rollOnTable,
  rollEncounter,
  rollTreasure
} from './script.js';

export const SNAPSHOT_VERSION = 1;
export const STORAGE_KEY = 'dcc-exploration-v1';
export const GRID_SIZE = 9;
export const START_CELL = Object.freeze({ x: 4, y: 4 });

export const DIRECTIONS = ['Nord', 'Est', 'Sud', 'Ouest'];
export const OPPOSITE = { Nord: 'Sud', Sud: 'Nord', Est: 'Ouest', Ouest: 'Est' };
export const DELTAS = {
  Nord: { dx: 0, dy: -1 },
  Sud: { dx: 0, dy: 1 },
  Est: { dx: 1, dy: 0 },
  Ouest: { dx: -1, dy: 0 }
};

export const DEPTH_RANGES = {
  short: { label: 'Court', min: 6, max: 8 },
  medium: { label: 'Moyen', min: 9, max: 11 },
  long: { label: 'Grand', min: 12, max: 15 }
};

export const DEFAULT_SETUP = Object.freeze({ level: 1, size: 4, depthKey: 'short' });
const ORACLE_MODS = [-4, -2, 0, 2, 4];

const TWISTS = [
  "Une source de lumière vacille ou s'éteint brusquement.",
  "Quelque chose vous suit dans le couloir précédent.",
  "La magie ambiante s'agite (+1 au prochain sort, mais risque de revers).",
  "Une porte derrière vous se referme ou se verrouille.",
  "Vous trouvez les restes d'un autre groupe d'aventuriers.",
  "L'architecture révèle un passage caché ou une faille.",
  "Une influence de Patron ou de Divinité se manifeste.",
  "Deux créatures ou factions sont en conflit à proximité.",
  "Un objet ou une arme montre un signe d'usure.",
  "Une odeur ou vibration trahit un piège ou un trésor proche.",
  "L'air devient plus lourd ou l'eau monte lentement.",
  "Un indice majeur sur le secret du donjon est découvert."
];

// ---------------------------------------------------------------------------
// Utilitaires d'état
// ---------------------------------------------------------------------------

function clone(value) {
  return structuredClone(value);
}

function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeSetup(input = {}) {
  const depthKey = Object.hasOwn(DEPTH_RANGES, input.depthKey) ? input.depthKey : DEFAULT_SETUP.depthKey;
  return {
    level: clampInt(input.level, 1, 9, DEFAULT_SETUP.level),
    size: clampInt(input.size, 1, 8, DEFAULT_SETUP.size),
    depthKey
  };
}

export function createInitialState() {
  return {
    version: SNAPSHOT_VERSION,
    step: 'setup',
    setup: { ...DEFAULT_SETUP },
    flavor: null,
    zones: [],
    nextZoneId: 1,
    selectedZoneId: null,
    clock: { turn: 0, light: 6 },
    tension: null,
    oracle: { mod: 0, last: null },
    journal: []
  };
}

function action(nextState, notice = null) {
  return { state: nextState, notice };
}

function requireExplore(state) {
  if (state.step !== 'explore') throw new Error("L'exploration n'a pas encore commencé.");
}

export function getZoneById(state, zoneId) {
  return state.zones.find(z => z.id === zoneId) || null;
}

export function getZoneAt(state, x, y) {
  return state.zones.find(z => z.x === x && z.y === y) || null;
}

export function inGrid(x, y) {
  return x >= 0 && y >= 0 && x < GRID_SIZE && y < GRID_SIZE;
}

export function cellInDirection(origin, direction) {
  const delta = DELTAS[direction];
  return { x: origin.x + delta.dx, y: origin.y + delta.dy };
}

function advanceClock(state, amount = 1) {
  state.clock.turn += amount;
  state.clock.light = Math.max(0, state.clock.light - amount);
}

function addLog(state, text, turn = state.clock.turn) {
  state.journal.push({ turn, text });
}

// ---------------------------------------------------------------------------
// Portes
// ---------------------------------------------------------------------------

function rollExitRaw() {
  const dirRoll = rollOnTable('corridor_room_exits');
  const nextKey = Array.isArray(dirRoll.next_table) ? dirRoll.next_table[0] : dirRoll.next_table;
  if (nextKey !== 'exit_type') return null;

  const direction = dirRoll.fr;
  const exitType = rollOnTable('exit_type');
  if (exitType.en !== 'Door') {
    return {
      direction,
      kind: 'arch',
      doorType: exitType.fr,
      material: null,
      status: null,
      trap: null,
      fake: false,
      revealed: true,
      explored: false,
      targetZoneId: null
    };
  }

  const doorType = rollOnTable('door_type');
  const material = rollOnTable('door_material');
  let trap = null;
  if (doorType.en === 'With a trap') {
    trap = {
      trap: rollOnTable('trap_type').fr,
      trigger: rollOnTable('trap_trigger').fr,
      stats: rollOnTable('trap_dcc_stats')
    };
  }
  const fake = doorType.fr === 'Fausse porte';
  return {
    direction,
    kind: 'door',
    doorType: exitType.fr,
    material: material.fr,
    status: doorType.fr,
    trap,
    fake,
    revealed: !fake,
    explored: false,
    targetZoneId: null
  };
}

function makeLinkedDoor(sourceDoor, direction, targetZoneId) {
  return {
    direction,
    kind: sourceDoor.kind,
    doorType: sourceDoor.doorType,
    material: sourceDoor.material,
    status: sourceDoor.status,
    trap: sourceDoor.trap ? clone(sourceDoor.trap) : null,
    fake: false,
    revealed: true,
    explored: true,
    targetZoneId
  };
}

// Une porte en attente est une porte non explorée qui n'est pas une Fausse porte
// déjà démasquée. Une Fausse porte encore masquée en fait partie (elle ressemble
// à une porte tant qu'on ne l'a pas cliquée).
export function isPendingDoor(door) {
  return !door.explored && (!door.fake || !door.revealed);
}

export function getPendingDoors(zone) {
  return zone.doors.filter(isPendingDoor);
}

export function getExploredDoors(zone) {
  return zone.doors.filter(door => door.explored && door.targetZoneId !== null);
}

export function getRevealedFakeDoors(zone) {
  return zone.doors.filter(door => door.fake && door.revealed && !door.explored);
}

function hasOpenOrApparentDirection(zone, direction) {
  return zone.doors.some(d => d.direction === direction && (!d.fake || !d.revealed));
}

// Description publique d'une porte : masque le statut réel d'une Fausse porte
// tant qu'elle n'a pas été démasquée.
export function describeDoor(door) {
  if (door.kind === 'secret') {
    return {
      typeLabel: 'Passage secret',
      statusLabel: null,
      material: null,
      detail: 'Ouverture cachée',
      badge: null,
      concealed: false
    };
  }
  if (door.kind === 'arch') {
    return {
      typeLabel: 'Arche',
      statusLabel: null,
      material: null,
      detail: 'Passage libre',
      badge: null,
      concealed: false
    };
  }
  if (door.fake && !door.revealed) {
    return {
      typeLabel: 'Porte',
      statusLabel: 'Ouverte',
      material: door.material,
      detail: `${door.material} — Ouverte`,
      badge: null,
      concealed: true
    };
  }
  let badge = null;
  if (door.status === 'Verrouillée') badge = 'lock';
  else if (door.status === 'Obstruée / Coincée') badge = 'hammer';
  else if (door.status === 'Piégée' || door.trap) badge = 'trap';
  return {
    typeLabel: 'Porte',
    statusLabel: door.status,
    material: door.material,
    detail: door.status ? `${door.material} — ${door.status}` : door.material,
    badge,
    concealed: false
  };
}

// ---------------------------------------------------------------------------
// Zones
// ---------------------------------------------------------------------------

function initContent(content, id) {
  if (content.type === 'Rencontre') {
    return { ...content, id, looted: false, loot: null };
  }
  if (content.type === 'Piège potentiel') {
    return {
      ...content,
      id,
      searched: false,
      falseAlarm: false,
      searchResult: null,
      triggered: false,
      triggerResult: null
    };
  }
  return { ...content, id };
}

function buildZone(id, x, y, base, entryDirection = null) {
  return {
    id,
    x,
    y,
    element: base.element,
    elementEn: base.elementEn,
    size: base.size,
    shape: base.shape,
    shapeKey: base.shapeKey,
    atmosphere: base.atmosphere,
    contentRolls: base.contentRolls,
    contents: base.contents.map((content, index) => initContent(content, `${id}-c${index + 1}`)),
    doors: [],
    entryDirection,
    wallSearch: { available: false, lastResult: null, secretDirection: null }
  };
}

function rollFirstZoneExits(state, zone) {
  const rollCount = zone.elementEn === 'Room' ? 2 : 1;
  let rolled = [];
  let wallOpportunity = false;

  // Relance l'ensemble du tirage tant qu'aucune porte réelle n'est obtenue.
  do {
    rolled = [];
    wallOpportunity = false;
    const seen = new Set();
    for (let i = 0; i < rollCount; i++) {
      const raw = rollExitRaw();
      if (!raw) {
        wallOpportunity = true;
        continue;
      }
      if (seen.has(raw.direction)) continue;
      seen.add(raw.direction);
      rolled.push(raw);
    }
  } while (!rolled.some(door => !door.fake));

  for (const door of rolled) zone.doors.push(door);
  zone.wallSearch.available = wallOpportunity;
}

function rollNewZoneExits(state, zone, backDirection) {
  const rollCount = zone.elementEn === 'Room' ? 2 : 1;
  let wallOpportunity = false;

  for (let i = 0; i < rollCount; i++) {
    const raw = rollExitRaw();
    if (!raw) {
      wallOpportunity = true;
      continue;
    }
    const direction = raw.direction;
    if (direction === backDirection) continue;
    // Un passage convergent (porte en attente reliée) occupe déjà la direction :
    // le tirage fusionne avec lui.
    if (zone.doors.some(d => d.direction === direction)) continue;

    const target = cellInDirection(zone, direction);
    if (!inGrid(target.x, target.y)) continue;
    if (getZoneAt(state, target.x, target.y)) continue;

    zone.doors.push(raw);
  }

  zone.wallSearch.available = wallOpportunity;
}

export function getEligibleSecretDirections(state, zoneId) {
  const zone = getZoneById(state, zoneId);
  if (!zone || !zone.wallSearch.available || zone.wallSearch.secretDirection) return [];
  return DIRECTIONS.filter(direction => {
    if (hasOpenOrApparentDirection(zone, direction)) return false;
    const target = cellInDirection(zone, direction);
    return inGrid(target.x, target.y) && !getZoneAt(state, target.x, target.y);
  });
}

// ---------------------------------------------------------------------------
// Étape I : réglages, flavor, première zone
// ---------------------------------------------------------------------------

export function setSetup(state, patch) {
  if (state.step !== 'setup') return action(state);
  const next = clone(state);
  const previousDepth = next.setup.depthKey;
  next.setup = normalizeSetup({ ...next.setup, ...patch });
  let notice = null;
  // La profondeur cible fait partie du flavor : la changer invalide le tirage.
  if (next.flavor && next.setup.depthKey !== previousDepth) {
    next.flavor = null;
    notice = 'Profondeur modifiée : tirez à nouveau le flavor.';
  }
  return action(next, notice);
}

export function rollFlavor(state) {
  if (state.step !== 'setup') throw new Error('Le flavor est verrouillé : réinitialisez le donjon pour le changer.');
  const next = clone(state);
  const range = DEPTH_RANGES[next.setup.depthKey] || DEPTH_RANGES.short;
  const targetDepth = range.min + Math.floor(Math.random() * (range.max - range.min + 1));
  next.flavor = {
    type: rollOnTable('dungeon_type').fr,
    construction: rollOnTable('construction_type').fr,
    status: rollOnTable('construction_status').fr,
    location: rollOnTable('dungeon_location').fr,
    targetDepth,
    targetLabel: range.label
  };
  return action(next);
}

export function startExploration(state) {
  if (state.step !== 'setup') throw new Error("L'exploration a déjà commencé.");
  if (!state.flavor) throw new Error("Tirez d'abord le flavor du donjon.");

  const next = clone(state);
  next.step = 'explore';
  next.zones = [];
  next.nextZoneId = 1;
  next.selectedZoneId = null;
  next.clock = { turn: 1, light: 5 };
  next.tension = null;
  next.oracle = { mod: 0, last: null };
  next.journal = [];

  const flavor = next.flavor;
  addLog(
    next,
    `Découverte du donjon : ${flavor.type} (${flavor.location}) — ${flavor.construction}, ${flavor.status.toLowerCase()}. Profondeur cible : ${flavor.targetDepth} salles.`,
    0
  );

  const zoneId = next.nextZoneId++;
  const base = generateZoneBase(next.setup.level, next.setup.size);
  const zone = buildZone(zoneId, START_CELL.x, START_CELL.y, base, null);
  rollFirstZoneExits(next, zone);
  next.zones.push(zone);
  next.selectedZoneId = zoneId;

  addLog(
    next,
    `#${zoneId} ${zone.element} (${zone.size}) — contenu (${zone.contentRolls}) : ${zone.contents.map(c => c.type).join(', ') || 'Vide'}.`
  );

  return action(next);
}

// ---------------------------------------------------------------------------
// Étape II : sélection, portes, fouilles
// ---------------------------------------------------------------------------

export function selectZone(state, zoneId) {
  const zone = getZoneById(state, zoneId);
  if (!zone) throw new Error('Zone introuvable.');
  if (state.selectedZoneId === zoneId) return action(state);
  const next = clone(state);
  next.selectedZoneId = zoneId;
  return action(next);
}

export function openDoor(state, zoneId, direction) {
  requireExplore(state);
  const next = clone(state);
  const parent = getZoneById(next, zoneId);
  if (!parent) throw new Error('Zone introuvable.');
  const door = parent.doors.find(d => d.direction === direction && isPendingDoor(d));
  if (!door) throw new Error('Cette porte n’est pas disponible.');

  // Fausse porte encore masquée : elle se révèle être un mur plein.
  if (door.fake) {
    door.revealed = true;
    next.selectedZoneId = parent.id;
    addLog(next, `#${parent.id} — Fausse porte (${direction}) démasquée : mur plein.`);
    return action(next, 'Fausse porte démasquée : c’était un mur plein.');
  }

  const target = cellInDirection(parent, direction);
  if (!inGrid(target.x, target.y)) throw new Error('La porte donne hors de la grille.');
  if (getZoneAt(next, target.x, target.y)) throw new Error('La case voisine est déjà occupée.');

  advanceClock(next, 1);

  const base = generateZoneBase(next.setup.level, next.setup.size);
  const newId = next.nextZoneId++;
  const backDirection = OPPOSITE[direction];
  const newZone = buildZone(newId, target.x, target.y, base, backDirection);
  newZone.doors.push(makeLinkedDoor(door, backDirection, parent.id));

  door.explored = true;
  door.targetZoneId = newId;

  // Toutes les portes en attente des zones voisines qui visaient cette case sont
  // conservées et reliées à la nouvelle zone, même sans tirage réciproque.
  const loopZoneIds = [];
  for (const other of next.zones) {
    if (other.id === parent.id) continue;
    for (const otherDoor of other.doors) {
      if (!isPendingDoor(otherDoor) || otherDoor.fake) continue;
      const aimed = cellInDirection(other, otherDoor.direction);
      if (aimed.x !== target.x || aimed.y !== target.y) continue;

      const newDirection = OPPOSITE[otherDoor.direction];
      if (!newZone.doors.some(d => d.direction === newDirection)) {
        newZone.doors.push(makeLinkedDoor(otherDoor, newDirection, other.id));
      }
      otherDoor.explored = true;
      otherDoor.targetZoneId = newId;
      loopZoneIds.push(other.id);
    }
  }

  rollNewZoneExits(next, newZone, backDirection);

  next.zones.push(newZone);
  next.selectedZoneId = newId;

  addLog(
    next,
    `#${newId} ${newZone.element} (${newZone.size}) — entrée par ${backDirection} — contenu (${newZone.contentRolls}) : ${newZone.contents.map(c => c.type).join(', ') || 'Vide'}.`
  );
  for (const loopId of loopZoneIds) {
    addLog(next, `Boucle : la zone #${newId} communique aussi avec la zone #${loopId}.`);
  }
  const targetDepth = next.flavor?.targetDepth;
  if (targetDepth && next.zones.length === targetDepth) {
    addLog(next, `Profondeur cible atteinte (${targetDepth} zones) : la salle du Boss peut suivre.`);
  }

  return action(next);
}

function findZone(state, zoneId) {
  const zone = getZoneById(state, zoneId);
  if (!zone) throw new Error('Zone introuvable.');
  return zone;
}

function findContent(zone, contentId) {
  const content = zone.contents.find(c => c.id === contentId);
  if (!content) throw new Error('Contenu introuvable dans cette zone.');
  return content;
}

export function searchTrap(state, zoneId, contentId) {
  requireExplore(state);
  const currentZone = findZone(state, zoneId);
  const current = findContent(currentZone, contentId);
  if (current.type !== 'Piège potentiel') throw new Error('Ce contenu n’est pas un piège.');
  if (current.searched || current.falseAlarm) throw new Error('Ce piège a déjà été fouillé.');
  if (state.clock.light <= 0) {
    return action(state, 'Sans lumière : le Voleur ne peut plus chercher de pièges.');
  }

  const next = clone(state);
  const zone = findZone(next, zoneId);
  const trap = findContent(zone, contentId);
  advanceClock(next, 1);
  const roll = rollDice('2d6');
  trap.searched = true;
  if (roll >= 10) {
    trap.searchResult = { roll, confirmed: true };
    addLog(next, `Recherche de piège (1 tour, test réussi) : piège confirmé (2d6 = ${roll}, DD ${trap.dcc_stats.dc}).`);
  } else {
    trap.falseAlarm = true;
    trap.searchResult = { roll, confirmed: false };
    addLog(next, `Recherche de piège (1 tour, test réussi) : fausse alerte (2d6 = ${roll}).`);
  }
  return action(next);
}

export function triggerTrap(state, zoneId, contentId) {
  requireExplore(state);
  const next = clone(state);
  const zone = findZone(next, zoneId);
  const trap = findContent(zone, contentId);
  if (trap.type !== 'Piège potentiel') throw new Error('Ce contenu n’est pas un piège.');
  if (trap.triggered) throw new Error('Ce piège a déjà été déclenché.');
  if (trap.falseAlarm) throw new Error('Ce n’était pas un piège : rien à déclencher.');

  trap.triggered = true;
  trap.triggerResult = {
    save: trap.dcc_stats.save,
    dc: trap.dcc_stats.dc,
    damage: trap.dcc_stats.damage
  };
  addLog(next, `Piège déclenché : JS ${trap.dcc_stats.save} DD ${trap.dcc_stats.dc} ou ${trap.dcc_stats.damage}.`);
  return action(next);
}

export function claimLoot(state, zoneId, contentId) {
  requireExplore(state);
  const next = clone(state);
  const zone = findZone(next, zoneId);
  const encounter = findContent(zone, contentId);
  if (encounter.type !== 'Rencontre') throw new Error('Ce contenu n’est pas une rencontre.');
  if (encounter.looted) throw new Error('Le butin de cette rencontre a déjà été récupéré.');

  const loot = rollTreasure(next.setup.level);
  encounter.looted = true;
  encounter.loot = { category: loot.category, detail: loot.detail };
  addLog(next, `Butin de victoire (${loot.category}) : ${loot.detail}.`);
  return action(next);
}

export function searchWalls(state, zoneId) {
  requireExplore(state);
  const currentZone = findZone(state, zoneId);
  if (!currentZone.wallSearch.available) throw new Error('Aucun mur à fouiller dans cette zone.');
  if (currentZone.wallSearch.secretDirection) throw new Error('Le passage secret a déjà été découvert.');

  const eligibleBefore = getEligibleSecretDirections(state, zoneId);
  if (eligibleBefore.length === 0) {
    return action(state, 'Aucune case libre adjacente : le passage ne peut pas s’ouvrir.');
  }

  const next = clone(state);
  const zone = findZone(next, zoneId);
  advanceClock(next, 1);
  const roll = rollDice('2d6');
  if (roll >= 10) {
    const eligible = getEligibleSecretDirections(next, zoneId);
    if (eligible.length === 0) {
      zone.wallSearch.lastResult = { roll, success: false };
      addLog(next, `Fouille des murs (1 tour) : aucun passage secret (2d6 = ${roll}).`);
      return action(next);
    }
    const direction = eligible[Math.floor(Math.random() * eligible.length)];
    zone.wallSearch.secretDirection = direction;
    zone.wallSearch.lastResult = { roll, success: true, direction };
    zone.doors.push({
      direction,
      kind: 'secret',
      doorType: 'Passage secret',
      material: null,
      status: null,
      trap: null,
      fake: false,
      revealed: true,
      explored: false,
      targetZoneId: null
    });
    addLog(next, `Fouille des murs (1 tour) : passage secret découvert vers le ${direction} (2d6 = ${roll}).`);
  } else {
    zone.wallSearch.lastResult = { roll, success: false };
    addLog(next, `Fouille des murs (1 tour) : aucun passage secret (2d6 = ${roll}).`);
  }
  return action(next);
}

// ---------------------------------------------------------------------------
// Temps, lumière, tension
// ---------------------------------------------------------------------------

export function addTurn(state) {
  requireExplore(state);
  const next = clone(state);
  advanceClock(next, 1);
  addLog(next, '1 tour écoulé (fouille / crochetage / repos court).');
  return action(next);
}

export function lightTorch(state) {
  requireExplore(state);
  const next = clone(state);
  next.clock.light = 6;
  addLog(next, 'Nouvelle torche allumée (6 tours).');
  return action(next);
}

export function lightLantern(state) {
  requireExplore(state);
  const next = clone(state);
  next.clock.light = 24;
  addLog(next, 'Lanterne allumée (24 tours).');
  return action(next);
}

export function rollTension(state) {
  requireExplore(state);
  const next = clone(state);
  const value = rollDice('1d6');
  next.tension = { value, sound: null, encounter: null };

  if (value === 1) {
    const enc = rollEncounter(next.setup.level, next.setup.size);
    next.tension.encounter = { ...enc, looted: false, loot: null };
    addLog(next, `Jet de tension (1) : Rencontre errante — ${enc.count}× ${enc.monster.name_fr} (${enc.reaction}).`);
  } else if (value === 2) {
    const sound = rollOnTable('sounds').fr;
    next.tension.sound = sound;
    addLog(next, `Jet de tension (2) : ${sound}.`);
  }
  return action(next);
}

export function claimTensionLoot(state) {
  requireExplore(state);
  if (!state.tension?.encounter) throw new Error('Aucune rencontre errante en cours.');
  if (state.tension.encounter.looted) throw new Error('Le butin de cette rencontre a déjà été récupéré.');

  const next = clone(state);
  const loot = rollTreasure(next.setup.level);
  next.tension.encounter.looted = true;
  next.tension.encounter.loot = { category: loot.category, detail: loot.detail };
  addLog(next, `Butin de victoire (${loot.category}) : ${loot.detail}.`);
  return action(next);
}

// ---------------------------------------------------------------------------
// Oracle
// ---------------------------------------------------------------------------

export function setOracleMod(state, mod) {
  const value = Number(mod);
  if (!ORACLE_MODS.includes(value)) throw new Error('Modificateur d’oracle invalide.');
  if (state.oracle.mod === value) return action(state);
  const next = clone(state);
  next.oracle.mod = value;
  return action(next);
}

function oracleVerdict(total) {
  if (total <= 2) return 'Non, et...';
  if (total <= 8) return 'Non';
  if (total <= 10) return 'Non, mais...';
  if (total <= 12) return 'Oui, mais...';
  if (total <= 18) return 'Oui';
  return 'Oui, et...';
}

export function rollOracle(state) {
  const next = clone(state);
  const mod = next.oracle.mod;
  const nat = rollDice('1d20');
  const total = nat + mod;
  const verdict = oracleVerdict(total);
  let twist = null;
  if (nat === 1 || nat === 10 || nat === 20) {
    twist = TWISTS[rollDice('1d12') - 1];
  }
  next.oracle.last = { mod, nat, total, verdict, twist };
  return action(next);
}

// ---------------------------------------------------------------------------
// Progression & réinitialisation
// ---------------------------------------------------------------------------

export function getDepthProgress(state) {
  const target = state.flavor?.targetDepth ?? null;
  const current = state.zones.length;
  if (target === null) return { current, target: null, status: 'none' };
  if (current < target) return { current, target, status: 'below' };
  if (current === target) return { current, target, status: 'reached' };
  return { current, target, status: 'exceeded' };
}

export function resetExploration(state) {
  const fresh = createInitialState();
  fresh.setup = normalizeSetup(state.setup);
  return action(fresh, 'Donjon réinitialisé.');
}

// ---------------------------------------------------------------------------
// Snapshot versionné
// ---------------------------------------------------------------------------

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isValidDoor(door) {
  if (!isPlainObject(door)) return false;
  if (!DIRECTIONS.includes(door.direction)) return false;
  if (!['door', 'arch', 'secret'].includes(door.kind)) return false;
  if (typeof door.explored !== 'boolean') return false;
  if (door.targetZoneId !== null && !Number.isInteger(door.targetZoneId)) return false;
  return typeof door.fake === 'boolean' && typeof door.revealed === 'boolean';
}

function isValidZone(zone) {
  if (!isPlainObject(zone)) return false;
  if (!Number.isInteger(zone.id) || zone.id < 1) return false;
  if (!Number.isInteger(zone.x) || !Number.isInteger(zone.y) || !inGrid(zone.x, zone.y)) return false;
  if (!['Salle', 'Couloir'].includes(zone.element)) return false;
  if (!Array.isArray(zone.contents) || !Array.isArray(zone.doors)) return false;
  if (!zone.doors.every(isValidDoor)) return false;
  if (!isPlainObject(zone.wallSearch)) return false;
  return zone.contents.every(c => isPlainObject(c) && typeof c.id === 'string' && typeof c.type === 'string');
}

export function isValidState(data) {
  if (!isPlainObject(data)) return false;
  if (data.version !== SNAPSHOT_VERSION) return false;
  if (!['setup', 'explore'].includes(data.step)) return false;
  if (!isPlainObject(data.setup)) return false;
  if (!Number.isInteger(data.setup.level) || data.setup.level < 1 || data.setup.level > 9) return false;
  if (!Number.isInteger(data.setup.size) || data.setup.size < 1 || data.setup.size > 8) return false;
  if (!Object.hasOwn(DEPTH_RANGES, data.setup.depthKey)) return false;
  if (!Array.isArray(data.zones) || !Array.isArray(data.journal)) return false;
  if (!isPlainObject(data.clock) || !Number.isFinite(data.clock.turn) || !Number.isFinite(data.clock.light)) return false;
  if (!isPlainObject(data.oracle) || !ORACLE_MODS.includes(data.oracle.mod)) return false;
  if (!Number.isInteger(data.nextZoneId) || data.nextZoneId < 1) return false;
  if (data.selectedZoneId !== null && !Number.isInteger(data.selectedZoneId)) return false;
  if (data.flavor !== null && !isPlainObject(data.flavor)) return false;
  if (data.tension !== null && !isPlainObject(data.tension)) return false;
  if (!data.zones.every(isValidZone)) return false;

  const ids = new Set(data.zones.map(z => z.id));
  if (ids.size !== data.zones.length) return false;
  if (data.zones.some(z => z.id >= data.nextZoneId)) return false;
  const cells = new Set(data.zones.map(z => `${z.x},${z.y}`));
  if (cells.size !== data.zones.length) return false;
  if (data.selectedZoneId !== null && !ids.has(data.selectedZoneId)) return false;

  if (data.step === 'explore') {
    if (!data.flavor || data.zones.length === 0) return false;
    if (data.selectedZoneId === null) return false;
  } else if (data.zones.length > 0) {
    return false;
  }
  return true;
}

export function serializeState(state) {
  return JSON.stringify(state);
}

export function parseSnapshot(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch (err) {
    return null;
  }
  return isValidState(data) ? data : null;
}
