/** Stations: docking, the Extractor swallowing grass, coins, and buying upgrades.
 *  Effects are stacks of layers for engine/vfx.js; sounds are note recipes for kit/synth.js.
 *  Read docs/EFFECTS.md before changing these. Preview: tools/fx.html?effect=<name>. */
const GOLD = '#ffd23f';
const CREAM = '#fff3c4';

/** A point on the target in its own space (x right, y up, z toward its pad), in world space.
 *  The Extractor's coin chute sits at its front left, about (-0.6, 0.5, 0.9). */
const onTarget = (c, x, y, z) => c.target.localToWorld(c.target.position.clone().set(x, y, z));

/** One coin hopping out of the Extractor's chute onto the lawn in front of it. */
const coinHop = (x, z, delay) => ({
  type: 'flow', shape: 'coin', count: 1, color: GOLD, glow: 1.35, size: 0.3, arc: 1.1, duration: 0.6, delay,
  from: c => onTarget(c, -0.62, 0.6, 0.95), to: c => onTarget(c, x, 0.2, z),
});

export const EFFECTS = {
  /** Mo rolls onto a pad: the machine bobs hello, a soft ring spreads around it, a clunk and a
   *  two-note welcome chime. { target: machine } */
  dock: { layers: [
    { type: 'punch', amount: 0.16, time: 0.4 },
    { type: 'ring', color: CREAM, glow: 1.6, radius: 1.8, life: 0.55 },
    { type: 'burst', shape: 'spark', count: 10, color: CREAM, glow: 1.8, speed: 3.2, up: 4.5, gravity: 7, size: 0.1, life: 0.6, delay: 0.05 },
    { type: 'sound', sound: 'clunk', volume: 0.6 },
  ] },
  /** Grass turns into money: three coins pop out of the chute one after another and the takings
   *  float up. Fires about every 0.35 s while emptying, so it stays light.
   *  { target: machine, text: '+N', y: 0 } */
  sell: { layers: [
    coinHop(-1.0, 1.75, 0),
    coinHop(-0.4, 1.95, 0.08),
    coinHop(-1.45, 1.5, 0.16),
    { type: 'text', text: c => c.text, color: GOLD, size: 1.15, y: 2.3 },
    { type: 'sound', sound: 'coin', volume: 0.4 },
  ] },
  /** A Skill Line tier bought: the station hops, sparks and a few stars shoot up, an orange ring,
   *  a rising power-up sweep. { target: the docked machine, or mo } */
  buy: { layers: [
    { type: 'punch', amount: 0.2, time: 0.4 },
    { type: 'ring', color: '#ffb627', glow: 1.8, radius: 1.6, life: 0.5 },
    { type: 'burst', shape: 'spark', count: 16, color: '#ffb627', glow: 2.2, speed: 2.2, up: 5.5, gravity: 8, size: 0.1, life: 0.7 },
    { type: 'burst', shape: 'star', count: 5, color: GOLD, glow: 1.8, speed: 1.4, up: 6.5, gravity: 8, size: 0.18, life: 0.9, delay: 0.08 },
    { type: 'sound', sound: 'upgrade', volume: 0.65 },
  ] },
  /** A milestone tier bought, something new arrives: the biggest moment in the shop. Mo jumps,
   *  gold and white rings spread, stars and hearts fountain up, stars circle Mo, and a fanfare
   *  plays. { target: mo } */
  milestone: { layers: [
    { type: 'punch', amount: 0.28, time: 0.5 },
    { type: 'ring', color: GOLD, glow: 1.6, radius: 2.6, life: 0.7 },
    { type: 'ring', color: CREAM, glow: 1.3, radius: 1.7, life: 0.6, delay: 0.18 },
    { type: 'burst', shape: 'star', count: 14, color: GOLD, glow: 2, speed: 2.4, up: 6.5, gravity: 7, size: 0.15, life: 1.1 },
    { type: 'burst', shape: 'heart', count: 5, color: '#ff7aa8', glow: 1.5, speed: 1.6, up: 5, gravity: 6, size: 0.15, life: 1, delay: 0.12 },
    { type: 'burst', shape: 'spark', count: 12, color: CREAM, glow: 2, speed: 2.8, up: 4, gravity: 6, size: 0.08, life: 0.7, delay: 0.26 },
    { type: 'orbit', shape: 'star', count: 5, color: GOLD, glow: 1.8, radius: 0.8, height: 1.45, speed: 4, size: 0.13, life: 1.5, delay: 0.26 },
    { type: 'shake', amount: 0.05, time: 0.25, delay: 0.26 },
    { type: 'sound', sound: 'levelup', volume: 0.7 },
  ] },
  /** One gulp of grass reaches the Extractor: a small soft puff at the nozzle and a quiet gulp.
   *  Fires every 0.2 to 0.6 s while emptying. { target: machine, y: nozzle height, color: the grass swallowed } */
  gulp: { layers: [
    { type: 'burst', shape: 'smoke', count: 2, color: '#eefbe6', speed: 0.35, up: 0.9, gravity: -0.5, drag: 1.4, grow: 2, fade: 'alpha', size: 0.28, life: 0.7 },
    { type: 'burst', shape: 'chip', count: 2, color: c => c.color || '#7fd45a', speed: 0.5, up: 1.6, gravity: 5, size: 0.07, life: 0.5 },
    { type: 'sound', sound: 'gulp', volume: 0.35 },
  ] },
};

