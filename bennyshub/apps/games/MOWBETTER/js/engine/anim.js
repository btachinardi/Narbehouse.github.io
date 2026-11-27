/** Motion building blocks: easing, tweens, springs and paths.
 *
 *   tweens.to(obj, { x: 2 }, { duration, ease, delay })  animate numeric properties
 *   tweens.run(k => ..., { duration, ease })              drive anything from 0..1
 *   new Spring(value, { stiffness, damping })            physical follow-through: set .target
 *   new Spring3(vec3, opts)                              the same for a Vector3
 *   track(curve)                                         a path with positions by distance
 *   bezierTrack(points)                                  a smooth path through control points
 *
 *  Springs give secondary motion its weight: a wobbling antenna, a jiggling heap, a sign that
 *  swings after a bump. Tweens give exact, timed moves. Tracks carry things along a route
 *  (a gulp of grass along the Extractor pipe), so an animation only slides one number. */
import * as THREE from 'three';

export const ease = {
  linear: t => t,
  inQuad: t => t * t,
  outQuad: t => 1 - (1 - t) * (1 - t),
  inOutQuad: t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  inCubic: t => t * t * t,
  outCubic: t => 1 - (1 - t) ** 3,
  inOutCubic: t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  inOutSine: t => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: t => { const c = 1.70158; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; },
  outElastic: t => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI / 3)) + 1),
  outBounce: t => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};

export class Tweens {
  constructor() { this.list = []; }
  /** Call fn(k) with k going 0..1 (eased) over `duration` seconds. Returns a handle with stop(). */
  run(fn, { duration = 0.5, ease: e = ease.outCubic, delay = 0, onDone } = {}) {
    const t = { fn, duration, e, delay, life: 0, onDone, stopped: false, stop() { this.stopped = true; } };
    this.list.push(t);
    return t;
  }
  /** Animate numeric properties of obj to the given values. */
  to(obj, values, opts = {}) {
    const from = {};
    for (const k of Object.keys(values)) from[k] = obj[k];
    return this.run(k => { for (const p of Object.keys(values)) obj[p] = from[p] + (values[p] - from[p]) * k; }, opts);
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const t = this.list[i];
      if (t.stopped) { this.list.splice(i, 1); continue; }
      if (t.delay > 0) { t.delay -= dt; continue; }
      t.life += dt;
      const k = Math.min(1, t.life / t.duration);
      t.fn(t.e(k));
      if (k >= 1) { this.list.splice(i, 1); t.onDone?.(); }
    }
  }
  clear() { this.list.length = 0; }
}

/** A damped spring. stiffness: how hard it pulls to the target; damping: how fast it settles
 *  (about 2 * sqrt(stiffness) settles without wobble; lower wobbles). */
export class Spring {
  constructor(value = 0, { stiffness = 120, damping = 10 } = {}) {
    this.value = value; this.target = value; this.velocity = 0;
    this.stiffness = stiffness; this.damping = damping;
  }
  kick(velocity) { this.velocity += velocity; }
  update(dt) {
    // Small fixed steps keep a stiff spring stable at low frame rates.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      const a = (this.target - this.value) * this.stiffness - this.velocity * this.damping;
      this.velocity += a * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
}

export class Spring3 {
  constructor(v = new THREE.Vector3(), opts) {
    this.x = new Spring(v.x, opts); this.y = new Spring(v.y, opts); this.z = new Spring(v.z, opts);
    this.value = v.clone();
  }
  set target(v) { this.x.target = v.x; this.y.target = v.y; this.z.target = v.z; }
  kick(v) { this.x.kick(v.x); this.y.kick(v.y); this.z.kick(v.z); }
  update(dt) { this.value.set(this.x.update(dt), this.y.update(dt), this.z.update(dt)); return this.value; }
}

/** A path you can sample by distance: at(u) and tangent(u) with u in 0..1 along its length. */
export function track(curve) {
  return {
    curve,
    length: curve.getLength(),
    at: (u, out = new THREE.Vector3()) => curve.getPointAt(Math.min(1, Math.max(0, u)), out),
    tangent: (u, out = new THREE.Vector3()) => curve.getTangentAt(Math.min(1, Math.max(0, u)), out),
  };
}

/** A smooth track through points [p0, c0, c1, p1, c2, c3, p2, ...]: cubic Bezier segments
 *  sharing their end points. Use it to lay pipes, flight paths and camera moves by hand. */
export function bezierTrack(points) {
  const path = new THREE.CurvePath();
  for (let i = 0; i + 3 < points.length; i += 3) path.add(new THREE.CubicBezierCurve3(points[i], points[i + 1], points[i + 2], points[i + 3]));
  return track(path);
}
