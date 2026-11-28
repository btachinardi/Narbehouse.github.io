/** Babur's railway (docs/STORY.md). Every level of the world has a loop of track round its
 *  blocks, laid long ago and now buried in grass: mowing uncovers it. Each loop joins the
 *  network at a junction. Babur can only run on loops whose land is open, so at first it is
 *  stuck on the home loop; each new level switches one more junction to green.
 *
 *  Babur's route is a tour of the open network: round each loop, out along a spur to the
 *  next loop and round it, and back. Babur stops and waits whenever Mo is near the track
 *  ahead, so a moving train never asks a player for quick reactions. */
import * as THREE from 'three';
import { build } from '../kit/build.js';
import { toonMaterial } from '../kit/toon.js';
import { MODELS } from '../content/models.js';
import { MATERIALS } from '../content/materials.js';
import { BLOCK } from '../content/world.js';
import { blockCenter, stationFloors, FLOOR_DEPTH } from './terrain.js';
import { LEVELS } from './world.js';
import { Spring } from '../engine/anim.js';

const STEP = 0.5;          // metres between route samples
const SPEED = 1.6;         // Babur's cruising speed
const INSET = 1.8;         // how far inside the level's blocks the loop runs
const INSET_FLOOR = FLOOR_DEPTH + 0.65;   // on a side with a station floor: clear of it
const CAR_GAP = 1.95;      // distance from the loco to its flatcar

/** A closed rounded rectangle round a level's blocks, as points every STEP metres. */
function loopFor(blocks) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const b of blocks) {
    const [x, z] = blockCenter(...b);
    x0 = Math.min(x0, x - BLOCK / 2); x1 = Math.max(x1, x + BLOCK / 2); z0 = Math.min(z0, z - BLOCK / 2); z1 = Math.max(z1, z + BLOCK / 2);
  }
  // A side with a station's stone floor on it runs further in, so Babur never parks on a pad.
  const floors = stationFloors();
  const hits = (ax0, ax1, az0, az1) => floors.some(f => f.x1 > ax0 && f.x0 < ax1 && f.z1 > az0 && f.z0 < az1);
  const inN = hits(x0, x1, z0, z0 + INSET_FLOOR) ? INSET_FLOOR : INSET, inS = hits(x0, x1, z1 - INSET_FLOOR, z1) ? INSET_FLOOR : INSET;
  const inW = hits(x0, x0 + INSET_FLOOR, z0, z1) ? INSET_FLOOR : INSET, inE = hits(x1 - INSET_FLOOR, x1, z0, z1) ? INSET_FLOOR : INSET;
  x0 += inW; x1 -= inE; z0 += inN; z1 -= inS;
  const r = Math.min(2.2, (x1 - x0) / 3, (z1 - z0) / 3);
  const path = new THREE.Path();
  path.moveTo(x0 + r, z0);
  path.lineTo(x1 - r, z0); path.quadraticCurveTo(x1, z0, x1, z0 + r);
  path.lineTo(x1, z1 - r); path.quadraticCurveTo(x1, z1, x1 - r, z1);
  path.lineTo(x0 + r, z1); path.quadraticCurveTo(x0, z1, x0, z1 - r);
  path.lineTo(x0, z0 + r); path.quadraticCurveTo(x0, z0, x0 + r, z0);
  const len = path.getLength(), n = Math.max(12, Math.round(len / STEP));
  return path.getSpacedPoints(n).slice(0, n).map(p => [p.x, p.y]);
}

const dist2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
const line = (a, b) => {
  const n = Math.max(1, Math.round(Math.sqrt(dist2(a, b)) / STEP)), out = [];
  for (let i = 1; i < n; i++) out.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]);
  return out;
};

/** The whole network, open or not: one loop per level, each joined to an earlier loop by a
 *  spur from its nearest point. */
export function buildNetwork() {
  const loops = LEVELS.map((blocks, i) => ({ i, points: loopFor(blocks), children: [] }));
  for (let i = 1; i < loops.length; i++) {
    let best = null;
    for (let j = 0; j < i; j++) for (let a = 0; a < loops[j].points.length; a += 2) for (let b = 0; b < loops[i].points.length; b += 2) {
      const d = dist2(loops[j].points[a], loops[i].points[b]);
      if (!best || d < best.d) best = { d, parent: j, at: a, entry: b };
    }
    const L = loops[i];
    L.parent = best.parent; L.entry = best.entry; L.at = best.at;
    L.spur = line(loops[best.parent].points[best.at], L.points[best.entry]);
    loops[best.parent].children.push(L);
  }
  return loops;
}

