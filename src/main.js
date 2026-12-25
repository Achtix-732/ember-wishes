// Entry point. Interactive by default; ?stage=01..04 and ?cam= give the still frames used for look-dev review.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { buildScene, CAMERAS, TALL, STOPS, fit } from './scene.js';
import { applyMaterials, prepare, clock, lit, burn, NO_AO } from './materials.js';
import { dry } from './paint.js';
import { studio, night } from './lights.js';
import { AirPass, dust, GradeShader } from './atmosphere.js';
import { check } from './check.js';
import { createInk } from './ink.js';
import { sharpener } from './sharp.js';
import { begin } from './ritual.js';

// Antialiased scene render. Only this target is multisampled; the full-screen passes after it need no samples.
class ScenePass extends Pass {
  constructor(scene, camera) {
    super();
    Object.assign(this, { scene, camera, needsSwap: false });
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.copy = new FullScreenQuad(new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, uniforms: { map: { value: this.target.texture } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'varying vec2 vUv; uniform sampler2D map; void main(){ gl_FragColor = texture2D(map, vUv); }',
    }));
  }

  setSize(w, h) { this.target.setSize(w, h); }

  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(readBuffer);
    this.copy.render(renderer);
  }
}

const q = new URLSearchParams(location.search);
const stage = Math.min(4, Math.max(1, Number(q.get('stage') ?? 4) || 4));
let cam = q.get('cam');
const live = stage === 4 && !cam; // everything else is a frozen still
const pinned = Number(q.get('ratio')) || 0; // ?ratio=1.5 fixes the resolution, for screenshots and measurements
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.body.classList.toggle('bare', stage < 4);
document.body.classList.toggle('still', !live);
const closeup = () => document.body.classList.toggle('closeup', Boolean(cam) && cam !== 'hero');
closeup();
document.body.classList.toggle('gray', q.get('gray') === '1');

