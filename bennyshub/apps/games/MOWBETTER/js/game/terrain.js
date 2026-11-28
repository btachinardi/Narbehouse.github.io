/** The shape of the land: gentle hills, flat ground under buildings and stations, and pond
 *  bowls. Everything that stands on the ground asks height(x, z): the ground mesh, every
 *  grass blade, Mo, the animals, props and effects. Driving stays two-dimensional; the
 *  terrain only decides how high things sit and how they tilt.
 *
 *  Hilliness comes from the biome (content/world.js TERRAIN), blended between blocks, so the
 *  meadow is nearly flat and Sunset Hills rolls. The world's edge rises toward the far hills. */
import { noise3 } from '../kit/noise.js';
import { MAP, BLOCK, BIOMES, STATIONS, FEATURES, TERRAIN } from '../content/world.js';

const COLS = MAP[0].length, ROWS = MAP.length;
const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

export const blockCenter = (c, r) => [(c - (COLS - 1) / 2) * BLOCK, (r - (ROWS - 1) / 2) * BLOCK];

/** How far inside the fence a station's pad centre sits. */
const PAD_IN = 1.25;

/** Station pads and machines, from their block and side (pure, so terrain and world agree). */
export function stationPlaces() {
  return STATIONS.map(s => {
    const [x, z] = blockCenter(...s.block), [dx, dz] = DIRS[s.side];
    const half = BLOCK / 2, along = s.along * (half - 2);
    return { ...s, id: s.kind + ':' + s.block.join(','),
      pad: [x + dx * (half - PAD_IN) + (dz ? along : 0), z + dz * (half - PAD_IN) + (dx ? along : 0)],
      machine: [x + dx * (half + 1.6) + (dz ? along : 0), z + dz * (half + 1.6) + (dx ? along : 0)] };
  });
}

/** The stone floor under each station: a square round the pad, running out over the fence
 *  to the machine. No grass grows on it, so mowing beside a station never docks Mo.
 *  { x0, z0, x1, z1 } in world metres. */
export const FLOOR_HALF = 2.1;
/** How far from the block edge a station floor reaches into the lawn. */
export const FLOOR_DEPTH = 2.8;
export function stationFloors() {
  return stationPlaces().map(s => {
    const [dx, dz] = DIRS[s.side], [px, pz] = s.pad, inward = FLOOR_DEPTH - PAD_IN, outward = 4.6;
    const xa = px - dx * inward, xb = px + dx * outward, za = pz - dz * inward, zb = pz + dz * outward;
    return dx ? { x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: pz - FLOOR_HALF, z1: pz + FLOOR_HALF, station: s }
      : { x0: px - FLOOR_HALF, x1: px + FLOOR_HALF, z0: Math.min(za, zb), z1: Math.max(za, zb), station: s };
  });
}
export const onFloor = (x, z, floors, m = 0) => floors.some(f => x > f.x0 - m && x < f.x1 + m && z > f.z0 - m && z < f.z1 + m);

/** Every pond in the world: the landmark pond (all P blocks) and the ponds inside lawn blocks. */
export function pondPlaces() {
  const out = [], seen = new Set();
  for (let r0 = 0; r0 < ROWS; r0++) for (let c0 = 0; c0 < COLS; c0++) {
    if (MAP[r0][c0] !== 'P' || seen.has(c0 + ',' + r0)) continue;
    const cells = [], todo = [[c0, r0]];
    while (todo.length) {
      const [c, r] = todo.pop();
      if (seen.has(c + ',' + r) || (MAP[r] || '')[c] !== 'P') continue;
      seen.add(c + ',' + r); cells.push(blockCenter(c, r));
      for (const [dc, dr] of Object.values(DIRS)) todo.push([c + dc, r + dr]);
    }
    const x = cells.reduce((a, p) => a + p[0], 0) / cells.length, z = cells.reduce((a, p) => a + p[1], 0) / cells.length;
    out.push({ x, z, r: Math.sqrt(cells.length) * BLOCK * 0.4, depth: 1.5, landmark: true });
  }
  for (const f of FEATURES) if (f.kind === 'pond') {
    const [bx, bz] = blockCenter(...f.block);
    out.push({ x: bx + f.at[0], z: bz + f.at[1], r: f.radius, depth: 0.9, block: f.block });
  }
  return out;
}

const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

