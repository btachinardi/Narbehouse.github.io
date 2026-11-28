/** Mo the mower, steered by the player, and the helper sheep, which work by themselves. */
import * as THREE from 'three';
import { build } from '../kit/build.js';
import { MODELS } from '../content/models.js';
import { createRig } from '../engine/rig.js';
import { makeToonMaterial } from '../kit/toon.js';
import { MATERIALS } from '../content/materials.js';

const shadowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  grd.addColorStop(0, 'rgba(10,30,10,0.55)'); grd.addColorStop(1, 'rgba(10,30,10,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();

/** A soft round shadow under something. */
export function blobShadow(radius) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  m.renderOrder = 1;
  return m;
}

const UP = new THREE.Vector3(0, 1, 0), tmpN = new THREE.Vector3(), yawQ = new THREE.Quaternion(), rollQ = new THREE.Quaternion();
const Z = new THREE.Vector3(0, 0, 1);

/** Lean a model onto the ground's slope (smoothly), facing `heading`, with an optional roll. */
function standOn(model, tilt, target, world, x, z, heading, dt, roll = 0) {
  const n = world.terrain ? world.terrain.normal(x, z) : [0, 1, 0];
  target.setFromUnitVectors(UP, tmpN.set(n[0], n[1], n[2]));
  tilt.slerp(target, Math.min(1, dt * 8));
  model.quaternion.copy(tilt).multiply(yawQ.setFromAxisAngle(UP, heading));
  if (roll) model.quaternion.multiply(rollQ.setFromAxisAngle(Z, roll));
}
export const groundAt = (world, x, z) => (world.height ? world.height(x, z) : 0);

const angleTo = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Turn toward a point at `rate`, then step forward. Returns the distance left. */
function seek(actor, tx, tz, dt, speed, rate) {
  const diff = angleTo(actor.heading, Math.atan2(tx - actor.x, tz - actor.z));
  actor.heading += Math.max(-rate * dt, Math.min(rate * dt, diff));
  const slow = 1 - Math.min(0.6, Math.abs(diff) / Math.PI);
  actor.x += Math.sin(actor.heading) * speed * slow * dt;
  actor.z += Math.cos(actor.heading) * speed * slow * dt;
  return Math.hypot(tx - actor.x, tz - actor.z);
}

/** Fence geometry: Mo's centre stays this far inside the lawn edge, so the deck still
 *  reaches the last row of grass. Hitting the fence head-on stuns; a glancing touch slides. */
export const FENCE_INSET = 0.3;
const STUN_SECONDS = 1.6;
const HEAD_ON = Math.cos(50 * Math.PI / 180);   // closer to straight-on than 50 degrees stuns

/** Mo, the robot mower. Mo always drives forward; the player turns it left or right.
 *  Two things can take the wheel for a while: docking at a station, and Homing. */
export class Mower {
  constructor(scene, field) {
    const made = build(MODELS.mower, { seed: 7 });
    this.made = made;
    this.model = made.root;
    this.deck = made.parts.deck;
    this.bulb = made.parts.bulb;
    this.body = made.parts.body;
    // The grass in the bin, heaped on Mo's back. It grows with the load.
    this.heap = build({ id: 'heap', parts: [{ shape: 'blob', size: [0.36, 0.2, 0.32], material: 'leafy', color: '#7fd45a' }] }, { seed: 11 }).root;
    this.heap.position.set(0, 0.86, -0.08);
    this.heapMat = makeToonMaterial(MATERIALS.leafy, '#7fd45a');   // its own: it changes colour with the load
    this.heap.children[0].children[0].material = this.heapMat;
    this.model.add(this.heap);
    // Secondary motion: the antenna sways against acceleration, the wheels roll, the heap
    // squashes when kicked (a bump, a gulp at the Extractor).
    this.rig = createRig({ ...made.parts, heap: this.heap.children[0] }, {
      jiggle: { antenna: { stiffness: 70, damping: 5, amount: 0.12, max: 0.8 } },
      bounce: { heap: { stiffness: 180, damping: 8 } },
      wheels: { names: ['wheelF', 'wheelB'], radius: 0.2 },
    });
    this.lastX = 0; this.lastZ = 0;
    this.tilt = new THREE.Quaternion(); this.tiltTarget = new THREE.Quaternion();
    this.shadow = blobShadow(0.9);
    scene.add(this.model, this.shadow);
    this.scene = scene;
    this.spin = 0;
    this.bump = 0;
    this.reset(field);
  }

