// Interface de l'application : rendu, événements, feuilles, modale et thème.
// Toute la logique de jeu vit dans exploration.js.

import { initData } from './script.js';
import {
  STORAGE_KEY,
  GRID_SIZE,
  DIRECTIONS,
  getZoneById,
  getPendingDoors,
  getExploredDoors,
  getRevealedFakeDoors,
  getEligibleSecretDirections,
  describeDoor,
  getDepthProgress,
  createInitialState,
  setSetup,
  rollFlavor,
  startExploration,
  selectZone,
  openDoor,
  searchTrap,
  triggerTrap,
  claimLoot,
  searchWalls,
  addTurn,
  lightTorch,
  lightLantern,
  rollTension,
  claimTensionLoot,
  setOracleMod,
  rollOracle,
  resetExploration,
  parseSnapshot,
  serializeState
} from './exploration.js';

// ---------------------------------------------------------------------------
// Constantes & état local de l'interface
// ---------------------------------------------------------------------------

const THEME_KEY = 'dcc-theme';
const DIR_SHORT = { Nord: 'n', Est: 'e', Sud: 's', Ouest: 'w' };
const ORACLE_OPTIONS = [
  [-4, 'Très improbable (-4)'],
  [-2, 'Improbable (-2)'],
  [0, '50 / 50 (0)'],
  [2, 'Probable (+2)'],
  [4, 'Très probable (+4)']
];
const TIME_RULES = "Jet de tension tous les 2 tours ou après un combat bruyant. Sur 1 : rencontre errante de la profondeur du groupe. Sur 2 : bruit ou signe inquiétant. Sans lumière : −1d sur la chaîne de dés (d20 → d16) et le Voleur ne peut plus chercher de pièges. Pas de repos long dans le donjon : sorts perdus, Chance brûlée et Désaveu ne reviennent qu'à la surface.";

const $ = id => document.getElementById(id);

let state = createInitialState();
let dataReady = false;
let dataError = null;
let currentSheet = null; // 'time' | 'tension' | 'journal' | 'flavor' | 'oracle'
let lastFocusBeforeSheet = null;
let lastFocusBeforeModal = null;
let pendingFocusSelector = null;
let toastTimer = null;
let storageWarned = false;

const esc = value => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const icon = (name, extraClass = '') =>
  `<svg class="icon${extraClass ? ` ${extraClass}` : ''}" aria-hidden="true"><use href="#i-${name}"></use></svg>`;

// ---------------------------------------------------------------------------
// Thème clair / sombre
// ---------------------------------------------------------------------------

function applyTheme(theme, persist = false) {
  const current = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = current;
  const toggle = $('themeToggle');
  toggle.setAttribute('aria-checked', current === 'dark' ? 'true' : 'false');
  toggle.title = current === 'dark'
    ? 'Thème sombre « Torche » — activer le thème clair « Parchemin »'
    : 'Thème clair « Parchemin » — activer le thème sombre « Torche »';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', current === 'dark' ? '#0e0b09' : '#e7d7b8');
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, current);
    } catch (err) { /* stockage indisponible : le thème reste appliqué pour la session */ }
  }
}

// ---------------------------------------------------------------------------
// Persistance et toast
// ---------------------------------------------------------------------------

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, serializeState(state));
  } catch (err) {
    if (!storageWarned) {
      storageWarned = true;
      showToast('Sauvegarde locale impossible : la progression ne sera pas conservée.', 'danger');
    }
  }
}

function showToast(message, tone = 'info') {
  const toast = $('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.className = `toast toast--${tone}`;
  toast.hidden = false;
  window.clearTimeout(toastTimer);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
    window.setTimeout(() => { toast.hidden = true; }, 220);
  }, 3400);
}

function commit(result, { focusSelector = null, tone = null } = {}) {
  state = result.state;
  persist();
  pendingFocusSelector = focusSelector || (currentSheet ? '#sheetBody' : null);
  renderAll();
  if (result.notice) showToast(result.notice, tone || 'info');
}

function runAction(fn, options = {}) {
  try {
    const result = fn();
    commit(result, options);
  } catch (err) {
    console.error(err);
    showToast(err.message || 'Action impossible.', 'danger');
  }
}

// ---------------------------------------------------------------------------
// Rendu : en-tête, statut, flavor
// ---------------------------------------------------------------------------

function renderAll() {
  const exploring = state.step === 'explore';
  $('btnReset').hidden = !exploring;
  $('statusBar').hidden = !exploring;
  $('flavorBand').hidden = !exploring;
  $('setupView').hidden = exploring;
  $('exploreView').hidden = !exploring;

  if (exploring) {
    renderStatus();
    renderFlavorBand();
    renderGrid();
    renderZoneCard();
  } else {
    renderSetup();
  }
  renderSheet();

  if (pendingFocusSelector) {
    const selector = pendingFocusSelector;
    pendingFocusSelector = null;
    const target = document.querySelector(selector);
    if (target) target.focus({ preventScroll: true });
  }
}

