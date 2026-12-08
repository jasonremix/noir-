// ios.js: iOS dark-mode interface parts drawn in points (pt). The caller sets the transform
// (translate to the screen's corner, scale by px-per-pt) and every function here works in pt.
// No Apple artwork: the icons are simple vector paths written here, the face is Inter.
import { clamp, lerp, hash01 } from './motion.js';

export const PW = 393;                       // screen width in pt
export const IOS = {
  black: '#000000', label: '#FFFFFF', sec: '#8E8E93', ter: '#5A5A5E', sep: 'rgba(255,255,255,0.13)',
  blue: '#0A84FF', blueTop: '#2E8BFF', blueBot: '#0A6CFF', gray: '#26252A', fill: '#3A3A3C', fill2: '#2C2C2E',
  red: '#FF375F', green: '#30D158', glassTint: 'rgba(28,28,30,0.72)', kb: '#1B1B1D', key: '#47474B', keySp: '#2B2B2E',
};
export const F = (size, weight = 400, fam = 'UI') => `${weight} ${size}px ${fam}`;

// ------------------------------------------------------------------ text
const wrapCache = new Map();
// words -> lines that fit maxW: [{ words: [{w, x, i}], width }]
export function wrapWords(ctx, words, font, maxW, space = null) {
  const key = font + '|' + maxW + '|' + words.join(' ');
  const hit = wrapCache.get(key);
  if (hit) return hit;
  ctx.font = font;
  const sp = space ?? ctx.measureText(' ').width;
  const lines = [];
  let cur = { words: [], width: 0 };
  words.forEach((w, i) => {
    const ww = ctx.measureText(w).width;
    const nx = cur.words.length ? cur.width + sp : 0;
    if (cur.words.length && nx + ww > maxW) { lines.push(cur); cur = { words: [], width: 0 }; }
    const x = cur.words.length ? cur.width + sp : 0;
    cur.words.push({ w, x, i, ww });
    cur.width = x + ww;
  });
  if (cur.words.length) lines.push(cur);
  wrapCache.set(key, lines);
  return lines;
}

// ------------------------------------------------------------------ shapes
export function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }

// iMessage bubble with its tail. side 'me' = right/blue, 'you' = left/gray.
export function bubblePath(ctx, x, y, w, h, r, side, tail) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
  if (!tail) return;
  const b = y + h;
  if (side === 'me') {
    const R = x + w;
    ctx.moveTo(R - 10, b - 17);
    ctx.bezierCurveTo(R - 4, b - 13, R - 1.5, b - 6, R + 5.5, b - 0.2);
    ctx.bezierCurveTo(R - 1.5, b + 0.8, R - 9, b - 0.5, R - 15, b - 4.5);
    ctx.closePath();
  } else {
    const L = x;
    ctx.moveTo(L + 10, b - 17);
    ctx.bezierCurveTo(L + 4, b - 13, L + 1.5, b - 6, L - 5.5, b - 0.2);
    ctx.bezierCurveTo(L + 1.5, b + 0.8, L + 9, b - 0.5, L + 15, b - 4.5);
    ctx.closePath();
  }
}
export function blueFill(ctx, y, h) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, IOS.blueTop); g.addColorStop(1, IOS.blueBot);
  return g;
}

