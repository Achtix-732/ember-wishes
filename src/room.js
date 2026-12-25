// Room shell: floor, walls, wainscot, mouldings, pilasters, ceiling, gothic windows.
import * as THREE from 'three';
import { Kit, V, cbox, extr, lathe, grid, ball, cyl, tube, poly, rect, archPts, archTop, uvXY, withHoles, notch, circlePts, shift } from './kit.js';

export const ROOM = { xl: -5, xr: 5, zb: -4, zf: 7.2, h: 5.2 };
export const WINDOW = { w: 1.3, spring: 1.95, sill: 1.45, z: [-2.5, 1.3], depth: 0.42 };
const DADO = 1.22;
export const DOME = { a: 5, b: 5.6, z: 1.6, h: 3.1, top: 8.3 };
export const RIBS = 16;

const BASEBOARD = [[0, 0], [0.05, 0], [0.05, 0.15], [0.036, 0.17], [0.036, 0.19], [0.018, 0.215], [0, 0.22]];
const CHAIR_RAIL = [[0, 0], [0.03, 0.01], [0.034, 0.035], [0.06, 0.05], [0.064, 0.075], [0.05, 0.09], [0, 0.095]];
const CROWN = [[0, 0], [0.03, 0], [0.035, 0.05], [0.07, 0.08], [0.09, 0.15], [0.17, 0.23], [0.2, 0.235], [0.2, 0.28], [0.24, 0.3], [0.24, 0.34], [0, 0.34]];