function syncSetupInputs() {
  $('partyLevel').value = String(state.setup.level);
  $('partySize').value = String(state.setup.size);
  $('dungeonDepth').value = state.setup.depthKey;
}

function renderSetup() {
  syncSetupInputs();
  const flavor = state.flavor;
  const rollBtn = $('btnRollFlavor');
  const firstBtn = $('btnFirstZone');
  const result = $('flavorResult');
  const notice = $('setupNotice');

  rollBtn.textContent = flavor ? 'Relancer le flavor' : 'Tirer le flavor';
  rollBtn.disabled = !dataReady;
  firstBtn.hidden = !flavor;
  firstBtn.disabled = !dataReady;

  if (flavor) {
    result.innerHTML = `<strong>${esc(flavor.type)}</strong> (${esc(flavor.location)}) — ${esc(flavor.construction)}, <em>${esc(flavor.status.toLowerCase())}</em>.` +
      `<br><span class="output-note">Profondeur cible : <strong>${flavor.targetDepth}</strong> zones (donjon ${esc(flavor.targetLabel.toLowerCase())}).</span>`;
  } else {
    result.textContent = 'Aucun flavor tiré.';
  }

  if (dataError) {
    notice.innerHTML = `${icon('trap')} Erreur de chargement des données : ${esc(dataError)}. Lancez le site avec start.cmd.`;
    notice.hidden = false;
  } else {
    notice.hidden = true;
    notice.textContent = '';
  }
}

function renderStatus() {
  const { turn, light } = state.clock;
  $('statusTurn').textContent = String(turn);
  $('statusTime').textContent = `${turn * 10} min`;
  $('statusLight').textContent = light > 0 ? String(light) : 'Éteinte';
  $('statusLightUnit').textContent = light > 0 ? (light === 1 ? 'tour' : 'tours') : '−1d chaîne';
  const lightStat = $('statusLightStat');
  lightStat.classList.toggle('is-low', light <= 1);
  lightStat.classList.toggle('is-out', light <= 0);
  $('btnTimeSheet').setAttribute(
    'aria-label',
    `Temps et Lumière : tour ${turn}, ${turn * 10} minutes, lumière ${light > 0 ? `${light} ${light === 1 ? 'tour' : 'tours'}` : 'éteinte, moins 1d sur la chaîne de dés'}`
  );
}

function renderFlavorBand() {
  const flavor = state.flavor;
  if (!flavor) return;
  $('flavorType').textContent = flavor.type;
  $('flavorLocation').textContent = flavor.location;
  const depth = getDepthProgress(state);
  const progress = $('flavorProgress');
  let text = `${depth.current}/${depth.target} zones`;
  let extraClass = '';
  if (depth.status === 'reached' || depth.status === 'exceeded') {
    text = `${depth.current}/${depth.target} zones · Boss possible`;
    extraClass = depth.status === 'reached' ? 'is-boss' : 'is-boss is-exceeded';
  }
  progress.className = `flavor-progress ${extraClass}`.trim();
  progress.innerHTML = `<span>${esc(text)}</span>${icon('chevron-down')}`;
  $('btnFlavorSheet').setAttribute(
    'aria-label',
    `Flavor : ${flavor.type}, ${flavor.location}. ${text}. Voir le détail.`
  );
}

// ---------------------------------------------------------------------------
// Rendu : grille 9×9
// ---------------------------------------------------------------------------

function renderDoorMarker(zone, door) {
  const view = describeDoor(door);
  const markerIcon = door.kind === 'arch' ? 'arch' : door.kind === 'secret' ? 'secret' : 'door';
  const badge = view.badge
    ? `<span class="door-badge door-badge--${view.badge}" aria-hidden="true">${icon(view.badge)}</span>`
    : '';
  let aria;
  if (view.concealed) aria = `Explorer la porte ${door.direction} (${view.material} — ${view.statusLabel})`;
  else if (door.kind === 'secret') aria = `Emprunter le passage secret ${door.direction}`;
  else if (door.kind === 'arch') aria = `Explorer l’arche ${door.direction} (Passage libre)`;
  else aria = `Explorer la porte ${door.direction} (${view.statusLabel}${view.material ? `, ${view.material}` : ''})`;

  return `<button type="button" class="door-marker dir-${DIR_SHORT[door.direction]}${door.kind === 'secret' ? ' door-marker--secret' : ''}" data-action="open-door" data-zone-id="${zone.id}" data-direction="${door.direction}" aria-label="${esc(aria)}" title="${esc(aria)}">${icon(markerIcon)}${badge}</button>`;
}

