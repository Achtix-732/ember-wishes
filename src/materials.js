// Clay for stages 01-02, aged surfaces from stage 03.
import * as THREE from 'three';
import { T, paint } from './paint.js';
import { rng } from './kit.js';

const DOUBLE = new Set(['drape', 'feather', 'fire', 'letter', 'dome']);
const NO_SHADOW = new Set(['sky', 'glass', 'fire', 'flame', 'lampGlass', 'lampShade', 'rug', 'fringe', 'jar', 'domeStar', 'wishStar', 'letter']);
// Transparent things must stay out of the AO depth/normal buffer
export const NO_AO = new Set(['glass', 'fire', 'flame', 'lampGlass', 'fringe', 'sky', 'screen', 'contact', 'jar', 'domeStar']);
const NOT_CLAY = new Set(['glass']);
const EMITTERS = new Set(['fire', 'flame', 'sky', 'ember', 'lampShade', 'lampGlass', 'bookGlow', 'waxLit', 'domeStar', 'wishStar']);
export const lit = { value: 99 }; // how many of the floating candles burn

export const hush = { value: 1 }; // how bright the lamp's own shade and flame look
export const clock = { value: 0 }; // shared time uniform

// Value noise read from a small tiling volume: one filtered lookup instead of eight hashes per octave
const LATTICE = 64;
const cells = new Uint8Array(LATTICE ** 3), roll = rng('noise volume');
for (let i = 0; i < cells.length; i++) cells[i] = roll() * 256;
const volume = new THREE.Data3DTexture(cells, LATTICE, LATTICE, LATTICE);
Object.assign(volume, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, needsUpdate: true });
export const tNoise = { value: volume }; // shared uniform for every shader that includes NOISE

export const NOISE = /* glsl */`
uniform highp sampler3D tNoise;
float h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return texture(tNoise, (i + f + .5) / 64.).r; }
float fbm(vec3 p){ return vn(p) * .5 + vn(p * 2.03 + 7.1) * .27 + vn(p * 4.1 + 3.7) * .15 + vn(p * 8.3) * .08; }
`;

