// Procedural canvas textures. Surface textures tile and are sized in metres (see materials.js).
// Runs in a worker as well as on the page (see paint.js), so nothing here may touch three or the document.
import { rng } from './rng.js';

const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// Tileable value noise: lattice wraps every `px` by `py` cells
function noise(name) {
  const r = rng(name), T = Float32Array.from({ length: 4096 }, () => r());
  const wrap = (i, p) => { const m = i % p; return m < 0 ? m + p : m; };
  const n = (x, y, px, py) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    const x0 = wrap(i, px), y0 = wrap(j, py), p = x0 * 73, q = y0 * 179, p1 = x0 + 1 === px ? 0 : p + 73, q1 = y0 + 1 === py ? 0 : q + 179;
    return mix(mix(T[(p + q) & 4095], T[(p1 + q) & 4095], a), mix(T[(p + q1) & 4095], T[(p1 + q1) & 4095], a), b);
  };
  // u, v in 0..1; fx, fy whole cell counts so the result tiles
  return (u, v, fx, fy, oct = 4) => {
    let s = 0, amp = 0.5, tot = 0;
    for (let o = 0; o < oct; o++) { s += n(u * fx, v * fy, fx, fy) * amp; tot += amp; amp *= 0.5; fx *= 2; fy *= 2; }
    return s / tot;
  };
}

const tex = (canvas, srgb, repeat) => ({ canvas, srgb, repeat });
const CPU = { willReadFrequently: true };
const canvas = (w, h) => (globalThis.OffscreenCanvas ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));

// fn(u, v) -> [r, g, b (0..255), height 0..1, roughness 0..1]. Height and roughness share one image (R, G).
export function surface(w, h, metres, fn) {
  const c = canvas(w, h), d = canvas(w, h), cx = c.getContext('2d', CPU), dx = d.getContext('2d', CPU);
  const a = cx.createImageData(w, h), b = dx.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
    const p = fn(x / w, 1 - y / h);
    a.data[i] = p[0]; a.data[i + 1] = p[1]; a.data[i + 2] = p[2]; a.data[i + 3] = 255;
    b.data[i] = p[3] * 255; b.data[i + 1] = p[4] * 255; b.data[i + 2] = 0; b.data[i + 3] = 255;
  }
  cx.putImageData(a, 0, 0); dx.putImageData(b, 0, 0);
  return { map: tex(c, true, metres), data: tex(d, false, metres) };
}

const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// Grain runs along v. `gloss` is the polished roughness, `dull` the worn one.
export function wood(name, dark, light, { gloss = 0.35, dull = 0.7, rings = 7, metres = [0.5, 2.2], w = 512, h = 1024, scuffs = 0, hairs = 0.34, fine = 1 } = {}) {
  const n = noise(name), D = hex(dark), L = hex(light);
  return surface(w, h, metres, (u, v) => {
    const warp = n(u, v, 3, 2, 3);
    const ring = 0.5 + 0.5 * Math.sin((u * rings + warp * 2.6) * 6.2832);
    const fibre = n(u, v, 96, 3 * fine, 3), pore = n(u, v, 160 * Math.sqrt(fine), 14 * fine, 2), wearMask = n(u, v, 4, 5, 4);
    const line = smooth(0.62, 0.8, pore) * 0.5, hair = n(u, v, 256 * Math.sqrt(fine), 22 * fine, 1) - 0.5;
    // Shallow scratches at two slight angles across the grain
    const scuff = scuffs && scuffs * Math.max(smooth(0.012, 0, Math.abs(n(u + v, v, 23, 2, 1) - 0.5)) * smooth(0.45, 0.6, n(u, v, 5, 7, 2)), smooth(0.01, 0, Math.abs(n(u - 2 * v + 9, v, 17, 2, 1) - 0.52)) * smooth(0.52, 0.4, n(u, v, 6, 9, 2)));
    const t = clamp(0.2 + ring * 0.42 + (fibre - 0.5) * 0.7 + hair * hairs + scuff * 0.3);
    const col = shade(lerp3(D, L, t), 1 - line * 0.55);
    return [...col, clamp(0.6 + (fibre - 0.5) * 0.45 + hair * hairs - line * 0.7 - scuff * 0.35), clamp(mix(gloss, dull, smooth(0.3, 0.62, wearMask)) + line * 0.06 + hair * hairs * 0.14 + scuff * 0.16)]; // figure belongs in the colour: in the polish it turns varnish into brushed steel;
  });
}

