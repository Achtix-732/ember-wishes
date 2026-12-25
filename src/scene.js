// Floor plan: where everything stands, and the cameras that look at it.
import * as THREE from 'three';
import { V, drop } from './kit.js';
import { ROOM, RUG_TOP, buildRoom, buildRug } from './room.js';
import * as P from './props.js';
import * as W from './tower.js';

export const CAMERAS = {
  hero: { pos: [4.15, 1.8, 5.45], look: [-0.35, 2.24, -1.35], fov: 48.5 },
  desk: { pos: [2.85, 1.75, 2.35], look: [1.45, 0.98, -0.5], fov: 42 },
  floor: { pos: [2.9, 0.36, 4.2], look: [-1.0, 0.72, -2.0], fov: 42 },
  detail: { pos: [1.35, 1.42, 1.95], look: [0.3, 1.16, -1.95], fov: 41 }, // the hearth and the jar in one picture
};
// Upright screens look along the desk to the hearth behind it
export const TALL = { pos: [4.55, 1.9, 4.6], look: [-0.82, 2.4, -3.83], fov: 57 };
// What the camera must hold for each part of the ritual, seen from `dir`
export const STOPS = {
  write: { look: [1.86, 0.84, 0.1], dir: [0.04, 0.78, 0.72], size: [1.15, 0.52], tall: { look: [1.88, 0.84, 0.13], size: [0.72, 0.6] } },
  jar: { look: [1.05, 1.1, -0.05], dir: [0.35, 0.22, 1], size: [1.2, 0.8], tall: { size: [0.62, 0.9] } },
  hearth: { look: [-2.55, 0.95, -3.4], dir: [0.75, 0.14, 1], size: [2.6, 1.6], tall: { size: [1.6, 1.9] } }, // from beside the chair: the way on to the dome must not lead through it
  dome: { look: [-1.05, 6.2, -1.9], dir: [0.45, -1, 1], size: [7.6, 4.2], tall: { look: [-1.4, 6.2, -1.9], size: [4.6, 4.2] } },
  letter: { look: [1.86, 1.3, 0.55], dir: [0.12, 0.1, 1], size: [0.62, 0.4], tall: { look: [1.86, 1.35, 0.55], size: [0.27, 0.5] } },
};
export function fit(stop, fov, aspect, margin = 1.06) {
  const { look, dir, size } = aspect < 1 ? { ...stop, ...stop.tall } : stop;
  const t = Math.tan((fov * Math.PI) / 360), d = Math.max(size[1] / 2 / t, size[0] / 2 / (t * aspect)) * margin;
  return { pos: V(...look).addScaledVector(V(...dir).normalize(), d), look: V(...look) };
}
export const SHEET_Y = 0.0155; // the sheet's height above the desk, on its board
export const PAPER = V(0.12, 0, 0.18), JAR_AT = V(-0.7, 0, 0.06), QUILL_REST = { p: V(0.435, 0.052, -0.12), r: [0.1, 0, 0.3] };

export function buildScene() {
  const root = new THREE.Group(), props = {}, { zb } = ROOM;
  const put = (name, obj, x, y, z, ry = 0) => {
    obj.position.set(x, 0, z);
    obj.rotation.y = ry;
    drop(obj, y);
    props[name] = obj;
    root.add(obj);
    return obj;
  };
  root.add(buildRoom());
  put('rug', buildRug(), 0.5, 0, -0.33);
  put('fireplace', P.buildFireplace(), -2.55, 0, zb);
  put('clock', W.buildClock(), -0.1, 0, zb);
  put('bookshelf', P.buildBookshelf(), 2.25, 0, zb);
  put('telescope', W.buildTelescope(), -3.5, 0, 1.75, -1.75);
  put('armillary', W.buildArmillary(), -4.1, 0, -0.62, 0.4);
  const desk = put('desk', P.buildDesk(), 1.75, RUG_TOP - 0.003, -0.05, -0.1);
  put('chair', P.buildChair(), -1.45, RUG_TOP, 0.2, -1.25);
  put('pile1', P.buildBookPile('pile1', 6), 3.05, RUG_TOP, -1.45, -1.3);
  put('pile2', P.buildBookPile('pile2', 5), -1.2, RUG_TOP, -0.82, 0.55);

  const top = P.DESK.h + 0.002, items = P.buildDeskItems(), jar = W.buildJar();
  jar.position.set(JAR_AT.x, 0, JAR_AT.z);
  for (const it of [...items, jar]) { drop(it, top); desk.add(it); }

  // Everything below moves during the ritual, all of it in the desk's own frame
  const letters = Array.from({ length: 13 }, (_, i) => { const e = W.buildEnvelope(`letter${i}`); jar.add(e); return e; });
  const courier = W.buildCourier(), sheet = W.buildSheet(), quill = W.buildQuill();
  sheet.root.position.set(PAPER.x, top + SHEET_Y, PAPER.z);
  quill.position.copy(QUILL_REST.p).setY(top + QUILL_REST.p.y); quill.rotation.set(...QUILL_REST.r);
  courier.root.position.set(PAPER.x, top + 0.1, PAPER.z); // parked above the desk, never below its feet
  desk.add(courier.root, sheet.root, quill);

  const candles = W.buildCandles();
  const hero = new THREE.PerspectiveCamera(CAMERAS.hero.fov, 16 / 9, 0.2, 30);
  hero.position.set(...CAMERAS.hero.pos); hero.lookAt(...CAMERAS.hero.look); hero.updateMatrixWorld(true);
  const up = new THREE.PerspectiveCamera(45, 390 / 844, 0.15, 30), dome = fit(STOPS.dome, 45, 390 / 844 / 0.722, 1.06 / 0.722); // a phone's view with the panel over its foot
  up.position.copy(dome.pos); up.lookAt(dome.look);
  const stars = W.buildStars(hero, up);
  root.add(candles.root, stars.root);
  // Letters present in the jar, filled from the bottom
  const fill = (ids) => {
    letters.forEach((e, i) => { const n = ids.indexOf(i); e.visible = n >= 0; if (n >= 0) { const s = W.slot(n); e.position.copy(s.p); e.quaternion.copy(s.q); } });
    jar.userData.shades?.forEach((m, i) => { m.visible = ids.length > i * 7; });
  };
  root.updateMatrixWorld(true);
  return { root, props, items: Object.fromEntries([...items, jar].map((i) => [i.name, i])), jar, letters, fill, courier, sheet, quill, candles, stars, top };
}