// Adds edge wear, dust on ledges, grime near the floor, water stains, and the hover rim.
function aged(mat, { wear = 0, wearColor = '#a08058', dust = 0.3, grime = 0.4, stain = 0, spine = false, fuzz = false, tinted = false, local = false, fade = 0, sheen = 1, level = false, burns = false, char = false, hover }) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uHover = hover;
    s.uniforms.tNoise = tNoise;
    s.uniforms.uWearColor = { value: new THREE.Color(wearColor) };
    s.uniforms.uAge = { value: new THREE.Vector4(wear, dust, grime, level ? -1 : stain) }; 
    // Uniforms, not constants or #ifs: every program costs a first visit a fifth of a second, so one serves nearly every material
    s.uniforms.uFade = { value: fade };
    s.uniforms.uSheen = { value: sheen };
    s.uniforms.uBurn = burn;
    s.uniforms.uKind = { value: new THREE.Vector4(Number(!(spine || tinted)), Number(fuzz), Number(local), 0) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float wear; uniform vec4 uKind;
        ${spine ? 'attribute float bookId; varying float vBook;' : ''}
        varying float vWear; varying vec3 vWP, vWN, vObj, vNP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vWear = wear; vObj = position; ${spine ? 'vBook = bookId;' : ''}
        mat4 toWorld = modelMatrix;
        #ifdef USE_INSTANCING
          toWorld = modelMatrix * instanceMatrix;
        #endif
        vWP = (toWorld * vec4(position, 1.)).xyz;
        vNP = uKind.z > 0. ? position : vWP; // things that move carry their stains with them
        vWN = mat3(toWorld) * normal;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uHover; uniform vec3 uWearColor; uniform vec4 uAge, uKind; uniform float uFade, uSheen;
        varying float vWear; varying vec3 vWP, vWN, vObj, vNP; ${spine ? 'varying float vBook;' : ''}
        ${NOISE}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        float nA = fbm(vNP * mix(1.7, 5., uKind.z)), nB = fbm(vNP * mix(9., 26., uKind.z));
        ${spine ? `
        // Gilt bands and a title label, varied per book
        float sy = vObj.y + .5, onSpine = step(.46, vObj.z);
        float bands = smoothstep(.012, .006, min(min(abs(sy - .09), abs(sy - .13)), min(abs(sy - .87), abs(sy - .91))));
        bands = max(bands, step(.5, fract(vBook * 7.)) * smoothstep(.01, .005, min(abs(sy - .36), abs(sy - .56))));
        float label = step(.35, fract(vBook * 3.)) * step(.62, sy) * step(sy, .78);
        // Every bindery had its own hand: lettering, a lozenge, ruled lines, or nothing at all
        float hand = fract(vBook * 13.7), lx = vObj.x, ly = (sy - .70) * 9.;
        float glyph = hand < .45 ? step(.5, vn(vec3(lx * mix(7., 15., fract(vBook * 23.)), floor(sy * mix(34., 60., fract(vBook * 5.))) * 3.7, vBook * 40.))) * step(.3, fract(sy * mix(34., 60., fract(vBook * 5.))))
          : hand < .65 ? smoothstep(.06, .03, abs(abs(lx) * 1.1 + abs(ly) - .26)) + step(abs(lx) * 1.1 + abs(ly), .09)
          : hand < .85 ? step(.62, fract(sy * 26.)) * step(abs(lx), .33) : 0.;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .35, label * onSpine);
        float gilt = onSpine * max(bands, label * glyph * step(.655, sy) * step(sy, .745)) * smoothstep(.25, .6, nB + .15);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .31, .11), gilt);
        metalnessFactor = mix(metalnessFactor, .85, gilt); roughnessFactor = mix(roughnessFactor, .38, gilt);
        diffuseColor.rgb = mix(diffuseColor.rgb, uWearColor, .5 * smoothstep(.47, .5, abs(sy - .5)) * nB);` : ''}
        ${spine ? '' : `
        #if defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR )
          roughnessFactor += (vColor.g - .96) * .9 * uKind.x; // no two boards kept the same polish
        #endif`}
        // Worn arrises are millimetres wide: once one is thinner than a pixel it would only twinkle, so it fades out instead
        float worn = vWear * smoothstep(.013, .003, length(fwidth(vWP)));
        float edge = max(worn, 0.) * smoothstep(.3, .62, nB) * uAge.x;
        diffuseColor.rgb = mix(diffuseColor.rgb, uWearColor, edge);
        roughnessFactor = mix(roughnessFactor, .5, edge * .6);
        // A near-black wear colour means dirt packed into the joint, not bare wood: it kills the sheen
        diffuseColor.rgb *= 1. - .72 * max(-vWear, 0.); roughnessFactor = mix(roughnessFactor, .86, max(-vWear, 0.)); // negative wear: the bottom of a fold
        float packed = max(worn, 0.) * step(uWearColor.r, .01);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.050, .041, .032) * nB, packed * .85); roughnessFactor = mix(roughnessFactor, 1., packed);
        // Patina on brass, gilt and iron: soft clouds that settle in hollows and on undersides, while proud edges stay rubbed bright
        if (metalness > .5) {
          float cloud = fbm(vNP * 21.) * .62 + nB * .38 + .13 * (1. - normalize(vWN).y) - .3 * max(vWear, 0.) + .4 * max(-vWear, 0.), patina = smoothstep(.46, .82, cloud);
          diffuseColor.rgb = mix(diffuseColor.rgb * 1.06, diffuseColor.rgb * vec3(.36, .33, .22), patina * .85);
          roughnessFactor = mix(roughnessFactor, .72, patina * .8); metalnessFactor *= 1. - .3 * patina;
        }
        // Sun-bleached cloth: colour drains away in patches, never all at once
        diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.3, .59, .11)) * vec3(1.18, 1., .8) + .006, uFade * (.45 + 1.1 * nA));
        float flat_ = uAge.w < 0. ? smoothstep(.006, .015, length(fwidth(vWP))) * step(.3, vWN.y) : 0.;
        float up = max(flat_, smoothstep(.72, .97, normalize(vWN).y));
        // Dust lies thickest along the walls, where nobody walks
        float edgeOfRoom = (1. - uKind.z) * (1. - smoothstep(.05, .95, min(vWP.x + 5., vWP.z + 4.)));
        float dusty = min(1., up * (.4 + .6 * smoothstep(.32, .62, nA)) * (.7 + .3 * nB) * uAge.y * (1.25 + edgeOfRoom));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27, .235, .185), dusty);
        roughnessFactor = mix(roughnessFactor, .97, dusty); metalnessFactor *= 1. - dusty * .8;
        float low = exp(-max(vWP.y, 0.) * 5.) * (1. - up) * (.5 + nA);
        diffuseColor.rgb *= 1. - uAge.z * low;
        diffuseColor.rgb *= .78 + .44 * nA;
        // Soot licking out of the hearth, thickest over the crown of its arch
        vec3 fromFire = (vWP - vec3(-2.55, 1.12, -3.45)) * vec3(1.2, vWP.y > 1.12 ? .72 : .95, 1.);
        float soot = smoothstep(1.2, .5, length(fromFire) + (nB - .5) * .7);
        // Ash drifted over the slab in front of the grate
        soot = max(soot, up * smoothstep(1., .25, length((vWP - vec3(-2.55, .15, -3.35)) * vec3(1.1, 1., 1.5)) + (nB - .5) * .8));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.115, .095, .085), soot * .82);
        roughnessFactor = mix(roughnessFactor, .97, soot * .8);
        ${stain ? `
        // Damp creeping from the ceiling, faded sunlit patches, tide lines
        float run = fbm(vec3(vWP.x * 3.2, vWP.y * .35, vWP.z * 3.2));
        float damp = smoothstep(.42, .7, run + smoothstep(2.6, 5.2, vWP.y) * .36 - .02);
        float tide = smoothstep(.035, 0., abs(damp - .5)) ;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.5, .44, .34), damp * uAge.w);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .085, .045), tide * .35 * uAge.w);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.19, .17, .115), smoothstep(.5, .75, fbm(vWP * 1.1 + 20.)) * .4 * uAge.w);
        // Gilding rubbed off in patches, and the joints between hung lengths
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.020, .028, .052), smoothstep(.45, .66, fbm(vWP * 2.3 + 40.)) * .55);
        float along = (vWP.x + vWP.z) / .5, joint = abs(fract(along + .25) - .5);
        diffuseColor.rgb *= 1. - .45 * smoothstep(.007, .002, joint) * (.5 + nB);
        roughnessFactor = mix(roughnessFactor, .97, damp * .7);` : ''}
        // Pile: threads up close, melting into the plain colour with distance; light catches the nap at a glance
        if (uKind.y > 0.) {
        float far = length(vViewPosition), close = smoothstep(5.5, 1.2, far);
        vec3 th = vNP * vec3(330., 210., 330.);
        float pile = vn(th) * .65 + vn(th * 2.3) * .35;
        diffuseColor.rgb *= mix(1., .5 + pile, close * .9) * (.86 + .28 * vn(vNP * 46.));
        // Seen edge on, the tips of the pile catch the room
        float nap = pow(1. - abs(dot(normalize(vWN), normalize(cameraPosition - vWP))), 2.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.9 + vec3(.02, .026, .04), nap * .7);
        roughnessFactor = 1.;
        }
        // Years of ash trodden into the slab
        float slab = up * step(.05, vWP.y) * step(vWP.y, .2) * step(abs(vWP.x + 2.55), 1.4) * step(vWP.z, -2.2);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.42, .41, .41) * (.85 + .3 * nB), slab);
        // Bricks behind the fire: soot from the flames upward, brick showing only low down where it burns clean
        float flue = smoothstep(.66, .58, abs(vWP.x + 2.55)) * smoothstep(-3.42, -3.56, vWP.z) * smoothstep(1.6, 1.5, vWP.y);
        flue *= .3 + .7 * smoothstep(.35, .95, vWP.y + (nB - .5) * .7);
        // and a ragged tongue of it up the face of the arch
        float lick = step(-3.56, vWP.z) * smoothstep(.62, .16, length((vWP - vec3(-2.55, 1.3, -3.4)) * vec3(1.3, .9, 1.)) + (nB - .5) * .7);
        float black = max(flue, lick);
        diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(.33)) * vec3(.36, .31, .28) * (1. - .55 * lick), black);
        roughnessFactor = mix(roughnessFactor, 1., black);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  reflectedLight.directSpecular *= uSheen; reflectedLight.indirectSpecular *= uSheen;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // Joints between boards and cords on the rug: thinner than a pixel, they turn to dotted lines, so far off the floor is simply flat
        if (uAge.w < 0.) normal = normalize(mix(normal, normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), flat_));
        if (uHover > .001) {
          float rim = pow(1. - saturate(dot(normalize(vViewPosition), normal)), 3.);
          // The outline comes from highlight.js; the surface itself only warms a little
          totalEmissiveRadiance += uHover * (vec3(1., .56, .2) * (rim * .1 + max(vWear, 0.) * .035) + diffuseColor.rgb * vec3(1., .6, .32) * .34);
        }`);
    // Charred logs glow in their cracks
    if (char) s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float t;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float crack = smoothstep(.05, .0, abs(fbm(vNP * vec3(13., 26., 26.)) - .5)) * smoothstep(.36, .62, vn(vNP * 11. + t * .15));
        totalEmissiveRadiance += vec3(2.4, .36, .03) * crack;`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= .3; reflectedLight.directSpecular *= .3;'); // the fire's own lamp hangs a hand above them
    if (char) s.uniforms.t = clock;
    // Burning eats in from the lower edge: a glowing rim, a scorched band behind it, nothing where it has passed
    if (burns) s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBurn;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float front = (vObj.y + .075) / .15 + (fbm(vObj * 60.) - .5) * .5 - uBurn * 1.7 + .28;
        diffuseColor.rgb *= mix(.45, 1., smoothstep(.15, 1., distance(vWP, vec3(-2.55, .42, -3.5)))); // held against the flames, cream paper would bleach to a white card
        if (uBurn > 0.) { if (front < 0.) discard; diffuseColor.rgb *= smoothstep(.02, .38, front); }`)
      .replace('#include <opaque_fragment>', 'if (uBurn > 0.) outgoingLight += vec3(6., 1.7, .25) * smoothstep(.07, 0., front);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => `aged ${spine} ${stain > 0} ${burns} ${char}`;
  return mat;
}

export const emitters = {
  fire: () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { t: clock, tNoise }, // covers part of what is behind it, or a pale firebox bleaches it
    vertexShader: 'varying vec2 vUv; varying float vSeed; void main(){ vUv = uv; vSeed = normal.x * 7.; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; p.z += .14; vec4 near_ = projectionMatrix * p; gl_Position.z = near_.z / near_.w * gl_Position.w; }', // sorted a hand nearer than drawn: the logs never slice it
    fragmentShader: `uniform float t; varying vec2 vUv; varying float vSeed; ${NOISE}
      void main(){
        vec2 p = vUv; float n = fbm(vec3(p.x * 3.4 + vSeed, p.y * 2.6 - t * 1.5, t * .35 + vSeed));
        float sway = (vn(vec3(p.y * 2. - t * 1.1, vSeed, 1.)) - .5) * .34 * p.y;
        float x = abs(p.x - .5 + sway) * 2.;
        float half_ = mix(.9, .03, pow(p.y, .85)) * smoothstep(-.12, .16, p.y);
        float a = smoothstep(1., .35, x / max(half_, .001) + (n - .42) * 1.5) * smoothstep(1., .72, p.y) * smoothstep(.02, .3, p.y);
        float core = smoothstep(.35, 1., a) * (1. - p.y * .75);
        vec3 c = mix(vec3(.95, .13, .015), vec3(1., .33, .04), smoothstep(.1, .8, a)); c = mix(c, vec3(1., .44, .07), core);
        c = mix(c, vec3(1., .2, .02), smoothstep(.3, .85, p.y) * .75); // tips cool to red
        gl_FragColor = vec4(c * a * (.6 + core * .55), a * .55);
      }`,
  }),
  // Blue and thin where it leaves the wick, white-gold at its heart, orange at the tip and along its edge
  flame: () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `varying float vUp, vFace; void main(){
      mat4 m = modelViewMatrix;
      #ifdef USE_INSTANCING
        m = modelViewMatrix * instanceMatrix;
      #endif
      vec4 p = m * vec4(position, 1.); vUp = uv.y / .068; vFace = abs(dot(normalize(mat3(m) * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }`,
    fragmentShader: `varying float vUp, vFace; void main(){
      float up = clamp(vUp, 0., 1.), heart = smoothstep(.25, .95, vFace) * smoothstep(1., .55, up);
      vec3 c = mix(vec3(1.7, .5, .05), vec3(3.4, 1.9, .55), heart);
      c = mix(vec3(.16, .3, 1.1), c, smoothstep(.1, .42, up));
      gl_FragColor = vec4(c, smoothstep(.0, .55, vFace) * mix(.35, 1., smoothstep(.05, .4, up))); }`,
  }),
  ember: () => {
    const m = new THREE.MeshStandardMaterial({ color: '#0b0706', roughness: 1 });
    m.onBeforeCompile = (s) => {
      s.uniforms.t = clock;
      s.uniforms.tNoise = tNoise;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform float t; varying vec3 vP; ${NOISE}`)
        .replace('#include <emissivemap_fragment>', 'float heat = smoothstep(.42, .72, fbm(vP * 21. + vec3(0., -t * .12, t * .1))); totalEmissiveRadiance += mix(vec3(.05, .004, .0), vec3(1.5, .2, .02), heat) * (.6 + heat * .9);');
    };
    return m;
  },
  sky: (map) => {
    const m = new THREE.MeshBasicMaterial({ map });
    m.color.setScalar(1.3);
    return m;
  },
  // Opal glass: brightest level with the flame, deepening to amber at the crown, darker where it turns away
  lampShade: () => new THREE.ShaderMaterial({
    uniforms: { hush },
    side: THREE.DoubleSide,
    vertexShader: 'varying vec3 vN, vV, vO; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -p.xyz; vO = position; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float hush; varying vec3 vN, vV, vO; void main(){
      float h = clamp((vO.y - .352) / .14, 0., 1.), face = abs(dot(normalize(vN), normalize(vV)));
      vec3 c = mix(vec3(1.25, .66, .24), vec3(.42, .145, .03), smoothstep(.05, 1., h));
      gl_FragColor = vec4(c * hush * mix(.42, 1.15, smoothstep(0., .9, face)), 1.); }`,
  }),
  // Candles: light soaks down through the wax from the flame
  waxLit: (aged) => {
    const m = new THREE.MeshStandardMaterial({ color: aged ? '#7d6341' : '#a8a8a8', roughness: 0.52 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uLit = lit;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float wear, order; uniform float uLit; varying float vH, vOn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = wear; vOn = clamp(uLit - order, 0., 1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH, vOn;')
        .replace('#include <emissivemap_fragment>', 'float soak = smoothstep(.38, 1., vH); if (vH > 1.005) { diffuseColor.rgb = vec3(.012, .009, .007); } else totalEmissiveRadiance += (vec3(.10, .05, .02) + vec3(1.15, .5, .14) * soak * soak * soak) * vOn;');
    };
    return m;
  },
  lampGlass: () => new THREE.MeshStandardMaterial({ color: '#ffcf96', roughness: 0.1, transparent: true, opacity: 0.28, emissive: '#ff9640', emissiveIntensity: 0.6, depthWrite: false }),
  // Small gilt stars on the dome, each breathing on its own beat
  domeStar: () => new THREE.ShaderMaterial({
    uniforms: { t: clock },
    vertexShader: 'attribute float order; uniform float t; varying float vB; void main(){ vB = .35 + .65 * pow(.5 + .5 * sin(t * (.3 + fract(order) * .7) + order * 9.), 2.); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying float vB; void main(){ gl_FragColor = vec4(vec3(1., .74, .38) * (.4 + 1.05 * vB), 1.); }',
  }),
  // The twelve: dull bronze until their wish is given away
  wishStar: () => new THREE.MeshStandardMaterial({ color: '#c0935a', roughness: 0.48, metalness: 0.6, emissive: '#ffc36a', emissiveIntensity: 0 }),
  bookGlow: () => new THREE.MeshStandardMaterial({ color: '#8a4a1c', roughness: 0.6, emissive: '#ff8a3d', emissiveIntensity: 1.0 }),
};

// Winter window: frost creeping in from the leads, snow falling beyond in three depths
const snowGlass = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { t: clock, tNoise },
  vertexShader: 'varying vec2 vP; void main(){ vP = vec2(position.x + position.z, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: `uniform float t; varying vec2 vP; ${NOISE}
    void main(){
      float a = 0.;
      for (int i = 0; i < 3; i++) {
        float f = float(i), k = 7. + f * 6.; // nearer flakes are larger and faster
        vec2 q = vP * k + vec2(sin(t * (.3 + f * .1) + vP.y * 2.) * .5 + t * .16, t * (1.5 + f * .35));
        q.y += 7. * fract(sin(floor(q.x) * 12.9898 + f * 4.1) * 437.58); // every column falls out of step with its neighbours
        vec2 c = floor(q), g = fract(q) - .5; float id = h3(vec3(c, f + 1.)), size = mix(.05, .19, fract(id * 73.) * fract(id * 73.));
        g += (vec2(fract(id * 17.), fract(id * 41.)) - .5) * (1. - 2. * size);
        a += smoothstep(size, size * .2, length(g)) * step(.5, id) * (.95 - f * .2);
      }
      // Frost: ferns of ice growing up from the sill, a breath of it everywhere
      float fern = fbm(vec3(vP * 9., 2.)) + .45 * fbm(vec3(vP * vec2(46., 30.) + fbm(vec3(vP * 6., 5.)) * 9., 4.));
      float frost = smoothstep(.34, -.12, (vP.y - 1.45) * .8 - (fern - .55) * .62) + .10 * smoothstep(.55, .95, fern);
      gl_FragColor = vec4(vec3(.72, .84, 1.) * (a * .95 + frost * .5), clamp(a * .8 + frost * .55, 0., .92));
    }`,
});

// Clear glass: almost nothing face on, solid where it turns away or catches a light
let pane = null;
const clearGlass = () => {
  if (pane) return pane;
  pane = new THREE.MeshStandardMaterial({ color: '#5f706e', transparent: true, opacity: 0.02, roughness: 0.15, metalness: 0, depthWrite: false }); // any sharper, and the texels of the reflection show as squares
  pane.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      float turn = pow(1. - saturate(dot(normal, normalize(vViewPosition))), 2.6);
      vec3 glint = max(reflectedLight.directSpecular + reflectedLight.indirectSpecular - .1, 0.); // a faint sheen all over would read as milk
      diffuseColor.a = saturate(diffuseColor.a + turn * .5 + max(glint.r, max(glint.g, glint.b)) * .6);
      glint = min(glint, 1.); // a glint, not another lamp for the bloom to find
      gl_FragColor = vec4(min(outgoingLight, .7) + glint * .3 + turn * vec3(.17, .20, .24), diffuseColor.a);`);
  };
  return pane;
};

