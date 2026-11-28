/** Far grass: a cheap carpet of grass tufts over every lawn block in the world, so land that
 *  has no full grass yet (too far from Mo to be worth it) still looks grown, not painted.
 *  The same mesh carries wild grass: shorter, sparser tufts in the ground's own colour on the
 *  plain land round the lawn and a band past the world's edge, so the lawn never ends on bare
 *  paint.
 *  One instanced mesh for the whole world. A tiny texture marks which blocks have full grass;
 *  the carpet hides itself there and fades in over a few metres at their edge. Its tufts
 *  stand a little shorter than full grass, so the hand-over is hard to spot. */
import * as THREE from 'three';
import { BIOME_GLSL, biomeUniforms } from './biomemap.js';
import { MAP, BLOCK, BIOMES } from '../content/world.js';
import { rng } from '../kit/noise.js';
import { SUN } from './field.js';
import { stationFloors, onFloor } from './terrain.js';

const COLS = MAP[0].length, ROWS = MAP.length;
const SPACING = 0.55, WILD_SPACING = 0.62, EDGE_BAND = 16, FRINGE = 3.5, CHUNK = 20, FAR = 120;

const VERT = BIOME_GLSL + /* glsl */`
  uniform sampler2D uFull; uniform vec2 uGrid; uniform float uBlock, uTime;
  attribute vec4 aTuft;     // x, z, angle, scale
  attribute vec2 aGround;   // height, slope light
  attribute float aWild;    // 0: lawn carpet; 1 or more: wild grass on plain ground, this much taller
  varying float vY; varying vec3 vBase; varying vec3 vTip; varying float vShade;
  void main() {
    vec2 world = aTuft.xy;
    vec2 cell = world / uBlock + uGrid * 0.5;
    // 1 where this block has full grass: there the carpet steps aside.
    float full = texture2D(uFull, cell / uGrid).r;
    vec2 f = fract(cell), edge = min(f, 1.0 - f);
    float nearEdge = smoothstep(0.0, 0.18, min(edge.x, edge.y));
    float show = 1.0 - full * nearEdge;
    vec4 lawnA = biomeAt(uBiomeLight, world);
    float lawn = smoothstep(0.25, 0.75, lawnA.a);
    float wild = step(0.5, aWild);
    show *= mix(lawn, 1.0, wild);     // wild tufts only grow outside lawn blocks (placed so)
    vBase = biomeAt(uBiomeBase, world).rgb; vTip = biomeAt(uBiomeTip, world).rgb;
    if (wild > 0.5) {
      vec3 g = biomeAt(uBiomeWild, world).rgb;
      float n = biomeNoise(world * 0.6);
      vBase = g * 0.62; vTip = mix(g * 1.18, g * vec3(1.25, 1.2, 0.85), n);
    }
    vec3 p = position;
    vY = p.y;
    float c = cos(aTuft.z), s = sin(aTuft.z);
    p.xz = mat2(c, -s, s, c) * p.xz;
    p *= aTuft.w;
    p.y *= mix(0.34, 0.3 * aWild, wild) * show;
    p.xz += vec2(sin(uTime * 1.3 + world.x * 0.4), cos(uTime * 1.1 + world.y * 0.3)) * 0.05 * vY;
    p.xz += world;
    p.y += aGround.x;
    vShade = aGround.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    if (show < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;

const FRAG = /* glsl */`
  varying float vY; varying vec3 vBase; varying vec3 vTip; varying float vShade;
  void main() {
    vec3 col = mix(vBase, vTip, smoothstep(0.0, 1.0, vY)) * vShade * (0.75 + 0.25 * vY);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/** A tuft: three wide blades fanned out, one mesh. */
function tuftGeometry() {
  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI, ca = Math.cos(a), sa = Math.sin(a), w = 0.17, lean = (k - 1) * 0.12, b = pos.length / 3;
    for (const [x, y] of [[-w, 0], [w, 0], [-w * 0.5, 0.6], [w * 0.5, 0.6], [lean, 1]]) pos.push(x * ca, y, x * sa + (y * lean));
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function createCarpet(scene, terrain, seed) {
  const r = rng(seed + 303), tufts = [], ground = [], wild = [], nrm = [0, 1, 0], floors = stationFloors();
  const add = (px, pz, scale, isWild, tall = 1) => {
    tufts.push(px, pz, r.range(0, Math.PI * 2), scale);
    terrain.normal(px, pz, nrm);
    ground.push(terrain.height(px, pz), 0.72 + 0.4 * Math.max(0, nrm[0] * SUN.x + nrm[1] * SUN.y + nrm[2] * SUN.z));
    wild.push(isWild ? tall : 0);
  };
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    if (!BIOMES[MAP[row][col]]) continue;
    const x0 = (col - COLS / 2) * BLOCK, z0 = (row - ROWS / 2) * BLOCK;
    for (let z = SPACING / 2; z < BLOCK; z += SPACING) for (let x = SPACING / 2; x < BLOCK; x += SPACING) {
      const px = x0 + x + r.range(-0.25, 0.25), pz = z0 + z + r.range(-0.25, 0.25);
      if (terrain.wet(px, pz) > 0.1 || onFloor(px, pz, floors, 0.2)) continue;
      add(px, pz, r.range(0.8, 1.25), false);
    }
  }
  // Wild grass: plain blocks (not under the house or barn) and a band past the edge, in clumps.
  const W = COLS * BLOCK / 2, H = ROWS * BLOCK / 2;
  const builtOn = [];
  /** Metres from (x, z) to the nearest lawn block. */
  const toLawn = (x, z) => {
    const c = Math.floor(x / BLOCK + COLS / 2), rr = Math.floor(z / BLOCK + ROWS / 2);
    let best = Infinity;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!BIOMES[(MAP[rr + dr] || '')[c + dc]]) continue;
      const x0 = (c + dc - COLS / 2) * BLOCK, z0 = (rr + dr - ROWS / 2) * BLOCK;
      best = Math.min(best, Math.hypot(Math.max(x0 - x, 0, x - x0 - BLOCK), Math.max(z0 - z, 0, z - z0 - BLOCK)));
    }
    return best;
  };
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) if ('HB'.includes(MAP[row][col])) builtOn.push([(col - COLS / 2 + 0.5) * BLOCK, (row - ROWS / 2 + 0.5) * BLOCK]);
  for (let z = -H - EDGE_BAND; z < H + EDGE_BAND; z += WILD_SPACING) for (let x = -W - EDGE_BAND; x < W + EDGE_BAND; x += WILD_SPACING) {
    const px = x + r.range(-0.3, 0.3), pz = z + r.range(-0.3, 0.3);
    const col = Math.floor(px / BLOCK + COLS / 2), row = Math.floor(pz / BLOCK + ROWS / 2);
    if (BIOMES[(MAP[row] || '')[col]]) continue;
    // Near the lawn the wild grass grows thick and tall, so the mown lawn's edge fades out
    // into it instead of stopping at a wall of blades.
    const fringe = 1 - Math.min(1, toLawn(px, pz) / FRINGE);
    if (terrain.wet(px, pz) > 0.05 || onFloor(px, pz, floors, 0.2)) continue;
    if (builtOn.some(([bx, bz]) => Math.abs(px - bx) < 4.2 && Math.abs(pz - bz) < 4.2)) continue;
    // Clumps: thick in some places, bare in others, so it reads as wild ground and not a lawn.
    const clump = Math.sin(px * 0.37 + Math.sin(pz * 0.23) * 2) * Math.cos(pz * 0.31 + Math.sin(px * 0.19) * 2);
    if (clump < -0.25 && fringe < 0.3 && r.chance(0.8)) continue;
    add(px, pz, r.range(0.55, 1.2) * (clump > 0.3 ? 1.15 : 1) * (1 + 0.3 * fringe), true, 1 + 1.6 * fringe * fringe);
    if (fringe > 0.35) add(px + r.range(-0.3, 0.3), pz + r.range(-0.3, 0.3), r.range(0.8, 1.2), true, 1 + 1.8 * fringe);
  }
  const full = new Uint8Array(COLS * ROWS * 4);
  const fullTex = new THREE.DataTexture(full, COLS, ROWS, THREE.RGBAFormat);
  fullTex.minFilter = fullTex.magFilter = THREE.NearestFilter;
  fullTex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    uniforms: { ...biomeUniforms(), uFull: { value: fullTex }, uGrid: { value: new THREE.Vector2(COLS, ROWS) },
      uBlock: { value: BLOCK }, uTime: { value: 0 } },
  });
  // Chunks of CHUNK metres, each its own mesh with a bounding sphere: the camera only draws
  // the ones in view, and none past FAR metres.
  const chunks = new Map(), base = tuftGeometry();
  for (let i = 0, n = tufts.length / 4; i < n; i++) {
    const k = Math.floor(tufts[i * 4] / CHUNK) + ',' + Math.floor(tufts[i * 4 + 1] / CHUNK);
    let c = chunks.get(k);
    if (!c) chunks.set(k, c = { t: [], g: [], w: [] });
    c.t.push(tufts[i * 4], tufts[i * 4 + 1], tufts[i * 4 + 2], tufts[i * 4 + 3]); c.g.push(ground[i * 2], ground[i * 2 + 1]); c.w.push(wild[i]);
  }
  const meshes = [];
  for (const [k, c] of chunks) {
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute('position', base.attributes.position);
    geo.setAttribute('aTuft', new THREE.InstancedBufferAttribute(new Float32Array(c.t), 4));
    geo.setAttribute('aGround', new THREE.InstancedBufferAttribute(new Float32Array(c.g), 2));
    geo.setAttribute('aWild', new THREE.InstancedBufferAttribute(new Float32Array(c.w), 1));
    geo.instanceCount = c.t.length / 4;
    const [cx, cz] = k.split(',').map(Number);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < c.g.length; i += 2) { lo = Math.min(lo, c.g[i]); hi = Math.max(hi, c.g[i]); }
    const center = new THREE.Vector3((cx + 0.5) * CHUNK, (lo + hi) / 2, (cz + 0.5) * CHUNK);
    geo.boundingSphere = new THREE.Sphere(center, CHUNK * 0.75 + (hi - lo) / 2 + 1);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = true;
    scene.add(mesh);
    meshes.push(mesh);
  }
  let visible = true;

  return {
    meshes,
    count: tufts.length / 4,
    /** Skip chunks far from the camera (they are tiny on screen and hidden by the haze of distance). */
    lod(camera) {
      for (const m of meshes) {
        const c = m.geometry.boundingSphere.center;
        m.visible = visible && Math.hypot(c.x - camera.position.x, c.z - camera.position.z) < FAR + CHUNK;
      }
    },
    /** Tell the carpet which blocks now have full grass (a set of 'c,r' keys). */
    setFull(keys) {
      full.fill(0);
      for (const k of keys) { const [c, rr] = k.split(',').map(Number); full[(rr * COLS + c) * 4] = 255; }
      fullTex.needsUpdate = true;
    },
    update(t) { mat.uniforms.uTime.value = t; },
    setVisible(on) { visible = on; for (const m of meshes) m.visible = on; },
    dispose() { for (const m of meshes) { scene.remove(m); m.geometry.dispose(); } base.dispose(); mat.dispose(); fullTex.dispose(); },
  };
}
