/** The biome colours of the whole world as tiny textures, one texel per block (plus a ring
 *  outside the map), so grass and ground can blend across region borders instead of
 *  changing colour on a block's edge. BIOME_GLSL samples them with a narrow, noise-warped
 *  blend: about two metres wide, wobbling so borders look grown rather than drawn. */
import * as THREE from 'three';
import { GRASS } from '../content/grass.js';
import { MAP, BIOMES, BLOCK } from '../content/world.js';

const COLS = MAP[0].length, ROWS = MAP.length, W = COLS + 2, H = ROWS + 2;
const LANDMARK = { base: '#2f8f2f', tip: '#a6e05a', stripeLight: '#8fd45a', stripeDark: '#5fae3f', glow: 0 };
const WILD = { H: '#4c9e3c', P: '#3f9a35', F: '#3f8f35', B: '#4a9b3c', outside: '#4c9a3a' };

let cached = null;

/** { uniforms } to merge into any shader that includes BIOME_GLSL. */
export function biomeUniforms() {
  if (cached) return cached;
  const slots = { base: [], tip: [], light: [], dark: [], wild: [] };
  const c = new THREE.Color();
  const put = (slot, hex, a = 1) => { c.set(hex); c.convertLinearToSRGB(); slots[slot].push(c.r * 255, c.g * 255, c.b * 255, a * 255); };
  for (let r = -1; r <= ROWS; r++) for (let col = -1; col <= COLS; col++) {
    const ch = (MAP[r] || '')[col], b = BIOMES[ch], g = b ? GRASS[b.grass] : LANDMARK;
    put('base', g.base); put('tip', g.tip, Math.min(1, (g.glow || 0)));
    put('light', g.stripeLight, b ? 1 : 0); put('dark', g.stripeDark);   // light's alpha: is this lawn?
    // Lawn not grown yet reads from afar as its own grass: the blade colours, mixed.
    if (b) { const w = new THREE.Color(g.base).lerp(new THREE.Color(g.tip), 0.42); put('wild', '#' + w.getHexString()); }
    else put('wild', WILD[ch] || WILD.outside);
  }
  const tex = arr => {
    const t = new THREE.DataTexture(new Uint8Array(arr), W, H, THREE.RGBAFormat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    return { value: t };
  };
  cached = {
    uBiomeBase: tex(slots.base), uBiomeTip: tex(slots.tip), uBiomeLight: tex(slots.light),
    uBiomeDark: tex(slots.dark), uBiomeWild: tex(slots.wild),
    uBiomeGrid: { value: new THREE.Vector2(W, H) }, uBiomeBlock: { value: BLOCK },
    uBiomeOrigin: { value: new THREE.Vector2(-(COLS / 2 + 1) * BLOCK, -(ROWS / 2 + 1) * BLOCK) },
  };
  return cached;
}

export const BIOME_GLSL = /* glsl */`
uniform sampler2D uBiomeBase, uBiomeTip, uBiomeLight, uBiomeDark, uBiomeWild;
uniform vec2 uBiomeGrid, uBiomeOrigin; uniform float uBiomeBlock;
float biomeHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float biomeNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(biomeHash(i), biomeHash(i + vec2(1, 0)), f.x), mix(biomeHash(i + vec2(0, 1)), biomeHash(i + vec2(1, 1)), f.x), f.y);
}
/** A biome colour at a world position, blended across block borders. */
vec4 biomeAt(sampler2D t, vec2 world) {
  vec2 p = (world - uBiomeOrigin) / uBiomeBlock;
  p += (vec2(biomeNoise(world * 0.31), biomeNoise(world * 0.31 + 19.7)) - 0.5) * 0.32
     + (vec2(biomeNoise(world * 1.1 + 5.0), biomeNoise(world * 1.1 + 41.0)) - 0.5) * 0.06;
  vec2 q = p - 0.5, i = floor(q), f = q - i;
  f = smoothstep(0.38, 0.62, f);
  vec2 px = 1.0 / uBiomeGrid;
  vec4 a = texture2D(t, (i + vec2(0.5, 0.5)) * px), b = texture2D(t, (i + vec2(1.5, 0.5)) * px);
  vec4 c = texture2D(t, (i + vec2(0.5, 1.5)) * px), d = texture2D(t, (i + vec2(1.5, 1.5)) * px);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;