function renderGrid() {
  const zoneByCell = new Map(state.zones.map(zone => [`${zone.x},${zone.y}`, zone]));
  let html = '';

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      const zone = zoneByCell.get(`${x},${y}`);
      if (!zone) {
        html += '<div class="grid-cell grid-cell--empty" aria-hidden="true"></div>';
        continue;
      }

      const selected = zone.id === state.selectedZoneId;
      let inner = '';

      for (const door of getExploredDoors(zone)) {
        inner += `<span class="edge-open dir-${DIR_SHORT[door.direction]}" aria-hidden="true"></span>`;
      }

      const tileAria = `Zone ${zone.id} : ${zone.element} (${zone.size.toLowerCase()}), ${zone.shape}${selected ? ', sélectionnée' : ''}.`;
      inner += `<button type="button" class="zone-tile${selected ? ' is-selected' : ''}" data-action="select-zone" data-zone-id="${zone.id}" aria-pressed="${selected}" aria-label="${esc(tileAria)}" title="#${zone.id} ${esc(zone.element)} — ${esc(zone.shape)}"><span class="zone-num" aria-hidden="true">#${zone.id}</span><svg class="icon shape-icon" aria-hidden="true"><use href="#i-shape-${zone.shapeKey}"></use></svg></button>`;

      const pending = getPendingDoors(zone)
        .slice()
        .sort((a, b) => DIRECTIONS.indexOf(a.direction) - DIRECTIONS.indexOf(b.direction));
      for (const door of pending) inner += renderDoorMarker(zone, door);

      html += `<div class="grid-cell" data-x="${x}" data-y="${y}">${inner}</div>`;
    }
  }

  $('dungeonGrid').innerHTML = html;
}

// ---------------------------------------------------------------------------
// Rendu : fiche de zone (actions puis descriptif)
// ---------------------------------------------------------------------------

function actionButtonHTML({ action, title, sub, iconName, className = '', zoneId = null, direction = null, contentId = null, disabled = false }) {
  const data = [
    `data-action="${action}"`,
    zoneId !== null ? `data-zone-id="${zoneId}"` : '',
    direction ? `data-direction="${direction}"` : '',
    contentId ? `data-content-id="${esc(contentId)}"` : ''
  ].filter(Boolean).join(' ');
  const classes = `action-btn${className ? ` ${className}` : ''}`;
  return `<button type="button" class="${classes}" ${data}${disabled ? ' disabled' : ''}>
    <span class="action-icon">${icon(iconName)}</span>
    <span class="action-text"><span class="action-title">${esc(title)}</span><span class="action-sub">${esc(sub)}</span></span>
    <span class="action-go" aria-hidden="true">${icon('chevron-right')}</span>
  </button>`;
}

function doneItemHTML({ iconName = 'check', title, result, tone = '' }) {
  return `<div class="done-item${tone ? ` done-item--${tone}` : ''}">
    <span class="done-mark">${icon(iconName)}</span>
    <span class="action-text"><span class="action-title">${esc(title)}</span><span class="done-result">${esc(result)}</span></span>
  </div>`;
}

function renderEncounterItem(c) {
  const m = c.monster;
  const fmt = value => (value >= 0 ? `+${value}` : `${value}`);
  const passiveNote = ['Effrayé', 'Amical', 'Neutre'].includes(c.reaction)
    ? `<div class="reaction-note">${icon('parley')}<span>N'attaque pas à vue : négociation, corruption ou contournement possible.</span></div>`
    : '';
  return `<div class="item-box danger">
    <div class="item-title">
      ${icon('sword')}
      <strong>Rencontre : ${esc(c.count)}× ${esc(m.name_fr)}</strong>
      <span class="tag">${esc(c.category)}</span>
      <span class="tag">Attitude : <strong>${esc(c.reaction)}</strong></span>
    </div>
    <div class="statblock">
      <div class="statblock-grid">
        <div><strong>Init :</strong> ${esc(fmt(m.init))}</div>
        <div><strong>Attaque :</strong> ${esc(m.atk)}</div>
        <div><strong>CA :</strong> ${esc(m.ac)}</div>
        <div><strong>DV :</strong> ${esc(m.hd)}</div>
        <div><strong>Mvt :</strong> ${esc(m.mv)}</div>
        <div><strong>Action :</strong> ${esc(m.act)}</div>
        <div><strong>JS :</strong> Vig ${esc(fmt(m.sv.fort))} / Réf ${esc(fmt(m.sv.ref))} / Vol ${esc(fmt(m.sv.will))}</div>
        <div><strong>Align :</strong> ${esc(m.al)}</div>
      </div>
      <div class="statblock-special">Spécial : ${esc(m.special)}</div>
    </div>
    ${passiveNote}
  </div>`;
}

