// The last wish as a phone wallpaper. Drawn on this device and never sent anywhere.
import { rng } from './rng.js';
import { wrap } from './ink.js';

export async function wallpaper(text) {
  const W = 1170, H = 2532, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'), r = rng('wallpaper');
  await Promise.race([Promise.all([document.fonts.load('400 84px "Mystery Quest"', 'The'), document.fonts.load('400 46px "IM Fell English"', '13'), document.fonts.load('400 82px "Jim Nightshade", Sriracha', text), document.fonts.load('700 60px "Cinzel Decorative"', 'A')]), new Promise((ok) => setTimeout(ok, 2500))]).catch(() => {});
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0b1229'); sky.addColorStop(0.55, '#15214a'); sky.addColorStop(1, '#24427e');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W / 2, H * 1.02, 0, W / 2, H * 1.02, H * 0.4);
  glow.addColorStop(0, 'rgba(227,150,80,.55)'); glow.addColorStop(1, 'rgba(227,150,80,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(242,230,204,${0.15 + r() * 0.6})`; g.beginPath(); g.arc(r() * W, r() * H * 0.72, 0.8 + r() * 2.4, 0, 7); g.fill(); }
  const star = (x, y, s) => { g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, q = i % 2 ? s * 0.32 : i % 4 ? s * 0.6 : s; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
  // Twelve wishes given to the sky, on an arch over the thirteenth
  g.strokeStyle = 'rgba(227,168,107,.4)'; g.lineWidth = 3; g.beginPath();
  const spot = (i) => { const a = Math.PI * (1.08 + (i / 11) * 0.84); return [W / 2 + Math.cos(a) * 470, 1010 + Math.sin(a) * 330]; };
  for (let i = 0; i < 12; i++) g.lineTo(...spot(i));
  g.stroke();
  g.shadowColor = '#ffc36a'; g.shadowBlur = 34; g.fillStyle = '#ffe0a6';
  for (let i = 0; i < 12; i++) star(...spot(i), 26 + (i % 3) * 5);
  g.shadowBlur = 0;
  g.textAlign = 'center'; g.fillStyle = '#e3a86b'; g.font = '400 84px "Mystery Quest", serif';
  g.fillText('The wish I will make happen', W / 2, 1050);
  let size = 88, lines;
  do { size -= 6; g.font = `400 ${size}px "Jim Nightshade", Sriracha, cursive`; lines = wrap(g, text, 770); } while (lines.length * size * 1.55 > 800 && size > 40);
  const step = size * 1.55, h = Math.max(420, lines.length * step + 200), y = 1170;
  g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 60; g.shadowOffsetY = 24; g.fillStyle = '#f2e6cc'; g.fillRect(130, y, W - 260, h); g.restore();
  g.strokeStyle = 'rgba(194,125,66,.7)'; g.strokeRect(156, y + 26, W - 312, h - 52);
  g.fillStyle = '#1f2f62';
  lines.forEach((s, i) => g.fillText(s, W / 2, y + h / 2 + (i - (lines.length - 1) / 2) * step + size * 0.3 - 14));
  g.fillStyle = '#24427e'; g.beginPath(); g.arc(W / 2, y + h, 72, 0, 7); g.fill();
  g.strokeStyle = '#e3a86b'; g.lineWidth = 4; g.beginPath(); g.arc(W / 2, y + h, 56, 0, 7); g.stroke();
  g.fillStyle = '#e3a86b'; g.font = '700 64px "Cinzel Decorative", serif'; g.fillText('A', W / 2, y + h + 22);
  g.fillStyle = 'rgba(242,230,204,.8)'; g.font = '400 46px "IM Fell English", serif'; g.fillText('13 Sacred Nights · 2027', W / 2, H - 230);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no image'))), 'image/png'));
}
