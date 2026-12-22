import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Les données DCC sont chargées via fetch() dans le navigateur ; sous Node, on
// sert les fichiers locaux avec un fetch minimal.
globalThis.fetch = async url => {
  const file = path.join(ROOT, String(url).replace(/^\.\//, ''));
  return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(file, 'utf8')) };
};

const { initData } = await import('../script.js');
const E = await import('../exploration.js');
await initData();

const clone = value => structuredClone(value);

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function withRandom(sequence, fn) {
  const original = Math.random;
  let index = 0;
  Math.random = () => {
    const value = sequence[Math.min(index, sequence.length - 1)];
    index++;
    return value;
  };
  try {
    return fn();
  } finally {
    Math.random = original;
  }
}

function startedState(seed = 1) {
  Math.random = seeded(seed);
  let state = E.createInitialState();
  state = E.rollFlavor(state).state;
  return E.startExploration(state).state;
}

function pendingList(state) {
  const list = [];
  for (const zone of state.zones) {
    for (const door of E.getPendingDoors(zone)) list.push({ zoneId: zone.id, direction: door.direction });
  }
  return list;
}

function assertInvariants(state) {
  const cells = new Set();
  for (const zone of state.zones) {
    assert.ok(E.inGrid(zone.x, zone.y), 'zone dans la grille');
    const key = `${zone.x},${zone.y}`;
    assert.ok(!cells.has(key), 'une seule zone par case');
    cells.add(key);

    const dirs = zone.doors.map(d => d.direction);
    assert.equal(new Set(dirs).size, dirs.length, 'une seule porte par direction');
    assert.equal(zone.doors.length, new Set(zone.doors.map(d => `${d.direction}`)).size);

    for (const door of E.getPendingDoors(zone)) {
      if (door.fake) continue;
      const target = E.cellInDirection(zone, door.direction);
      assert.ok(E.inGrid(target.x, target.y), 'porte en attente dans la grille');
      assert.equal(E.getZoneAt(state, target.x, target.y), null, 'porte en attente vers case vide');
    }

    for (const door of E.getExploredDoors(zone)) {
      const target = E.getZoneById(state, door.targetZoneId);
      assert.ok(target, 'cible explorée existante');
      assert.equal(Math.abs(zone.x - target.x) + Math.abs(zone.y - target.y), 1, 'zones adjacentes');
      const reciprocal = target.doors.find(d => d.explored && d.targetZoneId === zone.id);
      assert.ok(reciprocal, 'porte réciproque explorée');
      assert.equal(reciprocal.direction, E.OPPOSITE[door.direction]);
    }
  }
}

// ---------------------------------------------------------------------------
// Étape I et première zone
// ---------------------------------------------------------------------------

test('étape I : flavor relançable, réglages normalisés, démarrage verrouillé', () => {
  let state = E.createInitialState();
  assert.equal(state.step, 'setup');
  assert.throws(() => E.startExploration(state), /flavor/i);

  state = E.setSetup(state, { level: 99, size: 0, depthKey: 'medium' }).state;
  assert.deepEqual(state.setup, { level: 9, size: 1, depthKey: 'medium' });

  state = withRandom([0.5, 0.2, 0.3, 0.4, 0.5, 0.6], () => E.rollFlavor(state).state);
  assert.ok(state.flavor);
  assert.ok(state.flavor.targetDepth >= 9 && state.flavor.targetDepth <= 11);

  const firstFlavor = clone(state.flavor);
  state = withRandom([0.1, 0.2, 0.3, 0.4, 0.1, 0.9], () => E.rollFlavor(state).state);
  assert.notDeepEqual(state.flavor, firstFlavor, 'le flavor peut être relancé avant la première zone');

  // Changer la profondeur invalide le flavor (la profondeur cible en fait partie).
  const changed = E.setSetup(state, { depthKey: 'long' });
  assert.equal(changed.state.flavor, null);
  assert.match(changed.notice, /Profondeur modifiée/);

  state = E.setSetup(changed.state, { depthKey: 'short' }).state;
  state = withRandom([0.5, 0.2, 0.3, 0.4, 0.5, 0.6], () => E.rollFlavor(state).state);
  const started = E.startExploration(state).state;
  assert.equal(started.step, 'explore');
  assert.equal(started.zones.length, 1);
  assert.equal(started.zones[0].x, E.START_CELL.x);
  assert.equal(started.zones[0].y, E.START_CELL.y);
  assert.deepEqual(started.clock, { turn: 1, light: 5 });
  assert.equal(started.selectedZoneId, 1);
  assert.throws(() => E.rollFlavor(started), /verrouillé/i);
  assert.equal(E.setSetup(started, { level: 2 }).state.setup.level, started.setup.level, 'réglages verrouillés');
});

