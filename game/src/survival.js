// The survival simulation for Emberfall Vale: clock, hunger, combat,
// enemies and win/lose. Pure state in, pure state out — no DOM, no canvas,
// so tests and the browser loop share exactly this logic.

import { CONFIG, FIST_DAMAGE, WOOD_AXE_DAMAGE, STONE_AXE_DAMAGE, SPEAR_DAMAGE } from './config.js';
import { createRng, hashSeed } from './random.js';
import { generateWorld, isWalkable, isBlockedByStructure, resourceAt, damageResource, nearestStructure } from './world.js';
import { emptyInventory, addItem } from './crafting.js';

export { FIST_DAMAGE, WOOD_AXE_DAMAGE, STONE_AXE_DAMAGE, SPEAR_DAMAGE };

/** A fresh run. Status starts at 'title'; startDay() begins play. */
export function createGameState(seed) {
  const numericSeed = typeof seed === 'string' ? hashSeed(seed) : (seed >>> 0);
  const world = generateWorld(numericSeed);
  return {
    seed: numericSeed,
    rng: createRng(numericSeed ^ 0x9e3779b9),
    world,
    day: 1,
    phase: 'day',
    timeInPhase: 0,
    weather: 'clear',
    status: 'title',
    beaconLit: false,
    player: {
      x: world.spawn.x, y: world.spawn.y,
      hp: CONFIG.PLAYER_MAX_HP,
      hunger: CONFIG.PLAYER_MAX_HUNGER,
      stamina: CONFIG.PLAYER_MAX_STAMINA,
      tool: 'fists',
      facing: 0,
      torchLit: false,
      attackCooldown: 0,
    },
    inventory: emptyInventory(),
    enemies: [],
    messages: [],
    stats: { gathered: 0, crafted: 0, kills: 0, nightsSurvived: 0 },
    lastDamageSource: null,
    timePlayed: 0,
  };
}

/** Begin (or restart) a run: day 1, full vitals, empty pack. */
export function startDay(state) {
  state.day = 1;
  state.phase = 'day';
  state.timeInPhase = 0;
  state.weather = 'clear';
  state.status = 'playing';
  state.beaconLit = false;
  state.player.x = state.world.spawn.x;
  state.player.y = state.world.spawn.y;
  state.player.hp = CONFIG.PLAYER_MAX_HP;
  state.player.hunger = CONFIG.PLAYER_MAX_HUNGER;
  state.player.stamina = CONFIG.PLAYER_MAX_STAMINA;
  state.player.tool = 'fists';
  state.player.torchLit = false;
  state.inventory = emptyInventory();
  state.enemies = [];
  state.messages = [];
  state.stats = { gathered: 0, crafted: 0, kills: 0, nightsSurvived: 0 };
  state.timePlayed = 0;
}

/** Advance the day/night clock; handles dusk, dawn, weather and spawns. */
export function advanceClock(state, dt) {
  if (state.status !== 'playing') return;
  state.timeInPhase += dt;
  state.timePlayed += dt;
  const phaseLen = state.phase === 'day' ? CONFIG.DAY_SECONDS : CONFIG.NIGHT_SECONDS;
  if (state.timeInPhase < phaseLen) return;
  state.timeInPhase = 0;
  if (state.phase === 'day') {
    state.phase = 'night';
    spawnNightEnemies(state);
    pushMessage(state, `Night ${state.day} falls — the gloomwolves are out.`);
  } else {
    state.phase = 'day';
    state.day += 1;
    state.stats.nightsSurvived += 1;
    // Daylight burns the night's wolves away.
    state.enemies = state.enemies.filter((e) => e.kind === 'boar');
    // Roll the day's weather: rain on roughly one day in three.
    state.weather = state.rng.chance(0.33) ? 'rain' : 'clear';
    if (state.weather === 'rain') pushMessage(state, `Day ${state.day} dawns grey and rainy.`);
    else pushMessage(state, `Day ${state.day} dawns clear.`);
  }
}

/** How far through the current phase, 0..1 (drives the clock dial). */
export function phaseProgress(state) {
  const len = state.phase === 'day' ? CONFIG.DAY_SECONDS : CONFIG.NIGHT_SECONDS;
  return Math.min(1, state.timeInPhase / len);
}

/** Hunger drains with time; an empty belly eats health instead. */
export function applyHungerTick(state, dt) {
  if (state.status !== 'playing') return;
  state.player.hunger = Math.max(0, state.player.hunger - CONFIG.HUNGER_PER_SECOND * dt);
  if (state.player.hunger <= 0) {
    state.player.hp = Math.max(0, state.player.hp - CONFIG.STARVE_DPS * dt);
    state.lastDamageSource = 'starvation';
  }
}

