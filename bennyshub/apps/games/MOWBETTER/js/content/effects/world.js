/** The world: new land opening, and helper sheep.
 *  Effects are stacks of layers for engine/vfx.js; sounds are note recipes for kit/synth.js.
 *  Read docs/EFFECTS.md before changing these. Preview: tools/fx.html?effect=<name>. */
const GOLD = '#ffd23f';
const CONFETTI = ['#ff5a9e', '#4cc9ff', GOLD, '#b583ff'];

/** Opened edges arrive with delay 0, 0.25, 0.5...; spread them to 0.4 s apart so the
 *  stacked rings and bursts stay under three a second. */
const EDGE_GAP = 1.6;
const edgeAt = (c, t) => (c.delay || 0) * EDGE_GAP + t;
const edgeIndex = c => Math.round((c.delay || 0) / 0.25);
/** The first edge plays the full fanfare; later edges add one rising chime each. */
const EDGE_SOUNDS = ['done', 'unlockChimeE', 'unlockChimeG', 'unlockChimeC'];

/** One confetti colour: flutters up high and drifts down slowly. */
const confetti = (color, count) => ({ type: 'burst', shape: 'chip', count, color, glow: 1.15,
  speed: 6, up: 6.5, gravity: 4.5, drag: 1.6, size: 0.17, life: 2.4, delay: c => edgeAt(c, 0.08) });

export const EFFECTS = {
  /** A new block of land opens, once per opened fence edge.
   *  { x, z, y } at the fence that opened, color: the new land's grass tip,
   *  delay: 0.25 s per edge after the first (several edges fire in a row). */
  unlock: { layers: [
    // Anticipation: a soft glow swells at the fence.
    { type: 'burst', shape: 'smoke', count: 4, color: '#fff6c8', glow: 1.2, fade: 'alpha', grow: 3, speed: 0.4, up: 0.6, gravity: 0, size: 0.9, life: 0.5, delay: c => edgeAt(c, 0) },
    // Impact: confetti in party colours plus the new grass colour, gold stars, a spark fountain.
    confetti(c => c.color || '#8ee06a', 18),
    ...CONFETTI.map(color => confetti(color, 14)),
    { type: 'burst', shape: 'star', count: 12, color: GOLD, glow: 2, speed: 5, up: 6, gravity: 5, size: 0.2, life: 1.6, delay: c => edgeAt(c, 0.08) },
    { type: 'burst', shape: 'spark', count: 26, color: '#fff3b0', glow: 2.2, speed: 6, up: 8, gravity: 6, drag: 2, size: 0.09, life: 1, delay: c => edgeAt(c, 0.08) },
    { type: 'ring', radius: 7, color: GOLD, glow: 1.6, life: 1.1, delay: c => edgeAt(c, 0.08) },
    { type: 'ring', radius: 4, color: c => c.color || '#8ee06a', glow: 1.5, life: 0.9, delay: c => edgeAt(c, 0.08) },
    { type: 'shake', amount: c => (edgeIndex(c) ? 0.05 : 0.1), time: 0.4, delay: c => edgeAt(c, 0.08) },
    // Settle: a second, smaller shower of stars drifting down after the pop.
    { type: 'burst', shape: 'star', count: 6, color: '#fff', glow: 1.6, speed: 2.5, up: 5, gravity: 3, size: 0.13, life: 1.4, delay: c => edgeAt(c, 0.55) },
    { type: 'sound', sound: c => EDGE_SOUNDS[Math.min(EDGE_SOUNDS.length - 1, edgeIndex(c))],
      volume: c => (edgeIndex(c) ? 0.5 : 0.8), delay: c => edgeAt(c, 0) },
  ] },
  /** A sheep empties its belly at the Extractor. { target: sheep model, text: '+N' coins } */
  sheepDeliver: { layers: [
    // Hearts pop out of the sheep, two big ones float up; then a few coins hop at its feet.
    { type: 'burst', shape: 'heart', count: 6, color: '#ff7eb6', glow: 1.5, speed: 1.3, up: 3.4, gravity: 3, size: 0.16, life: 1.3 },
    { type: 'burst', shape: 'heart', count: 2, color: '#ff4f9a', glow: 1.5, speed: 0.5, up: 2.4, gravity: -0.8, drag: 0.8, grow: 0.3, size: 0.24, life: 1.5 },
    { type: 'burst', shape: 'coin', count: 4, color: GOLD, glow: 1.6, speed: 1.6, up: 4, gravity: 9, size: 0.16, life: 0.8, delay: 0.3 },
    { type: 'text', text: c => c.text, color: GOLD, y: 1.2, delay: 0.3 },
    { type: 'sound', sound: 'baa', volume: 0.55 },
    { type: 'sound', sound: 'sheepTing', volume: 0.35, delay: 0.32 },
  ] },
};