// ------------------------------------------------------------------ icons (pt, centred on x,y)
export const icon = {
  chevronL(ctx, x, y, s, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = s * 0.16; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x + s * 0.22, y - s * 0.45); ctx.lineTo(x - s * 0.24, y); ctx.lineTo(x + s * 0.22, y + s * 0.45); ctx.stroke(); ctx.restore();
  },
  chevronR(ctx, x, y, s, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = s * 0.16; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x - s * 0.2, y - s * 0.42); ctx.lineTo(x + s * 0.22, y); ctx.lineTo(x - s * 0.2, y + s * 0.42); ctx.stroke(); ctx.restore();
  },
  video(ctx, x, y, s, color) {
    ctx.save(); ctx.fillStyle = color;
    rr(ctx, x - s * 0.62, y - s * 0.36, s * 0.86, s * 0.72, s * 0.16); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + s * 0.3, y - s * 0.08); ctx.lineTo(x + s * 0.66, y - s * 0.32); ctx.lineTo(x + s * 0.66, y + s * 0.32); ctx.lineTo(x + s * 0.3, y + s * 0.08); ctx.closePath(); ctx.fill();
    ctx.restore();
  },
  plus(ctx, x, y, s, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = s * 0.13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - s * 0.36, y); ctx.lineTo(x + s * 0.36, y); ctx.moveTo(x, y - s * 0.36); ctx.lineTo(x, y + s * 0.36); ctx.stroke(); ctx.restore();
  },
  mic(ctx, x, y, s, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = s * 0.1; ctx.lineCap = 'round';
    rr(ctx, x - s * 0.17, y - s * 0.5, s * 0.34, s * 0.62, s * 0.17); ctx.fill();
    ctx.beginPath(); ctx.arc(x, y - s * 0.08, s * 0.32, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + s * 0.24); ctx.lineTo(x, y + s * 0.44); ctx.stroke(); ctx.restore();
  },
  arrowUp(ctx, x, y, s, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = s * 0.14; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x, y + s * 0.36); ctx.lineTo(x, y - s * 0.36); ctx.moveTo(x - s * 0.3, y - s * 0.06); ctx.lineTo(x, y - s * 0.36); ctx.lineTo(x + s * 0.3, y - s * 0.06); ctx.stroke(); ctx.restore();
  },
  car(ctx, x, y, s, color) {   // front view, filled
    ctx.save(); ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.5, y + s * 0.18); ctx.lineTo(x - s * 0.42, y - s * 0.12); ctx.lineTo(x - s * 0.3, y - s * 0.38);
    ctx.quadraticCurveTo(x, y - s * 0.46, x + s * 0.3, y - s * 0.38); ctx.lineTo(x + s * 0.42, y - s * 0.12); ctx.lineTo(x + s * 0.5, y + s * 0.18);
    ctx.lineTo(x + s * 0.5, y + s * 0.42); ctx.lineTo(x + s * 0.32, y + s * 0.42); ctx.lineTo(x + s * 0.32, y + s * 0.3); ctx.lineTo(x - s * 0.32, y + s * 0.3);
    ctx.lineTo(x - s * 0.32, y + s * 0.42); ctx.lineTo(x - s * 0.5, y + s * 0.42); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    rr(ctx, x - s * 0.27, y - s * 0.3, s * 0.54, s * 0.2, s * 0.05); ctx.fill();
    ctx.beginPath(); ctx.arc(x - s * 0.3, y + s * 0.08, s * 0.07, 0, 7); ctx.arc(x + s * 0.3, y + s * 0.08, s * 0.07, 0, 7); ctx.fill();
    ctx.restore();
  },
  bubble(ctx, x, y, s, color) {
    ctx.save(); ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x, y - s * 0.05, s * 0.48, s * 0.38, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - s * 0.28, y + s * 0.18); ctx.quadraticCurveTo(x - s * 0.3, y + s * 0.4, x - s * 0.46, y + s * 0.44); ctx.quadraticCurveTo(x - s * 0.12, y + s * 0.42, x - s * 0.02, y + s * 0.3); ctx.fill();
    ctx.restore();
  },
  locArrow(ctx, x, y, s, color) {
    ctx.save(); ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(x + s * 0.42, y - s * 0.42); ctx.lineTo(x - s * 0.42, y - s * 0.02); ctx.lineTo(x - s * 0.02, y + s * 0.02); ctx.lineTo(x + s * 0.02, y + s * 0.42); ctx.closePath(); ctx.fill(); ctx.restore();
  },
  layers(ctx, x, y, s, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = s * 0.09; ctx.lineJoin = 'round';
    const d = (yy) => { ctx.beginPath(); ctx.moveTo(x, yy - s * 0.22); ctx.lineTo(x + s * 0.44, yy); ctx.lineTo(x, yy + s * 0.22); ctx.lineTo(x - s * 0.44, yy); ctx.closePath(); ctx.stroke(); };
    d(y - s * 0.12); d(y + s * 0.12); ctx.restore();
  },
  heart(ctx, x, y, s, color) {
    ctx.save(); ctx.fillStyle = color; ctx.beginPath();
    ctx.moveTo(x, y + s * 0.42);
    ctx.bezierCurveTo(x - s * 0.62, y + s * 0.02, x - s * 0.5, y - s * 0.52, x, y - s * 0.2);
    ctx.bezierCurveTo(x + s * 0.5, y - s * 0.52, x + s * 0.62, y + s * 0.02, x, y + s * 0.42);
    ctx.fill(); ctx.restore();
  },
  turn(ctx, x, y, s, color, dir = 1) {   // maneuver arrow: straight up then bend
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = s * 0.16; ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x - dir * s * 0.12, y + s * 0.5); ctx.lineTo(x - dir * s * 0.12, y - s * 0.02); ctx.quadraticCurveTo(x - dir * s * 0.12, y - s * 0.2, x + dir * s * 0.08, y - s * 0.2); ctx.lineTo(x + dir * s * 0.16, y - s * 0.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + dir * s * 0.46, y - s * 0.2); ctx.lineTo(x + dir * s * 0.14, y - s * 0.46); ctx.lineTo(x + dir * s * 0.14, y + s * 0.06); ctx.closePath(); ctx.fill();
    ctx.restore();
  },
  straight(ctx, x, y, s, color) {
    ctx.save(); ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = s * 0.16;
    ctx.beginPath(); ctx.moveTo(x, y + s * 0.5); ctx.lineTo(x, y - s * 0.12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.5); ctx.lineTo(x - s * 0.3, y - s * 0.1); ctx.lineTo(x + s * 0.3, y - s * 0.1); ctx.closePath(); ctx.fill(); ctx.restore();
  },
};

