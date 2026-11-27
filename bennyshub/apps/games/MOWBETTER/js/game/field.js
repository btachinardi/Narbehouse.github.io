/** One block of lawn: which patches are cut, and how the grass looks.
 *
 * A block is a square grid of patches, CELL metres across, centred at (ox, oz) in the world.
 * Every method takes and returns world coordinates. A data texture holds each patch's
 * state (red: grass height, green: stripe direction, blue: golden). The ground shader paints
 * mowed stripes from it and the instanced blades read it in their vertex shader, so cutting
 * a patch is one texture write, however many blades stand on it. */
import * as THREE from 'three';
import { GRASS } from '../content/grass.js';

export const CELL = 0.2;
const GOLD = new THREE.Color('#ffd23f');

const BLADE_VERT = /* glsl */`
  uniform sampler2D uMask; uniform float uSize, uTime, uGrow, uHeight;
  uniform vec4 uPush[4];
  attribute vec4 aBlade;   // x, z, angle, height scale
  varying float vY; varying float vCut; varying float vGold; varying float vStripe; varying float vShade;
  void main() {
    vec2 uv = aBlade.xy / uSize + 0.5;
    vec4 m = texture2D(uMask, uv);
    float h = m.r;
    vCut = 1.0 - h; vGold = m.b; vStripe = m.g;
    // Alpha marks patches under ponds, rocks and pads: no blades there at all.
    float tall = mix(0.07, uHeight * aBlade.w, h) * uGrow * (1.0 - step(0.5, m.a));
    vec3 p = position;
    vY = p.y;
    float c = cos(aBlade.z), s = sin(aBlade.z);
    p.xz = mat2(c, -s, s, c) * p.xz;
    p.y *= tall;
    vec2 bend = vec2(sin(uTime * 1.6 + aBlade.x * 0.45 + aBlade.y * 0.3), cos(uTime * 1.3 + aBlade.y * 0.4)) * 0.09 * h;
    for (int i = 0; i < 4; i++) {
      vec2 d = aBlade.xy - uPush[i].xy;
      float k = max(0.0, 1.0 - length(d) / max(0.001, uPush[i].z));
      bend += normalize(d + 0.0001) * k * k * 0.35 * uPush[i].w;
    }
    p.xz += bend * vY * vY * tall * 2.2;
    p.xz += aBlade.xy;
    vShade = 0.82 + 0.18 * c;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }`;

const BLADE_FRAG = /* glsl */`
  uniform vec3 uBase, uTip, uLight, uDark, uGold; uniform float uGlow;
  varying float vY; varying float vCut; varying float vGold; varying float vStripe; varying float vShade;
  void main() {
    vec3 tip = mix(uTip, uGold, vGold);
    vec3 col = mix(uBase, tip, smoothstep(0.0, 1.0, vY));
    vec3 stub = mix(uDark, uLight, vStripe);
    col = mix(col, stub, smoothstep(0.4, 1.0, vCut));
    col *= vShade * (0.72 + 0.28 * vY);
    col += tip * vY * vY * (uGlow + vGold * 1.4) * (1.0 - vCut);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

const GROUND_VERT = /* glsl */`
  varying vec2 vWorld;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const GROUND_FRAG = /* glsl */`
  uniform sampler2D uMask; uniform float uSize; uniform vec2 uOrigin; uniform vec3 uUnder, uLight, uDark;
  varying vec2 vWorld;
  void main() {
    vec2 uv = clamp((vWorld - uOrigin) / uSize + 0.5, 0.0, 1.0);
    vec4 m = texture2D(uMask, uv);
    vec3 col = mix(mix(uDark, uLight, m.g), uUnder, m.r);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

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
   *  @param rand seeded rng; @param density blades per patch */
  constructor(grass, size, origin, rand, density) {
    this.grassId = grass;
    this.grass = GRASS[grass];
    this.size = size;
    this.ox = origin[0]; this.oz = origin[1];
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
    const g = this.grass;
    this.groundMat = new THREE.ShaderMaterial({
      vertexShader: GROUND_VERT, fragmentShader: GROUND_FRAG,
      uniforms: {
        uMask: { value: this.texture }, uSize: { value: this.size }, uOrigin: { value: new THREE.Vector2(this.ox, this.oz) },
        uUnder: { value: new THREE.Color(g.base).multiplyScalar(0.75) },
        uLight: { value: new THREE.Color(g.stripeLight) }, uDark: { value: new THREE.Color(g.stripeDark) },
      },
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(this.size, this.size), this.groundMat);
    ground.position.y = 0.01;
    ground.rotation.x = -Math.PI / 2;
    this.group.add(ground);
  }

  makeBlades(rand, density) {
    const n = this.n, half = this.size / 2, max = this.total * density;
    const blades = new Float32Array(max * 4);
    for (let i = 0; i < max; i++) {
      blades[i * 4] = rand.range(-half, half);
      blades[i * 4 + 1] = rand.range(-half, half);
      blades[i * 4 + 2] = rand.range(0, Math.PI * 2);
      blades[i * 4 + 3] = rand.range(0.65, 1.25);
    }
    const geo = bladeGeometry();
    geo.setAttribute('aBlade', new THREE.InstancedBufferAttribute(blades, 4));
    geo.instanceCount = max;
    this.maxBlades = max;
    const g = this.grass;
    this.bladeMat = new THREE.ShaderMaterial({
      vertexShader: BLADE_VERT, fragmentShader: BLADE_FRAG, side: THREE.DoubleSide,
      uniforms: {
        uMask: { value: this.texture }, uSize: { value: this.size }, uTime: { value: 0 }, uGrow: { value: 0 },
        uHeight: { value: g.height }, uPush: { value: this.push },
        uBase: { value: new THREE.Color(g.base) }, uTip: { value: new THREE.Color(g.tip) },
        uLight: { value: new THREE.Color(g.stripeLight) }, uDark: { value: new THREE.Color(g.stripeDark) },
        uGold: { value: GOLD }, uGlow: { value: g.glow },
      },
    });
    this.blades = new THREE.Mesh(geo, this.bladeMat);
    this.blades.frustumCulled = false;
    this.group.add(this.blades);
  }

  /** Thin the blades without rebuilding: they were placed in random order. */
  setDensity(fraction) { this.blades.geometry.instanceCount = Math.max(1, Math.floor(this.maxBlades * fraction)); }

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