/** A soft rising chime for each extra opened edge, landing on one note of the C chord. */
const chime = f => () => [
  { t: 0, f: 2400, d: 0.07, type: 'noise', vol: 0.05, curve: 3 },
  { t: 0.02, f: f / 2, d: 0.35, type: 'triangle', vol: 0.12, curve: 2.4 },
  { t: 0.02, f, d: 0.45, type: 'sine', vol: 0.1, curve: 2.8 },
  { t: 0.1, f: f * 1.5, d: 0.3, type: 'sine', vol: 0.04, curve: 3 },
];

export const SOUNDS = {
  /** The fanfare: a rising whoosh, ta-da-da-DAAA on C E G C, a full C chord, a sparkle tail. */
  done: () => [
    { t: 0, f: 300, f2: 2200, d: 0.32, type: 'noise', vol: 0.06, curve: 0.8, atk: 0.2 },
    { t: 0.12, f: 523, d: 0.13, type: 'triangle', vol: 0.2, curve: 1.6 },
    { t: 0.12, f: 523, d: 0.1, type: 'square', vol: 0.03, curve: 2 },
    { t: 0.25, f: 659, d: 0.13, type: 'triangle', vol: 0.2, curve: 1.6 },
    { t: 0.25, f: 659, d: 0.1, type: 'square', vol: 0.03, curve: 2 },
    { t: 0.38, f: 784, d: 0.13, type: 'triangle', vol: 0.2, curve: 1.6 },
    { t: 0.38, f: 784, d: 0.1, type: 'square', vol: 0.03, curve: 2 },
    { t: 0.51, f: 2000, d: 0.1, type: 'noise', vol: 0.07, curve: 3 },
    { t: 0.51, f: 131, d: 0.8, type: 'sine', vol: 0.14, curve: 2 },
    { t: 0.51, f: 523, d: 0.85, type: 'triangle', vol: 0.12, curve: 1.8 },
    { t: 0.51, f: 1047, d: 0.85, type: 'triangle', vol: 0.2, curve: 1.6 },
    { t: 0.51, f: 1047, d: 0.4, type: 'square', vol: 0.03, curve: 2 },
    { t: 0.51, f: 1319, d: 0.8, type: 'sine', vol: 0.1, curve: 2 },
    { t: 0.51, f: 1568, d: 0.8, type: 'sine', vol: 0.08, curve: 2.4 },
    { t: 0.72, f: 2093, d: 0.2, type: 'sine', vol: 0.035, curve: 3 },
    { t: 0.8, f: 2637, d: 0.2, type: 'sine', vol: 0.03, curve: 3 },
    { t: 0.88, f: 3136, d: 0.25, type: 'sine', vol: 0.025, curve: 3 },
    { t: 0.98, f: 2093, d: 0.35, type: 'sine', vol: 0.025, curve: 3 },
  ],
  unlockChimeE: chime(1319),
  unlockChimeG: chime(1568),
  unlockChimeC: chime(2093),
  /** A soft, wobbly baa: short slides that dip and rise give the bleat its shake. */
  baa: () => [
    { t: 0, f: 300, f2: 340, d: 0.1, type: 'saw', vol: 0.06, curve: 0.6, atk: 0.04 },
    { t: 0, f: 600, f2: 680, d: 0.1, type: 'triangle', vol: 0.05, curve: 0.6, atk: 0.04 },
    ...[0, 1, 2, 3].map(i => ({ t: 0.09 + i * 0.075, f: 340 - i * 6, f2: 322 - i * 6, d: 0.085, type: 'saw', vol: 0.065 - i * 0.008, curve: 0.9, atk: 0.012 })),
    ...[0, 1, 2, 3].map(i => ({ t: 0.09 + i * 0.075, f: 680 - i * 12, f2: 644 - i * 12, d: 0.085, type: 'triangle', vol: 0.05 - i * 0.007, curve: 0.9, atk: 0.012 })),
  ],
  /** Coins from the sheep's delivery: two soft bell notes, G then C. */
  sheepTing: () => [
    { t: 0, f: 1568, d: 0.14, type: 'sine', vol: 0.09, curve: 2.6 },
    { t: 0.07, f: 2093, d: 0.3, type: 'sine', vol: 0.1, curve: 3 },
    { t: 0.07, f: 1047, d: 0.25, type: 'triangle', vol: 0.05, curve: 2.6 },
  ],
};
