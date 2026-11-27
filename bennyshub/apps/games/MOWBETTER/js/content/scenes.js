/** Cutscenes, as data for engine/director.js. Each is a function of the context the game
 *  passes ({ world, mower, stations }) so shots can frame the real map.
 *  Captions are placeholders until the story is settled (see docs/STORY.md once written). */
import { ease } from '../engine/anim.js';
import { blockCenter } from '../game/world.js';
import { MAP, START, BLOCK, BIOMES } from './world.js';
import { WAKE } from './babur.js';

const where = ch => {
  for (let r = 0; r < MAP.length; r++) for (let c = 0; c < MAP[0].length; c++) if (MAP[r][c] === ch) return blockCenter(c, r);
  return [0, 0];
};

export const SCENES = {
  /** New land opens: fly from Mo to the opening fence, open it as the camera arrives, glide
   *  over the new blocks with a line of dialog, and settle back behind Mo.
   *  Context: { blocks, biome, edges, from (camera position), open() } */
  unlock: ({ mower, blocks, biome, edges, from, open, line }) => {
    const centers = blocks.map(b => blockCenter(...b));
    const cx = centers.reduce((a, p) => a + p[0], 0) / centers.length, cz = centers.reduce((a, p) => a + p[1], 0) / centers.length;
    const [ex, ez] = edges[0];
    const dx = cx - ex, dz = cz - ez, len = Math.hypot(dx, dz) || 1, ux = dx / len, uz = dz / len;
    return {
      name: 'unlock',
      shots: [
        { duration: 2.2, ease: ease.inOutCubic, caption: '',
          path: { pos: [from, [from[0], from[1] + 6, from[2]], [ex - ux * 9, 9, ez - uz * 9], [ex - ux * 6, 6.5, ez - uz * 6]],
                  look: [[mower.x, 0, mower.z], [mower.x, 0, mower.z], [ex, 0.5, ez], [ex, 0.5, ez]] },
          beats: [{ at: 0.85, always: true, run: open }] },
        { duration: 4.2, ease: ease.inOutSine, caption: line || `New land! ${biome.name}.`,
          path: { pos: [[ex - ux * 6, 6.5, ez - uz * 6], [ex + ux * 2 - uz * 4, 8, ez + uz * 2 + ux * 4], [cx - uz * 6, 9, cz + ux * 6], [cx - ux * 3 - uz * 5, 10, cz - uz * 3 + ux * 5]],
                  look: [[ex, 0.5, ez], [cx, 0, cz], [cx, 0, cz], [cx, 0, cz]] } },
      ],
      end: { settle: 1.4 },
    };
  },

  /** A new game: dawn over the overgrown world, then Babur's whistle wakes Mo (docs/STORY.md).
   *  About 28 seconds; any switch press skips it, and the always-beats still wake Mo. */
  intro: ({ mower, railway, stage }) => {
    const W = MAP[0].length * BLOCK, H = MAP.length * BLOCK;
    const [px, pz] = where('P'), [kx, kz] = where('K'), [sx, sz] = blockCenter(...START);
    const sky = BIOMES[MAP[START[1]][START[0]]].sky;
    const dawn = ['#2a3d6b', '#f3b27a'];
    const mix = (a, b, k) => { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
      const c = [16, 8, 0].map(sh => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k));
      return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); };
    const skyAt = k => stage.setSky(mix(dawn[0], sky[0], k), mix(dawn[1], sky[1], k));
    // Mo's front and right, from its heading, so the close-ups face its eyes.
    const fx = Math.sin(mower.heading), fz = Math.cos(mower.heading), rx = -fz, rz = fx;
    const near = (f, r, y) => [mower.x + fx * f + rx * r, y, mower.z + fz * f + rz * r];
    const bx = mower.x + rx * 2.4 - fx * 1.5, bz = mower.z + rz * 2.4 - fz * 1.5;
    return {
      name: 'intro',
      shots: [
        { duration: 7, ease: ease.inOutSine, caption: WAKE.rains,
          beats: [{ at: 0, run: () => { skyAt(0); mower.sleep(true); railway.parkNear(bx, bz); } }],
          path: { pos: [[-W * 0.55, 30, H * 0.85], [-W * 0.2, 34, H * 0.1], [W * 0.15, 30, -H * 0.3], [W * 0.4, 22, -H * 0.1]],
                  look: [[0, 0, 0], [px, 0, pz], [kx, 0, kz], [sx, 0, sz]] } },
        { duration: 6, ease: ease.inOutSine, caption: WAKE.promise,
          beats: [{ at: 0.2, run: () => skyAt(0.15) }, { at: 0.7, run: () => skyAt(0.25) }],
          path: { pos: [[W * 0.4, 22, -H * 0.1], [W * 0.25, 12, sz - 12], [sx + 8, 6, sz - 4], [bx + 4, 2.6, bz - 4]],
                  look: [[sx, 0, sz], [sx, 0, sz], [bx, 0.8, bz], [bx, 0.8, bz]] } },
        { duration: 5, ease: ease.inOutSine, caption: WAKE.first,
          beats: [{ at: 0.55, run: () => railway.whistle() }],
          from: { pos: [bx + 4, 2.6, bz - 4], look: [bx, 0.8, bz] },
          to: { pos: near(2.3, 0.9, 1.3), look: [mower.x, 0.6, mower.z] } },
        { duration: 5, ease: ease.inOutSine, caption: WAKE.morning,
          beats: [0.1, 0.3, 0.5, 0.7, 0.9].map((at, i) => ({ at, run: () => skyAt(0.35 + i * 0.16) }))
            .concat([{ at: 0.25, always: true, run: () => { mower.sleep(false); skyAt(1); } }]),
          from: { pos: near(2.3, 0.9, 1.3), look: [mower.x, 0.6, mower.z] },
          to: { pos: near(3.2, 1.6, 2.0), look: [mower.x, 0.5, mower.z] } },
        { duration: 4.5, ease: ease.inOutCubic, caption: WAKE.go,
          path: { pos: [near(3.2, 1.6, 2.0), near(1, 5, 4), near(-4.5, 2, 5.4), near(-5.6, 0, 5.8)],
                  look: [[mower.x, 0.5, mower.z], [mower.x, 0.4, mower.z], near(1.5, 0, 0.2), near(2.5, 0, 0)] } },
      ],
      end: { settle: 1 },
    };
  },
};
