// Things that belong to this tower alone: the stargazer's instruments, the night clock, the jar and its letters, candles and stars.
import * as THREE from 'three';
import { Kit, V, rng, cbox, extr, lathe, barley, grid, ball, cyl, torus, tube, poly, archPts, withHoles, notch, circlePts } from './kit.js';
import { ROOM, DOME, domeAt, domeHit, tracery } from './room.js';
import { soak } from './props.js';

const TAU = Math.PI * 2, flat = -Math.PI / 2;
export const starPts = (r, n = 8, inner = 0.36) => Array.from({ length: n * 2 }, (_, i) => {
  const a = (i / (n * 2)) * TAU + Math.PI / 2, long = n === 8 && i % 4 === 2 ? 0.62 : 1; // eight points, every other one shorter
  return [Math.cos(a) * r * (i % 2 ? inner : long), Math.sin(a) * r * (i % 2 ? inner : long)];
});

/* ---------- instruments ---------- */
export function buildTelescope() {
  const k = new Kit('telescope'), hub = 1.18;
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a), len = Math.hypot(hub - 0.02, 0.5);
    k.at([c * 0.31, hub / 2, s * 0.31], [0, -a, 0], () => {
      k.add(barley(0.024, len * 0.62, 5), 'woodDark', [0.155, -0.43, 0], [0, 0, 0.4]);
      k.add(lathe([[0, 0], [0.026, 0], [0.03, 0.05], [0.019, 0.1], [0.025, len * 0.4], [0, len * 0.4]], 14), 'woodDark', [-0.09, 0.17, 0], [0, 0, 0.4]);
      k.add(lathe([[0, 0], [0.03, 0], [0.034, 0.012], [0.02, 0.03], [0.026, 0.05], [0, 0.17]], 14), 'brass', [0.205, -hub / 2, 0], [0, 0, 0.12]);
    });
    k.add(cyl(0.007, 0.007, 0.36, 8), 'brass', [c * 0.17, 0.52, s * 0.17], [0, -a, Math.PI / 2]);
  }
  k.add(ball(0.035, 14), 'brass', [0, 0.52, 0]);
  k.add(lathe([[0, 0], [0.1, 0], [0.115, 0.02], [0.115, 0.05], [0.06, 0.07], [0.035, 0.1], [0.045, 0.16], [0.03, 0.2], [0, 0.2]], 24), 'brass', [0, hub - 0.05, 0]);
  k.at([0, hub + 0.23, 0], [-0.5, 0, 0], () => {
    for (const s of [-1, 1]) k.add(extr(poly([[-0.05, -0.12], [0.05, -0.12], [0.035, 0.03], [-0.035, 0.03]]), 0.014, 0.004), 'brass', [s * 0.085 - 0.007, 0, 0], [0, Math.PI / 2, 0]);
    k.add(cyl(0.014, 0.014, 0.2, 12), 'brass', [0, 0, 0], [0, 0, Math.PI / 2]);
    // Three drawn tubes, leather on the widest
    k.add(lathe([[0.05, -0.12], [0.073, -0.12], [0.073, 0.62], [0.05, 0.62]], 30), 'leatherBlue', [0, 0, 0], [Math.PI / 2, 0, 0]);
    k.add(lathe([[0, -0.4], [0.05, -0.4], [0.05, -0.12], [0, -0.12]], 28), 'brass', [0, 0, 0], [Math.PI / 2, 0, 0]);
    k.add(lathe([[0, -0.66], [0.024, -0.66], [0.036, -0.64], [0.036, -0.6], [0.034, -0.58], [0.034, -0.4], [0, -0.4]], 26), 'brass', [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (const [z, r] of [[-0.12, 0.08], [0.2, 0.079], [0.62, 0.088], [0.66, 0.086], [-0.4, 0.056]]) k.add(torus(r - 0.004, 0.0085, 32), 'brass', [0, 0, z]);
    k.add(lathe([[0.076, 0.6], [0.088, 0.62], [0.088, 0.74], [0.08, 0.74], [0.07, 0.66]], 30), 'brass', [0, 0, 0], [Math.PI / 2, 0, 0]);
    k.add(lathe([[0, 0.68], [0.05, 0.676], [0.079, 0.665]], 26), 'ink', [0, 0, 0], [Math.PI / 2, 0, 0]);
    k.add(cyl(0.012, 0.012, 0.26, 12), 'brass', [0.05, 0.085, -0.2], [Math.PI / 2, 0, 0]);
  });
  return k.build();
}

// Rings of the sky around a small sun
export function buildArmillary() {
  const k = new Kit('armillary'), y = 1.18, R = 0.36;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.785;
    k.add(tube([[0.05, 0.3, 0], [0.13, 0.2, 0], [0.22, 0.13, 0], [0.29, 0.045, 0], [0.33, 0.03, 0]].map(([x, v]) => [Math.cos(a) * x, v, Math.sin(a) * x]), 0.026, 24, 10), 'woodDark');
    k.add(ball(0.03, 12), 'brass', [Math.cos(a) * 0.335, 0.03, Math.sin(a) * 0.335]);
  }
  k.add(lathe([[0, 0.18], [0.03, 0.19], [0.06, 0.24], [0.07, 0.3], [0.045, 0.34], [0.03, 0.4], [0.05, 0.47], [0.055, 0.52], [0.028, 0.58], [0.024, 0.66], [0.06, 0.69], [0.06, 0.71], [0, 0.71]], 24), 'woodDark');
  k.add(lathe([[0, 0], [0.02, 0], [0.024, 0.02], [0.014, 0.05], [0.014, 0.1], [0, 0.1]], 16), 'brass', [0, 0.7, 0]);
  k.add(torus(R + 0.02, 0.013, 64, Math.PI), 'brass', [0, y, 0], [0, 0, Math.PI]);
  const band = (r, w, rot) => k.add(lathe([[r, -w / 2], [r + 0.008, -w / 2], [r + 0.008, w / 2], [r, w / 2], [r, -w / 2]], 72), 'brass', [0, y, 0], rot);
  band(R + 0.03, 0.05, [0, 0, 0]); band(R - 0.025, 0.022, [Math.PI / 2, 0, 0]); band(R - 0.04, 0.02, [Math.PI / 2, 0, Math.PI / 2]);
  band(R - 0.055, 0.05, [0.41, 0, 0.1]); band(R - 0.075, 0.018, [0.0, 0, 0.41]);
  k.add(cyl(0.006, 0.006, R * 2, 8), 'brass', [0, y, 0], [0, 0, 0.41]);
  k.add(ball(0.062, 24), 'gold', [0, y, 0]);
  for (let i = 0; i < 12; i++) k.add(lathe([[0.012, 0], [0, 0.05]], 6), 'gold', [Math.cos(i * TAU / 12) * 0.058, y + Math.sin(i * TAU / 12) * 0.058, 0], [0, 0, (i / 12) * TAU - Math.PI / 2]);
  k.add(ball(0.026, 16), 'ivory', [0.17, y + 0.06, 0.06]); k.add(ball(0.02, 16), 'brass', [-0.12, y - 0.05, 0.13]);
  return k.build();
}

