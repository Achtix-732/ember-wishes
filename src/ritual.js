// Carries the ritual out: the page's controls, and what the room does in answer.
import * as THREE from 'three';
import * as R from './state.js';
import { sound } from './audio.js';
import { STOPS, SHEET_Y, PAPER, JAR_AT, QUILL_REST } from './scene.js';
import { slot, SHEET } from './tower.js';
import { tumble } from './tumble.js';
import { wallpaper } from './wallpaper.js';

const V = (...a) => new THREE.Vector3(...a), $ = (id) => document.getElementById(id), MUTE = 'ember-wishes-mute', STOP = Symbol('stopped');
const FLAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), OPEN = -2.9;
const HEARTH = V(-2.55, 0.45, -3.43), READING = 2.6; // candlelight on the last letter while it is read
const SAMPLES = ['Good health all year', 'Travel somewhere new', 'Reach my savings goal', 'Read 12 books', 'A happy family, all together', 'Finish work I am proud of', 'Sleep well every night', 'Speak English with ease', 'Make kind new friends', 'Grow a little balcony garden', 'Run 10 kilometres', 'Take a whole week of rest', 'Find something to smile about every day'];

export function begin(hall, { still = false, mock = null } = {}) {
  /* ---------- keeping ---------- */
  let real = R.blank(), demo = null, busy = false, opened = false, epoch = 0, at = null, warned = '';
  const S = () => demo?.state ?? real, day = () => demo?.day ?? R.today();
  function load() {
    if (mock) { real = mock; return; }
    let raw = null;
    try { raw = localStorage.getItem(R.KEY); } catch { warned = 'This browser will not store anything. Your wishes will be lost when the page closes.'; return; }
    if (raw === null) { real = R.blank(); return; }
    const s = R.parse(raw);
    if (s) { real = s; return; }
    // Unreadable data is set aside, never thrown away
    try { localStorage.setItem(`${R.KEY}-unreadable`, raw); } catch { /* nothing more can be done */ }
    real = R.blank();
    warned = 'Your earlier jar could not be read. A copy is kept on this device and a new jar has been started.';
  }
  function keep(s) {
    if (demo) { demo.state = s; return; }
    real = s;
    if (mock) return;
    try { localStorage.setItem(R.KEY, JSON.stringify(s)); } catch { warned = 'Could not save on this device. Your wishes will be lost when the page closes.'; }
  }

  /* ---------- moving ---------- */
  const b = hall?.built, desk = b?.props.desk, top = b?.top ?? 0, courier = b?.courier, sheet = b?.sheet, quill = b?.quill, ink = hall?.ink;
  const smooth = (t) => t * t * (3 - 2 * t);
  const tween = (sec, fn) => new Promise((ok, no) => {
    const mine = epoch;
    let t = 0;
    if (!hall) { ok(); return; }
    hall.jobs.add((dt) => {
      if (mine !== epoch) { no(STOP); return true; }
      t = Math.min(1, t + dt / (hall.calm ? sec * 0.3 : sec));
      fn(smooth(t), t);
      if (t >= 1) ok();
      return t >= 1;
    });
  });
  const wait = (sec) => tween(sec, () => {});
  const fly = async (stop, sec) => {
    if (!hall || at === stop) return;
    const mine = epoch;
    at = stop;
    document.body.classList.toggle('near', Boolean(stop));
    await hall.fly(stop, sec, stop ? Math.min(0.45, ($('panel').offsetHeight + 24) / innerHeight) : 0);
    if (mine !== epoch) throw STOP;
  };
  const local = (v) => desk.worldToLocal(v.clone());
  const inJar = (n) => { const s = slot(n); return { p: s.p.clone().add(b.jar.position), q: s.q }; };
  const over = () => V(JAR_AT.x, top + 0.66, JAR_AT.z);
  // Carries a thing along a curve while it turns
  const carry = (obj, sec, points, q) => {
    const curve = new THREE.CatmullRomCurve3([obj.position.clone(), ...points]), from = obj.quaternion.clone();
    return tween(sec, (k) => { curve.getPoint(k, obj.position); obj.quaternion.slerpQuaternions(from, q ?? from, k); });
  };
  const SHEET_AT = V(PAPER.x, top + SHEET_Y, PAPER.z);
  // Puts every moving thing where the state says it rests
  function settle() {
    if (!hall || still) return;
    const s = S();
    b.fill(opened ? [] : R.left(s));
    hall.setStars(s.burned.length);
    hall.burn.value = 0;
    hall.rig.set?.({ fire: 0, glow: opened ? READING : 0, read: Number(opened) });
    b.jar.rotation.set(0, 0, 0);
    courier.root.visible = false; courier.root.scale.setScalar(1); courier.flap.rotation.x = 0; courier.seal.visible = true; courier.seal.scale.setScalar(1);
    quill.position.copy(QUILL_REST.p).setY(top + QUILL_REST.p.y); quill.rotation.set(...QUILL_REST.r);
    ash.visible = false;
    if (opened) return;
    sheet.root.visible = true; sheet.root.position.copy(SHEET_AT); sheet.root.rotation.set(0, 0, 0); sheet.root.scale.setScalar(1); sheet.fold(0);
    ink.set(''); ink.draw(0);
  }

  // Ash on its way to the dome
  const N = 170, seeds = Array.from({ length: N }, () => [Math.random(), Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1]);
  const ash = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(N * 3), 3)), new THREE.PointsMaterial({ color: new THREE.Color(3.2, 1.9, 0.8), size: 0.028, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
  ash.material.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= smoothstep(.5, .15, length(gl_PointCoord - .5));\n#include <opaque_fragment>'); }; // round embers, not squares
  ash.frustumCulled = false; ash.visible = false;
  hall?.scene.add(ash);
  async function rise(star) {
    const goal = b.stars.earned[star].getWorldPosition(V()), curve = new THREE.CatmullRomCurve3([HEARTH.clone(), V(-2.5, 0.75, -2.95), V(-2.2, 2.6, -1.9), goal.clone().lerp(V(-0.8, 4.4, -0.6), 0.35), goal]);
    const pos = ash.geometry.attributes.position, p = V();
    ash.visible = true;
    fly('dome', 3.4).catch(() => {});
    await tween(4.2, (_, t) => {
      seeds.forEach(([lag, x, y, z], i) => {
        const u = THREE.MathUtils.clamp(t * 1.5 - lag * 0.5, 0, 1), loose = Math.sin(u * Math.PI) * 0.34 + 0.02;
        curve.getPoint(u, p);
        pos.setXYZ(i, p.x + x * loose + Math.sin(t * 9 + i) * 0.03 * loose, p.y + y * loose * 0.7, p.z + z * loose);
      });
      pos.needsUpdate = true;
      ash.material.opacity = 0.9 * Math.min(1, t * 8, (1 - t) * 6);
      hall.rig.set?.({ at: curve.getPoint(Math.min(1, t * 1.15), p), glow: 1.6 * Math.sin(t * Math.PI) });
    });
    ash.visible = false;
    sound.play('star');
    landing = -1; render();
    await tween(2, (_, t) => hall.setStar(star, Math.min(1, t * 6) * (1 + 3.4 * (1 - t) ** 2)));
  }

  /* ---------- scenes of the ritual ---------- */
  // The handwriting face arrives over the network, a slice of glyphs at a time: a canvas has to ask for its own
  async function letter(text) {
    const mine = epoch;
    await Promise.race([document.fonts.load('400 60px "Jim Nightshade", Sriracha', text).catch(() => {}), new Promise((ok) => setTimeout(ok, 1500))]);
    if (mine !== epoch) throw STOP;
    ink.set(text);
  }
  async function write(text, n) {
    if (!hall) return;
    await fly('write', 1.6);
    await letter(text);
    let nib = ink.draw(0);
    const tip = (o) => V(PAPER.x + (o.x - 0.5) * SHEET.w, top + SHEET_Y + 0.0025, PAPER.z + (o.y - 0.5) * SHEET.h), lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0, -0.62));
    await carry(quill, 0.7, [tip(nib).add(V(0.08, 0.1, 0)), tip(nib)], lean);
    let since = 0;
    await tween(THREE.MathUtils.clamp(1 + text.length * 0.055, 1.6, 5), (_, t) => {
      nib = ink.draw(t);
      quill.position.copy(tip(nib)); quill.position.z -= 0.004 * (1 + Math.sin(t * text.length * 5)); quill.position.y += 0.0015 * (1 + Math.sin(t * text.length * 3.1));
      if (t - since > 0.035) { since = t; sound.play('scratch'); }
    });
    ink.draw(1);
    const rest = new THREE.Quaternion().setFromEuler(new THREE.Euler(...QUILL_REST.r)), home = QUILL_REST.p.clone().setY(top + QUILL_REST.p.y);
    await carry(quill, 0.6, [home.clone().add(V(0, 0.12, 0)), home], rest);
    sound.play('fold');
    await tween(1.1, (_, t) => sheet.fold(t));
    // An envelope leaves the pile, open, and the letter slides into it
    const c = courier.root, lie = V(PAPER.x, top + SHEET_Y + 0.0075, PAPER.z + 0.115);
    c.position.set(0.42, top + 0.016, 0.14); c.quaternion.copy(FLAT); c.visible = true; courier.flap.rotation.x = 0; courier.seal.visible = false;
    await Promise.all([carry(c, 0.7, [V(0.3, top + 0.07, 0.24), lie]), tween(0.7, (k) => { courier.flap.rotation.x = OPEN * k; })]);
    await tween(0.6, (k) => { sheet.root.position.set(PAPER.x, SHEET_AT.y + 0.0065 * Math.min(1, k * 3), PAPER.z + 0.115 * k); sheet.root.scale.y = 1 - 0.8 * k; });
    sheet.root.visible = false;
    await tween(0.4, (k) => { courier.flap.rotation.x = OPEN * (1 - k); });
    courier.seal.visible = true;
    sound.play('seal');
    await tween(0.35, (k, t) => courier.seal.scale.set(k * (1 + 0.35 * Math.sin(t * Math.PI)), k * (1 + 0.35 * Math.sin(t * Math.PI)), 1.9 - 0.9 * k));
    await wait(0.35);
    const s = inJar(n);
    fly('jar', 1.3).catch(() => {});
    await carry(c, 1.3, [V(-0.2, top + 0.42, 0.2), over()], s.q);
    await tween(0.42, (_, t) => { c.position.lerpVectors(over(), s.p, t * t); });
    sound.play('drop');
    c.visible = false;
    b.fill(R.left(S()));
    await wait(0.7);
  }

  // The jar is picked up off its stand, shaken and put back
  async function shakeJar() {
    await fly('jar', 1.4);
    if (hall.calm) { sound.play('knock'); await wait(1); return; }
    const LONG = 2.5, stand = b.jar.children.find((m) => m.userData.mat === 'woodDark'), rest = b.jar.position.clone(), pivot = V(0, 0.24, 0), pos = V(), turn = new THREE.Quaternion(), e = new THREE.Euler(), step = THREE.MathUtils.smoothstep;
    const pose = (t) => {
      const up = step(t, 0, 0.45) * (1 - step(t, 1.9, 2.35)), hard = step(t, 0.35, 0.65) * (1 - step(t, 1.6, 1.95)), a = t * 20;
      turn.setFromEuler(e.set(0.05 * up + 0.09 * hard * Math.sin(a + 2), 0, -0.1 * up + 0.2 * hard * Math.sin(a + 0.5)));
      return pos.set(0.055 * hard * Math.sin(a), 0.085 * up + 0.036 * hard * Math.sin(a * 2 + 0.6), 0.02 * hard * Math.sin(a + 1.2));
    };
    const pile = tumble(b.letters.filter((l) => l.visible), (hit) => sound.play('knock', hit)), homes = pile.letters.map((l) => ({ p: l.position.clone(), q: l.quaternion.clone() }));
    let now = 0;
    try {
      await tween(LONG, (_, t) => {
        while (now < t * LONG) { now += pile.step; pose(now); pile.move(pos, turn); }
        pose(now);
        b.jar.quaternion.copy(turn);
        b.jar.position.copy(rest).add(pos).add(pivot).sub(V(0, 0.24, 0).applyQuaternion(turn));
        hall.rig.set?.({ read: 0.9 * step(t, 0, 0.2) * (1 - step(t, 0.8, 1)) }); // nearer the lamp, the paper would burn out white
        stand.quaternion.copy(turn).invert();
        stand.position.copy(rest).sub(b.jar.position).applyQuaternion(stand.quaternion); // the stand stays on the desk
      });
      sound.play('drop');
    } finally {
      for (const o of [b.jar, stand]) o.rotation.set(0, 0, 0);
      b.jar.position.copy(rest); stand.position.set(0, 0, 0);
    }
    const loose = pile.letters.map((l) => ({ p: l.position.clone(), q: l.quaternion.clone() }));
    await tween(0.7, (k) => pile.letters.forEach((l, i) => { l.position.lerpVectors(loose[i].p, homes[i].p, k); l.quaternion.slerpQuaternions(loose[i].q, homes[i].q, k); }));
  }
  // Letter i climbs out of the jar; the rest settle where the state now puts them
  async function lift(i, before) {
    const c = courier.root, s = inJar(before.indexOf(i));
    c.position.copy(s.p); c.quaternion.copy(s.q); c.visible = true;
    b.letters[i].visible = false;
    await carry(c, 0.9, [over()], new THREE.Quaternion());
    b.fill(before.filter((x) => x !== i));
  }
  async function burnLetter(i, before, star) {
    if (!hall) return;
    landing = star; render();
    await shakeJar();
    await lift(i, before);
    fly('hearth', 1.7).catch(() => {});
    const goal = local(HEARTH), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, 0.25, 0.12));
    await carry(courier.root, 1.9, [local(V(-0.6, 1.75, -1.2)), local(V(-2.4, 0.95, -2.75)), goal], turn);
    sound.play('burn');
    hall.rig.set?.({ at: HEARTH.clone().add(V(0, 0.1, 0.35)) });
    await tween(3.4, (_, t) => { hall.burn.value = t; hall.rig.set?.({ fire: 0.25 * Math.sin(t * Math.PI), glow: 0.9 * Math.sin(t * Math.PI) }); });
    courier.root.visible = false;
    hall.burn.value = 0;
    await rise(star);
    await wait(2.2);
  }
  async function unfold(text) {
    opened = true;
    if (!hall) return;
    const i = R.last(S()), stop = STOPS.letter, spot = local(V(...(innerWidth < innerHeight ? { ...stop, ...stop.tall } : stop).look)).add(V(0, 0.035, 0));
    await fly('jar', 1.4);
    await lift(i, [i]);
    sheet.root.visible = false;
    fly('letter', 1.6).catch(() => {});
    hall.rig.set?.({ at: desk.localToWorld(spot.clone()).add(V(-0.45, 0.4, 0.75)) });
    tween(1.6, (k) => hall.rig.set?.({ glow: READING * k, read: k })).catch(() => {});
    await carry(courier.root, 1.6, [spot.clone().add(V(-0.2, 0.08, 0)), spot]);
    sound.play('seal');
    await tween(0.4, (k) => courier.seal.scale.setScalar(1 - k * 0.999));
    await tween(0.5, (k) => { courier.flap.rotation.x = OPEN * k; });
    await letter(text); ink.draw(1);
    sheet.fold(1); sheet.root.rotation.set(Math.PI / 2, 0, 0); sheet.root.position.copy(spot); sheet.root.scale.set(1, 0.2, 1); sheet.root.visible = true;
    sound.play('fold');
    await tween(0.8, (k) => { sheet.root.position.set(spot.x, spot.y + 0.13 * k, spot.z + 0.004); courier.root.position.y = spot.y - 0.1 * k; });
    courier.root.visible = false;
    await tween(1.2, (k, t) => { sheet.root.position.y = spot.y + 0.13 * (1 - k); sheet.root.scale.y = 0.2 + 0.8 * k; sheet.fold(1 - t); });
  }

  /* ---------- page ---------- */
  const show = (id, on) => { $(id).hidden = !on; };
  const say = (text) => { $('status').textContent = text; };
  const dayText = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
  let writing = false; // the visitor is at the desk
  let landing = -1; // the night whose star is still on its way
  function render() {
    const s = S(), phase = R.phase(s), n = s.wishes.length, k = s.burned.length, tonight = R.burnedOn(s, day());
    document.body.dataset.phase = phase;
    show('demo-card', demo);
    show('welcome', !demo && phase === 'write' && !writing);
    show('form', !demo && phase === 'write' && writing);
    show('night', !demo && phase === 'burn');
    show('last', !demo && phase === 'reveal');
    show('nights', phase !== 'write');
    $('begin').textContent = n ? `Go on to wish ${n + 1}` : 'Write the first wish';
    $('count').textContent = `In the jar ${n}/${R.TOTAL}`;
    $('wish-label').textContent = `Wish ${Math.min(n + 1, R.TOTAL)} of ${R.TOTAL}`;
    $('send').disabled = busy || !R.clean($('wish').value);
    show('undo', n > 0 && !busy);
    $('night-title').textContent = busy ? 'Sending a wish up to the dome' : tonight ? `Night ${k} of ${R.NIGHTS} is done` : `Tonight is night ${k + 1} of ${R.NIGHTS}`;
    $('night-text').textContent = busy ? 'No one knows which one it was, not even you.' : tonight ? `Come back and shake the jar tomorrow night. ${R.left(s).length} ${R.left(s).length === 1 ? 'wish is' : 'wishes are'} left.` : 'One wish burns each night, every night, until only one is left.';
    show('shake', !tonight && !busy);
    show('motion', !tonight && !busy && askMotion);
    show('open-last', !opened); $('open-last').disabled = busy;
    show('last-body', opened && !busy);
    $('last-title').textContent = opened && !busy ? 'Twelve wishes are with the stars' : 'The last wish in the jar';
    $('last-wish').textContent = opened && !busy && !demo ? s.wishes[R.last(s)] ?? '' : '';
    $('nights').replaceChildren(...Array.from({ length: R.NIGHTS }, (_, i) => { const li = document.createElement('li'), hit = i !== landing && s.burned[i]; li.className = hit ? 'lit' : ''; li.textContent = i + 1; li.setAttribute('aria-label', hit ? `Night ${i + 1}, burned ${dayText(hit.d)}` : `Night ${i + 1}, not yet`); return li; }));
    $('demo').disabled = $('reset').disabled = busy && !demo;
    show('reset', !demo && (n > 0 || k > 0));
    show('demo', !demo);
    $('warning').textContent = warned; show('warning', warned);
  }
  // Runs one scene; whatever happens, the room ends up matching the state
  async function act(fn) {
    if (busy) return;
    busy = true; render();
    const mine = epoch;
    try { await fn(); } catch (e) { if (e !== STOP) { console.error(e); } }
    if (mine !== epoch) return; // someone else has taken the room over
    busy = false; landing = -1;
    settle(); render();
  }

  $('begin').onclick = () => { writing = true; render(); fly('write').catch(() => {}); $('wish').focus({ preventScroll: true }); };
  $('leave').onclick = () => { if (busy) return; writing = false; render(); fly(null).catch(() => {}); $('begin').focus({ preventScroll: true }); };
  $('wish').oninput = () => { if (!demo) keep({ ...S(), draft: $('wish').value }); $('send').disabled = busy || !R.clean($('wish').value); };
  $('wish').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('form').requestSubmit(); } };
  $('form').onsubmit = (e) => {
    e.preventDefault();
    if (busy || demo) return;
    const text = R.clean($('wish').value);
    load(); // another tab may have written since
    if (!text || R.full(real)) { render(); return; }
    keep(R.add(real, text));
    $('wish').value = '';
    const n = real.wishes.length;
    say(`Wish ${n} is on its way to the jar`);
    act(async () => {
      await write(text, n - 1);
      if (R.full(S())) { writing = false; say('All thirteen are in. The jar is sealed.'); await fly(null, 2.2); } else await fly('write', 1.2);
    });
  };
  $('undo').onclick = () => { if (busy) return; load(); keep(R.undo(real)); $('wish').value = real.draft; settle(); render(); say('Your latest wish is back on the desk'); $('wish').focus({ preventScroll: true }); };
  function tonight() {
    if (busy || demo) return;
    load();
    const before = R.left(real), r = R.burnOne(real, day());
    if (r.i < 0) { render(); return; }
    keep(r.state); // before anything moves: a reload must not draw again
    say(`Night ${real.burned.length}: one envelope is burning, unread`);
    act(async () => { await burnLetter(r.i, before, real.burned.length - 1); say('One wish is now a star on the dome'); await fly(null, 2.4); });
  }
  $('shake').onclick = tonight;
  $('open-last').onclick = () => { load(); if (R.last(real) >= 0) act(async () => { await unfold(real.wishes[R.last(real)]); say('The last wish is open'); }); };

  // A real shake of the phone. iPhones ask first, and only after a tap
  const Motion = window.DeviceMotionEvent, shook = R.shaker();
  let askMotion = typeof Motion?.requestPermission === 'function' && matchMedia('(any-pointer: coarse)').matches; // desktop Chrome has the method but nothing to shake
  const listen = () => addEventListener('devicemotion', (e) => { const a = e.accelerationIncludingGravity; if (a && shook(a.x ?? 0, a.y ?? 0, a.z ?? 0, performance.now()) && R.canBurn(S(), day())) tonight(); });
  if (Motion && !askMotion) listen();
  $('motion').onclick = async () => { try { if (await Motion.requestPermission() === 'granted') { listen(); say('You can shake your phone now'); } } catch { /* refused: the button still works */ } askMotion = false; render(); };

  let picture = '', files = null;
  window.claude?.use?.('downloads').then((d) => { files = d; }).catch(() => {}); // inside a Claude artifact a plain download link is blocked
  $('save').onclick = async () => {
    $('save').disabled = true;
    try {
      const blob = await wallpaper(S().wishes[R.last(S())]);
      URL.revokeObjectURL(picture); picture = URL.createObjectURL(blob);
      $('picture-img').src = picture; $('picture').showModal();
      if (files) await files.save({ filename: 'wish-2027.png', data: blob }).catch(() => {}); // declined: the picture is still on screen to press and hold
      else Object.assign(document.createElement('a'), { href: picture, download: 'wish-2027.png' }).click();
    } catch (e) { console.error(e); say('Could not make the picture. Try again.'); }
    $('save').disabled = false;
  };
  $('picture-close').onclick = () => $('picture').close();

  $('reset').onclick = () => $('confirm').showModal();
  $('confirm').onclose = () => {
    if ($('confirm').returnValue !== 'yes' || demo) return;
    $('confirm').returnValue = '';
    keep(R.blank()); opened = writing = false; $('wish').value = '';
    settle(); render(); fly(null).catch(() => {}); say('Started over');
  };

  /* ---------- sound ---------- */
  let mute = false;
  try { mute = localStorage.getItem(MUTE) === '1'; } catch { /* default */ }
  const soundText = () => { $('sound').textContent = mute ? 'Sound: off' : 'Sound: on'; $('sound').setAttribute('aria-pressed', String(!mute)); };
  $('sound').onclick = () => { mute = !mute; try { localStorage.setItem(MUTE, mute ? '1' : '0'); } catch { /* only for this visit */ } sound.set(!mute); soundText(); };
  // Browsers allow sound only after a touch
  const first = (e) => { if (!mute && e.target !== $('sound')) sound.set(true); };
  for (const type of ['pointerup', 'keydown']) addEventListener(type, first, { once: true });
  addEventListener('visibilitychange', () => { if (!mute && sound.on !== !document.hidden && (sound.on || !document.hidden)) sound.set(!document.hidden); });

  /* ---------- demo: the whole ritual on a borrowed jar ---------- */
  const nextDay = (d) => new Date(Date.parse(d) + 864e5).toISOString().slice(0, 10);
  const STEPS = [
    ['Write one wish at a time', 'Type something you wish for in the year ahead. The first example is “Good health all year”.', 'Send the first', async () => { demo.state = R.add(demo.state, SAMPLES[0]); await write(SAMPLES[0], 0); }],
    ['Fill the jar with thirteen', 'Each one is folded, sealed and dropped in the jar. The demo adds the other twelve.', 'Fill the jar', async () => {
      await fly('jar');
      for (const w of SAMPLES.slice(1)) { demo.state = R.add(demo.state, w); if (hall) b.fill(R.left(demo.state)); sound.play('drop'); await wait(0.2); }
      await wait(0.5);
    }],
    ['The first night', 'Once a night, one envelope is drawn at random and burned unread.', 'Shake the jar', async () => {
      const before = R.left(demo.state), r = R.burnOne(demo.state, demo.day);
      demo.state = r.state; await burnLetter(r.i, before, 0);
    }],
    ['Nights 2 to 12', 'In real life this takes eleven more nights. The demo hurries through, one new star a night.', 'Skip ahead', async () => {
      await fly('dome');
      while (demo.state.burned.length < R.NIGHTS) {
        demo.day = nextDay(demo.day); demo.state = R.burnOne(demo.state, demo.day).state;
        const i = demo.state.burned.length - 1;
        if (hall) b.fill(R.left(demo.state));
        if (i % 3 === 2) sound.play('star');
        render();
        await tween(0.4, (k) => hall.setStar(i, k));
      }
      await wait(0.6);
    }],
    ['The last wish', 'The envelope that remains is never burned. Open it: this one is yours to make happen.', 'Open the envelope', async () => { demo.day = nextDay(demo.day); await unfold(demo.state.wishes[R.last(demo.state)]); }],
    ['The demo is over', 'In the real ritual you can save the last wish as a wallpaper. Your own wishes are just as you left them.', 'Back to my jar', null],
  ];
  function demoCard() {
    const [title, text, label] = STEPS[demo.step];
    $('demo-step').textContent = `Demo ${demo.step + 1}/${STEPS.length}`; $('demo-title').textContent = title; $('demo-text').textContent = text; $('demo-next').textContent = label;
    $('demo-next').disabled = busy;
  }
  // Drops whatever is under way and hands the room to the other jar
  function swap(next) {
    epoch++; demo = next; landing = -1; busy = opened = writing = false; at = undefined;
    settle(); render();
    fly(null, 1.6).catch(() => {});
  }
  $('demo').onclick = () => { if (busy) return; swap({ state: R.blank(), day: '2026-12-25', step: 0 }); demoCard(); $('demo-next').focus({ preventScroll: true }); };
  const endDemo = () => { swap(null); load(); $('wish').value = real.draft; settle(); render(); $('demo').focus({ preventScroll: true }); };
  $('demo-exit').onclick = endDemo;
  $('demo-next').onclick = async () => {
    if (busy) return;
    const run = STEPS[demo.step][3], mine = demo;
    if (!run) { endDemo(); return; }
    const job = act(run);
    demoCard();
    await job;
    if (demo !== mine) return;
    demo.step++; demoCard(); say(STEPS[demo.step][0]);
    $('demo-next').focus({ preventScroll: true });
  };

  addEventListener('storage', (e) => { if (e.key === R.KEY && !busy && !demo) { load(); if (document.activeElement !== $('wish')) $('wish').value = real.draft; if (R.last(real) < 0) opened = false; settle(); render(); } });
  // Midnight may pass while the page is open
  setInterval(() => { if (!busy && !demo && document.activeElement !== $('wish')) render(); }, 30000);
  // Keep the panel above an on-screen keyboard
  const view = window.visualViewport, dodge = () => document.body.style.setProperty('--keys', `${Math.max(0, Math.round(innerHeight - view.height - view.offsetTop))}px`);
  view?.addEventListener('resize', dodge); view?.addEventListener('scroll', dodge);

  load();
  $('wish').value = real.draft;
  soundText(); settle(); render();
}
