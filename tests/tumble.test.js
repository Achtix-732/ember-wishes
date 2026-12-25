import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { tumble } from '../src/tumble.js';
import { slot, JAR, ENV } from '../src/tower.js';

test('shaken letters fly about, make themselves heard and never leave the jar', () => {
  const letters = Array.from({ length: 13 }, (_, i) => { const o = new THREE.Object3D(), s = slot(i); o.position.copy(s.p); o.quaternion.copy(s.q); return o; });
  let knocks = 0, high = 0;
  const pile = tumble(letters, () => { knocks++; }), pos = new THREE.Vector3(), turn = new THREE.Quaternion();
  for (let t = 0; t < 1.5; t += pile.step) {
    pile.move(pos.set(0.055 * Math.sin(t * 20), 0.036 * Math.sin(t * 40), 0), turn);
    for (const l of letters) {
      assert.ok(Math.hypot(l.position.x, l.position.z) < JAR.r && l.position.y > JAR.floor - 0.01 && l.position.y < 0.49, `out at ${t}: ${l.position.toArray()}`);
      high = Math.max(high, l.position.y);
    }
  }
  assert.ok(knocks > 4, `${knocks} knocks`);
  assert.ok(high > JAR.floor + 13 * ENV.d + 0.05, `highest ${high}`);
});
