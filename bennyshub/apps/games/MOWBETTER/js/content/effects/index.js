/** Every effect and sound, merged from the per-topic files. Each file is owned by one topic,
 *  so several people (or agents) can work on effects at once without touching each other. */
import * as mowing from './mowing.js';
import * as stations from './stations.js';
import * as skills from './skills.js';
import * as world from './world.js';
import * as hazards from './hazards.js';
import * as railway from './railway.js';

const TOPICS = { mowing, stations, skills, world, hazards, railway };
export const EFFECTS = {}, SOUNDS = {};
for (const [topic, mod] of Object.entries(TOPICS)) {
  for (const [k, v] of Object.entries(mod.EFFECTS)) { if (EFFECTS[k]) console.warn(`effect "${k}" defined twice (${topic})`); EFFECTS[k] = v; }
  for (const [k, v] of Object.entries(mod.SOUNDS)) { if (SOUNDS[k]) console.warn(`sound "${k}" defined twice (${topic})`); SOUNDS[k] = v; }
}
