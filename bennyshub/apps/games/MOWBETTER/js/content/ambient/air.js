/** The air: a slow wind that carries leaves and petals, soft cloud shadows sliding over the
 *  land, the odd gust that swirls grass bits and dust past, and now and then a light sunny
 *  shower that ends in a rainbow. See docs/AMBIENT.md.
 *
 *  Draw calls: leaves and gust bits share one instanced mesh, cloud shadows are one draped
 *  sheet, splashes and dust puffs share one instanced sprite mesh; rain streaks and the
 *  rainbow add one each while a shower is on. Calm motion: fewer, slower leaves, slow
 *  shadows, no gusts, no showers. Low quality: nothing is drawn.
 *
 *  For tests, create sets `window.__air`:
 *    __air.shower(seconds)  start a shower now (default 40 s); the rainbow follows it
 *    __air.rainbow()        show the rainbow now
 *    __air.gust()           send a gust past Mo now
 *    __air.state()          { shower, rainbow, gust } as numbers from 0 to 1 */

const LEAF_COLORS = ['#f0a53a', '#f6cf4f', '#e0703f', '#93c95a', '#c2dd5e'];
const PETAL_COLORS = ['#ffd1e3', '#ffffff', '#f7a8cb', '#e6d4ff', '#fff2a8'];
const BIT_COLORS = ['#7fc94f', '#a6e05a', '#5fae3f', '#c9e88a'];
const LEAVES = { high: 72, standard: 44 };
const BITS = 40, PUFFS = 12, SPLASHES = 64;
const RAIN = { high: 1100, standard: 650 };
const RAIN_BOX = 26, RAIN_TALL = 12;
const SHADOW_SIZE = 84, SHADOW_SEGS = 42, SHADOW_SNAP = 6;

export default {
  name: 'air',
  create(ctx) {
    const { THREE } = ctx;
    const rand = ctx.rng(4242);
    const T = makeTemps(THREE);
    const wind = makeWind();
    const leaves = makeLeaves(ctx, rand, T);
    const shadows = makeCloudShadows(ctx);
    const sprites = makeSprites(ctx);
    const rain = makeRain(ctx, rand);
    const rainbow = makeRainbow(ctx);
    const weather = makeWeather(ctx, rand, sprites, rain, rainbow);
    const gusts = makeGusts(ctx, rand, leaves, sprites);
    const focus = { x: 0, z: 0, y: 0, dx: 0, dz: 1, reach: 10 };

    window.__air = {
      shower: (s = 40) => weather.startShower(s),
      rainbow: () => weather.startRainbow(),
      gust: () => gusts.start(focus),
      state: () => ({ shower: weather.showerLevel(), rainbow: rainbow.level(), gust: gusts.level() }),
    };

    let clock = 0;
    return {
      update(dt, t, view) {
        dt = Math.min(dt, 0.1);
        clock += dt;
        const q = ctx.quality(), calm = ctx.calm();
        const off = q === 'low';
        leaves.mesh.visible = !off; shadows.mesh.visible = !off;
        if (off) { sprites.clear(); rain.mesh.visible = false; rainbow.mesh.visible = false; return; }
        findFocus(ctx, view, focus);
        wind.update(dt, clock, calm);
        sprites.begin();
        leaves.update(dt, clock, focus, wind, calm, q);
        gusts.update(dt, clock, focus, wind, calm);
        shadows.update(dt, focus, wind, calm);
        weather.update(dt, clock, focus, wind, calm, q);
        sprites.end();
      },
      dispose() {
        for (const part of [leaves, shadows, sprites, rain, rainbow]) part.dispose();
        if (window.__air) delete window.__air;
      },
    };
  },
};

/* ── shared helpers ─────────────────────────────────────────────────────── */

function makeTemps(THREE) {
  return { obj: new THREE.Object3D(), col: new THREE.Color() };
}

/** The point the player is looking at: a little ahead of Mo, away from the camera. */
function findFocus(ctx, view, out) {
  const [mx, mz] = view.mo;
  let dx = mx - view.cam.x, dz = mz - view.cam.z;
  const d = Math.hypot(dx, dz) || 1;
  dx /= d; dz /= d;
  out.x = mx + dx * 3; out.z = mz + dz * 3; out.dx = dx; out.dz = dz;
  out.y = ctx.height(out.x, out.z);
  out.reach = Math.hypot(view.cam.x - out.x, view.cam.y - out.y, view.cam.z - out.z);
}

