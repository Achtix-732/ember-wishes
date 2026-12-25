// Furniture and dressing. Every builder works in its own frame: base on y = 0, front facing +z.
import * as THREE from 'three';
import { pointed, crownRound } from './room.js';
import { Kit, V, rng, cbox, rbox, extr, lathe, barley, grid, ball, cyl, torus, tube, poly, rect, archPts, archTop, withHoles, notch, circlePts, shift, uvXY, drop } from './kit.js';

const flat = -Math.PI / 2;

// Height up the candle, 0..1, kept in `wear` for the glow in the wax
export const soak = (g, h) => { const p = g.attributes.position; g.setAttribute('wear', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => p.getY(i) / h), 1)); return g; };
function candle(k, x, y, z, h = 0.16, r = 0.016) {
  k.add(soak(lathe([[0, 0], [r * 1.02, 0], [r, h * 0.7], [r * 1.06, h * 0.86], [r * 0.9, h], [r * 0.4, h - 0.006], [0, h - 0.008]], 14), h), 'waxLit', [x, y, z]);
  k.add(soak(tube([[r * 0.8, h, 0], [r * 1.12, h * 0.8, 0.002], [r * 1.05, h * 0.55, 0]], 0.0035, 8, 6), h), 'waxLit', [x, y, z], [0, k.r() * 6, 0]);
  k.add(cyl(0.0016, 0.002, 0.018, 6), 'coal', [x, y + h + 0.002, z]);
  k.add(lathe([[0, 0], [0.007, 0.01], [0.0085, 0.02], [0.005, 0.04], [0, 0.062]], 10), 'flame', [x, y + h + 0.004, z]);
  return V(x, y + h + 0.03, z);
}

function candlestick(k, x, y, z, h = 0.28, ch = 0.16) {
  k.add(lathe([[0, 0], [0.062, 0], [0.064, 0.012], [0.045, 0.02], [0.028, 0.034], [0.014, 0.05], [0.022, h * 0.35], [0.012, h * 0.45], [0.026, h * 0.55], [0.011, h * 0.68], [0.014, h * 0.85], [0.042, h * 0.93], [0.044, h * 0.96], [0.019, h * 0.97], [0.02, h], [0, h]], 22), 'brass', [x, y, z]);
  return candle(k, x, y + h - 0.002, z, ch);
}

// Turned stone in true metres: round a shaft of radius r, or flat across a boss when no radius is given
const quarried = (g, r) => {
  const { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, r ? Math.atan2(p.getX(i), p.getZ(i)) * r : p.getX(i), r ? p.getY(i) : p.getZ(i));
  return g;
};