function library() {
  const oak = T.wood('oak', '#271a11', '#553c29', { gloss: 0.58, dull: 0.84 }), walnut = T.wood('walnut', '#2a190f', '#74492e', { gloss: 0.42, dull: 0.66, metres: [0.6, 1], w: 1024, rings: 6, fine: 4, hairs: 0.6 });
  const floor = T.wood('floor', '#1b120c', '#5b3f2a', { gloss: 0.46, dull: 0.72, rings: 4, metres: [0.42, 1.5], scuffs: 2.2, hairs: 0.75 });
  const panel = T.wood('panel', '#1c120c', '#503522', { gloss: 0.5, dull: 0.8 }), raw = T.wood('raw', '#3d3022', '#85704f', { gloss: 0.82, dull: 0.96 });
  const st = T.stone(), brass = T.metal('brass', '#a07a48', '#3a2c1c', { lo: 0.3, hi: 0.7 }), iron = T.metal('iron', '#3a3734', '#4a2c1c', { lo: 0.42, hi: 0.88 }), gold = T.metal('gold', '#b5813f', '#43301a', { lo: 0.32, hi: 0.7 });
  const page = T.paper('page'), cream = T.paper('cream', '#c9bc9c', 0.12), hide = T.leather('hide', '#22335c', { gloss: 0.46, dull: 0.72 }), green = T.leather('green', '#2a3038'), red = T.leather('red', '#5a3018', { gloss: 0.7, dull: 0.9 }), blue = T.leather('blue', '#1f2f55');
  const W = { wear: 0.5, wearColor: '#86694a' };
  return {
    wood: [oak, { bumpScale: 0.006 }, W],
    woodDark: [walnut, { bumpScale: 0.0018 }, { wear: 0.6, wearColor: '#8a6242', dust: 0.3 }],
    panel: [panel, { bumpScale: 0.003 }, { ...W, grime: 0.6 }],
    floor: [floor, { bumpScale: 0.006 }, { wear: 0.3, wearColor: '#0d0806', dust: 0.42, grime: 0, level: true }],
    log: [raw, { bumpScale: 0.02, color: '#2b211b' }, { dust: 0, char: true }],
    logEnd: [raw, { bumpScale: 0.01, color: '#a57f58' }, { dust: 0 }],
    wallpaper: [T.damask(), { bumpScale: 0.0016 }, { stain: 1, dust: 0, grime: 0 }],
    dome: [T.plaster(), { bumpScale: 0.004 }, { dust: 0, grime: 0 }],
    stone: [st, { bumpScale: 0.012 }, { wear: 0.55, wearColor: '#a29a8c', dust: 0.4, grime: 0.5 }],
    brick: [T.brick(), { bumpScale: 0.02 }, { dust: 0, grime: 0.2 }],
    brass: [brass, { bumpScale: 0.0012, metalness: 0.92 }, { wear: 0.6, wearColor: '#c9a468', dust: 0.3, grime: 0.3 }],
    gold: [gold, { bumpScale: 0.002, metalness: 0.88 }, { wear: 0.55, wearColor: '#dcae68', dust: 0.35 }],
    iron: [iron, { bumpScale: 0.003, metalness: 0.7 }, { wear: 0.5, wearColor: '#7b746c', dust: 0.3 }],
    lead: [iron, { bumpScale: 0.002, metalness: 0.45, color: '#8d8f94' }, { wear: 0.4, wearColor: '#9a9da3', dust: 0.4 }],
    leather: [hide, { bumpScale: 0.004 }, { wear: 0.34, wearColor: '#5a6a92', dust: 0.2 }],
    velvet: [T.cloth('nap', '#24386e', [0.35, 0.35]), { bumpScale: 0.001, envMapIntensity: 0.3 }, { fuzz: true, dust: 0.12, grime: 0.5 }],
    leatherGreen: [green, { bumpScale: 0.003 }, { wear: 0.6, wearColor: '#7e7350' }],
    leatherRed: [red, { bumpScale: 0.0018 }, { wear: 0.28, wearColor: '#8a6040', dust: 0.42 }],
    leatherBlue: [blue, { bumpScale: 0.003 }, { wear: 0.6, wearColor: '#77705e' }],
    book: [T.leather('bookhide', '#e2e2e2', { gloss: 0.5, dull: 0.86 }), { bumpScale: 0.002 }, { spine: true, wearColor: '#7f6a4e', dust: 0.5 }],
    pages: [T.leaves(), { bumpScale: 0.0015 }, { dust: 0.3 }],
    baize: [blue, { bumpScale: 0.0026, color: '#aab6d8' }, { dust: 0.1 }],
    folder: [page, { bumpScale: 0.001, color: '#b98d5c' }, { wear: 0.5, wearColor: '#d0b385' }],
    cream: [cream, { bumpScale: 0.0006, color: '#d3cdc2' }, { dust: 0, grime: 0 }],
    ribbon: [T.cloth('ribbon', '#22407c'), { bumpScale: 0.001 }, { dust: 0.2 }],
    drape: [T.cloth('velvet', '#1d2c58', [0.35, 0.35]), { bumpScale: 0.0012, envMapIntensity: 0.25 }, { fuzz: true, dust: 0.2, grime: 0.5 }],
    rug: [T.rug(), { bumpScale: 0.006, envMapIntensity: 0.3 }, { fuzz: true, dust: 0.2, grime: 0 }],
    rugEdge: [T.cloth('rugedge', '#18213c'), { bumpScale: 0.002, envMapIntensity: 0.3 }, { fuzz: true, dust: 0.2, grime: 0, level: true }],
    fringe: [T.cloth('fringe', '#7d6a48'), { bumpScale: 0.002 }, { dust: 0.2, grime: 0 }],
    portrait: [T.painting(), { bumpScale: 0.0015 }, { dust: 0.1, grime: 0 }],
    dialFace: [blue, { bumpScale: 0.001, color: '#9fb0dc', roughness: 0.8 }, { dust: 0.05, grime: 0 }],
    ivory: [page, { bumpScale: 0.0004, color: '#d8ccac', roughness: 0.42 }, { wear: 0.4, wearColor: '#7d6a48', dust: 0.32 }],
    coal: [null, { color: '#100d0c', roughness: 0.95 }, { dust: 0.25 }],
    ink: [null, { color: '#0a0d12', roughness: 0.12 }, { dust: 0.1 }],
    feather: [null, { color: '#d9d2c2', roughness: 0.9 }, { dust: 0.05 }],
    quillShaft: [null, { color: '#b7ab90', roughness: 0.6 }, { dust: 0 }],
    sealWax: [null, { color: '#10255c', roughness: 0.34 }, { dust: 0, grime: 0 }],
    sealGold: [null, { color: '#c08a4c', roughness: 0.42, metalness: 0.8 }, { dust: 0, grime: 0 }],
  };
}