function renderContentDescription(c) {
  if (c.type === 'Vide') {
    return '<div class="item-box"><strong>Zone vide</strong> — Aucune menace apparente.</div>';
  }
  if (c.type === 'Spécial') {
    return `<div class="item-box special"><strong>${icon('sparkles')} Élément spécial :</strong> ${esc(c.element)}${c.detail ? ` <span class="text-muted">↳</span> ${esc(c.detail)}` : ''}</div>`;
  }
  if (c.type === 'Trésor') {
    return `<div class="item-box treasure"><strong>${icon('gem')} Trésor (${esc(c.category)}) :</strong> ${esc(c.detail)}</div>`;
  }
  if (c.type === 'Rencontre') {
    return renderEncounterItem(c);
  }
  if (c.type === 'Piège potentiel') {
    const s = c.dcc_stats;
    return `<div class="item-box danger">
      <div class="item-title">${icon('trap')}<strong>Piège potentiel : ${esc(c.trap)}</strong></div>
      <div class="item-meta">Déclencheur : ${esc(c.trigger)}</div>
      <div class="statblock">
        <div class="trap-calibration"><span><strong>Calibrage DCC :</strong> ${esc(s.severity)} • <strong>DD :</strong> ${esc(s.dc)} • <strong>Dégâts :</strong> ${esc(s.damage)} (${esc(s.save)})</span></div>
      </div>
    </div>`;
  }
  return '';
}

function renderZoneCard() {
  const card = $('zoneCard');
  const zone = getZoneById(state, state.selectedZoneId);
  if (!zone) {
    card.innerHTML = '';
    return;
  }

  // --- Actions à faire ---
  const pendingHTML = [];
  const pendingDoors = getPendingDoors(zone)
    .slice()
    .sort((a, b) => DIRECTIONS.indexOf(a.direction) - DIRECTIONS.indexOf(b.direction));
  for (const door of pendingDoors) {
    const view = describeDoor(door);
    const markerIcon = door.kind === 'arch' ? 'arch' : door.kind === 'secret' ? 'secret' : 'door';
    pendingHTML.push(actionButtonHTML({
      action: 'open-door',
      title: `${view.typeLabel} ${door.direction}`,
      sub: view.detail,
      iconName: markerIcon,
      zoneId: zone.id,
      direction: door.direction
    }));
  }

  for (const c of zone.contents) {
    if (c.type === 'Rencontre' && !c.looted) {
      pendingHTML.push(actionButtonHTML({
        action: 'claim-loot',
        title: 'Butin de victoire',
        sub: 'Après la victoire — une seule fois',
        iconName: 'chest',
        className: 'action-btn--gold',
        zoneId: zone.id,
        contentId: c.id
      }));
    }
    if (c.type === 'Piège potentiel') {
      if (!c.searched && !c.falseAlarm) {
        pendingHTML.push(actionButtonHTML({
          action: 'search-trap',
          title: 'Fouiller le piège',
          sub: '1 tour — après un test de Détection réussi',
          iconName: 'search',
          zoneId: zone.id,
          contentId: c.id
        }));
      }
      if (!c.triggered && !c.falseAlarm) {
        pendingHTML.push(actionButtonHTML({
          action: 'trigger-trap',
          title: 'Déclencher le piège',
          sub: `Sauvegarde ${c.dcc_stats.save} DD ${c.dcc_stats.dc} — ${c.dcc_stats.damage}`,
          iconName: 'trap',
          className: 'action-btn--danger',
          zoneId: zone.id,
          contentId: c.id
        }));
      }
    }
  }

  if (zone.wallSearch.available && !zone.wallSearch.secretDirection) {
    const eligible = getEligibleSecretDirections(state, zone.id).length;
    pendingHTML.push(actionButtonHTML({
      action: 'search-walls',
      title: 'Fouiller les murs',
      sub: eligible > 0 ? '1 tour — 2d6 sur 10+' : 'Aucune case libre adjacente',
      iconName: 'search',
      zoneId: zone.id,
      disabled: eligible === 0
    }));
  }

  const pendingSection = pendingHTML.length
    ? pendingHTML.join('')
    : `<p class="empty-actions">${icon('check')}<span>Aucune action en attente dans cette zone.</span></p>`;

  // --- Actions réalisées ---
  const doneHTML = [];
  const explored = getExploredDoors(zone)
    .slice()
    .sort((a, b) => DIRECTIONS.indexOf(a.direction) - DIRECTIONS.indexOf(b.direction));
  for (const door of explored) {
    const view = describeDoor(door);
    const target = door.targetZoneId;
    doneHTML.push(`<button type="button" class="action-done action-done--link" data-action="select-zone" data-zone-id="${target}" aria-label="Aller à la zone ${target} par le passage ${door.direction}">
      <span class="done-mark">${icon('chevron-right')}</span>
      <span class="action-text"><span class="action-title">Passage ${door.direction} → Zone #${target}</span><span class="done-result">${esc(view.typeLabel)} — ${esc(view.detail)}</span></span>
    </button>`);
  }

  for (const c of zone.contents) {
    if (c.type === 'Rencontre' && c.looted && c.loot) {
      doneHTML.push(doneItemHTML({
        iconName: 'chest',
        title: `Butin de victoire (${c.loot.category})`,
        result: c.loot.detail,
        tone: 'gold'
      }));
    }
    if (c.type === 'Piège potentiel') {
      if (c.searchResult) {
        doneHTML.push(doneItemHTML({
          iconName: 'check',
          title: 'Fouiller le piège',
          result: c.searchResult.confirmed
            ? `Piège confirmé (2d6 = ${c.searchResult.roll}, DD ${c.dcc_stats.dc}).`
            : `Fausse alerte (2d6 = ${c.searchResult.roll}) : aucun piège.`,
          tone: 'success'
        }));
      }
      if (c.triggered && c.triggerResult) {
        doneHTML.push(doneItemHTML({
          iconName: 'burst',
          title: 'Piège déclenché',
          result: `Sauvegarde ${c.triggerResult.save} DD ${c.triggerResult.dc} ou subir ${c.triggerResult.damage}.`,
          tone: 'danger'
        }));
      }
    }
  }

  for (const door of getRevealedFakeDoors(zone)) {
    doneHTML.push(doneItemHTML({
      iconName: 'burst',
      title: `Fausse porte ${door.direction} démasquée`,
      result: 'Mur plein — aucune zone générée.',
      tone: 'muted'
    }));
  }

  if (zone.wallSearch.lastResult) {
    const w = zone.wallSearch.lastResult;
    doneHTML.push(doneItemHTML({
      iconName: w.success ? 'secret' : 'search',
      title: 'Fouiller les murs',
      result: w.success
        ? `Passage secret découvert (${w.direction}) — 2d6 = ${w.roll}.`
        : `Rien de trouvé (2d6 = ${w.roll}) — relançable.`,
      tone: w.success ? 'success' : 'muted'
    }));
  }

  const doneSection = doneHTML.length
    ? `<div class="section-block zone-actions">
        <h3>Actions réalisées</h3>
        <div class="action-list">${doneHTML.join('')}</div>
      </div>`
    : '';

  // --- Descriptif ---
  const rollNote = zone.element === 'Salle'
    ? `${zone.contentRolls} tirage${zone.contentRolls > 1 ? 's' : ''} de contenu sur 1d3`
    : '1 tirage de contenu';
  const descriptionHTML = zone.contents.map(renderContentDescription).join('')
    || '<div class="item-box"><strong>Zone vide</strong> — Aucune menace apparente.</div>';

  card.innerHTML = `
    <div class="room-header">
      <div class="room-title">#${zone.id} — ${esc(zone.element)} (${esc(zone.size)})</div>
      <div class="room-fields"><span class="room-form">Forme : <strong>${esc(zone.shape)}</strong></span></div>
    </div>
    <div class="room-atmosphere">${icon('wind')}<span><span class="atmo-label">Atmosphère :</span> ${esc(zone.atmosphere)}</span></div>
    <div class="section-block zone-actions">
      <h3>Actions à faire</h3>
      <div class="action-list">${pendingSection}</div>
    </div>
    ${doneSection}
    <div class="section-block">
      <h3>Descriptif <span class="h3-note">(${esc(rollNote)})</span></h3>
      <div class="zone-description">${descriptionHTML}</div>
    </div>
  `;
}