// Moulding along a wall's local x from x0 to x1
// The crown moulding carried round a block that stands `d` out from the wall, mitred at its corners
export function crownRound(k, mat, y, half, d) {
  const face = (a, b, c, e, out) => {
    const g = new THREE.BufferGeometry(), n = b.clone().sub(a).cross(c.clone().sub(a)), q = n.dot(out) >= 0 ? [a, b, c, a, c, e] : [a, c, b, a, e, c];
    g.setAttribute('position', new THREE.Float32BufferAttribute(q.flatMap((p) => p.toArray()), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(q.flatMap((p) => [p.y + p.z * 0.3, p.x + p.z]), 2));
    g.setIndex([0, 1, 2, 3, 4, 5]); g.computeVertexNormals();
    k.add(g, mat);
  };
  for (let i = 0; i < CROWN.length - 1; i++) {
    const [o0, u0] = CROWN[i], [o1, u1] = CROWN[i + 1], up = o0 - o1, out = u1 - u0;
    if (!up && !out) continue;
    const at = (s, o, u) => V(s * (half + o), y + u, d + o);
    face(at(-1, o0, u0), at(1, o0, u0), at(1, o1, u1), at(-1, o1, u1), V(0, up, out));
    for (const s of [-1, 1]) face(V(s * (half + o0), y + u0, 0), at(s, o0, u0), at(s, o1, u1), V(s * (half + o1), y + u1, 0), V(s * out, up, 0));
  }
}
function run(k, mat, profile, y, x0, x1) {
  const g = extr(poly(profile.map(([o, u]) => [o, u])), x1 - x0, 0);
  k.add(g, mat, [x1, y, 0], [0, -Math.PI / 2, 0]);
}

// Split [x0, x1] around the gaps
function spans(x0, x1, gaps) {
  const out = [];
  let x = x0;
  for (const [a, b] of [...gaps].sort((p, q) => p[0] - q[0])) {
    if (a > x) out.push([x, a]);
    x = Math.max(x, b);
  }
  if (x < x1) out.push([x, x1]);
  return out;
}

function wainscot(k, x0, x1) {
  const n = Math.max(1, Math.round((x1 - x0) / 0.62)), w = (x1 - x0) / n;
  k.add(cbox(x1 - x0, DADO, 0.02, 0.001), 'panel', [(x0 + x1) / 2, DADO / 2, 0.01]);
  k.add(cbox(x1 - x0, 0.1, 0.018, 0.004), 'panel', [(x0 + x1) / 2, 0.27, 0.029]);
  k.add(cbox(x1 - x0, 0.1, 0.018, 0.004), 'panel', [(x0 + x1) / 2, DADO - 0.05, 0.029]);
  for (let i = 0; i <= n; i++) {
    const x = Math.min(Math.max(x0 + i * w, x0 + 0.045), x1 - 0.045);
    k.add(cbox(0.09, DADO - 0.42, 0.018, 0.004), 'panel', [x, 0.72, 0.029]);
  }
  for (let i = 0; i < n; i++) {
    // Raised pointed-arch panel, the room's recurring motif
    const pw = w - 0.2, spring = 0.76 - pw * 0.62;
    if (pw < 0.12) continue;
    k.add(extr(poly(archPts(pw, spring, 0.7, 8)), 0.03, 0.012), 'panel', [x0 + (i + 0.5) * w, 0.36, 0.014]);
  }
}

function pilaster(k, x) {
  k.add(cbox(0.36, 0.34, 0.15, 0.012), 'wood', [x, 0.17, 0.075]);
  k.add(cbox(0.32, 0.07, 0.13, 0.02), 'wood', [x, 0.375, 0.065]);
  k.add(cbox(0.25, 3.9, 0.075, 0.008), 'wood', [x, 2.35, 0.0375]);
  for (const dx of [-0.078, 0, 0.078]) k.add(cbox(0.044, 3.5, 0.03, 0.014), 'wood', [x + dx, 2.33, 0.083]);
  k.add(cbox(0.3, 0.05, 0.12, 0.016), 'wood', [x, 4.27, 0.06]);
  // Carved bracket capital
  const s = poly([[0, 0], [0.09, 0.02], [0.1, 0.1], [0.14, 0.2], [0.22, 0.3], [0.24, 0.42], [0, 0.42]]);
  k.add(extr(s, 0.24, 0.01), 'wood', [x + 0.12, 4.29, 0], [0, -Math.PI / 2, 0]);
  k.add(lathe([[0, -0.1], [0.02, -0.08], [0.035, -0.04], [0.022, 0], [0.04, 0.02], [0, 0.04]], 12), 'wood', [x, 4.27, 0.14]);
  k.add(cbox(0.36, 0.08, 0.27, 0.014), 'wood', [x, 4.75, 0.135]);
}

function bar(k, x0, y0, x1, y1, t, d, z) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  k.add(cbox(t, len, d, t * 0.25), 'lead', [(x0 + x1) / 2, (y0 + y1) / 2, z], [0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2]);
}
function arcRing(w, spring, k, t, base = 0) {
  const inner = archPts(w - 2 * t, spring, (k * w - t) / (w - 2 * t), 12, base === 0 ? t : base);
  return withHoles(archPts(w, spring, k, 12), inner);
}