test('première zone : toujours au moins une porte réelle, jamais de porte vers le hors-grille', () => {
  for (let seed = 1; seed <= 250; seed++) {
    const state = startedState(seed);
    const zone = state.zones[0];
    const realPending = E.getPendingDoors(zone).filter(d => !d.fake);
    assert.ok(realPending.length >= 1, `seed ${seed} : première zone avec au moins une porte réelle`);
    assert.equal(zone.entryDirection, null);
    for (const door of E.getPendingDoors(zone)) {
      if (door.fake) continue;
      const target = E.cellInDirection(zone, door.direction);
      assert.ok(E.inGrid(target.x, target.y));
    }
    for (const door of zone.doors) {
      if (door.fake && !door.revealed) {
        const view = E.describeDoor(door);
        assert.equal(view.concealed, true);
        assert.equal(view.badge, null);
        assert.ok(!/fausse/i.test(`${view.typeLabel} ${view.statusLabel} ${view.detail}`), 'fausse porte masquée');
      }
    }
    assertInvariants(state);
  }
});

// ---------------------------------------------------------------------------
// Exploration, portes, convergence, boucles
// ---------------------------------------------------------------------------

test('exploration aléatoire : invariants de grille, portes et convergence', () => {
  for (let seed = 1; seed <= 60; seed++) {
    Math.random = seeded(seed * 7919);
    let state = startedState(seed * 31);
    let guard = 0;

    while (guard++ < 40) {
      const pending = pendingList(state);
      if (!pending.length) break;
      const pick = pending[Math.floor(Math.random() * pending.length)];
      const zone = E.getZoneById(state, pick.zoneId);
      const door = zone.doors.find(d => d.direction === pick.direction && E.isPendingDoor(d));

      if (door.fake) {
        const before = clone(state);
        const result = E.openDoor(state, zone.id, pick.direction);
        assert.equal(result.state.zones.length, before.zones.length, 'fausse porte : aucune zone');
        assert.equal(result.state.clock.turn, before.clock.turn, 'fausse porte : aucun tour');
        assert.ok(result.notice);
        state = result.state;
        assertInvariants(state);
        continue;
      }

      const target = E.cellInDirection(zone, pick.direction);
      const convergent = pendingList(state).filter(item => {
        if (item.zoneId === zone.id) return false;
        const other = E.getZoneById(state, item.zoneId);
        const otherDoor = other.doors.find(d => d.direction === item.direction);
        if (otherDoor.fake) return false;
        const aimed = E.cellInDirection(other, item.direction);
        return aimed.x === target.x && aimed.y === target.y;
      });
      const beforeCount = state.zones.length;

      state = E.openDoor(state, zone.id, pick.direction).state;
      assert.equal(state.zones.length, beforeCount + 1);
      const newZone = state.zones[state.zones.length - 1];
      assert.equal(newZone.x, target.x);
      assert.equal(newZone.y, target.y);
      const back = newZone.doors.find(d => d.direction === E.OPPOSITE[pick.direction] && d.explored && d.targetZoneId === zone.id);
      assert.ok(back, 'porte arrière garantie');

      for (const item of convergent) {
        const other = E.getZoneById(state, item.zoneId);
        const otherDoor = other.doors.find(d => d.direction === item.direction);
        assert.equal(otherDoor.explored, true, 'porte convergente conservée et explorée');
        assert.equal(otherDoor.targetZoneId, newZone.id);
        const mirror = newZone.doors.find(d => d.direction === E.OPPOSITE[item.direction] && d.explored && d.targetZoneId === other.id);
        assert.ok(mirror, 'connexion réciproque sur la nouvelle zone');
      }
      assertInvariants(state);
    }
  }
});

