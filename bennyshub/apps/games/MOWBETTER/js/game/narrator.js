/** Babur talks: once-per-game lines for first moments (content/babur.js), spoken through the
 *  hub's voice and shown as a caption, one line at a time. Babur's lamp glows while it talks,
 *  so a player who cannot read still sees who is speaking. Settings → Spoken Hints off keeps
 *  Babur quiet (the wake-up scene still speaks). */
import { BABUR } from '../content/babur.js';
import { save } from './save.js';

const PER_WORD = 0.36, MIN_LINE = 1.8;

export function createNarrator({ speak, caption, talking }) {
  let queue = [], current = null, left = 0;
  let said = new Set();

  function lines(key, variant) {
    const v = BABUR[key];
    if (!v) return null;
    if (Array.isArray(v)) return v;
    return v[variant] || null;
  }

  return {
    /** The run's record of what has been said (saved with the game). */
    bind(list) { said = new Set(list || []); return said; },
    get said() { return [...said]; },
    /** Say a first-time line set, unless it has been said this game. */
    first(key, variant) {
      const id = variant ? key + ':' + variant : key;
      if (said.has(id) || !save.get('hints')) return false;
      const ls = lines(key, variant);
      if (!ls) return false;
      said.add(id);
      queue.push(...ls);
      return true;
    },
    /** Say a line now, whatever has been said before. */
    say(text) { queue.push(text); },
    /** Hold while a menu or scene is up: hide the caption, say the line again afterwards. */
    pause() { if (current) { queue.unshift(current); current = null; left = 0; caption(''); talking(false); } },
    clear() { queue = []; current = null; left = 0; caption(''); talking(false); },
    get busy() { return !!current || queue.length > 0; },
    update(dt) {
      if (current) {
        left -= dt;
        if (left > 0) return;
        current = null; caption(''); talking(false);
      }
      const next = queue.shift();
      if (!next) return;
      current = next;
      left = Math.max(MIN_LINE, next.split(/\s+/).length * PER_WORD) + 0.4;
      caption('Babur: ' + next);
      speak(next);
      talking(true);
    },
  };
}