  /** Put Mo in the world: at a saved spot, or at `start` facing north. */
  reset(world, saved, start = [0, 0]) {
    this.world = world;
    this.x = saved?.x ?? start[0];
    this.z = saved?.z ?? start[1];
    this.heading = saved?.heading ?? Math.PI;
    this.stun = 0;
    this.stunFrom = 0; this.stunTo = 0;
    this.dock = null;
    this.home = null;
  }
  save() { return { x: this.x, z: this.z, heading: this.heading }; }

  /** In a pond: the rescue owns Mo's position until rescued(). lift: how high Mo is held. */
  startRescue(level) { this.rescue = true; this.liftAbs = level - 0.32; this.stun = 0; }
  rescued(heading) { this.rescue = false; this.liftAbs = null; this.heading = heading; this.pond = null; }

  /** Roll onto a pad's centre and stay there until undock(). */
  dockAt(x, z) { this.dock = { x, z, settled: false }; this.stun = 0; }
  /** Leave a pad, facing `heading`. */
  undock(heading) { this.dock = null; this.heading = heading; }
  get docked() { return !!this.dock; }
  get settled() { return !!this.dock?.settled; }
  /** Homing: drive by itself to (x, z), or null to give the wheel back. */
  homeTo(target) { this.home = target; }

  /** steer: -1 left, 0 straight, 1 right. Returns how far Mo moved and any fence event. */
  update(dt, stats, boost, steer) {
    if (this.rescue) return { moving: false, event: null };
    if (this.dock) {
      if (!this.dock.settled && seek(this, this.dock.x, this.dock.z, dt, stats.speed * 0.8, 6) < 0.08) {
        this.x = this.dock.x; this.z = this.dock.z; this.dock.settled = true;
      }
      return { moving: !this.dock.settled, event: null };
    }
    if (this.stun > 0) {
      this.stun = Math.max(0, this.stun - dt);
      const k = 1 - this.stun / STUN_SECONDS, ease = k * k * (3 - 2 * k);
      this.heading = this.stunFrom + (this.stunTo - this.stunFrom) * ease;
      return { moving: false, event: null };
    }
    if (this.home) {
      const diff = angleTo(this.heading, Math.atan2(this.home[0] - this.x, this.home[1] - this.z));
      steer = Math.abs(diff) < 0.05 ? 0 : -Math.sign(diff);
    }
    this.heading -= steer * stats.turnRate * (this.home ? 1.6 : 1) * dt;
    return { moving: true, event: this.drive(dt, stats, stats.speed * boost) };
  }