function gothicWindow(k, x) {
  const { w, spring, sill, depth } = WINDOW;
  const apex = archTop(0, w, spring);
  k.at([x, sill, 0], [0, 0, 0], () => {
    // Moulded stone surround on the room side
    const o = w + 0.3, i = w;
    k.add(extr(notch(archPts(o, spring, (w + 0.15) / o), archPts(i, spring, 1)), 0.09, 0.014), 'stone', [0, 0, 0]);
    k.add(extr(notch(archPts(w + 0.42, spring, (w + 0.21) / (w + 0.42)), archPts(w + 0.24, spring, (w + 0.12) / (w + 0.24))), 0.13, 0.016), 'stone', [0, 0, 0]);
    k.add(lathe([[0, 0], [0.035, 0.02], [0.055, 0.07], [0.03, 0.11], [0.05, 0.14], [0.03, 0.2], [0, 0.3]], 14), 'stone', [0, apex + 0.17, 0.07]);
    // The reveal is dressed in the same stone, right through the wall
    k.add(extr(withHoles(archPts(w + 0.05, spring, (w + 0.025) / (w + 0.05), 12, -0.025), archPts(w - 0.008, spring, 1, 12, 0.004)), depth - 0.004, 0), 'stone', [0, 0, -depth + 0.002]);
    // Sill on two brackets
    k.add(cbox(w + 0.56, 0.09, 0.3, 0.014), 'stone', [0, -0.045, 0.12]);
    for (const s of [-1, 1]) {
      k.add(extr(poly([[0, 0], [0.05, 0.01], [0.1, 0.06], [0.2, 0.13], [0, 0.13]]), 0.1, 0.008), 'stone', [s * 0.55 + 0.05, -0.22, 0], [0, -Math.PI / 2, 0]);
    }
    // Tracery
    k.add(extr(arcRing(w, spring, 1, 0.05), 0.07, 0.01), 'lead', [0, 0, -0.22]);
    const half = w / 2 - 0.05, zc = -0.185;
    bar(k, 0, 0.03, 0, spring + 0.28, 0.05, 0.07, zc);
    for (const s of [-1, 1]) {
      const cx = s * half / 2;
      k.add(extr(notch(shift(archPts(half + 0.02, spring - 0.2, 0.9), cx, 0), shift(archPts(half - 0.05, spring - 0.2, 0.9), cx, 0)), 0.055, 0.008), 'lead', [0, 0, -0.215]);
      for (let j = 1; j < 5; j++) bar(k, s * 0.02, j * 0.37, s * half, j * 0.37, 0.016, 0.022, zc);
      bar(k, cx, 0.03, cx, spring + 0.2, 0.016, 0.022, zc);
    }
    const cy = spring + 0.56;
    k.add(extr(withHoles(circlePts(0, cy, 0.24, 36), ...[0, 1, 2, 3].map((q) => circlePts(Math.cos(q * 1.5708 + 0.7854) * 0.098, cy + Math.sin(q * 1.5708 + 0.7854) * 0.098, 0.082, 18))), 0.06, 0.008), 'lead', [0, 0, -0.217]);
    bar(k, 0, cy + 0.23, 0, apex - 0.03, 0.03, 0.05, zc);
    k.add(extr(poly(archPts(w - 0.02, spring, 1)), 0.006, 0), 'glass', [0, 0, -0.19]);
    k.add(new THREE.PlaneGeometry(3.7, 5), 'sky', [0, 1.4, -depth - 0.9]);
    // Pole and drapes
    const ry = apex + 0.12, rz = 0.37; // far enough out for the cloth to fall clear of the sill
    k.add(cyl(0.02, 0.02, w + 0.8, 12), 'brass', [0, ry, rz], [0, 0, Math.PI / 2]);
    for (const s of [-1, 1]) {
      k.add(lathe([[0.02, 0], [0.045, 0.02], [0.03, 0.05], [0.05, 0.09], [0, 0.2]], 14), 'brass', [s * (w / 2 + 0.4), ry, rz], [0, 0, -s * Math.PI / 2]);
      k.add(cbox(0.03, 0.05, rz, 0.006), 'brass', [s * (w / 2 + 0.37), ry, rz / 2]);
      const top = ry - 0.02, floorY = -sill + 0.012, tie = 0.24;
      const outer = s * (w / 2 + 0.36);
      k.add(grid((u, v) => {
        const y = top + (floorY - top) * v;
        const pinch = Math.exp(-(((y - tie) / 0.42) ** 2));
        const open = 0.36 * (1 - 0.55 * pinch);
        const pool = Math.max(0, (v - 0.965) / 0.035);
        const xx = outer - s * u * open;
        const zz = rz - 0.03 + Math.sin(u * 31.4 + v * 0.8) * (0.04 - 0.018 * pinch) + 0.012 * Math.sin(v * 9 + u * 4) + pool * pool * 0.045;
        return V(xx, y, zz);
      }, 60, 40, [0.9, 4.4]), 'drape');
      // A band right round the gathered cloth, held to the wall by a hook
      const mid = outer - s * 0.081;
      k.add(tube(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return [mid + Math.cos(a) * 0.093, tie + Math.cos(a) * s * 0.012, rz - 0.03 + Math.sin(a) * 0.05]; }), 0.014, 48, 8, true), 'brass');
      k.add(tube([[mid, tie, rz - 0.08], [mid, tie + 0.01, 0.18], [mid, tie + 0.025, 0.0]], 0.009, 14, 8), 'brass'); // straight back to a hook behind the cloth
      k.add(ball(0.03, 12), 'brass', [mid, tie + 0.025, 0.012], undefined, [1, 1, 0.5]);
    }
  });
}