export function stone() {
  const n = noise('stone');
  return surface(512, 512, [1.1, 1.1], (u, v) => {
    const big = n(u, v, 3, 3, 5), grit = n(u, v, 90, 90, 2), pits = smooth(0.66, 0.78, n(u, v, 34, 34, 3)), vein = smooth(0.035, 0, Math.abs(n(u, v, 4, 4, 5) - 0.5));
    const k = 0.72 + big * 0.5 + (grit - 0.5) * 0.22 - pits * 0.15 - vein * 0.1;
    const c = lerp3([118, 110, 100], [96, 96, 92], n(u + 0.3, v, 2, 2, 3));
    return [...shade(c, k), clamp(0.6 + (grit - 0.5) * 0.35 + (big - 0.5) * 0.3 - pits * 0.55 - vein * 0.3), clamp(0.84 + (grit - 0.5) * 0.2)];
  });
}

export function brick() {
  const n = noise('brick');
  return surface(512, 512, [0.9, 0.9], (u, v) => {
    const row = Math.floor(v * 12), x = u * 4 + (row % 2) * 0.5, fx = x - Math.floor(x), fy = v * 12 - row;
    const m = Math.min(smooth(0, 0.05, fx) * smooth(1, 0.95, fx), smooth(0, 0.14, fy) * smooth(1, 0.86, fy));
    const id = n(((Math.floor(x) % 4) + 0.5) / 4, (row + 0.5) / 12, 4, 12, 1), g = n(u, v, 40, 40, 3);
    const soot = 0.42 + 0.3 * n(u, v, 3, 3, 4);
    const c = lerp3([58, 53, 49], lerp3([124, 71, 52], [90, 54, 44], id), m);
    return [...shade(c, soot + g * 0.35), clamp(0.25 + m * 0.55 + (g - 0.5) * 0.25), 0.93];
  });
}

export function plaster() {
  const n = noise('plaster');
  return surface(512, 512, [2.6, 2.6], (u, v) => {
    const a = n(u, v, 4, 4, 5), crack = smooth(0.012, 0, Math.abs(n(u, v, 3, 3, 5) - 0.5));
    return [...shade([34, 50, 100], 0.6 + a * 0.6 - crack * 0.1), clamp(0.6 + (n(u, v, 60, 60, 2) - 0.5) * 0.2 - crack * 0.15), 0.94];
  });
}

export function leather(name, base, { gloss = 0.42, dull = 0.72 } = {}) {
  const n = noise(name), B = hex(base);
  return surface(512, 512, [0.42, 0.42], (u, v) => {
    // Cellular creases from two warped noise ridges
    const w = n(u, v, 6, 6, 3) * 0.06, r1 = Math.abs(n(u + w, v, 118, 118, 2) - 0.5), r2 = Math.abs(n(u, v + w, 97, 97, 2) - 0.5);
    const crease = smooth(0.05, 0, Math.min(r1, r2)), rub = smooth(0.52, 0.74, n(u, v, 5, 5, 4)), blot = n(u, v, 3, 3, 4);
    const c = lerp3(shade(B, 0.86 + blot * 0.28), shade(B, 1.35).map((x) => mix(x, 96, 0.1)), rub * 0.3);
    return [...shade(c, 1 - crease * 0.07), clamp(0.72 - crease * 0.16 + (n(u, v, 110, 110, 2) - 0.5) * 0.3), clamp(mix(gloss, dull, blot) - rub * 0.1 + crease * 0.05)];
  });
}

export function metal(name, base, tarnish, { lo = 0.24, hi = 0.68 } = {}) {
  const n = noise(name), B = hex(base), T = hex(tarnish);
  return surface(512, 512, [0.5, 0.5], (u, v) => {
    // Only a breath of tone here: patina proper is worked out in space (materials.js), so it never stretches round a turning
    const k = smooth(0.4, 0.7, n(u, v, 5, 5, 5)) * 0.22, scratch = n(u, v, 60, 40, 2);
    return [...lerp3(shade(B, 0.95 + scratch * 0.08), T, k), clamp(0.6 + (scratch - 0.5) * 0.05), clamp(mix(lo, hi, k) + (scratch - 0.5) * 0.08)];
  });
}

export function cloth(name, base, metres = [0.5, 0.5]) {
  const n = noise(name), B = hex(base);
  return surface(512, 512, metres, (u, v) => {
    const weave = 0.5 + 0.25 * Math.sin(u * 6.2832 * 64) + 0.25 * Math.sin(v * 6.2832 * 64), fade = n(u, v, 3, 3, 4);
    return [...shade(B, 0.62 + fade * 0.6 + (weave - 0.5) * 0.22 + (n(u, v, 60, 60, 2) - 0.5) * 0.2), clamp(weave * 0.7 + 0.1), 0.95];
  });
}

