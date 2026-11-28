/** Every menu card, and all switch input.
 *
 * Two input contexts (ACCESSIBILITY.md §4, "If Ben stops pressing, does anything keep happening?"):
 *   card  CHOICE. A card is up and the lawn is frozen: title, Upgrades (the Skill Lines),
 *         a milestone's New! card, pause, settings, how to play. Runs on the hub's shared choice scanner, so the blank stop,
 *         Auto Scan, parking, the Space brake and Wait for Speech follow Hub Settings.
 *   scene A cutscene is playing. A press of either switch skips it (on release).
 *   live  MECHANIC. Mo always drives forward. Steering matches Benny's Race Tracks:
 *         two switches: hold Space to turn left, hold Enter to turn right, let go to go straight.
 *         one switch (Auto Scan on): hold Enter to turn the armed way; each release arms the
 *         other way, so a quick tap swaps sides. Space does nothing in play.
 *         Holding Enter for five seconds opens Pause, with a ring that fills (Race Tracks'
 *         gesture); the Pause button does too. Mouse or touch: hold the left or right half.
 * In cards everything fires on release. Every card opens on the blank, so a press that was
 * already down when it opened cannot pick anything. */
import { format } from './game.js';
import { LINES, nextTier, opener } from '../content/lines.js';
import { save } from './save.js';

const SCAN_BACK_HOLD = 3000;
const PAUSE_HOLD_SHOW = 2000;
const PAUSE_HOLD_MS = 5000;
const GHOST_MS = 380;
const ARM_MS = 6000;
const LINE_ICONS = { deck: '✂️', wheel: '🛞', bin: '🧺', pump: '🏭', battery: '🔋', sheep: '🐑', spin: '🌀', zoom: '💨' };