// The dome springs from the four walls as a rectangle and closes as an ellipse.
// `th` runs round it, `t` 0..1 climbs from the cornice to the crown; `inset` pulls the point into the room
export function domeAt(th, t, inset = 0) {
  const { a, b, z, h } = DOME, c = Math.cos(th), s = Math.sin(th), m = Math.max(Math.abs(c), Math.abs(s));
  const w = THREE.MathUtils.smoothstep(t, 0, 0.6), k = ((1 - w) / m + w) * Math.cos((t * Math.PI) / 2), q = 1 - inset / 5;
  return V(a * c * k * q, ROOM.h + h * Math.sin((t * Math.PI) / 2) * q, z + b * s * k * q);
}
// First point of a ray that lands on the dome, as [th, t]
export function domeHit(o, d) {
  for (let s = 0; s < 16; s += 0.02) {
    const x = (o.x + d.x * s) / DOME.a, z = (o.z + d.z * s - DOME.z) / DOME.b, up = (o.y + d.y * s - ROOM.h) / DOME.h;
    if (up <= 0.01) continue;
    const th = Math.atan2(z, x), t = (Math.asin(Math.min(1, up)) * 2) / Math.PI, p = domeAt(th, t);
    if (Math.hypot(x, z) >= Math.hypot(p.x / DOME.a, (p.z - DOME.z) / DOME.b)) return [th, t];
  }
  return null;
}
// Height of a two-centred arch, 1 at the point and 0 at the springing
export const pointed = (s) => Math.sqrt(Math.max(0, 1 - ((s + 0.35) / 1.35) ** 2)) / Math.sqrt(1 - (0.35 / 1.35) ** 2);
// Everything raised on the dome that a star must keep clear of
export const tracery = () => Array.from({ length: RIBS }, (_, i) => (i / RIBS) * Math.PI * 2).flatMap((th) => [
  ...Array.from({ length: 24 }, (_, j) => domeAt(th, j / 24)),
  ...[[0.02, 0.37, 0], [0.02, 0.3, 0.12]].flatMap(([t0, t1, m]) => Array.from({ length: 41 }, (_, j) => domeAt(th + (m + (j / 40) * (1 - 2 * m)) * ((Math.PI * 2) / RIBS), t0 + (t1 - t0) * pointed(Math.abs(j / 20 - 1))))),
  ...Array.from({ length: 12 }, (_, j) => domeAt(th + (j / 12) * ((Math.PI * 2) / RIBS), 0.4)),
]);
function buildDome(k) {
  const TAU = Math.PI * 2, loop = (t, inset, r, mat, n = 128) => k.add(tube(Array.from({ length: n }, (_, i) => domeAt((i / n) * TAU, t, inset).toArray()), r, 256, 8, true), mat);
  k.add(grid((u, v) => domeAt(u * TAU, v * 0.985), 128, 40, [30, 8]), 'dome');
  for (let i = 0; i < RIBS; i++) {
    const th = (i / RIBS) * TAU, path = (inset, dt = 0) => Array.from({ length: 22 }, (_, j) => domeAt(th + dt * (1 - j / 26), 0.004 + (j / 21) * 0.92, inset).toArray());
    k.add(tube(path(0.03), 0.085, 48, 10), 'wood');
    k.add(tube(path(0.13), 0.026, 48, 8), 'brass');
    // Pointed tracery between each pair of ribs
    for (const [t0, t1, r] of [[0.02, 0.37, 0.034], [0.02, 0.3, 0.016]]) {
      const m = r < 0.02 ? 0.12 : 0.0, arc = (u) => domeAt(th + (m + u * (1 - 2 * m)) * (TAU / RIBS), t0 + (t1 - t0) * pointed(Math.abs(2 * u - 1)), 0.03).toArray();
      k.add(tube(Array.from({ length: 11 }, (_, j) => arc(j / 20)), r, 20, 7), r < 0.02 ? 'brass' : 'wood');
      k.add(tube(Array.from({ length: 11 }, (_, j) => arc(0.5 + j / 20)), r, 20, 7), r < 0.02 ? 'brass' : 'wood');
    }
    for (const [t, r] of [[0.37, 0.05], [0.3, 0.026]]) k.add(ball(r, 12), 'brass', domeAt(th + Math.PI / RIBS, t, 0.03).toArray()); // keystones close the arches
    const boss = domeAt(th, 0.4, 0.13);
    k.add(ball(0.075, 14), 'brass', boss.toArray());
  }
  loop(0.4, 0.06, 0.05, 'wood'); loop(0.4, 0.1, 0.02, 'brass'); loop(0.72, 0.05, 0.04, 'wood'); loop(0.72, 0.09, 0.018, 'brass');
  // Crown boss with a turned pendant
  const top = ROOM.h + DOME.h;
  k.add(lathe([[0, -0.62], [0.03, -0.6], [0.05, -0.55], [0.025, -0.5], [0.09, -0.42], [0.12, -0.34], [0.07, -0.27], [0.2, -0.2], [0.62, -0.16], [0.72, -0.1], [0.74, 0.02], [0, 0.02]], 36), 'brass', [0, top, DOME.z]);
}