// The cut edge of a block of pages: hundreds of leaves, a few standing proud
export function leaves() {
  const n = noise('leaves'), B = hex('#c9b891');
  return surface(256, 256, [0.06, 0.12], (u, v) => {
    const leaf = n(u, v, 44, 2, 2), gap = smooth(0.5, 0.3, leaf);
    return [...shade(B, 0.95 + (n(u, v, 6, 3, 3) - 0.5) * 0.3 - gap * 0.3), clamp(0.75 - gap * 0.6), 0.88];
  });
}

export function paper(name, base = '#c9b891', age = 0.5) {
  const n = noise(name), B = hex(base);
  return surface(256, 256, [0.3, 0.3], (u, v) => {
    const fox = smooth(0.66, 0.8, n(u, v, 9, 9, 3));
    return [...lerp3(shade(B, 0.82 + n(u, v, 4, 4, 4) * 0.34), [112, 78, 44], fox * age), clamp(0.5 + (n(u, v, 50, 50, 2) - 0.5) * 0.4), 0.92];
  });
}

/* ---------- drawn pictures ---------- */
// Lays noise-based ageing over a finished drawing, in place
function age(c, name, amount = 0.35, tint = [70, 50, 28]) {
  const n = noise(name), g = c.getContext('2d', CPU), img = g.getImageData(0, 0, c.width, c.height), d = img.data;
  for (let y = 0, i = 0; y < c.height; y++) for (let x = 0; x < c.width; x++, i += 4) {
    const u = x / c.width, v = y / c.height;
    const k = amount * smooth(0.4, 0.75, n(u, v, 4, 4, 5)), fine = 0.92 + n(u, v, 110, 110, 2) * 0.16;
    for (let q = 0; q < 3; q++) d[i + q] = mix(d[i + q], tint[q], k) * fine;
  }
  g.putImageData(img, 0, 0);
  return c;
}
const heightOf = (c, rough, gain = 1) => {
  const d = canvas(c.width, c.height), g = d.getContext('2d', CPU), s = c.getContext('2d', CPU).getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < s.data.length; i += 4) {
    const l = (s.data[i] * 0.3 + s.data[i + 1] * 0.59 + s.data[i + 2] * 0.11) / 255;
    const r = rough(l);
    s.data[i] = clamp(0.5 + (l - 0.3) * gain) * 255; s.data[i + 1] = r * 255; s.data[i + 2] = 0;
  }
  g.putImageData(s, 0, 0);
  return d;
};

const picture = (c, rough, gain, repeat) => ({ map: tex(c, true, repeat), data: tex(heightOf(c, rough, gain), false, repeat) });
const mirrored = (g, x, y, k, fn) => {
  for (const s of [-1, 1]) { g.save(); g.translate(x, y); g.scale(s * k, k); fn(g); g.restore(); }
};
const leaf = (g, x, y, a, s) => {
  g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
  g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(26, -14, 34, -52, 4, -92); g.bezierCurveTo(-14, -58, -18, -22, 0, 0); g.fill();
  g.restore();
};
const scroll = (g, x, y, r, a, turns = 9) => {
  g.beginPath();
  for (let t = 0; t < turns; t += 0.2) { const q = r * Math.exp(-t * 0.22); g.lineTo(x + Math.cos(a + t) * q, y + Math.sin(a + t) * q); }
  g.stroke();
};
const dots = (g, list) => list.forEach(([x, y, r]) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });

