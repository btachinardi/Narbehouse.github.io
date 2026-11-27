/** Mowing: cutting grass, golden grass, a full bin, and the fence.
 *  Effects are stacks of layers for engine/vfx.js; sounds are note recipes for kit/synth.js.
 *  Read docs/EFFECTS.md before changing these. Preview: tools/fx.html?effect=<name>. */
const GOLD = '#ffd23f';
const STAR = '#ffe066';
const BLUEBIRD = '#2f8cff';
const DUST = '#fff4d6';

/** A hex colour mixed toward white by `k` (0..1), for lighter clippings beside the grass colour. */
function lighter(hex, k) {
  const n = parseInt(String(hex || '#7fd45a').slice(1), 16);
  const mix = v => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0');
  return '#' + mix(n >> 16) + mix((n >> 8) & 255) + mix(n & 255);
}

export const EFFECTS = {
  /** Mo's deck cuts grass, up to 8 times a second. { x, z, y, to: heap position, color, cells }
   *  The game plays the 'snip' sound itself, so this effect has no sound layer. */
  cut: { layers: [
    { type: 'burst', shape: 'chip', count: c => Math.min(4, Math.ceil(c.cells / 5)), color: c => lighter(c.color, 0.3), glow: 1.1,
      speed: 2.4, up: 3.8, size: 0.1, life: 0.6 },
    { type: 'flow', shape: 'leaf', count: c => Math.min(2, Math.ceil(c.cells / 10)), color: c => lighter(c.color, 0.35), glow: 1.15,
      to: c => c.to, arc: 1.1, duration: 0.4, stagger: 0.07, size: 0.11 },
  ] },
  /** Golden grass cut; can fire on many frames in a row inside a golden clump. { x, z, y, golden } */
  golden: { layers: [
    { type: 'burst', shape: 'star', count: c => Math.min(3, 1 + c.golden), color: GOLD, glow: 2.2, speed: 1.2, up: 4.4, gravity: 6, size: 0.17, life: 0.8 },
    { type: 'burst', shape: 'spark', count: c => Math.min(6, 2 + c.golden), color: '#fff3a8', glow: 2.2, speed: 1.4, up: 3.6,
      gravity: 3, size: 0.08, life: 0.8 },
    { type: 'sound', sound: 'golden', volume: 0.4 },
  ] },
  /** The bin just filled up. { target: mo } */
  binFull: { layers: [
    { type: 'punch', amount: 0.24, time: 0.5 },
    { type: 'burst', shape: 'chip', count: 8, color: '#b4ec7a', glow: 1.1, speed: 1.6, up: 6, gravity: 10, size: 0.13, life: 0.9 },
    { type: 'ring', radius: 1.1, color: '#ff9a6b', glow: 1.3, life: 0.5 },
    { type: 'text', text: 'Full!', color: '#ff7a59', size: 1.3, y: 1.6 },
    { type: 'sound', sound: 'full', volume: 0.6 },
  ] },
  /** Head-on into the fence: an impact, then dizzy stars and bluebirds circle Mo's head for the
   *  whole stun. { target: mo, duration: stun seconds } */
  bonk: { layers: [
    { type: 'burst', shape: 'star', count: 6, color: STAR, glow: 1.8, speed: 3.2, up: 2.6, size: 0.14, life: 0.45 },
    { type: 'burst', shape: 'smoke', count: 5, color: DUST, glow: 1, speed: 1.6, up: 0.5, gravity: -0.6, grow: 2, fade: 'alpha', size: 0.35, life: 0.6 },
    { type: 'text', text: 'Bonk!', color: STAR, size: 1.1, y: 1.4 },
    { type: 'orbit', delay: 0.12, shape: 'star', count: 5, color: STAR, glow: 1.8, radius: 0.5, height: 1.55, speed: -4.5, bob: 0.06,
      size: 0.15, life: c => c.duration - 0.12 },
    { type: 'orbit', delay: 0.12, shape: 'bluebird', count: 3, color: BLUEBIRD, glow: 1.1, radius: 0.82, height: 1.85, speed: 3.2, bob: 0.12,
      size: 0.44, life: c => c.duration - 0.12 },
    { type: 'punch', amount: 0.3, time: 0.4 },
    { type: 'shake', amount: 0.12, time: 0.3 },
    { type: 'sound', sound: 'bonk', volume: 0.7 },
  ] },
  /** Brushing along the fence, about 7 times a second. { x, z } */
  scrape: { layers: [
    { type: 'burst', shape: 'spark', count: 3, color: '#fff3c4', glow: 1.5, speed: 3, up: 3, size: 0.09, life: 0.4 },
    { type: 'burst', shape: 'smoke', count: 1, color: DUST, speed: 1.8, up: 0.4, gravity: -0.4, grow: 1.5, fade: 'alpha', size: 0.2, life: 0.4 },
    { type: 'sound', sound: 'brush', volume: 0.25 },
  ] },
};

export const SOUNDS = {
  /** A soft "ch-ch" of blades through grass; plays up to 8 times a second at 0.35. */
  snip: () => [
    { t: 0, f: 2400, d: 0.035, type: 'noise', vol: 0.12, curve: 3, atk: 0.002 },
    { t: 0.028, f: 1700, d: 0.04, type: 'noise', vol: 0.08, curve: 3, atk: 0.002 },
  ],
  /** A quick rising C major sparkle: C6, E6, G6. */
  golden: () => [
    { t: 0, f: 1047, d: 0.09, type: 'sine', vol: 0.1, curve: 2.5 },
    { t: 0.05, f: 1319, d: 0.09, type: 'sine', vol: 0.09, curve: 2.5 },
    { t: 0.1, f: 1568, d: 0.22, type: 'sine', vol: 0.09, curve: 3 },
    { t: 0.1, f: 784, d: 0.18, type: 'triangle', vol: 0.04, curve: 3 },
  ],
  /** A friendly falling "ta-dum": G5 then C5 with a soft low C under it. */
  full: () => [
    { t: 0, f: 784, d: 0.13, type: 'triangle', vol: 0.16, curve: 2 },
    { t: 0.14, f: 523, d: 0.32, type: 'triangle', vol: 0.17, curve: 2.2 },
    { t: 0.14, f: 262, d: 0.3, type: 'sine', vol: 0.08, curve: 2.4, atk: 0.01 },
  ],
  /** A hollow cartoon "bonk" (G4 dropping an octave), then bluebirds tweet twice while Mo is dizzy. */
  bonk: () => [
    { t: 0, f: 1200, d: 0.03, type: 'noise', vol: 0.1, curve: 3 },
    { t: 0, f: 392, f2: 196, d: 0.2, type: 'triangle', vol: 0.22, curve: 2.2 },
    { t: 0, f: 196, f2: 131, d: 0.16, type: 'sine', vol: 0.1, curve: 2.5 },
    { t: 0.35, f: 1319, f2: 1568, d: 0.07, type: 'sine', vol: 0.06, curve: 2 },
    { t: 0.45, f: 1319, f2: 1568, d: 0.07, type: 'sine', vol: 0.055, curve: 2 },
    { t: 0.85, f: 1175, f2: 1397, d: 0.07, type: 'sine', vol: 0.05, curve: 2 },
    { t: 0.95, f: 1175, f2: 1397, d: 0.07, type: 'sine', vol: 0.045, curve: 2 },
  ],
  /** A soft swish of the fence brushing Mo's side; plays about 7 times a second at 0.25. */
  brush: () => [
    { t: 0, f: 1400, d: 0.08, type: 'noise', vol: 0.08, curve: 1.6, atk: 0.02 },
  ],
};
