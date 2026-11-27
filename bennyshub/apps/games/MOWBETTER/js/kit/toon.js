/** The look: banded toon light, a rim of sky light, a stepped gloss highlight, an optional
 *  surface pattern, and an inverted-hull outline. A material's `shade` block sets all of it. */
import * as THREE from 'three';

const PATTERNS = { none: 0, grain: 1, speckle: 2, stripes: 3, bands: 4 };
const ramps = new Map();
const cache = new Map();

/** A toon gradient from light levels, e.g. [0.45, 0.75, 1]: one band per value. */
function rampTexture(levels) {
  const key = levels.join(',');
  if (ramps.has(key)) return ramps.get(key);
  const data = new Uint8Array(levels.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255)));
  const tex = new THREE.DataTexture(data, levels.length, 1, THREE.RedFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  ramps.set(key, tex);
  return tex;
}

const PATTERN_GLSL = /* glsl */`
uniform int uPattern;
uniform float uPatternScale;
uniform float uPatternStrength;
uniform vec3 uRimColor;
uniform float uRim;
uniform float uGloss;
varying vec3 vKitPos;
float kitHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float kitNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(kitHash(i), kitHash(i + vec3(1,0,0)), f.x), mix(kitHash(i + vec3(0,1,0)), kitHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(kitHash(i + vec3(0,0,1)), kitHash(i + vec3(1,0,1)), f.x), mix(kitHash(i + vec3(0,1,1)), kitHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float kitPattern(vec3 p) {
  vec3 q = p * uPatternScale;
  float v = 0.0;
  if (uPattern == 1) v = smoothstep(0.35, 0.5, abs(fract(length(q.xz) + kitNoise(q * 0.7) * 1.6) - 0.5));
  else if (uPattern == 2) v = step(0.78, kitNoise(q * 2.3)) + step(0.86, kitNoise(q * 5.1 + 3.0)) * 0.6;
  else if (uPattern == 3) v = step(0.5, fract(q.y));
  else if (uPattern == 4) v = step(0.5, fract(q.y * 0.5 + kitNoise(q * 0.4) * 0.3));
  return v;
}
`;

/** A hook lets one material add its own vertex motion and tint on top of the look:
 *  { key, uniforms, vertexPars, vertex (runs after begin_vertex, may move `transformed`),
 *    fragmentPars, fragment (runs after color_fragment, may change diffuseColor) }.
 *  engine/deform.js uses it for deformation zones. */
function applyHook(shader, hook) {
  if (!hook) return;
  Object.assign(shader.uniforms, hook.uniforms || {});
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n' + (hook.vertexPars || ''))
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (hook.vertex || ''));
  if (shader.fragmentShader.includes('#include <color_fragment>')) shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\n' + (hook.fragmentPars || ''))
    .replace('#include <color_fragment>', '#include <color_fragment>\n' + (hook.fragment || ''));
}

function patch(material, shade, hook) {
  const uniforms = {
    uPattern: { value: PATTERNS[shade.pattern || 'none'] ?? 0 },
    uPatternScale: { value: shade.patternScale ?? 4 },
    uPatternStrength: { value: shade.patternStrength ?? 0.2 },
    uRimColor: { value: new THREE.Color(shade.rimColor || '#fff6d8') },
    uRim: { value: shade.rim ?? 0.3 },
    uGloss: { value: shade.gloss ?? 0 },
  };
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vKitPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKitPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PATTERN_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= 1.0 - uPatternStrength * kitPattern(vKitPos);`)
      .replace('#include <opaque_fragment>', `
        vec3 kitView = normalize(vViewPosition);
        float kitFacing = 1.0 - saturate(dot(normal, kitView));
        outgoingLight += uRimColor * uRim * smoothstep(0.55, 0.85, kitFacing);
        #if NUM_DIR_LIGHTS > 0
          vec3 kitHalf = normalize(directionalLights[0].direction + kitView);
          float kitSpec = pow(saturate(dot(normal, kitHalf)), 60.0);
          outgoingLight += vec3(1.0) * uGloss * smoothstep(0.45, 0.55, kitSpec);
        #endif
        #include <opaque_fragment>`);
    applyHook(shader, hook);
  };
  material.customProgramCacheKey = () => 'kit-toon' + (hook ? '|' + hook.key : '');
  return material;
}

/** A new toon material (not shared). Pass a hook for per-object vertex motion. */
export function makeToonMaterial(def, color, hook) {
  const shade = def.shade || {};
  const mat = new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: rampTexture(shade.ramp || [0.5, 0.78, 1]),
  });
  if (shade.opacity !== undefined && shade.opacity < 1) {
    mat.transparent = true;
    mat.opacity = shade.opacity;
    mat.depthWrite = false;
  }
  if (shade.glow) {
    mat.emissive = new THREE.Color(color);
    mat.emissiveIntensity = shade.glow;
  }
  return patch(mat, shade, hook);
}

/** A shared toon material for one material definition and one colour. */
export function toonMaterial(def, color) {
  const key = def.id + '|' + color;
  if (!cache.has(key)) cache.set(key, makeToonMaterial(def, color));
  return cache.get(key);
}

/** A new outline material (not shared); the same hook keeps it on a deforming mesh. */
export function makeOutlineMaterial(def, color, hook) {
  const o = def.shade?.outline;
  if (!o) return null;
  const ink = new THREE.Color(o.color || '#1d2a3a');
  const tint = new THREE.Color(color).lerp(ink, o.inkMix ?? 0.75).multiplyScalar(o.darken ?? 0.6);
  const mat = new THREE.MeshBasicMaterial({ color: tint, side: THREE.BackSide });
  const width = { value: o.width ?? 0.03 };
  mat.onBeforeCompile = shader => {
    shader.uniforms.uOutline = width;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uOutline;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * uOutline;');
    if (hook) applyHook(shader, { ...hook, fragment: '', fragmentPars: '' });
  };
  mat.customProgramCacheKey = () => 'kit-outline' + (hook ? '|' + hook.key : '');
  return mat;
}

const outlineCache = new Map();
/** The outline colour is the part's own colour, darkened and pushed toward a deep ink. */
export function outlineMaterial(def, color) {
  const key = def.id + '|' + color;
  if (!outlineCache.has(key)) outlineCache.set(key, makeOutlineMaterial(def, color));
  return outlineCache.get(key);
}
