// Shared look for DAS TAGEBUCH: palette, type, plates + camera, light, dust, phone, handwriting, post.
// Everything here is a pure function of its arguments (seeded noise only), as the render contract asks.
import * as M from '../lib/motion.js';

export const { W, H, FORMAT, SCALE, E, prog, lerp, clamp, bump, kf, hash01, noise1, mulberry32 } = M;
export const P = FORMAT.portrait;
export const pick = FORMAT.pick;

// Palette (docs/style_guide.md): black, anthracite, warm gold, bordeaux, muted orange, cold blue.
export const C = {
  black: '#050506', anth: '#16171a', anth2: '#24262b',
  gold: '#c9a45c', goldL: '#f3dca6', goldD: '#7a5a26',
  bord: '#6e1423', orange: '#c8743a', blue: '#5e7fa3', blueD: '#0e1a2a',
  paper: '#ece6da', ink: '#1c2140', red: '#8e1b22',
};
export const F = { display: 'Display', displayI: 'DisplayI', credit: 'Credit', hand: 'Hand', ui: 'UIsans' };

// 2.39:1 scope inside 16:9; 9:16 stays full bleed (phones).
export const SCOPE = P ? 0 : Math.round((H - W / 2.39) / 2);
export const IN = { y0: SCOPE, y1: H - SCOPE, h: H - 2 * SCOPE };

// ------------------------------------------------------------------ easing helpers
export const sm = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const win = (t, a, b, fi = 0.4, fo = 0.4) => Math.min(sm(a, a + fi, t), 1 - sm(b - fo, b, t));
export const logz = (a, b, p) => a * (b / a) ** clamp(p);

// ------------------------------------------------------------------ plates + camera
// Draw a plate so its point (x, y) (plate px) sits at screen (ax, ay), zoom z times "cover".
// Every 5200x2925 plate shares one aspect, so layered plates drawn with the same cam register.
// The camera never leaves the plate: (x, y) is clamped so the plate always covers the frame.
export function clampCam(img, cam) {
  const { x = img.width / 2, y = img.height / 2, z = 1, ax = W / 2, ay = H / 2 } = cam;
  const s = Math.max(W / img.width, H / img.height) * Math.max(1, z) * 0.995;
  const pad = cam.rot ? 1.03 : 1;
  const xa = (ax * pad) / s, xb = img.width - ((W - ax) * pad) / s;
  const ya = (ay * pad) / s, yb = img.height - ((H - ay) * pad) / s;
  return { ...cam, x: xa > xb ? img.width / 2 : clamp(x, xa, xb), y: ya > yb ? img.height / 2 : clamp(y, ya, yb) };
}
export function plate(ctx, img, cam0, alpha = 1, op = null) {
  if (!img || alpha <= 0) return;
  const cam = clampCam(img, cam0);
  const { x = img.width / 2, y = img.height / 2, z = 1, ax = W / 2, ay = H / 2, rot = 0 } = cam;
  const s = Math.max(W / img.width, H / img.height) * z;
  ctx.save();
  ctx.globalAlpha = alpha;
  if (op) ctx.globalCompositeOperation = op;
  ctx.translate(ax, ay);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(img, -x * s, -y * s, img.width * s, img.height * s);
  ctx.restore();
}
// Screen position of a plate point under a cam (same maths as plate()).
export function toScreen(img, cam0, px, py) {
  const cam = clampCam(img, cam0);
  const { x = img.width / 2, y = img.height / 2, z = 1, ax = W / 2, ay = H / 2, rot = 0 } = cam;
  const s = Math.max(W / img.width, H / img.height) * z;
  const dx = (px - x) * s, dy = (py - y) * s;
  return [ax + dx * Math.cos(rot) - dy * Math.sin(rot), ay + dx * Math.sin(rot) + dy * Math.cos(rot), s];
}
// Handheld drift: slow seeded wander, in design px / radians.
export function handheld(t, amp = 1, seed = 1) {
  return {
    dx: amp * (noise1(t * 0.7, seed) * 6 + noise1(t * 2.3, seed + 3) * 1.6),
    dy: amp * (noise1(t * 0.6, seed + 7) * 5 + noise1(t * 2.1, seed + 9) * 1.4),
    r: amp * noise1(t * 0.5, seed + 11) * 0.004,
  };
}
export function withHand(ctx, t, amp, seed, fn) {
  const h = handheld(t, amp, seed);
  ctx.save();
  ctx.translate(W / 2 + h.dx, H / 2 + h.dy); ctx.rotate(h.r); ctx.translate(-W / 2, -H / 2);
  fn();
  ctx.restore();
}