export function buildRoom() {
  const { xl, xr, zb, zf, h } = ROOM;
  const k = new Kit('room');
  // Floorboards, top at y = 0
  const bw = 0.17;
  for (let x = xl, row = 0; x < xr - 0.001; x += bw, row++) {
    let z = zb - k.r.range(0, 1.8);
    while (z < zf) {
      const len = k.r.range(1.5, 2.9), a = Math.max(z, zb), b = Math.min(z + len, zf);
      if (b - a > 0.05) k.add(cbox(bw, 0.03, b - a, 0.0045), 'floor', [x + bw / 2, -0.015, (a + b) / 2]);
      z += len;
    }
  }
  k.add(cbox(xr - xl, 0.02, zf - zb, 0.001), 'floor', [0, -0.045, (zf + zb) / 2]);

  // Each wall in its own frame: x along the wall, z into the room
  const { w, spring, sill, z: wz, depth } = WINDOW;
  const walls = [
    // gaps: [from, to] kept clear at floor level; high: kept clear at the ceiling
    { p: [0, 0, zb], ry: 0, x0: xl, x1: xr, gaps: [[-3.79, -1.31], [-0.81, 0.61], [0.71, 3.79]], high: [[-3.5, -1.6], [0.65, 3.85]], pil: [-4.7, 4.25], holes: [] },
    { p: [xl, 0, 0], ry: Math.PI / 2, x0: -zf, x1: -zb, gaps: [], high: [], pil: [3.77, 0.6, -2.9, -5.2], holes: wz.map((z) => -z) },
    { p: [xr, 0, 0], ry: -Math.PI / 2, x0: zb, x1: zf, gaps: [], high: [], pil: [-1, 2.5, 5.5], holes: [] },
    { p: [0, 0, zf], ry: Math.PI, x0: -xr, x1: -xl, gaps: [], high: [], pil: [-3.5, 0, 3.5], holes: [] },
  ];
  for (const s of walls) {
    k.at(s.p, [0, s.ry, 0], () => {
      const outer = [[s.x0 - depth, 0], [s.x1 + depth, 0], [s.x1 + depth, h], [s.x0 - depth, h]];
      k.add(uvXY(extr(withHoles(outer, ...s.holes.map((x) => shift(archPts(w, spring, 1), x, sill))), depth, 0)), 'wallpaper', [0, 0, -depth]);
      for (const [a, b] of spans(s.x0, s.x1, s.gaps)) {
        wainscot(k, a, b);
        run(k, 'panel', BASEBOARD, 0, a, b);
        run(k, 'panel', CHAIR_RAIL, DADO, a, b);
      }
      for (const [a, b] of spans(s.x0, s.x1, s.high)) run(k, 'wood', CROWN, h - 0.34, a, b);
      s.pil.forEach((x) => pilaster(k, x));
      s.holes.forEach((x) => gothicWindow(k, x));
    });
  }
  buildDome(k);
  return k.build();
}

