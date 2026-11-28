/** Stations: a machine outside the fence and a round pad inside it, on a square of stone
 *  floor with no grass, so mowing near a station never docks Mo by accident.
 *  Driving onto a pad docks Mo there:
 *    Extractor  the pipe swings over Mo and swallows the bin in gulps: each gulp is a bulge
 *               (a deformation zone) sliding along the pipe's track into the machine. Then
 *               the lawn freezes and the Upgrades card opens, when there is one to buy.
 *    Building   a gear building (Blade Smith, Frame Workshop) opens its Gear card.
 *  A pad only docks Mo again after Mo has driven off it. */
import * as THREE from 'three';
import { build } from '../kit/build.js';
import { toonMaterial, makeToonMaterial, makeOutlineMaterial } from '../kit/toon.js';
import { Tweens, Spring, bezierTrack, ease } from '../engine/anim.js';
import { createDeformZones, tubeArcLength } from '../engine/deform.js';
import { MODELS } from '../content/models.js';
import { MATERIALS } from '../content/materials.js';

export const PAD_RADIUS = 1.15;

function pad(color) {
  const group = new THREE.Group();
  // A raised platform: deep enough that a slope under it never shows through.
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.04, 0.5, 40), toonMaterial(MATERIALS.painted, '#f4ead2'));
  disc.position.y = -0.15;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.07, 8, 48),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.2) }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.1;
  group.add(disc, ring);
  return { group, ring };
}

class Station {
  constructor(scene, kind, model, color) {
    this.kind = kind;
    this.scene = scene;
    this.made = build(MODELS[model], { seed: 3 });
    this.machine = this.made.root;
    const p = pad(color);
    this.pad = p.group; this.ring = p.ring;
    scene.add(this.machine, this.pad);
    this.inside = false;
    this.pulse = 0;
  }

  /** Put the pad at (x, z) and the machine just over the fence; y values from the terrain. */
  place(x, z, cornerX, cornerZ, radius, padY = 0, machineY = 0) {
    this.x = x; this.z = z; this.radius = radius; this.y = padY;
    this.pad.position.set(x, padY, z);
    this.pad.scale.set(radius, 1, radius);
    this.machine.position.set(cornerX, machineY, cornerZ);
    this.machine.rotation.y = Math.atan2(x - cornerX, z - cornerZ);
    this.inside = false;
  }

  /** True once when Mo arrives on the pad; it re-arms when Mo has left. */
  arrived(mx, mz) {
    const d = Math.hypot(mx - this.x, mz - this.z);
    if (d > this.radius + 0.3) { this.inside = false; return false; }
    if (this.inside || d > this.radius * 0.85) return false;
    this.inside = true;
    return true;
  }

  /** Rise out of the ground with a springy pop (a machine waking up on new land). */
  wake() { this.waking = 0; }

  animate(dt, t, glow) {
    if (this.waking !== undefined) {
      this.waking += dt;
      const k = Math.min(1, this.waking / 0.9), pop = 1 + Math.sin(k * Math.PI * 2.5) * (1 - k) * 0.25;
      const y = Math.min(1, k * 1.6);
      this.machine.scale.set(pop * y, y * (2 - pop), pop * y);
      this.pad.scale.set(this.radius * Math.min(1, k * 2), 1, this.radius * Math.min(1, k * 2));
      if (k >= 1) { this.waking = undefined; this.machine.scale.set(1, 1, 1); this.pad.scale.set(this.radius, 1, this.radius); }
    }
    this.pulse = glow ? 0.65 + 0.35 * Math.sin(t * 4) : 0.25;
    this.ring.material.color.copy(this.ringColor || (this.ringColor = this.ring.material.color.clone())).multiplyScalar(this.pulse);
  }
}

const PIPE_SEGMENTS = 64, PIPE_SIDES = 12;

export class Extractor extends Station {
  constructor(scene) {
    super(scene, 'extractor', 'extractor', '#2fe0b0');
    this.tank = this.made.parts.fill;
    this.gauge = this.made.parts.gauge;
    this.pipe = null;
    this.reach = 0;             // 0 retracted .. 1 reaching Mo
    this.reaching = false;
    this.tweens = new Tweens();
    this.zones = createDeformZones(6);
    this.pipeMat = makeToonMaterial(MATERIALS.painted, '#ffb627', this.zones.hook);
    this.pipeInk = makeOutlineMaterial(MATERIALS.painted, '#ffb627', this.zones.hook);
    this.squash = new Spring(0, { stiffness: 140, damping: 7 });
    this.level = new Spring(0, { stiffness: 30, damping: 9 });
    this.gulpClock = 0;
    this.onGulp = null;          // set by the game: a gulp has reached the machine
  }