export function black(ctx, a = 1) { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.black; ctx.fillRect(-50, -50, W + 100, H + 100); ctx.restore(); }
export function tint(ctx, color, a, op = 'soft-light') {
  if (a <= 0) return;
  ctx.save(); ctx.globalCompositeOperation = op; ctx.globalAlpha = a; ctx.fillStyle = color; ctx.fillRect(0, 0, W, H); ctx.restore();
}
export function glow(ctx, x, y, r, color, a, op = 'screen', sy = 1) {
  if (a <= 0 || r <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = op; ctx.globalAlpha = clamp(a, 0, 1);
  ctx.translate(x, y); ctx.scale(1, sy);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, color); g.addColorStop(0.35, color + '88'); g.addColorStop(1, color + '00');
  ctx.fillStyle = g; ctx.fillRect(-r, -r, 2 * r, 2 * r);
  ctx.restore();
}
// Anamorphic streak (horizontal flare) through (x, y).
export function streak(ctx, x, y, len, thick, color, a) {
  if (a <= 0) return;
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = clamp(a);
  const g = ctx.createLinearGradient(x - len, 0, x + len, 0);
  g.addColorStop(0, color + '00'); g.addColorStop(0.5, color); g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.translate(x, y); ctx.scale(1, thick / len);
  ctx.beginPath(); ctx.arc(0, 0, len, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ dust motes (seeded, drifting)
let DOT = null;
function dot() {
  if (DOT) return DOT;
  DOT = document.createElement('canvas'); DOT.width = DOT.height = 64;
  const c = DOT.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  return DOT;
}
// inside(x, y) -> 0..1 brightness (e.g. inside a light beam). box = [x0, y0, x1, y1] spawn area.
export function dust(ctx, t, { n = 120, box = [0, 0, W, H], seed = 7, size = [1.5, 5], color = '#ffffff', alpha = 0.6, inside = null, speed = 1, bokeh = 0.08 }) {
  const d = dot();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const [x0, y0, x1, y1] = box;
  for (let i = 0; i < n; i++) {
    const r = mulberry32(seed * 7919 + i * 104729);
    const bx = x0 + (x1 - x0) * r(), by = y0 + (y1 - y0) * r();
    const ph = r() * 100, sp = (0.3 + r()) * speed;
    const x = bx + noise1(t * 0.18 * sp + ph, seed + i) * 60 + t * 6 * sp;
    const y = by + noise1(t * 0.15 * sp + ph + 50, seed + 2 * i) * 50 - t * 3 * sp;
    const xx = x0 + ((((x - x0) % (x1 - x0)) + (x1 - x0)) % (x1 - x0));
    const yy = y0 + ((((y - y0) % (y1 - y0)) + (y1 - y0)) % (y1 - y0));
    const big = r() < bokeh;
    const s = big ? 14 + 26 * r() : size[0] + (size[1] - size[0]) * r() ** 2;
    let a = alpha * (0.35 + 0.65 * r()) * (0.6 + 0.4 * Math.sin(t * (1 + r() * 2) + ph));
    if (inside) a *= inside(xx, yy);
    if (big) a *= 0.25;
    if (a <= 0.01) continue;
    ctx.globalAlpha = clamp(a);
    ctx.drawImage(d, xx - s, yy - s, 2 * s, 2 * s);
  }
  ctx.restore();
  if (color !== '#ffffff') tint(ctx, color, 0); // colour comes from the beam under it; kept white on purpose
}

// ------------------------------------------------------------------ volumetric light beam
// A beam from a window quad to a floor ellipse, as soft additive light with slow drifting streaks.
export function beam(ctx, t, { from, to, color = '#cfe0ff', a = 0.5, seed = 3 }) {
  const [fx0, fy0, fx1, fy1] = from;               // window: left/right top & bottom (screen px)
  const [tx, ty, trx, try_] = to;                  // floor pool centre + radii
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const poly = [[fx0, fy0], [fx1, fy0], [fx1, fy1], [tx + trx, ty], [tx + trx * 0.6, ty + try_], [tx - trx * 0.6, ty + try_], [tx - trx, ty]];
  const g = ctx.createLinearGradient((fx0 + fx1) / 2, (fy0 + fy1) / 2, tx, ty);
  g.addColorStop(0, color); g.addColorStop(0.5, color + '99'); g.addColorStop(1, color + '33');
  const k = a * (0.85 + 0.15 * noise1(t * 0.8, seed));
  for (let pass = 0; pass < 3; pass++) {
    ctx.globalAlpha = k * [0.22, 0.14, 0.10][pass];
    const sh = pass * 0.06;
    ctx.beginPath();
    poly.forEach(([x, y], i) => {
      const xx = lerp(x, (fx0 + fx1) / 2 + (x - (fx0 + fx1) / 2) * (1 - sh), 1);
      i ? ctx.lineTo(xx, y) : ctx.moveTo(xx, y);
    });
    ctx.closePath(); ctx.fillStyle = g; ctx.fill();
  }
  // drifting streaks inside the beam
  ctx.save();
  ctx.beginPath(); poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.clip();
  for (let i = 0; i < 7; i++) {
    const r = mulberry32(seed * 31 + i * 17);
    const p = r();
    const sx = lerp(fx0, fx1, p), ex = lerp(tx - trx, tx + trx, p + noise1(t * 0.1 + i, seed) * 0.08);
    ctx.globalAlpha = k * 0.10 * (0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * (0.4 + r()) + r() * 9)));
    ctx.strokeStyle = color; ctx.lineWidth = 18 + 50 * r();
    ctx.beginPath(); ctx.moveTo(sx, (fy0 + fy1) / 2); ctx.lineTo(ex, ty); ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}
export function pointInPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// ------------------------------------------------------------------ type
// Intertitle: wide-tracked Bodoni caps, soft-focus entrance, tracking breathes open over the hold.
export function card(ctx, str, t, a, b, o = {}) {
  const { size = pick({ '16x9': 46, '9x16': 50 }), y = H / 2, weight = 500, color = C.paper, track0 = 0.30, track1 = 0.36,
    fi = 0.9, fo = 0.6, family = F.display, glowA = 0.35, maxW = pick({ '16x9': W * 0.8, '9x16': W * 0.86 }), lines = null } = o;
  if (t < a || t > b) return 0;
  const k = win(t, a, b, fi, fo);
  if (k <= 0) return 0;
  const p = clamp((t - a) / (b - a));
  const tr = lerp(track0, track1, p);
  const rows = lines || [str];
  const lh = size * 1.75;
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  rows.forEach((row, i) => {
    let sz = size;
    ctx.font = `${weight} ${sz}px ${family}`;
    ctx.letterSpacing = `${tr * sz}px`;
    let w = ctx.measureText(row).width;
    if (w > maxW) { sz = sz * maxW / w; ctx.font = `${weight} ${sz}px ${family}`; ctx.letterSpacing = `${tr * sz}px`; }
    const yy = y + (i - (rows.length - 1) / 2) * lh;
    const blurPx = (1 - sm(a, a + fi, t)) * 9 + sm(b - fo, b, t) * 4;
    // glow pass (halation), then the sharp pass; the trailing letter-spacing is compensated
    const xx = W / 2 + (tr * sz) / 2;
    ctx.globalAlpha = k * glowA;
    ctx.filter = `blur(${(6 + blurPx) * SCALE}px)`;
    ctx.fillStyle = color; ctx.fillText(row, xx, yy);
    ctx.globalAlpha = k;
    ctx.filter = blurPx > 0.05 ? `blur(${blurPx * SCALE}px)` : 'none';
    ctx.fillText(row, xx, yy);
    ctx.filter = 'none';
  });
  ctx.letterSpacing = '0px';
  ctx.restore();
  return k;
}
export function txt(ctx, str, x, y, { size = 40, weight = 400, family = F.display, color = C.paper, align = 'center', track = 0, alpha = 1, base = 'middle', blur = 0 } = {}) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.letterSpacing = `${track * size}px`;
  ctx.textAlign = align; ctx.textBaseline = base; ctx.fillStyle = color;
  if (blur > 0.05) ctx.filter = `blur(${blur * SCALE}px)`;
  const comp = align === 'center' ? (track * size) / 2 : 0;
  ctx.fillText(str, x + comp, y);
  ctx.restore();
}
export function measure(ctx, str, size, weight, family, track = 0) {
  ctx.save(); ctx.font = `${weight} ${size}px ${family}`; ctx.letterSpacing = `${track * size}px`;
  const w = ctx.measureText(str).width - track * size; ctx.restore(); return w;
}

