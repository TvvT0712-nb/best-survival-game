// Playwright screenshot + smoke test for Emberfall Vale.
// Serves game/ via the local server, opens each ?scene=, checks for
// console errors, and saves JPEG screenshots to screenshots/.
import { chromium } from 'playwright-core';

const exe = process.env.CHROME_PATH || '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const shots = [
  { scene: 'day', file: '1-day.jpg' },
  { scene: 'night', file: '2-night.jpg' },
  { scene: 'craft', file: '3-craft.jpg' },
];

const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const errors = [];
for (const { scene, file } of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${scene}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${scene} pageerror: ${e.message}`));
  await page.goto(`http://localhost:8080/?scene=${scene}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500);
  // Let the canvas animate a few frames, then check the game is live.
  const probe = await page.evaluate(() => {
    const g = window.__emberfall;
    return g ? { status: g.state.status, day: g.state.day, phase: g.state.phase, enemies: g.state.enemies.length, resources: g.state.world.resources.length, hp: Math.round(g.state.player.hp) } : null;
  });
  console.log(scene, JSON.stringify(probe));
  if (!probe) throw new Error(`no __emberfall handle on scene ${scene}`);
  await page.screenshot({ path: `screenshots/${file}`, type: 'jpeg', quality: 82 });
  await page.close();
}

// Extra: real play smoke test — title screen, click to start, move, chop.
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('pageerror', (e) => errors.push(`play pageerror: ${e.message}`));
await page.goto('http://localhost:8080/', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
const title = await page.evaluate(() => window.__emberfall.state.status);
console.log('title status:', title);
await page.mouse.click(640, 400); // click to start
await page.waitForTimeout(500);
await page.keyboard.down('KeyD');
await page.waitForTimeout(900);
await page.keyboard.up('KeyD');
await page.keyboard.down('KeyW');
await page.waitForTimeout(600);
await page.keyboard.up('KeyW');
const after = await page.evaluate(() => {
  const s = window.__emberfall.state;
  return { status: s.status, x: Math.round(s.player.x), y: Math.round(s.player.y), spawnX: Math.round(s.world.spawn.x) };
});
console.log('after move:', JSON.stringify(after));
await page.mouse.click(700, 350); // swing
await page.waitForTimeout(300);
const attacked = await page.evaluate(() => window.__emberfall.state.player.attackCooldown);
console.log('attack cooldown after swing:', attacked);
await browser.close();
console.log('console errors:', errors.length ? errors : 'none');
if (errors.length) process.exitCode = 1;
