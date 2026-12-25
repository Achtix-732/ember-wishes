// Stage 01: flat studio light. Stage 02+: moonlight, fire, lamp and candles.
import * as THREE from 'three';
import { WINDOW, ROOM } from './room.js';
import { NO_AO, hush } from './materials.js';
import { JAR } from './tower.js';

export const MOON = '#5A7BA8', FIRE = '#FF8A3D';

// Point shadows: a 16-tap disc turned per pixel, so a wide penumbra fades instead of stepping. Radius is in shadow texels.
const taps = THREE.ShaderChunk.shadowmap_pars_fragment.match(/vec2 offset = vec2\( - 1, 1 \)[\s\S]*?\( 1\.0 \/ 9\.0 \);/)?.[0];
if (!taps) throw new Error('three changed its point shadow filter; update lights.js');
// The cube face is resolved once and the disc laid out on it, so each tap is a single fetch; written out tap by tap
// because indexing a constant array in a loop costs several times more on Metal.
const tap = (i) => {
  const r = Math.sqrt((i + 0.5) / 16), a = i * 2.39996;
  return `texture2DCompare(shadowMap, home + vec2(.125, .25) * clamp(on + ${(r * Math.cos(a)).toFixed(4)} * ax + ${(r * Math.sin(a)).toFixed(4)} * ay, -1., 1.), dp)`;
};
const sum = (from, to) => Array.from({ length: to - from }, (_, i) => tap(from + i)).join(' + ');
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(taps, `
  // Same atlas layout as cubeToUV(): which face, and where on it
  vec3 av = abs(bd3D); float major = max(av.x, max(av.y, av.z)); vec3 fv = bd3D * (1. - 2. * texelSize.y) / major;
  vec2 on, home;
  if (av.z == major) { on = vec2(fv.z > 0. ? -fv.x : fv.x, fv.y); home = vec2(fv.z > 0. ? 4. : 0., 0.); }
  else if (av.x == major) { float s = sign(fv.x); on = vec2(fv.z * s, fv.y); home = vec2(2. * s, 0.); }
  else { float s = sign(fv.y); on = vec2(fv.x, fv.z * s); home = vec2(2. * s + 2., -2.); }
  home = vec2(.125, .25) * home + vec2(.375, .75);
  float spin = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec2 ax = vec2(cos(spin), sin(spin)) * shadowRadius * texelSize.y / major, ay = vec2(-ax.y, ax.x);
  // The four outermost taps decide first: most pixels are plainly lit or plainly dark and stop there
  shadow = ${sum(12, 16)};
  if (shadow > 0. && shadow < 4.) shadow = (shadow + ${sum(0, 12)}) / 16.;
  else shadow *= .25;`);