// Handwriting that writes itself on: reveal 0..1 runs across the line(s) left to right.
export function handwrite(ctx, lines, x, y, { size = 60, lh = 1.45, color = C.ink, reveal = 1, alpha = 0.9, rot = 0, blur = 0.35, align = 'left' } = {}) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.font = `400 ${size}px ${F.hand}`;
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = align; ctx.fillStyle = color;
  const widths = lines.map((l) => ctx.measureText(l).width);
  const total = widths.reduce((s, w) => s + w, 0);
  let budget = total * clamp(reveal);
  lines.forEach((l, i) => {
    const yy = i * size * lh;
    const w = widths[i];
    const show = Math.min(w, budget);
    budget -= show;
    if (show <= 0) return;
    const x0 = align === 'center' ? -w / 2 : 0;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0 - 20, yy - size * 1.3, show + 20, size * 2); ctx.clip();
    ctx.globalAlpha = alpha * 0.35; ctx.filter = `blur(${(blur + 1.2) * SCALE}px)`; ctx.fillText(l, 0, yy);   // ink bleed
    ctx.globalAlpha = alpha; ctx.filter = `blur(${blur * SCALE}px)`; ctx.fillText(l, 0, yy);
    ctx.restore();
  });
  ctx.restore();
}

// ------------------------------------------------------------------ phone (a generic prop, no real app UI)
export function phone(ctx, x, y, w, rot, { on = 1, lines = [], time = '23:47', light = 1, typing = 0, banner = null, bannerK = 0 } = {}) {
  const h = w * 2.05, r = w * 0.14;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  // light spill on the surface
  glow(ctx, 0, 0, w * 2.6, '#9fb8ff', 0.30 * on * light);
  ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 40 * SCALE; ctx.shadowOffsetY = 18 * SCALE;
  M.rrect(ctx, -w / 2, -h / 2, w, h, r); ctx.fillStyle = '#0a0b0d'; ctx.fill();
  ctx.shadowColor = 'transparent';
  const eg = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  eg.addColorStop(0, 'rgba(255,255,255,0.18)'); eg.addColorStop(0.5, 'rgba(255,255,255,0.02)'); eg.addColorStop(1, 'rgba(255,255,255,0.10)');
  ctx.strokeStyle = eg; ctx.lineWidth = 3; ctx.stroke();
  const sx = -w / 2 + w * 0.045, sy = -h / 2 + w * 0.045, sw = w * 0.91, sh = h - w * 0.09;
  M.rrect(ctx, sx, sy, sw, sh, r * 0.8); ctx.save(); ctx.clip();
  const bg = ctx.createLinearGradient(0, sy, 0, sy + sh);
  bg.addColorStop(0, '#11141b'); bg.addColorStop(1, '#07080b');
  ctx.globalAlpha = on; ctx.fillStyle = bg; ctx.fillRect(sx, sy, sw, sh);
  // status bar
  txt(ctx, time, sx + sw * 0.12, sy + sw * 0.11, { size: sw * 0.075, weight: 600, family: F.ui, color: '#e8ecf4', align: 'left', alpha: on });
  // message bubbles, newest at the bottom
  let by = sy + sh * 0.66;
  for (let i = lines.length - 1; i >= 0; i--) {
    const { text, me, k = 1 } = lines[i];
    if (k <= 0) continue;
    const fs = sw * 0.088;
    ctx.font = `500 ${fs}px ${F.ui}`;
    const words = text.split(' ');
    const rows = []; let cur = '';
    for (const wd of words) { const tr = cur ? cur + ' ' + wd : wd; if (ctx.measureText(tr).width > sw * 0.66 && cur) { rows.push(cur); cur = wd; } else cur = tr; }
    rows.push(cur);
    const bw = Math.max(...rows.map((rr) => ctx.measureText(rr).width)) + fs * 1.4;
    const bh = rows.length * fs * 1.3 + fs * 0.9;
    const bx = me ? sx + sw - bw - sw * 0.07 : sx + sw * 0.07;
    const yy = by - bh + (1 - E.outCubic(k)) * 30;
    ctx.globalAlpha = on * k;
    M.rrect(ctx, bx, yy, bw, bh, fs * 0.8);
    ctx.fillStyle = me ? '#c9a45c' : '#2a2f3a'; ctx.fill();
    rows.forEach((rr, j) => txt(ctx, rr, bx + fs * 0.7, yy + fs * 0.45 + fs * 1.3 * j + fs * 0.62, { size: fs, weight: 500, family: F.ui, color: me ? '#1a1206' : '#eef1f6', align: 'left', alpha: on * k }));
    by = yy - fs * 0.6;
  }
  if (typing > 0) {   // typing indicator: three dots
    const fs = sw * 0.075, bx = sx + sw * 0.07, yy = sy + sh * 0.78 - fs * 1.9;
    ctx.globalAlpha = on * typing;
    M.rrect(ctx, bx, yy, fs * 3.6, fs * 1.9, fs * 0.9); ctx.fillStyle = '#2a2f3a'; ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = on * typing * (0.4 + 0.6 * Math.max(0, Math.sin(performanceT * 6 - i * 0.9)));
      ctx.beginPath(); ctx.arc(bx + fs * (0.95 + i * 0.85), yy + fs * 0.95, fs * 0.22, 0, Math.PI * 2); ctx.fillStyle = '#c9cfdb'; ctx.fill();
    }
  }
  if (banner && bannerK > 0) {   // notification banner sliding in from the top
    const bh = sw * (banner[1].length > 22 ? 0.34 : 0.26), yy = sy + sw * 0.20 + (1 - E.outCubic(bannerK)) * -bh * 1.5;
    ctx.globalAlpha = on * bannerK;
    M.rrect(ctx, sx + sw * 0.05, yy, sw * 0.9, bh, bh * 0.28); ctx.fillStyle = 'rgba(40,44,54,0.96)'; ctx.fill();
    txt(ctx, banner[0], sx + sw * 0.10, yy + bh * 0.30, { size: sw * 0.068, weight: 700, family: F.ui, color: '#ffffff', align: 'left', alpha: on * bannerK });
    const words = banner[1].split(' '), half = Math.ceil(words.length / 2);
    const two = ctx.measureText ? banner[1].length > 22 : false;
    if (two) {
      txt(ctx, words.slice(0, half).join(' '), sx + sw * 0.10, yy + bh * 0.58, { size: sw * 0.068, weight: 500, family: F.ui, color: '#d6dbe5', align: 'left', alpha: on * bannerK });
      txt(ctx, words.slice(half).join(' '), sx + sw * 0.10, yy + bh * 0.82, { size: sw * 0.068, weight: 500, family: F.ui, color: '#d6dbe5', align: 'left', alpha: on * bannerK });
    } else {
      txt(ctx, banner[1], sx + sw * 0.10, yy + bh * 0.66, { size: sw * 0.068, weight: 500, family: F.ui, color: '#d6dbe5', align: 'left', alpha: on * bannerK });
    }
  }
  ctx.restore();
  // screen glass sheen
  ctx.globalAlpha = 0.06 * on;
  const sg = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh * 0.5);
  sg.addColorStop(0, '#ffffff'); sg.addColorStop(0.4, '#ffffff00');
  M.rrect(ctx, sx, sy, sw, sh, r * 0.8); ctx.fillStyle = sg; ctx.fill();
  ctx.restore();
}
export let performanceT = 0;
export const setT = (t) => { performanceT = t; };