// ---------------------------------------------------------------------------
// Feuilles coulissantes
// ---------------------------------------------------------------------------

function buildTimeSheet() {
  const { turn, light } = state.clock;
  const body = `
    <div class="sheet-stats">
      <div class="sheet-stat">
        <span class="stat-label">${icon('hourglass')} Tour</span>
        <strong>${turn}</strong>
        <span class="sheet-stat-unit">${turn * 10} min</span>
      </div>
      <div class="sheet-stat${light <= 1 ? ' is-low' : ''}${light <= 0 ? ' is-out' : ''}">
        <span class="stat-label">${icon('flame')} Lumière</span>
        <strong>${light > 0 ? light : 'Éteinte'}</strong>
        <span class="sheet-stat-unit">${light > 0 ? (light === 1 ? 'tour restant' : 'tours restants') : '−1d chaîne de dés'}</span>
      </div>
    </div>
    <div class="sheet-actions">
      <button type="button" class="btn-block" data-action="add-turn">+1 Tour (Fouille)</button>
      <button type="button" class="btn-block" data-action="new-torch">Nouvelle Torche (6 tours)</button>
      <button type="button" class="btn-block" data-action="new-lantern">Lanterne (24 tours)</button>
    </div>
    <div class="rules-note">${icon('hourglass')}<span>${TIME_RULES}</span></div>
  `;
  return { title: 'Temps & Lumière', body };
}

