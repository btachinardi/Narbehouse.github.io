/** One block of lawn: which patches are cut, and how the grass looks.
 *
 * A block is a square grid of patches, CELL metres across, centred at (ox, oz) in the world.
 * Every method takes and returns world coordinates. A data texture holds each patch's
 * state (red: grass height, green: stripe direction, blue: golden, alpha: no grass here).
 * The ground shader paints mowed stripes from it and the instanced blades read it in their
 * vertex shader, so cutting a patch is one texture write, however many blades stand on it.
 * Colours come from the world's biome map (game/biomemap.js), so they blend across region
 * borders; heights and slope shading come from the terrain (game/terrain.js). */
import * as THREE from 'three';
import { GRASS } from '../content/grass.js';
import { BIOME_GLSL, biomeUniforms } from './biomemap.js';

export const CELL = 0.2;
/** Grass level of detail: full detail within LOD.x metres of the camera, thinning to LOD.z
 *  of the blades by LOD.y metres. */
export const LOD = new THREE.Vector3(14, 52, 0.12);
const GOLD = new THREE.Color('#ffd23f');
export const SUN = new THREE.Vector3(-12, 22, 10).normalize();
const MUD = new THREE.Color('#6b5a3a');

const BLADE_VERT = BIOME_GLSL + /* glsl */`
  uniform sampler2D uMask; uniform float uSize, uTime, uGrow, uHeight; uniform vec2 uOrigin;
  uniform vec4 uPush[4];
  uniform vec3 uLod;       // near (m), far (m), share of blades kept at far
  uniform float uBase;     // blades drawn at full detail (the quality setting's share)
  attribute vec4 aBlade;   // x, z (local), angle, height scale
  attribute vec2 aGround;  // ground height, slope light
  varying float vY; varying float vCut; varying float vGold; varying float vStripe; varying float vShade; varying float vGlow;
  varying vec3 vBase; varying vec3 vTip; varying vec3 vLight; varying vec3 vDark;
  void main() {
    vec2 uv = aBlade.xy / uSize + 0.5;
    vec4 m = texture2D(uMask, uv);
    float h = m.r;
    vCut = 1.0 - h; vGold = m.b; vStripe = m.g;
    vec2 world = aBlade.xy + uOrigin;
    vec4 tip = biomeAt(uBiomeTip, world);
    vTip = tip.rgb; vGlow = tip.a; vBase = biomeAt(uBiomeBase, world).rgb;
    vec4 light = biomeAt(uBiomeLight, world);
    vLight = light.rgb; vDark = biomeAt(uBiomeDark, world).rgb;
    // Where lawn meets plain ground the grass gets shorter along the same wobbling border (never
    // bare: every patch inside a block counts toward mowing it, so every patch shows).
    float lawn = mix(0.6, 1.0, smoothstep(0.25, 0.75, light.a));
    // Level of detail: further from the camera fewer blades are drawn, each one wider, so the
    // lawn stays covered. Blades are stored in random order, so dropping the highest
    // instance numbers thins the lawn evenly, and the CPU's instance count matches it.
    float dist = distance(cameraPosition.xz, world);
    float keep = mix(1.0, uLod.z, smoothstep(uLod.x, uLod.y, dist));
    // A wide band: a blade on its way out shrinks over several metres instead of popping, so a
    // moving camera never shows a hard edge where the lawn thins.
    float shown = 1.0 - smoothstep(keep * 0.7, keep, float(gl_InstanceID) / uBase);
    float widen = min(2.6, inversesqrt(max(keep, 0.05)));
    // Alpha marks patches under ponds, rocks and pads: no blades there at all.
    float tall = mix(0.07, uHeight * aBlade.w, h) * uGrow * (1.0 - step(0.5, m.a)) * lawn * shown;
    vec3 p = position;
    p.x *= widen;
    vY = p.y;
    float c = cos(aBlade.z), s = sin(aBlade.z);
    p.xz = mat2(c, -s, s, c) * p.xz;
    p.y *= tall;
    vec2 bend = vec2(sin(uTime * 1.6 + world.x * 0.45 + world.y * 0.3), cos(uTime * 1.3 + world.y * 0.4)) * 0.09 * h;
    for (int i = 0; i < 4; i++) {
      vec2 d = world - uPush[i].xy;
      float k = max(0.0, 1.0 - length(d) / max(0.001, uPush[i].z));
      bend += normalize(d + 0.0001) * k * k * 0.35 * uPush[i].w;
    }
    p.xz += bend * vY * vY * tall * 2.2;
    p.xz += aBlade.xy;
    p.y += aGround.x;
    vShade = (0.82 + 0.18 * c) * aGround.y;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    // Blades with nothing to show (bare patches, thinned out by distance) are dropped.
    if (tall < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;

const BLADE_FRAG = /* glsl */`
  uniform vec3 uGold; uniform float uGlow;
  varying float vY; varying float vCut; varying float vGold; varying float vStripe; varying float vShade; varying float vGlow;
  varying vec3 vBase; varying vec3 vTip; varying vec3 vLight; varying vec3 vDark;
  void main() {
    vec3 tip = mix(vTip, uGold, vGold);
    vec3 col = mix(vBase, tip, smoothstep(0.0, 1.0, vY));
    vec3 stub = mix(vDark, vLight, vStripe);
    col = mix(col, stub, smoothstep(0.4, 1.0, vCut));
    col *= vShade * (0.72 + 0.28 * vY);
    col += tip * vY * vY * (vGlow + vGold * 1.4) * (1.0 - vCut);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/** Shared by the lawn patches and the world's ground: slope light and pond mud. */
export const GROUND_LIGHT = /* glsl */`
  uniform vec3 uSun, uMud;
  vec3 groundLight(vec3 col, vec3 n, float wet) {
    col = mix(col, uMud, smoothstep(0.15, 0.6, wet));
    return col * (0.62 + 0.48 * max(dot(normalize(n), uSun), 0.0));
  }`;

const GROUND_VERT = /* glsl */`
  attribute float aWet;
  varying vec2 vWorld; varying vec3 vN; varying float vWet;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xz; vN = normal; vWet = aWet; gl_Position = projectionMatrix * viewMatrix * w; }`;

const GROUND_FRAG = BIOME_GLSL + GROUND_LIGHT + /* glsl */`
  uniform sampler2D uMask; uniform float uSize; uniform vec2 uOrigin;
  varying vec2 vWorld; varying vec3 vN; varying float vWet;
  void main() {
    vec2 uv = clamp((vWorld - uOrigin) / uSize + 0.5, 0.0, 1.0);
    vec4 m = texture2D(uMask, uv);
    vec3 under = biomeAt(uBiomeBase, vWorld).rgb * 0.75;
    vec3 col = mix(mix(biomeAt(uBiomeDark, vWorld).rgb, biomeAt(uBiomeLight, vWorld).rgb, m.g), under, m.r);
    // Patches under ponds and rocks have no grass: show the bare, wet bank instead of stripes.
    float bare = step(0.5, m.a);
    gl_FragColor = vec4(groundLight(col, vN, max(vWet, bare * 0.45)), 1.0);
    #include <colorspace_fragment>
  }`;

/** A ground mesh that follows the terrain: a grid of `size` metres, `segs` cells a side,
 *  centred at (cx, cz) in the world, with slope normals and a pond-wetness attribute. */
export function terrainGeometry(terrain, size, segs, cx = 0, cz = 0, lift = 0) {
  const g = new THREE.PlaneGeometry(size, size, segs, segs);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position, wet = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx, z = pos.getZ(i) + cz;
    pos.setY(i, terrain.height(x, z) + lift);
    wet[i] = terrain.wet(x, z);
  }
  g.setAttribute('aWet', new THREE.BufferAttribute(wet, 1));
  g.computeVertexNormals();
  return g;
}

