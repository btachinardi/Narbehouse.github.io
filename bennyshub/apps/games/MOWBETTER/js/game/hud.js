/** The heads-up display.
 *    top left    the region Mo is in, the level, and how much of the open land is mowed
 *    top middle  the bin: one coloured segment per material, in proportion, and FULL
 *    top right   coins, and the Pause button
 *    bottom left one ring per skill, each filling on its own, with the skill's own icon
 *    bottom      the steering arrows
 *    in the world labels over the stations, floating numbers, and a pointer to the nearest
 *                Extractor while the bin is full */
import * as THREE from 'three';
import { format, DONE_AT, colorOf, nameOf } from './game.js';
import { SKILLS } from '../content/skills.js';

const $ = id => document.getElementById(id);
const RING = 2 * Math.PI * 26;

export function createHud(camera) {
  const root = $('hud');
  root.innerHTML = `
    <div class="panel region"><div class="name" id="hudRegion"></div><div class="bar"><i id="hudMowed"></i></div><div class="small" id="hudMowedText"></div></div>
    <div class="panel bin" id="hudBin"><div class="row"><span class="name">Bin</span><span class="small" id="hudBinText"></span></div><div class="bar stack" id="hudBinBar"></div></div>
    <div class="panel coins"><div class="big"><span class="coin" aria-hidden="true"></span><span id="hudCoins">0</span></div></div>
    <div class="skills" id="hudSkills"></div>
    <div class="steer" id="hudSteer"><span class="left">◀</span><span class="right">▶</span></div>
    <div class="pointer" id="hudPointer" hidden><span>➜</span></div>
  `;
  const labels = document.createElement('div');
  labels.id = 'hudLabels';
  root.append(labels);
  const ring = $('holdRing'), v = new THREE.Vector3(), pops = [];
  let last = 0, skillKey = '', labelEls = [], bannerTimer = 0;

  function project(x, y, z) {
    v.set(x, y, z).project(camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, front: v.z < 1 };
  }

  function drawSkills(ids, charges) {
    const key = ids.join(',');
    if (key !== skillKey) {
      skillKey = key;
      $('hudSkills').innerHTML = ids.map(id => `<div class="skill" id="skill-${id}" style="--c:${SKILLS[id].color}">
        <svg viewBox="0 0 64 64" class="meter"><circle cx="32" cy="32" r="26" class="track"/><circle cx="32" cy="32" r="26" class="fill"/></svg>
        <svg viewBox="0 0 48 48" class="icon">${SKILLS[id].icon}</svg><span class="label">${SKILLS[id].name}</span></div>`).join('');
    }
    for (const id of ids) {
      const el = $('skill-' + id), k = Math.min(1, charges[id] || 0);
      el.querySelector('.fill').style.strokeDashoffset = String(RING * (1 - k));
      el.classList.toggle('ready', k >= 1);
    }
  }

  function drawBin(game) {
    const run = game.run, cap = game.stats.capacity, total = game.binTotal();
    const parts = Object.entries(run.bin).filter(([, n]) => n > 0.5).sort((a, b) => (a[0] === 'golden') - (b[0] === 'golden'));
    $('hudBinBar').innerHTML = parts.map(([id, n]) =>
      `<i style="width:${(n / cap * 100).toFixed(2)}%;background:${colorOf(id)}" title="${nameOf(id)}"></i>`).join('');
    const full = total >= cap - 0.5;
    $('hudBinText').textContent = full ? 'FULL' : `${Math.floor(total)} / ${cap}`;
    $('hudBin').classList.toggle('full', full);
  }

  function drawLabels(game) {
    const list = game.stationLabels();
    if (labelEls.length !== list.length) {
      const NAMES = { shop: '⬆ Upgrades', extractor: '⛁ Extractor', smith: '⚒ Blade Smith', workshop: '🔧 Frame Workshop' };
      labels.innerHTML = list.map(s => `<div class="station ${s.kind}">${NAMES[s.kind] || s.kind}</div>`).join('');
      labelEls = [...labels.children];
    }
    list.forEach((s, i) => {
      const p = project(s.x, (s.y || 0) + 3.1, s.z), el = labelEls[i];
      el.hidden = !p.front;
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
    });
  }

  function drawPointer(game) {
    const el = $('hudPointer');
    const show = game.binRoom() <= 0 && !game.homing && !game.docked;
    el.hidden = !show;
    if (!show) return;
    const m = game.mower, ex = game.stationLabels().filter(s => s.kind === 'extractor')
      .sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0];
    if (!ex) return;
    const a = project(m.x, m.model.position.y + 1.6, m.z), b = project(ex.x, (ex.y || 0) + 0.5, ex.z);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    el.style.transform = `translate(${a.x}px, ${a.y}px) translate(-50%, -50%) rotate(${ang}rad) translate(46px)`;
  }

  return {
    setLive(on) { document.body.classList.toggle('live', on); },
    steer(dir, armed) {
      const el = $('hudSteer');
      el.classList.toggle('turning-left', dir < 0);
      el.classList.toggle('turning-right', dir > 0);
      el.classList.toggle('one-switch', armed !== null && armed !== undefined);
      el.classList.toggle('armed-left', armed < 0);
      el.classList.toggle('armed-right', armed > 0);
    },
    ring(p) {
      ring.classList.toggle('on', p > 0);
      ring.querySelector('.fill').style.strokeDashoffset = String(289 * (1 - Math.min(1, p)));
    },
    /** A floating word or number at a world spot. */
    popup(x, z, text, { color, size = 1, y = 1.2 } = {}) {
      const el = document.createElement('div');
      el.className = 'pop';
      el.textContent = text;
      if (color) el.style.color = color;
      el.style.fontSize = (26 * size) + 'px';
      $('pops').append(el);
      pops.push({ el, x, z, y, t: 0 });
    },
    /** A big line across the top, for new land. */
    banner(title, sub) {
      const el = $('banner');
      el.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`;
      el.hidden = false;
      el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => { el.hidden = true; }, 3600);
    },
    update(game, dt) {
      for (let i = pops.length - 1; i >= 0; i--) {
        const p = pops[i];
        p.t += dt;
        const s = project(p.x, p.y + p.t * 1.3, p.z);
        p.el.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -50%) scale(${Math.min(1, p.t * 8)})`;
        p.el.style.opacity = String(Math.max(0, 1 - Math.max(0, p.t - 0.6) / 0.5));
        if (p.t > 1.1) { p.el.remove(); pops.splice(i, 1); }
      }
      const run = game.run, world = game.world;
      if (!run || !world) return;
      drawLabels(game);
      drawPointer(game);
      if ((last += dt) < 0.08) return;
      last = 0;
      const mowed = world.progress(), m = game.mower, biome = world.biomeHere(m.x, m.z);
      $('hudRegion').textContent = `${biome ? biome.name : 'The Lawn'} · Level ${world.level + 1}`;
      $('hudMowed').style.width = Math.min(100, mowed / DONE_AT * 100) + '%';
      $('hudMowedText').textContent = world.finished ? 'The whole world is open!' : `${Math.min(100, Math.floor(mowed / DONE_AT * 100))}% to new land`;
      $('hudCoins').textContent = format(run.coins);
      drawBin(game);
      drawSkills(game.stats.skills, run.charges);
    },
  };
}