function buildTensionSheet() {
  const t = state.tension;
  let body = `<button type="button" class="btn-oracle btn-block" data-action="roll-tension">${t ? 'Relancer le jet de tension (1d6)' : 'Lancer le jet de tension (1d6)'}</button>`;

  if (!t) {
    body += '<div class="oracle-output">1 = Rencontre errante • 2 = Bruit inquiétant • 3–6 = Rien ne bouge...</div>';
  } else if (t.value === 1 && t.encounter) {
    const enc = t.encounter;
    body += `<div class="oracle-output"><strong class="text-danger">[1] RENCONTRE ERRANTE !</strong> Rencontre de profondeur (niveau ${state.setup.level}) générée ci-dessous.</div>`;
    body += `<div class="section-block wandering-block"><h3>Rencontre errante</h3>${renderEncounterItem(enc)}`;
    if (enc.looted && enc.loot) {
      body += `<div class="victory-loot"><strong>${icon('chest')} Butin de victoire (${esc(enc.loot.category)}) :</strong> ${esc(enc.loot.detail)}</div>`;
    } else {
      body += `<button type="button" class="btn-loot" data-action="tension-loot">${icon('chest')} Butin de victoire</button>`;
    }
    body += '</div>';
  } else if (t.value === 2) {
    body += `<div class="oracle-output"><strong class="text-gold">[2] Bruit inquiétant :</strong> ${esc(t.sound || '')}</div>`;
  } else {
    body += `<div class="oracle-output"><strong>[${t.value}]</strong> Rien ne bouge dans l'obscurité...</div>`;
  }

  body += `<div class="rules-note">${icon('hourglass')}<span>${TIME_RULES}</span></div>`;
  return { title: 'Jet de tension (1d6)', body };
}

function buildJournalSheet() {
  const entries = state.journal.length
    ? [...state.journal].reverse().map(entry =>
      `<div class="history-entry"><strong>[Tour ${entry.turn}]</strong> ${esc(entry.text)}</div>`).join('')
    : `<div class="history-entry">En attente de l'entrée dans le donjon...</div>`;
  return { title: "Journal d'exploration", body: `<div class="history-log history-log--sheet">${entries}</div>` };
}

function buildFlavorSheet() {
  const flavor = state.flavor;
  if (!flavor) {
    return { title: 'Flavor du donjon', body: '<p class="sheet-empty">Aucun flavor tiré pour le moment.</p>' };
  }
  const depth = getDepthProgress(state);
  let depthMessage;
  if (depth.status === 'below') depthMessage = `${depth.current} / ${depth.target} zones explorées.`;
  else if (depth.status === 'reached') depthMessage = `${depth.current} / ${depth.target} zones — la salle du Boss peut suivre.`;
  else depthMessage = `${depth.current} zones explorées (cible ${depth.target}) — la salle du Boss peut suivre.`;

  const body = `<dl class="flavor-details">
    <div><dt>Type</dt><dd>${esc(flavor.type)}</dd></div>
    <div><dt>Localisation</dt><dd>${esc(flavor.location)}</dd></div>
    <div><dt>Construction</dt><dd>${esc(flavor.construction)}</dd></div>
    <div><dt>État</dt><dd>${esc(flavor.status)}</dd></div>
    <div><dt>Profondeur cible</dt><dd>${esc(flavor.targetLabel)} — ${flavor.targetDepth} zones</dd></div>
    <div><dt>Progression</dt><dd>${esc(depthMessage)}</dd></div>
    <div><dt>Groupe</dt><dd>Niveau ${state.setup.level} • ${state.setup.size} PJ</dd></div>
  </dl>`;
  return { title: 'Flavor du donjon', body };
}

function buildOracleSheet() {
  const last = state.oracle.last;
  const options = ORACLE_OPTIONS.map(([value, label]) =>
    `<option value="${value}"${state.oracle.mod === value ? ' selected' : ''}>${label}</option>`).join('');
  const resultHTML = last
    ? `<strong>${esc(last.verdict)}</strong> (Jet : ${last.nat} ${last.mod >= 0 ? `+${last.mod}` : last.mod} = ${last.total})` +
      (last.twist ? `<br><span class="text-gold">${icon('sparkles')} Rebondissement (nat ${last.nat}) : ${esc(last.twist)}</span>` : '')
    : 'Posez une question fermée et cliquez...';
  const body = `
    <div class="sheet-field">
      <label for="oracleModSheet">Probabilité</label>
      <select id="oracleModSheet" data-oracle-mod>${options}</select>
    </div>
    <button type="button" class="btn-oracle btn-block" data-action="roll-oracle">Interroger le Destin</button>
    <div class="oracle-output">${resultHTML}</div>
  `;
  return { title: 'Oracle solo (1d20)', body };
}

function buildSheet(type) {
  switch (type) {
    case 'time': return buildTimeSheet();
    case 'tension': return buildTensionSheet();
    case 'journal': return buildJournalSheet();
    case 'flavor': return buildFlavorSheet();
    case 'oracle': return buildOracleSheet();
    default: return { title: '', body: '' };
  }
}

