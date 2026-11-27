/** Small life: wildflowers beside the lawns, butterflies, bees at the flowers, frogs and
 *  dragonflies at the ponds, and a flock of birds crossing high overhead now and then.
 *  None of it touches the game (docs/AMBIENT.md). Each kind is one InstancedMesh with a toon
 *  material; wings flap and flowers sway in the vertex shader, so the CPU only moves a few
 *  dozen instance matrices near the camera. */

/* ── the shared look: toon shading plus a vertex hook for tint, flapping and sway ──────── */

/** Per vertex: aCol (own colour), aPart = (flap side -1|0|1, share of the instance tint,
 *  sway weight). Per instance: aInst = (tint rgb, phase). Wings hinge on the body's z axis. */
const HOOK = {
  key: 'critters',
  vertexPars: /* glsl */`
    attribute vec3 aCol; attribute vec3 aPart; attribute vec4 aInst;
    uniform float uClock, uFlapRate, uFlapAmp, uFlapOpen, uSway, uFar;
    varying vec3 vCritCol;`,
  vertex: /* glsl */`
    vCritCol = mix(aCol, aInst.rgb, aPart.y);
    if (aPart.x != 0.0) {
      float critA = aPart.x * (uFlapOpen + uFlapAmp * sin(uClock * uFlapRate + aInst.w));
      float critC = cos(critA), critS = sin(critA);
      transformed.xy = vec2(transformed.x * critC - transformed.y * critS, transformed.x * critS + transformed.y * critC);
    }
    float critY = max(transformed.y, 0.0);
    transformed.xz += vec2(sin(uClock * 1.7 + aInst.w), cos(uClock * 1.3 + aInst.w * 1.7)) * uSway * aPart.z * critY * critY;
    vec4 critRoot = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    if (distance(critRoot.xz, cameraPosition.xz) > uFar) transformed = vec3(0.0);`,
  fragmentPars: 'varying vec3 vCritCol;',
  fragment: 'diffuseColor.rgb *= vCritCol;',
};

function critterMaterial(ctx, materialId, { flapRate = 0, flapAmp = 0, flapOpen = 0, sway = 0, far = 1e6, doubleSide = false } = {}) {
  const uniforms = {
    uClock: { value: 0 }, uFlapRate: { value: flapRate }, uFlapAmp: { value: flapAmp },
    uFlapOpen: { value: flapOpen }, uSway: { value: sway }, uFar: { value: far },
  };
  const mat = ctx.makeToonMaterial(ctx.MATERIALS[materialId], '#ffffff', { ...HOOK, uniforms });
  if (doubleSide) mat.side = ctx.THREE.DoubleSide;
  return { mat, uniforms };
}

/** Collects small primitives (each with its colour and part flags) into one geometry. */
function shapes(THREE) {
  const pieces = [];
  const DEG = Math.PI / 180;
  const kit = {
    add(geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], flap = 0, tint = 0, sway = 0 } = {}) {
      geo.scale(...scale);
      if (rot[0]) geo.rotateX(rot[0] * DEG);
      if (rot[1]) geo.rotateY(rot[1] * DEG);
      if (rot[2]) geo.rotateZ(rot[2] * DEG);
      geo.translate(...at);
      pieces.push({ geo, color: new THREE.Color(color), part: [flap, tint, sway] });
      return kit;
    },
    ball: (seg = 6) => new THREE.SphereGeometry(1, seg, Math.max(3, seg - 2)),
    disc: (seg = 8) => new THREE.CircleGeometry(1, seg).rotateX(-Math.PI / 2),
    rod: (r0, r1, h, seg = 5) => new THREE.CylinderGeometry(r0, r1, h, seg, 1, true),
    cone: (r, h, seg = 5) => new THREE.ConeGeometry(r, h, seg),
    bake() {
      const flat = pieces.map(p => ({ ...p, geo: p.geo.index ? p.geo.toNonIndexed() : p.geo }));
      const total = flat.reduce((n, p) => n + p.geo.attributes.position.count, 0);
      const pos = new Float32Array(total * 3), nrm = new Float32Array(total * 3), col = new Float32Array(total * 3), part = new Float32Array(total * 3);
      let o = 0;
      for (const p of flat) {
        const n = p.geo.attributes.position.count;
        pos.set(p.geo.attributes.position.array, o * 3);
        nrm.set(p.geo.attributes.normal.array, o * 3);
        for (let i = 0; i < n; i++) {
          const k = (o + i) * 3;
          col[k] = p.color.r; col[k + 1] = p.color.g; col[k + 2] = p.color.b;
          part[k] = p.part[0]; part[k + 1] = p.part[1]; part[k + 2] = p.part[2];
        }
        o += n;
      }
      for (const p of pieces) p.geo.dispose();
      for (const p of flat) p.geo.dispose();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
      g.setAttribute('aPart', new THREE.BufferAttribute(part, 3));
      return g;
    },
  };
  return kit;
}