  /** Step forward, meeting the fence: head-on stuns (unless Soft Bumper), glancing slides.
   *  The fence is wherever the open land ends (World.free), so it can have any shape. */
  drive(dt, stats, speed) {
    const w = this.world, dx = Math.sin(this.heading), dz = Math.cos(this.heading);
    let nx = this.x + dx * speed * dt, nz = this.z + dz * speed * dt;
    let event = null;
    const hits = [];
    // Somewhere it should not be (an old save, a test): drive freely until back inside.
    if (!w.free(nx, nz) && w.free(this.x, this.z)) {
      // Which way is blocked: the x step, the z step, or only the corner between them.
      const xBlocked = !w.free(nx, this.z), zBlocked = !w.free(this.x, nz);
      if (xBlocked) hits.push([-Math.sign(dx), 0]);
      if (zBlocked) hits.push([0, -Math.sign(dz)]);
      if (!hits.length) hits.push(Math.abs(dx) > Math.abs(dz) ? [-Math.sign(dx), 0] : [0, -Math.sign(dz)]);
    }
    if (hits.length) {
      // How straight-on: 1 is facing the fence, 0 is running along it.
      const into = Math.max(...hits.map(([a, b]) => -(dx * a + dz * b)));
      for (const [a, b] of hits) { if (a) nx = this.x; if (b) nz = this.z; }
      if (!w.free(nx, nz)) { nx = this.x; nz = this.z; }
      if (into > HEAD_ON && !stats.softBumper && !this.home) event = this.bonk(hits);
      else {
        // Glancing: slide along the fence and turn gently until parallel to it. Head-on with
        // Soft Bumper, pick the way along the fence that is closest to where Mo was going.
        const [a, b] = hits[0], tx = -b, tz = a;  // along the fence
        this.contact = [nx - a * FENCE_INSET, nz - b * FENCE_INSET];  // where Mo touches it
        const along = dx * tx + dz * tz >= 0 ? 1 : -1;
        const want = Math.atan2(tx * along, tz * along);
        this.heading += angleTo(this.heading, want) * Math.min(1, dt * (into > HEAD_ON ? 10 : 6));
        event = 'slide';
      }
    }
    this.x = nx; this.z = nz;
    return this.meetObstacles(stats) || event;
  }

  /** Rocks and animals bump like the fence: head-on stuns, glancing slides around them.
   *  Ponds take Mo in (the rescue bot comes), unless Ponds is set to Bump. */
  meetObstacles(stats) {
    const list = [...this.world.obstaclesNear(this.x, this.z), ...(this.critters || [])];
    for (const o of list) {
      const dx = this.x - o.x, dz = this.z - o.z, d = Math.hypot(dx, dz), reach = o.r + 0.42;
      if (d >= reach) continue;
      if (o.kind === 'pond' && this.pondMode !== 'bump') {
        if (d > o.r - 0.25) continue;    // Mo rolls in until it is properly in the water
        this.pond = o;
        return 'splash';
      }
      const nxn = dx / (d || 1), nzn = dz / (d || 1);
      this.x = o.x + nxn * reach; this.z = o.z + nzn * reach;
      const into = -(Math.sin(this.heading) * nxn + Math.cos(this.heading) * nzn);
      this.contact = [o.x + nxn * o.r, o.z + nzn * o.r];
      this.bumped = o;
      if (into > HEAD_ON && !stats.softBumper && !this.home) return this.bonk([[nxn, nzn]]);
      const tx = -nzn, tz = nxn, along = Math.sin(this.heading) * tx + Math.cos(this.heading) * tz >= 0 ? 1 : -1;
      this.heading += angleTo(this.heading, Math.atan2(tx * along, tz * along)) * 0.25;
      return 'slide';
    }
    return null;
  }

  /** A head-on hit: stop, spin round, and end up facing away from the fence. */
  bonk(hits) {
    let ax = 0, az = 0;
    for (const [a, b] of hits) { ax += a; az += b; }
    const away = Math.atan2(ax, az) + (Math.random() - 0.5) * 0.9;
    this.stun = STUN_SECONDS;
    this.stunFrom = this.heading;
    let delta = angleTo(this.heading, away);
    delta += delta >= 0 ? Math.PI * 2 : -Math.PI * 2;   // one full twirl on the way round
    this.stunTo = this.heading + delta;
    this.bump = 1;
    this.rig?.kickAll(6);
    return 'bonk';
  }

  get stunned() { return this.stun > 0; }
  get stripe() { return Math.sin(this.heading) > 0 ? 1 : 0; }