// Plain materials read these, so they can share a program with the painted ones
const dot = (rgba, colorSpace) => Object.assign(new THREE.DataTexture(new Uint8Array(rgba), 1, 1), { colorSpace, needsUpdate: true });
const BLANK = { map: dot([255, 255, 255, 255], THREE.SRGBColorSpace), data: dot([128, 255, 0, 255], THREE.NoColorSpace) };

let lib = null;
// Call first, so the workers paint while the room is being built
export function prepare(stage) {
  if (stage < 3) return;
  lib = library();
  paint();
}

export const burn = { value: 0 }; // 0 whole .. 1 ash, for the letter being given away
export function applyMaterials(root, stage, sheetMap) {
  const clay = new THREE.MeshStandardMaterial({ color: '#A8A8A8', roughness: 0.85 });
  const clay2 = clay.clone();
  clay2.side = THREE.DoubleSide;
  const clayPaper = clay2.clone();
  clayPaper.color.set('#C4C4C4'); // the sheet lies flat on its board: one step lighter, or it cannot be told apart
  const shell = new THREE.MeshStandardMaterial({ color: '#c8c8c8', roughness: 0.5, transparent: true, opacity: 0.2, depthWrite: false });
  shell.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.2); diffuseColor.a = .05 + .85 * rim; outgoingLight += rim * mix(vec3(.12, .24, .62), vec3(.6, .3, .1), smoothstep(-.5, .5, normal.x));\n#include <opaque_fragment>'); }; // walls show at their edges, as glass does
  const letter = new THREE.MeshStandardMaterial({ map: sheetMap, color: '#c4bfb6', roughness: 0.9, side: THREE.DoubleSide });
  const cache = new Map(), none = { value: 0 };
  const emit = new Map();
  root.traverse((o) => {
    const name = o.userData.mat;
    if (!name) return;
    // The student moves and the candles bob, so neither may be baked into the static shadow maps
    o.castShadow = !NO_SHADOW.has(name) && !o.userData.moving;
    o.receiveShadow = name !== 'sky';
    if (stage === 1 || (stage === 2 && !EMITTERS.has(name))) {
      o.material = name === 'jar' ? shell : name === 'letter' ? clayPaper : DOUBLE.has(name) ? clay2 : clay;
      if (name === 'jar') o.renderOrder = 2;
      if (o.isInstancedMesh) o.instanceColor = null;
      if (NOT_CLAY.has(name) || (stage === 1 && name === 'fire')) o.visible = false;
      return;
    }
    if (EMITTERS.has(name)) {
      if (name === 'wishStar') { o.material = emitters.wishStar(); return; } // each is lit on its own
      if (!emit.has(name)) emit.set(name, emitters[name](name === 'sky' ? T.nightSky(Boolean(lib)) : Boolean(lib)));
      o.material = emit.get(name);
      if (name === 'fire') o.renderOrder = 3;
      return;
    }
    if (name === 'glass') { o.material = snowGlass(); o.renderOrder = 1; return; }
    if (name === 'letter') { o.material = letter; return; }
    if (name === 'jar') { o.material = clearGlass(); o.renderOrder = 2; return; }
    const hover = none, local = Boolean(o.userData.moving), vertexColors = Boolean(o.geometry.attributes.color);
    const key = `${name}|${local}|${Boolean(o.userData.burns)}|${vertexColors}`;
    if (!cache.has(key)) {
      const def = lib[name];
      if (!def) throw new Error(`no material for "${name}"`);
      const [t, params, age] = def;
      const m = new THREE.MeshStandardMaterial({ vertexColors, roughness: 1, side: DOUBLE.has(name) ? THREE.DoubleSide : THREE.FrontSide, map: t?.map ?? BLANK.map, ...params });
      m.bumpMap = m.roughnessMap = t?.data ?? BLANK.data;
      cache.set(key, aged(m, { ...age, hover, local: local || age.local, burns: Boolean(o.userData.burns) }));
    }
    o.material = cache.get(key);
  });
}