/** One InstancedMesh of `max` critters with the shared hook; `place` writes one instance. */
function swarm(ctx, geo, material, max, { moving = true } = {}) {
  const { THREE } = ctx;
  const inst = new Float32Array(max * 4);
  geo.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
  const mesh = new THREE.InstancedMesh(geo, material.mat, max);
  mesh.castShadow = false; mesh.receiveShadow = false;
  mesh.frustumCulled = !moving;
  mesh.raycast = () => {};
  mesh.instanceMatrix.setUsage(moving ? THREE.DynamicDrawUsage : THREE.StaticDrawUsage);
  ctx.scene.add(mesh);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const p = new THREE.Vector3(), s = new THREE.Vector3();
  const tint = new THREE.Color();
  return {
    mesh, uniforms: material.uniforms,
    tint(i, color, phase) {
      tint.set(color);
      inst[i * 4] = tint.r; inst[i * 4 + 1] = tint.g; inst[i * 4 + 2] = tint.b; inst[i * 4 + 3] = phase;
      geo.attributes.aInst.needsUpdate = true;
    },
    place(i, x, y, z, yaw, pitch = 0, roll = 0, sx = 1, sy = sx, sz = sx) {
      e.set(pitch, yaw, roll);
      m.compose(p.set(x, y, z), q.setFromEuler(e), s.set(sx, sy, sz));
      mesh.setMatrixAt(i, m);
    },
    hide(i) { m.makeScale(0, 0, 0); mesh.setMatrixAt(i, m); },
    commit() { mesh.instanceMatrix.needsUpdate = true; },
    dispose() { ctx.scene.remove(mesh); geo.dispose(); material.mat.dispose(); mesh.dispose(); },
  };
}

/** How many of a kind to show at the current quality: { high, standard, low }. */
const share = (ctx, counts) => counts[ctx.quality()] ?? counts.high;
const smooth = k => k * k * (3 - 2 * k);
const clamp01 = k => (k < 0 ? 0 : k > 1 ? 1 : k);
const dist2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);
/** Turn angle a toward b by at most step, the short way round. */
function turn(a, b, step) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + (Math.abs(d) <= step ? d : Math.sign(d) * step);
}

/* ── wildflowers ───────────────────────────────────────────────────────────────────────── */

const PETALS = ['#ff7eb6', '#ffd166', '#b9a0ff', '#ff8c5a', '#ffffff', '#7cc8ff', '#ff6b7a'];
const PER_SPOT = 5;