// ------------------------------------------------------------------ status bar
export function statusBar(ctx, time, y = 0, w = PW, color = '#fff') {
  ctx.save();
  ctx.fillStyle = color; ctx.font = F(17, 600); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(time, 62, y + 27);
  // cellular bars
  const bx = w - 108;
  for (let i = 0; i < 4; i++) { rr(ctx, bx + i * 5.2, y + 33 - (4 + i * 2.6), 3.4, 4 + i * 2.6, 1); ctx.fill(); }
  // wifi
  ctx.lineWidth = 2.2; ctx.strokeStyle = color; ctx.lineCap = 'round';
  const wx = w - 74, wy = y + 33.5;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(wx, wy, 3 + i * 3.6, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(wx, wy - 0.4, 1.4, 0, 7); ctx.fill();
  // battery
  const ax = w - 56;
  const ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * 0.4; ctx.lineWidth = 1; rr(ctx, ax, y + 21.5, 25, 12, 3.6); ctx.stroke();
  rr(ctx, ax + 26.2, y + 25.5, 1.6, 4, 0.8); ctx.fill(); ctx.globalAlpha = ga;
  rr(ctx, ax + 2, y + 23.5, 17, 8, 2); ctx.fill();
  ctx.restore();
}
export function homeIndicator(ctx, h, w = PW, color = '#fff') {
  ctx.save(); ctx.fillStyle = color; ctx.globalAlpha *= 0.85; rr(ctx, w / 2 - 67, h - 9, 134, 5, 2.5); ctx.fill(); ctx.restore();
}

// ------------------------------------------------------------------ glass material
// Backdrop = an offscreen canvas holding what lies behind (px, same size as the frame).
// pathFn(ctx) builds the shape in pt (current transform). Blur happens at 1/4 size.
let _gl = null;
export function glass(ctx, backdrop, pathFn, { tint = IOS.glassTint, blur = 7, edge = true } = {}) {
  ctx.save();
  pathFn(ctx);
  ctx.clip();
  if (backdrop) {
    const m = ctx.getTransform();
    if (!_gl) { _gl = document.createElement('canvas'); }
    const q = 4, gw = Math.ceil(backdrop.width / q), gh = Math.ceil(backdrop.height / q);
    if (_gl.width !== gw || _gl.height !== gh) { _gl.width = gw; _gl.height = gh; }
    const g = _gl.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, gw, gh);
    g.filter = `blur(${blur}px)`; g.drawImage(backdrop, 0, 0, gw, gh); g.filter = 'none';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(_gl, 0, 0, backdrop.width, backdrop.height);
    ctx.setTransform(m);
  }
  ctx.fillStyle = tint; ctx.fillRect(-2000, -2000, 6000, 6000);
  ctx.restore();
  if (edge) { ctx.save(); pathFn(ctx); ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 0.7; ctx.stroke(); ctx.restore(); }
}

