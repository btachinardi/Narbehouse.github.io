/** The effects engine. The game never draws particles itself: it names a moment
 *  (vfx.play('bonk', { target: mo })) and content/effects.js says what that moment looks and
 *  sounds like, as a stack of layers. Every layer type is one of the building blocks below.
 *
 *  Layer types
 *    burst  particles thrown out from a point          count speed up spread dir cone gravity drag life size grow fade stretch shape color glow
 *    flow   particles flying from one point to another  count from to arc duration stagger size shape color glow
 *    orbit  particles circling a moving object          count radius height speed bob life size shape color glow
 *    ring   an expanding flat ring                      radius life color glow width (tube thickness, default 0.05)
 *    punch  squash-and-stretch on an object             amount time
 *    shake  camera shake (skipped with calm motion)     amount time
 *    text   a floating number or word                   text color size
 *    sound  a sound from content/sounds.js              sound volume delay
 *  Any value can be a function of the play context, e.g. color: c => c.color.
 *  Every layer may have `delay` (seconds), `offset` [x, y, z] in the target's own frame (it
 *  turns with the target: [0, 0.3, 0.6] is just above Mo's front) and `y` (a lift).
 *  Shapes: chip leaf spark star coin bird bluebird heart smoke streak.
 *  burst `dir`: a heading in radians (0 is +z, Mo's forward is its heading) and `cone`, the
 *  spread around it; without dir, particles go every way. `streak` particles stretch along
 *  their motion (cartoon speed lines); `stretch` sets how much (default 0.25).
 *  grow: how much bigger a particle gets by the end of its life (smoke puffs grow 2-4).
 *  fade: 'shrink' (default), 'alpha' (soft things: smoke, glows) or 'both'. A negative
 *  gravity makes things rise. */
import * as THREE from 'three';

const MAX_PER_SHAPE = 700;
const qInv = new THREE.Quaternion(), qz = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1);
const tmp = new THREE.Object3D(), col = new THREE.Color(), v3 = new THREE.Vector3();

function starShape(points = 5, outer = 1, inner = 0.45) {
  const s = new THREE.Shape();
  for (let i = 0; i <= points * 2; i++) {
    const r = i % 2 ? inner : outer, a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return s;
}
function heartShape() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9); s.bezierCurveTo(-1.4, 0, -0.7, 1, 0, 0.45); s.bezierCurveTo(0.7, 1, 1.4, 0, 0, -0.9);
  return s;
}

/** Geometry per shape, about 1 unit across; `face` shapes always turn to the camera. */
const softTexture = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.75)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

const SHAPES = {
  smoke: { geo: () => new THREE.PlaneGeometry(1, 1), face: true, soft: true },
  streak: { geo: () => new THREE.PlaneGeometry(1, 0.22), face: true, soft: true, streak: true },
  bluebird: { geo: () => bluebirdGeometry(), face: false },
  chip: { geo: () => new THREE.PlaneGeometry(1, 0.55), face: false },
  leaf: { geo: () => { const g = new THREE.CircleGeometry(0.5, 6); g.scale(0.6, 1, 1); return g; }, face: false },
  spark: { geo: () => new THREE.CircleGeometry(0.5, 8), face: true },
  star: { geo: () => new THREE.ExtrudeGeometry(starShape(), { depth: 0.25, bevelEnabled: false }).center(), face: true },
  heart: { geo: () => new THREE.ExtrudeGeometry(heartShape(), { depth: 0.25, bevelEnabled: false }).center(), face: true },
  coin: { geo: () => new THREE.CylinderGeometry(0.5, 0.5, 0.14, 16).rotateX(Math.PI / 2), face: false },
  bird: { geo: () => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.2, -0.7, 0.25, -0.1, 0, 0, -0.25, 0, 0, 0.2, 0.7, 0.25, -0.1, 0, 0, -0.25], 3));
    g.computeVertexNormals();
    return g;
  }, face: false },
};