  /** Visuals only. load: 0..1 of the bin; color: the main grass colour in it. */
  animate(dt, t, { cutting, radius, load, color, charged, zooming }) {
    const step = Math.hypot(this.x - this.lastX, this.z - this.lastZ);
    this.lastX = this.x; this.lastZ = this.z;
    this.rig.update(dt, { distance: step < 1 ? step : 0 });
    this.spin = Math.max(0, this.spin - dt);
    this.bump = Math.max(0, this.bump - dt * 2.5);
    const twirl = this.spin > 0 ? (1 - this.spin / 0.9) * Math.PI * 4 : 0;
    const hop = this.bump * this.bump * 0.35;
    const floating = this.rescue && this.liftAbs !== null && this.liftAbs < groundAt(this.world, this.x, this.z) + 0.5;
    const ground = this.liftAbs !== null && this.liftAbs !== undefined
      ? this.liftAbs + (floating ? Math.sin(t * 3) * 0.04 : 0)
      : groundAt(this.world, this.x, this.z) + Math.abs(Math.sin(t * 14)) * 0.025 * (cutting ? 1 : 0.3) + hop;
    this.model.position.set(this.x, ground, this.z);
    standOn(this.model, this.tilt, this.tiltTarget, this.world, this.x, this.z, this.heading + twirl, dt,
      this.rescue ? Math.sin(t * 2.2) * (floating ? 0.12 : 0.05) : 0);
    this.model.scale.setScalar(Math.max(1, radius / 0.5) ** 0.3 * (this.frameScale || 1));
    this.deck.rotation.y += this.asleep ? 0 : dt * (this.spin > 0 ? 60 : cutting ? 22 : 3);
    this.blinkLids(dt);
    this.body.rotation.z = this.stun > 0 ? Math.sin(t * 22) * 0.08 : Math.sin(t * 9) * 0.015;
    this.heap.visible = load > 0.01;
    const h = 0.25 + load * 1.1;
    this.heap.scale.set(0.6 + load * 0.55, h, 0.6 + load * 0.5);
    this.heap.position.y = 0.8 + h * 0.08;
    this.heapMat.color.set(color || '#7fd45a');
    const lit = (charged || zooming) && !this.asleep;
    this.bulb.scale.setScalar(lit ? 1.2 + 0.2 * Math.sin(t * 6) : 0.85);
    this.bulb.children[0].material.emissiveIntensity = this.asleep ? 0 : lit ? 2.2 : 0.6;
    this.shadow.position.set(this.x, groundAt(this.world, this.x, this.z) + 0.04, this.z);
    this.shadow.visible = !this.rescue;
  }

  turbo() { this.spin = 0.9; this.bump = 0.6; this.rig.kickAll(4); }
  /** Wear gear (content/gear.js): blade and deck colours, paint, and size. */
  setLook(look = {}) {
    const meshOf = node => node?.children?.find(c => c.isMesh);
    const [disc, bar] = this.deck.children;
    if (look.disc) meshOf(disc).material = makeToonMaterial(MATERIALS.metal, look.disc);
    if (look.blade) meshOf(bar).material = look.glow ? makeToonMaterial({ ...MATERIALS.glow, shade: { ...MATERIALS.glow.shade, glow: look.glow } }, look.blade) : makeToonMaterial(MATERIALS.metal, look.blade);
    if (look.body) {
      const paint = makeToonMaterial(MATERIALS.painted, look.body);
      meshOf(this.body).material = paint;
      for (const lid of this.made.parts.lids?.children || []) { const m = meshOf(lid); if (m && !lid.name.startsWith('lash')) m.material = paint; }
    }
    this.frameScale = look.scale || 1;
  }

  /** Asleep: eyes shut, bulb dark, deck still (the wake-up scene). Waking gives a little hop
   *  and a double blink. */
  sleep(on) {
    if (this.asleep && !on) { this.bump = 0.8; this.rig.kickAll(5); this.blinks = [0.55, 0.95]; }
    this.asleep = on;
    if (on) this.lid = 1;
  }

