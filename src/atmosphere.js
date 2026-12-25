// Air in the room: moonbeams ray-marched through the shadow map, glow around flames, dust, and the final grade.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { NOISE, tNoise, clock } from './materials.js';
import { MOON, FIRE } from './lights.js';
import { ROOM, DOME } from './room.js';
import { rng } from './kit.js';

const FULL = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const SHADOW = /* glsl */`
#include <packing>
uniform sampler2D tShadow; uniform mat4 uShadow;
float moonlit(vec3 p){
  vec3 c = (uShadow * vec4(p, 1.)).xyz;
  return step(c.z - .0008, unpackRGBAToDepth(texture2D(tShadow, c.xy)));
}`;

export class AirPass extends Pass {
  constructor(camera, rig, depth) {
    super();
    Object.assign(this, { camera, rig, depth });
    this.half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.march = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: { value: null }, tShadow: { value: null }, uShadow: { value: rig.moon.shadow.matrix }, t: clock, tNoise,
        uProjInv: { value: camera.projectionMatrixInverse }, uCam: { value: camera.matrixWorld }, uMoonDir: { value: rig.moonDir },
        uMoon: { value: new THREE.Color(MOON).multiplyScalar(0.2) }, uFire: { value: new THREE.Color(FIRE) }, uLamp: { value: new THREE.Color('#FFAE62') },
        uHearth: { value: new THREE.Vector4() }, uDesk: { value: new THREE.Vector4() },
      },
      vertexShader: FULL,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uProjInv, uCam; uniform vec3 uMoon, uMoonDir, uFire, uLamp; uniform vec4 uHearth, uDesk; uniform float t;
        ${SHADOW} ${NOISE}
        const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
        // Light scattered towards the eye by haze around a point source, integrated along the ray
        float halo(vec3 o, vec3 d, float len, vec3 p){
          vec3 q = p - o; float b = dot(q, d), h = max(length(q - d * b), .09);
          return (atan((len - b) / h) + atan(b / h)) / h;
        }
        void main(){
          vec4 v = uProjInv * vec4(vUv * 2. - 1., texture2D(tDepth, vUv).r * 2. - 1., 1.);
          vec3 o = uCam[3].xyz, ray = (uCam * vec4(v.xyz / v.w, 1.)).xyz - o;
          float len = min(length(ray), 15.); vec3 d = normalize(ray);
          vec3 far = (mix(vec3(${ROOM.xl.toFixed(1)}, 0., ${ROOM.zb.toFixed(1)}), vec3(${ROOM.xr.toFixed(1)}, ${DOME.top.toFixed(1)}, ${ROOM.zf.toFixed(1)}), step(0., d)) - o) / d;
          len = min(len, min(far.x, min(far.y, far.z)));
          // Ordered 4x4 offsets, removed exactly by the 4x4 blur in the composite
          ivec2 c = ivec2(gl_FragCoord.xy) & 3;
          float j = (BAYER[c.y * 4 + c.x] + .5) / 16.;
          float n = 48., dl = len / n, sum = 0.;
          for (float i = 0.; i < n; i++) {
            vec3 p = o + d * (i + j) * dl;
            float turn = (i + j) * 2.4; // sampled a hand's breadth to either side, so the shaft has a soft edge
            float lit = moonlit(p + .13 * vec3(0., sin(turn), cos(turn)));
            if (lit > 0.) {
              float swirl = .5 + 1.1 * vn(p * vec3(1.5, 1.1, 1.5) + vec3(t * .05, -t * .035, t * .02)) * (.6 + .8 * vn(p * 4. + t * .06));
              sum += swirl * exp(-(p.x - ${ROOM.xl.toFixed(1)}) * .34) * dl;
            }
          }
          float g = dot(d, uMoonDir), phase = .75 + .9 * pow(max(0., -g), 3.) + .35 * g * g;
          gl_FragColor = vec4(uMoon * sum * phase + uFire * uHearth.w * halo(o, d, len, uHearth.xyz) + uLamp * uDesk.w * halo(o, d, len, uDesk.xyz), 1.);
        }`,
    });
    this.mix = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tAir: { value: this.half.texture }, px: { value: new THREE.Vector2() } },
      vertexShader: FULL,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse, tAir; uniform vec2 px;
        void main(){
          vec2 c = (floor(vUv / px) + .5 + sign(fract(vUv / px) - .5) * .5) * px; // nearest texel corner, so four bilinear taps cover the 4x4 pattern exactly
          vec3 a = texture2D(tAir, c + px * vec2(-1., -1.)).rgb + texture2D(tAir, c + px * vec2(1., -1.)).rgb + texture2D(tAir, c + px * vec2(-1., 1.)).rgb + texture2D(tAir, c + px).rgb;
          gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb + a * .25, 1.);
        }`,
    });
    this.quad = new FullScreenQuad();
  }

  setSize(w, h) {
    this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.mix.uniforms.px.value.set(1 / this.half.width, 1 / this.half.height);
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.march.uniforms, { hearth, lamp, moon } = this.rig;
    u.tDepth.value = this.depth();
    u.tShadow.value = moon.shadow.map.texture;
    u.uHearth.value.set(...hearth.position, hearth.intensity * 0.00028);
    u.uDesk.value.set(...lamp.position, lamp.intensity * 0.0005);
    this.quad.material = this.march;
    renderer.setRenderTarget(this.half);
    this.quad.render(renderer);
    this.mix.uniforms.tDiffuse.value = readBuffer.texture;
    this.quad.material = this.mix;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}