/** Damage the player (clamped at 0) and remember what did it. */
export function damagePlayer(state, amount, source) {
  state.player.hp = Math.max(0, state.player.hp - amount);
  state.lastDamageSource = source || 'unknown';
}

/** Heal the player, capped at max health. */
export function healPlayer(state, amount) {
  state.player.hp = Math.min(CONFIG.PLAYER_MAX_HP, state.player.hp + amount);
}

/** Eat food from the pack. Returns false when there is none to eat. */
export function eatFood(state, item) {
  const value = CONFIG.FOOD[item];
  if (!value) return false;
  if ((state.inventory[item] || 0) < 1) return false;
  state.inventory[item] -= 1;
  state.player.hunger = Math.min(CONFIG.PLAYER_MAX_HUNGER, state.player.hunger + value);
  return true;
}

/** Damage dealt by the currently equipped tool. */
export function toolDamage(state) {
  if (state.player.tool === 'stone_axe') return STONE_AXE_DAMAGE;
  if (state.player.tool === 'spear') return SPEAR_DAMAGE;
  if (state.player.tool === 'wood_axe') return WOOD_AXE_DAMAGE;
  return FIST_DAMAGE;
}

/** Attack reach for the equipped tool (spears reach further). */
export function toolReach(state) {
  let reach = CONFIG.ATTACK_RANGE;
  if (state.player.tool === 'spear') reach += 22;
  if (state.player.tool === 'stone_axe') reach += CONFIG.AXE_REACH_BONUS;
  return reach;
}

/**
 * Swing at (targetX, targetY): hits the nearest enemy in the swing arc,
 * else the nearest resource node. Cooldown is enforced by the caller
 * (main.js); this function always performs one swing. Returns true on a hit.
 */
export function playerAttack(state, targetX, targetY) {
  const p = state.player;
  const reach = toolReach(state);
  const aim = Math.atan2(targetY - p.y, targetX - p.x);
  p.facing = aim;

  // Enemy first: nearest one inside reach and roughly in front of the swing.
  let bestEnemy = null;
  let bestD = reach;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > reach + (e.radius || 12)) continue;
    const ang = Math.atan2(e.y - p.y, e.x - p.x);
    let diff = Math.abs(ang - aim);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    if (diff > 1.5 && d > 24) continue;
    if (d < bestD) { bestEnemy = e; bestD = d; }
  }
  if (bestEnemy) {
    bestEnemy.hp -= toolDamage(state);
    bestEnemy.flash = 0.15;
    if (bestEnemy.hp <= 0) {
      state.enemies = state.enemies.filter((e) => e !== bestEnemy);
      state.stats.kills += 1;
      const def = CONFIG.ENEMY_DEFS[bestEnemy.kind];
      if (def && def.meat > 0) {
        addItem(state.inventory, 'meat', def.meat);
        pushMessage(state, `Boar down — +${def.meat} raw meat. Cook it at a campfire.`);
      } else {
        pushMessage(state, 'Gloomwolf driven off.');
      }
    }
    return true;
  }

  // No enemy: gather from the nearest node in reach.
  const node = resourceAt(state.world, targetX, targetY, reach + 10)
    || resourceAt(state.world, p.x + Math.cos(aim) * 30, p.y + Math.sin(aim) * 30, reach);
  if (node) {
    const yields = damageResource(state.world, node, 1, state.rng);
    if (yields) {
      for (const y of yields) addItem(state.inventory, y.item, y.qty);
      state.stats.gathered += yields.reduce((a, y) => a + y.qty, 0);
      pushMessage(state, `Gathered ${yields.map((y) => `+${y.qty} ${y.item}`).join(', ')}.`);
    }
    return true;
  }
  return false;
}

/** Spawn the night's wolves at the map's edges, away from the player. */
export function spawnNightEnemies(state, count) {
  const n = count ?? Math.min(2 + state.day, 6);
  for (let i = 0; i < n; i++) {
    const kind = state.day >= 4 && i === 0 ? 'alpha_wolf' : 'gloomwolf';
    const def = CONFIG.ENEMY_DEFS[kind];
    // Pick an edge tile far from the player, on walkable ground.
    let x = 0, y = 0;
    for (let tries = 0; tries < 20; tries++) {
      const edge = state.rng.int(0, 3);
      const t = state.rng.int(4, CONFIG.WORLD_W - 5) * CONFIG.TILE;
      if (edge === 0) { x = t; y = 4 * CONFIG.TILE; }
      if (edge === 1) { x = t; y = (CONFIG.WORLD_H - 5) * CONFIG.TILE; }
      if (edge === 2) { x = 4 * CONFIG.TILE; y = t; }
      if (edge === 3) { x = (CONFIG.WORLD_W - 5) * CONFIG.TILE; y = t; }
      if (Math.hypot(x - state.player.x, y - state.player.y) > 320) break;
    }
    state.enemies.push({
      kind, x, y, hp: def.hp, maxHp: def.hp,
      speed: def.speed, damage: def.damage, radius: def.radius,
      attackCooldown: 0, state: 'hunt', flash: 0,
      wanderAngle: state.rng.range(0, Math.PI * 2),
    });
  }
}

