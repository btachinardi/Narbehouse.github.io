/** Cutscenes, as data for engine/director.js. Each is a function of the context the game
 *  passes ({ world, mower, stations }) so shots can frame the real map.
 *  Captions are placeholders until the story is settled (see docs/STORY.md once written). */
import { ease } from '../engine/anim.js';
import { blockCenter } from '../game/world.js';
import { MAP, START, BLOCK } from './world.js';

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

  /** A new game: the camera sweeps over the whole world, past the places to come, and
   *  settles behind Mo on the first lawn (the way a 3D platformer opens on its castle). */
  intro: ({ mower }) => {
    const W = MAP[0].length * BLOCK, H = MAP.length * BLOCK;
    const [px, pz] = where('P'), [kx, kz] = where('K'), [cx, cz] = where('C');
    const [hx, hz] = where('H'), [sx, sz] = blockCenter(...START);
    return {
      name: 'intro',
      shots: [
        { duration: 6, ease: ease.inOutSine, caption: 'A big, big world of grass.',
          path: { pos: [[-W * 0.7, 26, H * 0.9], [-W * 0.3, 30, H * 0.2], [W * 0.1, 30, -H * 0.4], [W * 0.55, 24, -H * 0.55]],
                  look: [[0, 0, 0], [px, 0, pz], [cx, 0, cz], [kx, 0, kz]] } },
        { duration: 5, ease: ease.inOutSine, caption: 'Clover, sunset hills, crystal gardens and candy fields, all of it overgrown.',
          path: { pos: [[W * 0.55, 24, -H * 0.55], [W * 0.7, 18, 0], [W * 0.4, 14, H * 0.35], [hx + 8, 9, hz + 10]],
                  look: [[kx, 0, kz], [cx + 6, 0, cz + 10], [px, 0, pz + 6], [hx, 1, hz]] } },
        { duration: 4.5, ease: ease.inOutCubic, caption: 'And right here, by the house, Mo is ready to mow.',
          path: { pos: [[hx + 8, 9, hz + 10], [sx - 2, 7, sz + 12], [sx + 3, 5, sz + 9], [mower.x, 5.8, mower.z + 5.6]],
                  look: [[hx, 1, hz], [sx, 0.5, sz + 3], [mower.x, 0.6, mower.z], [mower.x, 0, mower.z - 2.5]] } },
      ],
      end: { settle: 1 },
    };
  },
};
