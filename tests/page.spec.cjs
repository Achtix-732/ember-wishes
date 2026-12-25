const { test, expect } = require('@playwright/test');

const KEY = 'ember-wishes-v1', all = Array.from({ length: 13 }, (_, i) => `คำขอที่ ${i + 1}`), order = [4, 0, 7, 2, 9, 11, 1, 12, 3, 6, 10, 5, 8];
const jar = (nights = 0, first = Date.UTC(2026, 10, 1)) => ({ v: 1, wishes: all, order, draft: '', burned: order.slice(0, nights).map((i, n) => ({ i, d: new Date(first + n * 864e5).toISOString().slice(0, 10) })) });
const stored = (page) => page.evaluate((k) => localStorage.getItem(k), KEY);
// `room: false` takes WebGL away: the ritual must work without it, and these run fast
async function open(page, { state, room = false, now = '2026-12-25T13:00:00Z' } = {}) {
  const errors = [], sent = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !(room === false && /WebGL/i.test(m.text()))) errors.push(m.text()); });
  page.on('request', (r) => { if (r.method() !== 'GET' || !/^(http:\/\/127\.0\.0\.1:4180|https:\/\/fonts\.(googleapis|gstatic)\.com|blob:|data:)/.test(r.url())) sent.push(r.url()); });
  await page.clock.install({ time: new Date(now) });
  await page.clock.resume();
  if (!room) await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, { apply: (f, me, a) => (/webgl/.test(a[0]) ? null : Reflect.apply(f, me, a)) }); });
  if (state) await page.addInitScript(([k, s]) => { if (!sessionStorage.seeded) { localStorage.setItem(k, s); sessionStorage.seeded = 1; } }, [KEY, JSON.stringify(state)]);
  await page.goto('/?ratio=0.6');
  await page.waitForFunction(() => window.__hall?.ready, null, { timeout: 60000 });
  return { errors, sent };
}

test('thirteen wishes are written, kept and sealed', async ({ page }) => {
  const seen = await open(page);
  await page.getByRole('button', { name: 'Write the first wish' }).click();
  const box = page.locator('#wish');
  await expect(box).toBeFocused();
  await expect(page.locator('#send')).toBeDisabled();
  for (const [i, w] of all.entries()) {
    await expect(page.locator('#wish-label')).toHaveText(`Wish ${i + 1} of 13`);
    await box.fill(w); await box.press('Enter');
    if (i === 0) { await page.locator('#undo').click(); await expect(box).toHaveValue(w); await box.press('Enter'); }
  }
  await expect(page.locator('#night-title')).toHaveText('Tonight is night 1 of 12');
  expect(JSON.parse(await stored(page)).wishes).toEqual(all);
  expect(seen).toEqual({ errors: [], sent: [] });
});

test('a draft survives a reload', async ({ page }) => {
  await open(page);
  await page.locator('#begin').click();
  await page.locator('#wish').fill('ยังเขียนไม่จบ');
  await page.reload();
  await page.waitForFunction(() => window.__hall?.ready);
  await page.locator('#begin').click();
  await expect(page.locator('#wish')).toHaveValue('ยังเขียนไม่จบ');
});

test('one burn a night, and midnight in Thailand opens the next', async ({ page }) => {
  await open(page, { state: jar(3), now: '2026-12-25T16:50:00Z' }); // 23:50 in Bangkok
  await page.locator('#shake').click();
  await expect(page.locator('#night-title')).toHaveText('Night 4 of 12 is done');
  await expect(page.locator('#shake')).toBeHidden();
  await expect(page.locator('body')).not.toContainText('คำขอที่'); // nothing gives away which wish it was
  await page.clock.fastForward('11:00');
  await expect(page.locator('#night-title')).toHaveText('Tonight is night 5 of 12');
});

test('shaking the phone burns a letter', async ({ page }) => {
  await open(page, { state: jar(0) });
  await page.evaluate(async () => { for (const x of [9, 32, 8, 33, 7, 34]) { const e = new Event('devicemotion'); e.accelerationIncludingGravity = { x, y: 0, z: 0 }; dispatchEvent(e); await new Promise((r) => setTimeout(r, 60)); } });
  await expect(page.locator('#night-title')).toHaveText('Night 1 of 12 is done');
});

test('the last letter opens and is saved as a wallpaper on this device only', async ({ page }) => {
  const seen = await open(page, { state: jar(12) });
  await page.locator('#open-last').click();
  await expect(page.locator('#last-wish')).toHaveText(all[8]);
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#save').click()]);
  expect(file.suggestedFilename()).toBe('wish-2027.png');
  expect(await page.locator('#picture-img').evaluate(async (i) => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; })).toEqual([1170, 2532]);
  expect(seen).toEqual({ errors: [], sent: [] });
});