/* ================= Fireplace ================= */
export function buildFireplace() {
  const k = new Kit('fireplace');
  const W = 2.15, D = 0.6;
  k.add(cbox(2.4, 0.09, 1.25, 0.018), 'stone', [0, 0.045, 0.625]);
  // Surround: one slab with a low pointed opening
  const open = archPts(1.2, 0.42, 0.62, 14);
  k.add(extr(notch([W, 1.42], open), 0.14, 0.014), 'stone', [0, 0.09, D - 0.14]);
  k.add(extr(notch(archPts(1.4, 0.42, 0.603, 14), open), 0.06, 0.02), 'stone', [0, 0.09, D - 0.02]);
  // Firebox
  for (const s of [-1, 1]) k.add(cbox((W - 1.2) / 2, 1.42, D - 0.13, 0.004), 'brick', [s * (0.6 + (W - 1.2) / 4), 0.8, (D - 0.13) / 2]);
  k.add(cbox(1.21, 1.42, 0.06, 0.004), 'brick', [0, 0.8, 0.03]);
  k.add(cbox(1.21, 0.1, D - 0.13, 0.004), 'brick', [0, 1.46, (D - 0.13) / 2]);
  // Clustered columns and corbels
  for (const s of [-1, 1]) {
    const x = s * 0.88;
    k.add(cbox(0.4, 0.2, 0.26, 0.018), 'stone', [x, 0.19, D + 0.05]);
    for (const [dx, dz, r] of [[-0.1, 0.02, 0.045], [0.1, 0.02, 0.045], [0, 0.07, 0.06]]) {
      k.add(quarried(lathe([[0, 0], [r * 1.5, 0], [r * 1.5, 0.03], [r * 1.15, 0.055], [r * 1.3, 0.08], [r, 0.1], [r * 0.94, 0.45], [r, 0.8], [r * 1.35, 0.83], [r * 1.1, 0.86], [r * 1.7, 0.95], [r * 1.7, 0.98], [0, 0.98]], 18), r * 1.3), 'stone', [x + dx, 0.29, D + dz]);
    }
    k.add(extr(poly([[0, 0], [0.13, 0], [0.14, 0.06], [0.19, 0.1], [0.24, 0.2], [0.24, 0.27], [0, 0.27]]), 0.36, 0.014), 'stone', [x + 0.18, 1.26, D - 0.04], [0, flat, 0]);
    // Quatrefoil roundel in each spandrel
    k.add(extr(withHoles(circlePts(0, 0, 0.1, 28), ...[0, 1, 2, 3].map((q) => circlePts(Math.cos(q * 1.5708) * 0.042, Math.sin(q * 1.5708) * 0.042, 0.034, 14))), 0.035, 0.008), 'stone', [s * 0.52, 1.3, D - 0.004]);
  }
  k.add(quarried(lathe([[0, 0], [0.1, 0.0], [0.11, 0.02], [0.06, 0.05], [0, 0.06]], 24)), 'stone', [0, 1.4, D], [Math.PI / 2, 0, 0]);
  // Stepped mantel
  [[2.28, 0.05, 0.74], [2.4, 0.05, 0.8], [2.56, 0.075, 0.88]].reduce((y, [w, h, d]) => (k.add(cbox(w, h, d, 0.014), 'stone', [0, y + h / 2, d / 2]), y + h), 1.51);
  const MY = 1.685;
  // Chimney breast: running-bond ashlar, tapering in two steps
  const course = 0.292;
  for (let r = 0; r < 12; r++) {
    const y = MY + r * course;
    if (y + course > 4.9) break;
    const w = 1.78, d = 0.4;
    const n = 4, off = r % 2 ? 0.5 : 0;
    let x = -w / 2;
    for (let i = 0; i <= n && x < w / 2 - 0.001; i++) {
      const bw = i === 0 && off ? (w / n) * 0.5 : w / n, e = Math.min(x + bw, w / 2);
      const corner = x < -w / 2 + 0.001 ? -1 : e > w / 2 - 0.001 ? 1 : 0, out = corner ? (r % 2 ? 0.046 : 0.022) : 0;
      k.add(cbox(e - x - 0.006 + out, course - 0.006, d + out + k.r.range(-0.008, 0.004), 0.013), 'stone', [(x + e) / 2 + (corner * out) / 2, y + course / 2, (d + out) / 2]);
      x = e;
    }
  }
  k.add(cbox(1.8, 5.2 - MY - 0.02, 0.392, 0.002), 'stone', [0, (5.2 + MY) / 2 - 0.01, 0.196]);

  // A corbelled neck, then the room's own crown moulding carried round the breast
  k.add(cbox(1.93, 0.07, 0.47, 0.012), 'stone', [0, 4.75, 0.235]);
  k.add(cbox(2.0, 0.09, 0.505, 0.012), 'stone', [0, 4.83, 0.2525]);
  crownRound(k, 'wood', 4.86, 0.985, 0.49);

  // Portrait in an arched gilt frame
  k.at([0, 2.27, 0.405], [0, 0, 0], () => {
    const w = 1.0, sp = 0.92, ap = archTop(0, w, sp, 0.75);
    k.add(uvXY(extr(poly(archPts(w - 0.06, sp, 0.75)), 0.012, 0), w - 0.06, ap, -(w - 0.06) / 2, 0), 'portrait', [0, 0.02, 0.012]);
    k.add(extr(withHoles(archPts(w + 0.16, sp, 0.755), archPts(w - 0.1, sp, 0.745, 12, 0.11)), 0.05, 0.02), 'gold', [0, -0.03, 0]);
    k.add(extr(withHoles(archPts(w + 0.09, sp, 0.755, 12, 0.02), archPts(w - 0.05, sp, 0.75, 12, 0.09)), 0.075, 0.018), 'gold', [0, -0.03, 0]);
    for (const p of [[-0.54, 0.0], [0.54, 0.0], [0, ap + 0.06], [-0.55, sp], [0.55, sp]]) {
      k.add(ball(0.052, 14), 'gold', [p[0], p[1], 0.045], [0, 0, 0], [1, 1, 0.6]);
      for (let q = 0; q < 6; q++) k.add(ball(0.026, 8), 'gold', [p[0] + Math.cos(q * 1.047) * 0.06, p[1] + Math.sin(q * 1.047) * 0.06, 0.04], [0, 0, 0], [1, 1, 0.5]);
    }
  });

  // Grate and logs
  const G = 0.09;
  for (const s of [-1, 1]) {
    k.add(lathe([[0, 0], [0.035, 0], [0.03, 0.03], [0.014, 0.05], [0.014, 0.3], [0.03, 0.33], [0.012, 0.36], [0.028, 0.4], [0, 0.45]], 14), 'iron', [s * 0.36, G, 0.62]);
    k.add(cbox(0.026, 0.026, 0.44, 0.004), 'iron', [s * 0.36, G + 0.1, 0.4]);
    k.add(cbox(0.026, 0.1, 0.026, 0.004), 'iron', [s * 0.36, G + 0.05, 0.2]);
  }
  for (let i = 0; i < 3; i++) k.add(cyl(0.009, 0.009, 0.74, 8), 'iron', [0, G + 0.16 + i * 0.065, 0.62], [0, 0, Math.PI / 2]);
  const log = (r, len, p, rot) => {
    const phase = k.r() * 9;
    const bark = grid((u, v) => {
      const a = u * 6.2832, rr = r * (1 + 0.09 * Math.sin(a * 5 + phase + v * 3) + 0.05 * Math.sin(a * 11 + v * 14)) * (v < 0.02 || v > 0.98 ? 0.93 : 1);
      return V((v - 0.5) * len, Math.cos(a) * rr, Math.sin(a) * rr);
    }, 26, 14, [r * 6, len]);
    k.add(bark, 'log', p, rot);
    for (const s of [-1, 1]) k.add(cyl(r * 0.95, r * 0.95, 0.008, 18), 'logEnd', V(s * (len / 2 - 0.002), 0, 0).applyEuler(new THREE.Euler(...rot)).add(V(...p)).toArray(), [rot[0], rot[1], rot[2] + Math.PI / 2]);
  };
  const base = G + 0.113;
  log(0.062, 0.72, [0.01, base + 0.062, 0.3], [0, 0.05, 0]);
  log(0.056, 0.66, [-0.02, base + 0.056, 0.44], [0, -0.07, 0]);
  log(0.05, 0.6, [0.02, base + 0.155, 0.37], [0, 0.32, 0.03]);
  log(0.04, 0.46, [-0.05, base + 0.24, 0.37], [0, -0.42, -0.05]);
  for (let i = 0; i < 90; i++) {
    const g = new THREE.IcosahedronGeometry(k.r.range(0.014, 0.034), 0);
    const a = k.r() * 6.28, d = Math.sqrt(k.r());
    k.add(g, k.r() < 0.55 ? 'ember' : 'coal', [Math.cos(a) * d * 0.4, G + 0.016 + (1 - d) * 0.07 * k.r(), 0.37 + Math.sin(a) * d * 0.16], [k.r() * 3, k.r() * 3, 0]);
  }
  // Flames: crossed curved tongues, shaped and moved in the shader
  for (const [x, z, h, w, ry] of [[-0.02, 0.38, 0.52, 0.34, 0], [-0.17, 0.35, 0.38, 0.26, 0.5], [0.17, 0.4, 0.42, 0.28, -0.4], [0.05, 0.32, 0.46, 0.3, 1.2], [-0.08, 0.44, 0.3, 0.22, -0.9], [0.24, 0.34, 0.26, 0.18, 0.9]]) {
    k.add(new THREE.PlaneGeometry(w * 1.2, h * 1.35, 6, 12), 'fire', [x, G + 0.16 + h * 0.675, z], [0, ry, 0]);
  }

  // Mantel: candlesticks at the ends, with a few bottles of light between
  const lights = [candlestick(k, -1.2, MY, 0.62, 0.34, 0.17), candlestick(k, -1.1, MY, 0.36, 0.24, 0.12), candlestick(k, 1.19, MY, 0.6, 0.3, 0.2)];
  const g = k.build();
  g.userData.candles = lights;
  return g;
}