// ------------------------------------------------------------------ messages chrome
export function avatar(ctx, x, y, r, initial = 'D') {
  ctx.save();
  const g = ctx.createLinearGradient(0, y - r, 0, y + r);
  g.addColorStop(0, '#A5A5AA'); g.addColorStop(1, '#6E6E73');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = F(r * 0.95, 600); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(initial, x, y + r * 0.04);
  ctx.restore();
}
export const HEADER_H = 128;
export function messagesHeader(ctx, backdrop, name, { time, unread = '', w = PW } = {}) {
  glass(ctx, backdrop, (c) => { c.beginPath(); c.rect(-1, -1, w + 2, HEADER_H + 1); }, { edge: false });
  ctx.save();
  ctx.fillStyle = IOS.sep; ctx.fillRect(0, HEADER_H, w, 0.6);
  statusBar(ctx, time, 0, w);
  icon.chevronL(ctx, 20, 84, 22, IOS.blue);
  if (unread) { ctx.font = F(17, 400); ctx.fillStyle = IOS.blue; ctx.textBaseline = 'middle'; rr(ctx, 34, 72, 30, 24, 12); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(unread, 49, 84.5); }
  avatar(ctx, w / 2, 80, 25);
  ctx.font = F(12.5, 500); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const nw = ctx.measureText(name).width;
  ctx.fillText(name, w / 2 - 3, 116);
  icon.chevronR(ctx, w / 2 + nw / 2 + 4, 116.5, 8, IOS.sec);
  icon.video(ctx, w - 30, 84, 24, IOS.blue);
  ctx.restore();
}

