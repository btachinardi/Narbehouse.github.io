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
   *  The flyover ends on the two of them, a few metres apart: Babur on its loop, Mo in the
   *  grass. Then the camera visits each in turn and ends behind Mo. About 28 seconds; any
   *  switch press skips it, and the always-beats still wake Mo. */
  intro: ({ mower, railway, stage }) => {
    const W = MAP[0].length * BLOCK, H = MAP.length * BLOCK;
    const [px, pz] = where('P'), [kx, kz] = where('K'), [sx, sz] = blockCenter(...START);
    const sky = BIOMES[MAP[START[1]][START[0]]].sky;
    const dawn = ['#2a3d6b', '#f3b27a'];
    const mix = (a, b, k) => { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
      const c = [16, 8, 0].map(sh => Math.round(((pa >> sh) & 255) * (1 - k) + ((pb >> sh) & 255) * k));
      return '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); };
    const skyAt = k => stage.setSky(mix(dawn[0], sky[0], k), mix(dawn[1], sky[1], k));
    // Babur waits behind Mo and to its right, on its loop, so Mo drives away from it.
    const h = mower.heading, fx = Math.sin(h), fz = Math.cos(h);
    mower.sleep(true);
    railway.parkNear(mower.x - fx * 1.9 - fz * 2.6, mower.z - fz * 1.9 + fx * 2.6);
    const mo = mower.model, babur = railway.loco, bh = railway.heading;
    // The two-shot looks from the side of the pair that Mo faces, so Mo's eyes are in it.
    const [bx, bz] = railway.position, across = Math.atan2(bx - mower.x, bz - mower.z) + Math.PI / 2;
    const side = Math.sin(across) * fx + Math.cos(across) * fz > 0 ? 1 : -1;
    return {
      name: 'intro',
      shots: [
        { duration: 7, ease: ease.inOutSine, caption: WAKE.rains,
          beats: [{ at: 0, run: () => skyAt(0) }],
          path: { pos: [[-W * 0.55, 30, H * 0.85], [-W * 0.2, 34, H * 0.1], [W * 0.15, 30, -H * 0.3], [W * 0.4, 22, -H * 0.1]],
                  look: [[0, 0, 0], [px, 0, pz], [kx, 0, kz], [sx, 0, sz]] } },
        // The two of them, side by side, as the camera comes down out of the sky.
        { duration: 6.5, blend: 4, ease: ease.inOutSine, caption: WAKE.promise,
          beats: [{ at: 0.2, run: () => skyAt(0.15) }, { at: 0.7, run: () => skyAt(0.25) }],
          frame: { on: [mo, babur], side, dist: 6.5, height: 2.8, lift: 0.5, yaw: -0.3, to: { dist: 5.5, height: 2, yaw: 0.2 } } },
        // Babur, three-quarters from the front, lamp toward the camera.
        { duration: 5, blend: 1.6, ease: ease.inOutSine, caption: WAKE.first,
          beats: [{ at: 0.55, run: () => railway.whistle() }],
          focus: { on: babur, dist: 3.4, height: 1.5, lift: 0.7, yaw: bh + 0.7, to: { dist: 2.8, height: 1.3, yaw: bh + 0.45 } } },
        // Mo, face to face: the eyes open.
        { duration: 5, blend: 1.6, ease: ease.inOutSine, caption: WAKE.morning,
          beats: [0.1, 0.3, 0.5, 0.7, 0.9].map((at, i) => ({ at, run: () => skyAt(0.35 + i * 0.16) }))
            .concat([{ at: 0.4, always: true, run: () => { mower.sleep(false); skyAt(1); } }]),
          focus: { on: mo, dist: 2.5, height: 0.85, lift: 0.5, yaw: h + 0.35, to: { dist: 2.1, height: 0.8, yaw: h + 0.2 } } },
        // Round behind Mo and up, to where play begins.
        { duration: 4.5, ease: ease.inOutCubic, caption: WAKE.go,
          focus: { on: mo, dist: 2.1, height: 0.8, lift: 0.5, yaw: h + 0.2, to: { dist: 5.6, height: 5.4, lift: 0.2, yaw: h + Math.PI } } },
      ],
      end: { settle: 1.2 },
    };
  },
};