test('convergence de deux portes en attente vers la même case : aucune porte ne disparaît', () => {
  const state = E.createInitialState();
  state.step = 'explore';
  state.flavor = { type: 'Forteresse', construction: 'Maçonnerie', status: 'En ruines', location: 'Marais', targetDepth: 7, targetLabel: 'Court' };
  state.clock = { turn: 2, light: 5 };
  state.nextZoneId = 3;
  state.selectedZoneId = 1;
  state.zones = [
    {
      id: 1, x: 4, y: 4, element: 'Salle', elementEn: 'Room', size: 'Moyen', shape: 'Rectangle', shapeKey: 'rect',
      atmosphere: 'Rien de spécial', contentRolls: 1, contents: [{ id: '1-c1', type: 'Vide' }],
      doors: [{ direction: 'Est', kind: 'door', doorType: 'Porte', material: 'Bois', status: 'Verrouillée', trap: null, fake: false, revealed: true, explored: false, targetZoneId: null }],
      entryDirection: null, wallSearch: { available: false, lastResult: null, secretDirection: null }
    },
    {
      id: 2, x: 5, y: 5, element: 'Couloir', elementEn: 'Corridor', size: 'Petit', shape: 'Linéaire', shapeKey: 'line',
      atmosphere: 'Air froid et humide', contentRolls: 1, contents: [{ id: '2-c1', type: 'Vide' }],
      doors: [{ direction: 'Nord', kind: 'arch', doorType: 'Arche / Passage libre', material: null, status: null, trap: null, fake: false, revealed: true, explored: false, targetZoneId: null }],
      entryDirection: null, wallSearch: { available: false, lastResult: null, secretDirection: null }
    }
  ];

  // La nouvelle zone tire Nord + Ouest (en plus de la porte arrière Ouest et de
  // la connexion Sud imposée par la porte Nord de la zone 2).
  const result = E.openDoor(state, 1, 'Est');
  const next = result.state;
  const newZone = E.getZoneById(next, 3);
  assert.ok(newZone);
  assert.deepEqual({ x: newZone.x, y: newZone.y }, { x: 5, y: 4 });
  assert.equal(next.clock.turn, 3);

  // Porte utilisée : Est de la zone 1 → Ouest de la nouvelle zone.
  const door1 = E.getZoneById(next, 1).doors.find(d => d.direction === 'Est');
  assert.equal(door1.explored, true);
  assert.equal(door1.targetZoneId, 3);
  assert.ok(newZone.doors.some(d => d.direction === 'Ouest' && d.explored && d.targetZoneId === 1 && d.status === 'Verrouillée'));

  // Porte en attente de la zone 2 : Nord → Sud de la nouvelle zone (conservée).
  const door2 = E.getZoneById(next, 2).doors.find(d => d.direction === 'Nord');
  assert.equal(door2.explored, true);
  assert.equal(door2.targetZoneId, 3);
  const mirror = newZone.doors.find(d => d.direction === 'Sud');
  assert.ok(mirror);
  assert.equal(mirror.explored, true);
  assert.equal(mirror.targetZoneId, 2);
  assert.equal(mirror.kind, 'arch');

  // Une seule porte par direction, et la nouvelle zone a bien ses propres portes.
  assert.equal(newZone.doors.length, new Set(newZone.doors.map(d => d.direction)).size);
  assert.ok(newZone.doors.length >= 2);
  assertInvariants(next);
});

