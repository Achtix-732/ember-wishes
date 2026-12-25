// The ritual itself, free of scene and page: thirteen wishes, one burned unread each night, the last one kept.
export const TOTAL = 13, NIGHTS = 12, MAX = 120, KEY = 'ember-wishes-v1';

export const blank = () => ({ v: 1, wishes: [], order: [], burned: [], draft: '' });

// Night changes at midnight in Thailand, wherever the phone is
export const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

const rnd = (n) => { // even odds, without the bias of a bare modulo
  const cap = Math.floor(2 ** 32 / n) * n, a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= cap);
  return a[0] % n;
};
export const shuffle = (list, pick = rnd) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = pick(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

export const clean = (text) => String(text).replace(/\s+/g, ' ').trim().slice(0, MAX);
export const full = (s) => s.wishes.length === TOTAL;
export const left = (s) => s.wishes.map((_, i) => i).filter((i) => !s.burned.some((b) => b.i === i));
export const burnedOn = (s, day) => s.burned.some((b) => b.d === day);
export const canBurn = (s, day) => full(s) && s.burned.length < NIGHTS && !burnedOn(s, day);
export const last = (s) => (full(s) && s.burned.length === NIGHTS ? left(s)[0] : -1);
export const phase = (s) => (!full(s) ? 'write' : last(s) >= 0 ? 'reveal' : 'burn');

export function add(s, text) {
  const wish = clean(text);
  if (!wish || full(s)) return s;
  const wishes = [...s.wishes, wish];
  // The order of burning is drawn once, when the jar is full, and never shown
  return { ...s, wishes, draft: '', order: wishes.length === TOTAL ? shuffle(wishes.map((_, i) => i)) : [] };
}
export function undo(s) {
  if (full(s) || !s.wishes.length) return s;
  return { ...s, wishes: s.wishes.slice(0, -1), draft: s.wishes.at(-1) };
}
// Draws tonight's letter. The caller saves the result before anything moves, so a reload cannot draw twice
export function burnOne(s, day) {
  if (!canBurn(s, day)) return { state: s, i: -1 };
  const i = s.order.find((n) => !s.burned.some((b) => b.i === n));
  return { state: { ...s, burned: [...s.burned, { i, d: day }] }, i };
}

// Whatever comes out of storage is checked before it is trusted; null means it cannot be read as a ritual
export function parse(raw) {
  let s;
  try { s = JSON.parse(raw); } catch { return null; }
  if (!s || s.v !== 1 || !Array.isArray(s.wishes) || !Array.isArray(s.burned) || !Array.isArray(s.order)) return null;
  if (s.wishes.length > TOTAL || s.wishes.some((w) => typeof w !== 'string' || !w.trim())) return null;
  const ids = new Set(s.burned.map((b) => b?.i)), whole = s.wishes.length === TOTAL;
  if (s.burned.length > (whole ? NIGHTS : 0) || ids.size !== s.burned.length) return null;
  if (s.burned.some((b) => !Number.isInteger(b.i) || b.i < 0 || b.i >= TOTAL || !/^\d{4}-\d\d-\d\d$/.test(b.d))) return null;
  const sound = new Set(s.order).size === TOTAL && s.order.every((i) => Number.isInteger(i) && i >= 0 && i < TOTAL);
  return { v: 1, wishes: s.wishes, burned: s.burned.map(({ i, d }) => ({ i, d })), draft: typeof s.draft === 'string' ? s.draft.slice(0, MAX) : '', order: !whole ? [] : sound ? s.order : shuffle(s.wishes.map((_, i) => i)) };
}

// Feeds on acceleration readings; says true once the phone has really been shaken, not merely picked up
export function shaker() {
  let prev = null, peaks = [];
  return (x, y, z, t) => {
    // Compared by direction too: a shake from side to side pulls equally hard both ways
    const jump = prev ? Math.hypot(x - prev[0], y - prev[1], z - prev[2]) : 0;
    prev = [x, y, z];
    if (jump <= 14) return false;
    peaks = [...peaks.filter((p) => t - p < 900), t];
    if (peaks.length < 4) return false;
    peaks = [];
    return true;
  };
}
