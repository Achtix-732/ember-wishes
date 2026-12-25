// Layout self-check: grounding, overlaps, and what the hero camera can see.
import * as THREE from 'three';
import { OBB } from 'three/addons/math/OBB.js';

export const localBox = (obj) => {
  // Bounds in the prop's own frame, so rotated furniture is not over-estimated
  const inv = obj.matrixWorld.clone().invert(), box = new THREE.Box3();
  obj.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    if (o.isInstancedMesh) o.computeBoundingBox(); else o.geometry.computeBoundingBox();
    box.union((o.boundingBox ?? o.geometry.boundingBox).clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)));
  });
  return box;
};
const obb = (obj, shrink = 0.004) => {
  const o = new OBB().fromBox3(localBox(obj).expandByScalar(-shrink));
  return o.applyMatrix4(obj.matrixWorld);
};

export function check({ root, props, items }, camera, hotspots) {
  const problems = [];
  root.updateMatrixWorld(true);
  const floor = Object.entries(props);
  for (const [n, o] of floor) {
    const y = new THREE.Box3().setFromObject(o).min.y;
    if (Math.abs(y - o.userData.support) > 0.0015) problems.push(`${n} base at ${y.toFixed(4)}, support at ${o.userData.support}`);
  }
  const overlap = (list) => list.forEach(([a, x], i) => list.slice(i + 1).forEach(([b, y]) => {
    if (obb(x).intersectsOBB(obb(y))) problems.push(`${a} overlaps ${b}`);
  }));
  // The ladder leans out over open floor, so the shelf is checked by its own depth elsewhere
  overlap(floor.filter(([n]) => !['rug', 'bookshelf'].includes(n)));
  overlap(Object.entries(items));
  const v = new THREE.Vector3(), seen = {};
  const ray = new THREE.Raycaster();
  camera.updateMatrixWorld(true);
  for (const name of hotspots) {
    const o = props[name], box = new THREE.Box3().setFromObject(o);
    let inside = 0, clear = 0;
    const n = 7;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const k of [0.15, 0.85]) {
      v.set((i + 0.5) / n, (j + 0.5) / n, k).multiply(box.getSize(new THREE.Vector3())).add(box.min);
      const p = v.clone().project(camera);
      if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue;
      inside++;
      ray.setFromCamera(p, camera);
      const hit = ray.intersectObject(root, true).find((h) => h.object.visible);
      let q = hit?.object;
      while (q && q !== o) q = q.parent;
      if (q === o) clear++;
    }
    seen[name] = { inFrame: +(inside / (n * n * 2)).toFixed(2), visible: +(clear / (n * n * 2)).toFixed(2) };
    if (seen[name].inFrame < 0.6) problems.push(`${name} mostly outside the hero frame (${seen[name].inFrame})`);
    // A telescope on three thin legs fills little of its own box even in plain view
    if (seen[name].visible < (name === 'telescope' ? 0.08 : 0.2)) problems.push(`${name} mostly hidden (${seen[name].visible})`);
  }
  return { problems, seen };
}