/* ================= Bookshelf ================= */
export const SHELF = { w: 3.0, d: 0.44 };
export function buildBookshelf() {
  const k = new Kit('bookshelf');
  const { w: W, d: D } = SHELF, base = 0.86, top = 4.42, bays = 3, H = 5.2;
  const bw = W / bays;
  k.add(cbox(W + 0.06, 0.12, D + 0.16, 0.01), 'wood', [0, 0.06, (D + 0.16) / 2]);
  k.add(cbox(W, base - 0.16, D + 0.1, 0.006), 'wood', [0, 0.12 + (base - 0.16) / 2, (D + 0.1) / 2]);
  k.add(cbox(W + 0.08, 0.05, D + 0.18, 0.014), 'wood', [0, base - 0.015, (D + 0.18) / 2]);
  k.add(cbox(W - 0.02, top - base + 0.4, 0.03, 0.002), 'wood', [0, (top + base + 0.4) / 2, 0.016]);
  for (let i = 0; i <= bays; i++) {
    const x = Math.min(Math.max(-W / 2 + i * bw, -W / 2 + 0.035), W / 2 - 0.035);
    k.add(cbox(0.07, top - base + 0.4, D, 0.006), 'wood', [x, (top + base + 0.4) / 2, D / 2]);
    // Slender twisted colonnette on each upright
    k.add(cbox(0.1, 0.12, 0.09, 0.012), 'wood', [x, base + 0.07, D + 0.035]);
    k.add(barley(0.033, 2.95, 9), 'wood', [x, base + 0.13, D + 0.035]);
    k.add(lathe([[0, 0], [0.036, 0], [0.044, 0.02], [0.034, 0.04], [0.06, 0.13], [0.062, 0.16], [0, 0.16]], 16), 'wood', [x, base + 3.07, D + 0.035]);
    k.add(cbox(0.11, 0.5, 0.1, 0.014), 'wood', [x, base + 3.48, D + 0.03]);
    k.add(cbox(0.12, 0.72, 0.03, 0.006), 'wood', [x, 0.49, D + 0.11]);
  }
  const rows = 7, sh = (3.98 - base) / rows, shelves = [];
  for (let b = 0; b < bays; b++) {
    const cx = -W / 2 + (b + 0.5) * bw, inner = bw - 0.074;
    // Cupboard doors
    for (const s of [-1, 1]) {
      const dx = cx + s * (bw - 0.14) / 4, dw = (bw - 0.16) / 2;
      k.add(cbox(dw, 0.64, 0.028, 0.006), 'wood', [dx, 0.48, D + 0.112]);
      k.add(extr(withHoles([[-dw / 2 + 0.02, 0], [dw / 2 - 0.02, 0], [dw / 2 - 0.02, 0.58], [-dw / 2 + 0.02, 0.58]], archPts(dw - 0.13, 0.3, 0.8, 10, 0.05)), 0.018, 0.006), 'wood', [dx, 0.19, D + 0.124]);
      k.add(extr(poly(archPts(dw - 0.19, 0.24, 0.8, 10)), 0.016, 0.007), 'wood', [dx, 0.26, D + 0.123]);
      k.add(lathe([[0, 0], [0.018, 0], [0.018, 0.004], [0.007, 0.008], [0.007, 0.016], [0.016, 0.024], [0.012, 0.036], [0, 0.038]], 14), 'brass', [cx + s * 0.028, 0.52, D + 0.126], [Math.PI / 2, 0, 0]);
    }
    for (let r = 0; r < rows; r++) {
      const y = base + 0.01 + r * sh;
      if (r > 0) k.add(cbox(inner, 0.028, D - 0.03, 0.005), 'wood', [cx, y - 0.014, (D - 0.03) / 2 + 0.01]);
      shelves.push({ x0: cx - inner / 2 + 0.004, x1: cx + inner / 2 - 0.004, y, h: sh - 0.028, b, r });
    }
    // Arched header with pierced spandrels
    const hy = 3.58, hh = top + 0.4 - hy, aw = inner - 0.04;
    const arch = archPts(aw, 0.02, 0.72, 14);
    const s = notch([inner, hh], arch), foils = [-1, 1].map((q) => [q * (inner / 2 - 0.135), 0.68]);
    s.holes = foils.map(([x, y]) => new THREE.Path(circlePts(x, y, 0.1, 28).map(([a, c]) => new THREE.Vector2(a, c))));
    k.add(extr(notch([inner, hh], arch), 0.012, 0), 'wood', [cx, hy, D - 0.047]);
    for (const [x, y] of foils) {
      k.add(extr(withHoles(circlePts(0, 0, 0.099, 28), ...[0, 1, 2, 3].map((q) => circlePts(Math.cos(q * 1.5708) * 0.043, Math.sin(q * 1.5708) * 0.043, 0.035, 14))), 0.022, 0.006), 'wood', [cx + x, hy + y, D - 0.036]);
      k.add(torus(0.108, 0.011, 32), 'wood', [cx + x, hy + y, D + 0.004]);
    }
    for (let q = 0; q < 7; q++) k.add(extr(notch(archPts(0.115, 0.13, 0.9, 8), archPts(0.085, 0.13, 0.88, 8)), 0.016, 0.004), 'wood', [cx - inner / 2 + 0.065 + (q * (inner - 0.13)) / 6, hy + 0.9, D + 0.002]);
    k.add(extr(s, 0.04, 0.008), 'wood', [cx, hy, D - 0.036]);
  }
  // Cornice up to the ceiling
  [[0.06, 0.1, 0.1], [0.12, 0.1, 0.16], [0.18, 0.06, 0.2]].reduce((y, [o, h, d]) => (k.add(cbox(W + o, h, D + d, 0.018), 'wood', [0, y + h / 2, (D + d) / 2]), y + h), top + 0.38);
  k.add(cbox(W + 0.1, H - 5.06 + 0.002, D + 0.12, 0.004), 'wood', [0, (H + 5.058) / 2, (D + 0.12) / 2]);
  for (let i = 0; i < 25; i++) k.add(cbox(0.06, 0.055, 0.04, 0.006), 'wood', [-W / 2 + 0.06 + i * ((W - 0.12) / 24), top + 0.44, D + 0.115]);
  for (let i = 0; i <= bays; i++) k.add(lathe([[0, -0.2], [0.014, -0.17], [0.034, -0.11], [0.016, -0.07], [0.05, -0.02], [0.05, 0], [0, 0]], 14), 'wood', [-W / 2 + 0.05 + i * ((W - 0.1) / bays), top + 0.38, D + 0.09]);

  // Rolling ladder on a brass rail, leaning against the third bay
  k.add(cyl(0.013, 0.013, W - 0.1, 12), 'brass', [0, 3.42, D + 0.13], [0, 0, Math.PI / 2]);
  for (let i = 0; i <= bays; i++) k.add(cyl(0.01, 0.014, 0.1, 10), 'brass', [-W / 2 + 0.05 + i * ((W - 0.1) / bays), 3.42, D + 0.09], [Math.PI / 2, 0, 0]);
  const z0 = 1.12, z1 = D + 0.175, ly = 3.52, lean = Math.atan2(z0 - z1, ly), len = Math.hypot(ly, z0 - z1);
  k.at([1.02, 0, 0], [0, 0, 0], () => {
    for (const s of [-1, 1]) {
      const g = cbox(0.034, len, 0.07, 0.008);
      k.add(g, 'woodDark', [s * 0.2, ly / 2 + 0.02, (z0 + z1) / 2], [-lean, 0, 0]);
      k.add(cyl(0.045, 0.045, 0.026, 20), 'brass', [s * 0.2 + s * 0.032, 0.045, z0 - 0.005], [0, 0, Math.PI / 2]);
      k.add(torus(0.028, 0.008, 18, 4.2), 'brass', [s * 0.2, 3.42, D + 0.13], [0, Math.PI / 2, 0]);
    }
    for (let i = 1; i < 11; i++) {
      const t = i / 11;
      k.add(cbox(0.38, 0.022, 0.06, 0.006), 'woodDark', [0, t * ly + 0.02, z0 + (z1 - z0) * t]);
    }
  });

  const group = k.build();
  fillShelves(group, shelves, D);
  return group;
}

