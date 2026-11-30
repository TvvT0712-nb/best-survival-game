// World generation for Emberfall Vale: an island of grass, pine forest,
// sand shores and a lake, scattered with gatherable resources.
// Pure data in, plain data out — the renderer only draws what this builds.

import { CONFIG } from './config.js';
import { createRng } from './random.js';

const T = CONFIG.TERRAIN;

let nextResourceId = 1;

/** Build a fresh world from a seed. Deterministic: same seed, same island. */
export function generateWorld(seed) {
  const rng = createRng(seed >>> 0);
  const { WORLD_W: w, WORLD_H: h } = CONFIG;
  const tiles = new Uint8Array(w * h);

  // Base: grass everywhere.
  tiles.fill(T.GRASS);

  // Water border (the island's shore) plus a lake in the north-east.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) tiles[y * w + x] = T.WATER;
    }
  }
  const lakeCx = Math.floor(w * 0.68);
  const lakeCy = Math.floor(h * 0.28);
  const lakeR = 6;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x - lakeCx) / lakeR;
      const dy = (y - lakeCy) / (lakeR * 0.75);
      if (dx * dx + dy * dy < 1) tiles[y * w + x] = T.WATER;
    }
  }
  // Sand ring around the shore and the lake.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (tiles[y * w + x] !== T.WATER) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && tiles[ny * w + nx] === T.GRASS) {
          tiles[ny * w + nx] = T.SAND;
        }
      }
    }
  }
  // Forest patches and rocky ground, grown as blobs.
  scatterBlobs(rng, tiles, w, h, T.FOREST, 9, 26);
  scatterBlobs(rng, tiles, w, h, T.ROCK_GROUND, 4, 10);

  // Spawn: a clearing near the south-west, on walkable grass.
  const spawnTx = 8 + rng.int(0, 3);
  const spawnTy = h - 9 + rng.int(0, 2);
  tiles[spawnTy * w + spawnTx] = T.GRASS;
  const spawn = { x: (spawnTx + 0.5) * CONFIG.TILE, y: (spawnTy + 0.5) * CONFIG.TILE };

  // Resources: pines in the forest, boulders on rocky ground, bushes and
  // flax anywhere walkable. Keep a clear radius around the spawn.
  const resources = [];
  const place = (kind, count, terrainOk) => {
    let guard = 0;
    let placed = 0;
    while (placed < count && guard++ < count * 40) {
      const tx = rng.int(3, w - 4);
      const ty = rng.int(3, h - 4);
      if (Math.abs(tx - spawnTx) + Math.abs(ty - spawnTy) < 4) continue;
      if (!terrainOk.includes(tiles[ty * w + tx])) continue;
      if (resources.some((r) => r.tx === tx && r.ty === ty)) continue;
      const def = CONFIG.RESOURCE_DEFS[kind];
      resources.push({
        id: nextResourceId++, kind, tx, ty,
        x: (tx + 0.5) * CONFIG.TILE, y: (ty + 0.5) * CONFIG.TILE,
        hp: def.hp, maxHp: def.hp,
        variant: rng.int(0, 2),
      });
      placed++;
    }
  };
  place('tree', 64, [T.FOREST, T.GRASS]);
  place('rock', 30, [T.ROCK_GROUND, T.GRASS, T.SAND]);
  place('bush', 24, [T.GRASS, T.FOREST]);
  place('fiber', 26, [T.GRASS, T.SAND]);

  return { width: w, height: h, tiles, resources, structures: [], spawn, seed };
}

/** Grow count blobs of `terrain` over grass, each a random walk of size steps. */
function scatterBlobs(rng, tiles, w, h, terrain, count, size) {
  for (let i = 0; i < count; i++) {
    let x = rng.int(4, w - 5);
    let y = rng.int(4, h - 5);
    for (let s = 0; s < size; s++) {
      if (tiles[y * w + x] === T.GRASS) tiles[y * w + x] = terrain;
      const dir = rng.int(0, 3);
      if (dir === 0) x = Math.min(w - 4, x + 1);
      if (dir === 1) x = Math.max(3, x - 1);
      if (dir === 2) y = Math.min(h - 4, y + 1);
      if (dir === 3) y = Math.max(3, y - 1);
    }
  }
}

export function terrainAt(world, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return T.WATER;
  return world.tiles[ty * world.width + tx];
}

export function isWalkable(world, tx, ty) {
  const t = terrainAt(world, tx, ty);
  return t !== T.WATER;
}

/** The resource node whose centre is nearest (x, y) within `radius` px. */
export function resourceAt(world, x, y, radius = 26) {
  let best = null;
  let bestD = radius;
  for (const r of world.resources) {
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < bestD) { best = r; bestD = d; }
  }
  return best;
}

/** Hit a resource node. Returns its yields when destroyed, else null. */
export function damageResource(world, res, amount, rng) {
  res.hp -= amount;
  if (res.hp > 0) return null;
  world.resources = world.resources.filter((r) => r !== res);
  const def = CONFIG.RESOURCE_DEFS[res.kind];
  const roll = rng || createRng(res.id * 2654435761);
  return def.yields.map((y) => ({ item: y.item, qty: roll.int(y.min, y.max) }));
}

/** Count resources by kind. */
export function countResources(world) {
  const counts = { tree: 0, rock: 0, bush: 0, fiber: 0 };
  for (const r of world.resources) counts[r.kind] = (counts[r.kind] || 0) + 1;
  return counts;
}

/** Place a structure (campfire / wall / beacon) on a free walkable tile. */
export function placeStructure(world, kind, tx, ty) {
  if (!isWalkable(world, tx, ty)) return null;
  if (world.structures.some((s) => s.tx === tx && s.ty === ty)) return null;
  if (world.resources.some((r) => r.tx === tx && r.ty === ty)) return null;
  const s = {
    kind, tx, ty,
    x: (tx + 0.5) * CONFIG.TILE, y: (ty + 0.5) * CONFIG.TILE,
    lit: kind === 'campfire' || kind === 'beacon',
    hp: kind === 'wall' ? 60 : Infinity,
  };
  world.structures.push(s);
  return s;
}

export function structureAt(world, tx, ty) {
  return world.structures.find((s) => s.tx === tx && s.ty === ty) || null;
}

export function isBlockedByStructure(world, tx, ty) {
  const s = structureAt(world, tx, ty);
  return !!s && s.kind === 'wall';
}

/** Nearest structure of a kind to a pixel position, within radius px. */
export function nearestStructure(world, kind, x, y, radius) {
  let best = null;
  let bestD = radius;
  for (const s of world.structures) {
    if (kind && s.kind !== kind) continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}
