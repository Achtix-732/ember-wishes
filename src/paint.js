// Textures by name, painted by a few workers at once. `T.wood(...)` returns three textures straight away; their pixels
// arrive later, so await `dry()` before the first draw. Without workers the same code runs on the page.
import * as THREE from 'three';
import * as painters from './textures.js';

const SINGLE = new Set(['nightSky']), SLOW = ['rug', 'wood', 'painting', 'leather'];
const jobs = [];

function fill(t, { image, canvas, srgb, repeat }) {
  t.image = image ?? canvas;
  t.flipY = !image;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / repeat[0], 1 / repeat[1]); }
  t.needsUpdate = true;
}

export const T = new Proxy({}, {
  get: (_, name) => (...args) => {
    const out = SINGLE.has(name) ? { only: new THREE.Texture() } : { map: new THREE.Texture(), data: new THREE.Texture() };
    jobs.push({ name, args, out });
    return out.only ?? out;
  },
});

const here = ({ name, args, out }) => { const p = painters[name](...args); for (const [side, t] of Object.entries(out)) fill(t, out.only ? p : p[side]); };
const send = (worker, { name, args, out }) => new Promise((ok, no) => {
  worker.onmessage = ({ data }) => { for (const [side, t] of Object.entries(out)) fill(t, data[side]); ok(); };
  worker.onerror = worker.onmessageerror = no;
  worker.postMessage({ name, args });
});

let crew = Promise.resolve();
// Starts on everything asked for so far
export function paint() {
  const queue = jobs.splice(0).sort((a, b) => (SLOW.indexOf(b.name) >= 0) - (SLOW.indexOf(a.name) >= 0) || SLOW.indexOf(a.name) - SLOW.indexOf(b.name));
  const hands = globalThis.Worker && globalThis.OffscreenCanvas ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 1), queue.length) : 0;
  if (!hands) return queue.forEach(here);
  crew = Promise.all([crew, ...Array.from({ length: hands }, async () => {
    let worker;
    try { worker = new Worker(new URL('./painter.js', import.meta.url), { type: 'module' }); } catch { for (let job; (job = queue.shift());) here(job); return; }
    for (let job; (job = queue.shift());) await send(worker, job).catch(() => here(job));
    worker.terminate();
  })]);
}
export const dry = () => { paint(); return crew; };