test('passage secret : convergence sans réservation de case', () => {
  const state = E.createInitialState();
  state.step = 'explore';
  state.flavor = { type: 'Temple', construction: 'Maçonnerie', status: 'En ruines', location: 'Colline', targetDepth: 8, targetLabel: 'Court' };
  state.clock = { turn: 4, light: 4 };
  state.nextZoneId = 3;
  state.selectedZoneId = 1;
  state.zones = [
    {
      id: 1, x: 4, y: 4, element: 'Salle', elementEn: 'Room', size: 'Moyen', shape: 'Rectangle', shapeKey: 'rect',
      atmosphere: 'Rien de spécial', contentRolls: 1, contents: [{ id: '1-c1', type: 'Vide' }],
      doors: [], entryDirection: null, wallSearch: { available: true, lastResult: null, secretDirection: null }
    },
    {
      id: 2, x: 5, y: 5, element: 'Couloir', elementEn: 'Corridor', size: 'Petit', shape: 'Linéaire', shapeKey: 'line',
      atmosphere: 'Rien de spécial', contentRolls: 1, contents: [{ id: '2-c1', type: 'Vide' }],
      doors: [{ direction: 'Nord', kind: 'door', doorType: 'Porte', material: 'Bois', status: 'Ouverte', trap: null, fake: false, revealed: true, explored: false, targetZoneId: null }],
      entryDirection: null, wallSearch: { available: false, lastResult: null, secretDirection: null }
    }
  ];

  // 2d6 = 12, puis choix parmi [Nord, Est, Sud, Ouest] : index 1 → Est (vers 5,4).
  const searched = withRandom([0.99, 0.99, 0.3], () => E.searchWalls(state, 1)).state;
  const zone1 = E.getZoneById(searched, 1);
  assert.deepEqual(zone1.wallSearch.lastResult, { roll: 12, success: true, direction: 'Est' });
  const secretDoor = zone1.doors.find(d => d.kind === 'secret');
  assert.ok(secretDoor);
  assert.equal(secretDoor.direction, 'Est');
  assert.equal(searched.clock.turn, 5);
  // La case cible n'est pas réservée : la porte en attente de la zone 2 la vise toujours.
  const door2Before = E.getZoneById(searched, 2).doors.find(d => d.direction === 'Nord');
  assert.equal(door2Before.explored, false);

  // La zone 2 génère la zone 3 dans cette case : le passage secret est conservé.
  const opened = withRandom([0.9], () => E.openDoor(searched, 2, 'Nord')).state;
  const zone3 = E.getZoneById(opened, 3);
  assert.deepEqual({ x: zone3.x, y: zone3.y }, { x: 5, y: 4 });
  const sourceSecret = E.getZoneById(opened, 1).doors.find(d => d.kind === 'secret');
  assert.equal(sourceSecret.explored, true);
  assert.equal(sourceSecret.targetZoneId, 3);
  const reverseSecret = zone3.doors.find(d => d.direction === 'Ouest');
  assert.ok(reverseSecret);
  assert.equal(reverseSecret.kind, 'secret');
  assert.equal(reverseSecret.explored, true);
  assert.equal(reverseSecret.targetZoneId, 1);
  assertInvariants(opened);
});

test('fausse porte : masquée puis démasquée sans tour ni zone', () => {
  let found = null;
  for (let seed = 1; seed <= 300 && !found; seed++) {
    Math.random = seeded(seed);
    let state = startedState(seed);
    let guard = 0;
    while (guard++ < 20) {
      const pending = pendingList(state);
      const fakeItem = pending.find(item => {
        const zone = E.getZoneById(state, item.zoneId);
        return zone.doors.find(d => d.direction === item.direction)?.fake;
      });
      if (fakeItem) { found = { state, ...fakeItem }; break; }
      const next = pending.find(item => !E.getZoneById(state, item.zoneId).doors.find(d => d.direction === item.direction).fake);
      if (!next) break;
      state = E.openDoor(state, next.zoneId, next.direction).state;
    }
  }
  assert.ok(found, 'un scénario avec Fausse porte doit être trouvé');

  const before = found.state;
  const zoneBefore = E.getZoneById(before, found.zoneId);
  const fakeDoor = zoneBefore.doors.find(d => d.direction === found.direction);
  assert.equal(fakeDoor.fake, true);
  assert.equal(fakeDoor.revealed, false);
  assert.equal(E.describeDoor(fakeDoor).concealed, true);

  const result = E.openDoor(before, found.zoneId, found.direction);
  assert.match(result.notice, /Fausse porte/);
  assert.equal(result.state.zones.length, before.zones.length);
  assert.equal(result.state.clock.turn, before.clock.turn);
  assert.equal(result.state.clock.light, before.clock.light);
  const zoneAfter = E.getZoneById(result.state, found.zoneId);
  const revealed = zoneAfter.doors.find(d => d.direction === found.direction);
  assert.equal(revealed.fake, true);
  assert.equal(revealed.revealed, true);
  assert.equal(revealed.explored, false);
  assert.equal(E.getPendingDoors(zoneAfter).some(d => d.direction === found.direction), false);
  assert.ok(E.getRevealedFakeDoors(zoneAfter).some(d => d.direction === found.direction));
  assert.throws(() => E.openDoor(result.state, found.zoneId, found.direction), /disponible/i);
  assertInvariants(result.state);
});

// ---------------------------------------------------------------------------
// Actions de zone, temps, tension, oracle
// ---------------------------------------------------------------------------