  /** The eyelids: shut while asleep, else a quick blink every few seconds. A blink closes
   *  and opens in 0.18 s, so it reads as a blink and never as a squint. */
  blinkLids(dt) {
    const lids = this.made?.parts?.lids;
    if (!lids) return;
    this.lid ??= 0;
    this.blinks ??= [];
    this.blinkClock = (this.blinkClock ?? 3) - dt;
    if (this.blinkClock <= 0) { this.blinks.push(0); this.blinkClock = 2.5 + Math.random() * 3.5; }
    let want = 0, active = false;
    for (let i = this.blinks.length - 1; i >= 0; i--) {
      const b = (this.blinks[i] -= dt);
      if (b < -0.18) { this.blinks.splice(i, 1); continue; }
      if (b <= 0) { active = true; want = Math.max(want, Math.sin(Math.PI * -b / 0.18)); }
    }
    // Asleep the lids sink shut; on waking they lift slowly, then blinks snap.
    this.inBlink = active && !this.asleep && (this.inBlink || this.lid < 0.1);
    if (this.inBlink) this.lid = want;
    else this.lid += ((this.asleep ? 1 : 0) - this.lid) * Math.min(1, dt * (this.asleep ? 5 : 3.5));
    lids.scale.y = Math.max(0.001, this.lid);
    lids.visible = this.lid > 0.03;
  }
  /** A gulp at the Extractor pulls on the heap. */
  gulp() { this.rig.kick('heap', 2.5); }
}

/** A helper sheep. It eats grass until its belly is full, walks to the Extractor, empties
 *  its belly there for coins, and goes back to eating. */
export class Sheep {
  constructor(scene, world, rand, at) {
    this.model = build(MODELS.sheep, { seed: rand.int(1, 1e6) }).root;
    this.shadow = blobShadow(0.55);
    scene.add(this.model, this.shadow);
    this.scene = scene;
    this.rand = rand;
    this.field = world;
    this.x = at[0]; this.z = at[1];
    this.heading = rand.range(0, Math.PI * 2);
    this.target = null;
    this.munch = 0;
    this.phase = rand.range(0, 10);
    this.belly = { golden: 0 };
    this.state = 'eat';
    this.tilt = new THREE.Quaternion(); this.tiltTarget = new THREE.Quaternion();
  }

  get full() { return Object.values(this.belly).reduce((a, b) => a + b, 0); }

  /** Returns { cut } while eating, { deliver: belly } when it reaches the drop point. */
  update(dt, stats, drop) {
    const f = this.field;
    if (this.state === 'carry') {
      if (seek(this, drop[0], drop[1], dt, stats.sheepSpeed * 1.2, 3) < 0.4) {
        const belly = this.belly;
        this.belly = { golden: 0 };
        this.state = 'eat';
        this.target = null;
        return { deliver: belly };
      }
      return {};
    }
    if (this.munch > 0) { this.munch -= dt; return { cut: f.cut(this.x, this.z, 0.3, this.heading > 0 ? 1 : 0) }; }
    if (!this.target || f.isCutAt(this.target[0], this.target[1])) {
      this.target = f.randomUncut(this.rand, [this.x, this.z], 3);
      if (!this.target) { if (this.full) this.state = 'carry'; return {}; }
    }
    if (seek(this, this.target[0], this.target[1], dt, stats.sheepSpeed, 3) < 0.25) this.munch = this.rand.range(0.4, 1.1);
    return { cut: f.cut(this.x, this.z, 0.28, Math.sin(this.heading) > 0 ? 1 : 0) };
  }

  eat(cut, stats) {
    for (const [id, n] of Object.entries(cut.byGrass)) this.belly[id] = (this.belly[id] || 0) + n;
    this.belly.golden += cut.golden;
    if (this.full >= stats.sheepBelly) this.state = 'carry';
  }

  animate(t, stats) {
    const p = t * 7 + this.phase;
    const eating = this.munch > 0 && this.state === 'eat';
    const g = groundAt(this.field, this.x, this.z);
    this.model.position.set(this.x, g + (eating ? 0 : Math.abs(Math.sin(p)) * 0.06), this.z);
    standOn(this.model, this.tilt, this.tiltTarget, this.field, this.x, this.z, this.heading, 1 / 60);
    if (eating) this.model.rotateX(0.18 + Math.sin(p * 1.5) * 0.04);
    const round = 1 + Math.min(1, this.full / stats.sheepBelly) * 0.25;
    this.model.scale.set(round, 1, round);
    this.shadow.position.set(this.x, g + 0.04, this.z);
  }

  dispose() { this.scene.remove(this.model, this.shadow); }
}