/** A texture drawn once on a canvas. */
function canvasTexture(THREE, w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ── wind ───────────────────────────────────────────────────────────────── */

/** One slow wind for everything: a direction that wanders and a speed that breathes. */
function makeWind() {
  const w = { x: 1, z: 0, speed: 1, angle: 0.6 };
  w.update = (dt, t, calm) => {
    w.angle = 0.6 + Math.sin(t * 0.011) * 0.7 + Math.sin(t * 0.037) * 0.25;
    w.x = Math.sin(w.angle); w.z = Math.cos(w.angle);
    w.speed = (1.1 + Math.sin(t * 0.05) * 0.35) * (calm ? 0.45 : 1);
  };
  return w;
}

/* ── leaves, petals and gust bits: one instanced mesh ───────────────────── */

function leafGeometry(THREE) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(0.42, -0.25, 0.36, 0.25, 0, 0.5);
  s.bezierCurveTo(-0.36, 0.25, -0.42, -0.25, 0, -0.5);
  return new THREE.ShapeGeometry(s, 5);
}

function makeLeaves(ctx, rand, T) {
  const { THREE } = ctx;
  const max = LEAVES.high, total = max + BITS;
  const mat = ctx.makeToonMaterial({}, '#ffffff');
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.InstancedMesh(leafGeometry(THREE), mat, total);
  mesh.name = 'air-leaves';
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  ctx.scene.add(mesh);

  // One record per leaf, kept in flat arrays so nothing is allocated while flying.
  const L = {
    x: new Float32Array(max), y: new Float32Array(max), z: new Float32Array(max), ground: new Float32Array(max),
    age: new Float32Array(max), life: new Float32Array(max), ph: new Float32Array(max),
    rx: new Float32Array(max), ry: new Float32Array(max), rz: new Float32Array(max),
    sx: new Float32Array(max), sy: new Float32Array(max), size: new Float32Array(max), petal: new Uint8Array(max),
  };
  for (let i = 0; i < max; i++) {
    L.petal[i] = rand() < 0.45 ? 1 : 0;
    L.ph[i] = rand() * 100;
    L.sx[i] = rand.range(1.5, 4) * (rand() < 0.5 ? -1 : 1); L.sy[i] = rand.range(1, 3);
    L.size[i] = L.petal[i] ? rand.range(0.2, 0.28) : rand.range(0.3, 0.42);
    const pal = L.petal[i] ? PETAL_COLORS : LEAF_COLORS;
    mesh.setColorAt(i, T.col.set(pal[i % pal.length]));
    L.age[i] = L.life[i] = 0; // respawn on the first frame
  }
  for (let i = 0; i < BITS; i++) mesh.setColorAt(max + i, T.col.set(BIT_COLORS[i % BIT_COLORS.length]));
  mesh.instanceColor.needsUpdate = true;

  let frame = 0, started = false;
  function spawn(i, f, scatter) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 13;
    L.x[i] = f.x + Math.cos(a) * r; L.z[i] = f.z + Math.sin(a) * r;
    L.ground[i] = ctx.height(L.x[i], L.z[i]);
    L.y[i] = L.ground[i] + rand.range(0.8, 3.8);
    L.life[i] = rand.range(9, 18);
    L.age[i] = scatter ? rand() * L.life[i] * 0.7 : 0;
  }

  /** Write one tumbling leaf-shaped instance. */
  function put(n, x, y, z, rx, ry, rz, sx, sy) {
    const o = T.obj;
    o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(Math.max(1e-4, sx), Math.max(1e-4, sy), 1);
    o.updateMatrix();
    mesh.setMatrixAt(n, o.matrix);
  }

  const hide = n => put(n, 0, -999, 0, 0, 0, 0, 0, 0);
  for (let i = 0; i < total; i++) hide(i);
  mesh.count = total;
  let shownBefore = max, bitsOn = false;
  return {
    mesh,
    update(dt, t, f, wind, calm, q) {
      frame++;
      const shown = Math.round(LEAVES[q] * (calm ? 0.5 : 1));
      const spin = calm ? 0.4 : 1, push = wind.speed;
      for (let i = 0; i < shown; i++) {
        if (!started || L.age[i] >= L.life[i]) spawn(i, f, !started);
        L.age[i] += dt;
        const ph = L.ph[i], petal = L.petal[i];
        const carry = push * (petal ? 1.15 : 0.9);
        const side = Math.sin(t * 0.9 + ph) * 0.5;
        L.x[i] += (wind.x * carry + wind.z * side) * dt;
        L.z[i] += (wind.z * carry - wind.x * side) * dt;
        L.y[i] += (-0.22 + Math.sin(t * 1.7 + ph) * 0.3) * dt * (calm ? 0.6 : 1);
        L.rx[i] += L.sx[i] * spin * dt; L.ry[i] += L.sy[i] * spin * dt; L.rz[i] += L.sy[i] * 0.5 * spin * dt;
        if ((frame + i) % 20 === 0) L.ground[i] = ctx.height(L.x[i], L.z[i]);
        const above = L.y[i] - L.ground[i], dx = L.x[i] - f.x, dz = L.z[i] - f.z;
        if (above < 0.15 || dx * dx + dz * dz > 17 * 17) L.age[i] = L.life[i];
        // Fade in and out by size, and shrink before touching the ground, so no leaf ever
        // lies on the lawn looking like something to pick up.
        const k = Math.max(0, Math.min(1, L.age[i] * 1.5, (L.life[i] - L.age[i]) * 1.2, (above - 0.15) * 2.5));
        const s = L.size[i] * k;
        put(i, L.x[i], L.y[i], L.z[i], L.rx[i], L.ry[i], L.rz[i], s * (petal ? 0.9 : 0.62), s);
      }
      for (let i = shown; i < shownBefore; i++) hide(i);
      shownBefore = shown;
      started = true;
      mesh.instanceMatrix.needsUpdate = true;
    },
    /** Gust bits live in the slots after the leaves. */
    setBit(i, x, y, z, rx, ry, s) { put(max + i, x, y, z, rx, ry, 0, s, s * 0.45); bitsOn = true; },
    hideBits() { if (!bitsOn) return; for (let i = 0; i < BITS; i++) hide(max + i); bitsOn = false; mesh.instanceMatrix.needsUpdate = true; },
    dispose() { ctx.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); },
  };
}

