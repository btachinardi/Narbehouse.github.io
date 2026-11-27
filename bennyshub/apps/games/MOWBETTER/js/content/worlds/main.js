/** The main world: a DRAFT, generated from rules until the world design pass replaces it
 *  with a hand-made map. It has the same shape as worlds/test.js (MAP, START, STATIONS,
 *  FEATURES, ...), so the hand-made one can simply be written in its place.
 *
 *  The rules: home sits on the south edge. Biomes come in rough rings outward from home,
 *  bent by noise so regions are blobs, not stripes. Landmarks break the land up: woods
 *  belts, a few big ponds, farm buildings. Every region gets Extractors on its edges, so a
 *  trip to empty the bin never gets long, and hazards appear from Clover Park onward. */
import { rng, noise3 } from '../../kit/noise.js';
import { BIOMES as BASE_BIOMES, TERRAIN as BASE_TERRAIN } from './test.js';

export const BLOCK = 10;
const COLS = 20, ROWS = 18, SEED = 4242;
const rand = rng(SEED);

export const BIOMES = BASE_BIOMES;
export const TERRAIN = { ...BASE_TERRAIN, M: 0.5, L: 1.2, S: 2.8, C: 1.8, K: 2 };

const home = [Math.floor(COLS / 2), ROWS - 1];
const ORDER_BY_RING = ['M', 'L', 'S', 'C', 'K'];

function draftMap() {
  const rows = [];
  for (let r = 0; r < ROWS; r++) {
    let row = '';
    for (let c = 0; c < COLS; c++) {
      const d = Math.hypot((c - home[0]) * 0.9, (r - home[1]) * 1.1);
      const wobble = noise3(c * 0.35, r * 0.35, 1, SEED) * 2.2;
      const ring = Math.max(0, Math.min(4, Math.floor((d + wobble) / 3.6)));
      // West of home leans to sunset, east to clover, for the middle rings.
      let ch = ORDER_BY_RING[ring];
      if (ring === 1 && c < home[0] - 2) ch = 'S';
      if (ring === 2 && c > home[0] + 2) ch = 'L';
      row += ch;
    }
    rows.push(row.split(''));
  }
  const set = (c, r, ch) => { if (rows[r] && rows[r][c] !== undefined) rows[r][c] = ch; };
  // Woods belts: winding lines of F that split regions apart (with gaps to pass through).
  for (let b = 0; b < 5; b++) {
    let c = rand.int(1, COLS - 2), r = rand.int(1, ROWS - 6);
    for (let i = 0; i < 7; i++) {
      if (rand.chance(0.8) && Math.hypot(c - home[0], r - home[1]) > 3) set(c, r, 'F');
      c += rand.int(-1, 1); r += rand.chance(0.5) ? 1 : 0;
    }
  }
  // Big ponds: 2x2 clusters of P away from home.
  for (let p = 0; p < 4; p++) {
    const c = rand.int(1, COLS - 3), r = rand.int(1, ROWS - 6);
    if (Math.hypot(c - home[0], r - home[1]) < 4) continue;
    set(c, r, 'P'); set(c + 1, r, 'P'); set(c, r + 1, 'P'); set(c + 1, r + 1, 'P');
  }
  // Barns at the clover and sunset ring, and home with its house.
  set(home[0] + 5, home[1] - 3, 'B'); set(home[0] - 6, home[1] - 4, 'B');
  set(home[0] - 1, home[1], 'H');
  set(home[0], home[1], 'M'); set(home[0] + 1, home[1], 'M'); set(home[0], home[1] - 1, 'M');
  return rows.map(r => r.join(''));
}

export const MAP = draftMap();
export const START = home;

const lawn = (c, r) => !!BIOMES[(MAP[r] || '')[c]];
const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

/** Extractors on block sides that face a landmark or the world's edge, spread through
 *  every region: no lawn block is more than a few blocks from one. */
function draftStations() {
  const out = [
    { kind: 'extractor', block: home, side: 's', along: -0.7 },
    { kind: 'shop', block: home, side: 's', along: 0.7 },
  ];
  const near = (c, r) => out.some(s => Math.hypot(s.block[0] - c, s.block[1] - r) < 4.2);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (!lawn(c, r) || near(c, r)) continue;
    for (const [side, [dc, dr]] of Object.entries(DIRS)) {
      if (lawn(c + dc, r + dr)) continue;
      out.push({ kind: 'extractor', block: [c, r], side, along: 0 });
      break;
    }
  }
  // One Blade Smith in the first clover block and one Frame Workshop in the first sunset
  // block that have a free side facing a landmark or the edge.
  for (const [kind, ch] of [['smith', 'L'], ['workshop', 'S']]) {
    let done = false;
    for (let d = 1; d < 20 && !done; d++) for (let r = 0; r < ROWS && !done; r++) for (let c = 0; c < COLS && !done; c++) {
      if (MAP[r][c] !== ch || Math.round(Math.hypot(c - home[0], r - home[1])) !== d) continue;
      for (const [side, [dc, dr]] of Object.entries(DIRS)) {
        if (lawn(c + dc, r + dr) || out.some(s => s.block[0] === c && s.block[1] === r && s.side === side)) continue;
        out.push({ kind, block: [c, r], side, along: 0.4 }); done = true; break;
      }
    }
  }
  return out;
}
export const STATIONS = draftStations();

/** Hazards from Clover Park outward: a pond, rocks or animals in some blocks. */
function draftFeatures() {
  const out = [], hazard = { L: 0.3, S: 0.4, C: 0.45, K: 0.5 };
  const busy = new Set(STATIONS.map(s => s.block.join(',')));
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const ch = MAP[r][c];
    if (!hazard[ch] || busy.has(c + ',' + r) || !rand.chance(hazard[ch])) continue;
    const roll = rand();
    if (roll < 0.4) out.push({ block: [c, r], kind: 'pond', at: [rand.range(-1.5, 1.5), rand.range(-1.5, 1.5)], radius: rand.range(1.6, 2.5) });
    else if (roll < 0.7) out.push({ block: [c, r], kind: 'rocks', count: rand.int(3, 6) });
    else out.push({ block: [c, r], kind: 'critters', model: ch === 'L' || ch === 'K' ? 'duck' : 'rabbit', count: rand.int(2, 4) });
  }
  return out;
}
export const FEATURES = draftFeatures();