// Rug: chamfered body, relief borders, a couple of soft folds clear of the furniture, solid fringe bands
export const RUG_TOP = 0.0146;
export function buildRug() {
  const k = new Kit('rug');
  const [w, d] = [5.9, 3.7];
  k.add(cbox(w, 0.013, d, 0.005), 'rugEdge', [0, 0.0065, 0]);
  const fold = (x, z, x0, z0, a, len, wide, h) => {
    const dx = x - x0, dz = z - z0, u = dx * Math.cos(a) + dz * Math.sin(a), v = -dx * Math.sin(a) + dz * Math.cos(a);
    return h * Math.exp(-((v / wide) ** 2)) * Math.exp(-((u / len) ** 4));
  };
  const top = grid((u, v) => {
    const x = (u - 0.5) * (w - 0.016), z = (0.5 - v) * (d - 0.016);
    const rim = Math.min(1, Math.min(w / 2 - Math.abs(x), d / 2 - Math.abs(z)) / 0.12);
    return V(x, RUG_TOP + rim * (fold(x, z, -1.75, 0.55, 0.5, 0.62, 0.085, 0.011) + fold(x, z, -1.45, 0.95, 0.62, 0.42, 0.06, 0.007)), z);
  }, 220, 150);
  k.add(top, 'rug');
  // Rolled hem: a flat-bottomed half-round bead sitting on the floor, the same on all four sides, plus two inner cords
  const bead = (r, rise) => poly([[-r, 0], ...Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1 - i / 10); return [Math.cos(a) * r, 0.001 + Math.sin(a) * rise]; }), [r, 0]]);
  for (const [inset, r, y, rise] of [[0, 0.02, 0, 0.0165], [0.27, 0.013, RUG_TOP - 0.003, 0.006], [0.33, 0.013, RUG_TOP - 0.003, 0.006]]) {
    const [a, b] = [w - inset * 2, d - inset * 2];
    for (const s of [-1, 1]) {
      k.add(extr(bead(r, rise), a, 0), 'rugEdge', [-a / 2, y, (s * b) / 2], [0, Math.PI / 2, 0]);
      k.add(extr(bead(r, rise), b, 0), 'rugEdge', [(s * a) / 2, y, -b / 2]);
      for (const t of [-1, 1]) k.add(lathe(bead(r, rise).getPoints().filter((p) => p.x > -1e-6).map((p) => [Math.max(0, p.x), p.y]).sort((p, q) => p[1] - q[1] || q[0] - p[0]), 16), 'rugEdge', [(s * a) / 2, y, (t * b) / 2]);
    }
  }
  // Fringe: fine tapering strands gathered under small knots
  const n = 150, pitch = (d - 0.05) / n;
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const z = -d / 2 + 0.025 + (i + 0.5) * pitch, len = k.r.range(0.06, 0.082);
    k.add(cyl(0.0034, 0.0062, len, 6), 'fringe', [s * (w / 2 + 0.017 + len / 2), 0.0062, z], [0, k.r.range(-0.17, 0.17), -s * Math.PI / 2]);
    if (i % 3 === 1) k.add(ball(0.007, 8), 'fringe', [s * (w / 2 + 0.024), 0.0055, z], undefined, [1.1, 0.75, 1]);
  }
  return k.build();
}