// Standing clock whose great dial counts twelve nights
export function buildClock() {
  const k = new Kit('clock');
  k.add(cbox(1.22, 0.14, 0.46, 0.018), 'wood', [0, 0.07, 0.23]);
  k.add(cbox(1.12, 0.72, 0.4, 0.01), 'wood', [0, 0.5, 0.2]);
  k.add(cbox(1.2, 0.06, 0.46, 0.018), 'wood', [0, 0.89, 0.23]);
  for (const x of [-0.34, 0, 0.34]) k.add(extr(poly(archPts(0.26, 0.32, 0.85, 10)), 0.03, 0.012), 'wood', [x, 0.2, 0.39]);
  // Case with a pointed opening for the pendulum
  k.add(extr(notch([0.86, 1.36], archPts(0.5, 0.78, 0.9, 14, 0.12)), 0.05, 0.01), 'wood', [0, 0.92, 0.29]);
  k.add(cbox(0.86, 0.13, 0.05, 0.008), 'wood', [0, 0.985, 0.315]);
  for (const s of [-1, 1]) k.add(cbox(0.05, 1.36, 0.3, 0.006), 'wood', [s * 0.405, 1.6, 0.15]);
  k.add(cbox(0.8, 1.36, 0.03, 0.004), 'woodDark', [0, 1.6, 0.03]);
  k.add(cyl(0.007, 0.007, 0.92, 8), 'brass', [0, 1.68, 0.17]);
  k.add(lathe([[0, -0.02], [0.09, -0.012], [0.1, 0], [0.09, 0.012], [0, 0.02]], 32), 'brass', [0, 1.23, 0.17], [Math.PI / 2, 0, 0]);
  for (const s of [-1, 1]) {
    k.add(cyl(0.004, 0.004, 0.8, 6), 'brass', [s * 0.15, 1.8, 0.14]);
    k.add(lathe([[0, 0], [0.035, 0.01], [0.035, 0.18], [0, 0.2]], 16), 'brass', [s * 0.15, s > 0 ? 1.32 : 1.22, 0.14]);
    k.add(barley(0.034, 1.16, 5), 'wood', [s * 0.47, 0.98, 0.3]);
    k.add(cbox(0.1, 0.07, 0.1, 0.012), 'wood', [s * 0.47, 0.955, 0.3]); k.add(cbox(0.1, 0.12, 0.1, 0.012), 'wood', [s * 0.47, 2.2, 0.3]);
  }
  k.add(cbox(1.16, 0.08, 0.42, 0.018), 'wood', [0, 2.29, 0.21]);
  // Head: a gable over the dial, crockets and a finial
  k.add(extr(poly(archPts(1.12, 0.72, 0.98, 18)), 0.3, 0.012), 'wood', [0, 2.33, 0]);
  k.add(extr(withHoles(archPts(1.2, 0.72, 0.98, 18), archPts(1.04, 0.72, 0.98, 18, 0.05)), 0.06, 0.014), 'wood', [0, 2.33, 0.29]);
  k.at([0, 2.92, 0.31], [0, 0, 0], () => {
    k.add(cyl(0.47, 0.47, 0.03, 64), 'dialFace', [0, 0, 0], [Math.PI / 2, 0, 0]);
    k.add(torus(0.47, 0.026, 72), 'brass', [0, 0, 0.016]); k.add(torus(0.33, 0.009, 64), 'brass', [0, 0, 0.02]); k.add(torus(0.15, 0.008, 48), 'brass', [0, 0, 0.02]);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      k.add(extr(poly(starPts(0.052, 4, 0.4)), 0.014, 0.004), 'gold', [Math.sin(a) * 0.4, Math.cos(a) * 0.4, 0.014], [0, 0, -a]);
      k.add(cbox(0.007, 0.13, 0.008, 0.002), 'brass', [Math.sin(a + 0.262) * 0.24, Math.cos(a + 0.262) * 0.24, 0.018], [0, 0, -a - 0.262]);
    }
    k.add(extr(poly([[-0.012, -0.08], [0.012, -0.08], [0.006, 0.24], [0.022, 0.26], [0, 0.34], [-0.022, 0.26], [-0.006, 0.24]]), 0.008, 0.002), 'gold', [0, 0, 0.034], [0, 0, 0.32]);
    k.add(extr(poly([[-0.014, -0.06], [0.014, -0.06], [0.008, 0.15], [0.03, 0.17], [0, 0.23], [-0.03, 0.17], [-0.008, 0.15]]), 0.008, 0.002), 'gold', [0, 0, 0.026], [0, 0, 1.75]);
    k.add(ball(0.026, 16), 'gold', [0, 0, 0.045]);
  });
  const apex = 2.33 + 0.72 + Math.sqrt((1.2 * 0.98) ** 2 - (1.2 * 0.98 - 0.6) ** 2);
  k.add(lathe([[0, 0], [0.05, 0], [0.03, 0.04], [0.06, 0.09], [0.025, 0.15], [0.045, 0.19], [0, 0.36]], 16), 'brass', [0, apex - 0.02, 0.3]);
  for (const s of [-1, 1]) k.add(lathe([[0, 0], [0.05, 0], [0.05, 0.03], [0.025, 0.05], [0.045, 0.12], [0.02, 0.19], [0, 0.34]], 14), 'brass', [s * 0.53, 2.33, 0.36]);
  return k.build();
}