// Same shortcut for the moon's 16-tap filter: agree at the corners of the kernel, skip the rest
const soft = /uv -= f \* texelSize;\s*shadow = \(/;
if (!soft.test(THREE.ShaderChunk.shadowmap_pars_fragment)) throw new Error('three changed its soft shadow filter; update lights.js');
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(soft, `uv -= f * texelSize;
  float corners = texture2DCompare(shadowMap, uv - texelSize, shadowCoord.z) + texture2DCompare(shadowMap, uv + 2. * texelSize, shadowCoord.z)
    + texture2DCompare(shadowMap, uv + vec2(-dx, 2. * dy), shadowCoord.z) + texture2DCompare(shadowMap, uv + vec2(2. * dx, -dy), shadowCoord.z);
  if (corners == 0. || corners == 4.) shadow = corners * .25;
  else shadow = (`);

// A lamp behind the surface adds nothing: leave before its shadow lookups and shading. Same picture, less work.
{
  const lit = THREE.ShaderChunk.lights_fragment_begin
    .replace(/(get(?:Point|Spot|Directional)LightInfo\([^;]*\);)/g, '$1 directLight.visible = directLight.visible && dot(geometryNormal, directLight.direction) > 0.;')
    .replace(/RE_Direct\( directLight/g, 'if (directLight.visible) RE_Direct( directLight');
  if ((lit.match(/if \(directLight\.visible\)/g) ?? []).length !== 3) throw new Error('three changed its light loop; update lights.js');
  // three writes every light out in full. Only shadow maps need that; the two dozen small flames share one real loop,
  // which cuts the shader to a fraction of its size and the first visit's compile time with it.
  const flames = /#pragma unroll_loop_start\s+for \( int i = 0; i < NUM_POINT_LIGHTS; i \+\+ \) \{([\s\S]+?)\}\s+#pragma unroll_loop_end/;
  if (!flames.test(lit)) throw new Error('three changed its point light loop; update lights.js');
  const small = (all) => all.replace(flames, (whole, body) => `#if NUM_POINT_LIGHT_SHADOWS > 0
    ${whole.replace('i < NUM_POINT_LIGHTS', 'i < NUM_POINT_LIGHT_SHADOWS')}
    #endif
    for ( int i = NUM_POINT_LIGHT_SHADOWS; i < NUM_POINT_LIGHTS; i ++ ) {
      // Out of reach or behind the surface: on to the next before any real work
      vec3 way = pointLights[ i ].position - geometryPosition; float reach = pointLights[ i ].distance;
      if ( dot( way, geometryNormal ) <= 0. || ( reach > 0. && dot( way, way ) > reach * reach ) ) continue;
      // A dull surface that is not metal shows no glint from a candle flame, so spare it the highlight and keep the plain diffuse term
      float dullness = metalnessFactor < .3 ? smoothstep( .55, .8, material.roughness ) : 0.;
      if ( dullness == 1. ) {
        getPointLightInfo( pointLights[ i ], geometryPosition, directLight );
        reflectedLight.directDiffuse += saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseColor );
        continue;
      }
      vec3 shine = reflectedLight.directSpecular;
      ${body.replace(/#if defined\( USE_SHADOWMAP \)[\s\S]*?#endif/, '')}
      reflectedLight.directSpecular = mix( reflectedLight.directSpecular, shine, dullness ); // fades out, so no edge shows where the shortcut starts
    }`);
  // The first two spots are the sky outside the windows. They cast no shadow, so the wall is worked out here: light
  // reaches a point in the room only if it crossed the wall's face inside the opening.
  THREE.ShaderChunk.lights_fragment_begin = small(lit).replace(/(getSpotLightInfo\([^;]*\);)/, `$1
    #if UNROLLED_LOOP_INDEX < 2
    {
      vec3 at = (vec4(geometryPosition, 0.) * viewMatrix).xyz + cameraPosition, from = (vec4(spotLight.position, 0.) * viewMatrix).xyz + cameraPosition;
      if (at.x > ${ROOM.xl.toFixed(1)}) {
        vec3 cross_ = mix(from, at, (${ROOM.xl.toFixed(1)} - from.x) / (at.x - from.x));
        // Deeper in the room the spill stands in for bounced light, so only what hugs the wall is held to it
        directLight.color *= mix(smoothstep(${(WINDOW.w / 2 + 0.13).toFixed(2)}, ${(WINDOW.w / 2 - 0.05).toFixed(2)}, abs(cross_.z - from.z)) * smoothstep(${(WINDOW.sill - 0.1).toFixed(2)}, ${(WINDOW.sill + 0.05).toFixed(2)}, cross_.y), 1., smoothstep(${(ROOM.xl + 0.3).toFixed(1)}, ${(ROOM.xl + 0.6).toFixed(1)}, at.x));
      }
    }
    #endif
`) + `
  { // Inside the hearth the brick sees only the fire: room and night light fade out there, and the glow falls off up the flue
    vec3 at = (vec4(geometryPosition, 0.) * viewMatrix).xyz + cameraPosition - vec3(-2.55, 0., ${ROOM.zb.toFixed(2)});
    float den = smoothstep(.66, .56, abs(at.x)) * smoothstep(1.5, 1.3, at.y) * smoothstep(.56, .4, at.z);
    reflectedLight.directDiffuse *= mix(vec3(1.), vec3(1.1, .7, .42) * mix(1.4, .3, smoothstep(.15, 1.15, at.y)), den);
    #if defined( RE_IndirectDiffuse )
      irradiance *= 1. - .92 * den;
    #endif
  }`;
}

// Where furniture meets the floor: one box per foot, found from the vertices within 3 cm of the support
function feet(obj, y) {
  const cell = 0.05, hit = new Map(), v = new THREE.Vector3();
  obj.traverse((o) => {
    if (!o.isMesh || NO_AO.has(o.userData.mat)) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
      if (v.y - y < 0.03) { const x = Math.floor(v.x / cell), z = Math.floor(v.z / cell); hit.set(`${x},${z}`, [x, z]); }
    }
  });
  const out = [];
  while (hit.size) {
    const [first] = hit, open = [first[1]], b = [1e9, 1e9, -1e9, -1e9];
    hit.delete(first[0]);
    while (open.length) {
      const [x, z] = open.pop();
      b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], z + 1);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) { const k = `${x + dx},${z + dz}`; if (hit.has(k)) { open.push(hit.get(k)); hit.delete(k); } }
    }
    out.push(b.map((c) => c * cell));
  }
  return out;
}