// ------------------------------------------------------------------ glitch (only in mystery moments)
export function glitch(ctx, t, amount, seed = 5) {
  if (amount <= 0.01) return;
  const cv = ctx.canvas, dw = cv.width, dh = cv.height;
  const tmp = glitchBuf(dw, dh);
  tmp.getContext('2d').drawImage(cv, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const frame = Math.floor(t * 24);
  const r = mulberry32(seed * 977 + frame * 131);
  const n = 3 + Math.floor(r() * 6 * amount);
  for (let i = 0; i < n; i++) {
    const y = Math.floor(r() * dh), h = Math.floor(dh * (0.01 + 0.06 * r()));
    const off = Math.round((r() - 0.5) * dw * 0.06 * amount);
    ctx.globalAlpha = 1;
    ctx.drawImage(tmp, 0, y, dw, h, off, y, dw, h);
    ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.35 * amount;
    ctx.drawImage(tmp, 0, y, dw, h, off + 8 * SCALE, y, dw, h);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}
let GB = null;
function glitchBuf(w, h) { if (!GB || GB.width !== w) { GB = document.createElement('canvas'); GB.width = w; GB.height = h; } return GB; }

// ------------------------------------------------------------------ post: grain, vignette, letterbox
const GRAIN = [];
export function initGrain() {
  const gw = Math.round((W * SCALE) / 2), gh = Math.round((H * SCALE) / 2);
  for (let k = 0; k < 6; k++) {
    const cv = document.createElement('canvas'); cv.width = gw; cv.height = gh;
    const c = cv.getContext('2d');
    const id = c.createImageData(gw, gh);
    const r = mulberry32(9001 + k * 7);
    for (let i = 0; i < gw * gh; i++) {
      const v = 128 + ((r() + r() + r() - 1.5) * 120);
      id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255;
    }
    c.putImageData(id, 0, 0);
    GRAIN.push(cv);
  }
}
export function post(ctx, t, { grain = 0.10, vig = 0.55, bars = true } = {}) {
  const f = Math.floor(t * 24 + 0.001);
  // vignette
  if (vig > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'multiply';
    const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, `rgba(0,0,0,${vig})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  // grain (soft-light, half-res, one of six plates, flipped per frame)
  if (grain > 0 && GRAIN.length) {
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = grain;
    const g = GRAIN[f % GRAIN.length];
    const fx = (f >> 2) & 1 ? -1 : 1, fy = (f >> 3) & 1 ? -1 : 1;
    ctx.translate(W / 2, H / 2); ctx.scale(fx, fy);
    ctx.drawImage(g, -W / 2, -H / 2, W, H);
    ctx.restore();
  }
  if (bars && SCOPE > 0) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, SCOPE); ctx.fillRect(0, H - SCOPE, W, SCOPE); }
}
