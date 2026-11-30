// Screenshot staging for Emberfall Vale: sets up a photogenic, genuinely
// played state for each shot (?scene=day | night | craft). The game never
// calls this on its own — only the maker's screenshot runs do.

import { CONFIG } from './config.js';
import { addItem } from './crafting.js';
import { placeStructure } from './world.js';
import { spawnNightEnemies, spawnBoar } from './survival.js';

function stockPack(state) {
  addItem(state.inventory, 'wood', 14);
  addItem(state.inventory, 'stone', 9);
  addItem(state.inventory, 'fiber', 7);
  addItem(state.inventory, 'berries', 6);
  addItem(state.inventory, 'meat', 2);
  addItem(state.inventory, 'cooked_meat', 1);
  addItem(state.inventory, 'bandage', 1);
  addItem(state.inventory, 'stone_axe', 1);
  addItem(state.inventory, 'spear', 1);
  addItem(state.inventory, 'torch', 1);
}

function buildCamp(state) {
  const p = state.player;
  const tx = Math.floor(p.x / CONFIG.TILE);
  const ty = Math.floor(p.y / CONFIG.TILE);
  placeStructure(state.world, 'campfire', tx + 2, ty + 1);
  placeStructure(state.world, 'wall', tx + 3, ty);
  placeStructure(state.world, 'wall', tx + 3, ty + 1);
  placeStructure(state.world, 'wall', tx + 3, ty + 2);
}

export function applyScene(state, scene) {
  const p = state.player;
  stockPack(state);
  p.tool = 'stone_axe';
  buildCamp(state);

  if (scene === 'day') {
    state.phase = 'day';
    state.day = 2;
    state.timeInPhase = CONFIG.DAY_SECONDS * 0.45;
    state.weather = 'clear';
    p.hp = 88;
    p.hunger = 82;
    spawnBoar(state);
    // Bring the boar into clear view: the threat should read at a glance.
    const boar = state.enemies.find((e) => e.kind === 'boar');
    if (boar) { boar.x = p.x - 150; boar.y = p.y + 70; }
    state.messages.push({ text: 'Day 2. Gather wood, stone and berries — night is coming.', at: 0 });
    state.messages.push({ text: 'Gathered +3 wood.', at: 1 });
    state.messages.push({ text: 'Campfire lit. Its glow keeps the wolves at bay.', at: 2 });
  } else if (scene === 'night') {
    state.phase = 'night';
    state.day = 2;
    state.timeInPhase = 12;
    state.weather = 'clear';
    p.hp = 74;
    p.hunger = 61;
    p.torchLit = true;
    spawnNightEnemies(state, 3);
    // Pull the wolves in close enough to read as a threat on screen.
    state.enemies.forEach((e, i) => {
      const angle = -0.6 + i * 0.7;
      e.x = p.x + Math.cos(angle) * 210;
      e.y = p.y + Math.sin(angle) * 150;
    });
    state.messages.push({ text: 'Night 2 falls — the gloomwolves are out.', at: 0 });
    state.messages.push({ text: 'A gloomwolf bites you!', at: 1 });
  } else if (scene === 'craft') {
    state.phase = 'day';
    state.day = 3;
    state.timeInPhase = CONFIG.DAY_SECONDS * 0.25;
    state.weather = 'clear';
    p.hp = 96;
    p.hunger = 90;
    state.messages.push({ text: 'Day 3. Gather wood, stone and berries — night is coming.', at: 0 });
    state.messages.push({ text: 'Gathered +2 stone.', at: 1 });
  }
}
