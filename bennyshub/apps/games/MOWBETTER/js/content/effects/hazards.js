/** Hazards: ponds, the rescue bot, and animals Mo bumps into.
 *  Effects are stacks of layers for engine/vfx.js; sounds are note recipes for kit/synth.js.
 *  Read docs/EFFECTS.md before changing these. Preview: tools/fx.html?effect=<name>. */

export const EFFECTS = {
  /** Mo drives into a pond. { x, z, y } */
  splash: { layers: [
    { type: 'burst', shape: 'spark', count: 26, color: '#8fdcff', glow: 1.6, speed: 2.4, up: 4.5, gravity: 9, size: 0.12, life: 0.9 },
    { type: 'burst', shape: 'smoke', count: 4, color: '#e6f7ff', speed: 0.6, up: 0.8, gravity: -0.3, grow: 2.5, fade: 'alpha', size: 0.5, life: 0.9 },
    { type: 'ring', radius: 1.6, color: '#bfeaff', glow: 1.4, life: 0.8, width: 0.08 },
    { type: 'ring', radius: 2.6, color: '#bfeaff', glow: 1.1, life: 1.2, delay: 0.25 },
    { type: 'text', text: 'Splash!', color: '#8fdcff', y: 1.4 },
    { type: 'sound', sound: 'splash', volume: 0.6 },
  ] },
  /** The rescue bot hooks Mo. { target: bot } */
  rescueHook: { layers: [
    { type: 'burst', shape: 'spark', count: 8, color: '#ffd23f', glow: 2, speed: 1, up: 1, size: 0.08, life: 0.4, offset: [0, -0.6, 0] },
    { type: 'sound', sound: 'hook', volume: 0.5 },
  ] },
  /** Mo is set down on the bank. { target: mo } */
  rescueDrop: { layers: [
    { type: 'burst', shape: 'spark', count: 10, color: '#8fdcff', glow: 1.4, speed: 1.6, up: 1.5, size: 0.08, life: 0.6 },
    { type: 'punch', amount: 0.25, time: 0.4 },
    { type: 'sound', sound: 'hooray', volume: 0.55 },
  ] },
  /** An animal gets bumped and hops away. { target: animal, kind } */
  startle: { layers: [
    { type: 'text', text: '!', color: '#ff7a59', size: 1.4, y: 0.9 },
    { type: 'burst', shape: 'leaf', count: 5, color: c => (c.kind === 'duck' ? '#fff8e8' : '#d9c3a5'), speed: 1.2, up: 2, size: 0.07, life: 0.7 },
    { type: 'sound', sound: c => (c.kind === 'duck' ? 'quack' : 'squeak'), volume: 0.45 },
  ] },
};

export const SOUNDS = {
  splash: () => [
    { t: 0, f: 1800, d: 0.35, type: 'noise', vol: 0.18, curve: 2, atk: 0.005 },
    { t: 0, f: 400, f2: 120, d: 0.25, type: 'sine', vol: 0.14, curve: 2 },
    { t: 0.12, f: 900, f2: 1400, d: 0.08, type: 'sine', vol: 0.06, curve: 3 },
  ],
  hook: () => [
    { t: 0, f: 1200, d: 0.04, type: 'square', vol: 0.06, curve: 3 },
    { t: 0.05, f: 784, f2: 1047, d: 0.14, type: 'triangle', vol: 0.1, curve: 2.5 },
  ],
  hooray: () => [
    { t: 0, f: 523, d: 0.1, type: 'triangle', vol: 0.14 },
    { t: 0.09, f: 659, d: 0.1, type: 'triangle', vol: 0.14 },
    { t: 0.18, f: 784, d: 0.25, type: 'triangle', vol: 0.15, curve: 2.4 },
  ],
  quack: () => [
    { t: 0, f: 520, f2: 380, d: 0.14, type: 'saw', vol: 0.08, curve: 1.6, atk: 0.01 },
    { t: 0.16, f: 500, f2: 360, d: 0.12, type: 'saw', vol: 0.06, curve: 1.6, atk: 0.01 },
  ],
  squeak: () => [
    { t: 0, f: 1600, f2: 2200, d: 0.08, type: 'sine', vol: 0.08, curve: 2 },
  ],
};