/* ---------- jar and letters ---------- */
const JAR_SIZE = 1.15; // the jar is drawn at a handy size, then grown
export const JAR = { r: 0.178 * JAR_SIZE, floor: 0.03 * JAR_SIZE };
export const ENV = { w: 0.166, h: 0.112, d: 0.01 };
export const SHEET = { w: 0.154, h: 0.3 };
export function buildJar() {
  const k = new Kit('jar'), r = 0.178, floor = 0.03, o = r + 0.009;
  // The stand's rim keeps the base in place
  const stand = lathe([[0, 0], [0.2, 0], [0.212, 0.008], [0.212, 0.016], [0.2, 0.024], [0.196, 0.018], [0, 0.018]], 56), at = stand.attributes.position;
  for (let i = 0; i < at.count; i++) stand.attributes.uv.setXY(i, at.getZ(i) + at.getY(i), at.getX(i)); // cut from one board: the grain runs straight across
  k.add(stand, 'woodDark');
  k.add(lathe([[0.0, 0.019], [o - 0.02, 0.019], [o, 0.034], [o, 0.35], [o - 0.002, 0.37], [o - 0.008, 0.389], [o - 0.018, 0.407], [o - 0.031, 0.422], [o - 0.043, 0.434], [o - 0.05, 0.448], [o - 0.052, 0.468], [o - 0.036, 0.492], [o - 0.044, 0.5], [r - 0.052, 0.47], [r - 0.05, 0.45], [r - 0.043, 0.436], [r - 0.031, 0.424], [r - 0.018, 0.409], [r - 0.008, 0.391], [r - 0.002, 0.372], [r, 0.352], [r, 0.04], [r - 0.02, floor], [0, floor]], 64), 'jar');
  // One bronze collar sheathes the neck from shoulder to lip
  k.add(lathe([[o - 0.049, 0.434], [o - 0.043, 0.434], [o - 0.041, 0.438], [o - 0.041, 0.45], [o - 0.045, 0.454], [o - 0.045, 0.478], [o - 0.034, 0.488], [o - 0.032, 0.497], [o - 0.038, 0.504], [o - 0.046, 0.502], [o - 0.053, 0.47], [o - 0.053, 0.44]], 64), 'brass');
  // Star tag hung from the collar
  k.add(torus(o - 0.04, 0.0034, 64), 'brass', [0, 0.43, 0], [Math.PI / 2, 0, 0]); // cord tied round the neck
  k.add(ball(0.0075, 12), 'brass', [0, 0.43, o - 0.036]);
  k.add(tube([[0, 0.43, o - 0.034], [0, 0.405, o - 0.004], [0, 0.375, o + 0.004]], 0.002, 14, 6), 'brass');
  k.add(extr(poly(starPts(0.034)), 0.006, 0.002), 'gold', [0, 0.345, o + 0.002]);
  const g = k.build();
  for (const m of g.children) m.geometry.scale(JAR_SIZE, JAR_SIZE, JAR_SIZE);
  return g;
}