/** Spawn a daytime boar somewhere near the player (called at dawn / on demand). */
export function spawnBoar(state) {
  const def = CONFIG.ENEMY_DEFS.boar;
  const angle = state.rng.range(0, Math.PI * 2);
  const dist = state.rng.range(220, 380);
  let x = state.player.x + Math.cos(angle) * dist;
  let y = state.player.y + Math.sin(angle) * dist;
  x = Math.max(3 * CONFIG.TILE, Math.min((CONFIG.WORLD_W - 4) * CONFIG.TILE, x));
  y = Math.max(3 * CONFIG.TILE, Math.min((CONFIG.WORLD_H - 4) * CONFIG.TILE, y));
  state.enemies.push({
    kind: 'boar', x, y, hp: def.hp, maxHp: def.hp,
    speed: def.speed, damage: def.damage, radius: def.radius,
    attackCooldown: 0, state: 'wander', flash: 0,
    wanderAngle: state.rng.range(0, Math.PI * 2),
  });
}

/** Move every enemy one step: hunt, circle the fire, charge, attack. */
export function updateEnemies(state, dt) {
  const p = state.player;
  const fire = nearestStructure(state.world, 'campfire', p.x, p.y, CONFIG.LIGHT.CAMPFIRE);
  for (const e of state.enemies) {
    e.attackCooldown = Math.max(0, e.attackCooldown - dt);
    if (e.flash > 0) e.flash -= dt;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const dist = Math.hypot(dx, dy) || 1;
    const def = CONFIG.ENEMY_DEFS[e.kind];

    // Wolves fear a lit campfire: they circle outside its glow.
    const nearFire = fire && Math.hypot(e.x - fire.x, e.y - fire.y) < CONFIG.LIGHT.CAMPFIRE * 0.75;
    let moveX = dx / dist;
    let moveY = dy / dist;
    let speed = e.speed;
    if (e.kind === 'boar') {
      if (dist < 170) { e.state = 'charge'; }
      else if (dist > 320) { e.state = 'wander'; }
      if (e.state === 'wander') {
        e.wanderAngle += (state.rng.next() - 0.5) * 2 * dt;
        moveX = Math.cos(e.wanderAngle);
        moveY = Math.sin(e.wanderAngle);
        speed = e.speed * 0.4;
      } else {
        speed = e.speed * 1.5;
      }
    } else if (nearFire && e.kind !== 'alpha_wolf') {
      // Circle the firelight instead of charging through it.
      const fx = e.x - fire.x;
      const fy = e.y - fire.y;
      const fl = Math.hypot(fx, fy) || 1;
      moveX = -fy / fl;
      moveY = fx / fl;
      speed = e.speed * 0.7;
    }

    const attackRange = e.radius + CONFIG.PLAYER_RADIUS + 8;
    if (dist <= attackRange) {
      if (e.attackCooldown <= 0) {
        damagePlayer(state, e.damage, e.kind);
        e.attackCooldown = 1.1;
        pushMessage(state, e.kind === 'boar' ? 'The boar gores you!' : 'A gloomwolf bites you!');
      }
    } else {
      stepEnemy(state, e, moveX * speed * dt, moveY * speed * dt);
    }
  }
}

/** Move an enemy, sliding around water and walls instead of through them. */
function stepEnemy(state, e, mx, my) {
  const r = e.radius;
  const blocked = (x, y) => {
    const tx = Math.floor(x / CONFIG.TILE);
    const ty = Math.floor(y / CONFIG.TILE);
    return !isWalkable(state.world, tx, ty) || isBlockedByStructure(state.world, tx, ty);
  };
  if (!blocked(e.x + mx, e.y)) e.x += mx;
  if (!blocked(e.x, e.y + my)) e.y += my;
  void r;
}

/** 'playing' | 'won' | 'lost'. Also flips state.status when the run ends. */
export function checkEndConditions(state) {
  if (state.player.hp <= 0) {
    state.status = 'lost';
    return 'lost';
  }
  if (state.beaconLit && state.day >= CONFIG.WIN_DAY && state.phase === 'day') {
    state.status = 'won';
    return 'won';
  }
  return 'playing';
}

/** Is the player close enough to a lit campfire to cook / feel warm? */
export function nearCampfire(state) {
  return !!nearestStructure(state.world, 'campfire', state.player.x, state.player.y, CONFIG.LIGHT.CAMPFIRE * 0.8);
}

function pushMessage(state, text) {
  state.messages.push({ text, at: state.timePlayed });
  if (state.messages.length > 6) state.messages.shift();
}
