// Procedural sound: winter wind, the fire ticking, a quill, paper, wax and glass. No audio files.
let ctx, room, timer;

function noiseBuffer(seconds, brown) {
  const b = ctx.createBuffer(2, ctx.sampleRate * seconds, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = brown ? last * 3.2 : w;
    }
    // Crossfade the ends so the loop has no click
    const f = ctx.sampleRate * 0.25;
    for (let i = 0; i < f; i++) d[i] = d[i] * (i / f) + d[d.length - Math.floor(f) + i] * (1 - i / f);
  }
  return b;
}

function layer(buffer, gain, filters) {
  const src = ctx.createBufferSource(), g = ctx.createGain();
  src.buffer = buffer;
  src.loop = true;
  src.loopEnd = buffer.duration - 0.25;
  g.gain.value = gain;
  let node = src;
  for (const [type, frequency, Q] of filters) {
    const f = ctx.createBiquadFilter();
    Object.assign(f, { type });
    f.frequency.value = frequency;
    f.Q.value = Q;
    node.connect(f);
    node = f;
  }
  node.connect(g).connect(room);
  src.start();
  return g;
}

// A spark in the grate: a short filtered tick
function spark() {
  const t = ctx.currentTime, o = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), len = 0.02 + Math.random() * 0.05;
  o.buffer = spark.noise ??= noiseBuffer(1, false);
  f.type = 'bandpass';
  f.frequency.value = 600 + Math.random() * 1700;
  f.Q.value = 2.5;
  g.gain.setValueAtTime(0.12 * Math.random() ** 2, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  p.pan.value = Math.random() * 0.4 - 0.2;
  o.connect(f).connect(g).connect(p).connect(room);
  o.start(t, Math.random() * 0.8, len + 0.02);
}

function wake() {
  if (!ctx) {
    ctx = new AudioContext();
    room = ctx.createGain(); room.gain.value = 0; room.connect(ctx.destination);
    const brown = noiseBuffer(7, true);
    layer(brown, 0.24, [['lowpass', 420, 0.4]]);
    const wind = layer(brown, 0.14, [['bandpass', 300, 2.6]]), sway = ctx.createOscillator(), depth = ctx.createGain();
    sway.frequency.value = 0.06; depth.gain.value = 0.1;
    sway.connect(depth).connect(wind.gain); sway.start();
  }
  return ctx.resume();
}

// A breath of filtered noise that slides from one pitch to another
function hiss(at, len, type, from, to, gain, q = 0.8) {
  const o = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.buffer = spark.noise ??= noiseBuffer(1, false); o.loop = true;
  f.type = type; f.Q.value = q; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + len * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(f).connect(g).connect(room); o.start(t, Math.random() * 0.7); o.stop(t + len + 0.02);
}
function tone(at, from, to, len, gain) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(room); o.start(t); o.stop(t + len + 0.02);
}
const clink = (at, gain) => { const f = 1700 + Math.random() * 1900; tone(at, f, f, 0.5, gain); tone(at, f * 2.76, f * 2.76, 0.22, gain * 0.35); };
const effects = {
  scratch: () => hiss(0, 0.09 + Math.random() * 0.09, 'bandpass', 2600 + Math.random() * 1400, 4000 + Math.random() * 1300, 0.07, 1.4),
  fold: () => { hiss(0, 0.28, 'lowpass', 600, 3200, 0.16); hiss(0.42, 0.24, 'lowpass', 800, 3000, 0.14); },
  seal: () => { tone(0, 180, 60, 0.2, 0.4); hiss(0, 0.12, 'lowpass', 900, 300, 0.12); },
  drop: () => { hiss(0, 0.14, 'bandpass', 900, 500, 0.2); clink(0.03, 0.07); },
  // Card against glass, louder the harder it lands
  knock: (hit = 0.5) => { hiss(0, 0.07, 'bandpass', 1100 + Math.random() * 500, 600, 0.05 + 0.16 * hit); clink(0, 0.012 + 0.04 * hit); },
  burn: () => { hiss(0, 1.8, 'highpass', 1600, 4200, 0.09); for (let i = 0; i < 14; i++) setTimeout(spark, Math.random() * 1800); },
  star: () => [1046.5, 1318.5, 1568, 2093].forEach((f, i) => { tone(i * 0.13, f, f, 1.6, 0.06); tone(i * 0.13, f * 2.76, f * 2.76, 0.5, 0.015); }),
};

export const sound = {
  on: false,
  async set(on) {
    this.on = on;
    clearInterval(timer);
    if (!on && !ctx) return;
    if (on) { await wake(); if (!this.on) return; timer = setInterval(() => { if (Math.random() < 0.3) spark(); }, 90); }
    room.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, on ? 0.5 : 0.08);
  },
  play(name, ...how) { if (this.on && ctx?.state === 'running') effects[name](...how); },
};
