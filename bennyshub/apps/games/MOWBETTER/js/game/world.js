/** The world: one big map of blocks (content/world.js). Some lawn blocks are open, and a
 *  fence runs around all of them; mowing the open land unlocks the next block, and the
 *  fence between them pops away. Nobody is ever moved to another map.
 *
 *  Grass exists as a Field for every open block and every lawn block touching one, so the
 *  next land is visible, uncut, over the fence. Blocks further out grow sparser grass.
 *  The land has hills and pond bowls (game/terrain.js); everything placed here sits on it. */
import * as THREE from 'three';
import { Field, CELL, terrainGeometry, groundUniforms, GROUND_LIGHT } from './field.js';
import { createTerrain, blockCenter, stationPlaces, stationFloors } from './terrain.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toonMaterial } from '../kit/toon.js';
import { MATERIALS } from '../content/materials.js';
import { BIOME_GLSL, biomeUniforms } from './biomemap.js';
import { createCarpet } from './carpet.js';
import { FENCE_INSET, blobShadow } from './actors.js';
import { build } from '../kit/build.js';
import { rng } from '../kit/noise.js';
import { MODELS } from '../content/models.js';
import { GRASS } from '../content/grass.js';
import { MAP, START, BIOMES, BLOCK, FEATURES } from '../content/world.js';

const COLS = MAP[0].length, ROWS = MAP.length;
const key = (c, r) => c + ',' + r;
const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

/** A pond's water: a see-through, gently shimmering disc at the pond's water level. The
 *  bowl under it shows through, darker toward the middle, with a pale ring where it meets
 *  the bank. */
