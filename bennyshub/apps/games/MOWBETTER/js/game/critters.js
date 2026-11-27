/** Animals that live in a block: ducks waddle, rabbits hop. Mo bumps them like the fence.
 *  Settings → Animals decides how they behave, so every player can pick their challenge:
 *    wander  they walk about their block (the hardest: Mo has to steer round moving things)
 *    still   they stay where they are, as obstacles that never move
 *    off     there are none */
import { build } from '../kit/build.js';
import { MODELS } from '../content/models.js';
import { blobShadow } from './actors.js';
import { BLOCK } from '../content/world.js';
import { blockCenter } from './terrain.js';

const SPEED = { duck: 0.45, rabbit: 0.6 };

export class Critter {
  constructor(scene, world, rand, spot) {
    this.kind = spot.model;
    this.made = build(MODELS[spot.model], { seed: rand.int(1, 1e6) });
    this.model = this.made.root;
    this.shadow = blobShadow(0.35);
    scene.add(this.model, this.shadow);
    this.scene = scene; this.world = world; this.rand = rand; this.block = spot.block;
    [this.cx, this.cz] = blockCenter(...spot.block);
    const p = this.pickSpot();
    this.x = p[0]; this.z = p[1];
    this.heading = rand.range(0, Math.PI * 2);
    this.target = null; this.rest = rand.range(0.5, 3); this.phase = rand.range(0, 10);
    this.r = 0.32; this.kindTag = 'critter';
    this.scare = 0;
  }

  /** A spot inside the block, clear of ponds and rocks. */
  pickSpot() {
    for (let i = 0; i < 20; i++) {
      const x = this.cx + this.rand.range(-BLOCK / 2 + 1, BLOCK / 2 - 1), z = this.cz + this.rand.range(-BLOCK / 2 + 1, BLOCK / 2 - 1);
      if (this.world.clear(x, z, 0.8)) return [x, z];
    }
    return [this.cx, this.cz];
  }

  /** Mo bumped into it: hop away from Mo. */
  startle(fromX, fromZ) {
    const a = Math.atan2(this.x - fromX, this.z - fromZ);
    this.target = [this.x + Math.sin(a) * 1.8, this.z + Math.cos(a) * 1.8];
    this.scare = 0.6; this.rest = 0;
  }

  update(dt, mode) {
    if (mode !== 'wander' && this.scare <= 0) return;
    this.scare = Math.max(0, this.scare - dt);
    if (this.rest > 0) { this.rest -= dt; return; }
    if (!this.target) this.target = this.pickSpot();
    const dx = this.target[0] - this.x, dz = this.target[1] - this.z, d = Math.hypot(dx, dz);
    if (d < 0.15) { this.target = null; this.rest = this.rand.range(1.5, 4); return; }
    const want = Math.atan2(dx, dz);
    this.heading += Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading)) * Math.min(1, dt * 4);
    const speed = SPEED[this.kind] * (this.scare > 0 ? 3 : 1);
    const nx = this.x + Math.sin(this.heading) * speed * dt, nz = this.z + Math.cos(this.heading) * speed * dt;
    // Stay in the home block and off the water.
    if (Math.abs(nx - this.cx) < BLOCK / 2 - 0.6 && Math.abs(nz - this.cz) < BLOCK / 2 - 0.6 && this.world.clear(nx, nz, 0.5)) { this.x = nx; this.z = nz; }
    else this.target = null;
  }

  animate(t, mode) {
    const moving = (mode === 'wander' || this.scare > 0) && this.rest <= 0;
    const p = t * (this.kind === 'rabbit' ? 9 : 7) + this.phase;
    const hop = this.kind === 'rabbit' ? Math.max(0, Math.sin(p)) * 0.12 : Math.abs(Math.sin(p)) * 0.03;
    const g = this.world.height(this.x, this.z);
    this.model.position.set(this.x, g + (moving ? hop : 0), this.z);
    this.model.rotation.set(0, this.heading, this.kind === 'duck' && moving ? Math.sin(p) * 0.12 : 0);
    const head = this.made.parts.head;
    if (head) head.rotation.x = moving ? 0 : Math.sin(t * 1.5 + this.phase) * 0.25 + 0.2;
    this.shadow.position.set(this.x, g + 0.04, this.z);
  }

  /** Obstacle shape for Mo's collision. */
  get obstacle() { return { x: this.x, z: this.z, r: this.r, kind: 'critter', critter: this }; }

  dispose() { this.scene.remove(this.model, this.shadow); }
}