// Soft dark pools, all in one mesh. Each quad: footprint, height, reach beyond it, strength
function pools(quads) {
  const g = new THREE.BufferGeometry(), pos = [], loc = [], ext = [], idx = [];
  for (const { x0, z0, x1, z1, y, reach, strength } of quads) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, n = pos.length / 3;
    for (const [sx, sz] of [[-1, -1], [-1, 1], [1, 1], [1, -1]]) { const lx = sx * (hx + reach), lz = sz * (hz + reach); pos.push(cx + lx, y + 0.0018, cz + lz); loc.push(lx, lz); ext.push(hx, hz, reach, strength); }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('loc', new THREE.Float32BufferAttribute(loc, 2));
  g.setAttribute('ext', new THREE.Float32BufferAttribute(ext, 4));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'attribute vec2 loc; attribute vec4 ext; varying vec2 p; varying vec4 e; void main(){ p = loc; e = ext; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // Distance to the rounded footprint; corners of the foot's box are eased so round feet stay round
    fragmentShader: `varying vec2 p; varying vec4 e;
      void main(){ float r = min(e.x, e.y) * .8, d = length(max(abs(p) - e.xy + r, 0.)) - r; float a = 1. - smoothstep(-.02, e.z, d); gl_FragColor = vec4(.010, .012, .020, e.w * a * a); }`,
  }));
  mesh.userData.mat = 'contact';
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

export function studio(scene, root) {
  scene.background = new THREE.Color('#6d6d6d');
  scene.add(new THREE.HemisphereLight('#ffffff', '#9a9a9a', 1.5));
  const key = new THREE.DirectionalLight('#ffffff', 1.5);
  key.position.set(4.5, 11, 8);
  key.target.position.set(-0.5, 0, -1);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 });
  Object.assign(key.shadow, { bias: -0.0004, normalBias: 0.012, radius: 5 });
  scene.add(key, key.target);
  // The studio key must reach the floor, so the shell stops casting here
  root.traverse((o) => { if ((o.name.startsWith('room:') && !o.name.endsWith('drape')) || o.name === 'domeStars') o.castShadow = false; });
  // The dome faces down, away from the key: a second light from the floor shows its ribs
  const up = new THREE.DirectionalLight('#ffffff', 0.7);
  up.position.set(2, -6, 5);
  scene.add(up);
  return { update() {}, moon: null };
}

