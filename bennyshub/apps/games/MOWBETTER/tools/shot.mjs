#!/usr/bin/env node
/** Screenshot a page of this game, so an agent can look at what it built.
 *
 *   node tools/shot.mjs tools/gallery.html?model=tree --out shots/trees.png
 *   node tools/shot.mjs index.html --steps "wait:4000|tap:Enter|wait:1500|shot|tap:Space|wait:800|shot"
 *
 * The page is served by the hub preview (`npm start` at the repo root, port 4173 or $PORT).
 * Steps, separated by |: wait:<ms>, tap:<Space|Enter>, hold:<key>:<ms>, shot (numbered extra screenshots),
 * eval:<js>. Console errors and page errors are printed, and the exit code is 1 when any occur.
 * Uses the installed Chrome (or Edge) through Playwright, the repo's own dev dependency. */
import { chromium } from 'playwright';
import path from 'node:path';
import fs from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : fallback; };
const target = args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
if (!target) { console.error('usage: node tools/shot.mjs <page relative to the game folder> [--out file.png] [--size 1280x720] [--wait ms] [--steps ...]'); process.exit(2); }

const port = process.env.PORT || 4173;
const url = `http://127.0.0.1:${port}/bennyshub/apps/games/MOWBETTER/${target}`;
const out = opt('out', 'shots/shot.png');
const [w, h] = opt('size', '1280x720').split('x').map(Number);
const steps = (opt('steps', `wait:${opt('wait', 2500)}`)).split('|').filter(Boolean);
fs.mkdirSync(path.dirname(out), { recursive: true });

let browser;
for (const channel of ['chrome', 'msedge', undefined]) {
  try { browser = await chromium.launch({ channel, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=default'] }); break; } catch (e) { /* try the next */ }
}
if (!browser) { console.error('No Chrome, Edge or Playwright Chromium found.'); process.exit(2); }
const page = await browser.newPage({ viewport: { width: w, height: h } });
let problems = 0;
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { if (m.type() === 'error') problems++; console.log(`[${m.type()}] ${m.text()}`); } });
page.on('pageerror', e => { problems++; console.log('[pageerror] ' + (e.stack || e.message)); });
await page.goto(url, { waitUntil: 'load' });

let n = 0;
const shotName = () => n === 0 ? out : out.replace(/(\.png)?$/, `-${n}.png`);
for (const step of steps) {
  const [kind, a, b] = step.split(':');
  if (kind === 'wait') await page.waitForTimeout(Number(a));
  else if (kind === 'tap') await page.keyboard.press(a, { delay: 120 });
  else if (kind === 'hold') { await page.keyboard.down(a); await page.waitForTimeout(Number(b)); await page.keyboard.up(a); }
  else if (kind === 'eval') console.log('eval:', JSON.stringify(await page.evaluate(step.slice(5))));
  else if (kind === 'shot') { await page.screenshot({ path: shotName() }); console.log('saved', shotName()); n++; }
}
await page.screenshot({ path: shotName() });
console.log('saved', shotName());
await browser.close();
process.exit(problems ? 1 : 0);
