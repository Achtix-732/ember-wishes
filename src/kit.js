// Geometry kit: small bevelled/turned/extruded parts, merged per material.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng } from './rng.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);

export { rng };

// UVs in metres, v along the part's longest side, so wood grain follows the plank
function metreUV(g) {
  g.computeBoundingBox();
  const s = g.boundingBox.getSize(V(0, 0, 0)).toArray();
  const { position: p, normal: n } = g.attributes;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const a = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const face = a.indexOf(Math.max(...a));
    const [u, v] = [0, 1, 2].filter((k) => k !== face).sort((x, y) => s[x] - s[y]);
    uv[i * 2] = p.getComponent(i, u);
    uv[i * 2 + 1] = p.getComponent(i, v);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

function setWear(g, fn) {
  const { normal: n } = g.attributes;
  const w = new Float32Array(n.count);
  for (let i = 0; i < n.count; i++) w[i] = fn(n.getX(i), n.getY(i), n.getZ(i));
  g.setAttribute('wear', new THREE.BufferAttribute(w, 1));
  return g;
}

// Box with chamfered edges; the chamfers carry wear = 1
export function cbox(w, h, d, c = 0.008) {
  const half = [w / 2, h / 2, d / 2];
  c = Math.min(c, ...half.map((v) => v * 0.9));
  const at = (s, a) => V(...s.map((v, i) => v * (half[i] - (i === a ? 0 : c))));
  const pos = [], nor = [], wear = [];
  const tri = (a, b, e, out, k) => {
    const n = b.clone().sub(a).cross(e.clone().sub(a)).normalize();
    const list = n.dot(out) < 0 ? [a, e, b] : [a, b, e];
    if (n.dot(out) < 0) n.negate();
    for (const p of list) { pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); wear.push(k); }
  };
  const quad = (q, out, k) => { tri(q[0], q[1], q[2], out, k); tri(q[0], q[2], q[3], out, k); };
  const S = [-1, 1];
  for (let a = 0; a < 3; a++) {
    const [b, t] = [(a + 1) % 3, (a + 2) % 3];
    for (const g of S) {
      const mk = (sb, st) => { const s = []; s[a] = g; s[b] = sb; s[t] = st; return s; };
      const out = V(0, 0, 0).setComponent(a, g);
      quad([mk(-1, -1), mk(1, -1), mk(1, 1), mk(-1, 1)].map((s) => at(s, a)), out, 0);
      for (const gb of S) {
        const lo = mk(gb, -1), hi = mk(gb, 1);
        quad([at(lo, a), at(hi, a), at(hi, b), at(lo, b)], out.clone().setComponent(b, gb), 1);
      }
    }
  }
  for (const x of S) for (const y of S) for (const z of S) {
    const s = [x, y, z];
    tri(at(s, 0), at(s, 1), at(s, 2), V(x, y, z), 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('wear', new THREE.Float32BufferAttribute(wear, 1));
  return metreUV(g);
}

export const rbox = (w, h, d, r = 0.05, seg = 4) => metreUV(new RoundedBoxGeometry(w, h, d, seg, r));

// Turned part from [radius, y] pairs
export function lathe(pts, seg = 28) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0001), y)), seg);
  const rad = Math.max(...pts.map((p) => p[0]));
  const len = pts.at(-1)[1] - pts[0][1];
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * rad * 6.28, uv.getY(i) * len);
  return g;
}

// Parametric surface; fn(u, v) returns a Vector3
// `flip` turns the winding over, so a sheet's normals face the side people see
export function grid(fn, nu, nv, scale = [1, 1], flip = false) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = fn(i / nu, j / nv);
    pos.push(p.x, p.y, p.z);
    uv.push((i / nu) * scale[0], (j / nv) * scale[1]);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) idx.push(a, d, b, a, c, d); else idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Stuffed shape along a 2D centre line: at(t) gives [x, y, half-width]; depth is a share of the width, ends are rounded
export function loft(at, depth, seg = 18, n = 24) {
  return grid((u, v) => {
    const t = v, [x, y, r] = at(t), [x1, y1] = at(Math.min(1, t + 0.01)), [x0, y0] = at(Math.max(0, t - 0.01)), l = Math.hypot(x1 - x0, y1 - y0) || 1, a = u * Math.PI * 2;
    const cap = Math.min(1, Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2)) + 0.0001);
    return new THREE.Vector3(x - ((y1 - y0) / l) * Math.cos(a) * r * cap, y + ((x1 - x0) / l) * Math.cos(a) * r * cap, Math.sin(a) * r * depth * cap);
  }, seg, n, [0.3, 0.4]);
}

// Barley-twist column, base at y = 0
export const barley = (r, h, turns = 3, lobe = 0.28) => grid((u, v) => {
  const a = -u * Math.PI * 2;
  const taper = Math.min(1, Math.min(v, 1 - v) * 14 + 0.55);
  const rr = r * taper * (1 - lobe + lobe * Math.cos(2 * (a + v * turns * Math.PI * 2)));
  return V(Math.cos(a) * rr, v * h, Math.sin(a) * rr);
}, 20, Math.ceil(turns * 14), [r * 6.28, h]);

