/** Energy and skills: batteries, Big Spin and Zoom.
 *  Effects are stacks of layers for engine/vfx.js; sounds are note recipes for kit/synth.js.
 *  Read docs/EFFECTS.md before changing these. Preview: tools/fx.html?effect=<name>. */
const GOLD = '#ffd23f';
const SPIN = '#3fd6ff';
const ZOOM = '#ff8c3a';
const ZAP = '#b6ff6b';   // the battery's glow
const SPARK = '#fff36b'; // a yellow that stands out on the lawn

export const EFFECTS = {
  /** Big Spin fires: a whirl around Mo, then the cut circle's grass flies up and rains down.
   *  { target: mo, radius, color } (color: the grass that was cut) */
  spin: { layers: [
    // Whirl: grass and cyan sparks circling Mo like a little tornado, widening as they rise.
    { type: 'orbit', shape: 'leaf', count: 6, color: c => c.color, glow: 1.4, radius: 0.75, height: 0.5, speed: 13, bob: 0.12, size: 0.2, life: 0.6 },
    { type: 'orbit', shape: 'spark', count: 7, color: SPIN, glow: 2.4, radius: 1.0, height: 0.95, speed: -11, bob: 0.1, size: 0.14, life: 0.55 },
    { type: 'orbit', shape: 'leaf', count: 6, color: c => c.color, glow: 1.4, radius: 1.3, height: 1.4, speed: 9, bob: 0.15, size: 0.18, life: 0.65 },
    // The big circle: a cyan ring out to the cut radius, a softer white one just behind it.
    { type: 'ring', radius: c => c.radius, color: SPIN, glow: 2.5, life: 0.6 },
    { type: 'ring', radius: c => c.radius * 1.12, color: '#ffffff', glow: 1.3, life: 0.5, delay: 0.1 },
    // Grass flies: chips thrown out across the circle, plus a fountain that rains back down.
    { type: 'burst', shape: 'chip', count: 50, color: c => c.color, glow: 1.4, speed: c => c.radius * 2, up: 4, size: 0.14, life: 1.1 },
    { type: 'burst', shape: 'leaf', count: 20, color: c => c.color, glow: 1.4, speed: c => c.radius * 0.8, up: 7, gravity: 7, size: 0.18, life: 1.6 },
    { type: 'burst', shape: 'star', count: 7, color: GOLD, glow: 2, speed: c => c.radius * 1.2, up: 5, gravity: 7, size: 0.15, life: 0.9, delay: 0.08 },
    { type: 'punch', amount: 0.22, time: 0.5 },
    { type: 'shake', amount: 0.08, time: 0.25 },
    { type: 'sound', sound: 'turbo', volume: 0.7 },
  ] },
  /** Zoom starts: a puff of dust, orange sparks and stars, a double shockwave. { target: mo } */
  zoom: { layers: [
    { type: 'burst', shape: 'smoke', count: 7, color: '#fff1dc', speed: 3, up: 0.8, gravity: 0, drag: 3, grow: 2.2, fade: 'alpha', size: 0.4, life: 0.6 },
    { type: 'burst', shape: 'spark', count: 20, color: ZOOM, glow: 2.4, speed: 4.5, up: 3.5, gravity: 7, size: 0.15, life: 0.65 },
    { type: 'burst', shape: 'star', count: 5, color: GOLD, glow: 2, speed: 2.4, up: 4.5, gravity: 7, size: 0.16, life: 0.75 },
    { type: 'orbit', shape: 'spark', count: 5, color: '#ffd9a8', glow: 2, radius: 0.85, height: 0.9, speed: 16, bob: 0.05, size: 0.1, life: 0.4 },
    { type: 'ring', radius: 1.5, color: ZOOM, glow: 2.2, life: 0.35 },
    { type: 'ring', radius: 2.1, color: GOLD, glow: 1.6, life: 0.35, delay: 0.12 },
    { type: 'punch', amount: 0.25, time: 0.4 },
    { type: 'text', text: 'Zoom!', color: ZOOM, size: 1.1, y: 1.4 },
    { type: 'sound', sound: 'zoom', volume: 0.6 },
  ] },
  /** A puff behind Mo while Zoom lasts; fires every 0.05 s, so it stays tiny. { x, y, z } */
  zoomTrail: { layers: [
    { type: 'burst', shape: 'smoke', count: 1, color: '#fff4e6', speed: 0.3, up: 0.5, gravity: 0, drag: 2, grow: 2, fade: 'alpha', size: 0.22, life: 0.4 },
    { type: 'burst', shape: 'spark', count: () => (Math.random() < 0.5 ? 1 : 0), color: '#ffb36b', glow: 2, speed: 0.8, up: 1.4, gravity: 3, size: 0.09, life: 0.35 },
  ] },
  /** A battery picked up: a zap of charge that circles Mo and rises off it.
   *  { target: mo, x, z } (the effect plays on Mo; x and z are where the battery lay) */
  battery: { layers: [
    { type: 'orbit', shape: 'spark', count: 4, color: ZAP, glow: 2.6, radius: 0.7, height: 0.9, speed: 14, bob: 0.25, size: 0.12, life: 0.4 },
    { type: 'burst', shape: 'spark', count: 16, color: SPARK, glow: 2.4, speed: 1.4, up: 2.4, gravity: -3, size: 0.13, life: 0.75 },
    { type: 'burst', shape: 'star', count: 4, color: GOLD, glow: 2, speed: 1, up: 3, gravity: -1, size: 0.14, life: 0.65, delay: 0.06 },
    { type: 'ring', radius: 1.1, color: SPARK, glow: 2, life: 0.35 },
    { type: 'ring', radius: 0.7, color: ZAP, glow: 2.3, life: 0.3, delay: 0.08 },
    { type: 'punch', amount: 0.12, time: 0.3 },
    { type: 'sound', sound: 'battery', volume: 0.5 },
  ] },
};