export const SOUNDS = {
  /** Dock: a soft two-part latch ("ka-chunk"), then a C to G welcome chime. */
  clunk: () => [
    { t: 0, f: 150, f2: 85, d: 0.13, type: 'triangle', vol: 0.22, curve: 2.4 },
    { t: 0, f: 1400, d: 0.035, type: 'noise', vol: 0.08, curve: 3 },
    { t: 0.065, f: 1000, d: 0.03, type: 'noise', vol: 0.06, curve: 3 },
    { t: 0.065, f: 110, f2: 80, d: 0.08, type: 'triangle', vol: 0.12, curve: 2.5 },
    { t: 0.15, f: 523, d: 0.24, type: 'triangle', vol: 0.09, curve: 2.4 },
    { t: 0.25, f: 784, d: 0.34, type: 'triangle', vol: 0.09, curve: 2.6 },
  ],
  /** Sell: a small "ching", G5 up to C6 with a faint shimmer; mellow because it repeats. */
  coin: () => [
    { t: 0, f: 3200, d: 0.015, type: 'noise', vol: 0.035, curve: 3 },
    { t: 0, f: 784, d: 0.05, type: 'triangle', vol: 0.12, curve: 2 },
    { t: 0.045, f: 1047, d: 0.22, type: 'triangle', vol: 0.13, curve: 2.6 },
    { t: 0.045, f: 2093, d: 0.12, type: 'sine', vol: 0.035, curve: 3.5 },
  ],
  /** Buy: a rising sweep G4 to G5 that lands on a C6 "ting" and a soft G6 sparkle. */
  upgrade: () => [
    { t: 0, f: 392, f2: 784, d: 0.16, type: 'sine', vol: 0.14, curve: 1.2, atk: 0.02 },
    { t: 0.13, f: 1047, d: 0.3, type: 'triangle', vol: 0.12, curve: 2.6 },
    { t: 0.13, f: 523, d: 0.3, type: 'sine', vol: 0.06, curve: 2.4 },
    { t: 0.21, f: 1568, d: 0.22, type: 'sine', vol: 0.045, curve: 3.2 },
  ],
  /** Milestone: a swell, a C-E-G run, then a held C major chord with sparkles on top. */
  levelup: () => [
    { t: 0, f: 700, f2: 2600, d: 0.3, type: 'noise', vol: 0.04, curve: 1.5, atk: 0.2 },
    { t: 0, f: 523, d: 0.11, type: 'triangle', vol: 0.15 },
    { t: 0.08, f: 659, d: 0.11, type: 'triangle', vol: 0.15 },
    { t: 0.16, f: 784, d: 0.11, type: 'triangle', vol: 0.15 },
    { t: 0.26, f: 1047, d: 0.6, type: 'triangle', vol: 0.16, curve: 2.2 },
    { t: 0.26, f: 659, d: 0.55, type: 'triangle', vol: 0.08, curve: 2.2 },
    { t: 0.26, f: 392, d: 0.55, type: 'sine', vol: 0.08, curve: 2 },
    { t: 0.34, f: 1568, d: 0.3, type: 'sine', vol: 0.04, curve: 3 },
    { t: 0.44, f: 2093, d: 0.26, type: 'sine', vol: 0.03, curve: 3.5 },
  ],
  /** Gulp: a soft falling "glug" with a little bubble after it and a breath of air. */
  gulp: () => [
    { t: 0, f: 260, f2: 120, d: 0.1, type: 'sine', vol: 0.22, curve: 1.5, atk: 0.012 },
    { t: 0, f: 500, d: 0.06, type: 'noise', vol: 0.04, curve: 2.5, atk: 0.01 },
    { t: 0.065, f: 150, f2: 210, d: 0.06, type: 'sine', vol: 0.07, curve: 2, atk: 0.008 },
  ],
};