const LEATHERS = ['#1f2f55', '#2a3a60', '#1a2444', '#6a4322', '#8a5a2e', '#2b3a5c', '#4a3018', '#33251a', '#4a2428', '#5c3a20', '#26382f', '#4d3b28'];

function fillShelves(group, shelves, D) {
  const r = rng('books');
  const covers = [], decor = new Kit('shelfDecor');
  const front = D - 0.05;
  const URN = [
    [[0, 0], [0.05, 0], [0.055, 0.015], [0.025, 0.03], [0.03, 0.05], [0.075, 0.12], [0.08, 0.17], [0.05, 0.22], [0.032, 0.235], [0.05, 0.26], [0.044, 0.262], [0, 0.25]],
    [[0, 0], [0.06, 0], [0.06, 0.02], [0.02, 0.04], [0.014, 0.08], [0.02, 0.09], [0.075, 0.125], [0.09, 0.17], [0.075, 0.215], [0.02, 0.25], [0.012, 0.27], [0, 0.285]],
  ];
  // Each shelf is laid out left to right in 0..L, then possibly mirrored, so gaps fall on either side
  const LAYOUTS = ['full', 'full', 'lean', 'lean', 'split', 'stackEnd', 'urn', 'full', 'lean', 'sparse', 'stackMid'];
  let last = '';
  for (const s of shelves) {
    let kind = r.pick(LAYOUTS);
    while (kind === last && kind !== 'full') kind = r.pick(LAYOUTS);
    if (s.b === 1 && s.r === 2) kind = 'full'; // home of the glowing volume
    last = kind;
    const L = s.x1 - s.x0, flip = r() < 0.5, tallest = Math.min(s.h - 0.03, r.range(0.3, 0.385));
    const X = (x) => (flip ? s.x1 - x : s.x0 + x);
    let x = r.range(0.001, 0.008), prevH = 0;
    const size = () => ({ t: r.range(0.018, 0.058), h: Math.max(0.19, tallest * r.range(0.68, 1)), d: r.range(0.17, 0.27) });
    const row = (to) => {
      while (x < to) {
        const b = size();
        if (x + b.t > Math.min(to + 0.01, L - 0.003)) break;
        covers.push({ x: X(x + b.t / 2), y: s.y + b.h / 2, z: front - r.range(0, 0.04), ...b, tilt: 0 });
        prevH = b.h;
        x += b.t + r.range(0.0006, 0.0018);
      }
    };
    // Parallel slabs sharing one angle, the first resting on the last upright book
    const lean = (n) => {
      const a = r.range(0.14, 0.33);
      for (let i = 0; i < n; i++) {
        const b = size();
        b.h = Math.min(b.h, (prevH - 0.004) / Math.cos(a));
        const left = x + b.h * Math.sin(a), cx = left + (b.t / 2) * Math.cos(a) - (b.h / 2) * Math.sin(a);
        if (left + b.t * Math.cos(a) > L - 0.004) break;
        covers.push({ x: X(cx), y: s.y + (b.t / 2) * Math.sin(a) + (b.h / 2) * Math.cos(a), z: front - r.range(0, 0.03), ...b, tilt: flip ? -a : a });
        x += b.t / Math.cos(a) + 0.0012;
        prevH = Math.max(prevH, 0); // neighbours lean on each other at the same angle
      }
      x += 0.12;
    };
    const stack = () => {
      const n = 3 + Math.floor(r() * 4);
      let y = s.y;
      for (let i = 0; i < n; i++) {
        const t = r.range(0.028, 0.052), h = r.range(0.21, 0.26);
        if (y + t > s.y + s.h - 0.05) break;
        covers.push({ x: X(x + 0.15 + r.range(-0.008, 0.008)), y: y + t / 2, z: front - r.range(0, 0.03), t, h, d: r.range(0.17, 0.22), lying: true, tilt: 0 });
        y += t + 0.0006;
      }
      x += 0.3;
      prevH = 0;
    };
    if (kind === 'full') row(L);
    if (kind === 'lean') { row(L * r.range(0.5, 0.72)); lean(2 + Math.floor(r() * 3)); }
    if (kind === 'sparse') { row(L * r.range(0.24, 0.38)); lean(3); }
    if (kind === 'split') { row(L * 0.36); lean(2); x = Math.max(x, L * r.range(0.68, 0.74)); row(L); }
    if (kind === 'stackEnd') { row(L * r.range(0.52, 0.62)); x += 0.025; stack(); }
    if (kind === 'stackMid') { row(L * 0.3); x += 0.02; stack(); x += 0.015; row(L); }
    if (kind === 'urn') { row(L * 0.42); lean(1); x += 0.1; decor.add(lathe(r.pick(URN), 22), r() < 0.5 ? 'brass' : 'stone', [X(x), s.y, front - 0.12]); x += 0.12; row(L); }
    if (s.b === 1 && s.r === 2) covers.filter((c) => !c.lying && Math.abs(c.y - c.h / 2 - s.y) < 1e-6 && c.x > s.x0 + L * 0.45).slice(0, 1).forEach((c) => { c.glow = true; });
  }
  // Unit book: thickness x, height y, depth z; spine at +z
  const book = new Kit('book');
  const spine = grid((u, v) => {
    const a = (u - 0.5) * Math.PI;
    return V(Math.sin(a) * 0.5, v - 0.5, 0.5 - 0.07 + Math.cos(a) * 0.07);
  }, 6, 1);
  book.add(spine, 'cover');
  for (const s of [-1, 1]) book.add(new THREE.BoxGeometry(0.1, 1, 0.93), 'cover', [s * 0.45, 0, -0.035]);
  book.add(new THREE.BoxGeometry(0.82, 0.955, 0.9), 'pages', [0, 0, -0.03]);
  const parts = book.build().children;
  const plain = covers.filter((c) => !c.glow), glow = covers.filter((c) => c.glow);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  const fill = (mesh, list, tint) => list.forEach((b, i) => {
    if (b.lying) q.setFromEuler(e.set(0, 0, Math.PI / 2)); else q.setFromEuler(e.set(0, 0, b.tilt));
    mesh.setMatrixAt(i, m.compose(V(b.x, b.y, b.z - b.d / 2), q, V(b.t, b.h, b.d)));
    if (tint) mesh.setColorAt(i, c.set(r.pick(LEATHERS)).multiplyScalar(r.range(1.1, 2.1)));
  });
  for (const part of parts) {
    const name = part.userData.mat;
    // The kit's per-part vertex tint would double up with the instance colour
    if (name === 'cover') part.geometry.deleteAttribute('color');
    const id = new Float32Array(plain.length).map(() => r());
    const geo = part.geometry.clone().setAttribute('bookId', new THREE.InstancedBufferAttribute(id, 1));
    const mesh = new THREE.InstancedMesh(geo, undefined, plain.length);
    mesh.name = `books:${name}`;
    mesh.userData.mat = name === 'cover' ? 'book' : 'pages';
    fill(mesh, plain, name === 'cover');
    group.add(mesh);
    const hot = new THREE.InstancedMesh(part.geometry, undefined, glow.length);
    hot.name = `glowbook:${name}`;
    hot.userData.mat = name === 'cover' ? 'bookGlow' : 'pages';
    fill(hot, glow, false);
    group.add(hot);
  }
  group.userData.bookCount = covers.length;
  group.userData.glow = glow[0] && V(glow[0].x, glow[0].y, front);
  for (const child of [...decor.build().children]) group.add(child);
}