export const groundUniforms = () => ({ uSun: { value: SUN }, uMud: { value: MUD } });

function bladeGeometry() {
  const g = new THREE.InstancedBufferGeometry();
  const w = 0.075;
  const pts = [[-w, 0], [w, 0], [-w * 0.8, 0.35], [w * 0.8, 0.35], [-w * 0.5, 0.7], [w * 0.5, 0.7], [0, 1]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, y]) => [x, y, 0]), 3));
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6]);
  return g;
}

export class Field {
  /** @param grass a key of GRASS; @param size metres; @param origin [x, z] of the centre;
   *  @param rand seeded rng; @param density blades per patch; @param terrain game/terrain.js */
  constructor(grass, size, origin, rand, density, terrain) {
    this.grassId = grass;
    this.grass = GRASS[grass];
    this.size = size;
    this.ox = origin[0]; this.oz = origin[1];
    this.terrain = terrain;
    this.n = Math.round(size / CELL);
    const n = this.n;
    this.data = new Uint8Array(n * n * 4);
    this.total = n * n;
    this.remaining = this.total;
    for (let i = 0; i < this.total; i++) this.data[i * 4] = 255;
    this.texture = new THREE.DataTexture(this.data, n, n, THREE.RGBAFormat);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    this.group = new THREE.Group();
    this.group.position.set(this.ox, 0, this.oz);
    this.push = Array.from({ length: 4 }, () => new THREE.Vector4());
    this.makeGround();
    this.makeBlades(rand, density);
  }