function makeWater(radius) {
  const water = new THREE.Mesh(new THREE.CircleGeometry(radius, 56), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uR: { value: radius } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float uTime, uR; varying vec2 vP;
      void main(){ float w = sin(vP.x*1.3+uTime*1.2)*sin(vP.y*1.1-uTime)*0.5+0.5;
        float d = length(vP) / uR;
        vec3 deep = vec3(0.10,0.42,0.72), shallow = vec3(0.36,0.74,0.95);
        vec3 c = mix(deep, shallow, smoothstep(0.2, 0.9, d));
        c = mix(c, vec3(0.62,0.88,1.0), smoothstep(0.78,0.95,w) * 0.6);
        float foam = smoothstep(0.86, 0.93, d) * (1.0 - smoothstep(0.96, 1.0, d));
        c = mix(c, vec3(0.92,0.98,1.0), foam * 0.8);
        float a = mix(0.85, 0.55, smoothstep(0.5, 0.95, d)) * (1.0 - smoothstep(0.97, 1.0, d));
        gl_FragColor = vec4(c, max(a, foam * 0.9));
        #include <colorspace_fragment>
      }`,
  }));
  water.rotation.x = -Math.PI / 2;
  water.renderOrder = 2;
  return water;
}

export { blockCenter };
export const biomeAt = (c, r) => BIOMES[(MAP[r] || '')[c]] || null;

/** Unlock order: from the start, always the open-touching lawn block with the cheapest
 *  biome, then the nearest to the start. Pure, so a save only needs a count. */
export function unlockOrder() {
  const open = [START], seen = new Set([key(...START)]);
  for (;;) {
    let best = null;
    for (const [c, r] of open) for (const [dc, dr] of Object.values(DIRS)) {
      const nc = c + dc, nr = r + dr, b = biomeAt(nc, nr);
      if (!b || seen.has(key(nc, nr))) continue;
      const score = b.rank * 1000 + Math.hypot(nc - START[0], nr - START[1]);
      if (!best || score < best.score) best = { at: [nc, nr], score };
    }
    if (!best) return open;
    open.push(best.at); seen.add(key(...best.at));
  }
}
const ORDER = unlockOrder();

/** Levels: each one opens a group of blocks. The start block is level 0. Within a biome the
 *  groups grow, 1 block, then 2, then 3 and so on, because Mo mows familiar grass faster
 *  each time. A group never mixes biomes, so a tougher region always starts small. */
export const LEVELS = (() => {
  const out = [[ORDER[0]]], used = {};
  for (let i = 1; i < ORDER.length;) {
    const ch = MAP[ORDER[i][1]][ORDER[i][0]], size = 1 + (used[ch] || 0), group = [];
    while (i < ORDER.length && group.length < size && MAP[ORDER[i][1]][ORDER[i][0]] === ch) group.push(ORDER[i++]);
    used[ch] = (used[ch] || 0) + 1;
    out.push(group);
  }
  return out;
})();

export class World {
  constructor(scene, seed, density) {
    this.scene = scene;
    this.seed = seed;
    this.density = density;
    this.fields = new Map();           // key -> Field
    this.open = new Set();
    this.count = 0;
    this.group = new THREE.Group();
    this.fenceGroup = new THREE.Group();
    this.dying = [];                   // fence pieces popping away
    this.rising = [];                  // fence pieces popping up
    this.fences = new Map();           // edge key -> group
    scene.add(this.group, this.fenceGroup);
    this.waters = [];
    this.obstacles = [];               // still things: { x, z, r, kind: 'pond' | 'rock', block }
    this.critterSpots = [];            // { block, model, count }: the game spawns the animals
    this.terrain = createTerrain(seed);
    this.height = (x, z) => this.terrain.height(x, z);
    this.makeGround();
    // Far grass over every lawn block; full grass replaces it near Mo and on open land.
    this.carpet = createCarpet(scene, this.terrain, seed);
    this.makeLandmarks();
    this.makeFeatures();
    this.makeFloors();
  }

  /** Flagstones under every station (terrain.js stationFloors), in two shades, merged into
   *  two meshes for the whole world. Each stone sits on the ground under its centre. */
  makeFloors() {
    const r = rng(this.seed + 41), sets = [[], []], PITCH = 0.74;
    for (const f of stationFloors()) {
      const nx = Math.round((f.x1 - f.x0) / PITCH), nz = Math.round((f.z1 - f.z0) / PITCH);
      const px = (f.x1 - f.x0) / nx, pz = (f.z1 - f.z0) / nz;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const x = f.x0 + (i + 0.5) * px + r.range(-0.03, 0.03), z = f.z0 + (j + 0.5) * pz + r.range(-0.03, 0.03);
        const g = new THREE.BoxGeometry(px - 0.09 - r.range(0, 0.05), 0.12, pz - 0.09 - r.range(0, 0.05));
        g.rotateY(r.range(-0.05, 0.05));
        g.translate(x, this.height(x, z) + r.range(-0.035, 0.0), z);
        sets[r.chance(0.3) ? 1 : 0].push(g);
      }
    }
    this.floors = sets.map((list, i) => {
      if (!list.length) return null;
      const mesh = new THREE.Mesh(mergeGeometries(list), toonMaterial(MATERIALS.stone, i ? '#b9b2a4' : '#cfc8b8'));
      list.forEach(g => g.dispose());
      this.group.add(mesh);
      return mesh;
    });
  }

  /** Ponds, rocks and animal homes inside lawn blocks (content/world.js FEATURES). */
  makeFeatures() {
    const r = rng(this.seed + 9);
    const add = (id, x, z, rot = 0) => {
      const obj = build(MODELS[id], { seed: r.int(1, 1e7) }).root;
      obj.position.set(x, this.height(x, z), z); obj.rotation.y = rot;
      this.group.add(obj);
      return obj;
    };
    for (const f of FEATURES) {
      const [bx, bz] = blockCenter(...f.block), k = key(...f.block);
      if (f.kind === 'pond') {
        const x = bx + f.at[0], z = bz + f.at[1];
        const pond = this.terrain.pondAt(x, z);
        this.addPondDressing(pond, r, add, 3);
        this.obstacles.push({ x, z, r: f.radius, kind: 'pond', block: k });
      }
      if (f.kind === 'rocks') for (let i = 0; i < f.count; i++) {
        const x = bx + r.range(-3.2, 3.2), z = bz + r.range(-3.2, 3.2);
        const rock = add('rock', x, z, r.range(0, 6));
        rock.scale.setScalar(r.range(1.1, 1.6));
        this.obstacles.push({ x, z, r: 0.55 * rock.scale.x, kind: 'rock', block: k });
      }
      if (f.kind === 'critters') this.critterSpots.push({ block: f.block, key: k, model: f.model, count: f.count });
    }
  }

  /** Water, lily pads and a few stones on the bank of one pond. */
  addPondDressing(pond, r, add, lilies) {
    const water = makeWater(pond.r * 1.08);
    water.position.set(pond.x, pond.level, pond.z);
    this.group.add(water);
    this.waters.push(water);
    for (let i = 0; i < lilies; i++) {
      const a = r.range(0, 6.3), d = r.range(0, pond.r * 0.65);
      add('lily', pond.x + Math.cos(a) * d, pond.z + Math.sin(a) * d).position.y = pond.level + 0.03;
    }
    const n = Math.round(pond.r * 3.2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + r.range(-0.2, 0.2), d = pond.r * r.range(1.18, 1.3);
      const s = add('rock', pond.x + Math.cos(a) * d, pond.z + Math.sin(a) * d, r.range(0, 6));
      s.scale.setScalar(r.range(0.35, 0.6));
    }
  }

  /** Still obstacles near a point, in open blocks only. */
  obstaclesNear(x, z, reach = 4) {
    return this.obstacles.filter(o => this.open.has(o.block) && Math.abs(o.x - x) < o.r + reach && Math.abs(o.z - z) < o.r + reach);
  }
  /** Is a point clear of ponds and rocks (with a margin)? Used to place batteries and land Mo. */
  clear(x, z, margin = 0.6) {
    return this.obstacles.every(o => Math.hypot(o.x - x, o.z - z) > o.r + margin);
  }

  /* ── building ─────────────────────────────────────────────────────────── */
  /** One ground mesh for the whole world, following the terrain, coloured from the biome map
   *  so wild ground blends across borders the same way the grass does. */
  makeGround() {
    // Pushed slightly away in depth so lawn patches drawn on top of it never flicker.
    const mat = new THREE.ShaderMaterial({
      polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
      uniforms: { ...biomeUniforms(), ...groundUniforms() },
      vertexShader: `attribute float aWet; varying vec2 vWorld; varying vec3 vN; varying float vWet;
        void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xz; vN = normal; vWet = aWet; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: BIOME_GLSL + GROUND_LIGHT + `varying vec2 vWorld; varying vec3 vN; varying float vWet;
        void main() {
          // Fine streaks and soft patches, so distant grass looks like grass and not paint.
          float streak = biomeNoise(vec2(vWorld.x * 3.1 + vWorld.y * 1.3, vWorld.y * 0.7));
          vec3 col = biomeAt(uBiomeWild, vWorld).rgb * (0.86 + 0.12 * biomeNoise(vWorld * 0.45) + 0.1 * streak);
          // Texture for wild ground: darker clumps, sun-dried patches and a fine speckle.
          float clump = biomeNoise(vWorld * 1.6 + 3.0), dry = biomeNoise(vWorld * 0.21 + 11.0), speck = biomeNoise(vWorld * 7.3);
          col *= 0.78 + 0.3 * smoothstep(0.25, 0.8, clump);
          col = mix(col, col * vec3(1.12, 1.06, 0.72), smoothstep(0.58, 0.82, dry) * 0.55);
          col *= 0.94 + 0.1 * step(0.7, speck);
          gl_FragColor = vec4(groundLight(col, vN, vWet), 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const W = COLS * BLOCK, H = ROWS * BLOCK, size = Math.max(W, H) + 110;
    this.ground = new THREE.Mesh(terrainGeometry(this.terrain, size, Math.round(size * 1.6)), mat);
    this.group.add(this.ground);
  }

  makeLandmarks() {
    const r = rng(this.seed + 5);
    const add = (id, x, z, rot = 0, params) => {
      const obj = build(MODELS[id], { seed: r.int(1, 1e7), params }).root;
      obj.position.set(x, this.height(x, z), z); obj.rotation.y = rot;
      this.group.add(obj);
      return obj;
    };
    const pondDone = new Set();
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      const ch = MAP[row][col], [x, z] = blockCenter(col, row);
      if (ch === 'H') { add('house', x, z - 1, Math.PI / 2); add('tree', x - 3.5, z - 3.5); add('bush', x + 3, z + 3.5); add('flower', x - 1, z + 3); add('flower', x + 0.5, z + 3.4); }
      if (ch === 'B') { add('barn', x + 0.5, z, -Math.PI / 2); add('bush', x - 3.4, z + 3.6); add('rock', x + 3, z - 3.5); }
      if (ch === 'F') for (let i = 0; i < 9; i++) {
        const tx = x + r.range(-4, 4), tz = z + r.range(-4, 4);
        add('tree', tx, tz, r.range(0, 6));
        const s = blobShadow(1.3); s.position.set(tx, this.height(tx, tz) + 0.04, tz); this.group.add(s);
      }
      if (ch === 'P' && !pondDone.has(key(col, row))) this.makePond(col, row, pondDone, r, add);
    }
    // The world's edge: a ring of trees, then soft hills far out.
    const w = COLS * BLOCK / 2, h = ROWS * BLOCK / 2;
    for (let i = 0; i < 70; i++) {
      const side = i % 4, t = r.range(-1, 1), out = r.range(1.5, 7);
      const x = side < 2 ? t * (w + 6) : (side === 2 ? -1 : 1) * (w + out);
      const z = side < 2 ? (side === 0 ? -1 : 1) * (h + out) : t * (h + 6);
      add(r.chance(0.75) ? 'tree' : 'bush', x, z, r.range(0, 6), { autumn: z < -h * 0.3 && r.chance(0.4) });
    }
    // Wildflower spots: clumps on plain ground beside lawn, for the ambient life to draw.
    this.flowerSpots = [];
    for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
      if (biomeAt(col, row) || MAP[row][col] === 'P') continue;
      const [x, z] = blockCenter(col, row);
      for (let i = 0; i < 10; i++) {
        const fx = x + r.range(-4.6, 4.6), fz = z + r.range(-4.6, 4.6);
        if (this.terrain.wet(fx, fz) > 0.05) continue;
        this.flowerSpots.push([fx, this.height(fx, fz), fz]);
      }
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, d = Math.max(w, h) + r.range(22, 40);
      const hill = add('hill', Math.cos(a) * d, Math.sin(a) * d, r.range(0, 6), { color: r.pick(['#5fbf4a', '#4fae4a', '#7acb55']) });
      hill.scale.setScalar(r.range(1.4, 2.4));
      hill.position.y -= 1;
    }
  }

  /** The landmark pond across the P blocks: its bowl is in the terrain; add water and banks. */
  makePond(col, row, done, r, add) {
    for (let rr = 0; rr < ROWS; rr++) for (let c = 0; c < COLS; c++) if (MAP[rr][c] === 'P') done.add(key(c, rr));
    const pond = this.terrain.ponds.find(p => p.landmark);
    if (pond) this.addPondDressing(pond, r, add, 10);
  }


  /* ── open land ────────────────────────────────────────────────────────── */
  /** Open the first `count` blocks of the unlock order (a fresh game opens one). */
  openTo(count, snapshots = {}) {
    for (let i = this.count; i < Math.min(count, ORDER.length); i++) this.open.add(key(...ORDER[i]));
    this.count = Math.min(count, ORDER.length);
    this.syncFields(snapshots);
    this.rebuildFences(false);
  }

  /** Open the next level's group of blocks. Returns { blocks, biome, edges } or null. */
  unlockNext() {
    if (this.count >= ORDER.length) return null;
    const group = LEVELS.find((g, i) => LEVELS.slice(0, i).reduce((a, x) => a + x.length, 0) === this.count) || [ORDER[this.count]];
    const edges = group.map(at => this.sharedEdge(at));
    for (const at of group) this.open.add(key(...at));
    this.count += group.length;
    this.syncFields({});
    this.fencesHeld = true;     // the old fence waits for release(), so a cutscene can time it
    this.rebuildFences(true);
    return { blocks: group, biome: biomeAt(...group[0]), edges };
  }
  /** Which level the open land has reached (0 = only the start block). */
  get level() { let n = 0, sum = 0; for (const g of LEVELS) { sum += g.length; if (sum <= this.count) n++; } return n - 1; }
  get finished() { return this.count >= ORDER.length; }
  /** Let the fences that are going away sink now. */
  releaseFences() { this.fencesHeld = false; }
  get nextBlock() { return ORDER[this.count] || null; }

  sharedEdge([c, r]) {
    for (const [dc, dr] of Object.values(DIRS)) if (this.open.has(key(c + dc, r + dr)) && !(dc === 0 && dr === 0)) {
      const [x, z] = blockCenter(c, r);
      return [x + dc * BLOCK / 2, z + dr * BLOCK / 2];
    }
    return blockCenter(c, r);
  }

  /** Grass grows on the open land, the blocks touching it, and blocks within a few blocks of
   *  `near` (Mo), so the world can be big: the rest is wild ground until Mo comes close. In
   *  a small world (the test world) every block gets grass at once. */
  syncFields(snapshots, near = null) {
    const want = new Set();
    const small = COLS * ROWS <= 64;
    const [nc, nr] = near ? this.blockAt(near[0], near[1]) : [-99, -99];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (!biomeAt(c, r)) continue;
      const k = key(c, r);
      if (small || this.near(k) || Math.max(Math.abs(c - nc), Math.abs(r - nr)) <= 3) want.add(k);
    }
    for (const k of want) {
      if (this.fields.has(k)) continue;
      const [c, r] = k.split(',').map(Number);
      const f = new Field(biomeAt(c, r).grass, BLOCK, blockCenter(c, r), rng(this.seed + c * 131 + r * 977), this.density.max, this.terrain);

      f.grow = this.open.size <= 1 ? 0 : 0.6;
      if (snapshots[k]) { f.restore(snapshots[k]); f.grow = 1; }
      f.key = k; f.at = [c, r];
      for (const fl of stationFloors()) f.blockRect(fl.x0, fl.z0, fl.x1, fl.z1);
      // Ponds keep a bare, muddy bank round the water so the dip into the bowl shows.
      for (const o of this.obstacles) if (o.block === k) f.block(o.x, o.z, o.kind === 'pond' ? o.r * 1.16 : o.r + 0.1);
      this.fields.set(k, f);
      this.scene.add(f.group);
    }
    this.setDensity(this.density.fraction());
    this.carpet?.setFull(this.fields.keys());
  }

  /** Open blocks and the ones touching them: the land Mo can reach soon. */
  near(k) {
    if (this.open.has(k)) return true;
    const [c, r] = k.split(',').map(Number);
    return Object.values(DIRS).some(([dc, dr]) => this.open.has(key(c + dc, r + dr)));
  }

  /** Fence along every open-block edge that faces something not open. */
  rebuildFences(animated) {
    const needed = new Map();
    const line = BLOCK / 2 - FENCE_INSET + 0.55;
    for (const k of this.open) {
      const [c, r] = k.split(',').map(Number), [x, z] = blockCenter(c, r);
      for (const [side, [dc, dr]] of Object.entries(DIRS)) {
        if (this.open.has(key(c + dc, r + dr))) continue;
        needed.set(k + side, { x: x + dc * line, z: z + dr * line, along: dc ? 'z' : 'x' });
      }
    }
    for (const [ek, g] of this.fences) if (!needed.has(ek)) {
      this.fences.delete(ek);
      if (animated) this.dying.push({ g, t: 0 }); else this.fenceGroup.remove(g);
    }
    const r = rng(this.seed + 77);
    for (const [ek, e] of needed) {
      if (this.fences.has(ek)) continue;
      const g = new THREE.Group(), span = line * 2, count = 5, step = span / count;
      for (let i = 0; i < count; i++) {
        const f = build(MODELS.fence, { seed: r.int(1, 1e7) }).root;
        const o = -line + step * (i + 0.5);
        const fx = e.along === 'x' ? e.x + o : e.x, fz = e.along === 'x' ? e.z : e.z + o;
        const ry = e.along === 'x' ? 0 : Math.PI / 2;
        // Local +x of the section runs along (cos ry, -sin ry): tilt it to the slope there.
        const ax = Math.cos(ry) * step / 2, az = -Math.sin(ry) * step / 2;
        const rise = this.height(fx + ax, fz + az) - this.height(fx - ax, fz - az);
        f.position.set(fx, this.height(fx, fz) - 0.03, fz);
        f.rotation.set(0, ry, Math.atan2(rise, step));
        f.scale.x = step / 2.05;
        g.add(f);
      }
      this.fences.set(ek, g);
      this.fenceGroup.add(g);
      if (animated) { g.scale.y = 0.01; this.rising.push({ g, t: 0 }); }
    }
  }

  /* ── queries ──────────────────────────────────────────────────────────── */
  blockAt(x, z) {
    const c = Math.floor(x / BLOCK + COLS / 2), r = Math.floor(z / BLOCK + ROWS / 2);
    return [c, r];
  }
  isOpen(x, z) { return this.open.has(key(...this.blockAt(x, z))); }
  /** Can Mo's centre be here? It must stay FENCE_INSET away from every closed block. */
  free(x, z) {
    const d = FENCE_INSET;
    return this.isOpen(x - d, z - d) && this.isOpen(x + d, z - d) && this.isOpen(x - d, z + d) && this.isOpen(x + d, z + d);
  }
  openFields() { const out = []; for (const k of this.open) out.push(this.fields.get(k)); return out; }

  /** Cut around (x, z) in every open block it touches. power/toughness sets how much of each
   *  patch goes: `strength` is the deck's power times the time it spends there (or a one-off
   *  amount for a spin). Returns { cells, golden, byGrass }. */
  cut(x, z, r, stripe, strength = Infinity) {
    const out = { cells: 0, golden: 0, byGrass: {} };
    for (const f of this.openFields()) {
      if (Math.abs(x - f.ox) > BLOCK / 2 + r || Math.abs(z - f.oz) > BLOCK / 2 + r) continue;
      const tough = f.grass.toughness ?? 1;
      const res = f.cut(x, z, r, stripe, tough <= 1 ? Infinity : strength / tough);
      if (!res.cells) continue;
      out.cells += res.cells; out.golden += res.golden;
      out.byGrass[f.grassId] = (out.byGrass[f.grassId] || 0) + res.cells - res.golden;
    }
    return out;
  }
  /** How hard the uncut grass under a deck of radius r pushes back, 0..1: the share of uncut
   *  patches, each weighted by how far its toughness is above Mo's cutting power. */
  resistance(x, z, r, power) {
    // Sample along the front edge of the deck: the grass Mo is pushing into, not what's behind.
    let sum = 0, n = 0;
    const h = this.headingHint || 0;
    for (let i = -3; i <= 3; i++) {
      const a = h + i * 0.3, px = x + Math.sin(a) * r * 1.2, pz = z + Math.cos(a) * r * 1.2;
      const f = this.fields.get(key(...this.blockAt(px, pz)));
      n++;
      if (!f || !this.open.has(f.key) || f.isCut(...f.cellAt(px, pz))) continue;
      sum += Math.max(0, 1 - power / (f.grass.toughness ?? 1));
    }
    return sum / n;
  }


  isCutAt(x, z) {
    const f = this.fields.get(key(...this.blockAt(x, z)));
    return !f || !this.open.has(f.key) || f.isCut(...f.cellAt(x, z));
  }
  nearestUncut(x, z) {
    let best = null, bestD = Infinity;
    for (const f of this.openFields()) {
      if (!f.remaining) continue;
      const p = f.nearestUncut(x, z);
      if (!p) continue;
      const d = (p[0] - x) ** 2 + (p[1] - z) ** 2;
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }
  randomUncut(rand, near, reach) {
    const here = this.fields.get(key(...this.blockAt(near[0], near[1])));
    if (here && this.open.has(here.key) && here.remaining) return here.randomUncut(rand, near, reach);
    return this.nearestUncut(near[0], near[1]);
  }
  /** How much of the open land is mowed, 0..1. */
  progress() {
    let total = 0, left = 0;
    for (const f of this.openFields()) { total += f.total; left += f.remaining; }
    return total ? 1 - left / total : 1;
  }
  /** Open blocks' bounding box, for the overhead camera. */
  bounds() {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const f of this.openFields()) { x0 = Math.min(x0, f.ox - BLOCK / 2); x1 = Math.max(x1, f.ox + BLOCK / 2); z0 = Math.min(z0, f.oz - BLOCK / 2); z1 = Math.max(z1, f.oz + BLOCK / 2); }
    return { x0, x1, z0, z1 };
  }
  biomeHere(x, z) { return biomeAt(...this.blockAt(x, z)); }

  /** Stations whose block is open (or all of them), with their pad and machine positions. */
  stations(all = false) {
    return stationPlaces().filter(st => all || this.open.has(key(...st.block)));
  }


  snapshots() { const out = {}; for (const k of this.open) out[k] = this.fields.get(k).snapshot(); return out; }

  setDensity(fraction) {
    for (const f of this.fields.values()) f.setDensity(fraction);
    this.carpet?.setVisible(fraction > 0.5);   // Low graphics drops the far grass
  }

  /** Per-frame grass detail for every block, from the camera's position. */
  updateLod(camera) { for (const f of this.fields.values()) f.lod(camera); this.carpet.lod(camera); }

  /** Drop the grass of blocks that are far away and hold nothing to keep (not open). */
  pruneFields(x, z) {
    const [nc, nr] = this.blockAt(x, z);
    for (const [k, f] of this.fields) {
      if (this.near(k) || COLS * ROWS <= 64) continue;
      if (Math.max(Math.abs(f.at[0] - nc), Math.abs(f.at[1] - nr)) <= 5) continue;
      this.scene.remove(f.group); f.dispose(); this.fields.delete(k);
    }
    this.carpet.setFull(this.fields.keys());
  }
  setPush(list) { for (const f of this.fields.values()) f.push.forEach((v, i) => { const p = list[i]; p ? v.set(p[0], p[1], p[2], 1) : v.set(0, 0, 0, 0); }); }

  /** Let grass grow in around Mo as it travels (checked a few times a second). */
  growNear(x, z) {
    const b = this.blockAt(x, z).join(',');
    if (b === this.lastNear) return;
    this.lastNear = b;
    const before = this.fields.size;
    this.pruneFields(x, z);
    this.syncFields({}, [x, z]);
    if (this.fields.size !== before) this.setDensity(this.density.fraction());
  }

  update(dt, t) {
    for (const f of this.fields.values()) {
      f.grow = Math.min(1, (f.grow ?? 1) + dt * 0.8);
      f.update(t, 1 - (1 - f.grow) ** 3);
    }
    for (const w of this.waters) w.material.uniforms.uTime.value = t;
    this.carpet.update(t);
    for (let i = this.fencesHeld ? -1 : this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i]; d.t += dt;
      d.g.position.y = -d.t * d.t * 3; d.g.scale.y = Math.max(0.01, 1 - d.t * 1.6);
      if (d.t > 0.7) { this.fenceGroup.remove(d.g); this.dying.splice(i, 1); }
    }
    for (let i = this.rising.length - 1; i >= 0; i--) {
      const u = this.rising[i]; u.t += dt;
      const k = Math.min(1, u.t / 0.5);
      u.g.scale.y = 1 + Math.sin(k * Math.PI) * 0.25 - (1 - k) * 0.99;
      if (k >= 1) { u.g.scale.y = 1; this.rising.splice(i, 1); }
    }
  }

  dispose() {
    for (const f of this.fields.values()) { this.scene.remove(f.group); f.dispose(); }
    this.scene.remove(this.group, this.fenceGroup);
    this.carpet.dispose();
  }
}

export { CELL };