// The die: a roman capital with a thin and a thick stroke
const letterA = () => {
  const s = poly([[-0.0122, -0.0092], [-0.0052, -0.0092], [-0.0052, -0.0082], [-0.0071, -0.0078], [-0.0056, -0.0036], [0.0024, -0.0036], [0.0041, -0.0078], [0.0022, -0.0082], [0.0022, -0.0092], [0.0122, -0.0092], [0.0122, -0.0082], [0.0099, -0.0078], [0.0018, 0.0112], [-0.0006, 0.0112], [-0.0092, -0.0078], [-0.0122, -0.0082]]);
  s.holes = [new THREE.Path([[-0.0049, -0.0021], [-0.0015, 0.0062], [0.0018, -0.0021]].map((p) => new THREE.Vector2(...p)))];
  return s;
};
// Wax poured on paper and pressed: a sunk round with a raised ring, and the thick uneven lip the die squeezed out
const DIE = [[0, 0.0024], [0.0105, 0.0024], [0.0131, 0.0024], [0.0134, 0.003], [0.0138, 0.0032], [0.0142, 0.003], [0.0145, 0.0024], [0.0156, 0.0024], [0.0159, 0.0032], [0.0162, 0.005], [0.0167, 0.0058]];
const sealOn = (k, p) => {
  const turn = k.r.range(-0.3, 0.3), at0 = k.r() * 6.28, rings = DIE.length + 8;
  const lip = (a) => 0.0232 * (1 + 0.045 * Math.sin(2 * a + at0) + 0.04 * Math.sin(3 * a + at0 * 2.3) + 0.025 * Math.sin(5 * a + at0 * 3.1) + 0.012 * Math.sin(9 * a) + 0.15 * Math.exp(-((Math.cos(a - at0) - 1) ** 2) * 160)); // with one run of wax
  const blob = grid((u, v) => {
    const a = u * Math.PI * 2, i = Math.round(v * rings), swell = 1 + 0.16 * Math.sin(2 * a + at0 * 1.7) + 0.1 * Math.sin(5 * a + at0);
    let [q, z] = DIE[Math.min(i, DIE.length - 1)];
    if (i >= DIE.length - 2) z *= swell;
    if (i >= DIE.length) { const f = (i - DIE.length + 1) / 9, r = Math.sin(f * Math.PI / 2); z = 0.0058 * swell * Math.cos(f * Math.PI / 2) ** 0.8; q += (lip(a) - q) * r; }
    return V(Math.cos(a) * q, Math.sin(a) * q, z);
  }, 56, rings, [0.14, 0.02], true);
  const n = blob.attributes.normal; // close the seam
  for (let j = 0; j <= rings; j++) { const a = j * 57, b = a + 56, m = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); for (const i of [a, b]) n.setXYZ(i, m.x, m.y, m.z); }
  k.add(blob, 'sealWax', p, [0, 0, turn]);
  k.add(extr(letterA(), 0.0026, 0.0006), 'sealGold', [p[0], p[1], p[2] + 0.0016], [0, 0, turn]);
};
const flapShape = (w, h) => poly([[-w / 2, 0], [w / 2, 0], [w * 0.06, -h * 0.6], [0, -h * 0.63], [-w * 0.06, -h * 0.6]]);
// Closed envelope standing in the xy plane, seal towards +z, centred on its middle
export function buildEnvelope(name = 'envelope') {
  const { w, h, d } = ENV, k = new Kit(name);
  k.add(cbox(w, h, d, 0.0014), 'cream');
  k.add(extr(poly([[-w / 2 + 0.002, -h / 2 + 0.002], [w / 2 - 0.002, -h / 2 + 0.002], [0.006, 0.002], [-0.006, 0.002]]), 0.0012, 0.0004), 'cream', [0, 0, d / 2 - 0.0004]);
  k.add(extr(flapShape(w - 0.003, h), 0.0016, 0.0006), 'cream', [0, h / 2 - 0.001, d / 2 + 0.0006]);
  sealOn(k, [0, -h * 0.1, d / 2 + 0.002]);
  const g = k.build();
  g.traverse((o) => { if (o.isMesh) o.userData.moving = true; });
  return g;
}
// The one that is filled, sealed, carried, burned or opened: same envelope with a flap on a hinge and a loose seal
export function buildCourier() {
  const { w, h, d } = ENV, g = new THREE.Group(), flap = new THREE.Group();
  g.name = 'courier';
  const b = new Kit('courierBody');
  b.add(cbox(w, h, d, 0.0014), 'cream');
  b.add(extr(poly([[-w / 2 + 0.002, -h / 2 + 0.002], [w / 2 - 0.002, -h / 2 + 0.002], [0.006, 0.002], [-0.006, 0.002]]), 0.0012, 0.0004), 'cream', [0, 0, d / 2 - 0.0004]);
  const f = new Kit('courierFlap').add(extr(flapShape(w - 0.003, h), 0.0016, 0.0006), 'cream');
  const s = new Kit('courierSeal');
  sealOn(s, [0, 0, 0]);
  flap.add(...f.build().children);
  flap.position.set(0, h / 2 - 0.001, d / 2 + 0.0006);
  const seal = s.build();
  seal.position.set(0, -h * 0.1, d / 2 + 0.002);
  g.add(...b.build().children, flap, seal);
  g.traverse((o) => { if (o.isMesh) o.userData.moving = o.userData.burns = true; });
  g.visible = false;
  return { root: g, flap, seal };
}