  makeGround() {
    this.groundMat = new THREE.ShaderMaterial({
      vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG,
      uniforms: {
        ...biomeUniforms(), ...groundUniforms(),
        uMask: { value: this.texture }, uSize: { value: this.size }, uOrigin: { value: new THREE.Vector2(this.ox, this.oz) },
      },
    });
    const geo = terrainGeometry(this.terrain, this.size, 40, this.ox, this.oz, 0.02);
    // Local to the block (the group sits at its centre); heights were sampled in world space.
    this.group.add(new THREE.Mesh(geo, this.groundMat));
  }

  makeBlades(rand, density) {
    const half = this.size / 2, max = this.total * density, t = this.terrain, nrm = [0, 1, 0];
    const blades = new Float32Array(max * 4), ground = new Float32Array(max * 2);
    for (let i = 0; i < max; i++) {
      const x = rand.range(-half, half), z = rand.range(-half, half);
      blades[i * 4] = x; blades[i * 4 + 1] = z;
      blades[i * 4 + 2] = rand.range(0, Math.PI * 2);
      blades[i * 4 + 3] = rand.range(0.65, 1.25);
      const wx = x + this.ox, wz = z + this.oz;
      ground[i * 2] = t.height(wx, wz);
      t.normal(wx, wz, nrm);
      ground[i * 2 + 1] = 0.72 + 0.4 * Math.max(0, nrm[0] * SUN.x + nrm[1] * SUN.y + nrm[2] * SUN.z);
    }
    const geo = bladeGeometry();
    geo.setAttribute('aBlade', new THREE.InstancedBufferAttribute(blades, 4));
    geo.setAttribute('aGround', new THREE.InstancedBufferAttribute(ground, 2));
    geo.instanceCount = max;
    this.maxBlades = max;
    this.bladeMat = new THREE.ShaderMaterial({
      vertexShader: BLADE_VERT, fragmentShader: BLADE_FRAG, side: THREE.DoubleSide,
      uniforms: {
        ...biomeUniforms(),
        uMask: { value: this.texture }, uSize: { value: this.size }, uTime: { value: 0 }, uGrow: { value: 0 },
        uOrigin: { value: new THREE.Vector2(this.ox, this.oz) },
        uHeight: { value: this.grass.height }, uPush: { value: this.push }, uGold: { value: GOLD },
        uLod: { value: LOD }, uBase: { value: max },
      },
    });
    // A bounding sphere around the block (instancing hides the real extent from three.js), so
    // blocks behind the camera are skipped.
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < max; i += 37) { lo = Math.min(lo, ground[i * 2]); hi = Math.max(hi, ground[i * 2]); }
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (lo + hi) / 2, 0), this.size * 0.75 + (hi - lo) / 2 + 1);
    this.blades = new THREE.Mesh(geo, this.bladeMat);
    this.blades.frustumCulled = true;
    this.density = 1;
    this.group.add(this.blades);
  }

  /** The quality setting's share of blades (Low draws fewer). */
  setDensity(fraction) { this.density = fraction; this.bladeMat.uniforms.uBase.value = Math.max(1, this.maxBlades * fraction); this.lod(null); }

  /** Draw only as many blades as the nearest point of this block needs, given the camera. */
  lod(camera) {
    let keep = 1;
    if (camera) {
      const h = this.size / 2, dx = Math.max(0, Math.abs(camera.position.x - this.ox) - h), dz = Math.max(0, Math.abs(camera.position.z - this.oz) - h);
      const d = Math.hypot(dx, dz), k = Math.min(1, Math.max(0, (d - LOD.x) / (LOD.y - LOD.x)));
      keep = 1 + (LOD.z - 1) * k * k * (3 - 2 * k);
    }
    this.blades.geometry.instanceCount = Math.max(1, Math.ceil(this.maxBlades * this.density * keep));
  }

  cellAt(x, z) {
    const half = this.size / 2;
    return [Math.floor((x - this.ox + half) / CELL), Math.floor((z - this.oz + half) / CELL)];
  }
  centerOf(i, j) { const half = this.size / 2; return [(i + 0.5) * CELL - half + this.ox, (j + 0.5) * CELL - half + this.oz]; }
  inside(i, j) { return i >= 0 && j >= 0 && i < this.n && j < this.n; }
  isCut(i, j) { return !this.inside(i, j) || this.data[(j * this.n + i) * 4] === 0; }
  contains(x, z) { const h = this.size / 2; return Math.abs(x - this.ox) <= h && Math.abs(z - this.oz) <= h; }

  /** Cut every patch within r of (x, z). stripe is 0 or 1, the direction of travel.
   *  damage: how much of a patch's height goes this time (1 or more cuts it outright).
   *  Returns how many patches were cut down completely, and how many of those were golden. */
  cut(x, z, r, stripe, damage = 1) {
    x -= this.ox; z -= this.oz;
    const n = this.n, d = this.data, half = this.size / 2;
    const i0 = Math.max(0, Math.floor((x - r + half) / CELL)), i1 = Math.min(n - 1, Math.floor((x + r + half) / CELL));
    const j0 = Math.max(0, Math.floor((z - r + half) / CELL)), j1 = Math.min(n - 1, Math.floor((z + r + half) / CELL));
    let cells = 0, golden = 0, touched = false;
    const r2 = r * r, bite = damage * 255;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const cx = (i + 0.5) * CELL - half - x, cz = (j + 0.5) * CELL - half - z;
      if (cx * cx + cz * cz > r2) continue;
      const k = (j * n + i) * 4;
      if (d[k] === 0) continue;
      d[k + 1] = stripe ? 255 : 0;
      if (d[k] > bite) { d[k] = Math.max(1, Math.floor(d[k] - bite)); touched = true; continue; }
      d[k] = 0;
      cells++;
      if (d[k + 2]) golden++;
    }
    if (cells) this.remaining -= cells;
    if (cells || touched) this.texture.needsUpdate = true;
    return { cells, golden };
  }

  /** Clear the grass under something that sits on the lawn (a station pad). Those patches
   *  no longer count toward mowing the lawn. */
  block(x, z, r) {
    const n = this.n, d = this.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [cx, cz] = this.centerOf(i, j);
      if ((cx - x) ** 2 + (cz - z) ** 2 > r * r) continue;
      const k = (j * n + i) * 4;
      if (d[k + 3]) continue;
      if (d[k]) this.remaining--;
      d[k] = 0; d[k + 2] = 0; d[k + 3] = 255;
      this.total--;
    }
    this.texture.needsUpdate = true;
  }

  /** The same for a rectangle in world metres (a station's stone floor). */
  blockRect(x0, z0, x1, z1) {
    const n = this.n, d = this.data;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [cx, cz] = this.centerOf(i, j);
      if (cx < x0 || cx > x1 || cz < z0 || cz > z1) continue;
      const k = (j * n + i) * 4;
      if (d[k + 3]) continue;
      if (d[k]) this.remaining--;
      d[k] = 0; d[k + 2] = 0; d[k + 3] = 255;
      this.total--;
    }
    this.texture.needsUpdate = true;
  }

  /** Turn a share of the uncut grass golden, in clumps. */
  sprinkleGolden(share, rand) {
    const n = this.n, d = this.data;
    const clumps = Math.ceil(this.remaining * share / 12);
    let added = 0;
    for (let c = 0; c < clumps; c++) {
      const ci = rand.int(1, n - 2), cj = rand.int(1, n - 2), rad = rand.range(1.2, 2.2);
      for (let j = Math.floor(cj - rad); j <= cj + rad; j++) for (let i = Math.floor(ci - rad); i <= ci + rad; i++) {
        if (i < 0 || j < 0 || i >= n || j >= n || (i - ci) ** 2 + (j - cj) ** 2 > rad * rad) continue;
        const k = (j * n + i) * 4;
        if (d[k] && !d[k + 2] && !d[k + 3]) { d[k + 2] = 255; added++; }
      }
    }
    this.texture.needsUpdate = true;
    return added;
  }

  /** The nearest uncut patch to (x, z), or null when the lawn is done. */
  nearestUncut(x, z) {
    const n = this.n, d = this.data, [ci, cj] = this.cellAt(x, z);
    for (let r = 0; r < n * 2; r++) {
      let best = null, bestD = Infinity;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= n || j >= n) continue;
        if (d[(j * n + i) * 4] === 0) continue;
        const dd = (i - ci) ** 2 + (j - cj) ** 2;
        if (dd < bestD) { bestD = dd; best = [i, j]; }
      }
      if (best) return this.centerOf(best[0], best[1]);
    }
    return null;
  }

  /** A random uncut patch, for wandering sheep. */
  randomUncut(rand, near, reach) {
    for (let t = 0; t < 24; t++) {
      const x = near ? near[0] + rand.range(-reach, reach) : this.ox + rand.range(-this.size / 2, this.size / 2);
      const z = near ? near[1] + rand.range(-reach, reach) : this.oz + rand.range(-this.size / 2, this.size / 2);
      const [i, j] = this.cellAt(x, z);
      if (!this.isCut(i, j)) return this.centerOf(i, j);
    }
    return this.nearestUncut(near ? near[0] : this.ox, near ? near[1] : this.oz);
  }

  /** A compact copy of the cut state for saving: one bit per patch, plus golden. */
  snapshot() {
    const cells = this.n * this.n, bits = new Uint8Array(Math.ceil(cells / 4));
    for (let i = 0; i < cells; i++) {
      const v = (this.data[i * 4] ? 0 : 1) | (this.data[i * 4 + 2] ? 2 : 0);
      bits[i >> 2] |= v << ((i & 3) * 2);
    }
    let s = '';
    for (let i = 0; i < bits.length; i++) s += String.fromCharCode(bits[i]);
    return btoa(s);
  }
  restore(text) {
    try {
      const raw = atob(text);
      this.remaining = 0;
      for (let i = 0; i < this.n * this.n; i++) {
        const v = (raw.charCodeAt(i >> 2) >> ((i & 3) * 2)) & 3;
        const k = i * 4;
        if (this.data[k + 3]) continue;
        this.data[k] = v & 1 ? 0 : 255;
        this.data[k + 1] = (i % this.n) % 2 ? 255 : 0;
        this.data[k + 2] = v & 2 ? 255 : 0;
        if (this.data[k]) this.remaining++;
      }
      this.texture.needsUpdate = true;
    } catch (e) { /* a bad save leaves the lawn uncut */ }
  }

  update(t, grow) {
    this.bladeMat.uniforms.uTime.value = t;
    this.bladeMat.uniforms.uGrow.value = grow;
  }

  dispose() {
    this.texture.dispose();
    this.blades.geometry.dispose(); this.bladeMat.dispose();
    this.group.children[0].geometry.dispose(); this.groundMat.dispose();
  }
}