export function createTerrain(seed) {
  // Hilliness per block, with a ring of "outside" around the map; sampled bilinearly.
  const amp = (c, r) => {
    const ch = (MAP[r] || '')[c];
    return ch === undefined ? TERRAIN.outside : (TERRAIN[ch] ?? TERRAIN.outside);
  };
  function hilliness(x, z) {
    const u = x / BLOCK + COLS / 2 - 0.5, v = z / BLOCK + ROWS / 2 - 0.5;
    const c = Math.floor(u), r = Math.floor(v), fu = smooth(0, 1, u - c), fv = smooth(0, 1, v - r);
    const a = amp(c, r) + (amp(c + 1, r) - amp(c, r)) * fu, b = amp(c, r + 1) + (amp(c + 1, r + 1) - amp(c, r + 1)) * fu;
    return a + (b - a) * fv;
  }
  const W = COLS * BLOCK / 2, H = ROWS * BLOCK / 2;
  function hills(x, z) {
    const n = noise3(x * 0.055, z * 0.055, 0.5, seed) * 0.65 + noise3(x * 0.13, z * 0.13, 3.1, seed) * 0.35;
    let h = (n * 0.5 + 0.5) * hilliness(x, z);
    const out = Math.max(Math.abs(x) - W, Math.abs(z) - H);
    if (out > 0) h += Math.min(out, 40) * 0.12;          // the land rises past the world's edge
    return h;
  }

  // Flat spots: under stations, buildings and ponds (so a pond's rim is level all round).
  const ponds = pondPlaces();
  const flats = [];
  for (const s of stationPlaces()) { flats.push({ x: s.pad[0], z: s.pad[1], r: 3.2 }); flats.push({ x: s.machine[0], z: s.machine[1], r: 2.8 }); }
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const ch = MAP[r][c];
    if (ch === 'H' || ch === 'B') { const [x, z] = blockCenter(c, r); flats.push({ x, z, r: 5 }); }
  }
  for (const p of ponds) flats.push({ x: p.x, z: p.z, r: p.r * 1.7 });
  for (const f of flats) f.h = hills(f.x, f.z);
  for (const p of ponds) p.level = hills(p.x, p.z) - 0.3;

  function flattened(x, z) {
    let h = hills(x, z);
    for (const f of flats) {
      const d = Math.hypot(x - f.x, z - f.z);
      if (d < f.r) h += (f.h - h) * (1 - smooth(f.r * 0.55, f.r, d));
    }
    return h;
  }
  /** How far into a pond bowl a point is: 0 on dry land, 1 at the bottom. */
  function wet(x, z) {
    let w = 0;
    for (const p of ponds) { const d = Math.hypot(x - p.x, z - p.z) / p.r; if (d < 1.3) w = Math.max(w, 1 - smooth(0.55, 1.2, d)); }
    return w;
  }
  let height = function exactHeight(x, z) {
    let h = flattened(x, z);
    for (const p of ponds) {
      const d = Math.hypot(x - p.x, z - p.z) / p.r;
      if (d < 1.3) h -= p.depth * (1 - smooth(0.5, 1.2, d));
    }
    return h;
  };
  // The exact height is costly (noise, flat spots, ponds), and a big world asks for it
  // millions of times: sample it once per 4 m tile on a 0.25 m grid, interpolate in between.
  const exact = height, TILE = 4, STEP = 0.25, N = TILE / STEP + 1, tiles = new Map();
  function tile(tx, tz) {
    const k = tx + ',' + tz;
    let t = tiles.get(k);
    if (!t) {
      t = new Float32Array(N * N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) t[j * N + i] = exact(tx * TILE + i * STEP, tz * TILE + j * STEP);
      tiles.set(k, t);
    }
    return t;
  }
  function cached(x, z) {
    const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE), t = tile(tx, tz);
    const u = (x - tx * TILE) / STEP, v = (z - tz * TILE) / STEP;
    const i = Math.min(N - 2, Math.floor(u)), j = Math.min(N - 2, Math.floor(v)), fu = u - i, fv = v - j;
    const a = t[j * N + i], b = t[j * N + i + 1], c = t[(j + 1) * N + i], d = t[(j + 1) * N + i + 1];
    return (a + (b - a) * fu) + ((c + (d - c) * fu) - (a + (b - a) * fu)) * fv;
  }
  height = cached;

  function normal(x, z, out = [0, 1, 0]) {
    const e = 0.25, hx = height(x + e, z) - height(x - e, z), hz = height(x, z + e) - height(x, z - e);
    const l = Math.hypot(hx, 2 * e, hz);
    out[0] = -hx / l; out[1] = 2 * e / l; out[2] = -hz / l;
    return out;
  }
  return { height: (x, z) => height(x, z), normal, wet, ponds, pondAt: (x, z) => ponds.find(p => Math.hypot(x - p.x, z - p.z) < p.r) || null };
}