test('pièges : lumière requise, fouille unique, fausse alerte, déclenchement', () => {
  const makeState = () => {
    const state = E.createInitialState();
    state.step = 'explore';
    state.flavor = { type: 'Mine', construction: 'Creusée', status: 'En ruines', location: 'Montagne', targetDepth: 7, targetLabel: 'Court' };
    state.clock = { turn: 1, light: 0 };
    state.nextZoneId = 2;
    state.selectedZoneId = 1;
    state.zones = [{
      id: 1, x: 4, y: 4, element: 'Couloir', elementEn: 'Corridor', size: 'Petit', shape: 'Linéaire', shapeKey: 'line',
      atmosphere: 'Rien de spécial', contentRolls: 1,
      contents: [{
        id: '1-c1', type: 'Piège potentiel', trap: 'Fléchettes', trigger: 'Marcher dessus',
        dcc_stats: { severity: 'Mineur', dc: '11', damage: '1d4', save: 'Réflexes' },
        searched: false, falseAlarm: false, searchResult: null, triggered: false, triggerResult: null
      }],
      doors: [], entryDirection: null, wallSearch: { available: false, lastResult: null, secretDirection: null }
    }];
    return state;
  };

  // Sans lumière : aucun effet, aucun tour consommé.
  let state = makeState();
  const blocked = E.searchTrap(state, 1, '1-c1');
  assert.match(blocked.notice, /Sans lumière/);
  assert.equal(blocked.state.clock.turn, 1);

  // Avec lumière : fouille réussie (2d6 = 12) → piège confirmé, déclenchement encore possible.
  state = E.lightTorch(state).state;
  state = withRandom([0.99, 0.99], () => E.searchTrap(state, 1, '1-c1')).state;
  let trap = E.getZoneById(state, 1).contents[0];
  assert.equal(trap.searched, true);
  assert.deepEqual(trap.searchResult, { roll: 12, confirmed: true });
  assert.equal(state.clock.turn, 2);
  assert.equal(state.clock.light, 5);
  assert.throws(() => E.searchTrap(state, 1, '1-c1'), /déjà été fouillé/);

  state = E.triggerTrap(state, 1, '1-c1').state;
  trap = E.getZoneById(state, 1).contents[0];
  assert.equal(trap.triggered, true);
  assert.equal(trap.triggerResult.dc, '11');
  assert.throws(() => E.triggerTrap(state, 1, '1-c1'), /déjà été déclenché/);

  // Fausse alerte : la fouille et le déclenchement deviennent indisponibles.
  let other = makeState();
  other = E.lightTorch(other).state;
  other = withRandom([0, 0], () => E.searchTrap(other, 1, '1-c1')).state;
  const falseTrap = E.getZoneById(other, 1).contents[0];
  assert.equal(falseTrap.falseAlarm, true);
  assert.deepEqual(falseTrap.searchResult, { roll: 2, confirmed: false });
  assert.throws(() => E.triggerTrap(other, 1, '1-c1'), /pas un piège/i);
});

test('butin, fouille des murs relançable, temps et lumière', () => {
  let state = E.createInitialState();
  state.step = 'explore';
  state.flavor = { type: 'Tanière', construction: 'Naturelle', status: 'Intacte', location: 'Forêt', targetDepth: 7, targetLabel: 'Court' };
  state.clock = { turn: 1, light: 5 };
  state.nextZoneId = 2;
  state.selectedZoneId = 1;
  state.zones = [{
    id: 1, x: 4, y: 4, element: 'Salle', elementEn: 'Room', size: 'Moyen', shape: 'Rectangle', shapeKey: 'rect',
    atmosphere: 'Rien de spécial', contentRolls: 2,
    contents: [
      { id: '1-c1', type: 'Rencontre', category: 'Bête', count: 2, reaction: 'Hostile', monster: { name_fr: 'Rat', init: 1, atk: 'Morsure', ac: '11', hd: '1d4', mv: '9m', act: '1d20', sv: { fort: 0, ref: 1, will: -1 }, al: 'N', special: 'Aucun' }, looted: false, loot: null },
      { id: '1-c2', type: 'Vide' }
    ],
    doors: [], entryDirection: null, wallSearch: { available: true, lastResult: null, secretDirection: null }
  }];

  state = E.claimLoot(state, 1, '1-c1').state;
  const encounter = E.getZoneById(state, 1).contents[0];
  assert.equal(encounter.looted, true);
  assert.ok(encounter.loot.category && encounter.loot.detail);
  assert.throws(() => E.claimLoot(state, 1, '1-c1'), /déjà/);

  // Échec de fouille des murs : 1 tour, relançable.
  const failed = withRandom([0, 0], () => E.searchWalls(state, 1)).state;
  assert.deepEqual(E.getZoneById(failed, 1).wallSearch.lastResult, { roll: 2, success: false });
  assert.equal(failed.clock.turn, 2);
  assert.equal(failed.clock.light, 4);
  assert.equal(E.getPendingDoors(E.getZoneById(failed, 1)).length, 0);

  // Relance réussie : 2d6 = 12, direction Ouest (index 3 sur 4).
  const succeeded = withRandom([0.99, 0.99, 0.9], () => E.searchWalls(failed, 1)).state;
  const zone = E.getZoneById(succeeded, 1);
  assert.equal(zone.wallSearch.lastResult.success, true);
  assert.ok(zone.doors.some(d => d.kind === 'secret' && d.direction === zone.wallSearch.lastResult.direction));
  assert.equal(E.getPendingDoors(zone).length, 1);
  assert.throws(() => E.searchWalls(succeeded, 1), /déjà été découvert/);

  // Temps & lumière.
  assert.equal(E.addTurn(succeeded).state.clock.turn, 4);
  assert.equal(E.lightLantern(succeeded).state.clock.light, 24);
  assert.equal(E.lightTorch(succeeded).state.clock.light, 6);
});

