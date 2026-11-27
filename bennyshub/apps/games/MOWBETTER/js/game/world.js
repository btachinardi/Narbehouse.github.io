/** The world: one big map of blocks (content/world.js). Some lawn blocks are open, and a
 *  fence runs around all of them; mowing the open land unlocks the next block, and the
 *  fence between them pops away. Nobody is ever moved to another map.
 *
 *  Grass exists as a Field for every open block and every lawn block touching one, so the
 *  next land is visible, uncut, over the fence. Blocks further out are wild meadow ground. */
import * as THREE from 'three';
import { Field, CELL } from './field.js';
import { FENCE_INSET, blobShadow } from './actors.js';
import { build } from '../kit/build.js';
import { rng } from '../kit/noise.js';
import { MODELS } from '../content/models.js';
import { GRASS } from '../content/grass.js';
import { MAP, START, BIOMES, BLOCK, STATIONS, FEATURES } from '../content/world.js';

const COLS = MAP[0].length, ROWS = MAP.length;
const key = (c, r) => c + ',' + r;
const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

/** A round, gently shimmering water surface. */
function makeWater(radius, squash = 1) {
  const water = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float uTime; varying vec2 vP;
      void main(){ float w = sin(vP.x*1.3+uTime*1.2)*sin(vP.y*1.1-uTime)*0.5+0.5;
        vec3 c = mix(vec3(0.17,0.55,0.86), vec3(0.42,0.80,0.98), smoothstep(0.75,0.95,w));
        float edge = smoothstep(0.85,1.0,length(vP)/${radius.toFixed(2)});
        gl_FragColor = vec4(mix(c, vec3(0.75,0.93,1.0), edge),1.);
        #include <colorspace_fragment>
      }`,
  }));
  water.rotation.x = -Math.PI / 2;
  water.scale.set(1, squash, 1);
  return water;
}

export const blockCenter = (c, r) => [(c - (COLS - 1) / 2) * BLOCK, (r - (ROWS - 1) / 2) * BLOCK];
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
    this.makeGround();
    this.makeLandmarks();
    this.makeFeatures();
  }

  /** Ponds, rocks and animal homes inside lawn blocks (content/world.js FEATURES). */
  makeFeatures() {
    const r = rng(this.seed + 9);
    const add = (id, x, z, rot = 0) => {
      const obj = build(MODELS[id], { seed: r.int(1, 1e7) }).root;
      obj.position.set(x, 0, z); obj.rotation.y = rot;
      this.group.add(obj);
      return obj;
    };
    for (const f of FEATURES) {
      const [bx, bz] = blockCenter(...f.block), k = key(...f.block);
      if (f.kind === 'pond') {
        const x = bx + f.at[0], z = bz + f.at[1];
        const water = makeWater(f.radius);
        water.position.set(x, 0.05, z);
        this.group.add(water);
        this.waters.push(water);
        for (let i = 0; i < 3; i++) { const a = r.range(0, 6.3), d = r.range(0, f.radius * 0.6); add('lily', x + Math.cos(a) * d, z + Math.sin(a) * d).position.y = 0.08; }
        const n = Math.round(f.radius * 5);
        for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + r.range(-0.1, 0.1); const s = add('rock', x + Math.cos(a) * (f.radius + 0.15), z + Math.sin(a) * (f.radius + 0.15), r.range(0, 6)); s.scale.setScalar(0.45); }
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

  /** Still obstacles near a point, in open blocks only. */
  obstaclesNear(x, z, reach = 4) {
    return this.obstacles.filter(o => this.open.has(o.block) && Math.abs(o.x - x) < o.r + reach && Math.abs(o.z - z) < o.r + reach);
  }
  /** Is a point clear of ponds and rocks (with a margin)? Used to place batteries and land Mo. */
  clear(x, z, margin = 0.6) {
    return this.obstacles.every(o => Math.hypot(o.x - x, o.z - z) > o.r + margin);
  }

  /* ── building ─────────────────────────────────────────────────────────── */
  makeGround() {
    const base = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshBasicMaterial({ color: '#4c9a3a' }));
    base.rotation.x = -Math.PI / 2; base.position.y = -0.02;
    this.group.add(base);
    // Each block gets its own patch of wild ground in its biome colour, under any grass.
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const b = biomeAt(c, r), ch = MAP[r][c];
      const color = b ? GRASS[b.grass].wild : ch === 'P' ? '#3f9a35' : '#4a9b3c';
      const m = new THREE.Mesh(new THREE.PlaneGeometry(BLOCK, BLOCK), new THREE.MeshBasicMaterial({ color }));
      m.rotation.x = -Math.PI / 2;
      const [x, z] = blockCenter(c, r);
      m.position.set(x, 0, z);
      this.group.add(m);
    }
  }

  makeLandmarks() {
    const r = rng(this.seed + 5);
    const add = (id, x, z, rot = 0, params) => {
      const obj = build(MODELS[id], { seed: r.int(1, 1e7), params }).root;
      obj.position.set(x, 0, z); obj.rotation.y = rot;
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
        const s = blobShadow(1.3); s.position.set(tx, 0.015, tz); this.group.add(s);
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
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, d = Math.max(w, h) + r.range(22, 40);
      const hill = add('hill', Math.cos(a) * d, Math.sin(a) * d, r.range(0, 6), { color: r.pick(['#5fbf4a', '#4fae4a', '#7acb55']) });
      hill.scale.setScalar(r.range(1.4, 2.4));
    }
  }

  /** The pond fills every P block touching this one: water, lily pads and stones round it. */
  makePond(col, row, done, r, add) {
    const cells = [], todo = [[col, row]];
    while (todo.length) {
      const [c, rr] = todo.pop();
      if (done.has(key(c, rr)) || (MAP[rr] || '')[c] !== 'P') continue;
      done.add(key(c, rr)); cells.push([c, rr]);
      for (const [dc, dr] of Object.values(DIRS)) todo.push([c + dc, rr + dr]);
    }
    const xs = cells.map(([c, rr]) => blockCenter(c, rr));
    const cx = xs.reduce((a, p) => a + p[0], 0) / xs.length, cz = xs.reduce((a, p) => a + p[1], 0) / xs.length;
    const span = Math.sqrt(cells.length) * BLOCK;
    const water = new THREE.Mesh(new THREE.CircleGeometry(span * 0.42, 48), new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `uniform float uTime; varying vec2 vP;
        void main(){ float w = sin(vP.x*1.3+uTime*1.2)*sin(vP.y*1.1-uTime)*0.5+0.5;
          vec3 c = mix(vec3(0.17,0.55,0.86), vec3(0.42,0.80,0.98), smoothstep(0.75,0.95,w));
          float edge = smoothstep(0.85,1.0,length(vP)/${(span * 0.42).toFixed(2)});
          gl_FragColor = vec4(mix(c, vec3(0.75,0.93,1.0), edge),1.);
          #include <colorspace_fragment>
        }`,
    }));
    water.rotation.x = -Math.PI / 2; water.position.set(cx, 0.03, cz);
    water.scale.set(1, 0.8, 1);
    this.water = water;
    this.group.add(water);
    for (let i = 0; i < 9; i++) { const a = r.range(0, 6.3), d = r.range(0, span * 0.3); add('lily', cx + Math.cos(a) * d, cz + Math.sin(a) * d * 0.8).position.y = 0.06; }
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.28, d = span * 0.44; add('rock', cx + Math.cos(a) * d, cz + Math.sin(a) * d * 0.82, r.range(0, 6)); }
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

  /** Every lawn block has grass, so the whole world reads as overgrown from the first
   *  flyover. Blocks away from the open land grow sparser, which keeps the blade count down. */
  syncFields(snapshots) {
    const want = new Set();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (biomeAt(c, r)) want.add(key(c, r));
    for (const k of want) {
      if (this.fields.has(k)) continue;
      const [c, r] = k.split(',').map(Number);
      const f = new Field(biomeAt(c, r).grass, BLOCK, blockCenter(c, r), rng(this.seed + c * 131 + r * 977), this.density.max);

      f.grow = this.open.size <= 1 ? 0 : 1;
      if (snapshots[k]) { f.restore(snapshots[k]); f.grow = 1; }
      f.key = k; f.at = [c, r];
      for (const s of this.stations(true)) if (key(...s.block) === k) f.block(s.pad[0], s.pad[1], 1.25);
      for (const o of this.obstacles) if (o.block === k) f.block(o.x, o.z, o.r + 0.1);
      this.fields.set(k, f);
      this.scene.add(f.group);
    }
    this.setDensity(this.density.fraction());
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
        f.position.set(e.along === 'x' ? e.x + o : e.x, 0, e.along === 'x' ? e.z : e.z + o);
        f.rotation.y = e.along === 'x' ? 0 : Math.PI / 2;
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
    return STATIONS.filter(s => all || this.open.has(key(...s.block))).map(s => {
      const [x, z] = blockCenter(...s.block), [dx, dz] = DIRS[s.side];
      const half = BLOCK / 2, inset = 1.5, along = s.along * (half - 2);
      const padX = x + dx * (half - inset) + (dz ? along : 0), padZ = z + dz * (half - inset) + (dx ? along : 0);
      const mX = x + dx * (half + 1.6) + (dz ? along : 0), mZ = z + dz * (half + 1.6) + (dx ? along : 0);
      return { ...s, id: s.kind + ':' + s.block.join(','), pad: [padX, padZ], machine: [mX, mZ] };
    });
  }

  snapshots() { const out = {}; for (const k of this.open) out[k] = this.fields.get(k).snapshot(); return out; }

  setDensity(fraction) { for (const f of this.fields.values()) f.setDensity(fraction * (this.near(f.key) ? 1 : 0.3)); }
  setPush(list) { for (const f of this.fields.values()) f.push.forEach((v, i) => { const p = list[i]; p ? v.set(p[0], p[1], p[2], 1) : v.set(0, 0, 0, 0); }); }

  update(dt, t) {
    for (const f of this.fields.values()) {
      f.grow = Math.min(1, (f.grow ?? 1) + dt * 0.8);
      f.update(t, 1 - (1 - f.grow) ** 3);
    }
    if (this.water) this.water.material.uniforms.uTime.value = t;
    for (const w of this.waters) w.material.uniforms.uTime.value = t;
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
  }
}

export { CELL };
