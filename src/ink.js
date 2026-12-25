// The sheet of letter paper as a picture: whole shaped lines are drawn once and uncovered by a moving edge,
// because a wish may be in Thai, whose vowels and tone marks fall apart when letters are drawn one at a time.
import * as THREE from 'three';
import { rng } from './rng.js';

const W = 616, H = 1200, PAD = 58, FONT = (px) => `400 ${px}px "Jim Nightshade", Sriracha, cursive`;

export function wrap(g, text, width) {
  const parts = Intl.Segmenter ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(text)].map((s) => s.segment) : Array.from(text);
  const lines = [];
  let line = '';
  const push = () => { if (line.trim()) lines.push(line.trim()); line = ''; };
  for (const part of parts) {
    if (line && g.measureText(line + part).width > width) push();
    if (g.measureText(part).width <= width) { line += part; continue; }
    // One unbroken word longer than the line is cut between whole letters
    for (const ch of Intl.Segmenter ? [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(part)].map((s) => s.segment) : Array.from(part)) { if (g.measureText(line + ch).width > width) push(); line += ch; }
  }
  push();
  return lines;
}

export function createInk() {
  const make = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
  const paper = make(), written = make(), out = make(), g = out.getContext('2d'), w = written.getContext('2d'), p = paper.getContext('2d'), r = rng('letter paper');
  p.fillStyle = '#f0e4c8'; p.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) { p.fillStyle = `rgba(${r() < 0.5 ? '120,86,44' : '255,250,234'},${r() * 0.07})`; p.fillRect(r() * W, r() * H, r.range(2, 26), r.range(1, 3)); }
  const edge = p.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.66);
  edge.addColorStop(0, 'rgba(150,104,52,0)'); edge.addColorStop(1, 'rgba(150,104,52,.34)');
  p.fillStyle = edge; p.fillRect(0, 0, W, H);
  p.strokeStyle = 'rgba(150,92,44,.55)'; p.lineWidth = 3; p.strokeRect(24, 24, W - 48, H - 48);
  p.fillStyle = 'rgba(150,92,44,.7)'; p.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? 7 : 24; p.lineTo(W / 2 + Math.cos(a) * q, 82 + Math.sin(a) * q); }
  p.fill();
  const texture = new THREE.CanvasTexture(out);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  let lines = [], step = 100, top = 0, size = 66;
  const api = {
    texture,
    set(text) {
      for (size = 66; size > 30; size -= 4) { w.font = FONT(size); step = size * 1.5; lines = wrap(w, text, W - PAD * 2); if (lines.length * step < H - 300) break; }
      top = Math.max(210, (H - lines.length * step) / 2);
      w.clearRect(0, 0, W, H); w.fillStyle = '#1f2f62'; w.font = FONT(size); w.textBaseline = 'alphabetic';
      lines = lines.map((s, i) => { w.fillText(s, PAD, top + (i + 0.72) * step); return w.measureText(s).width; });
    },
    // Uncovers the text up to k (0..1) and says where the nib is, as shares of the sheet
    draw(k) {
      g.drawImage(paper, 0, 0);
      let left = lines.reduce((a, b) => a + b, 0) * Math.min(1, Math.max(0, k)), nib = { x: PAD, y: top + step * 0.72 };
      lines.forEach((len, i) => {
        const show = Math.min(len, left), y = top + i * step;
        if (show > 0) { const wide = show >= len ? W - PAD : show; g.drawImage(written, PAD - 8, y - step * 0.3, wide + 8, step * 1.32, PAD - 8, y - step * 0.3, wide + 8, step * 1.32); nib = { x: PAD + show, y: y + step * 0.72 }; }
        left -= show;
      });
      texture.needsUpdate = true;
      return { x: nib.x / W, y: nib.y / H, lines: lines.length };
    },
  };
  api.set(''); api.draw(0);
  return api;
}