// input bar; returns its top y. text: { lines (wrapLines), font, sendable } or null for the placeholder.
export const FIELD_FS = 29.5, FIELD_LH = 36;
export function inputBar(ctx, backdrop, bottom, { lines = null, caret = 0, mode = 'idle', wave = null, w = PW, tap = 0 } = {}) {
  const nl = lines ? Math.max(1, lines.length) : 1;
  const fh = 22 + nl * FIELD_LH;
  const top = bottom - fh - 16;
  glass(ctx, backdrop, (c) => { c.beginPath(); c.rect(-1, top, w + 2, bottom - top + 60); }, { edge: false });
  ctx.save();
  // plus button
  ctx.fillStyle = IOS.fill2; ctx.beginPath(); ctx.arc(30, bottom - 8 - 21, 19, 0, 7); ctx.fill();
  icon.plus(ctx, 30, bottom - 8 - 21, 22, '#C7C7CC');
  // field
  const fx = 56, fw = w - fx - 12, fy = top + 8;
  rr(ctx, fx, fy, fw, fh, 21); ctx.strokeStyle = '#3A3A3C'; ctx.lineWidth = 1.2; ctx.stroke();
  if (mode === 'dictate' && wave) {
    // live waveform of the voice, drawn under the words
    ctx.save(); rr(ctx, fx, fy, fw, fh, 21); ctx.clip();
    ctx.fillStyle = 'rgba(10,132,255,0.16)'; ctx.fillRect(fx, fy, fw, fh);
    ctx.restore();
  }
  if (lines && lines.length) {
    ctx.font = F(FIELD_FS, 400); ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    lines.forEach((ln, i) => { for (const wd of ln.words) ctx.fillText(wd.text, fx + 14 + wd.x, fy + 11 + FIELD_LH * (i + 1) - 9); });
    // caret
    if (caret > 0) {
      const last = lines[lines.length - 1];
      const cx = fx + 14 + last.width + 2;
      ctx.globalAlpha = caret; ctx.fillStyle = IOS.blue; ctx.fillRect(cx, fy + 11 + FIELD_LH * (lines.length - 1) + 2, 2.4, FIELD_LH - 4); ctx.globalAlpha = 1;
    }
    // send button
    const sx = fx + fw - 20, sy = fy + fh - 20;
    ctx.fillStyle = IOS.blue; ctx.beginPath(); ctx.arc(sx, sy, 15 * (1 - 0.12 * tap), 0, 7); ctx.fill();
    icon.arrowUp(ctx, sx, sy, 17, '#fff');
  } else {
    ctx.font = F(17, 400); ctx.fillStyle = IOS.ter; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    ctx.fillText(mode === 'dictate' ? '' : 'iMessage', fx + 14, fy + fh / 2 + 1);
    if (mode !== 'dictate') icon.mic(ctx, fx + fw - 20, fy + fh / 2, 20, IOS.ter);
  }
  if (mode === 'dictate' && wave) {
    // the dictation mic glyph pulses blue
    const sx = fx + fw - 20, sy = fy + fh - 20;
    ctx.fillStyle = IOS.blue; ctx.globalAlpha = 0.25 + 0.35 * wave.level; ctx.beginPath(); ctx.arc(sx, sy, 17 + 6 * wave.level, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
    icon.mic(ctx, sx, sy, 18, '#fff');
  }
  ctx.restore();
  return top;
}

// ------------------------------------------------------------------ keyboard (German QWERTZ, dark)
const ROWS = ['qwertzuiopü', 'asdfghjklöä', 'yxcvbnm'];
export const KB_H = 292;
export function keyboard(ctx, top, { press = null, pressK = 0, upper = false, w = PW } = {}) {
  ctx.save();
  const ga0 = ctx.globalAlpha;
  ctx.fillStyle = IOS.kb; ctx.fillRect(0, top, w, KB_H + 40);
  const kw = (w - 6 - 10 * 5.6) / 11, kh = 43, gap = 5.6, r = 5.5;
  const rowY = [top + 9, top + 9 + 55, top + 9 + 110, top + 9 + 165];
  const pos = {};
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ROWS.forEach((row, ri) => {
    const n = row.length;
    const rowW = n * kw + (n - 1) * gap;
    const x0 = (w - rowW) / 2;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * (kw + gap), y = rowY[ri];
      pos[row[i]] = [x + kw / 2, y, kw];
      ctx.fillStyle = IOS.key; rr(ctx, x, y, kw, kh, r); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x + 1, y + kh - 0.5, kw - 2, 1.2);
      ctx.fillStyle = '#fff'; ctx.font = F(23, 400);
      ctx.fillText(upper ? row[i].toUpperCase() : row[i], x + kw / 2, y + kh / 2 + 1);
    }
  });
  // shift, backspace
  const sw = 44;
  ctx.fillStyle = upper ? '#fff' : IOS.keySp; rr(ctx, 3, rowY[2], sw, kh, r); ctx.fill();
  ctx.fillStyle = upper ? '#000' : '#fff';
  ctx.beginPath(); const sx = 3 + sw / 2, sy = rowY[2] + kh / 2; ctx.moveTo(sx, sy - 10); ctx.lineTo(sx + 9, sy); ctx.lineTo(sx + 4, sy); ctx.lineTo(sx + 4, sy + 8); ctx.lineTo(sx - 4, sy + 8); ctx.lineTo(sx - 4, sy); ctx.lineTo(sx - 9, sy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = IOS.keySp; rr(ctx, w - 3 - sw, rowY[2], sw, kh, r); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
  const bx = w - 3 - sw / 2, by = rowY[2] + kh / 2;
  ctx.beginPath(); ctx.moveTo(bx - 11, by); ctx.lineTo(bx - 5, by - 7); ctx.lineTo(bx + 10, by - 7); ctx.lineTo(bx + 10, by + 7); ctx.lineTo(bx - 5, by + 7); ctx.closePath(); ctx.stroke();
  // bottom row
  const y3 = rowY[3];
  ctx.fillStyle = IOS.keySp; rr(ctx, 3, y3, 92, kh, r); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = F(17, 400); ctx.fillText('123', 3 + 46, y3 + kh / 2 + 1);
  ctx.fillStyle = press === ' ' ? '#6E6E73' : IOS.key; rr(ctx, 101, y3, w - 101 - 98, kh, r); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = F(16, 400); ctx.fillText('Leerzeichen', 101 + (w - 101 - 98) / 2, y3 + kh / 2 + 1);
  pos[' '] = [101 + (w - 101 - 98) / 2, y3, w - 199];
  ctx.fillStyle = IOS.keySp; rr(ctx, w - 92, y3, 89, kh, r); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = F(16, 400); ctx.fillText('Return', w - 92 + 44.5, y3 + kh / 2 + 1);
  // key preview balloon
  if (press && press !== ' ' && pos[press.toLowerCase()] && pressK > 0) {
    const [cx, y, kwid] = pos[press.toLowerCase()];
    const bw = kwid * 1.62, bh = 104;
    ctx.globalAlpha = ga0 * Math.min(1, pressK * 1.5);
    ctx.fillStyle = '#6A6A6F';
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, y - bh + kh, bw, bh - kh + 6, [12, 12, 0, 0]);
    ctx.fill();
    rr(ctx, cx - kwid / 2, y - 4, kwid, kh + 4, r); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = F(36, 400);
    ctx.fillText(upper ? press.toUpperCase() : press, cx, y - bh + kh + 30);
    ctx.globalAlpha = ga0;
  }
  ctx.restore();
}