// Navy damask: ogee lattice, each cell holding a pomegranate in acanthus. Repeat 0.5 x 0.82 m
export function damask() {
  const W = 700, H = 1150, c = canvas(W, H), g = c.getContext('2d', CPU);
  g.fillStyle = '#18233f'; g.fillRect(0, 0, W, H);
  g.lineCap = g.lineJoin = 'round';
  const INK = '#4a5a82', GROUND = '#18233f';
  // A leaf swept along a cubic curve: scalloped outer edge, smooth inner edge, a vein cut back to the ground
  const leaf = (q, [x0, y0, x1, y1, x2, y2, x3, y3], wide, lobes = 0, side = 1) => {
    const at = (t) => { const s = 1 - t, a = s * s * s, b = 3 * s * s * t, c = 3 * s * t * t, d = t * t * t; return [a * x0 + b * x1 + c * x2 + d * x3, a * y0 + b * y1 + c * y2 + d * y3]; };
    const N = 64, edge = (t, k, scallop) => {
      const [x, y] = at(t), [u, v] = at(Math.min(1, t + 0.01)), [m, n] = at(Math.max(0, t - 0.01)), l = Math.hypot(u - m, v - n) || 1;
      const w = k * wide * Math.sin(Math.PI * Math.min(1, 0.05 + 0.95 * t ** 0.8)) ** 0.8 * (1 + (scallop ? 0.38 * Math.abs(Math.sin(t * lobes * Math.PI)) : 0));
      return [x - ((v - n) / l) * w, y + ((u - m) / l) * w];
    };
    q.beginPath();
    for (let i = 0; i <= N; i++) q.lineTo(...edge(i / N, side, lobes > 0));
    for (let i = N; i >= 0; i--) q.lineTo(...edge(i / N, -side * 0.45, false));
    q.fill();
    q.save(); q.strokeStyle = GROUND; q.lineWidth = Math.max(3, wide * 0.13); q.beginPath();
    for (let i = 4; i <= N * 0.88; i++) q.lineTo(...at(i / N));
    q.stroke(); q.restore();
  };
  const cell = (q) => {
    q.fillStyle = q.strokeStyle = INK;
    // Ogee frame, doubled
    for (const [k, w] of [[1, 13], [0.86, 4]]) {
      q.lineWidth = w; q.beginPath(); q.moveTo(0, -H * 0.5 * k);
      // Point-symmetric S-curves, so neighbouring cells share one line
      q.bezierCurveTo(12 * k, -H * 0.3 * k, (W * 0.5 - 12) * k, -H * 0.2 * k, W * 0.5 * k, 0);
      q.bezierCurveTo((W * 0.5 - 12) * k, H * 0.2 * k, 12 * k, H * 0.3 * k, 0, H * 0.5 * k); q.stroke();
    }
    // Pomegranate in a cup of acanthus, a small lily above and a pendant below
    const bulb = (k) => { q.beginPath(); q.moveTo(0, 20 - 178 * k); q.bezierCurveTo(26 * k, 20 - 108 * k, 118 * k, 20 - 70 * k, 104 * k, 20 + 26 * k); q.bezierCurveTo(92 * k, 20 + 98 * k, 34 * k, 20 + 128 * k, 0, 20 + 132 * k); q.closePath(); };
    bulb(1); q.fill();
    q.save(); q.fillStyle = GROUND; bulb(0.86); q.fill(); q.restore();
    bulb(0.76); q.fill();
    q.save(); bulb(0.76); q.clip(); q.strokeStyle = GROUND; q.lineWidth = 5;
    for (let r = 0; r < 9; r++) for (let i = -1; i < 4; i++) { q.beginPath(); q.arc(i * 40 + (r % 2) * 20, -92 + r * 24, 21, 0.1, Math.PI - 0.1); q.stroke(); }
    q.restore();
    // Lily
    leaf(q, [0, -176, 2, -230, 2, -300, 0, -372], 20);
    leaf(q, [8, -172, 34, -214, 40, -268, 92, -282], 19, 0, -1);
    scroll(q, 84, -262, 17, 2.4);
    // Acanthus cup
    leaf(q, [4, 232, 128, 226, 196, 116, 150, -34], 52, 6, -1);
    leaf(q, [10, 262, 120, 300, 206, 236, 212, 120], 34, 5, -1);
    scroll(q, 138, -52, 20, 2.6);
    dots(q, [[176, -64, 8], [186, -36, 7], [190, -8, 6]]);
    // Pendant
    leaf(q, [0, 262, 3, 312, 3, 372, 0, 420], 22);
    leaf(q, [8, 280, 48, 300, 74, 344, 60, 392], 20, 3, -1);
    dots(q, [[0, 440, 9], [0, 462, 6]]);
  };
  for (const [x, y] of [[W / 2, H / 2], [0, 0], [W, 0], [0, H], [W, H]]) {
    mirrored(g, x, y, 1, cell);
  }
  // Printed silk: the figure is slightly raised and a little shinier than the ground
  return picture(c, (l) => mix(0.94, 0.62, smooth(0.17, 0.29, l)), 1.6, [0.5, 0.82]);
}