// Where the nth letter rests: a loose pile lying on the floor of the jar, each letter flat on the one below,
// and the eighth propped against its front with its foot on the glass, seal towards the visitor
export function slot(n) {
  const face = 0.33, layer = 0.0135, turn = (x, z) => [x * Math.cos(face) + z * Math.sin(face), -x * Math.sin(face) + z * Math.cos(face)], e = new THREE.Euler();
  if (n === 7) {
    const lean = 0.42, y = Math.cos(lean) * (ENV.h / 2) + Math.sin(lean) * (ENV.d / 2), [x, z] = turn(0.012, 0.047 + (7 * layer - y) * Math.tan(lean) + ENV.d / 2 / Math.cos(lean));
    return { p: V(x, JAR.floor + y + 0.001, z), q: new THREE.Quaternion().setFromEuler(e.set(-lean, face, 0, 'YXZ')) };
  }
  const i = n < 7 ? n : n - 1, spin = [0.05, -0.12, 0.09, -0.04, 0.15, -0.09, 0.04, -0.14, 0.1, -0.03, 0.13, -0.08][i];
  const [x, z] = turn([0, 0.004, -0.004, 0.003, -0.003, 0.005, 0, -0.005, 0.004, 0, -0.004, 0.003][i], -0.023 - (i > 6 ? 0.009 : 0));
  return { p: V(x, JAR.floor + ENV.d / 2 + 0.0006 + i * layer, z), q: new THREE.Quaternion().setFromEuler(e.set(flat, face + spin, 0, 'YXZ')) };
}