export function night(scene, { props, items, candles, jar }, stage) {
  const dim = stage >= 3 ? 1.35 : 1; // dark oak and damask need more of the soft fill than clay does
  scene.background = new THREE.Color('#05070a');
  scene.fog = new THREE.FogExp2('#1c2d58', 0.045);
  scene.add(new THREE.HemisphereLight('#3f58a0', '#1c1a26', (stage === 2 ? 0.34 : 0.42) * dim));

  // Moonlight enters only through the window openings: walls and ceiling cast shadows
  const moon = new THREE.DirectionalLight('#255cc2', 4);
  const dir = new THREE.Vector3(0.8, -0.66, 0.16).normalize();
  moon.target.position.set(0, ROOM.h / 2, (ROOM.zb + ROOM.zf) / 2);
  moon.position.copy(moon.target.position).addScaledVector(dir, -12);
  moon.castShadow = true;
  // Coarse on purpose: the pool on the floor wants a soft edge, not a stencil
  moon.shadow.mapSize.set(1792, 1536);
  // Covers the whole room: anything outside the frustum would count as lit
  Object.assign(moon.shadow.camera, { left: -7.4, right: 7.4, top: 8.6, bottom: -6.6, near: 1, far: 26 });
  Object.assign(moon.shadow, { bias: -0.0006, normalBias: 0.02, radius: 3 });
  scene.add(moon, moon.target);

  // Sky glow from outside each window: it rims the reveal, tracery and sill on its way in.
  // Spots, not RectAreaLights, which cost a third of the frame.
  for (const z of WINDOW.z) {
    const sky = new THREE.SpotLight(MOON, 52, 0, 1.4, 1, 1.7);
    sky.position.set(ROOM.xl - 1.3, WINDOW.sill + 1.9, z);
    sky.target.position.set(ROOM.xl + 4, WINDOW.sill + 1.2, z);
    scene.add(sky, sky.target);
  }

  // Cool light spilling from the unseen end of the hall, so dark fronts keep their shape
  const back = new THREE.PointLight('#5f7fc8', 1.3 * dim, 0, 1);
  back.position.set(-1.5, 4.6, ROOM.zf - 0.2);
  scene.add(back);

  // A slant of cool light picks the night clock out of the wall behind it
  const slant = new THREE.SpotLight('#86a3cc', 9, 0, 0.34, 1, 1.4);
  slant.position.set(-3.6, 3.9, -0.6);
  slant.target.position.set(-0.1, 2.5, ROOM.zb);
  scene.add(slant, slant.target);

  // Contact shadows: a tight one at each foot, plus a broad pool under anything that shades the floor
  const quads = [];
  const pad = (x0, z0, x1, z1, y, reach, strength) => quads.push({ x0, z0, x1, z1, y, reach, strength });
  for (const [name, pool] of [['armillary', 0.35], ['telescope', 0.25], ['clock', 0.4], ['desk', 0.4], ['chair', 0.4], ['pile1', 0], ['pile2', 0]]) {
    const obj = props[name], y = obj.userData.support, list = feet(obj, obj.position.y);
    for (const [x0, z0, x1, z1] of list) pad(x0, z0, x1, z1, y, 0.11, 0.78);
    if (pool) pad(Math.min(...list.map((f) => f[0])), Math.min(...list.map((f) => f[1])), Math.max(...list.map((f) => f[2])), Math.max(...list.map((f) => f[3])), y, 0.3, pool);
  }
  for (const [o, r] of [[items.lamp, 0.062], [jar, 0.23]]) { // both stand on the desk
    const c = o.getWorldPosition(new THREE.Vector3());
    pad(c.x - r, c.z - r, c.x + r, c.z + r, c.y, 0.06, 0.72);
  }
  for (const [name, hx, hz] of [['sealing', 0.1, 0.057], ['inkwell', 0.1, 0.045], ['board', 0.13, 0.18], ['blanks', 0.078, 0.13]]) {
    const c = items[name].getWorldPosition(new THREE.Vector3());
    pad(c.x - hx, c.z - hz, c.x + hx, c.z + hz, c.y, 0.022, 0.6);
  }
  for (let i = -3; i <= 3; i++) { // the scroll lies at a slant: a row of small pools follows it
    const c = items.scroll.localToWorld(new THREE.Vector3(i * 0.043, 0, 0));
    pad(c.x - 0.018, c.z - 0.012, c.x + 0.018, c.z + 0.012, c.y, 0.026, 0.5);
  }
  // Under the letters in the jar: one for the pile, one for the letter propped before it. scene.js shows them as the jar fills
  jar.userData.shades = [[-0.074, 0.05, 0.03], [0.09, 0.1, 0.02]].map(([z0, z1, reach]) => {
    const m = pools([{ x0: -0.076, x1: 0.08, z0, z1, y: JAR.floor, reach, strength: 0.6 }]);
    m.rotation.y = 0.33; // the turn slot() gives them
    m.renderOrder = 3; // over the glass floor
    jar.add(m);
    return m;
  });
  const contact = pools(quads);
  scene.add(contact);
  // The flame sits right over its own font: that shadow is a hard black disc, so the lamp only gets the contact shadow
  items.lamp.traverse((o) => { o.castShadow = false; });

  const flames = [];
  const point = (color, intensity, pos, { shadow = 0, decay = 2, speed = 1, depth = 0.12, distance = 0, soft = 3 } = {}) => {
    const l = new THREE.PointLight(color, intensity, distance, decay);
    l.position.copy(pos);
    if (shadow) {
      l.castShadow = true;
      l.shadow.mapSize.set(shadow, shadow);
      Object.assign(l.shadow, { bias: -0.0015, normalBias: 0.012, radius: soft });
      l.shadow.camera.near = 0.06;
      l.shadow.camera.far = 16;
    }
    scene.add(l);
    flames.push({ l, base: intensity, speed, depth, seed: flames.length * 13.7 });
    return l;
  };
  const world = (obj, v) => v.clone().applyMatrix4(obj.matrixWorld);
  const mean = (obj, list) => world(obj, list.reduce((a, b) => a.add(b), new THREE.Vector3()).divideScalar(list.length));
  const fp = props.fireplace;
  // The room's key sits at the mouth of the hearth behind a shadow-only screen, so it never flattens the
  // firebox; a low light over the coals models the brickwork instead. Falloff is softer than inverse-square.
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.3), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
  screen.position.set(0, 0.76, 0.5);
  screen.castShadow = true;
  screen.userData.mat = 'screen';
  fp.add(screen);
  const hearth = point(FIRE, 11, world(fp, new THREE.Vector3(0.02, 0.66, 0.98)), { shadow: 1024, decay: 1.45, depth: 0.22, speed: 1.6, soft: 60 });
  // Flames light the chamber they burn in, back wall first
  point(FIRE, stage === 2 ? 1.9 : 2.6, world(fp, new THREE.Vector3(0, 0.62, 0.4)), { depth: 0.26, speed: 2.1, decay: 1.5, distance: 2.6 });
  point('#FFB066', 1.25, world(fp, new THREE.Vector3(-0.92, 2.27, 0.74)), { speed: 0.8 });
  point('#FFB066', 1.05, world(fp, new THREE.Vector3(1.06, 2.27, 0.74)), { speed: 0.9 });
  // Cool light from the viewer's end, set low: the fronts of the chair and desk keep their shape without a warm patch the lamp could not cast
  const front = new THREE.PointLight('#7f9ae0', 1.15, 5.2, 1);
  front.position.set(0.2, 1.3, 3.5);
  scene.add(front);
  const lamp = point('#FFAE62', stage === 2 ? 1.7 : 3.2, world(items.lamp, items.lamp.userData.flame), { shadow: 1024, decay: 2, depth: 0.05, speed: 0.5, soft: 14 });
  Object.assign(lamp.shadow, { bias: -0.0002, normalBias: 0.005 }); // tight (bias counts in shares of 16 m), or small things on the desk lose their shadow
  // Bounce off the page and shade, so the lamp's own shadow keeps some detail
  const above = world(items.lamp, new THREE.Vector3(-0.35, 0.95, 0.3));
  point('#FFB777', 0.5, above, { depth: 0.05, speed: 0.5, distance: 2.2 });
  // The jar is what the room is about: a small light behind it shines through the glass and the letters
  point('#FFC27A', 0.48, world(jar, new THREE.Vector3(0.09, 0.27, 0.13)), { decay: 1.6, depth: 0.05, speed: 0.5, distance: 0.9 });
  // A soft pool on the page being written, so it stays the brightest thing on the desk. Spent before the floor: it casts no shadow
  const reading = new THREE.SpotLight('#FFDCB0', stage === 2 ? 10 : 4.6, 1.9, 0.17, 1, 2), page = world(items.board, new THREE.Vector3());
  reading.position.set(page.x + 0.15, page.y + 1.5, page.z - 0.2);
  reading.target.position.copy(page);
  scene.add(reading, reading.target);
  // Night from the far windows finds the end of the desk that turns away from the lamp
  const side = new THREE.PointLight('#5b82dc', 1.5, 3.6, 1.4);
  side.position.set(page.x + 2.5, 0.95, page.z + 0.7);
  scene.add(side);
  // Two lights stand for the drift of candles and come up as they catch
  const drift = [new THREE.Vector3(-2.2, 3.9, -1.2), new THREE.Vector3(0.9, 3.9, -0.9)].map((p) => { point('#FFB45C', 2.6, p, { decay: 1.4, speed: 0.5, depth: 0.08, distance: 5 }); return flames.at(-1); });
  // The candles nearest the clock and the shelves leave a warm pool on the woodwork behind them
  for (const [x, y, z, k] of [[-0.1, 3.75, -2.85, 0.75], [1.35, 4.0, -2.8, 1.5], [2.75, 3.95, -2.8, 1.15]]) { point('#FFA64E', k, new THREE.Vector3(x, y, z), { speed: 0.6, depth: 0.08, distance: 2.3 }); drift.push(flames.at(-1)); }
  // The night sky painted on the dome has a breath of its own light
  const zenith = new THREE.PointLight('#4068cc', 7.5, 0, 1.2);
  zenith.position.set(-0.4, ROOM.h + 0.35, 0.4);
  scene.add(zenith);
  // Lit only while a letter burns or a star is born
  const spark = point('#FFB060', 0, new THREE.Vector3(-2.5, 0.8, -3), { decay: 1.3, speed: 1.7, depth: 0.25, distance: 4 }), sparkFlame = flames.at(-1);
  const glow = props.bookshelf.userData.glow;
  if (glow) { const g = world(props.bookshelf, glow); g.z += 0.16; point(FIRE, 0.12, g, { speed: 0.3, depth: 0.25, distance: 0.55 }); }

  // Aged surfaces return about half the light clay does; the balance between lamps stays as reviewed
  if (stage >= 3) {
    scene.traverse((o) => { if (o.isLight) o.intensity *= 2.1; });
    for (const f of flames) f.base *= 2.1;
  }

  if (stage >= 3) { // dark oak drinks more than the clay did: the door needs its slant of light back
    slant.intensity *= 1.6; zenith.intensity *= 1.1; zenith.color.set('#86a0d4'); front.intensity *= 2.4; front.color.set('#a8b4dc'); // the paint brings its own blue
  }

  moon.intensity *= 0.72; // the haze adds light of its own
  if (stage === 4) { // and so does bloom
    flames.find((f) => f.l === lamp).base *= 0.87;
  }

  let reading_ = 0; // 1 while the last letter is read: lamp and candles step back for it
  // Smooth layered sines: a slow breath with quicker licks, never a strobe
  const update = (t, amount = 1) => flames.forEach(({ l, base, speed, depth, seed }) => {
    const s = t * speed;
    const f = Math.sin(s * 2.3 + seed) * 0.45 + Math.sin(s * 5.1 + seed * 2.1) * 0.3 + Math.sin(s * 9.7 + seed * 0.7) * 0.25;
    l.intensity = base * (1 + f * depth * amount) * (l === lamp ? 1 - 0.6 * reading_ : l === spark ? 1 : 1 - 0.35 * reading_);
  });
  const PAPERLIGHT = new THREE.Color('#ffe2ba');
  const candlelight = drift.map((f) => f.base), hearthFlame = flames[0], hearthBase = hearthFlame.base;
  // share: how much of the drift is alight; fire: extra heat in the grate
  const set = ({ share, fire, glow: g, at, read }) => {
    if (share !== undefined) drift.forEach((f, i) => { f.base = candlelight[i] * share; });
    if (fire !== undefined) hearthFlame.base = hearthBase * (1 + fire);
    if (g !== undefined) sparkFlame.base = g * (stage >= 3 ? 2.1 : 1);
    if (at) spark.position.copy(at);
    if (read !== undefined) { reading_ = read; hush.value = 1 - 0.5 * read; spark.color.set('#FFB060').lerp(PAPERLIGHT, read); }
  };
  update(0);
  return { update, set, moon, moonDir: dir, hearth, lamp };
}
