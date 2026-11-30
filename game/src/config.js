// Tuning constants for Emberfall Vale. One place for every number the
// game balances on, so a balance change never hides inside render code.

export const CONFIG = {
  TILE: 32,
  WORLD_W: 48,
  WORLD_H: 48,
  VIEW_W: 960,
  VIEW_H: 600,

  // A full day lasts 2 minutes: 75s of daylight, 45s of night.
  DAY_SECONDS: 75,
  NIGHT_SECONDS: 45,
  WIN_DAY: 6, // survive to dawn of day 6 with the beacon lit to be rescued

  PLAYER_SPEED: 150,
  PLAYER_SPRINT_MULT: 1.45,
  PLAYER_RADIUS: 13,
  PLAYER_MAX_HP: 100,
  PLAYER_MAX_HUNGER: 100,
  PLAYER_MAX_STAMINA: 100,
  HUNGER_PER_SECOND: 0.45, // ~3.7 minutes from full to empty
  STARVE_DPS: 3,
  STAMINA_CHOP_COST: 8,
  STAMINA_SPRINT_PER_SECOND: 18,
  STAMINA_REGEN_PER_SECOND: 14,
  ATTACK_COOLDOWN: 0.45,
  ATTACK_RANGE: 46,
  AXE_REACH_BONUS: 14,

  TERRAIN: {
    GRASS: 0,
    FOREST: 1,
    SAND: 2,
    WATER: 3,
    ROCK_GROUND: 4,
  },

  // Resource node toughness (hits) and yields.
  RESOURCE_DEFS: {
    tree: { hp: 3, yields: [{ item: 'wood', min: 2, max: 3 }], name: 'Pine' },
    rock: { hp: 4, yields: [{ item: 'stone', min: 2, max: 3 }], name: 'Boulder' },
    bush: { hp: 1, yields: [{ item: 'berries', min: 2, max: 4 }], name: 'Berry Bush' },
    fiber: { hp: 1, yields: [{ item: 'fiber', min: 2, max: 3 }], name: 'Flax Tuft' },
  },

  // Enemy tuning. Wolves own the night; boars own the day.
  ENEMY_DEFS: {
    gloomwolf: { hp: 30, speed: 95, damage: 8, radius: 14, meat: 0, nightOnly: true },
    alpha_wolf: { hp: 65, speed: 105, damage: 14, radius: 18, meat: 0, nightOnly: true },
    boar: { hp: 40, speed: 70, damage: 10, radius: 15, meat: 2, nightOnly: false },
  },

  // Food values: hunger restored on eating.
  FOOD: {
    berries: 16,
    cooked_meat: 42,
    mushroom: 10,
  },

  // Light radii in pixels (rendering reads these).
  LIGHT: {
    PLAYER: 110,
    TORCH: 190,
    CAMPFIRE: 260,
    CAMPFIRE_RAIN: 170,
    BEACON: 320,
  },
};

// Damage by tool. Fists are weak; a stone axe is the workhorse.
export const FIST_DAMAGE = 6;
export const WOOD_AXE_DAMAGE = 10;
export const STONE_AXE_DAMAGE = 16;
export const SPEAR_DAMAGE = 22;