// Extruded shape occupying z = 0..depth exactly, bevels carry wear
export function extr(shape, depth, bevel = 0.006, curve = 14) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(depth - 2 * bevel, 0.0005), bevelEnabled: bevel > 0, bevelThickness: bevel,
    bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: curve,
  });
  g.translate(0, 0, bevel);
  setWear(g, (x, y, z) => (Math.abs(z) > 0.15 && Math.abs(z) < 0.95 ? 1 : 0));
  metreUV(g);
  return toCreasedNormals(g, 0.5);
}

// Planar UVs in metres, upright (wallpaper, paintings)
export function uvXY(g, w = 1, h = 1, x0 = 0, y0 = 0) {
  const { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / w, (p.getY(i) - y0) / h);
  return g;
}

export const tube = (pts, r, seg = 24, rad = 8, closed = false) => {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), closed), seg, r, rad, closed);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * r * 6.28, uv.getX(i));
  return g;
};
export const ball = (r, seg = 14) => new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7));
export const cyl = (r0, r1, h, seg = 20) => new THREE.CylinderGeometry(r0, r1, h, seg);
export const torus = (R, r, seg = 40, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, 10, seg, arc);

/* ---------- 2D shapes ---------- */
export const poly = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
export const rect = (x, y, w, h) => poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);

// Pointed arch: jambs to `spring`, then two arcs of radius k*w
export const archTop = (x, w, spring, k = 1) => {
  const r = k * w;
  return spring + Math.sqrt(Math.max(0, r * r - (Math.abs(x) + r - w / 2) ** 2));
};
export function archPts(w, spring, k = 1, n = 12, base = 0) {
  const r = k * w, end = Math.acos((r - w / 2) / r), pts = [[-w / 2, base], [w / 2, base]];
  const arc = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * end;
    arc.push([w / 2 - r + Math.cos(a) * r, spring + Math.sin(a) * r]);
  }
  pts.push(...arc, ...arc.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
  return pts;
}
export const withHoles = (outer, ...holes) => {
  const s = poly(outer);
  s.holes = holes.map((h) => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return s;
};
// Outline with an arch cut up from its base: one path, because a hole that touches the edge
// self-intersects once bevelled. `outer` is an arch, or [width, height] for a slab.
export const notch = (outer, inner) => {
  const [w, h] = outer;
  const rim = Array.isArray(w) ? [outer[1], ...outer.slice(2), outer[0]] : [[w / 2, 0], [w / 2, h], [-w / 2, h], [-w / 2, 0]];
  return poly([...rim, inner[0], ...inner.slice(2).reverse(), inner[1]]);
};
export const circlePts = (cx, cy, r, n = 24) =>
  Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * 6.2832) * r, cy + Math.sin((i / n) * 6.2832) * r]);
export const shift = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);

/* ---------- Kit: collects parts, merges them per material ---------- */
export class Kit {
  constructor(name) {
    this.name = name;
    this.r = rng(name);
    this.parts = new Map();
    this.stack = [new THREE.Matrix4()];
  }

  static matrix(p = [0, 0, 0], r = [0, 0, 0], s = 1) {
    const scale = Array.isArray(s) ? V(...s) : V(s, s, s);
    return new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), scale);
  }

  at(p, r, fn) {
    this.stack.push(this.stack.at(-1).clone().multiply(Kit.matrix(p, r)));
    fn();
    this.stack.pop();
  }

  // `tint` colours a part whose material is plain white cloth, glass or paint, so one material serves many colours
  add(geo, mat, p, r, s, tint) {
    const g = geo.clone();
    const n = g.attributes.position.count;
    if (!g.index) g.setIndex([...Array(n).keys()]); // merged meshes are indexed, so turned parts share vertices
    if (!g.attributes.wear) g.setAttribute('wear', new THREE.BufferAttribute(new Float32Array(n), 1));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'wear', 'color'].includes(k)) g.deleteAttribute(k);
    // Per-part value shift and texture offset: no two boards look cut from one image
    const t = this.r.range(0.84, 1.08), warm = this.r.range(-0.03, 0.03);
    if (!g.attributes.color) {
      const col = new Float32Array(n * 3), c = new THREE.Color(tint ?? '#ffffff');
      for (let i = 0; i < n; i++) col.set([(t + warm) * c.r, t * c.g, (t - warm) * c.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    if (!KEEP_UV.has(mat)) {
      const uv = g.attributes.uv, du = this.r() * 7, dv = this.r() * 7;
      for (let i = 0; i < n; i++) uv.setXY(i, uv.getX(i) + du, uv.getY(i) + dv);
    }
    g.applyMatrix4(this.stack.at(-1).clone().multiply(Kit.matrix(p, r, s)));
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
    return this;
  }

  build() {
    const group = new THREE.Group();
    group.name = this.name;
    for (const [mat, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), undefined);
      mesh.name = `${this.name}:${mat}`;
      mesh.userData.mat = mat;
      group.add(mesh);
    }
    return group;
  }
}
// Materials whose texture is a picture, not a repeating surface
const KEEP_UV = new Set(['rug', 'painting', 'portrait', 'paper', 'page', 'sheet', 'clockface', 'sky', 'wallpaper', 'feather', 'flame', 'fire', 'cover', 'photo', 'globe', 'eye', 'banner', 'cert']);

// Rest an object on a surface, using its bounding box
export function drop(obj, y) {
  obj.updateMatrixWorld(true);
  obj.position.y += y - new THREE.Box3().setFromObject(obj).min.y;
  obj.updateMatrixWorld(true);
  obj.userData.support = y;
  return obj;
}
