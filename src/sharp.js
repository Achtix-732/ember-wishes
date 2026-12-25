// A fine picture from coarse frames. Each frame is drawn small with the camera nudged by a fraction of a pixel;
// what the frames saw between them is gathered at the full size of the screen, following the camera as it moves.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const halton = (i, b) => { let f = 1, r = 0; for (; i > 0; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
const NUDGES = Array.from({ length: 32 }, (_, i) => [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5]);

export function sharpener() {
  const make = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  let past = make(), next = make(), n = 0;
  const view = new THREE.Matrix4(), before = new THREE.Matrix4();
  const u = { cur: { value: null }, hist: { value: null }, depth: { value: null }, low: { value: new THREE.Vector2(1, 1) }, size: { value: new THREE.Vector2(1, 1) }, nudge: { value: new THREE.Vector2() }, back: { value: new THREE.Matrix4() }, still: { value: 0 } };
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 vUv; uniform sampler2D cur, hist, depth; uniform vec2 low, size, nudge; uniform mat4 back; uniform float still;
      void main(){
        vec2 p = vUv * low + nudge, base = floor(p) + .5, off = (base - p) * size / low;
        vec3 c = texture2D(cur, base / low).rgb, soft = vec3(0.), lo = c, hi = c;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 s = texture2D(cur, (base + vec2(x, y)) / low).rgb; lo = min(lo, s); hi = max(hi, s); }
        for (int i = 0; i < 4; i++) soft += .25 * texture2D(cur, (p + vec2(i < 2 ? -.5 : .5, i == 0 || i == 2 ? -.5 : .5)) / low).rgb; // for what is too new to have gathered detail
        // Where this point stood in the frame before
        vec2 was = vUv;
        if (still < .5) { vec4 q = back * vec4(vec3(vUv, texture2D(depth, p / low).r) * 2. - 1., 1.); was = q.xy / q.w * .5 + .5; }
        vec4 h = texture2D(hist, was);
        if (!(h.a >= 0. && h.r >= 0.)) h = vec4(0.); // one bad number must not live on
        float seen = was == clamp(was, 0., 1.) ? h.a : 0.;
        // What no longer fits its surroundings has moved on: flames, snow, a letter in flight
        vec3 room = (hi - lo) * (still > .5 ? .3 : .08) + .004, held = clamp(h.rgb, lo - room, hi + room), gone = abs(h.rgb - held);
        float moved = max(gone.r, max(gone.g, gone.b));
        held = mix(held, soft, smoothstep(0., .06, moved)); // the bounds go in steps of a coarse pixel, so they must not draw the edge themselves
        seen *= exp(-12. * moved);
        float w = exp(-2.2 * dot(off, off)), all = seen + w + .03;
        gl_FragColor = vec4((held * seen + mix(soft, c, smoothstep(.3, 1.6, seen)) * w + soft * .03) / all, min(all, still > .5 ? 9. : 3.));
      }`,
  }));
  return {
    // The nudge for the coming frame, in small pixels, x right and y up
    nudge: () => u.nudge.value.set(...NUDGES[n = (n + 1) % NUDGES.length]),
    // To be told the camera as it stands without its nudge
    look(camera) { before.copy(view); view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); u.still.value = Number(before.elements.every((e, i) => Math.abs(e - view.elements[i]) < 1e-5)); u.back.value.copy(view).invert().premultiply(before); },
    setSize(w, h, lw, lh) { for (const t of [past, next]) { t.dispose(); t.setSize(w, h); } u.size.value.set(w, h); u.low.value.set(lw, lh); },
    render(renderer, cur, depth) {
      u.cur.value = cur; u.depth.value = depth; u.hist.value = past.texture;
      renderer.setRenderTarget(next); quad.render(renderer);
      [past, next] = [next, past];
      return past;
    },
  };
}
