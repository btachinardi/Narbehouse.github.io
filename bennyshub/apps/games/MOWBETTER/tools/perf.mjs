// Prints one frame's draw calls, triangles and scene size, plus a frame-rate sample, for the
// game page. Usage: node tools/perf.mjs [query] [--fly]   (run with the preview server up)
// It drives tools/shot.mjs-style steps itself, so the numbers come from a running game.
import { chromium } from 'playwright';
const q = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '';
const port = process.env.PORT || 4173;
let browser;
for (const channel of ['chrome', 'msedge', undefined]) { try { browser = await chromium.launch({ channel, args: ['--ignore-gpu-blocklist'] }); break; } catch (e) {} }
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(`http://127.0.0.1:${port}/bennyshub/apps/games/MOWBETTER/index.html${q}`);
await page.waitForTimeout(5000);
for (const k of ['Space', 'Enter', 'Space']) { await page.keyboard.press(k, { delay: 100 }); await page.waitForTimeout(600); }
// A new game opens with the wake-up scene: skip it, so the sample is of play.
await page.waitForTimeout(1500);
await page.keyboard.press('Space', { delay: 100 });
await page.waitForTimeout(8000);
const sample = async label => console.log(label, JSON.stringify(await page.evaluate(() => new Promise(res => {
  const r = mowBetter.stage.renderer; r.info.autoReset = false; r.info.reset();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const calls = r.info.render.calls / 2, tris = Math.round(r.info.render.triangles / 2); r.info.autoReset = true;
    let meshes = 0; mowBetter.stage.scene.traverse(o => { if (o.isMesh) meshes++; });
    let n = 0; const t0 = performance.now();
    (function f() { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else res({ calls, tris, meshes, fields: mowBetter.game.world.fields.size, fps: +(n / 3).toFixed(1) }); })();
  }));
}))));
await sample('play');
if (process.argv.includes('--fly')) {
  await page.evaluate(() => { const g = mowBetter.game; g.world.openTo(60, g.world.snapshots()); const m = g.mower; m.x = -40; m.z = 20; g.snapCamera(); });
  await page.waitForTimeout(3000);
  await sample('far');
}
await browser.close();