/* ── splashes and dust puffs: one instanced sprite mesh ─────────────────── */

const SPRITE_VERT = /* glsl */`
  attribute vec3 aPos; attribute vec4 aData; attribute vec3 aColor;   // data: size, alpha, cell, lift
  varying vec2 vUv; varying float vAlpha; varying vec3 vColor;
  void main() {
    vUv = vec2((uv.x + aData.z) * 0.5, uv.y);
    vAlpha = aData.y; vColor = aColor;
    vec4 mv = viewMatrix * vec4(aPos, 1.0);
    mv.xy += vec2(position.x, position.y + aData.w) * aData.x;
    gl_Position = projectionMatrix * mv;
    if (aData.y <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const SPRITE_FRAG = /* glsl */`
  uniform sampler2D uMap;
  varying vec2 vUv; varying float vAlpha; varying vec3 vColor;
  void main() {
    vec4 tex = texture2D(uMap, vUv);
    gl_FragColor = vec4(vColor * tex.rgb, tex.a * vAlpha);
    #include <colorspace_fragment>
  }`;

/** Two cells: a cartoon splash crown (left) and a soft puff (right). */
function spriteAtlas(THREE) {
  return canvasTexture(THREE, 128, 64, g => {
    g.strokeStyle = 'rgba(255,255,255,0.95)'; g.fillStyle = 'rgba(255,255,255,0.95)';
    g.lineWidth = 4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(14, 44); g.quadraticCurveTo(32, 58, 50, 44); g.stroke();
    g.beginPath(); g.moveTo(20, 40); g.lineTo(15, 26); g.moveTo(32, 40); g.lineTo(32, 22); g.moveTo(44, 40); g.lineTo(49, 26); g.stroke();
    for (const [x, y] of [[13, 18], [32, 13], [51, 18]]) { g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill(); }
    const grd = g.createRadialGradient(96, 32, 2, 96, 32, 30);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.45)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(64, 0, 64, 64);
  });
}

function makeSprites(ctx) {
  const { THREE } = ctx;
  const max = SPLASHES + PUFFS;
  const geo = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  geo.index = quad.index; geo.attributes.position = quad.attributes.position; geo.attributes.uv = quad.attributes.uv;
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const data = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const color = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aPos', pos); geo.setAttribute('aData', data); geo.setAttribute('aColor', color);
  geo.instanceCount = 0;
  const map = spriteAtlas(THREE);
  const mat = new THREE.ShaderMaterial({ vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG, uniforms: { uMap: { value: map } }, transparent: true, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 4; mesh.visible = false; mesh.name = 'air-sprites';
  ctx.scene.add(mesh);
  let n = 0;
  return {
    mesh,
    begin() { n = 0; },
    /** cell 0: splash (anchored at its foot), 1: puff (centred). */
    add(x, y, z, size, alpha, cell, r, g, b) {
      if (n >= max) return;
      pos.setXYZ(n, x, y, z); data.setXYZW(n, size, alpha, cell, cell === 0 ? 0.5 : 0); color.setXYZ(n, r, g, b);
      n++;
    },
    end() {
      geo.instanceCount = n; mesh.visible = n > 0;
      if (n) { pos.needsUpdate = true; data.needsUpdate = true; color.needsUpdate = true; }
    },
    clear() { n = 0; geo.instanceCount = 0; mesh.visible = false; },
    dispose() { ctx.scene.remove(mesh); geo.dispose(); quad.dispose(); mat.dispose(); map.dispose(); },
  };
}

/* ── gusts ──────────────────────────────────────────────────────────────── */

/** A soft swirl that drifts across the view now and then: grass bits spiralling up, a few
 *  dust puffs at its foot. Never in calm motion. */
function makeGusts(ctx, rand, leaves, sprites) {
  const g = { on: false, age: 0, dur: 6, x: 0, z: 0, dx: 1, dz: 0, next: rand.range(25, 45) };
  const bitA = new Float32Array(BITS), bitR = new Float32Array(BITS), bitH = new Float32Array(BITS), bitS = new Float32Array(BITS);
  const puffA = new Float32Array(PUFFS), puffR = new Float32Array(PUFFS), puffS = new Float32Array(PUFFS);
  for (let i = 0; i < BITS; i++) { bitA[i] = rand() * 6.3; bitR[i] = rand.range(0.3, 1.5); bitH[i] = rand.range(0.1, 2.2); bitS[i] = rand.range(0.16, 0.24); }
  for (let i = 0; i < PUFFS; i++) { puffA[i] = rand() * 6.3; puffR[i] = rand.range(0.2, 1.2); puffS[i] = rand.range(0.7, 1.2); }
  const env = () => (g.on ? Math.sin(Math.PI * Math.min(1, g.age / g.dur)) : 0);

  function start(f) {
    // Cross the view from one side to the other, a few metres beyond Mo.
    g.on = true; g.age = 0; g.dur = rand.range(5.5, 7.5);
    const s = rand() < 0.5 ? -1 : 1, ahead = rand.range(1.5, 4);
    g.dx = -f.dz * s; g.dz = f.dx * s;
    g.x = f.x + f.dx * ahead - g.dx * 9; g.z = f.z + f.dz * ahead - g.dz * 9;
  }
  return {
    start, level: env,
    update(dt, t, f, wind, calm) {
      if (!g.on) {
        leaves.hideBits();
        if (calm) return;
        if ((g.next -= dt) <= 0) { start(f); g.next = rand.range(25, 55); }
        return;
      }
      g.age += dt;
      if (g.age >= g.dur) { g.on = false; leaves.hideBits(); return; }
      g.x += g.dx * 2.8 * dt; g.z += g.dz * 2.8 * dt;
      const e = env(), ground = ctx.height(g.x, g.z), spin = t * 2.6;
      for (let i = 0; i < BITS; i++) {
        const a = bitA[i] + spin * (1.2 - bitH[i] * 0.2), r = bitR[i] * (0.5 + e * 0.7);
        const y = ground + 0.15 + bitH[i] * e;
        leaves.setBit(i, g.x + Math.cos(a) * r, y, g.z + Math.sin(a) * r, a * 3, a * 2, bitS[i] * Math.min(1, e * 2.5));
      }
      for (let i = 0; i < PUFFS; i++) {
        const a = puffA[i] + spin * 0.6, r = puffR[i] * (0.6 + e);
        sprites.add(g.x + Math.cos(a) * r, ground + 0.35 + (i % 3) * 0.2, g.z + Math.sin(a) * r, puffS[i] * (0.7 + e * 0.5), 0.26 * e, 1, 0.95, 0.9, 0.78);
      }
    },
  };
}

/* ── cloud shadows: one sheet draped over the land near the camera ──────── */

const SHADOW_VERT = /* glsl */`
  varying vec2 vWorld;
  void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const SHADOW_FRAG = /* glsl */`
  uniform vec2 uOffset, uFocus; uniform float uStrength; uniform vec3 uColor;
  varying vec2 vWorld;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  void main() {
    vec2 p = (vWorld - uOffset) * 0.06;
    float n = noise(p) * 0.6 + noise(p * 2.1 + 7.3) * 0.28 + noise(p * 4.3 + 2.1) * 0.12;
    float cloud = smoothstep(0.46, 0.64, n);
    float fade = 1.0 - smoothstep(24.0, 38.0, distance(vWorld, uFocus));
    gl_FragColor = vec4(uColor, cloud * fade * uStrength);
    #include <colorspace_fragment>
  }`;