/** A round cartoon bird: body, head, beak and two wings, one mesh. Faces +z. */
function bluebirdGeometry() {
  const parts = [];
  const body = new THREE.SphereGeometry(0.42, 10, 8); body.scale(1, 0.85, 1.25); parts.push(body);
  const head = new THREE.SphereGeometry(0.3, 10, 8); head.translate(0, 0.32, 0.42); parts.push(head);
  const beak = new THREE.ConeGeometry(0.09, 0.22, 6); beak.rotateX(Math.PI / 2); beak.translate(0, 0.3, 0.78); parts.push(beak);
  for (const side of [-1, 1]) {
    const wing = new THREE.SphereGeometry(0.3, 8, 6); wing.scale(1.6, 0.25, 0.9); wing.translate(side * 0.55, 0.12, -0.05); parts.push(wing);
  }
  const merged = new THREE.BufferGeometry();
  const pos = [], idx = [];
  let base = 0;
  for (const g of parts) {
    const ng = g.index ? g : g;
    pos.push(...ng.attributes.position.array);
    for (const i of ng.index.array) idx.push(i + base);
    base += ng.attributes.position.count;
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  merged.setIndex(idx);
  return merged;
}

class Pool {
  constructor(scene, name) {
    const soft = SHAPES[name].soft;
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, map: soft ? softTexture : null });
    // Per-particle opacity, so soft things can fade out instead of shrinking.
    mat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aAlpha; varying float vAlpha;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlpha = aAlpha;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlpha;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vAlpha;');
    };
    mat.customProgramCacheKey = () => 'vfx-alpha';
    const geo = SHAPES[name].geo();
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PER_SHAPE).fill(1), 1);
    this.alpha.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aAlpha', this.alpha);
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PER_SHAPE);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.setColorAt(0, col.set('#fff'));
    this.mesh.count = 0;
    this.face = SHAPES[name].face;
    this.streak = !!SHAPES[name].streak;
    this.items = [];
    scene.add(this.mesh);
  }
  add(p) { if (this.items.length >= MAX_PER_SHAPE) this.items.shift(); this.items.push(p); }
}

const pick = (v, c) => (typeof v === 'function' ? v(c) : v);
const rnd = (a, b) => a + Math.random() * (b - a);

