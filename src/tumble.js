// Letters thrown about in a glass jar: stiff cards that knock against glass and one another. Reckoned in the jar's own frame.
import * as THREE from 'three';
import { JAR, ENV } from './tower.js';

const V = () => new THREE.Vector3(), TOP = 0.47, SWING = 0.0033, SOFT = 0.28; // height of the shoulder, inertia per mass, bounce
export function tumble(letters, knock = () => {}) {
  const step = 1 / 240, wall = JAR.r - 0.004, thick = ENV.d + 0.002;
  const all = letters.map((l) => ({ l, v: V(), w: V().randomDirection().multiplyScalar(0.4), n: V() }));
  const corners = [-1, 1].flatMap((x) => [-1, 1].map((y) => new THREE.Vector3((x * ENV.w) / 2, (y * ENV.h) / 2, 0)));
  const was = V(), speed = V(), old = V(), pull = V(), back = new THREE.Quaternion(), spin = new THREE.Quaternion(), arm = V(), at = V(), out = V(), slip = V(), cross = V();
  let first = true, quiet = 0;
  // Pushes a card off a surface it has reached at `arm`, `out` pointing into the glass
  const bounce = (c, deep) => {
    c.l.position.addScaledVector(out, -deep);
    slip.crossVectors(c.w, arm).add(c.v);
    const into = slip.dot(out);
    if (into <= 0) return;
    cross.crossVectors(arm, out);
    const push = (-(1 + SOFT) * into) / (1 + cross.lengthSq() / SWING);
    c.v.addScaledVector(out, push); c.w.addScaledVector(cross, push / SWING);
    slip.addScaledVector(out, -into); c.v.addScaledVector(slip, -0.06); // rubbing
    if (into > 0.5 && quiet <= 0) { quiet = 0.06; knock(Math.min(1, into / 2.5)); }
  };
  return {
    letters, step,
    move(pos, turn) {
      speed.subVectors(pos, was).divideScalar(step); was.copy(pos);
      if (first) { old.copy(speed); first = false; }
      pull.subVectors(old, speed).divideScalar(step); pull.y -= 9.8; old.copy(speed); // what is felt inside a jar that is being jerked
      pull.applyQuaternion(back.copy(turn).invert());
      quiet -= step;
      for (const c of all) {
        c.v.addScaledVector(pull, step).multiplyScalar(0.996); // paper is slowed by the air
        c.w.multiplyScalar(0.99).clampLength(0, 22);
        c.l.position.addScaledVector(c.v, step);
        const a = c.w.length();
        if (a > 1e-4) c.l.quaternion.premultiply(spin.setFromAxisAngle(at.copy(c.w).divideScalar(a), a * step)).normalize();
        for (const k of corners) {
          arm.copy(k).applyQuaternion(c.l.quaternion); at.copy(arm).add(c.l.position);
          const r = Math.hypot(at.x, at.z);
          if (r > wall) bounce(c, r - wall, out.set(at.x / r, 0, at.z / r));
          if (at.y < JAR.floor + ENV.d / 2) bounce(c, JAR.floor + ENV.d / 2 - at.y, out.set(0, -1, 0));
          else if (at.y > TOP) bounce(c, at.y - TOP, out.set(0, 1, 0));
        }
        c.n.set(0, 0, 1).applyQuaternion(c.l.quaternion);
      }
      // Card against card: kept a thickness apart, trading speed
      for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) {
        const a = all[i], c = all[j];
        at.subVectors(a.l.position, c.l.position);
        const d = at.dot(c.n);
        if (Math.abs(d) > thick || at.lengthSq() - d * d > 0.0064) continue;
        const side = d < 0 ? -1 : 1, near = (a.v.dot(c.n) - c.v.dot(c.n)) * side, gap = (thick - Math.abs(d)) * 0.25 * side;
        a.l.position.addScaledVector(c.n, gap); c.l.position.addScaledVector(c.n, -gap);
        if (near < 0) { a.v.addScaledVector(c.n, -near * 0.6 * side); c.v.addScaledVector(c.n, near * 0.6 * side); }
      }
    },
  };
}
