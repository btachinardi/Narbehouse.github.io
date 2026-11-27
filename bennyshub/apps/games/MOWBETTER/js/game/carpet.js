/** Far grass: a cheap carpet of grass tufts over every lawn block in the world, so land that
 *  has no full grass yet (too far from Mo to be worth it) still looks grown, not painted.
 *  One instanced mesh for the whole world. A tiny texture marks which blocks have full grass;
 *  the carpet hides itself there and fades in over a few metres at their edge. Its tufts
 *  stand a little shorter than full grass, so the hand-over is hard to spot. */
import * as THREE from 'three';
import { BIOME_GLSL, biomeUniforms } from './biomemap.js';
import { MAP, BLOCK, BIOMES } from '../content/world.js';
import { rng } from '../kit/noise.js';
import { SUN } from './field.js';

const COLS = MAP[0].length, ROWS = MAP.length;
const SPACING = 0.55;

const VERT = BIOME_GLSL + /* glsl */`
  uniform sampler2D uFull; uniform vec2 uGrid; uniform float uBlock, uTime;
  attribute vec4 aTuft;     // x, z, angle, scale
  attribute vec2 aGround;   // height, slope light
  varying float vY; varying vec3 vBase; varying vec3 vTip; varying float vShade;
  void main() {
    vec2 world = aTuft.xy;
    vec2 cell = world / uBlock + uGrid * 0.5;
    // 1 where this block has full grass: there the carpet steps aside.
    float full = texture2D(uFull, cell / uGrid).r;
    vec2 f = fract(cell), edge = min(f, 1.0 - f);
    float nearEdge = smoothstep(0.0, 0.18, min(edge.x, edge.y));
    float show = 1.0 - full * nearEdge;
    vec4 lawnA = biomeAt(uBiomeLight, world);
    show *= smoothstep(0.25, 0.75, lawnA.a);
    vBase = biomeAt(uBiomeBase, world).rgb; vTip = biomeAt(uBiomeTip, world).rgb;
    vec3 p = position;
    vY = p.y;
    float c = cos(aTuft.z), s = sin(aTuft.z);
    p.xz = mat2(c, -s, s, c) * p.xz;
    p *= aTuft.w;
    p.y *= 0.34 * show;
    p.xz += vec2(sin(uTime * 1.3 + world.x * 0.4), cos(uTime * 1.1 + world.y * 0.3)) * 0.05 * vY;
    p.xz += world;
    p.y += aGround.x;
    vShade = aGround.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    if (show < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }`;

const FRAG = /* glsl */`
  varying float vY; varying vec3 vBase; varying vec3 vTip; varying float vShade;
  void main() {
    vec3 col = mix(vBase, vTip, smoothstep(0.0, 1.0, vY)) * vShade * (0.75 + 0.25 * vY);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/** A tuft: three wide blades fanned out, one mesh. */
function tuftGeometry() {
  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI, ca = Math.cos(a), sa = Math.sin(a), w = 0.17, lean = (k - 1) * 0.12, b = pos.length / 3;
    for (const [x, y] of [[-w, 0], [w, 0], [-w * 0.5, 0.6], [w * 0.5, 0.6], [lean, 1]]) pos.push(x * ca, y, x * sa + (y * lean));
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function createCarpet(scene, terrain, seed) {
  const r = rng(seed + 303), tufts = [], ground = [], nrm = [0, 1, 0];
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    if (!BIOMES[MAP[row][col]]) continue;
    const x0 = (col - COLS / 2) * BLOCK, z0 = (row - ROWS / 2) * BLOCK;
    for (let z = SPACING / 2; z < BLOCK; z += SPACING) for (let x = SPACING / 2; x < BLOCK; x += SPACING) {
      const px = x0 + x + r.range(-0.25, 0.25), pz = z0 + z + r.range(-0.25, 0.25);
      if (terrain.wet(px, pz) > 0.1) continue;
      tufts.push(px, pz, r.range(0, Math.PI * 2), r.range(0.8, 1.25));
      terrain.normal(px, pz, nrm);
      ground.push(terrain.height(px, pz), 0.72 + 0.4 * Math.max(0, nrm[0] * SUN.x + nrm[1] * SUN.y + nrm[2] * SUN.z));
    }
  }
  const geo = tuftGeometry();
  geo.setAttribute('aTuft', new THREE.InstancedBufferAttribute(new Float32Array(tufts), 4));
  geo.setAttribute('aGround', new THREE.InstancedBufferAttribute(new Float32Array(ground), 2));
  geo.instanceCount = tufts.length / 4;

  const full = new Uint8Array(COLS * ROWS * 4);
  const fullTex = new THREE.DataTexture(full, COLS, ROWS, THREE.RGBAFormat);
  fullTex.minFilter = fullTex.magFilter = THREE.NearestFilter;
  fullTex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    uniforms: { ...biomeUniforms(), uFull: { value: fullTex }, uGrid: { value: new THREE.Vector2(COLS, ROWS) },
      uBlock: { value: BLOCK }, uTime: { value: 0 } },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    mesh,
    count: tufts.length / 4,
    /** Tell the carpet which blocks now have full grass (a set of 'c,r' keys). */
    setFull(keys) {
      full.fill(0);
      for (const k of keys) { const [c, rr] = k.split(',').map(Number); full[(rr * COLS + c) * 4] = 255; }
      fullTex.needsUpdate = true;
    },
    update(t) { mat.uniforms.uTime.value = t; },
    setVisible(on) { mesh.visible = on; },
    dispose() { scene.remove(mesh); geo.dispose(); mat.dispose(); fullTex.dispose(); },
  };
}