// One closed book lying flat, spine along +x, base at y = 0
function closedBook(k, w, h, d, mat) {
  const c = 0.006;
  k.add(cbox(w, c, d, 0.0018), mat, [0, c / 2, 0]);
  k.add(cbox(w, c, d, 0.0018), mat, [0, h - c / 2, 0]);
  const spine = [[0, 0], ...Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * Math.PI; return [Math.cos(a) * 0.011 + 0.002, h / 2 + (Math.sin(a) * h) / 2]; }), [0, h]];
  k.add(extr(poly(spine), d, 0.0015), mat, [w / 2 - 0.004, 0, -d / 2]);
  for (const t of [0.18, 0.5, 0.82]) k.add(extr(poly(spine.map(([x, y]) => [x + 0.0025, h / 2 + (y - h / 2) * 1.02])), 0.008, 0.001), mat, [w / 2 - 0.004, 0, -d / 2 + t * d - 0.004]);
  k.add(cbox(w - 0.014, h - 2 * c + 0.0006, d - 0.016, 0.0008), 'pages', [0.001, h / 2, 0]);
}

/* ================= Desk ================= */
export const DESK = { w: 1.95, d: 0.98, h: 0.8 };
export function buildDesk() {
  const k = new Kit('desk');
  const { w: W, d: D, h: H } = DESK;
  k.add(cbox(W, 0.028, D, 0.01), 'woodDark', [0, H - 0.014, 0]);
  k.add(cbox(W - 0.05, 0.022, D - 0.05, 0.009), 'woodDark', [0, H - 0.038, 0]);
  k.add(cbox(W - 0.02, 0.014, D - 0.02, 0.006), 'woodDark', [0, H - 0.055, 0]);
  k.add(cbox(W - 0.22, 0.1, D - 0.16, 0.006), 'woodDark', [0, H - 0.11, 0]);
  // Shaped kneehole apron, front and back
  for (const s of [-1, 1]) {
    const a = archPts(0.74, 0, 0.8, 10).slice(2).map(([x, y]) => [x, y * 0.42 - 0.34]);
    const shape = poly([[-0.425, 0], [-0.425, -0.34], [-0.37, -0.34], ...a.reverse(), [0.37, -0.34], [0.425, -0.34], [0.425, 0]]);
    k.add(extr(shape, 0.03, 0.006), 'woodDark', [0, H - 0.06, s * 0.33 - 0.015]);
  }
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.32), pw = 0.46, pd = D - 0.2;
    k.add(cbox(pw + 0.05, 0.06, pd + 0.05, 0.014), 'woodDark', [x, 0.11, 0]);
    k.add(cbox(pw, H - 0.2, pd, 0.008), 'woodDark', [x, 0.14 + (H - 0.2) / 2, 0]);
    for (const cx of [-1, 1]) for (const cz of [-1, 1]) {
      k.add(lathe([[0, 0], [0.04, 0], [0.042, 0.012], [0.034, 0.016], [0.048, 0.036], [0.042, 0.06], [0.027, 0.074], [0.04, 0.085], [0, 0.086]], 20), 'woodDark', [x + cx * (pw / 2 - 0.02), 0, cz * (pd / 2 - 0.02)]);
      k.add(barley(0.027, 0.5, 3), 'woodDark', [x + cx * (pw / 2 + 0.004), 0.16, cz * (pd / 2 + 0.004)]);
      for (const [y, f] of [[0.138, 1], [0.662, -1]]) k.add(lathe([[0, 0], [0.034, 0], [0.036, f * 0.008], [0.029, f * 0.014], [0.032, f * 0.022], [0.024, f * 0.03], [0, f * 0.03]][f > 0 ? 'slice' : 'reverse'](), 18), 'woodDark', [x + cx * (pw / 2 + 0.004), y, cz * (pd / 2 + 0.004)]);
      k.add(cbox(0.066, 0.05, 0.066, 0.01), 'woodDark', [x + cx * (pw / 2 + 0.004), 0.685, cz * (pd / 2 + 0.004)]);
    }
    // Drawers on the sitter's side (-z), arched panels to the room (+z) and ends
    for (let i = 0; i < 3; i++) {
      const y = 0.245 + i * 0.178;
      k.add(cbox(pw - 0.09, 0.158, 0.022, 0.007), 'woodDark', [x, y, -pd / 2 - 0.008]);
      k.add(torus(0.026, 0.005, 16, Math.PI), 'brass', [x, y, -pd / 2 - 0.026], [0, 0, Math.PI]);
    }
    for (const q of [-1, 1]) k.add(extr(poly(archPts(0.15, 0.3, 0.85, 10)), 0.024, 0.01), 'woodDark', [x + q * 0.095, 0.2, pd / 2 - 0.006]);
    for (const q of [-1, 0, 1]) k.add(extr(poly(archPts(0.19, 0.29, 0.85, 10)), 0.024, 0.01), 'woodDark', [x + s * (pw / 2 - 0.006), 0.2, q * 0.235], [0, s * Math.PI / 2, 0]);
  }
  k.add(cbox(W - 0.24, 0.003, D - 0.2, 0.001), 'baize', [0, H + 0.0005, 0]);
  return k.build();
}