// ------------------------------------------------------------------ typing indicator
export function typingBubble(ctx, x, y, t, k = 1) {
  // x,y = bottom-left of the bubble (left side, received)
  if (k <= 0) return;
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  const w = 78, h = 48;
  ctx.fillStyle = IOS.gray;
  rr(ctx, 0, -h, w, h, 24); ctx.fill();
  ctx.beginPath(); ctx.arc(2, -3, 7.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(-4.5, 3.5, 3.6, 0, 7); ctx.fill();
  for (let i = 0; i < 3; i++) {
    const ph = (t * 1.05 - i * 0.18) % 1;
    const b = Math.max(0, Math.sin(Math.PI * clamp(ph / 0.55)));
    ctx.fillStyle = `rgba(255,255,255,${0.32 + 0.5 * b})`;
    ctx.beginPath(); ctx.arc(22 + i * 17, -h / 2 - 2.5 * b, 5.4 * (0.85 + 0.15 * b), 0, 7); ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ invisible ink (deterministic shimmer)
export function inkFill(ctx, x, y, w, h, t, seed = 7, color = '255,255,255') {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const n = Math.round((w * h) / 9);
  for (let i = 0; i < n; i++) {
    const px = x + hash01(i, seed) * w, py = y + hash01(i, seed + 1) * h;
    const sp = 0.6 + hash01(i, seed + 2) * 1.4;
    const ph = hash01(i, seed + 3);
    const a = 0.5 + 0.5 * Math.sin((t * sp + ph) * Math.PI * 2);
    const dx = Math.sin(t * 1.3 * sp + ph * 6.28) * 1.6, dy = Math.cos(t * 1.1 * sp + ph * 6.28) * 1.6;
    ctx.fillStyle = `rgba(${color},${0.25 + 0.7 * a})`;
    ctx.fillRect(px + dx, py + dy, 1.5, 1.5);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ Maps chrome
export function grabber(ctx, cx, y) { ctx.save(); ctx.fillStyle = '#5A5A5E'; rr(ctx, cx - 18, y, 36, 5, 2.5); ctx.fill(); ctx.restore(); }

// map control buttons (top right): layers + location
export function mapButtons(ctx, backdrop, x, y) {
  glass(ctx, backdrop, (c) => rr(c, x, y, 46, 92, 12));
  ctx.save(); ctx.fillStyle = IOS.sep; ctx.fillRect(x + 8, y + 46, 30, 0.7); ctx.restore();
  icon.layers(ctx, x + 23, y + 23, 22, '#E5E5EA');
  icon.locArrow(ctx, x + 23, y + 69, 20, IOS.blue);
}

// the blue "me" dot
export function puck(ctx, x, y, s, t, pulse = 1, heading = null) {
  ctx.save();
  const ph = (t * 0.55) % 1;
  if (pulse > 0) {
    ctx.fillStyle = `rgba(10,132,255,${0.28 * (1 - ph) * pulse})`;
    ctx.beginPath(); ctx.arc(x, y, s * (0.9 + ph * 2.4), 0, 7); ctx.fill();
  }
  if (heading != null) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, s * 3.2);
    g.addColorStop(0, 'rgba(10,132,255,0.45)'); g.addColorStop(1, 'rgba(10,132,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, s * 3.2, heading - Math.PI / 2 - 0.5, heading - Math.PI / 2 + 0.5); ctx.closePath(); ctx.fill();
  }
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = s * 0.6;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = IOS.blue; ctx.beginPath(); ctx.arc(x, y, s * 0.72, 0, 7); ctx.fill();
  ctx.restore();
}

// contact pin (Find-My style): avatar disc with a white rim and a point
export function contactPin(ctx, x, y, s, k = 1, initial = 'D') {
  if (k <= 0) return;
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = s * 0.5; ctx.shadowOffsetY = s * 0.12;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(0, -s * 1.55, s, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-s * 0.32, -s * 0.66); ctx.lineTo(0, -s * 0.12); ctx.lineTo(s * 0.32, -s * 0.66); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  avatar(ctx, 0, -s * 1.55, s * 0.86, initial);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, s * 0.16, 0, 7); ctx.fill();
  ctx.restore();
}

// ride car seen from above, nose along heading (rad, 0 = up)
export function carTop(ctx, x, y, s, heading) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(heading);
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = s * 0.5; ctx.shadowOffsetY = s * 0.1;
  ctx.fillStyle = '#F2F2F7';
  rr(ctx, -s * 0.42, -s, s * 0.84, s * 2, s * 0.36); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#1C1C1E';
  ctx.beginPath(); ctx.moveTo(-s * 0.33, -s * 0.38); ctx.quadraticCurveTo(0, -s * 0.55, s * 0.33, -s * 0.38); ctx.lineTo(s * 0.28, -s * 0.1); ctx.lineTo(-s * 0.28, -s * 0.1); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-s * 0.3, s * 0.52); ctx.lineTo(s * 0.3, s * 0.52); ctx.lineTo(s * 0.26, s * 0.72); ctx.lineTo(-s * 0.26, s * 0.72); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#D1D1D6'; rr(ctx, -s * 0.28, -s * 0.06, s * 0.56, s * 0.54, s * 0.08); ctx.fill();
  ctx.restore();
}
