/** Babur's railway: steam, the whistle, and a junction switching to green.
 *  Effects are stacks of layers for engine/vfx.js; sounds are note recipes for kit/synth.js.
 *  Read docs/EFFECTS.md before changing these. Preview: tools/fx.html?effect=<name>. */

export const EFFECTS = {
  /** A puff from Babur's chimney while it runs. { target: chimney, y } */
  steam: { layers: [
    { type: 'burst', shape: 'smoke', count: 1, color: '#f4f8fb', speed: 0.2, up: 1.1, gravity: -0.4, drag: 1.2, grow: 3, fade: 'alpha', size: 0.32, life: 1.6 },
  ] },
  /** A junction switches to green: the lever swings and a little chime. { target: stand } */
  junction: { layers: [
    { type: 'burst', shape: 'spark', count: 10, color: '#7dff8a', glow: 2.2, speed: 1.2, up: 2.2, size: 0.08, life: 0.6, y: 1 },
    { type: 'ring', radius: 1.4, color: '#7dff8a', glow: 1.8, life: 0.6 },
    { type: 'sound', sound: 'switch', volume: 0.55 },
  ] },
  /** Babur's two-tone whistle. { target: loco } */
  whistle: { layers: [
    { type: 'burst', shape: 'smoke', count: 3, color: '#ffffff', speed: 0.3, up: 1.6, gravity: -0.5, grow: 2.5, fade: 'alpha', size: 0.3, life: 1.2, y: 1.5, offset: [0, 0, 0.6] },
    { type: 'sound', sound: 'whistle', volume: 0.5 },
  ] },
};

export const SOUNDS = {
  /** A short polite toot: Babur waiting for Mo. */
  toot: () => [
    { t: 0, f: 587, d: 0.22, type: 'triangle', vol: 0.12, curve: 1.2, atk: 0.02 },
    { t: 0, f: 740, d: 0.22, type: 'sine', vol: 0.06, curve: 1.2, atk: 0.02 },
  ],
  /** The two-tone whistle (G and B over a breath of steam). */
  whistle: () => [
    { t: 0, f: 784, d: 0.5, type: 'triangle', vol: 0.12, curve: 0.8, atk: 0.04 },
    { t: 0, f: 988, d: 0.5, type: 'sine', vol: 0.08, curve: 0.8, atk: 0.04 },
    { t: 0, f: 3200, d: 0.55, type: 'noise', vol: 0.05, curve: 1.4, atk: 0.03 },
    { t: 0.6, f: 784, d: 0.8, type: 'triangle', vol: 0.12, curve: 1.2, atk: 0.04 },
    { t: 0.6, f: 988, d: 0.8, type: 'sine', vol: 0.08, curve: 1.2, atk: 0.04 },
  ],
  /** A clunk and a rising C-G: the junction's points move over. */
  switch: () => [
    { t: 0, f: 180, f2: 110, d: 0.1, type: 'square', vol: 0.1, curve: 2.4 },
    { t: 0.08, f: 523, d: 0.12, type: 'triangle', vol: 0.12 },
    { t: 0.18, f: 784, d: 0.25, type: 'triangle', vol: 0.12, curve: 2.4 },
  ],
};