// Pitches in C major: C5 523, E5 659, G5 784, C6 1047, E6 1319, G6 1568.
export const SOUNDS = {
  /** Big Spin: a swirling whoosh that rises, then a bright C major arpeggio. */
  turbo: () => [
    { t: 0, f: 131, f2: 523, d: 0.42, type: 'triangle', vol: 0.16, curve: 1.4, atk: 0.03 },
    { t: 0, f: 900, f2: 1800, d: 0.14, type: 'noise', vol: 0.1, curve: 1.5, atk: 0.04 },
    { t: 0.11, f: 1200, f2: 2200, d: 0.14, type: 'noise', vol: 0.11, curve: 1.5, atk: 0.04 },
    { t: 0.22, f: 1500, f2: 2600, d: 0.16, type: 'noise', vol: 0.12, curve: 1.6, atk: 0.04 },
    { t: 0.34, f: 2000, d: 0.3, type: 'noise', vol: 0.08, curve: 2.4, atk: 0.02 },
    { t: 0.34, f: 523, d: 0.1, type: 'triangle', vol: 0.12, curve: 2.2 },
    { t: 0.41, f: 659, d: 0.1, type: 'triangle', vol: 0.12, curve: 2.2 },
    { t: 0.48, f: 784, d: 0.1, type: 'triangle', vol: 0.12, curve: 2.2 },
    { t: 0.55, f: 1047, d: 0.3, type: 'sine', vol: 0.12, curve: 2.8 },
  ],
  /** Zoom: a cartoon "nyoom" that slides up, with a short rush of air and a G to C ding. */
  zoom: () => [
    { t: 0, f: 196, f2: 784, d: 0.28, type: 'triangle', vol: 0.14, curve: 1.3, atk: 0.015 },
    { t: 0.02, f: 392, f2: 1568, d: 0.22, type: 'sine', vol: 0.05, curve: 1.6, atk: 0.015 },
    { t: 0, f: 1600, f2: 3200, d: 0.32, type: 'noise', vol: 0.08, curve: 2, atk: 0.03 },
    { t: 0.22, f: 1568, d: 0.06, type: 'sine', vol: 0.07, curve: 2.4 },
    { t: 0.27, f: 2093, d: 0.16, type: 'sine', vol: 0.06, curve: 3 },
  ],
  /** Battery: a quick electric zap, then three rising notes (E, G, C). */
  battery: () => [
    { t: 0, f: 523, f2: 2093, d: 0.06, type: 'square', vol: 0.04, curve: 2, atk: 0.002 },
    { t: 0, f: 4200, d: 0.05, type: 'noise', vol: 0.06, curve: 3, atk: 0.002 },
    { t: 0.05, f: 1319, d: 0.07, type: 'triangle', vol: 0.12, curve: 2.2 },
    { t: 0.1, f: 1568, d: 0.07, type: 'triangle', vol: 0.12, curve: 2.2 },
    { t: 0.15, f: 2093, d: 0.2, type: 'sine', vol: 0.1, curve: 3 },
  ],
  /** A skill is charged: a soft two-note G to C chime. */
  ready: () => [
    { t: 0, f: 784, d: 0.1, type: 'triangle', vol: 0.13, curve: 2.4 },
    { t: 0.08, f: 1047, d: 0.2, type: 'triangle', vol: 0.12, curve: 2.8 },
  ],
};
