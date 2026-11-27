/** Settings and the saved run, in localStorage under the `mowbetter-` prefix. Access settings
 *  (Auto Scan, scan speed, voice) are not here: they belong to the hub's shared managers.
 *  Storage can be missing or full; every call copes and the game still plays. */
import { WORLD_NAME } from '../content/world.js';
// Settings are shared; each world (main, test) keeps its own saved game.
const KEY_SETTINGS = 'mowbetter-settings', KEY_RUN = 'mowbetter-run-' + WORLD_NAME, VERSION = 1;

const DEFAULTS = {
  camera: 'follow',  // follow: high behind Mo | top: the whole lawn from above
  hints: true,       // speak short event lines
  animals: 'wander', // wander | still | off: animals that Mo must steer round
  ponds: 'rescue',   // rescue: Mo falls in and the rescue bot lifts it out | bump: ponds act like the fence
  motion: 'full',    // full | reduced: camera drift and how fast the follow camera swings
  sfx: true,
};

function read(key) { try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
function write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } }
function drop(key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }

const settings = { ...DEFAULTS, ...(read(KEY_SETTINGS) || {}) };
const listeners = new Set();

export const save = {
  get: k => settings[k],
  set(k, v) { settings[k] = v; write(KEY_SETTINGS, settings); listeners.forEach(f => f(k, v)); },
  onChange(f) { listeners.add(f); return () => listeners.delete(f); },
  loadRun() { const r = read(KEY_RUN); return r && r.version === VERSION ? r : null; },
  saveRun(run) { write(KEY_RUN, { ...run, version: VERSION }); },
  clearRun() { drop(KEY_RUN); },
  reset() { drop(KEY_RUN); Object.assign(settings, DEFAULTS); write(KEY_SETTINGS, settings); listeners.forEach(f => f('*')); },
};