// Everything on the desk; each returned object gets dropped onto the desk top
export function buildDeskItems() {
  const out = [];
  const item = (name, x, z, ry, fn) => {
    const k = new Kit(name);
    fn(k);
    const g = k.build();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    out.push(g);
    return g;
  };
  // Student oil lamp: font, chimney, dome shade
  const lamp = item('lamp', 0.76, -0.16, 0.3, (k) => {
    k.add(lathe([[0, 0], [0.1, 0], [0.105, 0.012], [0.09, 0.022], [0.06, 0.032], [0.026, 0.05], [0.016, 0.08], [0.03, 0.11], [0.018, 0.135], [0.026, 0.155], [0.075, 0.185], [0.088, 0.22], [0.07, 0.255], [0.032, 0.27], [0.036, 0.28], [0.036, 0.298], [0, 0.3]], 30), 'brass');
    for (const a of [0, 2.094, 4.189]) k.add(tube([[0.034, 0.288, 0], [0.09, 0.3, 0], [0.13, 0.335, 0], [0.142, 0.352, 0]].map(([x, y]) => [Math.cos(a) * x, y, Math.sin(a) * x]), 0.004, 12, 6), 'brass');
    k.add(lathe([[0.03, 0.298], [0.043, 0.33], [0.036, 0.38], [0.024, 0.44], [0.024, 0.56], [0.0215, 0.56], [0.0215, 0.44], [0.033, 0.38], [0.04, 0.33], [0.027, 0.298]], 22), 'lampGlass');
    const shade = [[0.15, 0.352], [0.152, 0.36], [0.14, 0.4], [0.105, 0.45], [0.06, 0.482], [0.038, 0.492]];
    k.add(lathe([...shade, ...shade.map(([r, y]) => [r - 0.004, y - 0.002]).reverse()], 32), 'lampShade');
    k.add(torus(0.151, 0.004, 32), 'brass', [0, 0.354, 0], [Math.PI / 2, 0, 0]);
    k.add(torus(0.038, 0.004, 20), 'brass', [0, 0.492, 0], [Math.PI / 2, 0, 0]);
    k.add(lathe([[0, 0], [0.011, 0.008], [0.013, 0.022], [0.006, 0.05], [0, 0.07]], 12), 'flame', [0, 0.306, 0]);
    k.add(lathe([[0, 0], [0.012, 0], [0.012, 0.006], [0, 0.007]], 12), 'brass', [0.055, 0.283, 0], [0, 0, -Math.PI / 2]);
  });
  lamp.userData.flame = V(0, 0.4, 0);
  item('scroll', 0.72, 0.31, -0.3, (k) => {
    k.add(lathe([[0.004, -0.145], [0.0245, -0.145], [0.0245, 0.145], [0.004, 0.145]], 24), 'folder', [0, 0.025, 0], [0, 0, flat]);
    for (const s of [-1, 1]) k.add(tube(Array.from({ length: 26 }, (_, i) => { const a = i * 0.55, r = 0.023 - i * 0.0007; return [s * 0.1455, 0.025 + Math.sin(a) * r, Math.cos(a) * r]; }), 0.0011, 60, 4), 'folder');
    k.add(torus(0.0262, 0.0042, 24), 'ribbon', [0, 0.0265, 0], [0, Math.PI / 2, 0], [1, 1, 2.6]);
    for (const s of [-1, 1]) k.add(tube([[0, 0.052, 0], [0.012, 0.064, s * 0.022], [0.004, 0.056, s * 0.042], [0, 0.052, 0.002]], 0.0034, 20, 6), 'ribbon');
  });
  item('inkwell', 0.4, -0.12, 0, (k) => {
    k.add(cbox(0.2, 0.014, 0.1, 0.005), 'woodDark', [-0.01, 0.007, 0]);
    k.add(lathe([[0, 0], [0.028, 0], [0.031, 0.006], [0.031, 0.034], [0.024, 0.044], [0.013, 0.048], [0.013, 0.058], [0.017, 0.06], [0.017, 0.066], [0.01, 0.066], [0.01, 0.05], [0, 0.048]], 22), 'ink', [0.035, 0.014, 0]);
    k.add(lathe([[0, 0], [0.02, 0], [0.021, 0.01], [0.012, 0.018], [0, 0.022]], 18), 'brass', [-0.06, 0.014, 0]);
  });
  // Writing board under the sheet, bronze at its corners
  item('board', 0.12, 0.18, 0, (k) => {
    k.add(cbox(0.27, 0.014, 0.37, 0.004), 'leatherRed', [0, 0.007, 0]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.add(cbox(0.034, 0.018, 0.034, 0.003), 'brass', [x * 0.12, 0.009, z * 0.17]);
  });
  // Blank sheets and envelopes still to be used
  item('blanks', 0.42, 0.14, -0.12, (k) => {
    for (let i = 0; i < 9; i++) k.add(cbox(0.158, 0.0018, 0.27, 0.0004), 'cream', [k.r.range(-0.005, 0.005), 0.0009 + i * 0.0019, k.r.range(-0.006, 0.006)], [0, k.r.range(-0.075, 0.075), 0]);
  });
  // Sealing set: a wax stick, a bronze stamp lying down, a melting spoon
  item('sealing', -0.2, 0.36, 0.1, (k) => {
    k.add(cbox(0.21, 0.01, 0.124, 0.004), 'woodDark', [0, 0.005, 0]);
    k.add(rbox(0.12, 0.014, 0.014, 0.004), 'sealWax', [-0.02, 0.017, -0.044]);
    k.add(lathe([[0, 0], [0.017, 0], [0.018, 0.006], [0.008, 0.012], [0.0075, 0.03], [0.013, 0.045], [0.015, 0.07], [0.009, 0.092], [0, 0.095]], 20), 'brass', [-0.05, 0.028, -0.01], [0, 0, flat]);
    k.add(lathe([[0, 0], [0.014, 0.001], [0.021, 0.01], [0.02, 0.01], [0.013, 0.003], [0, 0.002]], 20), 'brass', [-0.07, 0.0102, 0.034]);
    k.add(cyl(0.0022, 0.003, 0.11, 8), 'brass', [0.003, 0.0195, 0.034], [0, 0, Math.PI / 2]);
  });
  item('deskBooks', -0.08, -0.31, 0.1, (k) => {
    let y = 0;
    for (const [w, h, d, ry, m] of [[0.29, 0.046, 0.21, 0.08, 'leatherBlue'], [0.26, 0.036, 0.19, -0.16, 'leatherRed'], [0.23, 0.03, 0.165, 0.2, 'leather']]) {
      k.at([0, y, 0], [0, ry, 0], () => closedBook(k, w, h, d, m));
      y += h;
    }
  });
  return out;
}

/* ================= Wingback chair ================= */
export function buildChair() {
  const k = new Kit('chair');
  const W = 0.78, seatY = 0.44;
  const tuft = (w, h, nx, ny, bulge) => (u, v) => {
    const a = u * nx, b = v * ny;
    const d1 = Math.hypot(a - Math.round(a), b - Math.round(b)), d2 = Math.hypot(a - Math.floor(a) - 0.5, b - Math.floor(b) - 0.5);
    const edge = Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 9);
    return V((u - 0.5) * w, v * h, edge * (bulge + 0.02 * Math.min(1, Math.min(d1, d2) * 2.6)));
  };
  // Frame and legs
  k.add(cbox(W, 0.09, 0.7, 0.014), 'woodDark', [0, 0.235, 0]);
  for (const sx of [-1, 1]) {
    k.add(lathe([[0, 0], [0.016, 0], [0.024, 0.01], [0.028, 0.03], [0.018, 0.05], [0.022, 0.09], [0.034, 0.15], [0.03, 0.17], [0.042, 0.185], [0.042, 0.2], [0, 0.2]], 18), 'woodDark', [sx * (W / 2 - 0.05), 0, 0.3]);
    k.add(extr(poly([[-0.03, 0.2], [0.03, 0.2], [0.012, 0.09], [-0.028, 0], [-0.062, 0], [-0.034, 0.1]]), 0.045, 0.008), 'woodDark', [sx * (W / 2 - 0.05) + 0.0225, 0, -0.29], [0, flat, 0]);
  }
  k.add(rbox(W - 0.02, 0.12, 0.68, 0.035), 'velvet', [0, 0.325, 0]);
  // Loose seat cushion, full in the middle, with a corded edge
  const sq = (v, e) => Math.sign(v) * Math.abs(v) ** e;
  k.add(grid((u, v) => { const a = -u * Math.PI * 2, b = (v - 0.5) * Math.PI, c = Math.abs(Math.cos(b)) ** 0.32; return V(0.29 * c * sq(Math.cos(a), 0.3), 0.088 * sq(Math.sin(b), 0.75), 0.325 * c * sq(Math.sin(a), 0.3)); }, 56, 22, [2, 0.5], true), 'velvet', [0, seatY + 0.035, 0.05]);
  k.add(tube(Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2; return [0.292 * sq(Math.cos(a), 0.3), seatY + 0.035, 0.05 + 0.327 * sq(Math.sin(a), 0.3)]; }), 0.008, 120, 8, true), 'velvet');
  // Pierced apron of small pointed arches under the front rail
  k.add(extr(withHoles([[-W / 2 + 0.07, 0], [W / 2 - 0.07, 0], [W / 2 - 0.07, 0.085], [-W / 2 + 0.07, 0.085]], ...[-2, -1, 0, 1, 2].map((i) => shift(archPts(0.09, 0.02, 0.8), i * 0.118, 0.012))), 0.022, 0.004), 'woodDark', [0, 0.115, 0.315]);
  // Buttoned back, raked, with an arched crest
  const bh = 1.0, crest = (x) => 0.24 * pointed(Math.min(1, Math.abs(x) / 0.35));
  k.at([0, 0.4, -0.235], [-0.17, 0, 0], () => {
    const f = tuft(0.62, bh, 5, 6, 0.05);
    const back = grid((u, v) => { const p = f(u, v); p.y += crest(p.x) * v; return p; }, 60, 72, [0.62, bh]), at = back.attributes.position;
    // Rubbed pale on the crowns, dirt kept in the pleats and round the buttons
    back.setAttribute('wear', new THREE.BufferAttribute(Float32Array.from({ length: at.count }, (_, i) => { const h = (at.getZ(i) - 0.05) / 0.02; return h > 0.7 ? (h - 0.7) * 2.2 : (h - 0.7) * 1.25; }).map((w) => Math.max(-1, w)), 1));
    k.add(back, 'velvet', [0, 0, 0.045]);
    const outline = [[-0.35, -0.12], [0.35, -0.12], [0.35, bh * 0.96]];
    for (let i = 1; i < 32; i++) { const x = 0.35 - (i / 32) * 0.7; outline.push([x, bh + 0.02 + crest(x)]); }
    // Carved frame: turned posts with finials and a moulding that follows the point
    const rim = Array.from({ length: 33 }, (_, i) => { const x = -0.36 + (i / 32) * 0.72; return [x, bh + 0.035 + crest(x * 0.97), 0]; });
    for (const half of [rim.slice(0, 17), rim.slice(16)]) k.add(tube(half, 0.026, 30, 10), 'woodDark');
    k.add(lathe([[0, 0], [0.034, 0], [0.04, 0.02], [0.02, 0.045], [0.034, 0.075], [0.014, 0.11], [0, 0.17]], 16), 'woodDark', [0, bh + 0.27, 0]);
    for (const s of [-1, 1]) {
      k.add(barley(0.027, 1.0, 8), 'woodDark', [s * 0.385, 0.0, -0.02]);
      k.add(lathe([[0, 0], [0.036, 0], [0.036, 0.05], [0.026, 0.07], [0.04, 0.09], [0.02, 0.12], [0.036, 0.16], [0.012, 0.2], [0, 0.26]], 16), 'woodDark', [s * 0.385, 0.99, -0.02]);
    }
    outline.push([-0.35, bh * 0.96]);
    k.add(extr(poly(outline), 0.12, 0.03), 'velvet', [0, 0, -0.06]);
    // The outside back is what the room sees: a carved screen of two lancets and a rose
    const lancet = (x) => shift(archPts(0.21, 0.5, 0.95), x, 0.06);
    k.add(extr(withHoles(archPts(0.6, 0.72, 0.72, 16), lancet(-0.13), lancet(0.13), circlePts(0, 0.85, 0.085, 24)), 0.03, 0.007), 'woodDark', [0, 0, -0.084]);
    for (let j = 1; j < 6; j++) for (let i = 1; i < 5; i++) k.add(ball(0.0085, 8), 'brass', [(i / 5 - 0.5) * 0.62, (j / 6) * bh + crest((i / 5 - 0.5) * 0.62) * (j / 6), 0.099]);
  });
  for (const s of [-1, 1]) {
    k.add(cbox(0.085, 0.31, 0.12, 0.012), 'woodDark', [s * 0.385, 0.345, -0.3]); // corner block of the frame, from which the turned post rises
    // Wing: curved slab running from crest to arm
    // stuffed full in the middle and thin at the welt, flaring a little outwards at the top
    const front = (v) => 0.16 + 0.13 * (1 - v) ** 3 + 0.055 * Math.exp(-(((v - 0.66) / 0.18) ** 2)) - 0.21 * v ** 7;
    for (const face of [-1, 1]) k.add(grid((u, v) => {
      const fat = 0.066 * (Math.max(0, 1 - (2 * u - 1) ** 4) * Math.max(0, 1 - (2 * v - 1) ** 8)) ** 0.5, back = -0.02 - 0.12 * v;
      return V(s * (W / 2 - 0.045 + 0.035 * v * v * u) + face * fat, 0.68 + v * 0.72 - 0.05 * u * v, -0.26 + back + (front(v) - back) * u);
    }, 18, 30, [0.3, 0.72], face > 0), 'velvet');
    k.add(tube(Array.from({ length: 16 }, (_, i) => { const v = i / 15; return [s * (W / 2 - 0.045 + 0.035 * v * v), 0.68 + v * 0.72 - 0.05 * v, -0.26 + front(v)]; }), 0.009, 40, 8), 'velvet');
    // Arm: panel with a rolled top
    k.add(rbox(0.1, 0.34, 0.62, 0.03), 'velvet', [s * (W / 2 - 0.045), 0.48, -0.0], [0, 0, 0]);
    k.add(rbox(0.145, 0.13, 0.67, 0.06, 6), 'velvet', [s * (W / 2 - 0.03), 0.655, 0.015]);
    k.add(lathe([[0, 0], [0.056, 0], [0.056, 0.012], [0.05, 0.018], [0.034, 0.022], [0.03, 0.028], [0, 0.031]], 24), 'woodDark', [s * (W / 2 - 0.03), 0.655, 0.337], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 9; i++) k.add(ball(0.0075, 8), 'brass', [s * (W / 2 - 0.045), 0.33 + i * 0.031, 0.311]);
  }
  for (let i = 0; i < 26; i++) k.add(ball(0.0075, 8), 'brass', [-W / 2 + 0.03 + (i / 25) * (W - 0.06), 0.284, 0.342]);
  return k.build();
}

export function buildBookPile(name, n) {
  const k = new Kit(name);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const shrink = 1 - i * 0.035, h = k.r.range(0.028, 0.06);
    k.at([k.r.range(-0.008, 0.008), y, k.r.range(-0.008, 0.008)], [0, k.r.range(-0.19, 0.19), 0], () => closedBook(k, 0.31 * shrink, h, 0.225 * shrink, k.r.pick(['leather', 'leatherGreen', 'leatherRed', 'leatherBlue'])));
    y += h;
  }
  return k.build();
}