// Worn Persian carpet, 5.9 x 3.9 m, uv 0..1
export function rug() {
  const W = 1770, H = 1170, c = canvas(W, H), g = c.getContext('2d', CPU), r = rng('rugart');
  const P = { red: '#20305a', deep: '#101830', gold: '#8a6238', navy: '#33241c', cream: '#84735a', rust: '#7a4a2a' };
  const frame = (i, col) => { g.fillStyle = col; g.fillRect(i, i, W - 2 * i, H - 2 * i); };
  frame(0, P.deep); frame(14, P.gold); frame(20, P.navy); frame(58, P.gold); frame(64, P.red); frame(168, P.gold); frame(174, P.navy); frame(208, P.cream); frame(212, P.red);
  // Layered palmette-rosette with a dark outline, as in knotted carpets
  const petals = (n, r0, r1, w, col) => { g.fillStyle = col; for (let i = 0; i < n; i++) { g.rotate(6.2832 / n); g.beginPath(); g.moveTo(0, -r0); g.bezierCurveTo(w, -r0 - (r1 - r0) * 0.35, w * 0.8, -r1 * 0.96, 0, -r1); g.bezierCurveTo(-w * 0.8, -r1 * 0.96, -w, -r0 - (r1 - r0) * 0.35, 0, -r0); g.fill(); } };
  const flower = (x, y, s, a = 0, col = P.gold, core = P.navy) => {
    g.save(); g.translate(x, y); g.rotate(a);
    petals(10, s * 0.2, s * 1.1, s * 0.38, P.deep); petals(10, s * 0.26, s, s * 0.27, col);
    petals(8, s * 0.14, s * 0.66, s * 0.24, core); petals(8, s * 0.1, s * 0.5, s * 0.14, P.cream);
    g.fillStyle = P.rust; g.beginPath(); g.arc(0, 0, s * 0.14, 0, 7); g.fill(); g.restore();
  };
  // Vine with paired leaves between two points
  const vine = (x0, y0, x1, y1, bow, col = P.gold) => {
    const n = 14, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy);
    g.strokeStyle = g.fillStyle = col; g.lineWidth = 2.6; g.beginPath();
    const at = (t) => { const o = Math.sin(t * Math.PI * 2) * bow; return [x0 + dx * t - (dy / l) * o, y0 + dy * t + (dx / l) * o]; };
    for (let i = 0; i <= 40; i++) g.lineTo(...at(i / 40));
    g.stroke();
    for (let i = 1; i < n; i++) { const [x, y] = at(i / n), [u, v] = at((i + 0.3) / n), d = Math.atan2(v - y, u - x); for (const s of [-1, 1]) { g.save(); g.translate(x, y); g.rotate(d + s * 0.9); g.beginPath(); g.ellipse(9, 0, 9, 3.4, 0, 0, 7); g.fill(); g.restore(); } }
  };
  // Borders
  const along = (i, step, fn) => {
    const nx = Math.round((W - 2 * i) / step), ny = Math.round((H - 2 * i) / step);
    for (let k = 0; k <= nx; k++) for (const y of [i, H - i]) fn(i + (k * (W - 2 * i)) / nx, y, k);
    for (let k = 1; k < ny; k++) for (const x of [i, W - i]) fn(x, i + (k * (H - 2 * i)) / ny, k);
  };
  along(116, 92, (x, y, k) => flower(x, y, k % 2 ? 26 : 38, k * 0.4, k % 2 ? P.cream : P.gold, k % 2 ? P.rust : P.navy));
  along(39, 38, (x, y) => { g.fillStyle = P.gold; g.save(); g.translate(x, y); g.rotate(0.7854); g.fillRect(-7, -7, 14, 14); g.restore(); });
  along(191, 34, (x, y, k) => { g.fillStyle = k % 2 ? P.cream : P.rust; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); });
  // Field scattered with sprigs
  g.save(); g.beginPath(); g.rect(212, 212, W - 424, H - 424); g.clip();
  for (let k = 0; k < 9; k++) { const y = 262 + k * 82; vine(212, y, W - 212, y + (k % 2 ? 30 : -30), 26, k % 2 ? P.rust : '#6b5230'); }
  g.strokeStyle = P.rust; g.lineWidth = 3;
  for (let y = 236; y < H - 200; y += 74) for (let x = 236 + ((y / 74) % 2) * 37; x < W - 200; x += 74) {
    const a = r.range(0, 6.28);
    g.beginPath(); g.arc(x, y, 24, a, a + 3.4); g.stroke();
    flower(x + r.range(-4, 4), y + r.range(-4, 4), r.range(12, 18), a, r() < 0.5 ? P.gold : P.rust, P.deep);
  }
  const [cx0, cy0] = [W / 2, H / 2];
  const lobed = (cx, cy, rx, ry, n, amp, col) => {
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i <= 240; i++) { const a = (i / 240) * 6.2832, k = 1 + amp * Math.abs(Math.cos((a * n) / 2)); g.lineTo(cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k); }
    g.fill();
  };
  for (const [x, y] of [[212, 212], [W - 212, 212], [212, H - 212], [W - 212, H - 212]]) { lobed(x, y, 262, 212, 16, 0.12, P.gold); lobed(x, y, 250, 200, 16, 0.12, P.navy); for (let i = 0; i < 9; i++) flower(x + Math.cos(i * 0.7) * 150, y + Math.sin(i * 0.7) * 120, 24, i); for (let i = 0; i < 12; i++) vine(x, y, x + Math.cos(i * 0.5236 + 0.2) * 205, y + Math.sin(i * 0.5236 + 0.2) * 165, 8, i % 2 ? P.gold : P.rust); flower(x + Math.sign(cx0 - x) * 74, y + Math.sign(cy0 - y) * 62, 40, 0, P.cream, P.rust); }
  const [cx, cy] = [W / 2, H / 2];
  for (const s of [-1, 1]) { lobed(cx + s * 432, cy, 58, 36, 8, 0.2, P.gold); lobed(cx + s * 432, cy, 48, 28, 8, 0.2, P.navy); }
  [[372, 252, 18, P.gold], [358, 240, 18, P.navy], [280, 184, 14, P.gold], [270, 176, 14, P.red], [170, 112, 10, P.cream], [162, 106, 10, P.deep]].forEach(([a, b, n, col]) => lobed(cx, cy, a, b, n, 0.1, col));
  for (let i = 0; i < 18; i++) flower(cx + Math.cos(i * 0.349) * 322, cy + Math.sin(i * 0.349) * 216, 25, i, i % 2 ? P.gold : P.cream, P.rust);
  for (let i = 0; i < 12; i++) flower(cx + Math.cos(i * 0.5236) * 218, cy + Math.sin(i * 0.5236) * 142, 23, i, P.gold, P.navy);
  for (let i = 0; i < 8; i++) vine(cx + Math.cos(i * 0.785) * 34, cy + Math.sin(i * 0.785) * 26, cx + Math.cos(i * 0.785) * 150, cy + Math.sin(i * 0.785) * 96, 9, P.gold);
  flower(cx, cy, 46, 0, P.gold, P.navy);
  g.restore();
  // Traffic wear, mottled dye and knot rows
  const n = noise('rugwear'), src = g.getImageData(0, 0, W, H).data, img = g.createImageData(W, H), d = img.data, out = canvas(W, H), og = out.getContext('2d', CPU), hd = og.createImageData(W, H);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    // Every knot is tied a little off, so drawn edges break up along the threads
    const jx = Math.min(W - 1, Math.max(0, x + Math.round((r() - 0.5) * 3.4))), jy = Math.min(H - 1, Math.max(0, y + Math.round((r() - 0.5) * 2.6))), s = (jy * W + jx) * 4;
    // Worn thin where feet go: the middle of the room and the approach to the desk
    const u = x / W, v = y / H, path = 0.24 * Math.exp(-(((u - 0.42) / 0.17) ** 2) - ((v - 0.52) / 0.2) ** 2) + 0.24 * Math.exp(-(((u - 0.7) / 0.12) ** 2) - ((v - 0.82) / 0.13) ** 2);
    const w = smooth(0.5, 0.8, n(u, v, 6, 4, 5) + path), rim = smooth(0.09, 0, Math.min(u * 1.5, v, (1 - u) * 1.5, 1 - v)) * smooth(0.35, 0.65, n(u, v, 12, 8, 3)), knot = 0.8 + 0.2 * Math.sin(y * 2.1) * Math.sin(x * 2.1), dye = 0.72 + n(u, v, 10, 7, 4) * 0.5;
    const grey = 62 + n(u, v, 200, 140, 1) * 30;
    const lum = (src[s] * 0.3 + src[s + 1] * 0.59 + src[s + 2] * 0.11) * dye, thread = 0.8 + r() * 0.4;
    for (let q = 0; q < 3; q++) d[i + q] = mix(mix(src[s + q] * dye, lum * [1.1, 0.98, 0.82][q], 0.16 + w * 0.4), grey * [1, 0.86, 0.68][q], w * 0.6) * (0.84 + knot * 0.18) * thread * (1 - rim * 0.5);
    d[i + 3] = 255;
    hd.data[i] = clamp(0.35 + knot * 0.35 - w * 0.25 + (n(u, v, 220, 150, 1) - 0.5) * 0.3) * 255; hd.data[i + 1] = 245; hd.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); og.putImageData(hd, 0, 0);
  return { map: tex(c, true), data: tex(out, false) };
}