// Motes drift everywhere but only show where light reaches them
export function dust(rig, count = 2200) {
  const r = rng('dust'), pos = new Float32Array(count * 3), seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos.set([r.range(ROOM.xl + 0.2, 4.2), r.range(0, 4.4), r.range(ROOM.zb + 0.4, 5.2)], i * 3);
    seed[i] = r();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { t: clock, tShadow: { value: null }, uShadow: { value: rig.moon.shadow.matrix }, uHearth: { value: rig.hearth.position }, uDesk: { value: rig.lamp.position }, uPx: { value: 1 } },
    vertexShader: `attribute float seed; uniform float t, uPx; uniform vec3 uHearth, uDesk; varying vec3 vC; ${SHADOW}
      void main(){
        vec3 p = position;
        p.y = mod(p.y - t * (.010 + .014 * seed), 4.4);
        p += vec3(sin(t * .13 + seed * 40.), .6 * sin(t * .19 + seed * 71.), cos(t * .11 + seed * 23.)) * .16;
        vec3 a = p - uHearth, b = p - uDesk;
        float warm = min(.55, .16 / (dot(a, a) + .15) + .13 / (dot(b, b) + .1));
        float twinkle = .55 + .45 * sin(t * (.5 + seed) + seed * 90.);
        vC = (vec3(.50, .68, .95) * moonlit(p) * 2.2 + vec3(1., .62, .3) * warm * 2.4) * twinkle;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float s = min(.003, (.0065 + .0105 * seed * seed) / -mv.z) * uPx; // never large enough to pass for snow
        gl_PointSize = max(s, 1.6);
        vC *= min(1., s / 1.6) * smoothstep(.5, 1.6, -mv.z);
      }`,
    fragmentShader: 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * pow(max(0., 1. - d), 1.6), 1.); }',
  });
  const points = new THREE.Points(g, m);
  points.name = 'dust';
  points.frustumCulled = false;
  points.onBeforeRender = () => { m.uniforms.tShadow.value = rig.moon.shadow.map?.texture ?? null; };
  return points;
}

// Runs last, on display-referred colour
export const GradeShader = {
  name: 'grade',
  uniforms: { tDiffuse: { value: null }, t: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: FULL,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform float t; uniform vec2 res;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(.2126, .7152, .0722));
      c = mix(vec3(l), c, .92);
      c = mix(c, mix(vec3(l), c, .84), smoothstep(.04, .22, c.b - max(c.r, c.g))); // ultramarine back towards navy
      // Blue-green shadows under amber lights
      c += vec3(-.003, .004, .014) * (1. - smoothstep(0., .3, l));
      c *= mix(vec3(.94, 1., 1.07), vec3(1.04, 1., .93), smoothstep(.08, .6, l));
      c = mix(c, c * c * (3. - 2. * c), .22);
      vec2 p = (vUv - vec2(.5, .48)) * vec2(1.02, .94);
      c *= mix(.92, 1., smoothstep(.9, .34, length(p)));
      c = pow(c, vec3(.94)) + vec3(.008, .007, .009) * (1. - smoothstep(0., .1, l)); // keep form in the deepest corners
      c += (hash(vUv * res + fract(t * 7.) * 113.) - .5) * .018;
      gl_FragColor = vec4(c, 1.);
    }`,
};
