// Emberfall Vale — game loop and wiring: input to simulation, camera,
// particles, crafting placement, and the screens between runs.

import { CONFIG } from './config.js';
import { createGameState, startDay, advanceClock, applyHungerTick, damagePlayer, healPlayer, eatFood, playerAttack, updateEnemies, checkEndConditions, nearCampfire, spawnBoar, toolDamage } from './survival.js';
import { RECIPES, canCraft, craft } from './crafting.js';
import { placeStructure, nearestStructure } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { applyScene } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = CONFIG.VIEW_W;
canvas.height = CONFIG.VIEW_H;

const state = createGameState('emberfall-vale-' + new Date().toISOString().slice(0, 10));
const input = createInput(canvas);
const audio = createAudio();
const renderer = createRenderer(canvas);

const camera = { x: 0, y: 0 };
const particles = [];
const ui = {
  craftOpen: false,
  craftRows: [],
  recipes: RECIPES,
  nearCampfire: false,
  pendingPlacement: null,
  boarTimer: 25,
  emberTimer: 0,
  lastPhase: 'day',
};

function pushUiMessage(text) {
  state.messages.push({ text, at: state.timePlayed });
  if (state.messages.length > 6) state.messages.shift();
}

function spawnParticles(x, y, color, count, shape = 'circle') {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 70;
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 20,
      life: 0.5 + Math.random() * 0.4, maxLife: 0.9,
      size: 2 + Math.random() * 3, color, shape,
    });
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 60 * dt;
  }
}

function movePlayer(dt) {
  const p = state.player;
  const mv = input.moveVector();
  const sprinting = input.keys.has('sprint') && p.stamina > 1 && (mv.x !== 0 || mv.y !== 0);
  const speed = CONFIG.PLAYER_SPEED * (sprinting ? CONFIG.PLAYER_SPRINT_MULT : 1);
  if (sprinting) {
    p.stamina = Math.max(0, p.stamina - CONFIG.STAMINA_SPRINT_PER_SECOND * dt);
  } else {
    p.stamina = Math.min(CONFIG.PLAYER_MAX_STAMINA, p.stamina + CONFIG.STAMINA_REGEN_PER_SECOND * dt);
  }
  const nx = p.x + mv.x * speed * dt;
  const ny = p.y + mv.y * speed * dt;
  const r = CONFIG.PLAYER_RADIUS;
  const blocked = (x, y) => {
    const tx = Math.floor(x / CONFIG.TILE);
    const ty = Math.floor(y / CONFIG.TILE);
    if (tx < 0 || ty < 0 || tx >= state.world.width || ty >= state.world.height) return true;
    const t = state.world.tiles[ty * state.world.width + tx];
    if (t === CONFIG.TERRAIN.WATER) return true;
    const s = state.world.structures.find((st) => st.tx === tx && st.ty === ty);
    return !!s && s.kind === 'wall';
  };
  // Axis-separated movement so the player slides along obstacles.
  if (!blocked(nx - r, p.y) && !blocked(nx + r, p.y) && !blocked(nx, p.y - r) && !blocked(nx, p.y + r)) p.x = nx;
  if (!blocked(p.x - r, ny) && !blocked(p.x + r, ny) && !blocked(p.x, ny - r) && !blocked(p.x, ny + r)) p.y = ny;
  if (mv.x !== 0 || mv.y !== 0) p.facing = Math.atan2(mv.y, mv.x);
}

function tryAttack() {
  const p = state.player;
  if (p.attackCooldown > 0) return;
  p.attackCooldown = CONFIG.ATTACK_COOLDOWN;
  const wx = input.mouse.worldX;
  const wy = input.mouse.worldY;
  const beforeKills = state.stats.kills;
  const beforeGathered = state.stats.gathered;
  const hit = playerAttack(state, wx, wy);
  if (!hit) return;
  if (state.stats.kills > beforeKills) {
    audio.thud();
    spawnParticles(wx, wy, '#ff5a5a', 10);
  } else if (state.stats.gathered > beforeGathered) {
    audio.chop();
    spawnParticles(wx, wy, '#9ed67a', 8, 'rect');
  } else {
    audio.chop();
    spawnParticles(wx, wy, '#ffd23e', 6);
  }
}

function gatherNearby() {
  const p = state.player;
  let best = null;
  let bestD = 60;
  for (const r of state.world.resources) {
    const d = Math.hypot(r.x - p.x, r.y - p.y);
    if (d < bestD) { best = r; bestD = d; }
  }
  if (!best) { pushUiMessage('Nothing to gather right here.'); return; }
  if (p.attackCooldown > 0) return;
  p.attackCooldown = CONFIG.ATTACK_COOLDOWN;
  const before = state.stats.gathered;
  playerAttack(state, best.x, best.y);
  if (state.stats.gathered > before) {
    audio.pickup();
    spawnParticles(best.x, best.y, '#9ed67a', 8, 'rect');
  } else {
    audio.chop();
  }
}