export function buildQuill() {
  const k = new Kit('quill');
  k.add(tube([[0, 0, 0], [0.002, 0.11, 0], [0.014, 0.21, 0], [0.045, 0.31, 0]], 0.0019, 16, 6), 'quillShaft');
  k.add(lathe([[0, 0], [0.0012, 0.004], [0.0026, 0.02], [0.0024, 0.034], [0, 0.034]], 10), 'brass');
  for (const s of [-1, 1]) k.add(grid((u, v) => {
    const y = 0.07 + v * 0.245, cx = v ** 2.3 * 0.05, ww = 0.026 * Math.sin(Math.min(1, v * 1.05 + 0.04) * Math.PI) ** 0.55 * (s > 0 ? 1 : 0.65);
    return V(cx + s * u * ww, y + u * 0.022, u * u * 0.006 * s);
  }, 4, 20), 'feather');
  const g = k.build();
  g.traverse((o) => { if (o.isMesh) o.userData.moving = true; });
  return g;
}

// Letter paper in three hinged thirds. Lies in the xz plane, its top away from the reader; middle third at the origin
export function buildSheet() {
  const { w, h } = SHEET, third = h / 3, root = new THREE.Group(), parts = [];
  root.name = 'sheet';
  for (let i = 0; i < 3; i++) {
    const g = new THREE.PlaneGeometry(w, third, 6, 6), uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setY(j, (uv.getY(j) + 2 - i) / 3);
    g.rotateX(flat);
    const at = g.attributes.position;
    for (let j = 0; j < at.count; j++) at.setY(j, 0.008 * (at.getX(j) / (w / 2)) ** 4); // the long edges curl a little
    g.computeVertexNormals();
    if (i !== 1) g.translate(0, 0, i === 0 ? -third / 2 : third / 2);
    const m = new THREE.Mesh(g), hinge = new THREE.Group();
    m.userData.mat = 'letter'; m.userData.moving = true;
    hinge.position.z = i === 0 ? -third / 2 : i === 2 ? third / 2 : 0;
    hinge.add(m); root.add(hinge); parts.push(hinge);
  }
  // k: 0 open, 1 folded in thirds
  const fold = (k) => {
    const a = THREE.MathUtils.smoothstep(k, 0, 0.55), b = THREE.MathUtils.smoothstep(k, 0.45, 1);
    parts[2].rotation.x = -a * 3.1; parts[2].position.y = a * 0.0006;
    parts[0].rotation.x = b * 3.06; parts[0].position.y = b * 0.0014;
  };
  return { root, fold };
}

/* ---------- swarms ---------- */
function swarm(name, mat, geo, list) {
  const mesh = new THREE.InstancedMesh(geo, undefined, list.length), m = new THREE.Matrix4(), order = new Float32Array(list.length);
  list.forEach((e, i) => { mesh.setMatrixAt(i, m.compose(e.p, e.q ?? new THREE.Quaternion(), Array.isArray(e.s) ? V(...e.s) : V(e.s, e.s, e.s))); order[i] = e.order ?? i; });
  geo.setAttribute('order', new THREE.InstancedBufferAttribute(order, 1));
  mesh.name = name; mesh.userData.mat = mat;
  mesh.computeBoundingSphere();
  return mesh;
}
const plain = (geo, mat) => { const g = new Kit('unit').add(geo, mat).build().children[0].geometry; g.deleteAttribute('color'); return g; };