test('tension, butin errant, oracle et réinitialisation', () => {
  let state = startedState(42);

  // Forcer une rencontre errante : 1d6 = 1.
  state = withRandom([0], () => E.rollTension(state)).state;
  assert.equal(state.tension.value, 1);
  assert.ok(state.tension.encounter);
  assert.equal(state.tension.encounter.looted, false);
  state = E.claimTensionLoot(state).state;
  assert.equal(state.tension.encounter.looted, true);
  assert.throws(() => E.claimTensionLoot(state), /déjà/);

  // Oracle : modificateur et rebondissement.
  state = E.setOracleMod(state, 4).state;
  assert.equal(state.oracle.mod, 4);
  assert.throws(() => E.setOracleMod(state, 3), /invalide/);
  state = withRandom([0.99, 0.5], () => E.rollOracle(state)).state;
  assert.equal(state.oracle.last.nat, 20);
  assert.equal(state.oracle.last.total, 24);
  assert.equal(state.oracle.last.verdict, 'Oui, et...');
  assert.ok(state.oracle.last.twist);

  state = E.setSetup(state, { level: 4, size: 5, depthKey: 'long' }).state;
  assert.equal(state.setup.level, 1, 'setSetup ne modifie pas une exploration commencée');

  const beforeReset = clone(state);
  const reset = E.resetExploration(state);
  assert.equal(reset.state.step, 'setup');
  assert.equal(reset.state.flavor, null);
  assert.deepEqual(reset.state.zones, []);
  assert.deepEqual(reset.state.clock, { turn: 0, light: 6 });
  assert.equal(reset.state.tension, null);
  assert.deepEqual(reset.state.oracle, { mod: 0, last: null });
  assert.deepEqual(reset.state.journal, []);
  assert.deepEqual(reset.state.setup, beforeReset.setup, 'réglages conservés');
  assert.ok(reset.notice);
});

// ---------------------------------------------------------------------------
// Snapshot versionné
// ---------------------------------------------------------------------------

test('snapshot : aller-retour, corruption et version inconnue', () => {
  const state = startedState(7);
  const raw = E.serializeState(state);
  const parsed = E.parseSnapshot(raw);
  assert.deepEqual(parsed, state);
  assert.equal(E.parseSnapshot('{bad json'), null);
  assert.equal(E.parseSnapshot(''), null);
  assert.equal(E.parseSnapshot(JSON.stringify({ ...state, version: 999 })), null);
  assert.equal(E.parseSnapshot(JSON.stringify({ ...state, zones: [{ ...state.zones[0], x: 99 }] })), null);
  assert.equal(E.parseSnapshot(JSON.stringify({ ...state, selectedZoneId: 12345 })), null);
  assert.equal(E.parseSnapshot(JSON.stringify({ ...state, step: 'setup' })), null, 'setup avec zones invalide');

  const fresh = E.createInitialState();
  assert.ok(E.parseSnapshot(E.serializeState(fresh)));
});
