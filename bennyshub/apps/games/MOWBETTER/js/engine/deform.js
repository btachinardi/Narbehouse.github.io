/** Deformation zones: soft bulges that travel along a mesh.
 *
 *  A mesh built along a track (a tube, a hose, a rope) gets a per-vertex `aU`, its distance
 *  along the track (0..1). Each zone is { u, width, amount }: vertices near u are pushed out
 *  along their normal and tinted. To animate, slide a zone's u; nothing else moves. The
 *  Extractor swallows grass this way, one gulp per zone, from Mo's end to the machine.
 *
 *    const dz = createDeformZones(6);
 *    const mat = makeToonMaterial(MATERIALS.painted, '#ffb627', dz.hook);
 *    tubeArcLength(geometry, tubularSegments, radialSegments);
 *    dz.slide(tweens, { from: 1, to: 0, duration: 0.8, width: 0.06, amount: 0.07 }); */
import * as THREE from 'three';
import { ease } from './anim.js';

/** Give a TubeGeometry its aU attribute: tube rings are laid out in order along the track. */
export function tubeArcLength(geometry, tubular, radial) {
  const count = geometry.attributes.position.count, u = new Float32Array(count);
  for (let i = 0; i < count; i++) u[i] = Math.floor(i / (radial + 1)) / tubular;
  geometry.setAttribute('aU', new THREE.BufferAttribute(u, 1));
  return geometry;
}

export function createDeformZones(max = 6, tint = '#7fd45a') {
  const zones = Array.from({ length: max }, () => new THREE.Vector4(-10, 0.05, 0, 0));
  const tintColor = new THREE.Color(tint);
  const hook = {
    key: 'deform' + max,
    uniforms: { uZones: { value: zones }, uZoneTint: { value: tintColor } },
    vertexPars: `attribute float aU; uniform vec4 uZones[${max}]; varying float vBulge;`,
    vertex: `float kitBulge = 0.0;
      for (int i = 0; i < ${max}; i++) { float d = (aU - uZones[i].x) / max(uZones[i].y, 0.001); kitBulge += uZones[i].z * exp(-d * d); }
      transformed += normalize(normal) * kitBulge; vBulge = kitBulge;`,
    fragmentPars: 'uniform vec3 uZoneTint; varying float vBulge;',
    fragment: 'diffuseColor.rgb = mix(diffuseColor.rgb, uZoneTint, clamp(vBulge * 9.0, 0.0, 0.85));',
  };
  let free = zones.slice();
  return {
    hook,
    zones,
    setTint(hex) { tintColor.set(hex); },
    /** Take a zone; returns it, or null when all are busy. Give it back with release(). */
    take() { const z = free.pop(); return z || null; },
    release(z) { z.set(-10, 0.05, 0, 0); free.push(z); },
    /** Slide a new bulge along the mesh. onArrive runs when it reaches `to`. */
    slide(tweens, { from = 1, to = 0, duration = 0.8, width = 0.06, amount = 0.07, curve = ease.inOutSine, onArrive } = {}) {
      const z = this.take();
      if (!z) return null;
      z.set(from, width, amount, 0);
      return tweens.run(k => {
        z.x = from + (to - from) * k;
        // Swell in at the start and shrink as it is swallowed at the end.
        z.z = amount * Math.min(1, k * 6) * (1 - Math.max(0, (k - 0.85) / 0.15) * 0.7);
      }, { duration, ease: curve, onDone: () => { this.release(z); onArrive?.(); } });
    },
    clear() { zones.forEach(z => z.set(-10, 0.05, 0, 0)); free = zones.slice(); },
  };
}