function tryCraft(recipeId) {
  const check = canCraft(state.inventory, recipeId, nearCampfire(state));
  if (!check.ok) {
    audio.denied();
    pushUiMessage(`Cannot craft: ${check.missing.join(', ')}.`);
    return;
  }
  const result = craft(state.inventory, recipeId, nearCampfire(state));
  if (!result.ok) return;
  state.stats.crafted += 1;
  audio.craft();
  if (result.recipe.placeable) {
    ui.pendingPlacement = recipeId;
    ui.craftOpen = false;
    pushUiMessage(`Click the ground near you to place the ${result.recipe.name}.`);
  } else {
    pushUiMessage(`Crafted ${result.recipe.name}.`);
    if (recipeId === 'stone_axe') state.player.tool = 'stone_axe';
    if (recipeId === 'spear') state.player.tool = 'spear';
  }
}

function tryPlace(kind) {
  const p = state.player;
  const tx = Math.floor(input.mouse.worldX / CONFIG.TILE);
  const ty = Math.floor(input.mouse.worldY / CONFIG.TILE);
  const dist = Math.hypot(input.mouse.worldX - p.x, input.mouse.worldY - p.y);
  if (dist > 110) { pushUiMessage('Too far away — place it closer to you.'); return; }
  const s = placeStructure(state.world, kind, tx, ty);
  if (!s) {
    audio.denied();
    pushUiMessage('Cannot build there — pick a clear patch of land.');
    return;
  }
  audio.place();
  spawnParticles(s.x, s.y, '#d8c9a0', 10, 'rect');
  if (kind === 'campfire') { audio.fire(); pushUiMessage('Campfire lit. Its glow keeps the wolves at bay.'); }
  if (kind === 'wall') pushUiMessage('Palisade raised. Wolves cannot pass it.');
  if (kind === 'beacon') {
    state.beaconLit = true;
    pushUiMessage('Beacon lit! Hold on until dawn of Day 6.');
  }
  ui.pendingPlacement = null;
}

function useHotbar(slot) {
  const p = state.player;
  if (slot === '1') {
    if ((state.inventory.stone_axe || 0) > 0) { p.tool = 'stone_axe'; audio.click(); pushUiMessage('Stone axe equipped.'); }
    else { audio.denied(); pushUiMessage('No stone axe — craft one (C).'); }
  } else if (slot === '2') {
    if ((state.inventory.spear || 0) > 0) { p.tool = 'spear'; audio.click(); pushUiMessage('Spear equipped.'); }
    else { audio.denied(); pushUiMessage('No spear — craft one (C).'); }
  } else if (slot === '3') {
    if ((state.inventory.torch || 0) > 0) { p.torchLit = !p.torchLit; audio.click(); pushUiMessage(p.torchLit ? 'Torch lit.' : 'Torch doused.'); }
    else { audio.denied(); pushUiMessage('No torch — craft one (C).'); }
  } else if (slot === '4') {
    if (eatFood(state, 'berries')) { audio.eat(); pushUiMessage('Ate berries. (+16 food)'); }
    else { audio.denied(); pushUiMessage('No berries in your pack.'); }
  } else if (slot === '5') {
    if (eatFood(state, 'cooked_meat')) { audio.eat(); pushUiMessage('Ate a hearty meal. (+42 food)'); }
    else { audio.denied(); pushUiMessage('No cooked meat — roast some at a campfire.'); }
  } else if (slot === '6') {
    if ((state.inventory.bandage || 0) > 0 && p.hp < CONFIG.PLAYER_MAX_HP) {
      state.inventory.bandage -= 1;
      healPlayer(state, 30);
      audio.eat();
      pushUiMessage('Bandaged up. (+30 health)');
    } else if (p.hp >= CONFIG.PLAYER_MAX_HP) { pushUiMessage('Already at full health.'); }
    else { audio.denied(); pushUiMessage('No bandages — craft one (C).'); }
  }
}

function handleClick() {
  audio.unlock();
  if (state.status === 'title') {
    startDay(state);
    audio.startWind();
    audio.dawn();
    pushUiMessage('Day 1. Gather wood, stone and berries — night is coming.');
    return;
  }
  if (state.status === 'lost' || state.status === 'won') return; // R restarts
  if (state.status === 'paused') return;
  if (ui.craftOpen) {
    const mx = input.mouse.x;
    const my = input.mouse.y;
    for (const row of ui.craftRows) {
      if (mx >= row.x && mx <= row.x + row.w && my >= row.y && my <= row.y + row.h) {
        tryCraft(row.id);
        return;
      }
    }
    ui.craftOpen = false;
    return;
  }
  if (ui.pendingPlacement) {
    tryPlace(ui.pendingPlacement === 'campfire' ? 'campfire' : ui.pendingPlacement === 'wall' ? 'wall' : 'beacon');
    return;
  }
  tryAttack();
}