// Candles adrift under the dome. They light one after another: `lit` counts how many burn
export function buildCandles(n = 30) {
  const r = rng('candles'), list = [];
  for (let tries = 0; list.length < n && tries < 4000; tries++) {
    const c = { p: V(r.range(-4.1, 3.2), r.range(3.0, 4.75), r.range(-2.9, 2.6)), h: r.range(0.17, 0.32), seed: r() * 40 };
    if (c.p.x > 0.3 && c.p.z > 0.6) continue; // clear of the lens
    if (c.p.z < -2.7 && c.p.x > -3.7 && c.p.x < -1.3) continue; // and of the chimney
    if (c.p.distanceTo(V(0.24, 2.55, 1.75)) < 2.1) continue; // nor in front of the view up into the dome
    if (list.every((o) => Math.hypot(o.p.x - c.p.x, (o.p.y - c.p.y) * 0.8, o.p.z - c.p.z) > 0.62)) list.push(c);
  }
  // They catch in a wave that starts at the hearth
  list.sort((a, b) => a.p.distanceTo(V(-2.5, 3, -3)) - b.p.distanceTo(V(-2.5, 3, -3)));
  const stub = lathe([[0, 0], [0.62, 0], [0.95, 0.04], [1, 0.12], [1, 0.45], [1, 0.65], [1.02, 0.82], [1.06, 0.93], [0.86, 1], [0.35, 0.95], [0.055, 0.95], [0.045, 1.07], [0, 1.07]], 20), sides = stub.attributes.position; // the last three are the wick
  for (let i = 0; i < sides.count; i++) { // runs of wax down the sides
    const y = sides.getY(i), a = Math.atan2(sides.getZ(i), sides.getX(i)), run = y > 0.3 && y < 1.005 ? 1 + 0.13 * Math.max(0, Math.sin(a * 3 + 1)) * Math.min(1, (y - 0.3) * 2.2) - 0.03 : 1;
    sides.setX(i, sides.getX(i) * run); sides.setZ(i, sides.getZ(i) * run);
  }
  const wax = plain(soak(stub, 1), 'waxLit');
  const fire = plain(lathe([[0, 0], [0.0085, 0.012], [0.0105, 0.024], [0.006, 0.05], [0, 0.078]], 10), 'flame');
  const stick = swarm('floatWax', 'waxLit', wax, list.map((q) => ({ p: q.p, s: [0.03, q.h, 0.03] }))), flame = swarm('floatFlame', 'flame', fire, list.map((q) => ({ p: q.p, s: 1.6 })));
  for (const m of [stick, flame]) { m.userData.moving = true; m.frustumCulled = false; }
  const root = new THREE.Group(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = V(0, 0, 0), s = V(1, 1, 1);
  root.name = 'candles'; root.add(stick, flame);
  const update = (t, lit) => {
    list.forEach((c, i) => {
      at.copy(c.p); at.y += Math.sin(t * 0.45 + c.seed) * 0.05; at.x += Math.sin(t * 0.21 + c.seed * 2) * 0.03;
      stick.setMatrixAt(i, m.compose(at, q, s.set(0.03, c.h, 0.03)));
      const k = THREE.MathUtils.clamp(lit - i, 0, 1), pop = k * (1 + 0.6 * Math.sin(k * Math.PI)) * 1.6 * (1 + 0.09 * Math.sin(t * 7 + c.seed * 3));
      at.y += c.h * 1.0;
      flame.setMatrixAt(i, m.compose(at, q, s.set(pop + 1e-4, pop + 1e-4, pop + 1e-4)));
    });
    stick.instanceMatrix.needsUpdate = flame.instanceMatrix.needsUpdate = true;
  };
  update(0, n);
  return { root, update, count: list.length, spots: list.map((c) => c.p) };
}

// Where the twelve sit in the opening picture: an ember rising, drawn as a curl of stars
const CURL = [[-0.5, 0.74], [-0.39, 0.86], [-0.27, 0.93], [-0.15, 0.85], [-0.06, 0.72], [0.05, 0.84], [0.15, 0.93], [0.26, 0.86], [0.35, 0.74], [0.45, 0.85], [0.56, 0.93], [0.67, 0.84]];
// An upright screen is too narrow for that, so there the ember winds its way up instead. Pixels of a 390 x 844 phone looking at the dome
const WINDING = [[70, 395], [185, 405], [305, 385], [345, 325], [235, 330], [120, 325], [45, 275], [160, 270], [270, 275], [335, 226], [215, 216], [100, 224]].map(([x, y]) => [x / 195 - 1, 1 - (y + 117) / 422]);
// `hero` is the camera of the opening picture, `phone` the one that looks up at the dome on an upright screen
export function buildStars(hero, phone) {
  const lines = tracery();
  // Slides a star along the dome, as little as it takes, until it hangs in an open panel
  const settle = ([th, t], highest) => {
    let best = null;
    for (let i = -14; i <= 14; i++) for (let j = -10; j <= 10; j++) {
      const a = th + i * 0.012, b = t + j * 0.012;
      if (b < 0.1 || b > highest) continue;
      const p = domeAt(a, b), clear = Math.min(0.24, ...lines.map((q) => q.distanceTo(p))), far = Math.hypot(i, j);
      const score = clear * 10 - far * 0.03;
      if (!best || score > best.score) best = { score, at: [a, b] };
    }
    return best.at;
  };
  const r = rng('dome stars'), root = new THREE.Group(), list = [], earned = [];
  root.name = 'stars';
  const face = (th, t) => { // flat against the dome, facing the room
    const p = domeAt(th, t), n = domeAt(th, t, 0).sub(domeAt(th + 0.02, t)).cross(domeAt(th, t).sub(domeAt(th, Math.min(1, t + 0.02)))).normalize();
    if (n.dot(V(0, 2, DOME.z).sub(p)) < 0) n.negate();
    return { p, q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(n, V(0, 0, 0), V(0, 1, 0))), n };
  };
  const routes = [[CURL, hero, 0.36], [WINDING, phone, 0.7]].map(([curl, eye, highest]) => {
    eye.updateMatrixWorld(true);
    const spots = curl.map(([x, y]) => domeHit(eye.position, V(x, y, 0.5).unproject(eye).sub(eye.position).normalize()));
    if (spots.some((s) => !s)) throw new Error('a wish star misses the dome');
    const at = spots.map((s) => settle(s, highest)), k = new Kit('starRoute');
    at.forEach(([th, t], i) => { if (i) { const [a, b] = at[i - 1]; k.add(tube(Array.from({ length: 7 }, (_, j) => { const u = 0.09 + (j / 6) * 0.82; return domeAt(a + (th - a) * u, b + (t - b) * u, 0.02).toArray(); }), 0.007, 18, 6), 'brass'); } });
    const cord = k.build();
    root.add(cord);
    return { at, cord };
  });
  for (let i = 0; i < 12; i++) {
    const g = new Kit(`star${i}`).add(extr(poly(starPts(0.17)), 0.05, 0.022), 'wishStar').build();
    g.children[0].userData.star = i;
    root.add(g); earned.push(g);
  }
  const arrange = (tall) => routes.forEach(({ at, cord }, n_) => {
    cord.visible = n_ === Number(tall);
    if (cord.visible) at.forEach(([th, t], i) => { const { p, q, n } = face(th, t); earned[i].position.copy(p).addScaledVector(n, 0.02); earned[i].quaternion.copy(q); });
  });
  arrange(false);
  const spots = routes.flatMap((o) => o.at);
  for (let i = 0; i < 520; i++) {
    const th = r() * TAU, t = 0.03 + 0.9 * r() ** 0.9;
    if (spots.some(([a, b]) => domeAt(a, b).distanceTo(domeAt(th, t)) < 0.27)) continue;
    const rib = Math.abs(((th / TAU) * 16 + 0.5) % 1 - 0.5);
    if (rib < 0.07) continue;
    const { p, q, n } = face(th, t), s = r() < 0.12 ? r.range(0.05, 0.075) : r.range(0.016, 0.04);
    list.push({ p: p.addScaledVector(n, 0.006), q, s: [s, s, s * 0.7], order: r() * 40 });
  }
  root.add(swarm('domeStars', 'domeStar', plain(extr(poly(starPts(1, 4, 0.34)), 0.4, 0.18), 'domeStar'), list));
  return { root, earned, spots, arrange };
}