test('the demo runs to its end and leaves the real jar untouched', async ({ page }) => {
  const seen = await open(page, { state: { ...jar(4), draft: '' } }), before = await stored(page);
  await page.locator('#demo').click();
  for (let i = 0; i < 5; i++) { await expect(page.locator('#demo-step')).toHaveText(`Demo ${i + 1}/6`); await page.locator('#demo-next').click(); }
  await expect(page.locator('#demo-title')).toHaveText('The demo is over');
  expect(await stored(page)).toBe(before);
  await page.locator('#demo-next').click();
  await expect(page.locator('#night-title')).toHaveText('Tonight is night 5 of 12');
  expect(await stored(page)).toBe(before);
  expect(seen.errors).toEqual([]);
});

test('unreadable data is set aside, reset asks first, mute is remembered', async ({ page }) => {
  await page.addInitScript((k) => { if (!sessionStorage.seeded) { localStorage.setItem(k, '{broken'); sessionStorage.seeded = 1; } }, KEY);
  await open(page);
  await expect(page.locator('#warning')).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(`${k}-unreadable`), KEY)).toBe('{broken');
  await page.locator('#begin').click();
  await page.locator('#wish').fill('หนึ่ง'); await page.locator('#send').click();
  await page.locator('#reset').click(); await page.getByRole('button', { name: 'Cancel' }).click();
  expect(JSON.parse(await stored(page)).wishes).toEqual(['หนึ่ง']);
  await page.locator('#reset').click(); await page.getByRole('button', { name: 'Delete and start over' }).click();
  await expect.poll(async () => JSON.parse(await stored(page)).wishes).toEqual([]);
  await page.locator('#sound').click(); await page.reload();
  await expect(page.locator('#sound')).toHaveText('Sound: off');
});

test('in the room: a wish is written, sealed and lands in the jar', async ({ page }) => {
  const seen = await open(page, { room: true });
  await page.locator('#begin').click();
  await page.locator('#wish').fill('ได้ไปเที่ยวที่ที่อยากไปมานาน'); await page.locator('#send').click();
  await expect.poll(() => page.evaluate(() => window.__hall.built.letters.filter((l) => l.visible).length), { timeout: 40000 }).toBe(1);
  await expect(page.locator('#undo')).toBeVisible({ timeout: 20000 });
  expect(await page.evaluate(() => [window.__hall.built.sheet.root.visible, window.__hall.built.courier.root.visible])).toEqual([true, false]);
  expect(seen).toEqual({ errors: [], sent: [] });
});

test('in the room: a reload in mid-burn keeps the draw and allows no second one', async ({ page }) => {
  const seen = await open(page, { room: true, state: jar(2) });
  await page.locator('#shake').click();
  await expect.poll(() => page.evaluate(() => window.__hall.burn.value), { timeout: 40000 }).toBeGreaterThan(0.2);
  const drawn = await stored(page);
  expect(JSON.parse(drawn).burned.length).toBe(3);
  await page.reload();
  await page.waitForFunction(() => window.__hall?.ready, null, { timeout: 60000 });
  await expect(page.locator('#shake')).toBeHidden();
  expect(await stored(page)).toBe(drawn);
  expect(await page.evaluate(() => window.__hall.built.letters.filter((l) => l.visible).length)).toBe(10);
  expect(seen.errors).toEqual([]);
});

test('in the room: leaving the demo in mid-scene puts everything back', async ({ page }) => {
  const seen = await open(page, { room: true, state: jar(6) }), before = await stored(page);
  await page.locator('#demo').click();
  await page.locator('#demo-next').click();
  await expect.poll(() => page.evaluate(() => window.__hall.jobs.size), { timeout: 20000 }).toBeGreaterThan(0);
  await page.locator('#demo-exit').click();
  await expect(page.locator('#night-title')).toHaveText('Tonight is night 7 of 12');
  await expect.poll(() => page.evaluate(() => window.__hall.built.letters.filter((l) => l.visible).length)).toBe(7);
  expect(await stored(page)).toBe(before);
  expect(seen.errors).toEqual([]);
});

for (const [w, h] of [[390, 844], [360, 640], [1280, 720]]) test(`in the room: all twelve stars are in sight after the last burn, ${w}x${h}`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h });
  const seen = await open(page, { room: true, state: jar(12) });
  const lost = await page.evaluate(async () => {
    const hall = window.__hall, cam = hall.camera, top = document.querySelector('nav').getBoundingClientRect().bottom, panel = document.getElementById('panel').getBoundingClientRect();
    await hall.fly('dome', 0.1, Math.min(0.45, (panel.height + 24) / innerHeight));
    await new Promise((ok) => setTimeout(ok, 2500)); // the picture slides clear of the panel
    return hall.built.stars.earned.map((g, i) => { const v = g.getWorldPosition(cam.position.clone()).project(cam); return [i + 1, Math.round(((v.x + 1) / 2) * innerWidth), Math.round(((1 - v.y) / 2) * innerHeight)]; })
      .filter(([, x, y]) => x < 12 || x > innerWidth - 12 || y < top || (y > panel.top - 10 && x < panel.right));
  });
  expect(lost).toEqual([]);
  expect(seen.errors).toEqual([]);
});
