/** Builds 3D models from plain data.
 *
 * A model is a list of parts. Each part names a shape, a size and a material. The material
 * decides how the part is modelled (how round, how lumpy, faceted or smooth, how detailed)
 * and how it is shaded and outlined, so a part needs no modelling settings of its own:
 *
 *   { shape: 'box', size: [1, 0.5, 1.4], material: 'painted', color: '#ff5a3c', at: [0, 0.4, 0] }
 *
 * Part fields: shape, size, material, color, at [x,y,z], rot [x,y,z] in degrees, name,
 * mirror ('x' adds a copy at -x), form (overrides the material's form for this part),
 * parts (children, positioned relative to this part).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { MATERIALS } from '../content/materials.js';
import { toonMaterial, outlineMaterial } from './toon.js';
import { noise3, rng, hashString } from './noise.js';

const DEG = Math.PI / 180;
const DETAIL = { low: 0.5, mid: 1, high: 1.8 };

/** Base geometry for each shape. `d` scales segment counts. */
const SHAPES = {
  box: ([w = 1, h = 1, l = 1], f, d) => {
    const r = Math.min(w, h, l) * 0.5 * Math.min(0.95, f.round ?? 0);
    return r > 0.001 ? new RoundedBoxGeometry(w, h, l, Math.max(1, Math.round(3 * d)), r)
      : new THREE.BoxGeometry(w, h, l, Math.ceil(2 * d), Math.ceil(2 * d), Math.ceil(2 * d));
  },
  sphere: ([rx = 0.5, ry = rx, rz = rx], f, d) => {
    const g = new THREE.SphereGeometry(1, Math.max(6, Math.round(18 * d)), Math.max(4, Math.round(12 * d)));
    g.scale(rx, ry, rz);
    return g;
  },
  blob: ([rx = 0.5, ry = rx, rz = rx], f, d) => {
    const g = new THREE.IcosahedronGeometry(1, Math.max(1, Math.round(2.4 * d)));
    g.scale(rx, ry, rz);
    return g;
  },
  cylinder: ([rTop = 0.5, rBottom = rTop, h = 1], f, d) =>
    new THREE.CylinderGeometry(rTop, rBottom, h, Math.max(5, Math.round(20 * d)), Math.max(1, Math.round(2 * d))),
  cone: ([r = 0.5, h = 1], f, d) => new THREE.ConeGeometry(r, h, Math.max(5, Math.round(18 * d)), Math.max(1, Math.round(3 * d))),
  capsule: ([r = 0.3, len = 1], f, d) => new THREE.CapsuleGeometry(r, len, Math.max(2, Math.round(5 * d)), Math.max(6, Math.round(16 * d))),
  torus: ([r = 0.5, tube = 0.15], f, d) => new THREE.TorusGeometry(r, tube, Math.max(5, Math.round(10 * d)), Math.max(8, Math.round(28 * d))),
  disc: ([r = 0.5, t = 0.05], f, d) => new THREE.CylinderGeometry(r, r, t, Math.max(8, Math.round(28 * d)), 1),
};
export const SHAPE_NAMES = Object.keys(SHAPES);

function extent(geo) {
  geo.computeBoundingBox();
  const s = new THREE.Vector3();
  geo.boundingBox.getSize(s);
  return s;
}

/** Shape → welded mesh → the material's form (taper, wobble) → normals. */
function modelPart(part, def, seed) {
  const form = { ...def.form, ...part.form };
  const d = DETAIL[form.detail || 'mid'] ?? 1;
  const make = SHAPES[part.shape];
  if (!make) throw new Error(`Unknown shape "${part.shape}". Shapes: ${SHAPE_NAMES.join(', ')}`);
  let geo = make(part.size || [], form, d);
  for (const name of Object.keys(geo.attributes)) if (name !== 'position') geo.deleteAttribute(name);
  geo = mergeVertices(geo, 1e-4);

  const size = extent(geo), min = geo.boundingBox.min;
  const pos = geo.attributes.position, v = new THREE.Vector3();
  const minDim = Math.max(0.01, Math.min(size.x, size.y, size.z));
  const amp = (form.wobble || 0) * minDim * 0.5;
  const freq = (form.wobbleScale ?? 1.6) / minDim;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (form.taper !== undefined && size.y > 0) {
      const t = (v.y - min.y) / size.y, k = 1 + (form.taper - 1) * t;
      v.x *= k; v.z *= k;
    }
    if (amp) {
      v.x += noise3(v.x * freq, v.y * freq, v.z * freq, seed) * amp;
      v.y += noise3(v.x * freq + 31, v.y * freq, v.z * freq, seed) * amp;
      v.z += noise3(v.x * freq, v.y * freq + 57, v.z * freq, seed) * amp;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  const hull = geo.clone();
  hull.computeVertexNormals();
  let display;
  if (form.facet) { display = geo.toNonIndexed(); display.computeVertexNormals(); }
  else display = toCreasedNormals(geo, (form.crease ?? 45) * DEG);
  return { display, hull };
}

function material(name) {
  const def = MATERIALS[name];
  if (!def) throw new Error(`Unknown material "${name}". Materials: ${Object.keys(MATERIALS).join(', ')}`);
  return def;
}

function place(obj, part) {
  if (part.at) obj.position.fromArray(part.at);
  if (part.rot) obj.rotation.set(part.rot[0] * DEG, (part.rot[1] || 0) * DEG, (part.rot[2] || 0) * DEG);
  if (part.scale !== undefined) typeof part.scale === 'number' ? obj.scale.setScalar(part.scale) : obj.scale.fromArray(part.scale);
}

function mirrored(part) {
  const copy = { ...part, mirror: undefined };
  if (part.at) copy.at = [-part.at[0], part.at[1], part.at[2]];
  if (part.rot) copy.rot = [part.rot[0], -(part.rot[1] || 0), -(part.rot[2] || 0)];
  if (part.name) copy.name = part.name + '-mirror';
  return copy;
}

function buildPart(part, ctx) {
  const node = new THREE.Group();
  if (part.shape) {
    const def = material(part.material || 'painted');
    const color = part.color || def.color || '#cccccc';
    const { display, hull } = modelPart(part, def, ctx.seed + ctx.count++ * 101);
    const mesh = new THREE.Mesh(display, toonMaterial(def, color));
    node.add(mesh);
    const ink = outlineMaterial(def, color);
    if (ink && ctx.outlines) {
      const edge = new THREE.Mesh(hull, ink);
      edge.raycast = () => {};
      node.add(edge);
    } else hull.dispose();
  }
  place(node, part);
  if (part.name) { node.name = part.name; ctx.named[part.name] = node; }
  for (const child of expand(part.parts || [])) node.add(buildPart(child, ctx));
  return node;
}

function expand(parts) {
  return parts.flatMap(p => (p.mirror === 'x' ? [{ ...p, mirror: undefined }, mirrored(p)] : [p]));
}

/** Build a model from a spec: { parts: [...] }, or a function (rand, params) returning one.
 *  Returns { root, parts } where parts maps each part's name to its node. */
export function build(spec, { seed, params = {}, outlines = true } = {}) {
  const s = seed ?? hashString(spec.id || 'model');
  const data = typeof spec.make === 'function' ? spec.make(rng(s), params) : spec;
  const ctx = { seed: s, count: 0, named: {}, outlines };
  const root = new THREE.Group();
  root.name = spec.id || 'model';
  for (const part of expand(data.parts || [])) root.add(buildPart(part, ctx));
  return { root, parts: ctx.named, info: data };
}