async function start() {
  const canvas = document.getElementById('hall');
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), gpu = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
  // A software renderer takes seconds per frame here, so those browsers get the plain page instead
  if (live && /swiftshader|llvmpipe|software|basic render/i.test(gpu)) { renderer.dispose(); throw new Error(`no hardware WebGL: ${gpu}`); }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Drawn once, by the first full render: nothing that casts a shadow moves, and the AO pass hides some casters
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), ink = createInk();
  prepare(stage);
  const built = buildScene();
  applyMaterials(built.root, stage, ink.texture);
  scene.add(built.root);
  const rig = stage === 1 ? studio(scene, built.root) : night(scene, built, stage);

  const wide = () => innerWidth >= innerHeight;
  // ?cam= takes a camera, a ritual stop, or seven numbers (position, target, fov) for close-up review shots
  let free = null;
  const homeOf = () => ((free = cam?.split(',').map(Number)) && free.length === 7 ? { pos: free.slice(0, 3), look: free.slice(3, 6), fov: free[6] } : STOPS[cam] ? { ...fit(STOPS[cam], 45, innerWidth / innerHeight), fov: 45 } : cam && cam !== 'hero' && CAMERAS[cam] ? CAMERAS[cam] : wide() ? CAMERAS.hero : TALL);
  let home = homeOf();
  const camera = new THREE.PerspectiveCamera(home.fov, 1, 0.15, 30);

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  const beauty = new ScenePass(scene, camera);
  composer.addPass(beauty);
  const ao = new GTAOPass(scene, camera, 1, 1);
  ao.normalMaterial.side = THREE.DoubleSide; // drapes and pages are open surfaces
  ao.blendIntensity = stage === 1 ? 0.78 : 0.95;
  ao.updateGtaoMaterial({ radius: stage === 1 ? 0.24 : 0.34, distanceExponent: 1.2, thickness: 0.5, scale: 1.25, samples: live ? 16 : 24, distanceFallOff: 1, screenSpaceRadius: false });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 10, rings: 2, samples: live ? 12 : 24 });
  // Flames are not in the AO buffer, so the shade of the bricks behind would be stamped across them: hot orange pixels take none
  ao.blendMaterial.uniforms.tScene = { value: beauty.target.texture };
  ao.blendMaterial.fragmentShader = ao.blendMaterial.fragmentShader.replace('void main()', 'uniform sampler2D tScene;\nvoid main()')
    .replace('texel.rgb, intensity)', 'texel.rgb, intensity * (1. - smoothstep(.3, .75, dot(texture2D(tScene, vUv).rgb, vec3(1., 0., -2.)))))');
  // Hide see-through things and fine fringe from the AO buffer; the pass already restores what it hid
  const hidePoints = ao._overrideVisibility, hidden = [];
  scene.traverse((o) => { if (NO_AO.has(o.userData.mat)) hidden.push(o); });
  ao._overrideVisibility = function () {
    hidePoints.call(this);
    for (const o of hidden) if (o.visible) { o.visible = false; this._visibilityCache.push(o); }
  };
  if (live) { // half resolution is enough for a soft shade that is blurred anyway
    const size = ao.setSize.bind(ao);
    ao.setSize = (w, h) => size(Math.ceil(w / 2), Math.ceil(h / 2));
  }
  composer.addPass(ao);

  let motes = null, grade = null;
  const pmrem = new THREE.PMREMGenerator(renderer);
  // An empty map of the final size, so the first compile already builds the programs that read reflections
  if (stage >= 3) scene.environment = pmrem.fromScene(new THREE.Scene(), 0, 0.1, 30, { size: 256 }).texture;
  if (stage >= 2) composer.addPass(new AirPass(camera, rig, () => ao.normalRenderTarget.depthTexture));
  if (stage === 4) {
    motes = dust(rig);
    scene.add(motes);
  }
  if (stage === 2 || stage === 4) composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.24, 0.62, 1.12)); // the halo round every flame
  composer.addPass(new OutputPass());
  if (stage === 4) grade = new ShaderPass(GradeShader);
  const sharp = live ? sharpener() : null; // the live view gathers small frames into a full-size picture and grades that
  if (sharp) { composer.renderToScreen = false; grade.renderToScreen = true; beauty.target.samples = 0; } else if (grade) composer.addPass(grade);

  // Compile off the main thread, with the parameters the composer will render with
  await dry();
  built.courier.root.visible = true; // so its programs are ready before the first letter flies
  renderer.setRenderTarget(beauty.target);
  await renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  built.courier.root.visible = false;
  if (stage >= 3) {
    // Everything polished reflects the room itself
    scene.environment = pmrem.fromScene(scene, 0.02, 0.1, 30, { size: 256, position: new THREE.Vector3(0.2, 1.7, 0.6) }).texture;
    scene.environmentIntensity = 0.6;
  }
  pmrem.dispose();

  /* ---------- what the ritual can change ---------- */
  const starLight = Array(12).fill(0), starMeshes = built.stars.earned.map((g) => g.children[0]);
  const setStar = (i, k) => { starLight[i] = k; };
  const setStars = (n) => starLight.forEach((_, i) => { starLight[i] = i < n ? 1 : 0; });
  if (!live) { // a mock state for stills: ?jar=letters in the jar, &stars=lit stars, &ink=text on the sheet
    built.fill(Array.from({ length: Number(q.get('jar') ?? (stage === 1 ? 13 : 8)) }, (_, i) => i));
    setStars(Number(q.get('stars') ?? 5));
    const text = q.get('ink') ?? 'Visit the place I have long dreamed of';
    if (stage >= 3) { await document.fonts.load('400 60px "Jim Nightshade", Sriracha', text).catch(() => {}); ink.set(text); ink.draw(1); }
  }

  /* ---------- camera ---------- */
  const v3 = (a) => (a.isVector3 ? a.clone() : new THREE.Vector3(...a));
  const pose = { pos: v3(home.pos), look: v3(home.look), fov: home.fov };
  const flight = { from: null, to: null, t: 1, time: 1.9, stop: null, done: null };
  const mouse = new THREE.Vector2(), eased = new THREE.Vector2(), right = new THREE.Vector3(), aim = new THREE.Vector3();
  const LOW = new THREE.Vector3(-4.3, 0.25, -3.35), HIGH = new THREE.Vector3(4.6, 6, 6.9);
  const low = new THREE.Vector2(1, 1);
  let W = 1, H = 1, ratio = pinned || (live ? Math.min(devicePixelRatio, 1.5) : 2), lift = 0, liftTo = 0;
  // A stop fits its subject into the part of the picture the panel leaves free
  const target = (stop) => { if (!stop) return { pos: v3(home.pos), look: v3(home.look), fov: home.fov }; const free_ = 1 - liftTo, f = fit(STOPS[stop], 45, camera.aspect / free_, 1.06 / free_); return { ...f, fov: 45 }; };

  function resize() {
    W = innerWidth; H = innerHeight;
    const fine = sharp ? Math.max(ratio, Math.min(devicePixelRatio, 2, ratio * 2.5)) : ratio;
    renderer.setPixelRatio(fine);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(ratio);
    composer.setSize(W, H);
    sharp?.setSize(canvas.width, canvas.height, low.x = Math.floor(W * ratio), low.y = Math.floor(H * ratio));
    camera.aspect = W / H;
    home = homeOf();
    if (motes) motes.material.uniforms.uPx.value = (H * ratio) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    grade?.uniforms.res.value.set(W, H);
    built.stars.arrange(!wide());
    const to = target(flight.stop);
    if (flight.t >= 1) Object.assign(pose, to); else flight.to = to;
    place(0);
  }
  // Flies to a stop, or home when none is named. `panel` is the share of the picture covered from below
  function fly(stop, time = 1.8, panel = 0) {
    flight.done?.();
    liftTo = panel;
    flight.stop = stop;
    flight.from = { pos: pose.pos.clone(), look: pose.look.clone(), fov: pose.fov };
    flight.to = target(stop);
    flight.t = 0; flight.time = calm ? 0.001 : time;
    return new Promise((ok) => { flight.done = ok; });
  }
  // Upright screens: the panel covers the desk, so the opening view moves up by what it hides
  const covered = () => (stage === 4 && !wide() && free?.length !== 7 && !STOPS[cam] ? Math.min(0.32, ($panel.offsetHeight + 24) / H) : 0), $panel = document.getElementById('panel');
  function place(dt) {
    if (!flight.stop) liftTo = covered();
    if (flight.t < 1) {
      flight.t = Math.min(1, flight.t + dt / flight.time);
      const k = flight.t < 0.5 ? 4 * flight.t ** 3 : 1 - (-2 * flight.t + 2) ** 3 / 2;
      pose.pos.lerpVectors(flight.from.pos, flight.to.pos, k);
      pose.look.lerpVectors(flight.from.look, flight.to.look, k);
      pose.fov = flight.from.fov + (flight.to.fov - flight.from.fov) * k;
      if (flight.t >= 1) { const ok = flight.done; flight.done = null; ok?.(); }
    }
    eased.lerp(mouse, 1 - Math.exp(-dt * 3.2));
    lift += (liftTo - lift) * (1 - Math.exp(-dt * 4));
    if (calm || !dt) lift = liftTo;
    // Parallax: a small sidestep while the gaze stays near its subject
    const off = calm || !live ? 0 : flight.stop ? 0.12 : 1;
    right.subVectors(pose.look, pose.pos).setY(0).normalize().set(-right.z, 0, right.x);
    camera.position.copy(pose.pos).addScaledVector(right, eased.x * 0.3 * off);
    camera.position.y += eased.y * 0.13 * off;
    if (!free) camera.position.clamp(LOW, HIGH);
    aim.copy(pose.look).addScaledVector(right, eased.x * 0.12 * off);
    camera.fov = pose.fov;
    camera.lookAt(aim);
    if (lift > 0.002) camera.setViewOffset(W, H, 0, (lift * H) / 2, W, H); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    if (sharp) {
      sharp.look(camera);
      const by = sharp.nudge();
      camera.setViewOffset(W, H, (-by.x * W) / low.x, (lift > 0.002 ? (lift * H) / 2 : 0) + (by.y * H) / low.y, W, H);
    }
  }
  if (live && matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', (e) => mouse.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2));
    document.documentElement.addEventListener('pointerleave', () => mouse.set(0, 0));
  }

  /* ---------- frame ---------- */
  const jobs = new Set(); // running animations, each a function of dt that returns true when it is over
  let last = performance.now(), wave = live && !calm ? 0 : 99;
  const pace = { wait: 3, last: performance.now(), sum: 0, n: 0, was: 0, ratio: 1, done: pinned > 0 }; // seconds
  function frame(dt) {
    clock.value += live ? dt * (calm ? 0.25 : 1) : 0;
    if (wave < built.candles.count + 1) wave += dt * 3.4;
    lit.value = wave;
    rig.set?.({ share: Math.min(1, wave / built.candles.count) });
    rig.update(clock.value, calm ? 0.3 : 1);
    built.candles.update(clock.value, wave);
    for (const job of [...jobs]) if (job(dt)) jobs.delete(job);
    if (stage >= 2) starMeshes.forEach((m, i) => { const k = starLight[i]; m.material.emissiveIntensity = k * (2.1 + 0.35 * Math.sin(clock.value * (0.9 + i * 0.07) + i * 2.4)); });
    place(dt);
    if (grade) grade.uniforms.t.value = clock.value;
    composer.render(dt);
    if (sharp) grade.render(renderer, null, sharp.render(renderer, composer.readBuffer.texture, ao.normalRenderTarget.depthTexture));
  }

  clock.value = live ? 0 : 12;
  addEventListener('resize', resize);
  resize();
  frame(0);
  if (live && !pinned) { // Still behind the veil: the resolution goes straight to where it can be held
    const px = new Uint8Array(4), timed = () => { const t = performance.now(); frame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return performance.now() - t; };
    const cost = () => { timed(); return Math.min(timed(), timed(), timed()); };
    timed();
    for (let i = 0; i < 3; i++) { const ms = cost(); if (ms < 28 || ratio <= 0.6) break; ratio = Math.max(0.6, ratio * Math.sqrt(26 / ms)); resize(); }
    timed();
  }
  if (live) {
    renderer.setAnimationLoop((now) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (document.hidden) return;
      frame(dt);
      // Machines that cannot hold 30 frames a second get a coarser picture, but only if that really buys speed.
      const w = pace, step = Math.min(0.5, (now - w.last) / 1000);
      w.last = now;
      if (w.done || (w.wait -= step) > 0) return;
      w.sum += step; w.n++;
      if (w.sum < 1.2) return;
      const mean = w.sum / w.n;
      w.n = w.sum = 0; w.wait = 0.4;
      if (w.was && mean > w.was * 0.9) { ratio = w.ratio; w.done = true; resize(); }
      else if (mean > 0.038 && ratio > 0.6) { w.was = mean; w.ratio = ratio; ratio = Math.max(0.6, ratio * Math.sqrt(0.03 / mean)); resize(); }
      else w.was = 0;
    });
  } else frame(0);

  return {
    view: (name) => { cam = name; closeup(); resize(); frame(0); }, // stills only: another camera on the same room
    scene, renderer, camera, rig, built, ink, burn, fly, jobs, setStar, setStars, calm, stage, gl: gpu,
    state: () => ({ stop: flight.stop, moving: flight.t < 1, ratio, wave }),
    check: () => {
      const eye = new THREE.PerspectiveCamera(CAMERAS.hero.fov, 16 / 9, 0.2, 30);
      eye.position.set(...CAMERAS.hero.pos);
      eye.lookAt(...CAMERAS.hero.look);
      return check(built, eye, ['fireplace', 'clock', 'bookshelf', 'desk', 'telescope', 'armillary', 'chair']);
    },
  };
}

// Let the veil paint before the room is built, which blocks the main thread
requestAnimationFrame(() => setTimeout(async () => {
  let hall = null;
  try {
    hall = await start();
  } catch (e) {
    if (!/WebGL/i.test(e.message)) throw e;
    document.body.classList.add('no-webgl');
  }
  await Promise.race([document.fonts.ready, new Promise((ok) => setTimeout(ok, 1500))]); // never wait on a slow font host
  document.body.classList.remove('loading');
  if (stage === 4) {
    // A still shows the controls as they stand on the sixth night
    const wishes = Array.from({ length: 13 }, (_, i) => `Wish ${i + 1}`), order = wishes.map((_, i) => i);
    begin(hall, live ? {} : { still: true, mock: { v: 1, wishes, order, draft: '', burned: order.slice(0, 5).map((i) => ({ i, d: `2026-12-${25 + i}` })) } });
  }
  window.__hall = { ...hall, ready: true };
}));
