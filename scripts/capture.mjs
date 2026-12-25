// Builds the tower and captures review stills into renders/stage-XX/.
//   node scripts/capture.mjs --stage=01 [--cam=hero] [--shot=name:x,y,z,tx,ty,tz,fov]... [--state=name:query]... [--no-build]
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { chromium } from '@playwright/test';

const arg = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const stage = (arg('stage') ?? '01').padStart(2, '0');
if (!/^0[1-4]$/.test(stage)) throw new Error(`--stage must be 01..04, got ${stage}`);
const cams = arg('cam') ? arg('cam').split('+') : ['hero', 'desk', 'floor', 'detail', 'dome'];
const shots = cams.map((cam) => ({ file: cam, query: `cam=${cam}` }));
for (const a of process.argv) {
  const m = a.match(/^--shot=([\w-]+):([-\d.,]+)$/);
  if (m) shots.push({ file: m[1], query: `cam=${m[2]}` });
  // Any other state of the page: --state=name:query, upright when the name starts with "tall"
  const s = a.match(/^--state=([\w-]+):(.+)$/);
  if (s) shots.push({ file: s[1], query: s[2] });
}
if (stage === '02' || stage === '03') shots.push({ file: 'hero_gray', query: 'cam=hero&gray=1' });

if (!process.argv.includes('--no-build')) execSync('npm run build', { stdio: ['ignore', 'ignore', 'inherit'] });
const port = 4175, dir = `renders/stage-${stage}`;
mkdirSync(dir, { recursive: true });
// python's http.server drops connections when every still loads at once
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg' };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/\/$/, '/index.html');
  const body = await readFile(join(process.cwd(), 'dist', path)).catch(() => null);
  res.writeHead(body ? 200 : 404, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body);
});
await new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', ok));
let failed = false;
try {
  const browser = await chromium.launch(process.env.CI ? {} : { channel: 'chrome' });
  // Views that differ only in camera share one page: building the room takes far longer than drawing it.
  // Two pages at a time: each holds its own multisampled buffers and shadow maps, and four at once can stall the GPU
  const groups = new Map();
  for (const shot of shots) {
    const tall = shot.file.startsWith('tall'), cam = shot.query.match(/^cam=([^&]+)$/)?.[1], key = cam ? `cams ${tall}` : shot.query + tall;
    if (!groups.has(key)) groups.set(key, { tall, query: shot.query, list: [] });
    groups.get(key).list.push({ file: shot.file, cam });
  }
  const queue = [...groups.values()];
  const capture = async ({ tall, query, list }) => {
    const page = await browser.newPage({ viewport: tall ? { width: 390, height: 844 } : { width: 1280, height: 720 } });
    let errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
    await page.goto(`http://127.0.0.1:${port}/?stage=${stage}&${query}`);
    await page.waitForFunction(() => window.__hall?.ready, null, { timeout: 60000 }).catch(() => errors.push('never became ready'));
    // The page does not wait for its web fonts, but stills should show them
    if (stage === '04') await page.waitForFunction(() => [...document.fonts].some((f) => f.family.includes('Jim Nightshade') && f.status === 'loaded'), null, { timeout: 8000 }).catch(() => errors.push('web fonts missing from this still'));
    for (const { file, cam } of list) {
      if (cam) await page.evaluate((c) => window.__hall.view(c), cam).catch((e) => errors.push(e.message));
      await page.screenshot({ path: `${dir}/${file}.png` });
      console.log(`${dir}/${file}.png`, errors.length ? `ERRORS: ${errors.join(' | ')}` : 'ok');
      if (errors.length) failed = true;
      errors = [];
    }
    if (!tall && list[0].cam) {
      console.log('GPU:', await page.evaluate(() => window.__hall?.gl));
      const layout = await page.evaluate(() => window.__hall?.check());
      console.log('layout:', JSON.stringify(layout));
      if (layout.problems.length) failed = true;
    }
    await page.close();
  };
  await Promise.all([0, 1].map(async () => { while (queue.length) await capture(queue.shift()); }));
  await browser.close();
} finally {
  server.close();
}
process.exit(failed ? 1 : 0);