export function createVfx({ scene, camera, audio, hud, calm, ground = () => 0 }) {
  const pools = {};
  const pool = name => pools[name] || (pools[name] = new Pool(scene, name));
  const rings = [], punches = [], pending = [];
  const ringGeos = new Map();
  const ringGeometry = w => { if (!ringGeos.has(w)) ringGeos.set(w, new THREE.TorusGeometry(1, w, 6, 56)); return ringGeos.get(w); };
  let shake = { amount: 0, time: 0, left: 0 };
  let effects = {};

  /** Where a layer happens: the target (or x, z), plus the layer's offset in the target's
   *  own frame and any lift. */
  const tq = new THREE.Quaternion();
  function origin(c, l = {}) {
    let p;
    if (c.target) { c.target.getWorldPosition(v3); p = v3.clone().add(new THREE.Vector3(0, c.y ?? 0, 0)); }
    else p = new THREE.Vector3(c.x ?? 0, c.y ?? 0.2, c.z ?? 0);
    const off = pick(l.offset, c);
    if (off) {
      const o = new THREE.Vector3(...off);
      if (c.target) o.applyQuaternion(c.target.getWorldQuaternion(tq));
      else if (c.heading !== undefined) o.applyAxisAngle(new THREE.Vector3(0, 1, 0), c.heading);
      p.add(o);
    }
    if (l.y !== undefined && l.type !== 'text') p.y += pick(l.y, c);
    return p;
  }

  const LAYERS = {
    burst(l, c) {
      const o = origin(c, l), n = Math.round(pick(l.count ?? 10, c));
      const dir = pick(l.dir, c), cone = pick(l.cone ?? Math.PI / 3, c);
      const color = pick(l.color ?? '#fff', c), glow = pick(l.glow ?? 1, c), size = pick(l.size ?? 0.1, c);
      for (let i = 0; i < n; i++) {
        const s = pick(l.speed ?? 2, c) * rnd(0.4, 1.2), spread = pick(l.spread ?? 1, c);
        const a = dir === undefined ? Math.random() * Math.PI * 2 : dir + rnd(-cone / 2, cone / 2);
        const hx = dir === undefined ? Math.cos(a) : Math.sin(a), hz = dir === undefined ? Math.sin(a) : Math.cos(a);
        pool(l.shape || 'chip').add({ kind: 'burst', x: o.x, y: o.y, z: o.z, floor: ground(o.x, o.z) + 0.03, stretch: pick(l.stretch ?? 0.25, c),
          vx: hx * s * spread, vy: pick(l.up ?? 2.5, c) * rnd(0.6, 1.3), vz: hz * s * spread,
          g: pick(l.gravity ?? 9, c), drag: l.drag ?? 1.6, rx: rnd(0, 6), ry: rnd(0, 6), spin: rnd(-14, 14),
          grow: pick(l.grow ?? 0, c), fade: l.fade || 'shrink',
          life: 0, max: pick(l.life ?? 0.9, c) * rnd(0.7, 1.2), size: size * rnd(0.7, 1.3), color: col.set(color).multiplyScalar(glow).clone() });
      }
    },
    flow(l, c) {
      const from = pick(l.from, c) || origin(c, l), to = pick(l.to, c);
      if (!to) return;
      const n = Math.round(pick(l.count ?? 8, c)), dur = pick(l.duration ?? 0.6, c), stagger = pick(l.stagger ?? 0.04, c);
      const color = pick(l.color ?? '#fff', c), glow = pick(l.glow ?? 1, c), size = pick(l.size ?? 0.12, c);
      for (let i = 0; i < n; i++) {
        pool(l.shape || 'chip').add({ kind: 'flow', from: from.clone().add(new THREE.Vector3(rnd(-0.2, 0.2), rnd(0, 0.2), rnd(-0.2, 0.2))),
          to: to.clone(), arc: pick(l.arc ?? 1.2, c) * rnd(0.7, 1.3), life: -i * stagger, max: dur, size: size * rnd(0.8, 1.2),
          rx: rnd(0, 6), ry: rnd(0, 6), spin: rnd(-10, 10), color: col.set(color).multiplyScalar(glow).clone() });
      }
    },
    orbit(l, c) {
      if (!c.target) return;
      const n = Math.round(pick(l.count ?? 4, c)), color = pick(l.color ?? '#ffe066', c), glow = pick(l.glow ?? 1.6, c);
      for (let i = 0; i < n; i++) {
        pool(l.shape || 'star').add({ kind: 'orbit', target: c.target, a: (i / n) * Math.PI * 2, radius: pick(l.radius ?? 0.5, c),
          height: pick(l.height ?? 1.1, c), speed: pick(l.speed ?? 5, c), bob: l.bob ?? 0.08, life: 0, max: pick(l.life ?? c.duration ?? 1.5, c),
          size: pick(l.size ?? 0.14, c), rx: 0, ry: 0, spin: 0, color: col.set(color).multiplyScalar(glow).clone(), flap: l.shape === 'bird' || l.shape === 'bluebird' });
      }
    },
    ring(l, c) {
      const o = origin(c, l), width = pick(l.width ?? 0.05, c);
      const mat = new THREE.MeshBasicMaterial({ color: col.set(pick(l.color ?? '#ffe066', c)).multiplyScalar(pick(l.glow ?? 2.5, c)), transparent: true, depthWrite: false });
      const m = new THREE.Mesh(ringGeometry(width), mat);
      m.rotation.x = Math.PI / 2;
      m.position.set(o.x, l.offset || l.y !== undefined ? o.y : ground(o.x, o.z) + 0.25, o.z);
      scene.add(m);
      rings.push({ m, life: 0, max: pick(l.life ?? 0.6, c), radius: pick(l.radius ?? 2, c) });
    },
    punch(l, c) { if (c.target) punches.push({ obj: c.target, life: 0, max: pick(l.time ?? 0.35, c), amount: pick(l.amount ?? 0.25, c), base: c.target.scale.clone() }); },
    shake(l, c) { if (!calm()) shake = { amount: pick(l.amount ?? 0.15, c), time: pick(l.time ?? 0.3, c), left: pick(l.time ?? 0.3, c) }; },
    text(l, c) { const o = origin(c, l); hud?.popup(o.x, o.z, pick(l.text, c), { color: pick(l.color, c), size: pick(l.size, c), y: o.y + pick(l.y ?? 1, c) }); },
    sound(l, c) { const name = pick(l.sound, c), vol = pick(l.volume ?? 0.6, c); if (name && vol > 0) audio?.play(name, vol); },
  };

  function run(layer, c) {
    const fn = LAYERS[layer.type];
    if (!fn) { console.warn('vfx: unknown layer', layer.type); return; }
    if (calm() && layer.calm === false) return;
    fn(layer, c);
  }

  function step(dt) {
    for (let i = pending.length - 1; i >= 0; i--) {
      if ((pending[i].at -= dt) <= 0) { run(pending[i].layer, pending[i].c); pending.splice(i, 1); }
    }
    const q = camera.quaternion;
    for (const p of Object.values(pools)) {
      let n = 0;
      const keep = [];
      for (const it of p.items) {
        it.life += dt;
        if (it.life >= it.max) continue;
        if (it.life < 0) { keep.push(it); continue; }
        const k = it.life / it.max;
        let scale = it.size, alpha = 1;
        if (it.kind === 'burst') {
          it.vy -= it.g * dt;
          it.vx *= 1 - it.drag * dt; it.vz *= 1 - it.drag * dt; if (it.g <= 0) it.vy *= 1 - it.drag * dt;
          it.x += it.vx * dt; it.y = Math.max(it.floor ?? 0.03, it.y + it.vy * dt); it.z += it.vz * dt;
          tmp.position.set(it.x, it.y, it.z);
          const out = 1 - Math.max(0, (k - 0.6) / 0.4);
          scale *= 1 + it.grow * k;
          if (it.fade !== 'alpha') scale *= out;
          if (it.fade !== 'shrink') alpha = it.fade === 'alpha' ? 1 - k : out;
        } else if (it.kind === 'flow') {
          const e = k * k * (3 - 2 * k);
          tmp.position.lerpVectors(it.from, it.to, e);
          tmp.position.y += Math.sin(e * Math.PI) * it.arc;
          scale *= 1 - Math.max(0, (k - 0.8) / 0.2) * 0.8;
        } else {
          it.target.getWorldPosition(v3);
          const a = it.a + it.life * it.speed;
          tmp.position.set(v3.x + Math.cos(a) * it.radius, v3.y + it.height + Math.sin(a * 2) * it.bob, v3.z + Math.sin(a) * it.radius);
          scale *= Math.min(1, it.life * 6, (it.max - it.life) * 4);
        }
        it.rx += it.spin * dt; it.ry += it.spin * 0.7 * dt;
        if (p.streak && it.kind === 'burst') {
          // Face the camera, turned along the particle's motion on screen, and stretched by speed.
          v3.set(it.vx, it.vy, it.vz);
          const speed = v3.length();
          v3.applyQuaternion(qInv.copy(q).invert());
          tmp.quaternion.copy(q).multiply(qz.setFromAxisAngle(zAxis, Math.atan2(v3.y, v3.x)));
          tmp.scale.set(scale * (1 + speed * it.stretch * 4), scale, scale);
        } else if (p.face) tmp.quaternion.copy(q);
        else if (it.kind === 'orbit') tmp.rotation.set(0, -(it.a + it.life * it.speed) + (it.speed < 0 ? Math.PI : 0), it.flap ? Math.sin(it.life * 18) * 0.5 : 0);
        else tmp.rotation.set(it.rx, it.ry, 0);
        if (!(p.streak && it.kind === 'burst')) tmp.scale.setScalar(Math.max(0.0001, scale));
        tmp.updateMatrix();
        p.mesh.setMatrixAt(n, tmp.matrix);
        p.mesh.setColorAt(n, it.color);
        p.alpha.setX(n, alpha);
        n++;
        keep.push(it);
      }
      p.items = keep;
      p.mesh.count = n;
      p.mesh.instanceMatrix.needsUpdate = true;
      p.alpha.needsUpdate = true;
      if (p.mesh.instanceColor) p.mesh.instanceColor.needsUpdate = true;
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i]; r.life += dt;
      const t = r.life / r.max;
      if (t >= 1) { scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); continue; }
      const s = r.radius * (0.15 + 0.85 * (1 - (1 - t) ** 3));
      r.m.scale.set(s, s, 1 + s * 0.2);
      r.m.material.opacity = 1 - t * t;
    }
    for (let i = punches.length - 1; i >= 0; i--) {
      const p = punches[i]; p.life += dt;
      const t = Math.min(1, p.life / p.max), w = Math.sin(t * Math.PI * 2.5) * (1 - t) * p.amount;
      p.obj.scale.set(p.base.x * (1 + w), p.base.y * (1 - w), p.base.z * (1 + w));
      if (t >= 1) { p.obj.scale.copy(p.base); punches.splice(i, 1); }
    }
  }

  return {
    /** Load the effect definitions (content/effects.js). */
    use(defs) { effects = defs; },
    /** Play a named effect. ctx: { x, y, z, target, from, to, text, color, duration, ... } */
    play(name, ctx = {}) {
      const def = effects[name];
      if (!def) { console.warn('vfx: no effect', name); return; }
      for (const layer of def.layers || []) {
        const delay = pick(layer.delay ?? 0, ctx);
        if (delay > 0) pending.push({ at: delay, layer, c: ctx }); else run(layer, ctx);
      }
    },
    names: () => Object.keys(effects),
    update(dt) { step(dt); },
    /** The camera offset this frame, for screen shake. */
    shakeOffset() {
      if (shake.left <= 0) return null;
      shake.left -= 1 / 60;
      const k = Math.max(0, shake.left / shake.time) * shake.amount;
      return new THREE.Vector3(rnd(-k, k), rnd(-k, k) * 0.6, rnd(-k, k));
    },
    clear() {
      for (const p of Object.values(pools)) { p.items = []; p.mesh.count = 0; }
      for (const r of rings) { scene.remove(r.m); r.m.material.dispose(); }
      rings.length = 0; punches.length = 0; pending.length = 0;
    },
  };
}
