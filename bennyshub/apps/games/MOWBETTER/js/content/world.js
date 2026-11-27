/** Which world the game runs. Every world file has the same shape (see worlds/test.js):
 *    worlds/main.js  the real game world (a generated draft until the world design pass)
 *    worlds/test.js  a small world for quickly testing mechanics, progression and assets
 *  Pick with ?world=test in the address. Each world keeps its own save. */
import * as main from './worlds/main.js';
import * as test from './worlds/test.js';

const WORLDS = { main, test };
const asked = (() => { try { return new URLSearchParams(location.search).get('world'); } catch (e) { return null; } })();
export const WORLD_NAME = WORLDS[asked] ? asked : 'main';
const W = WORLDS[WORLD_NAME];

export const { BLOCK, MAP, START, BIOMES, STATIONS, FEATURES, TERRAIN } = W;