/** Babur's tour over the loops whose index is below `open`. */
function tour(loops, open) {
  const out = [];
  const walk = (L, start) => {
    const n = L.points.length;
    for (let k = 0; k <= n; k++) {
      const idx = (start + k) % n;
      out.push(L.points[idx]);
      if (k === n) break;
      for (const c of L.children) if (c.i < open && c.at === idx) {
        out.push(...c.spur);
        walk(c, c.entry);
        out.push(...[...c.spur].reverse());
        out.push(L.points[idx]);
      }
    }
  };
  walk(loops[0], 0);
  return out;
}

export function createRailway(scene, world, { vfx, audio, onWait }) {
  const loops = buildNetwork();
  const height = (x, z) => world.height(x, z);

  /* ── the rails: sleepers and two rails along every loop and spur, one mesh each ── */
  const segments = [];
  for (const L of loops) {
    const pts = L.points;
    for (let k = 0; k < pts.length; k++) segments.push([pts[k], pts[(k + 1) % pts.length]]);
    if (L.spur) { const s = [loops[L.parent].points[L.at], ...L.spur, L.points[L.entry]]; for (let k = 0; k + 1 < s.length; k++) segments.push([s[k], s[k + 1]]); }
  }
  const sleeperGeo = new THREE.BoxGeometry(0.95, 0.06, 0.16), railGeo = new THREE.BoxGeometry(0.06, 0.07, 1);
  const sleepers = new THREE.InstancedMesh(sleeperGeo, toonMaterial(MATERIALS.wood, '#8a5a33'), segments.length);
  const rails = new THREE.InstancedMesh(railGeo, toonMaterial(MATERIALS.metal, '#aab6c2'), segments.length * 2);
  const o = new THREE.Object3D();
  segments.forEach(([a, b], i) => {
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ang = Math.atan2(b[0] - a[0], b[1] - a[1]), len = Math.sqrt(dist2(a, b));
    const y = height(mx, mz);
    o.position.set(mx, y + 0.03, mz); o.rotation.set(0, ang, 0); o.scale.set(1, 1, 1); o.updateMatrix();
    sleepers.setMatrixAt(i, o.matrix);
    for (const side of [-1, 1]) {
      o.position.set(mx + Math.cos(ang) * 0.33 * side, y + 0.08, mz - Math.sin(ang) * 0.33 * side);
      o.scale.set(1, 1, len + 0.02); o.updateMatrix();
      rails.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), o.matrix);
    }
  });
  scene.add(sleepers, rails);

  /* ── junction stands: red while shut, green once the land beyond is open ── */
  const stands = loops.slice(1).map(L => {
    const [x, z] = loops[L.parent].points[L.at], made = build(MODELS.junction, { seed: L.i });
    const away = Math.atan2(L.points[L.entry][0] - x, L.points[L.entry][1] - z);
    made.root.position.set(x + Math.cos(away) * 0.9, height(x, z), z - Math.sin(away) * 0.9);
    made.root.rotation.y = away;
    scene.add(made.root);
    return { L, made, open: false, swing: new Spring(-35, { stiffness: 60, damping: 6 }) };
  });

  /* ── Babur and its flatcar ── */
  const loco = build(MODELS.babur, { seed: 1 }), car = build(MODELS.flatcar, { seed: 2 });
  scene.add(loco.root, car.root);
  let route = [], lengths = [], total = 1, s = 0, speed = 0, openCount = 0, tooted = false, puff = 0, talking = false;

  function setOpen(count, announce) {
    openCount = Math.max(1, Math.min(loops.length, count));
    const here = route.length ? at(s) : null;
    route = tour(loops, openCount);
    lengths = [0];
    for (let k = 1; k < route.length; k++) lengths.push(lengths[k - 1] + Math.sqrt(dist2(route[k - 1], route[k])));
    total = Math.max(1, lengths[lengths.length - 1]);
    if (here) {   // keep Babur where it was on the new route
      let best = 0, bd = Infinity;
      route.forEach((p, k) => { const d = dist2(p, here); if (d < bd) { bd = d; best = k; } });
      s = lengths[best];
    }
    for (const st of stands) {
      const want = st.L.i < openCount;
      if (want && !st.open) {
        st.open = true;
        st.swing.target = 35;
        st.made.parts.lamp.children[0].material = toonMaterial(MATERIALS.glow, '#7dff8a');
        if (announce) { vfx.play('junction', { target: st.made.root }); }
      } else if (!want) st.swing.target = -35;
    }
  }

  function at(d) {
    d = ((d % total) + total) % total;
    let lo = 0, hi = lengths.length - 1;
    while (lo < hi - 1) { const m = (lo + hi) >> 1; if (lengths[m] <= d) lo = m; else hi = m; }
    const k = (d - lengths[lo]) / Math.max(1e-6, lengths[hi] - lengths[lo]);
    return [route[lo][0] + (route[hi][0] - route[lo][0]) * k, route[lo][1] + (route[hi][1] - route[lo][1]) * k];
  }

  function place(model, d) {
    const p = at(d), q = at(d + 0.4), r = at(d - 0.4);
    const y = height(p[0], p[1]);
    model.position.set(p[0], y, p[1]);
    model.rotation.set(-Math.atan2(height(q[0], q[1]) - height(r[0], r[1]), 0.8), Math.atan2(q[0] - r[0], q[1] - r[1]), 0, 'YXZ');
  }

  /** Is Mo close to the track just ahead of Babur? Then Babur waits. */
  function blocked(mo) {
    for (let d = 0.6; d < 4.5; d += 0.5) { const p = at(s + d); if (dist2(p, [mo.x, mo.z]) < 2.6 * 2.6) return true; }
    const p = at(s - CAR_GAP - 1.2);
    return dist2(p, [mo.x, mo.z]) < 1.2;
  }

  return {
    loops,
    setOpen,
    get position() { return at(s); },
    /** Which way Babur faces (a yaw, like Mo's heading). */
    get heading() { const q = at(s + 0.4), r = at(s - 0.4); return Math.atan2(q[0] - r[0], q[1] - r[1]); },
    talk(on) { talking = on; },
    whistle() { vfx.play('whistle', { target: loco.root }); },
    /** Put Babur at a point of its route nearest (x, z) and hold it there (cutscenes). */
    parkNear(x, z) {
      let best = 0, bd = Infinity;
      route.forEach((p, k) => { const d = dist2(p, [x, z]); if (d < bd) { bd = d; best = k; } });
      s = lengths[best]; speed = 0;
    },
    /** Obstacles for Mo's collision: the loco and the car. */
    obstacles() {
      const a = at(s), b = at(s - CAR_GAP);
      return [{ x: a[0], z: a[1], r: 0.75, kind: 'train' }, { x: b[0], z: b[1], r: 0.7, kind: 'train' }];
    },
    update(dt, t, mo, frozen) {
      if (!frozen) {
        const stop = mo && blocked(mo);
        speed += ((stop ? 0 : SPEED) - speed) * Math.min(1, dt * (stop ? 4 : 1));
        if (stop && !tooted && speed < 0.4) { tooted = true; audio.play('toot', 0.4); onWait?.(); }
        if (!stop) tooted = false;
        s += speed * dt;
        if (speed > 0.3 && (puff -= dt) < 0) {
          puff = 0.9 / Math.max(0.5, speed);
          vfx.play('steam', { target: loco.parts.chimney, y: 0.5 });
        }
      }
      place(loco.root, s); place(car.root, s - CAR_GAP);
      for (const m of [loco, car]) for (const k of ['wheel', 'wheel-mirror', 'wheelB', 'wheelB-mirror']) if (m.parts[k]) m.parts[k].rotation.x += speed * dt / 0.2;
      // The lamp is Babur's face: it pulses while Babur talks.
      loco.parts.lamp.scale.setScalar(talking ? 1.25 + Math.abs(Math.sin(t * 9)) * 0.35 : 1 + Math.sin(t * 3) * 0.04);
      for (const st of stands) st.made.parts.lever.rotation.z = st.swing.update(dt) * Math.PI / 180;
    },
    /** For cutscenes: where the junction of a given loop stands. */
    junctionOf(i) { const st = stands.find(x => x.L.i === i); return st ? st.made.root.position : null; },
    loco: loco.root,
    dispose() {
      scene.remove(sleepers, rails, loco.root, car.root);
      for (const st of stands) scene.remove(st.made.root);
      sleeperGeo.dispose(); railGeo.dispose();
    },
  };
}