// Oil painting: a tower on its hill, by starlight. uv 0..1
export function painting() {
  const W = 512, H = 900, c = canvas(W, H), g = c.getContext('2d', CPU), r = rng('painting');
  const sky = g.createLinearGradient(0, 0, 0, H * 0.72);
  sky.addColorStop(0, '#0d1530'); sky.addColorStop(0.55, '#24386a'); sky.addColorStop(1, '#8a6a48');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(350, 300, 10, 350, 300, 250);
  glow.addColorStop(0, 'rgba(226,212,160,.95)'); glow.addColorStop(0.13, 'rgba(214,196,140,.8)'); glow.addColorStop(0.16, 'rgba(180,164,116,.4)'); glow.addColorStop(1, 'rgba(120,110,80,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${20 + r() * 30},${26 + r() * 26},30,.16)`; g.beginPath(); g.ellipse(r() * W, 150 + r() * 360, 60 + r() * 130, 8 + r() * 22, 0, 0, 7); g.fill(); }
  g.fillStyle = '#12130f'; g.beginPath(); g.moveTo(0, 690); g.bezierCurveTo(130, 640, 160, 570, 256, 566); g.bezierCurveTo(360, 566, 400, 660, W, 700); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  // One tall tower with a lit window, and stars above
  g.fillStyle = '#0b0c14';
  g.fillRect(228, 340, 56, 250); g.fillRect(216, 326, 80, 20); for (let x = 216; x < 296; x += 16) g.fillRect(x, 314, 9, 14);
  g.beginPath(); g.moveTo(230, 316); g.quadraticCurveTo(256, 250, 282, 316); g.fill(); g.fillRect(254, 262, 3, 26);
  g.fillStyle = '#e0a04a'; for (const [x, y] of [[250, 372], [262, 440], [246, 500]]) { g.beginPath(); g.moveTo(x - 4, y + 16); g.lineTo(x - 4, y); g.lineTo(x, y - 7); g.lineTo(x + 4, y); g.lineTo(x + 4, y + 16); g.fill(); }
  g.fillStyle = '#e8d9a8'; for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(r() * W, r() * 420, r.range(0.6, 2.2), 0, 7); g.fill(); }
  // Winding path and bare trees
  g.fillStyle = 'rgba(150,130,88,.42)'; g.beginPath(); g.moveTo(248, 592); g.bezierCurveTo(210, 660, 330, 700, 250, 780); g.bezierCurveTo(200, 830, 180, 870, 170, H); g.lineTo(330, H); g.bezierCurveTo(330, 830, 370, 760, 330, 710); g.bezierCurveTo(290, 660, 250, 650, 262, 592); g.fill();
  const tree = (x, y, len, a, w) => { if (len < 7) return; const x1 = x + Math.cos(a) * len, y1 = y + Math.sin(a) * len; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.4) * len * 0.5, y + Math.sin(a + 0.4) * len * 0.5, x1, y1); g.stroke(); for (const s of [-1, 1]) tree(x1, y1, len * r.range(0.62, 0.8), a + s * r.range(0.25, 0.7), w * 0.66); };
  g.strokeStyle = '#090a08'; g.lineCap = 'round'; tree(66, 830, 120, -1.5, 15); tree(452, 850, 104, -1.7, 13);
  const vg = g.createRadialGradient(W / 2, H * 0.52, 150, W / 2, H * 0.52, 560);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,6,2,.86)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  // Yellowed varnish, canvas weave and a net of fine cracks
  const n = noise('craquelure'), img = age(c, 'varnish', 0.46, [66, 50, 20]).getContext('2d', CPU).getImageData(0, 0, W, H), d = img.data;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const u = x / W, v = y / H, crack = Math.max(smooth(0.03, 0, Math.abs(n(u, v, 17, 30, 2) - 0.5)), smooth(0.025, 0, Math.abs(n(u, v, 26, 41, 2) - 0.48))) * smooth(0.36, 0.56, n(u, v, 3, 5, 3));
    const k = (0.95 + 0.06 * Math.sin(x * 1.9) + 0.06 * Math.sin(y * 1.9)) * (1 - crack * 0.42);
    d[i] = d[i] * k * 1.08 + 5; d[i + 1] = d[i + 1] * k + 3; d[i + 2] = d[i + 2] * k * 0.74;
  }
  g.putImageData(img, 0, 0);
  return picture(c, () => 0.5, 0.9);
}

