// Inventory and crafting rules for Emberfall Vale. Pure data + pure
// functions: no DOM, no canvas, so the tests can drive every recipe.

export function emptyInventory() {
  return { wood: 0, stone: 0, berries: 0, fiber: 0, meat: 0, cooked_meat: 0, mushroom: 0, bandage: 0 };
}

export function addItem(inv, item, qty) {
  inv[item] = (inv[item] || 0) + qty;
  return inv[item];
}

export function removeItem(inv, item, qty) {
  const have = inv[item] || 0;
  if (have < qty) return false;
  inv[item] = have - qty;
  return true;
}

export function hasItems(inv, cost) {
  return Object.entries(cost).every(([item, qty]) => (inv[item] || 0) >= qty);
}

export function inventoryTotal(inv) {
  return Object.values(inv).reduce((a, b) => a + b, 0);
}

// Every recipe: what it costs, whether it needs a campfire nearby, and
// what it gives. The beacon is the win condition; the axe and spear are
// the combat ladder; the campfire is the night's safe heart.
export const RECIPES = {
  campfire: {
    name: 'Campfire',
    desc: 'Light, warmth, cooking.',
    cost: { wood: 5, stone: 3 },
    needsFire: false,
    gives: 'campfire',
    placeable: true,
  },
  torch: {
    name: 'Torch',
    desc: 'Carried light for dark nights.',
    cost: { wood: 2, fiber: 1 },
    needsFire: false,
    gives: 'torch',
    placeable: false,
  },
  stone_axe: {
    name: 'Stone Axe',
    desc: 'Chops faster, hits harder.',
    cost: { wood: 3, stone: 2 },
    needsFire: false,
    gives: 'stone_axe',
    placeable: false,
  },
  spear: {
    name: 'Wooden Spear',
    desc: 'Long reach, heavy hits.',
    cost: { wood: 4, fiber: 1 },
    needsFire: false,
    gives: 'spear',
    placeable: false,
  },
  bandage: {
    name: 'Bandage',
    desc: 'Woven fiber. Heals 30 HP.',
    cost: { fiber: 2 },
    needsFire: false,
    gives: 'bandage',
    placeable: false,
  },
  cooked_meat: {
    name: 'Cooked Meat',
    desc: 'Roasted. Restores 42 hunger.',
    cost: { meat: 1 },
    needsFire: true,
    gives: 'cooked_meat',
    placeable: false,
  },
  wall: {
    name: 'Palisade Wall',
    desc: 'Staked logs. Blocks wolves.',
    cost: { wood: 4 },
    needsFire: false,
    gives: 'wall',
    placeable: true,
  },
  beacon: {
    name: 'Signal Beacon',
    desc: 'Light before dawn of Day 6.',
    cost: { wood: 15, stone: 8, fiber: 4 },
    needsFire: false,
    gives: 'beacon',
    placeable: true,
  },
};

/** Can this inventory afford the recipe right now? */
export function canCraft(inv, recipeId, nearCampfire) {
  const recipe = RECIPES[recipeId];
  if (!recipe) return { ok: false, missing: ['unknown recipe'] };
  if (recipe.needsFire && !nearCampfire) return { ok: false, missing: ['needs a campfire nearby'] };
  const missing = Object.entries(recipe.cost)
    .filter(([item, qty]) => (inv[item] || 0) < qty)
    .map(([item, qty]) => `${qty - (inv[item] || 0)} more ${item}`);
  if (missing.length > 0) return { ok: false, missing };
  return { ok: true, missing: [] };
}

/** Craft if affordable. On success consumes the cost and returns the product. */
export function craft(inv, recipeId, nearCampfire) {
  const check = canCraft(inv, recipeId, nearCampfire);
  if (!check.ok) return { ok: false, missing: check.missing };
  const recipe = RECIPES[recipeId];
  for (const [item, qty] of Object.entries(recipe.cost)) removeItem(inv, item, qty);
  // Carried goods land in the pack; placeable ones (campfire, wall, beacon)
  // are handed back to the caller, who puts them on the ground instead.
  if (!recipe.placeable) addItem(inv, recipe.gives, 1);
  return { ok: true, gives: recipe.gives, recipe };
}