function handleKeys() {
  if (input.wasPressed('KeyM')) {
    const muted = audio.toggleMute();
    pushUiMessage(muted ? 'Sound muted.' : 'Sound on.');
  }
  if (state.status === 'playing') {
    if (input.wasPressed('KeyP')) { state.status = 'paused'; return; }
    if (input.wasPressed('KeyC')) { ui.craftOpen = !ui.craftOpen; audio.click(); }
    if (input.wasPressed('KeyE')) gatherNearby();
    for (const n of ['1', '2', '3', '4', '5', '6']) {
      if (input.wasPressed('Digit' + n)) useHotbar(n);
    }
    if (input.wasPressed('Escape')) { ui.pendingPlacement = null; ui.craftOpen = false; }
  } else if (state.status === 'paused') {
    if (input.wasPressed('KeyP')) state.status = 'playing';
  }
  if ((state.status === 'lost' || state.status === 'won') && input.wasPressed('KeyR')) {
    restart();
  }
}

function restart() {
  const seed = 'emberfall-vale-' + Math.floor(Math.random() * 1e9);
  const fresh = createGameState(seed);
  Object.keys(state).forEach((k) => delete state[k]);
  Object.assign(state, fresh);
  startDay(state);
  particles.length = 0;
  ui.craftOpen = false;
  ui.pendingPlacement = null;
  ui.lastPhase = 'day';
  pushUiMessage('A new run begins. Day 1.');
}

function update(dt) {
  handleKeys();
  if (input.mouse.clicked) handleClick();
  if (state.status !== 'playing') return;
  if (input.mouse.down && !ui.craftOpen && !ui.pendingPlacement) tryAttack();

  const p = state.player;
  p.attackCooldown = Math.max(0, p.attackCooldown - dt);

  const prevPhase = state.phase;
  advanceClock(state, dt);
  if (state.phase !== prevPhase) {
    if (state.phase === 'night') audio.dusk();
    else audio.dawn();
    if (state.phase === 'night') audio.howl();
  }
  applyHungerTick(state, dt);
  updateEnemies(state, dt);

  // Daytime boars wander in now and then.
  if (state.phase === 'day') {
    ui.boarTimer -= dt;
    const boars = state.enemies.filter((e) => e.kind === 'boar').length;
    if (ui.boarTimer <= 0) {
      ui.boarTimer = 20 + Math.random() * 15;
      if (boars < 2) spawnBoar(state);
    }
  }

  // Campfire embers drift up.
  ui.emberTimer -= dt;
  if (ui.emberTimer <= 0) {
    ui.emberTimer = 0.12;
    for (const s of state.world.structures) {
      if ((s.kind === 'campfire' || s.kind === 'beacon') && Math.hypot(s.x - p.x, s.y - p.y) < 500) {
        particles.push({
          x: s.x + (Math.random() - 0.5) * 14, y: s.y - 6,
          vx: (Math.random() - 0.5) * 8, vy: -28 - Math.random() * 20,
          life: 0.9, maxLife: 0.9, size: 2 + Math.random() * 2,
          color: Math.random() < 0.5 ? '#ff9d2e' : '#ffd23e', shape: 'circle',
        });
      }
    }
  }
  audio.setRain(state.weather === 'rain');

  movePlayer(dt);
  updateParticles(dt);

  // Camera follows the player, clamped to the island.
  camera.x = Math.max(0, Math.min(state.world.width * CONFIG.TILE - canvas.width, p.x - canvas.width / 2));
  camera.y = Math.max(0, Math.min(state.world.height * CONFIG.TILE - canvas.height, p.y - canvas.height / 2));
  input.mouse.worldX = input.mouse.x + camera.x;
  input.mouse.worldY = input.mouse.y + camera.y;
  ui.nearCampfire = nearCampfire(state);

  const end = checkEndConditions(state);
  if (end === 'won') audio.win();
  if (end === 'lost') audio.lose();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  renderer.render(state, camera, particles, ui);
  input.endFrame();
  requestAnimationFrame(frame);
}

// Screenshot staging: ?scene=day | night | craft — the maker uses these
// to photograph the game at its best. A real play session never sets one.
const params = new URLSearchParams(window.location.search);
const scene = params.get('scene');
if (scene) {
  startDay(state);
  applyScene(state, scene);
  state.status = 'playing';
  camera.x = Math.max(0, Math.min(state.world.width * CONFIG.TILE - canvas.width, state.player.x - canvas.width / 2));
  camera.y = Math.max(0, Math.min(state.world.height * CONFIG.TILE - canvas.height, state.player.y - canvas.height / 2));
  if (scene === 'craft') ui.craftOpen = true;
}

// Debug handle for play-testing (not part of the game itself).
window.__emberfall = { state, CONFIG, toolDamage, nearestStructure };

requestAnimationFrame(frame);
