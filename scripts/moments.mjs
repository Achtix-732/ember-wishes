// Films the live ritual as stills, one a second or closer, into renders/stage-04/live/, with one contact sheet per scene. Needs a built dist/.
//   node scripts/moments.mjs [write|burn|last] [tall]
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const scenes = process.argv.slice(2).filter((a) => a !== 'tall'), tall = process.argv.includes('tall');
const dir = 'renders/stage-04/live', port = 4181, size = tall ? { width: 390, height: 844 } : { width: 1280, height: 720 };
const wishes = ['Good health all year', 'Travel somewhere new', ...Array.from({ length: 11 }, (_, i) => `Sample wish ${i + 3}`)], order = [4, 0, 7, 2, 9, 11, 12, 3, 6, 10, 5, 8, 1];
const jar = (nights) => ({ v: 1, wishes, order, draft: '', burned: order.slice(0, nights).map((i, n) => ({ i, d: new Date(Date.UTC(2026, 10, 1) + n * 864e5).toISOString().slice(0, 10) })) });
const SCENES = {
  write: { state: { ...jar(0), wishes: wishes.slice(0, 5), order: [] }, seconds: 13, start: async (p) => { await p.click('#begin'); await p.fill('#wish', 'Visit the place I have long dreamed of'); await p.click('#send'); } },
  burn: { state: jar(4), seconds: 18, every: 600, start: (p) => p.click('#shake') },
  last: { state: jar(12), seconds: 12, start: (p) => p.click('#open-last') },
};
mkdirSync(dir, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
let failed = false;
try {
  for (let i = 0; !(await fetch(`http://127.0.0.1:${port}/`).catch(() => null)); i++) { if (i > 50) throw new Error('preview server never started'); await new Promise((ok) => setTimeout(ok, 200)); }
  const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' });
  for (const name of scenes.length ? scenes : Object.keys(SCENES)) {
    const { state, seconds, every = 1000, start } = SCENES[name], page = await browser.newPage({ viewport: size }), base = `${dir}/${name}${tall ? '_tall' : ''}`, shots = [];
    page.on('pageerror', (e) => { failed = true; console.log('ERROR', e.message); });
    page.on('console', (m) => { if (m.type() === 'error') { failed = true; console.log('ERROR', m.text()); } });
    await page.addInitScript((s) => localStorage.setItem('ember-wishes-v1', s), JSON.stringify(state));
    await page.goto(`http://127.0.0.1:${port}/?ratio=1`);
    await page.waitForFunction(() => window.__hall?.ready, null, { timeout: 60000 });
    await start(page);
    const t0 = Date.now();
    while (Date.now() - t0 < seconds * 1000) {
      const file = `${base}_${String(shots.length).padStart(2, '0')}.jpg`;
      await page.screenshot({ path: file, type: 'jpeg', quality: 88 });
      shots.push(file);
      await page.waitForTimeout(Math.max(0, shots.length * every - (Date.now() - t0)));
    }
    await page.close();
    const sheet = await browser.newPage({ viewport: { width: 1500, height: 400 } });
    await sheet.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${tall ? 7 : 4},1fr);gap:4px;background:#000">${shots.map((f) => `<img style="width:100%" src="data:image/jpeg;base64,${readFileSync(f, 'base64')}">`).join('')}`);
    await sheet.screenshot({ path: `${base}.jpg`, type: 'jpeg', quality: 88, fullPage: true });
    await sheet.close();
    console.log(`${base}.jpg`, shots.length, 'frames');
  }
  await browser.close();
} finally { process.kill(-server.pid); }
process.exit(failed ? 1 : 0);