  /** Lay the pipe along a Bezier track: up out of the nozzle, over the fence, down onto Mo. */
  connect(mx, mz, my = 0) {
    this.release();
    const nozzle = new THREE.Vector3();
    this.made.parts.nozzle.getWorldPosition(nozzle);
    nozzle.y += 0.12;
    const end = new THREE.Vector3(mx, my + 0.95, mz);
    const toward = end.clone().sub(nozzle).setY(0).multiplyScalar(0.25);
    this.track = bezierTrack([
      nozzle,
      nozzle.clone().add(new THREE.Vector3(0, 1.6, 0)).add(toward),
      end.clone().add(new THREE.Vector3(0, 1.8, 0)).sub(toward),
      end,
    ]);
    const geo = new THREE.TubeGeometry(this.track.curve, PIPE_SEGMENTS, 0.11, PIPE_SIDES, false);
    tubeArcLength(geo, PIPE_SEGMENTS, PIPE_SIDES);
    this.pipe = new THREE.Group();
    this.pipe.add(new THREE.Mesh(geo, this.pipeMat), new THREE.Mesh(geo, this.pipeInk));
    this.scene.add(this.pipe);
    this.indexCount = geo.index.count;
    this.reach = 0;
    this.reaching = true;
    this.gulpClock = 0.3;
    this.setReach(0);
  }

  setReach(k) {
    if (!this.pipe) return;
    const count = Math.floor(this.indexCount * k / 6) * 6;
    for (const m of this.pipe.children) m.geometry.setDrawRange(0, count);
  }

  release() {
    if (this.pipe) {
      this.scene.remove(this.pipe);
      this.pipe.children[0].geometry.dispose();
      this.pipe = null;
    }
    this.reaching = false;
    this.zones.clear();
    this.tweens.clear();
  }

  get connected() { return this.pipe && this.reach >= 1 && this.reaching; }

  /** One gulp: a bulge of grass from Mo's end (u = 1) to the nozzle (u = 0). */
  gulp(color, rate) {
    this.zones.setTint(color);
    this.zones.slide(this.tweens, {
      from: 1, to: 0, duration: Math.max(0.45, 0.9 / rate), width: 0.05, amount: 0.075, curve: ease.inOutSine,
      onArrive: () => { this.squash.kick(4); this.level.target = Math.min(1, this.level.target + 0.12); this.onGulp?.(this); },
    });
  }

  /** flowing: the colour of the grass going through the pipe, or null. rate: pump speed, 1 is base. */
  animate(dt, t, glow, flowing, rate = 1) {
    super.animate(dt, t, glow);
    this.tweens.update(dt);
    if (this.pipe) {
      this.reach = this.reaching ? Math.min(1, this.reach + dt * 2.2) : Math.max(0, this.reach - dt * 3);
      this.setReach(this.reach);
      if (!this.reaching && this.reach <= 0) this.release();
    }
    if (flowing && this.connected && (this.gulpClock -= dt) <= 0) {
      this.gulp(flowing, rate);
      this.gulpClock = Math.max(0.16, 0.55 / rate);
    }
    if (!flowing) this.level.target = Math.max(0, this.level.target - dt * 0.2);
    const k = this.squash.update(dt) * 0.04;
    this.machine.scale.set(1 + k, 1 - k, 1 + k);
    const lvl = Math.max(0, this.level.update(dt));
    this.tank.scale.y = 1 + lvl * 18;
    this.tank.position.y = -0.55 + lvl * 0.45;
    this.gauge.scale.x = flowing ? 0.3 + 0.7 * Math.abs(Math.sin(t * 6)) : 1;
  }
}

/** A gear building (Blade Smith, Frame Workshop): docking opens its Gear card. */
export class Building extends Station {
  constructor(scene, kind) { super(scene, kind, kind, kind === 'smith' ? '#ff6a3a' : '#5aa9ff'); }
}
