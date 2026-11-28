/** The world: one map, a grid of blocks. Letters in MAP pick what each block is.
 *
 *   lawn blocks   M meadow · L clover · S sunset · C crystal · K candy  (keys of BIOMES)
 *   landmarks     H house · P pond · F woods · B barn   (never mowed, always fenced off)
 *
 * The first row is the far (north) edge; START is the lawn block a new game begins in.
 * Blocks unlock one at a time: the next one is the lawn block touching the open area with
 * the cheapest biome, nearest the start. So the map's layout is the whole progression. */
export const BLOCK = 10;   // metres per block side

export const MAP = [
  'KKKFCCC',
  'KKPPCCC',
  'SSPPLLL',
  'SSMMMLL',
  'FSMMMLB',
  'FHMMMLF',
];
export const START = [3, 5];   // [column, row]

/** Biomes in unlock order. grass: a key of GRASS. sky blends toward the biome Mo is in. */
export const BIOMES = {
  M: { name: 'Meadow', grass: 'meadow', rank: 0, sky: ['#59b8ff', '#dff4ff'] },
  L: { name: 'Clover Park', grass: 'clover', rank: 1, sky: ['#4fb0ff', '#e6fbff'] },
  S: { name: 'Sunset Hills', grass: 'sunset', rank: 2, sky: ['#ff9a6b', '#ffe2b0'] },
  C: { name: 'Crystal Garden', grass: 'crystal', rank: 3, sky: ['#5560c0', '#bcd6ff'] },
  K: { name: 'Candy Fields', grass: 'candy', rank: 4, sky: ['#ff9ad5', '#fff0f8'] },
};

/** Stations: an Extractor (it also opens Upgrades) or a gear building, with a pad inside a lawn block, against one side, with its machine just over the
 *  fence. side: n | s | e | w. along: where on that side, -1 .. 1. */
export const STATIONS = [
  { kind: 'extractor', block: [3, 5], side: 's', along: 0 },
  { kind: 'extractor', block: [5, 4], side: 'e', along: 0 },    // by the barn
  { kind: 'extractor', block: [1, 4], side: 'w', along: 0 },    // by the woods
  { kind: 'extractor', block: [4, 1], side: 'w', along: 0.3 },  // by the pond
  { kind: 'extractor', block: [1, 1], side: 'e', along: -0.3 }, // across the pond
  { kind: 'smith', block: [5, 5], side: 's', along: 0 },        // Clover Park, by the south edge
  { kind: 'workshop', block: [1, 4], side: 's', along: 0.2 },   // Sunset Hills, by the house
];

/** Hazards inside lawn blocks. The meadow has none: it is where the player learns to steer.
 *    pond      water Mo can drive into; the rescue bot lifts it out (or, with Settings → Ponds:
 *              Bump, it works like the fence). at: offset from the block centre; radius in metres.
 *    rocks     still obstacles that bump like the fence.
 *    critters  animals that wander their block (Settings → Animals: Wandering, Standing still, None).
 *  The grass under ponds and rocks does not count toward mowing the block. */
export const FEATURES = [
  { block: [5, 3], kind: 'pond', at: [1, -1], radius: 2.2 },
  { block: [4, 2], kind: 'pond', at: [-1.5, 1], radius: 1.8 },
  { block: [6, 2], kind: 'pond', at: [0, 0], radius: 2.6 },
  { block: [5, 2], kind: 'critters', model: 'duck', count: 3 },
  { block: [6, 3], kind: 'critters', model: 'duck', count: 2 },
  { block: [1, 3], kind: 'rocks', count: 4 },
  { block: [0, 2], kind: 'rocks', count: 5 },
  { block: [1, 2], kind: 'critters', model: 'rabbit', count: 3 },
  { block: [0, 3], kind: 'pond', at: [0, 1], radius: 2 },
  { block: [5, 1], kind: 'pond', at: [-1, 0], radius: 2.4 },
  { block: [4, 0], kind: 'rocks', count: 5 },
  { block: [6, 0], kind: 'critters', model: 'rabbit', count: 4 },
  { block: [1, 1], kind: 'critters', model: 'rabbit', count: 3 },
  { block: [0, 0], kind: 'pond', at: [1, 1], radius: 2.5 },
  { block: [2, 0], kind: 'critters', model: 'duck', count: 4 },
];

/** How hilly each kind of block is: the tallest hill top in metres. Blended between blocks.
 *  The meadow stays nearly flat for learning; Sunset Hills lives up to its name. */
export const TERRAIN = {
  M: 0.35, L: 0.9, S: 2.2, C: 1.2, K: 1.4,
  H: 0.3, P: 0.6, F: 1.6, B: 0.5,
  outside: 2.4,
};