function renderSheet() {
  const sheet = $('sheet');
  const backdrop = $('sheetBackdrop');
  if (!currentSheet) {
    sheet.hidden = true;
    backdrop.hidden = true;
    return;
  }
  const data = buildSheet(currentSheet);
  $('sheetTitle').textContent = data.title;
  $('sheetBody').innerHTML = data.body;
  sheet.hidden = false;
  backdrop.hidden = false;
}

function openSheet(type) {
  if (currentSheet === type) return;
  if (!currentSheet) lastFocusBeforeSheet = document.activeElement;
  currentSheet = type;
  document.body.classList.add('sheet-open');
  renderAll();
  window.requestAnimationFrame(() => $('sheetClose').focus({ preventScroll: true }));
}

function closeSheet() {
  if (!currentSheet) return;
  currentSheet = null;
  document.body.classList.remove('sheet-open');
  renderSheet();
  const target = lastFocusBeforeSheet;
  lastFocusBeforeSheet = null;
  if (target && target.isConnected) target.focus({ preventScroll: true });
  else $('oracleFab').focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// Modale de réinitialisation & piège du focus
// ---------------------------------------------------------------------------

function isResetOpen() {
  return !$('resetBackdrop').hidden;
}

function openResetModal() {
  lastFocusBeforeModal = document.activeElement;
  $('resetBackdrop').hidden = false;
  document.body.classList.add('modal-open');
  window.requestAnimationFrame(() => $('resetCancel').focus({ preventScroll: true }));
}

function closeResetModal() {
  $('resetBackdrop').hidden = true;
  document.body.classList.remove('modal-open');
  const target = lastFocusBeforeModal;
  lastFocusBeforeModal = null;
  if (target && target.isConnected) target.focus({ preventScroll: true });
}

function confirmReset() {
  const result = resetExploration(state);
  state = result.state;
  persist();
  $('resetBackdrop').hidden = true;
  document.body.classList.remove('modal-open');
  currentSheet = null;
  $('sheet').hidden = true;
  $('sheetBackdrop').hidden = true;
  pendingFocusSelector = '#btnRollFlavor';
  renderAll();
  window.scrollTo(0, 0);
  showToast(result.notice || 'Donjon réinitialisé.', 'info');
}

function getFocusable(container) {
  return [...container.querySelectorAll('button:not([disabled]), select:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')]
    .filter(el => el.offsetParent !== null || el === document.activeElement);
}

function trapFocus(container, event) {
  const focusable = getFocusable(container);
  if (!focusable.length) {
    event.preventDefault();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (event.shiftKey) {
    if (active === first || !container.contains(active)) {
      event.preventDefault();
      last.focus();
    }
  } else if (active === last || !container.contains(active)) {
    event.preventDefault();
    first.focus();
  }
}

// ---------------------------------------------------------------------------
// Événements
// ---------------------------------------------------------------------------

function handleActionClick(button) {
  const actionName = button.dataset.action;
  const inSheet = !!button.closest('#sheetBody');
  const inZoneCard = !!button.closest('#zoneCard');
  const inGrid = !!button.closest('#dungeonGrid');
  const fallbackFocus = inSheet ? '#sheetBody' : inZoneCard ? '#zoneCard' : '.zone-tile.is-selected';

  switch (actionName) {
    case 'select-zone': {
      const zoneId = Number(button.dataset.zoneId);
      const focusSelector = inGrid ? `.zone-tile[data-zone-id="${zoneId}"]` : '#zoneCard';
      runAction(() => selectZone(state, zoneId), { focusSelector });
      break;
    }
    case 'open-door': {
      const zoneId = Number(button.dataset.zoneId);
      const direction = button.dataset.direction;
      runAction(() => openDoor(state, zoneId, direction), {
        focusSelector: inGrid ? '.zone-tile.is-selected' : '#zoneCard',
        tone: 'warn'
      });
      break;
    }
    case 'claim-loot': {
      const zoneId = Number(button.dataset.zoneId);
      const contentId = button.dataset.contentId;
      runAction(() => claimLoot(state, zoneId, contentId), { focusSelector: fallbackFocus });
      break;
    }
    case 'search-trap': {
      const zoneId = Number(button.dataset.zoneId);
      const contentId = button.dataset.contentId;
      runAction(() => searchTrap(state, zoneId, contentId), { focusSelector: fallbackFocus, tone: 'danger' });
      break;
    }
    case 'trigger-trap': {
      const zoneId = Number(button.dataset.zoneId);
      const contentId = button.dataset.contentId;
      runAction(() => triggerTrap(state, zoneId, contentId), { focusSelector: fallbackFocus });
      break;
    }
    case 'search-walls': {
      const zoneId = Number(button.dataset.zoneId);
      runAction(() => searchWalls(state, zoneId), { focusSelector: fallbackFocus, tone: 'info' });
      break;
    }
    case 'roll-tension': {
      runAction(() => rollTension(state), { focusSelector: '[data-action="roll-tension"]' });
      break;
    }
    case 'tension-loot': {
      runAction(() => claimTensionLoot(state), { focusSelector: '#sheetBody' });
      break;
    }
    case 'add-turn': {
      runAction(() => addTurn(state), { focusSelector: '[data-action="add-turn"]' });
      break;
    }
    case 'new-torch': {
      runAction(() => lightTorch(state), { focusSelector: '[data-action="new-torch"]' });
      break;
    }
    case 'new-lantern': {
      runAction(() => lightLantern(state), { focusSelector: '[data-action="new-lantern"]' });
      break;
    }
    case 'roll-oracle': {
      runAction(() => rollOracle(state), { focusSelector: '[data-action="roll-oracle"]' });
      break;
    }
    default:
      break;
  }
}

function bindEvents() {
  $('themeToggle').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
  });
  window.addEventListener('storage', event => {
    if (event.key === THEME_KEY) applyTheme(event.newValue === 'dark' ? 'dark' : 'light');
  });

  // En-tête & feuilles
  $('btnJournal').addEventListener('click', () => openSheet('journal'));
  $('btnTimeSheet').addEventListener('click', () => openSheet('time'));
  $('btnTensionSheet').addEventListener('click', () => openSheet('tension'));
  $('btnFlavorSheet').addEventListener('click', () => openSheet('flavor'));
  $('oracleFab').addEventListener('click', () => openSheet('oracle'));
  $('sheetClose').addEventListener('click', closeSheet);
  $('sheetBackdrop').addEventListener('click', closeSheet);

  // Étape I
  $('btnRollFlavor').addEventListener('click', () => {
    runAction(() => rollFlavor(state), { focusSelector: '#btnRollFlavor', tone: 'info' });
  });
  $('btnFirstZone').addEventListener('click', () => {
    try {
      const result = startExploration(state);
      commit(result, { focusSelector: '.zone-tile.is-selected' });
      window.scrollTo(0, 0);
    } catch (err) {
      console.error(err);
      showToast(err.message || 'Impossible de commencer l’exploration.', 'danger');
    }
  });
  $('partyLevel').addEventListener('change', event => {
    runAction(() => setSetup(state, { level: event.target.value }), { focusSelector: '#partyLevel' });
  });
  $('partySize').addEventListener('change', event => {
    runAction(() => setSetup(state, { size: event.target.value }), { focusSelector: '#partySize' });
  });
  $('dungeonDepth').addEventListener('change', event => {
    runAction(() => setSetup(state, { depthKey: event.target.value }), { focusSelector: '#dungeonDepth' });
  });

  // Modale de réinitialisation
  $('btnReset').addEventListener('click', openResetModal);
  $('resetCancel').addEventListener('click', closeResetModal);
  $('resetConfirm').addEventListener('click', confirmReset);
  $('resetBackdrop').addEventListener('click', event => {
    if (event.target === $('resetBackdrop')) closeResetModal();
  });

  // Délégation des actions dynamiques (grille, fiche, feuilles)
  document.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button || button.disabled) return;
    handleActionClick(button);
  });

  // Changement du modificateur d'oracle depuis la feuille
  $('sheetBody').addEventListener('change', event => {
    const select = event.target.closest('[data-oracle-mod]');
    if (!select) return;
    runAction(() => setOracleMod(state, Number(select.value)), { focusSelector: '#oracleModSheet' });
  });

  // Clavier : Échap et piège du focus
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (isResetOpen()) {
        event.preventDefault();
        closeResetModal();
      } else if (currentSheet) {
        event.preventDefault();
        closeSheet();
      }
      return;
    }
    if (event.key !== 'Tab') return;
    if (isResetOpen()) trapFocus($('resetModal'), event);
    else if (currentSheet) trapFocus($('sheet'), event);
  });
}

// ---------------------------------------------------------------------------
// Démarrage
// ---------------------------------------------------------------------------

async function init() {
  applyTheme(document.documentElement.dataset.theme);

  let startupNotice = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const loaded = parseSnapshot(raw);
      if (loaded) {
        state = loaded;
      } else {
        state = createInitialState();
        localStorage.removeItem(STORAGE_KEY);
        startupNotice = 'Sauvegarde illisible ou obsolète : une nouvelle exploration a été créée.';
      }
    }
  } catch (err) {
    state = createInitialState();
  }

  bindEvents();
  syncSetupInputs();

  try {
    await initData();
    dataReady = true;
  } catch (err) {
    console.error(err);
    dataError = err.message;
  }

  renderAll();

  if (startupNotice) showToast(startupNotice, 'danger');
  else if (dataError) showToast('Données non chargées : lancez le site avec start.cmd.', 'danger');
}

init();