// Night outside the windows. uv 0..1 is arbitrary; mapped by metres
export function nightSky(trees) {
  const W = 512, H = 1024, c = canvas(W, H), g = c.getContext('2d', CPU), r = rng('sky');
  const s = g.createLinearGradient(0, 0, 0, H);
  s.addColorStop(0, '#6a8ab6'); s.addColorStop(0.3, '#7d9dca'); s.addColorStop(0.62, '#3f5a80'); s.addColorStop(1, '#1e2c44');
  g.fillStyle = s; g.fillRect(0, 0, W, H);
  // The moon stays behind cloud, high on the side the beams come from
  const glow = g.createRadialGradient(W * 0.42, H * 0.3, 0, W * 0.42, H * 0.3, H * 0.34);
  glow.addColorStop(0, 'rgba(214,230,250,.95)'); glow.addColorStop(0.35, 'rgba(169,194,228,.55)'); glow.addColorStop(1, 'rgba(110,140,185,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  const n = noise('clouds'), img = g.getImageData(0, 0, W, H);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const k = 0.6 + n(x / W, y / H, 3, 6, 5) * 0.8; for (let q = 0; q < 3; q++) img.data[i + q] *= k; }
  g.putImageData(img, 0, 0);
  if (!trees) return tex(c, true);
  // Snowbound grounds: far peaks, rolling drifts, fir trees and bare branches rimed with white
  const roll = (y, amp, seed, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, y + Math.sin(x * 0.011 + seed) * amp + Math.sin(x * 0.031 + seed * 3) * amp * 0.35); g.lineTo(W, H); g.fill(); };
  roll(H * 0.6, 16, 1, '#38506f');
  // Peaks seen from high in the tower
  for (const [x, y, w] of [[60, 0.5, 190], [210, 0.45, 230], [360, 0.49, 200], [480, 0.46, 210]]) {
    g.fillStyle = '#31476a'; g.beginPath(); g.moveTo(x - w, H * 0.68); g.lineTo(x, H * y); g.lineTo(x + w, H * 0.68); g.fill();
    g.fillStyle = 'rgba(196,214,240,.7)'; g.beginPath(); g.moveTo(x, H * y); g.lineTo(x + w * 0.34, H * (y + 0.075)); g.lineTo(x + w * 0.16, H * (y + 0.06)); g.lineTo(x + w * 0.1, H * (y + 0.1)); g.lineTo(x - w * 0.06, H * (y + 0.05)); g.lineTo(x - w * 0.2, H * (y + 0.06)); g.fill();
  }
  roll(H * 0.66, 20, 2.4, '#5d7898');
  const fir = (x, y, h) => { for (let q = 0; q < 5; q++) { const w = h * 0.34 * (1 - q * 0.17), t = y - h * 0.19 * q; g.fillStyle = '#1c2b3c'; g.beginPath(); g.moveTo(x - w, t); g.lineTo(x, t - h * 0.36); g.lineTo(x + w, t); g.fill(); g.fillStyle = 'rgba(205,220,240,.75)'; g.beginPath(); g.moveTo(x - w * 0.62, t - h * 0.11); g.lineTo(x, t - h * 0.36); g.lineTo(x + w * 0.45, t - h * 0.17); g.lineTo(x, t - h * 0.21); g.fill(); } };
  for (let i = 0; i < 15; i++) fir(r.range(-10, W + 10), H * r.range(0.69, 0.74), r.range(60, 120));
  roll(H * 0.75, 18, 4, '#8fabcd');
  for (let i = 0; i < 6; i++) fir([20, 96, 180, 372, 440, 500][i], H * r.range(0.82, 0.88), r.range(150, 230));
  roll(H * 0.87, 14, 5.5, '#c3d5ec');
  const tree = (x, y, len, a, w) => { if (len < 9) return; const x1 = x + Math.cos(a) * len, y1 = y + Math.sin(a) * len; g.strokeStyle = '#141d29'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke(); g.strokeStyle = 'rgba(222,234,250,.8)'; g.lineWidth = Math.max(1, w * 0.34); g.beginPath(); g.moveTo(x, y - w * 0.36); g.lineTo(x1, y1 - w * 0.3); g.stroke(); for (const q of [-1, 1]) tree(x1, y1, len * r.range(0.64, 0.82), a + q * r.range(0.2, 0.65), w * 0.68); };
  g.lineCap = 'round'; tree(110, H, 185, -1.45, 21);
  return tex(c, true);
}
