/** Rigs: physical secondary motion for built models, using the parts they name.
 *
 *  A rig spec lists joints by part name:
 *    jiggle: { antenna: { stiffness, damping, amount, max } }  tilts against acceleration
 *    wheels: { names: ['wheelF', ...], radius }                rolls by distance travelled
 *    bounce: { heap: { stiffness, damping } }                  squash and stretch on kicks
 *  Joints are ordinary parts; give the part a pivot (a parent group at the hinge) and the rig
 *  swings it there. Call rig.update(dt, { distance }) each frame, rig.kick(name, amount) on
 *  impacts. Nothing here knows what the model is, so any prop can be rigged. */
import * as THREE from 'three';
import { Spring } from './anim.js';

const tmpP = new THREE.Vector3(), tmpQ = new THREE.Quaternion();

class Jiggle {
  constructor(node, { stiffness = 90, damping = 7, amount = 0.04, max = 0.7 } = {}) {
    this.node = node; this.amount = amount; this.max = max;
    this.x = new Spring(0, { stiffness, damping });
    this.z = new Spring(0, { stiffness, damping });
    this.base = node.rotation.clone();
    this.prev = null; this.vel = new THREE.Vector3();
  }
  update(dt) {
    const parent = this.node.parent;
    if (!parent || dt <= 0) return;
    parent.getWorldPosition(tmpP);
    if (!this.prev) { this.prev = tmpP.clone(); return; }
    const v = tmpP.clone().sub(this.prev).divideScalar(dt);
    const a = v.clone().sub(this.vel).divideScalar(dt);
    this.vel.copy(v); this.prev.copy(tmpP);
    // Acceleration in the parent's own frame: lean back when speeding up, out on turns.
    parent.getWorldQuaternion(tmpQ);
    a.applyQuaternion(tmpQ.invert());
    const lim = v => Math.max(-this.max, Math.min(this.max, v));
    this.x.target = lim(-a.z * this.amount);
    this.z.target = lim(a.x * this.amount);
    this.node.rotation.x = this.base.x + this.x.update(dt);
    this.node.rotation.z = this.base.z + this.z.update(dt);
  }
  kick(v) { this.x.kick(v * (Math.random() < 0.5 ? -1 : 1)); this.z.kick(v * (Math.random() - 0.5)); }
}

class Bounce {
  constructor(node, { stiffness = 160, damping = 9 } = {}) {
    this.node = node; this.s = new Spring(0, { stiffness, damping }); this.base = node.scale.clone();
  }
  update(dt) {
    const k = this.s.update(dt);
    this.node.scale.set(this.base.x * (1 + k * 0.5), this.base.y * (1 - k), this.base.z * (1 + k * 0.5));
  }
  kick(v) { this.s.kick(v); }
  setBase(v) { this.base.copy(v); }
}

export function createRig(parts, spec = {}) {
  const joints = {};
  for (const [name, opts] of Object.entries(spec.jiggle || {})) if (parts[name]) joints[name] = new Jiggle(parts[name], opts);
  for (const [name, opts] of Object.entries(spec.bounce || {})) if (parts[name]) joints[name] = new Bounce(parts[name], opts);
  const wheels = (spec.wheels?.names || []).flatMap(n => [parts[n], parts[n + '-mirror']]).filter(Boolean);
  const radius = spec.wheels?.radius || 0.2;
  return {
    joints,
    update(dt, { distance = 0 } = {}) {
      for (const j of Object.values(joints)) j.update(dt);
      for (const w of wheels) for (const c of w.children) c.rotation.y += distance / radius;
    },
    kick(name, amount = 3) { joints[name]?.kick(amount); },
    kickAll(amount = 3) { for (const j of Object.values(joints)) j.kick(amount); },
  };
}