function makeCloudShadows(ctx) {
  const { THREE } = ctx;
  const geo = new THREE.PlaneGeometry(SHADOW_SIZE, SHADOW_SIZE, SHADOW_SEGS, SHADOW_SEGS);
  geo.rotateX(-Math.PI / 2);
  const base = Float32Array.from(geo.attributes.position.array);
  const mat = new THREE.ShaderMaterial({
    vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, transparent: true, depthWrite: false,
    uniforms: { uOffset: { value: new THREE.Vector2() }, uFocus: { value: new THREE.Vector2() }, uStrength: { value: 0.23 }, uColor: { value: new THREE.Color('#1e2d55') } },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.name = 'air-shadows';
  ctx.scene.add(mesh);
  let cx = NaN, cz = NaN;

  /** Lay the sheet on the ground around (x, z). On lawn it floats among the blades, so the
   *  grass darkens too (under Mo's wheels only); elsewhere it hugs the ground. */
  function drape(x, z) {
    cx = x; cz = z;
    mesh.position.set(x, 0, z);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const wx = base[i * 3] + x, wz = base[i * 3 + 2] + z;
      p.setY(i, ctx.height(wx, wz) + (ctx.lawnAt(wx, wz) ? 0.3 : 0.06));
    }
    p.needsUpdate = true;
  }
  return {
    mesh,
    update(dt, f, wind, calm) {
      const sx = Math.round(f.x / SHADOW_SNAP) * SHADOW_SNAP, sz = Math.round(f.z / SHADOW_SNAP) * SHADOW_SNAP;
      if (sx !== cx || sz !== cz) drape(sx, sz);
      const drift = (calm ? 0.35 : 1.4) * dt;
      mat.uniforms.uOffset.value.x += wind.x * drift; mat.uniforms.uOffset.value.y += wind.z * drift;
      mat.uniforms.uFocus.value.set(f.x, f.z);
    },
    dispose() { ctx.scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}

/* ── rain streaks: animated on the GPU, one call ────────────────────────── */

const RAIN_VERT = /* glsl */`
  uniform float uTime, uAmount, uBox, uTall, uSpeed; uniform vec3 uCenter; uniform vec2 uWind;
  attribute vec4 aDrop;    // x, z in the box, fall phase, threshold (shown when below uAmount)
  varying float vAlpha; varying float vSide;
  void main() {
    float fall = uSpeed * (0.85 + 0.3 * fract(aDrop.w * 7.31));
    float y = mod(aDrop.z * uTall - uTime * fall, uTall);
    vec2 lo = uCenter.xz - uBox * 0.5;
    vec2 xz = lo + mod(aDrop.xy - lo, uBox);
    vec3 head = vec3(xz.x, uCenter.y + y, xz.y) - vec3(uWind.x, 0.0, uWind.y) * (y / fall);
    vec3 dir = normalize(vec3(uWind.x, -fall, uWind.y));
    vec3 side = normalize(cross(dir, cameraPosition - head));
    vec3 p = head - dir * 0.9 * position.y + side * 0.028 * position.x;
    vec2 d = abs(xz - uCenter.xz) / (uBox * 0.5);
    float edge = 1.0 - smoothstep(0.6, 1.0, max(d.x, d.y));
    float shown = step(aDrop.w, uAmount);
    float near = smoothstep(2.5, 5.0, distance(head, cameraPosition));
    vAlpha = shown * edge * near * (1.0 - position.y) * smoothstep(0.0, 1.5, y);
    vSide = position.x;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    if (shown < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const RAIN_FRAG = /* glsl */`
  varying float vAlpha; varying float vSide;
  void main() {
    float a = vAlpha * (1.0 - abs(vSide) * 1.6) * 0.55;
    gl_FragColor = vec4(0.88, 0.95, 1.0, a);
    #include <colorspace_fragment>
  }`;

function makeRain(ctx, rand) {
  const { THREE } = ctx;
  const max = RAIN.high;
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
  geo.setIndex([0, 1, 2, 1, 3, 2]);
  const drops = new Float32Array(max * 4);
  for (let i = 0; i < max; i++) { drops[i * 4] = rand() * RAIN_BOX; drops[i * 4 + 1] = rand() * RAIN_BOX; drops[i * 4 + 2] = rand(); drops[i * 4 + 3] = i / max; }
  geo.setAttribute('aDrop', new THREE.InstancedBufferAttribute(drops, 4));
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uAmount: { value: 0 }, uBox: { value: RAIN_BOX }, uTall: { value: RAIN_TALL }, uSpeed: { value: 13 },
      uCenter: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2() },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.visible = false; mesh.name = 'air-rain';
  ctx.scene.add(mesh);
  return {
    mesh,
    /** amount 0..1 of the drops in quality q's budget. */
    update(t, f, wind, amount, q) {
      const n = RAIN[q] || 0;
      mesh.visible = amount > 0.001 && n > 0;
      if (!mesh.visible) return;
      geo.instanceCount = n;
      const u = mat.uniforms;
      u.uTime.value = t; u.uAmount.value = amount; u.uCenter.value.set(f.x, f.y - 3, f.z);
      u.uWind.value.set(wind.x * wind.speed * 1.6, wind.z * wind.speed * 1.6);
    },
    dispose() { ctx.scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}

/* ── rainbow ────────────────────────────────────────────────────────────── */

const BOW_VERT = /* glsl */`
  uniform float uDepth;
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    // Depth-test as if uDepth metres away: in front of the far field, behind Mo and anything near.
    gl_Position.z = (projectionMatrix[2][2] * -uDepth + projectionMatrix[3][2]) / uDepth * gl_Position.w;
  }`;
const BOW_FRAG = /* glsl */`
  uniform float uAlpha;
  varying vec2 vP;
  void main() {
    float r = (length(vP) - 0.84) / 0.16;           // 0 inside edge (violet) to 1 outside edge (red)
    vec3 c = r > 0.83 ? vec3(1.0, 0.36, 0.36) : r > 0.66 ? vec3(1.0, 0.64, 0.25) : r > 0.5 ? vec3(1.0, 0.92, 0.35)
           : r > 0.33 ? vec3(0.45, 0.9, 0.4) : r > 0.16 ? vec3(0.35, 0.65, 1.0) : vec3(0.68, 0.45, 1.0);
    float edge = smoothstep(0.0, 0.12, r) * smoothstep(1.0, 0.88, r);
    float legs = smoothstep(0.0, 0.3, vP.y);
    gl_FragColor = vec4(c, uAlpha * edge * legs);
    #include <colorspace_fragment>
  }`;

/** A soft arc near the top of the view. Like a real rainbow it can never be reached: it keeps
 *  its distance from the camera along a bearing that drifts slowly after the view, so a turn
 *  slides it aside and it eases back. It depth-tests as if a little beyond the point the
 *  player is looking at, so the far field shows it and nearer ground hides its feet. */
function makeRainbow(ctx) {
  const { THREE, camera } = ctx;
  const geo = new THREE.RingGeometry(0.84, 1, 96, 1, 0, Math.PI);
  const mat = new THREE.ShaderMaterial({ vertexShader: BOW_VERT, fragmentShader: BOW_FRAG, uniforms: { uAlpha: { value: 0 }, uDepth: { value: 12 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false; mesh.name = 'air-rainbow';
  ctx.scene.add(mesh);
  const fwd = new THREE.Vector3(), up = new THREE.Vector3();
  const bow = { on: false, age: 0, dur: 26, bearing: 0 };
  const level = () => {
    if (!bow.on) return 0;
    return Math.min(1, bow.age / 4, (bow.dur - bow.age) / 8);
  };
  return {
    mesh, level,
    start() { camera.getWorldDirection(fwd); bow.on = true; bow.age = 0; bow.bearing = Math.atan2(fwd.x, fwd.z); },
    update(dt, f) {
      if (!bow.on) { mesh.visible = false; return; }
      bow.age += dt;
      if (bow.age >= bow.dur) { bow.on = false; mesh.visible = false; return; }
      camera.getWorldDirection(fwd);
      const want = Math.atan2(fwd.x, fwd.z), turn = Math.atan2(Math.sin(want - bow.bearing), Math.cos(want - bow.bearing));
      bow.bearing += turn * Math.min(1, dt * 0.35);
      // The apex sits just under the top edge of the view along the bearing; the arc spans
      // about 28 degrees, so its feet reach past the sides of the view.
      const pitch = Math.asin(Math.max(-1, Math.min(1, -fwd.y)));
      const down = pitch - THREE.MathUtils.degToRad(camera.fov) * 0.5 + 0.06, D = 30, R = 16;
      const ch = Math.cos(down);
      mesh.position.set(camera.position.x + Math.sin(bow.bearing) * ch * D, camera.position.y - Math.sin(down) * D, camera.position.z + Math.cos(bow.bearing) * ch * D);
      mesh.lookAt(camera.position);
      up.set(0, 1, 0).applyQuaternion(mesh.quaternion);
      mesh.position.addScaledVector(up, -R);
      mesh.scale.setScalar(R);
      mat.uniforms.uAlpha.value = 0.5 * level();
      // It stands beyond what the player is looking at; from high up (the top-down camera)
      // that is past the whole view, so the lawn stays clear.
      mat.uniforms.uDepth.value = Math.max(12, f.reach * 1.15);
      mesh.visible = pitch < 0.9;
    },
    dispose() { ctx.scene.remove(mesh); geo.dispose(); mat.dispose(); },
  };
}

/* ── the weather: when showers come, their splashes, and the rainbow after ─ */

function makeWeather(ctx, rand, sprites, rain, rainbow) {
  const w = { next: rand.range(100, 160), on: false, age: 0, dur: 40 };
  const spl = { x: new Float32Array(SPLASHES), y: new Float32Array(SPLASHES), z: new Float32Array(SPLASHES), age: new Float32Array(SPLASHES).fill(9) };
  let spawnClock = 0, cursor = 0;
  const level = () => (w.on ? Math.max(0, Math.min(1, w.age / 6, (w.dur - w.age) / 7)) : 0);

  function startShower(s) { w.on = true; w.age = 0; w.dur = Math.max(8, s); }
  function splash(f) {
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * 10, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
    const i = cursor; cursor = (cursor + 1) % SPLASHES;
    spl.x[i] = x; spl.z[i] = z; spl.age[i] = 0;
    spl.y[i] = ctx.height(x, z) + (ctx.lawnAt(x, z) ? 0.3 : 0.02);
  }
  return {
    startShower, showerLevel: level, startRainbow: () => rainbow.start(),
    update(dt, t, f, wind, calm, q) {
      if (!w.on && !calm && (w.next -= dt) <= 0) { startShower(rand.range(30, 60)); w.next = rand.range(180, 320); }
      let amount = 0;
      if (w.on) {
        w.age += dt;
        if (w.age >= w.dur) { w.on = false; rainbow.start(); }
        amount = level();
      }
      rain.update(t, f, wind, amount, q);
      if (amount > 0) {
        spawnClock += dt * 55 * amount * (q === 'high' ? 1 : 0.6);
        while (spawnClock >= 1) { spawnClock -= 1; splash(f); }
      }
      for (let i = 0; i < SPLASHES; i++) {
        if (spl.age[i] >= 0.35) continue;
        spl.age[i] += dt;
        const k = spl.age[i] / 0.35;
        sprites.add(spl.x[i], spl.y[i], spl.z[i], 0.16 + 0.14 * k, (1 - k * k) * 0.85, 0, 0.86, 0.94, 1);
      }
      rainbow.update(dt, f);
    },
  };
}