const $ = id => document.getElementById(id);
const vm = () => window.NarbeVoiceManager || null;
const sm = () => window.NarbeScanManager || null;
const speak = text => { const v = vm(); if (v && text) v.speak(text); };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createUI({ game, hud, audio, quality }) {
  let ctx = 'none', screen = null, opts = {}, items = [], card = null;
  let choice = null, lastLit = null, openedAt = 0, armed = { key: null, at: 0 };
  let settingsReturn = null, pauseReturn = null, armedDir = -1, pointerDir = 0;
  const down = { Space: false, Enter: false }, downAt = { Space: 0, Enter: 0 }, ignore = { Space: false, Enter: false };
  let backHold = null, backRepeat = null, didBack = false, braking = false, pauseWatch = null, pauseTicks = 0;
  const memory = new Map();
  const isAuto = () => !!sm()?.getSettings().autoScan;

  /* ══ cards ═══════════════════════════════════════════════════════════════ */
  const SCREENS = {
    title() {
      const saved = game.savedRun();
      const list = saved
        ? [{ id: 'continue', icon: '▶️', label: 'Continue', note: `${format(saved.coins || 0)} coins`, primary: true,
             speech: 'Continue', action: continueRun },
           armedItem('new', '🌱', 'New Game', 'Start a new game', 'Select again to start over. Your saved game will be replaced.', newRun)]
        : [{ id: 'play', icon: '▶️', label: 'Play', primary: true, speech: 'Play', action: newRun }];
      list.push(
        { id: 'howto', icon: '❓', label: 'How to Play', speech: 'How to play', action: () => show('howto', { page: 0 }) },
        { id: 'settings', icon: '⚙️', label: 'Settings', speech: 'Settings', action: openSettings },
        { id: 'exit', icon: '🚪', label: 'Exit Game', speech: 'Exit game', action: goToHub });
      return { title: 'Mow Better', kicker: 'A grass cutting game', items: list, speech: 'Mow Better', layout: 'col' };
    },

    howto({ page = 0 }) {
      const pages = [
        { t: 'Steer Mo', s: isAuto()
            ? 'Mo always drives forward. Hold Enter to turn the way the arrow shows. Let go and the arrow swaps sides, so a quick tap changes direction.'
            : 'Mo always drives forward. Hold Space to turn left. Hold Enter to turn right. Let go to drive straight.' },
        { t: 'The fence', s: 'If Mo drives straight into the fence, it spins round and sets off the other way. Brushing the fence just slides along it.' },
        { t: 'Fill the bin', s: 'Mo keeps the grass it cuts in its bin. When the bin is full, drive onto the Extractor pad. Its pipe empties the bin and turns the grass into coins.' },
        { t: 'Upgrades', s: 'When the Extractor has emptied the bin, the Upgrades card opens if you can buy something. Pick a line and buy its next upgrade. Upgrades with a diamond unlock something new.' },
        { t: 'New land', s: 'Mow almost all of the land inside the fence, and the fence opens onto more. Further away the grass is tougher, and it is worth much more.' },
        { t: 'Pause', s: 'Hold Enter for five seconds to pause, or use the Pause button. In menus, Space moves, Enter chooses, and holding Space goes back.' },
      ];
      const pg = pages[page];
      const list = [page < pages.length - 1
        ? { id: 'next', icon: '▶', label: 'Next: ' + pages[page + 1].t, speech: 'Next page. ' + pages[page + 1].t, action: () => show('howto', { page: page + 1 }) }
        : { id: 'first', icon: '⏮', label: 'Back to the start', speech: 'Back to the first page', action: () => show('howto', { page: 0 }) },
        backItem(() => show('title', { restore: true }))];
      return { kicker: `How to Play · ${page + 1} of ${pages.length}`, title: pg.t, sub: pg.s, items: list, layout: 'col',
        speech: `${pg.t}. ${pg.s}` };
    },

    shop() {
      const coins = game.run.coins;
      const list = [{ id: 'leave', icon: '🚜', label: 'Back to mowing', primary: true, speech: 'Back to mowing', action: leaveShop }];
      for (const line of LINES) {
        const n = nextTier(line, game.run.ranks), icon = LINE_ICONS[line.icon] || '⭐';
        if (n.locked) {
          // A line for a mechanic not bought yet: shown, greyed, so there is something to look forward to.
          const o = opener(line);
          list.push({ id: line.id, icon: '🔒', label: '???', note: `Opens with ${esc(o.line.name)}: ${esc(o.tier.name)}`, cls: 'line locked',
            lane: laneOf(line, n, coins, o),
            speech: `A locked line. It opens when you buy ${o.tier.name}, in ${o.line.name}.`, action: () => speak(`This line opens when you buy ${o.tier.name}, in ${o.line.name}.`) });
          continue;
        }
        const stars = line.tiers.map((t, i) => (t.milestone ? 'star' : '') + (i < n.rank ? ' have' : i === n.rank ? ' next' : ''));
        if (n.done) {
          list.push({ id: line.id, icon, label: line.name, note: 'All done!', tiers: stars, cls: 'line done', lane: laneOf(line, n, coins),
            speech: `${line.name}. All upgrades bought.`, action: () => speak(`${line.name} is all done.`) });
          continue;
        }
        const t = n.tier, can = n.cost <= coins, star = t.milestone ? '★ ' : '';
        list.push({ id: line.id, icon, label: line.name, note: `${star}${esc(t.name)}: ${esc(t.text)}`, value: `🪙 ${format(n.cost)}`,
          tiers: stars, cls: 'line' + (can ? '' : ' cant') + (t.milestone ? ' milestone' : ''), lane: laneOf(line, n, coins),
          speech: `${line.name}. Next, ${t.name}${t.milestone ? ', something new' : ''}. ${t.text} Costs ${format(n.cost)} coins.` +
            (can ? '' : ` You need ${format(n.cost - coins)} more.`),
          action: () => buyLine(line.id) });
      }
      return { kicker: `🪙 ${format(coins)} coins`, title: 'Upgrades', items: list, layout: 'lanes', coins, speech: `Upgrades. You have ${format(coins)} coins.` };
    },

    /** A gear building: its parts in order. The next one can be bought; owned ones are ticked. */
    gear({ kind }) {
      const x = game.nextGear(kind), coins = game.run.coins;
      const list = [{ id: 'leave', icon: '🚜', label: 'Back to mowing', primary: true, speech: 'Back to mowing', action: leaveShop }];
      x.g.items.forEach((it, i) => {
        const owned = i < x.n, next = i === x.n, can = next && it.cost <= coins;
        list.push({ id: 'g' + i, icon: owned ? '✅' : next ? x.g.icon : '🔒', label: it.name,
          note: esc(it.text), value: owned ? (i === x.n - 1 ? 'On Mo' : 'Owned') : `🪙 ${format(it.cost)}`,
          cls: 'line' + (owned ? ' done' : next ? (can ? '' : ' cant') : ' locked'),
          speech: owned ? `${it.name}. Owned.` : next ? `${it.name}. ${it.text} Costs ${format(it.cost)} coins.${can ? '' : ` You need ${format(it.cost - coins)} more.`}`
            : `${it.name}. Buy the ones before it first.`,
          action: () => {
            if (!next) { speak(owned ? 'You own this one.' : 'Buy the ones before it first.'); return; }
            const res = game.buyGear(kind);
            if (!res.ok) { audio.menu('tick'); speak(`You need ${format(it.cost - game.run.coins)} more coins.`); return; }
            refresh(); speak(`${it.name}! ${it.text}`);
          } });
      });
      return { kicker: `🪙 ${format(coins)} coins`, title: x.g.name, items: list, layout: 'col', speech: `${x.g.name}. You have ${format(coins)} coins.` };
    },

    /** A milestone was bought: say what it does. The box will play its demo video one day. */
    newthing({ line, tier, opens = [] }) {
      const more = opens.length ? ` A new upgrade line opens: ${opens.map(l => l.name).join(' and ')}.` : '';
      return { kicker: `New! · ${line.name}`, title: tier.name, sub: tier.text + more, burst: true, layout: 'col', demo: tier.demo,
        items: [{ id: 'ok', icon: '👍', label: 'Got it!', primary: true, speech: 'Got it', action: () => show('shop', { restore: true }) }],
        speech: `New! ${tier.name}. ${tier.text}${more}` };
    },

    worlddone() {
      return { kicker: 'Everything is mowed', title: 'You mowed the whole world!', sub: 'Every block of land is open and cut. Amazing work.', burst: true, layout: 'col',
        items: [
          { id: 'roam', icon: '🚜', label: 'Keep driving', primary: true, speech: 'Keep driving', action: goLive },
          { id: 'menu', icon: '🏠', label: 'Main Menu', speech: 'Main menu', action: toMenu },
        ], speech: 'You mowed the whole world! Amazing work.' };
    },

    pause() {
      return { title: 'Paused', items: [
        { id: 'continue', icon: '▶️', label: 'Continue', primary: true, speech: 'Continue', action: resumeFromPause },
        { id: 'settings', icon: '⚙️', label: 'Settings', speech: 'Settings', action: openSettings },
        { id: 'menu', icon: '🏠', label: 'Main Menu', note: 'Your game is saved', speech: 'Main menu. Your game is saved.', action: toMenu },
        { id: 'exit', icon: '🚪', label: 'Exit Game', speech: 'Exit game', action: goToHub },
      ], layout: 'col', speech: 'Paused' };
    },

    settings() {
      const v = vm(), s = sm();
      const tts = v ? v.getSettings().ttsEnabled : true;
      const voice = v?.getVoiceDisplayName ? v.getVoiceDisplayName(v.getCurrentVoice()) : 'Default';
      const auto = s ? s.getSettings().autoScan : false, speed = s ? s.getScanInterval() : 2000;
      const animals = save.get('animals'), ponds = save.get('ponds');
      const ANIMALS = { wander: 'Wandering', still: 'Standing still', off: 'None' };
      const ANIMALS_SAY = { wander: 'Animals, wandering. Steer round them as they move.', still: 'Animals, standing still. They never move.', off: 'Animals, none.' };
      const cam = save.get('camera'), hints = save.get('hints'), motion = save.get('motion'), sfx = save.get('sfx');
      const set = (k, val, say) => { save.set(k, val); refresh(); speak(say); };
      const list = [
        { id: 'graphics-quality', icon: '🖼️', label: 'Graphics quality', value: quality ? quality.label().replace('Graphics quality: ', '') : 'High',
          speech: quality ? quality.label() : 'Graphics quality', action: () => { if (!quality) return; quality.cycle(); refresh(); speak(quality.label()); } },
        { id: 'tts', icon: '🗣️', label: 'Text to Speech', value: tts ? 'On' : 'Off', speech: 'Text to speech, ' + (tts ? 'on' : 'off'),
          action: () => { if (!v) return; v.toggleTTS(); refresh(); if (v.getSettings().ttsEnabled) speak('Text to speech on'); } },
        { id: 'voice', icon: '🎙️', label: 'Voice', value: esc(voice), speech: 'Voice, ' + voice, action: () => { if (!v) return; v.cycleVoice(); refresh(); speak('Voice changed'); } },
        { id: 'camera', icon: '📷', label: 'Camera', value: cam === 'top' ? 'Whole Lawn' : 'Follow Mo',
          speech: cam === 'top' ? 'Camera, whole lawn. Looking down from above.' : 'Camera, follow Mo. Riding behind Mo.',
          action: () => { set('camera', cam === 'top' ? 'follow' : 'top', cam === 'top' ? 'Camera, follow Mo. Riding behind Mo.' : 'Camera, whole lawn. Looking down from above.'); game.snapCamera(); } },
        { id: 'animals', icon: '🦆', label: 'Animals', value: ANIMALS[animals], speech: ANIMALS_SAY[animals],
          action: () => { const n = { wander: 'still', still: 'off', off: 'wander' }[animals]; set('animals', n, ANIMALS_SAY[n]); game.refreshCritters(); } },
        { id: 'ponds', icon: '💧', label: 'Ponds', value: ponds === 'bump' ? 'Bump like a fence' : 'Rescue bot',
          speech: ponds === 'bump' ? 'Ponds, bump like a fence.' : 'Ponds, rescue bot. Mo can fall in, and the rescue bot lifts it out.',
          action: () => set('ponds', ponds === 'bump' ? 'rescue' : 'bump', ponds === 'bump' ? 'Ponds, rescue bot. Mo can fall in, and the rescue bot lifts it out.' : 'Ponds, bump like a fence.') },
        { id: 'hints', icon: '💬', label: 'Spoken Hints', value: hints ? 'On' : 'Off', speech: 'Spoken hints, ' + (hints ? 'on' : 'off'),
          action: () => set('hints', !hints, 'Spoken hints ' + (hints ? 'off' : 'on')) },
        { id: 'motion', icon: '🎥', label: 'Camera Motion', value: motion === 'reduced' ? 'Calm' : 'Lively',
          speech: motion === 'reduced' ? 'Camera motion, calm. The camera turns slowly.' : 'Camera motion, lively',
          action: () => set('motion', motion === 'reduced' ? 'full' : 'reduced', motion === 'reduced' ? 'Camera motion, lively' : 'Camera motion, calm. The camera turns slowly.') },
        { id: 'autoscan', icon: '🔁', label: 'Auto Scan', value: auto ? 'On — One Switch' : 'Off — Two Switches',
          speech: auto ? 'Auto scan on. One switch. Enter chooses.' : 'Auto scan off. Two switches. Space moves, Enter chooses.',
          action: () => { if (!s) return; s.toggleAutoScan(); refresh(); speak(s.getSettings().autoScan ? 'Auto scan on. One switch. Enter chooses.' : 'Auto scan off. Two switches. Space moves, Enter chooses.'); } },
        { id: 'scanspeed', icon: '⏲️', label: 'Scan Speed', value: (speed / 1000) + 's', speech: 'Scan speed, ' + (speed / 1000) + ' seconds',
          action: () => { if (!s) return; s.cycleScanSpeed(); refresh(); speak('Scan speed ' + (s.getScanInterval() / 1000) + ' seconds'); } },
        { id: 'sfx', icon: '🔊', label: 'Sound Effects', value: sfx ? 'On' : 'Off', speech: 'Sound effects, ' + (sfx ? 'on' : 'off'),
          action: () => { set('sfx', !sfx, 'Sound effects ' + (sfx ? 'off' : 'on')); audio.setEnabled(save.get('sfx')); } },
        armedItem('reset', '🗑️', 'Reset Progress', 'Reset progress', 'Select again to erase your saved game and these settings',
          () => { game.resetProgress(); save.reset(); audio.setEnabled(true); speak('Progress reset'); game.preview(); show('title'); }),
        backItem(backFromSettings),
      ];
      return { title: 'Settings', items: list, layout: 'grid', speech: 'Settings' };
    },
  };

  /** What a lane shows: each tier as a node in one of five states, the next tier, and
   *  whether the player can afford it. */
  let justBought = null, lastBought = null;   // the last purchase, so the lanes can show it

  function laneOf(line, n, coins, opens = null) {
    const icon = LINE_ICONS[line.icon] || '⭐';
    const nodes = line.tiers.map((t, i) => ({
      icon: t.icon || icon, milestone: !!t.milestone, name: t.name,
      state: n.locked ? 'locked' : i < n.rank ? 'bought' : i === n.rank ? (n.cost <= coins ? 'can' : 'need') : 'later',
    }));
    return { icon, name: n.locked ? '???' : line.name, rank: n.rank, total: line.tiers.length, nodes, locked: !!n.locked, done: !!n.done,
      next: n.tier ? { name: n.tier.name, text: n.tier.text, cost: n.cost, can: n.cost <= coins, milestone: !!n.tier.milestone } : null,
      opens: opens ? `${opens.tier.name}, in ${opens.line.name}` : null };
  }

  /** The Upgrades screen: every Skill Line is a lane of nodes, side by side. The player scans
   *  across the lanes (and Back), and choosing a lane buys its next node. Long lanes show a
   *  window around the next node, so every lane fits on screen. */
  function renderLanes(spec) {
    const el = $('overlay'), just = justBought;
    justBought = null;
    el.hidden = false;
    el.className = 'layout-lanes';
    const WINDOW = 6;
    const laneHtml = (it, n) => {
      const L = it.lane;
      const from = Math.max(0, Math.min(L.rank - 2, L.total - WINDOW)), to = Math.min(L.total, from + WINDOW);
      // Just bought in this lane: the new node pops, and if the window moved on, the chain
      // scrolls up one step so the eye follows it.
      const now = just?.id === it.id;
      const fromBefore = now ? Math.max(0, Math.min(L.rank - 3, L.total - WINDOW)) : from;
      const nodes = L.nodes.slice(from, to).map((nd, i) => {
        const idx = from + i, pop = now && idx === L.rank - 1 ? ' just' : '', price = nd.state === 'can' || nd.state === 'need' ? `<span class="price">🪙 ${format(L.next.cost)}</span>` : '';
        return `<li class="node ${nd.state}${nd.milestone ? ' milestone' : ''}${pop}" title="${esc(nd.name)}">
          <span class="disc"><span class="glyph">${nd.state === 'locked' ? '🔒' : nd.icon}</span></span>
          ${nd.state === 'can' ? '<span class="plus">+</span>' : ''}${nd.state === 'bought' ? '<span class="tick">✓</span>' : ''}${price}
        </li>`;
      }).join('');
      const more = to < L.total ? `<li class="more">+${L.total - to} more</li>` : '';
      const badge = L.next?.can ? '<span class="badge">+</span>' : '';
      return `<button type="button" class="item lane ${L.locked ? 'locked' : ''} ${L.done ? 'done' : ''} ${L.next?.can ? 'afford' : ''} ${now ? 'bought-now' : ''}" data-n="${n}">
        ${now ? `<span class="ribbon">✓ Bought!</span>` : ''}
        <span class="head"><span class="hicon">${L.locked ? '🔒' : L.icon}</span><span class="hname">${esc(L.name)}</span>
          <span class="hcount">${L.locked ? 'locked' : `${L.rank} / ${L.total}`}</span>${badge}</span>
        <ol class="chain${now && from > fromBefore ? ' slide' : ''}">${from > 0 ? `<li class="more">${from} bought</li>` : ''}${nodes}${more}</ol>
      </button>`;
    };
    const back = spec.items[0];
    el.innerHTML = `<div class="card lanes-card">
      <div class="lanes-top">
        <button type="button" class="item back ${back.primary ? 'primary' : ''}" data-n="0"><span class="icon">${back.icon}</span><span class="label">${esc(back.label)}</span></button>
        <h1>Upgrades</h1>
        <div class="wallet${just ? ' spent' : ''}"><span class="coin"></span>${format(spec.coins)}${just ? `<span class="minus">−${format(just.cost)}</span>` : ''}</div>
      </div>
      <div class="lanes">${spec.items.slice(1).map((it, i) => laneHtml(it, i + 1)).join('')}</div>
      <div class="detail${just ? ' bought' : ''}" id="laneDetail" aria-live="polite">${just ? `✓ Bought <b>${esc(just.name)}</b>!` : 'Pick a lane to see its next upgrade.'}</div>
      <div id="cardStatus" class="status"></div>
      <div class="lanes-legend"><span><i class="node bought"></i>Bought</span><span><i class="node can"></i>Can buy</span>
        <span><i class="node need"></i>Need coins</span><span><i class="node later"></i>Later</span><span><i class="node later milestone"></i>Unlocks something</span>
        <span><i class="node locked"></i>Locked</span><span class="keys">${legend()}</span></div>
    </div>`;
    el.querySelectorAll('.item').forEach(b => {
      const n = Number(b.dataset.n);
      b.addEventListener('pointerenter', () => point(n));
      b.addEventListener('click', () => pick(n));
    });
  }

  /** The detail line under the lanes follows the highlight. */
  function showLaneDetail(n) {
    const el = $('laneDetail'), it = items[n];
    if (!el || !it) return;
    const L = it.lane;
    if (!L) { el.innerHTML = 'Back to mowing.'; return; }
    if (L.locked) { el.innerHTML = `<b>Locked.</b> Opens when you buy ${esc(L.opens)}.`; return; }
    if (L.done) { el.innerHTML = `${lastBought?.id === it.id ? `<span class="ok">✓ Bought ${esc(lastBought.name)}!</span> ` : ''}<b>${esc(L.name)}</b>: all done!`; return; }
    const x = L.next;
    const note = lastBought?.id === it.id && Date.now() - lastBought.at < 4000 ? `<span class="ok">✓ Bought ${esc(lastBought.name)}!</span> Next: ` : '';
    el.innerHTML = `${note}<b>${esc(L.name)}</b> → ${x.milestone ? '★ ' : ''}<b>${esc(x.name)}</b>: ${esc(x.text)}
      <span class="${x.can ? 'ok' : 'short'}">🪙 ${format(x.cost)}${x.can ? '' : ` · need ${format(x.cost - game.run.coins)} more`}</span>`;
  }

  function backItem(action) { return { id: 'back', icon: '←', label: 'Back', speech: 'Back', action }; }

  /** A destructive item: the first select arms it, a second select within a few seconds does it. */
  function armedItem(id, icon, label, speech, armedSpeech, run) {
    const on = armed.key === id && Date.now() - armed.at < ARM_MS;
    return { id, icon, label, value: on ? 'Sure?' : '', cls: on ? 'armed' : '', speech: on ? armedSpeech : speech,
      action: () => {
        if (armed.key === id && Date.now() - armed.at < ARM_MS) { armed = { key: null, at: 0 }; run(); }
        else { armed = { key: id, at: Date.now() }; refresh(); speak(armedSpeech); }
      } };
  }

  function render(spec) {
    if (spec.layout === 'lanes') return renderLanes(spec);
    const el = $('overlay');
    el.hidden = false;
    el.className = 'layout-' + (spec.layout || 'col');
    const pips = it => it.tiers ? `<span class="pips">${it.tiers.map(c => `<i class="${c}"></i>`).join('')}</span>` : '';
    el.innerHTML = `<div class="card${spec.burst ? ' burst' : ''}">
      ${spec.kicker ? `<div class="kicker">${esc(spec.kicker)}</div>` : ''}
      <h1>${esc(spec.title)}</h1>
      ${spec.sub ? `<p class="sub">${esc(spec.sub)}</p>` : ''}
      ${spec.demo !== undefined ? `<div class="demo" data-demo="${esc(spec.demo || '')}"><span>▶</span>Video coming soon</div>` : ''}
      <div class="items">${spec.items.map((it, n) => `<button type="button" class="item ${it.primary ? 'primary' : ''} ${it.cls || ''}" data-n="${n}">
        <span class="icon" aria-hidden="true">${it.icon || ''}</span>
        <span class="text"><span class="label">${esc(it.label)}</span>${it.note ? `<span class="note">${it.note}</span>` : ''}${pips(it)}</span>
        ${it.value !== undefined && it.value !== '' ? `<span class="value">${it.value}</span>` : ''}
      </button>`).join('')}</div>
      <div id="cardStatus" class="status"></div>
      <div class="legend">${legend()}</div>
    </div>`;
    el.querySelectorAll('.item').forEach(b => {
      const n = Number(b.dataset.n);
      b.addEventListener('pointerenter', () => point(n));
      b.addEventListener('click', () => pick(n));
    });
  }

  function legend() {
    return isAuto() ? '<kbd>Enter</kbd> chooses the highlighted item'
      : '<kbd>Space</kbd> next · <kbd>Enter</kbd> choose · hold <kbd>Space</kbd> back';
  }

  function context() {
    const els = [...$('overlay').querySelectorAll('.item')];
    return { key: 'card:' + screen, statusHost: $('cardStatus'),
      items: items.map((it, n) => ({ id: screen + ':' + it.id, label: () => it.speech || it.label, element: els[n], labelElement: els[n], n })) };
  }

  /** Open a card. restore: land on the item that was lit when this card was last left. */
  function show(name, o = {}) {
    if (screen && ctx === 'card' && choice?.active) {
      const st = choice.getState();
      if (st.id) memory.set(screen, st.id);
    }
    screen = name; opts = o;
    card = SCREENS[name](o);
    items = card.items;
    ctx = 'card';
    hud.setLive(false);
    openedAt = performance.now();
    render(card);
    swallowHeld();
    if (choice) {
      choice.sync(context(), { fresh: true, restoreId: o.restore ? memory.get(name) : null });
      announceOpen(card.speech);
    } else speak(card.speech);
  }

  /** Redraw the open card in place: the highlight stays on the same item. */
  function refresh() {
    if (ctx !== 'card') return;
    card = SCREENS[screen](opts);
    items = card.items;
    render(card);
    if (choice) choice.sync(context());
  }

  function closeCard() {
    if (choice) choice.sync(null);
    $('overlay').hidden = true;
    $('overlay').innerHTML = '';
    screen = null;
  }

  /* ══ the shared choice scanner ═══════════════════════════════════════════ */
  function initChoice() {
    if (!window.NarbeChoiceScanAdapter || !sm()) return;
    choice = window.NarbeChoiceScanAdapter.create({
      holdThreshold: SCAN_BACK_HOLD, stateHost: document.body, speak,
      onHighlight(item, state) {
        if (state.suspended) return;
        $('overlay').querySelectorAll('.item').forEach(b => b.classList.remove('lit', 'paused'));
        if (screen === 'shop') showLaneDetail(item ? item.n : -1);
        if (item?.element) {
          item.element.classList.add('lit');
          item.element.classList.toggle('paused', !!state.braked);
          item.element.scrollIntoView({ block: 'nearest' });
        }
        const id = item ? item.id : null;
        if (id !== null && id !== lastLit) audio.menu('hover');
        lastLit = id;
      },
      onSelect(item) {
        const it = items[item.n];
        if (!it) return;
        audio.menu('select');
        it.action?.();
      },
    });
  }

  function announceOpen(text) {
    if (!choice || !choice.active) { speak(text); return; }
    const st = choice.getState(), it = st.index >= 0 ? choice.context.items[st.index] : null;
    const parking = !it && isAuto() && sm().isParkingEnabled?.();
    const tail = it ? it.label() : parking ? 'Park.' : '';
    const say = [text, tail].filter(Boolean).join('. ');
    if (say) choice.announce(say, { parkingLabel: parking });
  }

  function point(n) {
    const it = choice?.context?.items.find(c => c.n === n);
    if (it) choice.align(it.id);
  }
  function pick(n) {
    if (performance.now() - openedAt < GHOST_MS) return;
    if (!choice || !choice.active) { const it = items[n]; if (it) { audio.menu('select'); it.action?.(); } return; }
    point(n); choice.select();
  }

  /* ══ switch input ════════════════════════════════════════════════════════ */
  const isSwitch = c => c === 'Space' || c === 'Enter' || c === 'NumpadEnter';
  const norm = c => (c === 'NumpadEnter' ? 'Enter' : c);
  function clearBack() { clearTimeout(backHold); backHold = null; clearInterval(backRepeat); backRepeat = null; didBack = false; }
  function clearPauseWatch() { clearInterval(pauseWatch); pauseWatch = null; pauseTicks = 0; hud.ring(0); }
  function swallowHeld() { game.setSteer(0); hud.steer(0, null); for (const k of ['Space', 'Enter']) if (down[k]) { ignore[k] = true; down[k] = false; } clearBack(); clearPauseWatch(); braking = false; choice?.setInputHeld(false); }

  function onKeyDown(e) {
    if (!isSwitch(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    const k = norm(e.code);
    if (ignore[k]) ignore[k] = false;
    if (down[k]) return;
    down[k] = true; downAt[k] = performance.now();
    if (ctx === 'card' && choice?.active) {
      if (k === 'Space') braking = choice.brakePress();
      if (k !== 'Space' || !braking) choice.setInputHeld(true);
      if (k === 'Space' && !braking && !backHold && !backRepeat) {
        didBack = false;
        backHold = setTimeout(() => {
          backHold = null; didBack = true; choice.step(-1);
          backRepeat = setInterval(() => choice.step(-1), sm()?.getScanInterval() || 2000);
        }, SCAN_BACK_HOLD);
      }
    }
    if (ctx === 'live') { applySteer(); if (k === 'Enter') watchPauseHold(); }
  }

  /** Push the held switches down to the game as a turn: -1 left, 0 straight, 1 right. */
  function applySteer() {
    if (ctx !== 'live') { game.setSteer(0); return; }
    let dir;
    if (isAuto()) dir = down.Enter ? armedDir : 0;
    else dir = (down.Enter ? 1 : 0) - (down.Space ? 1 : 0);
    if (!down.Space && !down.Enter) dir = pointerDir;
    game.setSteer(dir);
    hud.steer(dir, isAuto() ? armedDir : null);
  }
  function flipArmed() {
    armedDir = -armedDir;
    audio.menu('tick');
    if (save.get('hints')) speak(armedDir < 0 ? 'Left' : 'Right');
    hud.steer(0, armedDir);
  }

  function watchPauseHold() {
    clearPauseWatch();
    pauseWatch = setInterval(() => {
      if (!down.Enter) { clearPauseWatch(); return; }
      const held = performance.now() - downAt.Enter;
      if (held >= PAUSE_HOLD_MS) { clearPauseWatch(); down.Enter = false; ignore.Enter = true; openPause(); return; }
      if (held < PAUSE_HOLD_SHOW) return;
      hud.ring((held - PAUSE_HOLD_SHOW) / (PAUSE_HOLD_MS - PAUSE_HOLD_SHOW));
      const secs = Math.floor(held / 1000);
      if (secs > pauseTicks) { pauseTicks = secs; audio.menu('tick'); }
    }, 50);
  }

  function onKeyUp(e) {
    if (!isSwitch(e.code)) return;
    e.preventDefault();
    const k = norm(e.code);
    if (ignore[k]) { ignore[k] = false; down[k] = false; return; }
    if (!down[k]) return;
    down[k] = false;
    if (k === 'Enter') clearPauseWatch();
    if (ctx === 'scene') { game.skipScene(); return; }
    if (ctx === 'live') { applySteer(); if (isAuto() && k === 'Enter') flipArmed(); return; }
    if (ctx !== 'card' || !choice?.active) return;
    if (k === 'Space') {
      const wasBack = didBack, wasBrake = braking;
      clearBack(); braking = false;
      if (wasBrake) choice.brakeRelease();
      else if (!wasBack) choice.step(1);
    } else choice.select();
    choice.setInputHeld(down.Space || down.Enter);
  }

  function onBlur() { for (const k of ['Space', 'Enter']) { down[k] = false; ignore[k] = false; } pointerDir = 0; clearBack(); clearPauseWatch(); braking = false; choice?.cancelInput(); applySteer(); }

  /** Mouse or touch: hold the left or right half of the lawn to turn that way. */
  function onPointer(e) {
    if (ctx !== 'live') return;
    pointerDir = e.type === 'pointerup' || e.type === 'pointercancel' || e.type === 'pointerleave' ? 0
      : e.clientX < innerWidth / 2 ? -1 : 1;
    applySteer();
  }

  /* ══ flow ════════════════════════════════════════════════════════════════ */
  function goLive() {
    closeCard();
    ctx = 'live';
    swallowHeld();
    pointerDir = 0;
    hud.setLive(true);
    applySteer();
    game.setFrozen(false);
  }
  async function newRun() {
    game.newRun();
    closeCard();
    ctx = 'scene';
    swallowHeld();
    hud.setLive(false);
    await game.playScene('intro');
    goLive();
    game.narrate('steer', isAuto() ? 'one' : 'two');
  }
  function continueRun() {
    game.resume(game.savedRun());
    goLive();
  }
  function buyLine(id) {
    const res = game.buy(id);
    if (!res.ok) { audio.menu('tick'); speak(res.done ? 'All done.' : `You need ${format(res.cost - game.run.coins)} more coins.`); return; }
    justBought = { id, rank: res.rank, name: res.tier.name, cost: res.cost };
    lastBought = { id, name: res.tier.name, at: Date.now() };
    if (res.tier.milestone) { game.narrate('milestone', res.tier.name); show('newthing', { line: res.line, tier: res.tier, opens: LINES.filter(l => l.opensWith?.line === id && l.opensWith.rank === res.rank + 1) }); return; }
    refresh();
    speak(`Bought ${res.tier.name}! ${res.tier.text}`);
  }
  function leaveShop() { closeCard(); ctx = 'live'; swallowHeld(); hud.setLive(true); applySteer(); game.leaveShop(); }
  function openPause() { if (ctx !== 'live') return; game.setFrozen(true); pauseReturn = 'live'; show('pause'); }
  function resumeFromPause() { pauseReturn = null; goLive(); }
  function toMenu() { game.saveNow(); game.setFrozen(true); show('title'); }
  function openSettings() { armed = { key: null, at: 0 }; settingsReturn = { screen, opts }; show('settings'); }
  function backFromSettings() { armed = { key: null, at: 0 }; const r = settingsReturn || { screen: 'title', opts: {} }; show(r.screen, { ...r.opts, restore: true }); }
  function goToHub() {
    if (choice) choice.sync(null);
    game.saveNow();
    speak('Exiting to hub');
    setTimeout(() => {
      if (window.parent && window.parent !== window) window.parent.postMessage({ action: 'focusBackButton' }, '*');
      else window.location.href = '../../../index.html';
    }, 700);
  }

  return {
    init() {
      initChoice();
      document.addEventListener('keydown', onKeyDown);
      document.addEventListener('keyup', onKeyUp);
      window.addEventListener('blur', onBlur);
      document.addEventListener('narbe-input-cancelled', onBlur);
      sm()?.subscribe?.(() => { if (ctx === 'card') refresh(); });
      quality?.subscribe?.(() => { game.setDensity(); if (screen === 'settings') refresh(); });
      $('pauseBtn').addEventListener('click', openPause);
      for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'pointerleave'])
        $('stage').addEventListener(t, e => { if (t !== 'pointermove' || e.buttons) onPointer(e); });
      game.preview();
      show('title');
    },
    openShop() { show('shop'); },
    openGear(kind) { show('gear', { kind }); },
    /** New land: a short cutscene shows it (skippable), then play resumes. */
    async unlocked(info) {
      const n = info.blocks.length;
      ctx = 'scene';
      swallowHeld();
      hud.setLive(false);
      hud.banner('New land!', `${info.biome.name}${n > 1 ? ` · ${n} blocks` : ''}`);
      await game.playScene('unlock', info);
      goLive();
    },
    worldDone() { show('worlddone'); },
    hint(text) { if (save.get('hints')) speak(text); },
    caption(text) { const el = $('caption'); el.textContent = text; el.hidden = !text; },
    say(text) { speak(text); },
    skipHint(on) { $('skipHint').hidden = !on; },
    get context() { return ctx; },
  };
}