function flowerGeometry(THREE) {
  const k = shapes(THREE);
  k.add(k.rod(0.012, 0.016, 0.3, 4), '#3fae5a', { at: [0, 0.15, 0], sway: 1 });
  k.add(k.disc(4), '#4fbf4a', { at: [0.05, 0.08, 0], rot: [0, 0, 35], scale: [0.06, 1, 0.025], sway: 1 });
  k.add(k.disc(4), '#4fbf4a', { at: [-0.045, 0.12, 0.01], rot: [0, 30, -35], scale: [0.055, 1, 0.022], sway: 1 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    k.add(k.ball(5), '#ffffff', { at: [Math.cos(a) * 0.055, 0.3, Math.sin(a) * 0.055], rot: [0, -a * 57.3, 0], scale: [0.05, 0.018, 0.034], tint: 1, sway: 1 });
  }
  k.add(k.ball(6), '#ffb627', { at: [0, 0.312, 0], scale: [0.034, 0.024, 0.034], sway: 1 });
  return k.bake();
}

/** Clumps of PER_SPOT flowers on each spot. Instance k*spots+s is flower k of spot s, so the
 *  first `spots` instances give one flower per spot (what Low quality draws). */
function makeFlowers(ctx) {
  const spots = ctx.flowers || [];
  if (!spots.length) return { update() {}, dispose() {} };
  const rand = ctx.rng(7177);
  const n = spots.length;
  const sw = swarm(ctx, flowerGeometry(ctx.THREE), critterMaterial(ctx, 'petal', { sway: 0.5, far: 75 }), n * PER_SPOT, { moving: false });
  for (let s = 0; s < n; s++) {
    const [x, , z] = spots[s];
    const main = rand.pick(PETALS), other = rand.pick(PETALS);
    for (let k = 0; k < PER_SPOT; k++) {
      const a = rand.range(0, Math.PI * 2), d = k === 0 ? 0 : rand.range(0.2, 0.65);
      const fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d;
      const i = k * n + s;
      sw.place(i, fx, ctx.height(fx, fz) - 0.02, fz, rand.range(0, 6.28), rand.range(-0.12, 0.12), rand.range(-0.12, 0.12), rand.range(1.2, 1.8));
      sw.tint(i, rand.chance(0.75) ? main : other, rand.range(0, 6.28));
    }
  }
  sw.commit();
  sw.mesh.computeBoundingSphere();
  return {
    update(dt, clock) {
      sw.mesh.count = n * share(ctx, { high: PER_SPOT, standard: 3, low: 1 });
      sw.uniforms.uClock.value = clock;
      sw.uniforms.uSway.value = ctx.calm() ? 0.2 : 0.5;
    },
    dispose: sw.dispose,
  };
}

/* ── finding places near the camera ────────────────────────────────────────────────────── */

/** A flower spot within reach of (x, z), or null. Tries a few random spots, so it stays cheap
 *  in a big world. */
function flowerNear(ctx, rand, x, z, reach) {
  const f = ctx.flowers;
  if (!f || !f.length) return null;
  const r2 = reach * reach;
  for (let t = 0; t < 40; t++) {
    const s = f[(rand() * f.length) | 0];
    if (dist2(s[0], s[2], x, z) < r2) return s;
  }
  return null;
}
function pondNear(ctx, rand, x, z, reach) {
  const ponds = ctx.ponds || [];
  let pick = null, seen = 0;
  for (const p of ponds) {
    if (dist2(p.x, p.z, x, z) > (reach + p.r) * (reach + p.r)) continue;
    seen++;
    if (rand() * seen < 1) pick = p;
  }
  return pick;
}

/* ── butterflies ───────────────────────────────────────────────────────────────────────── */

const WINGS = ['#ff9a3c', '#ffd23f', '#7cc8ff', '#ff8ad0', '#ffffff', '#b9a0ff', '#ff6b5a'];

function butterflyGeometry(THREE) {
  const k = shapes(THREE);
  k.add(k.ball(5), '#3b3240', { scale: [0.012, 0.012, 0.05] });
  k.add(k.ball(5), '#3b3240', { at: [0, 0.004, 0.05], scale: [0.014, 0.014, 0.014] });
  for (const side of [1, -1]) {
    k.add(k.disc(8), '#ffffff', { at: [side * 0.06, 0, 0.022], rot: [0, side * 20, 0], scale: [0.06, 1, 0.042], flap: side, tint: 1 });
    k.add(k.disc(7), '#ffffff', { at: [side * 0.045, 0, -0.03], rot: [0, -side * 25, 0], scale: [0.044, 1, 0.032], flap: side, tint: 0.85 });
    k.add(k.disc(6), '#fff8e6', { at: [side * 0.075, 0.002, 0.03], scale: [0.014, 1, 0.014], flap: side });
    k.add(k.disc(6), '#3b3240', { at: [side * 0.1, 0.0015, 0.04], scale: [0.012, 1, 0.01], flap: side });
  }
  return k.bake();
}

/** A few dozen butterflies, each wandering a loose loop round a home that drifts slowly. A
 *  butterfly whose home falls behind the camera's reach fades out and starts over nearby. */
function makeButterflies(ctx) {
  const MAX = 36, rand = ctx.rng(4242);
  const sw = swarm(ctx, butterflyGeometry(ctx.THREE), critterMaterial(ctx, 'petal', { flapRate: 13, flapAmp: 0.75, flapOpen: 0.55, doubleSide: true }), MAX);
  const hx = new Float32Array(MAX), hz = new Float32Array(MAX), dx = new Float32Array(MAX), dz = new Float32Array(MAX);
  const ph = new Float32Array(MAX * 3), lift = new Float32Array(MAX), fade = new Float32Array(MAX), size = new Float32Array(MAX);
  const ground = new Float32Array(MAX), heading = new Float32Array(MAX), live = new Uint8Array(MAX);
  for (let i = 0; i < MAX; i++) {
    sw.tint(i, rand.pick(WINGS), rand.range(0, 6.28));
    ph[i * 3] = rand.range(0, 6.28); ph[i * 3 + 1] = rand.range(0, 6.28); ph[i * 3 + 2] = rand.range(0, 6.28);
    size[i] = rand.range(1.2, 1.6);
    sw.hide(i);
  }
  function respawn(i, cx, cz) {
    const f = rand.chance(0.6) ? flowerNear(ctx, rand, cx, cz, 26) : null;
    if (f) { hx[i] = f[0]; hz[i] = f[2]; lift[i] = rand.range(0.45, 0.8); }
    else { const a = rand.range(0, 6.28), d = rand.range(6, 26); hx[i] = cx + Math.cos(a) * d; hz[i] = cz + Math.sin(a) * d; lift[i] = rand.range(0.9, 1.6); }
    const a = rand.range(0, 6.28), v = rand.range(0.08, 0.25);
    dx[i] = Math.cos(a) * v; dz[i] = Math.sin(a) * v;
    ground[i] = ctx.height(hx[i], hz[i]);
    fade[i] = 0; live[i] = 1;
  }
  let respawnsLeft = 0;
  return {
    update(dt, clock, view, slow) {
      const want = share(ctx, { high: MAX, standard: 22, low: 6 }) * (ctx.calm() ? 0.5 : 1) | 0;
      sw.uniforms.uClock.value = clock;
      const cx = view.cam.x, cz = view.cam.z;
      respawnsLeft = 2;
      for (let i = 0; i < MAX; i++) {
        if (i >= want) { if (live[i]) { live[i] = 0; sw.hide(i); } continue; }
        const far = !live[i] || dist2(hx[i], hz[i], cx, cz) > 34 * 34;
        if (far) {
          if (live[i] && fade[i] > 0) fade[i] = Math.max(0, fade[i] - dt * 1.5);
          else if (respawnsLeft > 0) { respawnsLeft--; respawn(i, cx, cz); }
        } else fade[i] = Math.min(1, fade[i] + dt * 0.8);
        if (!live[i]) continue;
        hx[i] += dx[i] * dt * slow; hz[i] += dz[i] * dt * slow;
        const t = clock * 0.35, a = ph[i * 3], b = ph[i * 3 + 1], c = ph[i * 3 + 2];
        const x = hx[i] + Math.sin(t * 0.9 + a) * 2.2 + Math.sin(t * 2.3 + b) * 0.5;
        const z = hz[i] + Math.cos(t * 0.7 + b) * 2.2 + Math.cos(t * 2.9 + a) * 0.5;
        const vx = Math.cos(t * 0.9 + a) * 0.9 * 2.2 + Math.cos(t * 2.3 + b) * 2.3 * 0.5;
        const vz = -Math.sin(t * 0.7 + b) * 0.7 * 2.2 - Math.sin(t * 2.9 + a) * 2.9 * 0.5;
        heading[i] = turn(heading[i], Math.atan2(vx, vz), dt * 4);
        ground[i] += (ctx.height(x, z) - ground[i]) * Math.min(1, dt * 2);
        const y = ground[i] + lift[i] + Math.sin(t * 1.6 + c) * 0.25 + Math.sin(clock * 13 + c) * 0.025;
        const sc = size[i] * smooth(fade[i]);
        sw.place(i, x, y, z, heading[i], Math.sin(t * 1.6 + c) * -0.2, 0, sc);
      }
      sw.commit();
    },
    dispose: sw.dispose,
  };
}

/* ── bees ──────────────────────────────────────────────────────────────────────────────── */

function beeGeometry(THREE) {
  const k = shapes(THREE);
  k.add(k.ball(7), '#ffc93c', { scale: [0.032, 0.03, 0.045] });
  k.add(k.rod(0.0325, 0.0325, 0.014, 8), '#2f2a33', { rot: [90, 0, 0], at: [0, 0, 0.006] });
  k.add(k.rod(0.026, 0.026, 0.012, 8), '#2f2a33', { rot: [90, 0, 0], at: [0, 0, -0.024] });
  k.add(k.ball(5), '#2f2a33', { at: [0, 0.004, 0.045], scale: [0.02, 0.02, 0.018] });
  for (const side of [1, -1]) {
    k.add(k.disc(7), '#dceefa', { at: [side * 0.028, 0.03, -0.004], rot: [0, side * -30, 0], scale: [0.028, 1, 0.017], flap: side });
  }
  return k.bake();
}

/** Bees loop round flower clumps near the camera, low over the flowers. */
function makeBees(ctx) {
  const MAX = 14, rand = ctx.rng(9001);
  if (!ctx.flowers?.length) return { update() {}, dispose() {} };
  const sw = swarm(ctx, beeGeometry(ctx.THREE), critterMaterial(ctx, 'painted', { flapRate: 22, flapAmp: 0.5, flapOpen: 0.5, doubleSide: true }), MAX);
  const fx = new Float32Array(MAX), fy = new Float32Array(MAX), fz = new Float32Array(MAX), ang = new Float32Array(MAX);
  const rad = new Float32Array(MAX), spd = new Float32Array(MAX), ph = new Float32Array(MAX), fade = new Float32Array(MAX), heading = new Float32Array(MAX);
  const live = new Uint8Array(MAX), retry = new Float32Array(MAX);
  for (let i = 0; i < MAX; i++) { sw.tint(i, '#ffffff', rand.range(0, 6.28)); sw.hide(i); }
  function respawn(i, cx, cz) {
    const f = flowerNear(ctx, rand, cx, cz, 20);
    if (!f) { retry[i] = 1.5; return; }
    fx[i] = f[0]; fy[i] = f[1]; fz[i] = f[2];
    ang[i] = rand.range(0, 6.28); rad[i] = rand.range(0.25, 0.55); spd[i] = rand.range(1, 1.8) * (rand.chance(0.5) ? 1 : -1);
    ph[i] = rand.range(0, 6.28); fade[i] = 0; live[i] = 1;
  }
  return {
    update(dt, clock, view, slow) {
      const want = share(ctx, { high: MAX, standard: 8, low: 0 }) * (ctx.calm() ? 0.5 : 1) | 0;
      sw.uniforms.uClock.value = clock;
      const cx = view.cam.x, cz = view.cam.z;
      for (let i = 0; i < MAX; i++) {
        if (i >= want) { if (live[i]) { live[i] = 0; sw.hide(i); } continue; }
        if (!live[i] || dist2(fx[i], fz[i], cx, cz) > 24 * 24) {
          if (live[i] && fade[i] > 0) fade[i] = Math.max(0, fade[i] - dt * 2);
          else if ((retry[i] -= dt) <= 0) { live[i] = 0; sw.hide(i); respawn(i, cx, cz); }
          if (!live[i]) continue;
        } else fade[i] = Math.min(1, fade[i] + dt);
        ang[i] += spd[i] * dt * slow;
        const a = ang[i], p = ph[i], r = rad[i] * (0.8 + 0.3 * Math.sin(a * 2.3 + p));
        const x = fx[i] + Math.cos(a) * r + Math.sin(clock * 7 + p) * 0.02;
        const z = fz[i] + Math.sin(a) * r * 0.8 + Math.cos(clock * 6 + p) * 0.02;
        const y = fy[i] + 0.42 + Math.sin(a * 3.1 + p) * 0.12 + Math.sin(clock * 9 + p) * 0.015;
        heading[i] = turn(heading[i], Math.atan2(-Math.sin(a) * spd[i], Math.cos(a) * 0.8 * spd[i]), dt * 8);
        sw.place(i, x, y, z, heading[i], 0, 0, smooth(fade[i]));
      }
      sw.commit();
    },
    dispose: sw.dispose,
  };
}

/* ── splash rings ──────────────────────────────────────────────────────────────────────── */

const RING_VERT = /* glsl */`
  attribute float aAge; varying float vAge;
  void main() { vAge = aAge; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`;
const RING_FRAG = /* glsl */`
  varying float vAge;
  void main() { gl_FragColor = vec4(vec3(1.0), (1.0 - vAge) * 0.75 * step(vAge, 0.999)); }`;

/** Soft white rings that widen and fade on the water where a frog went in or came out. */
function makeRings(ctx) {
  const { THREE } = ctx, MAX = 6, LIFE = 0.9;
  const geo = new THREE.RingGeometry(0.84, 1, 24).rotateX(-Math.PI / 2);
  const age = new Float32Array(MAX).fill(1);
  geo.setAttribute('aAge', new THREE.InstancedBufferAttribute(age, 1));
  const mat = new THREE.ShaderMaterial({ vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.raycast = () => {};
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  ctx.scene.add(mesh);
  const x = new Float32Array(MAX), y = new Float32Array(MAX), z = new Float32Array(MAX), big = new Float32Array(MAX);
  const m = new THREE.Matrix4();
  let next = 0, active = 0;
  return {
    splash(px, py, pz, size = 1) { const i = next; next = (next + 1) % MAX; x[i] = px; y[i] = py + 0.03; z[i] = pz; big[i] = size; age[i] = 0; active = MAX; },
    update(dt) {
      if (!active) return;
      let any = 0;
      for (let i = 0; i < MAX; i++) {
        if (age[i] < 1) { age[i] = Math.min(1, age[i] + dt / LIFE); any++; }
        const r = (0.1 + 0.42 * Math.sqrt(age[i])) * big[i];
        m.makeScale(r, 1, r).setPosition(x[i], y[i], z[i]);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
      geo.attributes.aAge.needsUpdate = true;
      if (!any) active = 0;
    },
    dispose() { ctx.scene.remove(mesh); geo.dispose(); mat.dispose(); mesh.dispose(); },
  };
}

/* ── frogs ─────────────────────────────────────────────────────────────────────────────── */

function frogGeometry(THREE) {
  const k = shapes(THREE);
  k.add(k.ball(8), '#ffffff', { at: [0, 0.07, 0], rot: [-18, 0, 0], scale: [0.085, 0.065, 0.1], tint: 1 });
  k.add(k.ball(7), '#e9f59a', { at: [0, 0.055, 0.045], rot: [-30, 0, 0], scale: [0.065, 0.04, 0.06] });
  for (const side of [1, -1]) {
    k.add(k.ball(6), '#ffffff', { at: [side * 0.07, 0.04, -0.035], scale: [0.04, 0.035, 0.06], tint: 0.9 });
    k.add(k.ball(5), '#ffffff', { at: [side * 0.045, 0.014, 0.07], scale: [0.02, 0.014, 0.03], tint: 0.9 });
    k.add(k.ball(6), '#ffffff', { at: [side * 0.042, 0.125, 0.045], scale: [0.03, 0.03, 0.03], tint: 1 });
    k.add(k.ball(6), '#ffffff', { at: [side * 0.045, 0.13, 0.062], scale: [0.02, 0.02, 0.016] });
    k.add(k.ball(5), '#1d2a3a', { at: [side * 0.047, 0.132, 0.075], scale: [0.01, 0.012, 0.006] });
  }
  return k.bake();
}

const FROG_GREENS = ['#5fd35a', '#7ad94e', '#4cc585', '#9ad94a'];
const SIT = 0, DIVE = 1, AWAY = 2, RISE = 3;

/** Frogs sit on pond banks. When Mo comes close one hops into the water with a splash ring,
 *  and later, once Mo has gone, hops back out to its spot. */
function makeFrogs(ctx, rings) {
  const ponds = ctx.ponds || [], rand = ctx.rng(3131);
  const spots = [];
  for (const p of ponds) {
    const n = p.landmark ? 6 : Math.max(2, Math.min(4, Math.round(p.r * 1.3)));
    for (let i = 0; i < n; i++) spots.push({ pond: p, a: (i / n) * Math.PI * 2 + rand.range(0.15, 0.55) });
  }
  if (!spots.length) return { update() {}, dispose() {} };
  const MAX = spots.length;
  const sw = swarm(ctx, frogGeometry(ctx.THREE), critterMaterial(ctx, 'painted'), MAX);
  const bx = new Float32Array(MAX), by = new Float32Array(MAX), bz = new Float32Array(MAX), wx = new Float32Array(MAX), wz = new Float32Array(MAX);
  const lvl = new Float32Array(MAX), yaw = new Float32Array(MAX), sitYaw = new Float32Array(MAX), state = new Uint8Array(MAX), timer = new Float32Array(MAX);
  const ph = new Float32Array(MAX), size = new Float32Array(MAX);
  for (let i = 0; i < MAX; i++) {
    const { pond: p, a } = spots[i], d = p.r * (p.landmark ? 1.04 : 1.1), w = p.r * 0.72;
    bx[i] = p.x + Math.cos(a) * d; bz[i] = p.z + Math.sin(a) * d;
    wx[i] = p.x + Math.cos(a) * w; wz[i] = p.z + Math.sin(a) * w;
    lvl[i] = p.level; by[i] = Math.max(ctx.height(bx[i], bz[i]), p.level + 0.02);
    sitYaw[i] = Math.atan2(Math.cos(a), Math.sin(a)) + rand.range(-0.7, 0.7);
    yaw[i] = sitYaw[i]; ph[i] = rand.range(0, 6.28); size[i] = rand.range(1.7, 2.1);
    sw.tint(i, rand.pick(FROG_GREENS), 0);
  }
  const toWater = i => Math.atan2(wx[i] - bx[i], wz[i] - bz[i]);
  /** A hop from (ax, ay, az) to (cx, cy, cz) at k in 0..1, as an arc. */
  function hop(i, k, ax, ay, az, cx, cy, cz, peak, sc) {
    const s = smooth(k);
    const y = ay + (cy - ay) * s + Math.sin(k * Math.PI) * peak;
    const stretch = 1 + Math.sin(k * Math.PI) * 0.25;
    sw.place(i, ax + (cx - ax) * s, y, az + (cz - az) * s, yaw[i], -Math.cos(k * Math.PI) * 0.5, 0, sc / Math.sqrt(stretch), sc / Math.sqrt(stretch), sc * stretch);
  }
  return {
    update(dt, clock, view, slow) {
      const show = share(ctx, { high: 1, standard: 1, low: 0.5 });
      const mx = view.mo[0], mz = view.mo[1], cx = view.cam.x, cz = view.cam.z;
      const hopTime = ctx.calm() ? 0.8 : 0.55;
      for (let i = 0; i < MAX; i++) {
        if (i % 2 && show < 1) { sw.hide(i); continue; }
        if (dist2(bx[i], bz[i], cx, cz) > 50 * 50) { if (state[i] !== AWAY) sw.place(i, bx[i], by[i], bz[i], sitYaw[i], 0, 0, size[i]); continue; }
        const near = dist2(bx[i], bz[i], mx, mz);
        if (state[i] === SIT) {
          if (near < 9) { state[i] = DIVE; timer[i] = 0; }
          const breathe = 1 + Math.sin(clock * 2.2 + ph[i]) * 0.03;
          sw.place(i, bx[i], by[i], bz[i], yaw[i] = turn(yaw[i], sitYaw[i], dt * 2), 0, 0, size[i], size[i] * breathe, size[i]);
        } else if (state[i] === DIVE) {
          timer[i] += dt / hopTime;
          yaw[i] = turn(yaw[i], toWater(i), dt * 12);
          if (timer[i] >= 1) { state[i] = AWAY; timer[i] = rand.range(7, 14); rings.splash(wx[i], lvl[i], wz[i], 1); sw.hide(i); continue; }
          hop(i, timer[i], bx[i], by[i], bz[i], wx[i], lvl[i] - 0.06, wz[i], 0.45, size[i]);
        } else if (state[i] === AWAY) {
          timer[i] -= dt * slow;
          if (timer[i] <= 0 && near > 36) { state[i] = RISE; timer[i] = 0; yaw[i] = toWater(i) + Math.PI; rings.splash(wx[i], lvl[i], wz[i], 0.7); }
        } else {
          timer[i] += dt / (hopTime * 1.2);
          if (timer[i] >= 1) { state[i] = SIT; continue; }
          hop(i, timer[i], wx[i], lvl[i] - 0.08, wz[i], bx[i], by[i], bz[i], 0.4, size[i] * clamp01(timer[i] * 4));
        }
      }
      sw.commit();
    },
    dispose: sw.dispose,
  };
}

/* ── dragonflies ───────────────────────────────────────────────────────────────────────── */

const DRAGON = ['#3fb6ff', '#2fd3c8', '#7a6bff', '#ff5a7a'];

function dragonflyGeometry(THREE) {
  const k = shapes(THREE);
  k.add(k.rod(0.006, 0.01, 0.15, 5), '#ffffff', { rot: [90, 0, 0], at: [0, 0, -0.05], tint: 1 });
  k.add(k.ball(6), '#ffffff', { at: [0, 0, 0.035], scale: [0.016, 0.014, 0.024], tint: 1 });
  k.add(k.ball(6), '#2a3550', { at: [0, 0.004, 0.06], scale: [0.016, 0.013, 0.012] });
  for (const side of [1, -1]) {
    k.add(k.disc(6), '#e8f6ff', { at: [side * 0.065, 0.006, 0.04], rot: [0, side * -6, 0], scale: [0.06, 1, 0.012], flap: side });
    k.add(k.disc(6), '#e8f6ff', { at: [side * 0.058, 0.006, 0.012], rot: [0, side * 8, 0], scale: [0.054, 1, 0.012], flap: side });
  }
  return k.bake();
}

/** Dragonflies hover over ponds near the camera, then dart to a new spot. */
function makeDragonflies(ctx) {
  const MAX = 8, rand = ctx.rng(5150);
  if (!ctx.ponds?.length) return { update() {}, dispose() {} };
  const sw = swarm(ctx, dragonflyGeometry(ctx.THREE), critterMaterial(ctx, 'painted', { flapRate: 18, flapAmp: 0.35, flapOpen: 0.05, doubleSide: true }), MAX);
  const ax = new Float32Array(MAX), ay = new Float32Array(MAX), az = new Float32Array(MAX), tx = new Float32Array(MAX), ty = new Float32Array(MAX), tz = new Float32Array(MAX);
  const k = new Float32Array(MAX), hold = new Float32Array(MAX), dur = new Float32Array(MAX), yaw = new Float32Array(MAX), fade = new Float32Array(MAX), ph = new Float32Array(MAX);
  const pond = new Array(MAX).fill(null), retry = new Float32Array(MAX);
  for (let i = 0; i < MAX; i++) { sw.tint(i, rand.pick(DRAGON), rand.range(0, 6.28)); ph[i] = rand.range(0, 6.28); sw.hide(i); }
  function pickTarget(i) {
    const p = pond[i], a = rand.range(0, 6.28), d = Math.sqrt(rand()) * p.r * 0.95;
    ax[i] = tx[i]; ay[i] = ty[i]; az[i] = tz[i];
    tx[i] = p.x + Math.cos(a) * d; tz[i] = p.z + Math.sin(a) * d; ty[i] = p.level + rand.range(0.35, 1);
    k[i] = 0; dur[i] = rand.range(0.35, 0.6); hold[i] = rand.range(0.6, 2.4);
  }
  function respawn(i, cx, cz) {
    const p = pondNear(ctx, rand, cx, cz, 38);
    if (!p) { retry[i] = 2; return; }
    pond[i] = p; tx[i] = p.x; ty[i] = p.level + 0.6; tz[i] = p.z;
    pickTarget(i); ax[i] = tx[i]; ay[i] = ty[i]; az[i] = tz[i]; k[i] = 1; fade[i] = 0;
  }
  return {
    update(dt, clock, view, slow) {
      const want = share(ctx, { high: MAX, standard: 5, low: 0 }) * (ctx.calm() ? 0.5 : 1) | 0;
      sw.uniforms.uClock.value = clock;
      const cx = view.cam.x, cz = view.cam.z;
      for (let i = 0; i < MAX; i++) {
        if (i >= want) { if (pond[i]) { pond[i] = null; sw.hide(i); } continue; }
        const p = pond[i];
        if (!p || dist2(p.x, p.z, cx, cz) > (44 + p.r) * (44 + p.r)) {
          if (p && fade[i] > 0) fade[i] = Math.max(0, fade[i] - dt * 2);
          else if ((retry[i] -= dt) <= 0) { pond[i] = null; sw.hide(i); respawn(i, cx, cz); }
          if (!pond[i]) continue;
        } else fade[i] = Math.min(1, fade[i] + dt);
        let x, y, z;
        if (k[i] < 1) {
          k[i] = Math.min(1, k[i] + dt * slow / dur[i]);
          const s = smooth(k[i]);
          x = ax[i] + (tx[i] - ax[i]) * s; y = ay[i] + (ty[i] - ay[i]) * s; z = az[i] + (tz[i] - az[i]) * s;
          yaw[i] = turn(yaw[i], Math.atan2(tx[i] - ax[i], tz[i] - az[i]), dt * 14);
        } else {
          hold[i] -= dt * slow;
          x = tx[i] + Math.sin(clock * 1.3 + ph[i]) * 0.04; y = ty[i] + Math.sin(clock * 2.1 + ph[i]) * 0.04; z = tz[i];
          if (hold[i] <= 0) pickTarget(i);
        }
        sw.place(i, x, y, z, yaw[i], 0, 0, 1.4 * smooth(fade[i]));
      }
      sw.commit();
    },
    dispose: sw.dispose,
  };
}

/* ── birds ─────────────────────────────────────────────────────────────────────────────── */

function birdGeometry(THREE) {
  const k = shapes(THREE);
  k.add(k.ball(7), '#fbf7ee', { scale: [0.09, 0.08, 0.24] });
  k.add(k.ball(6), '#fbf7ee', { at: [0, 0.04, 0.22], scale: [0.075, 0.07, 0.075] });
  k.add(k.cone(0.03, 0.08, 5), '#ffb627', { rot: [90, 0, 0], at: [0, 0.03, 0.32] });
  k.add(k.cone(0.09, 0.2, 4), '#dfe8f2', { rot: [-90, 45, 0], at: [0, 0, -0.27], scale: [1, 1, 0.3] });
  for (const side of [1, -1]) {
    k.add(k.disc(7), '#e8eef6', { at: [side * 0.32, 0, 0.02], rot: [0, side * 8, 0], scale: [0.3, 1, 0.1], flap: side });
    k.add(k.disc(6), '#5a6e8c', { at: [side * 0.56, 0.004, -0.01], rot: [0, side * 18, 0], scale: [0.1, 1, 0.065], flap: side });
  }
  return k.bake();
}

/** Now and then a small flock crosses the sky in a loose V, high over the land ahead of the
 *  camera so it passes through view. Birds never come down. */
function makeBirds(ctx) {
  const MAX = 7, rand = ctx.rng(8080);
  const sw = swarm(ctx, birdGeometry(ctx.THREE), critterMaterial(ctx, 'wool', { flapRate: 6, flapAmp: 0.5, flapOpen: 0.1, doubleSide: true }), MAX);
  const offX = new Float32Array(MAX), offZ = new Float32Array(MAX), offY = new Float32Array(MAX), ph = new Float32Array(MAX);
  for (let i = 0; i < MAX; i++) {
    const rank = (i + 1) >> 1, side = i === 0 ? 0 : i % 2 ? 1 : -1;
    offX[i] = side * rank * 1.7; offZ[i] = -rank * 1.5; offY[i] = rand.range(-0.4, 0.4); ph[i] = rand.range(0, 6.28);
    sw.tint(i, '#ffffff', ph[i]); sw.hide(i);
  }
  let wait = rand.range(6, 14), flying = false, sx = 0, sz = 0, dirX = 0, dirZ = 1, alt = 0, run = 0, span = 0, shown = 0;
  const look = new ctx.THREE.Vector3();
  function launch(cam, camera) {
    camera.getWorldDirection(look);
    const flat = Math.hypot(look.x, look.z) || 1, fwdX = look.x / flat, fwdZ = look.z / flat;
    const mid = rand.range(4, 20), px = cam.x + fwdX * mid, pz = cam.z + fwdZ * mid;
    const a = Math.atan2(fwdX, fwdZ) + Math.PI / 2 + rand.range(-0.6, 0.6) + (rand.chance(0.5) ? Math.PI : 0);
    dirX = Math.sin(a); dirZ = Math.cos(a); span = 90;
    sx = px - dirX * span; sz = pz - dirZ * span; run = 0;
    alt = Math.max(ctx.height(px, pz), cam.y - 4) + rand.range(14, 18);
    flying = true;
  }
  return {
    update(dt, clock, view, slow) {
      sw.uniforms.uClock.value = clock;
      const want = share(ctx, { high: MAX, standard: 5, low: 0 }) * (ctx.calm() ? 0.6 : 1) | 0;
      if (!flying) {
        if (shown) { for (let i = 0; i < MAX; i++) sw.hide(i); sw.commit(); shown = 0; }
        if (want && (wait -= dt * slow) <= 0) launch(view.cam, ctx.camera);
        return;
      }
      run += dt * 6.5 * slow;
      if (run > span * 2) { flying = false; wait = rand.range(25, 45); return; }
      const yaw = Math.atan2(dirX, dirZ), c = Math.cos(yaw), s = Math.sin(yaw);
      for (let i = 0; i < MAX; i++) {
        if (i >= want) { sw.hide(i); continue; }
        const ox = offX[i] + Math.sin(clock * 0.5 + ph[i]) * 0.3, oz = offZ[i] + Math.cos(clock * 0.4 + ph[i]) * 0.3;
        const x = sx + dirX * run + ox * c + oz * s, z = sz + dirZ * run - ox * s + oz * c;
        sw.place(i, x, alt + offY[i] + Math.sin(clock * 1.1 + ph[i]) * 0.3, z, yaw, 0, Math.sin(clock * 0.6 + ph[i]) * 0.12, 1.3);
      }
      shown = 1;
      sw.commit();
    },
    dispose: sw.dispose,
  };
}

/* ── the system ────────────────────────────────────────────────────────────────────────── */

export default {
  name: 'critters',
  create(ctx) {
    const rings = makeRings(ctx);
    const kinds = [makeFlowers(ctx), makeButterflies(ctx), makeBees(ctx), makeFrogs(ctx, rings), makeDragonflies(ctx), makeBirds(ctx)];
    let clock = 0;
    return {
      update(dt, t, view) {
        const slow = ctx.calm() ? 0.5 : 1;
        clock += dt * slow;
        for (const k of kinds) k.update(dt, clock, view, slow);
        rings.update(dt);
      },
      dispose() { for (const k of kinds) k.dispose(); rings.dispose(); },
    };
  },
};
