// ZAEVEN – Frohes neues Jahr 2027 (20 s, 9:16). A pure function of time: window.seek(t) paints frame t.
// Timing is in beats (u) on the measured grid (beats.json, 144 BPM); docs/shotlist.md is the plan.
// The second half of ../zaeven-countdown-promo: there the 0 was missing, here it comes. The page, the ticket, the
// sheets, the letters and the night are the website's own (tools/export_site.cjs); so is the way the fireworks fly.
import * as M from './lib/motion.js';

const { W, H, TAU, E, prog, lerp, clamp, springU, springKeys, SPRING, font, hash01, noise1, shake } = M;
const C = { ink: '#241803', night: '#0b0601', gold: '#ffc928', sun: '#ffd95e', soft: '#ffdf7c', white: '#fffbea' };
const BR = (s) => font(s, 400, 'Brush'), CO = (s, w = 700) => font(s, w, 'Cond');
const TICKET = await (await fetch('assets/img/ticket.json')).json();   // where everything stands on the real ticket, in the page's pixels

// [beat, size, x, y, kind]: the same beats as BURSTS in audio/score.py
const SKY = [
  [4, 1.6, 540, 690, 'ring'], [4, 0.9, 170, 470, 'star'], [4.05, 0.95, 915, 430, 'willow'], [4.1, 0.8, 215, 1060, 'willow'], [4.12, 0.85, 880, 1040, 'star'],
  [5.5, 0.62, 250, 330, 'star'], [6.25, 0.7, 880, 330, 'ring'], [8, 1.2, 540, 420, 'star'], [8.05, 0.8, 130, 640, 'willow'], [8.1, 0.8, 960, 700, 'willow'],
  [9, 0.9, 215, 330, 'ring'], [9.75, 0.66, 860, 330, 'star'], [10.5, 0.85, 540, 330, 'willow'], [11, 0.65, 160, 420, 'star'], [11.2, 0.65, 940, 460, 'ring'],
  [36, 1.6, 540, 700, 'ring'], [36, 1.0, 130, 380, 'star'], [36.05, 1.0, 960, 420, 'willow'], [37.5, 0.7, 960, 1130, 'star'], [39, 0.75, 120, 960, 'willow'],
  [40, 0.95, 900, 300, 'star'], [41.5, 0.66, 150, 330, 'ring'], [42.5, 0.75, 955, 860, 'willow'], [44, 0.9, 140, 560, 'star'], [45, 0.7, 950, 330, 'ring'],
  [46, 1.35, 540, 560, 'star'], [46, 0.9, 110, 900, 'willow'], [46.75, 0.75, 960, 620, 'star'], [47.25, 0.66, 160, 330, 'ring'],
];
const SCALE = ['F4', 'Ab4', 'Bb4', 'C5', 'Eb5', 'F5', 'Ab5', 'Bb5', 'C6', 'Eb6', 'F6'];   // the notes audio/score.py plays for the letters
const YEAR_AT = 7, CODE_AT = 20.5, CODE_STEP = 0.25, TAP = 30;
const HITS = [
  [0, 'three', 'thud', { pitch: 120, to: 52, gain: 0.6 }], [1, 'two', 'thud', { pitch: 126, to: 52, gain: 0.62 }], [2, 'one', 'thud', { pitch: 132, to: 52, gain: 0.66 }],
  [3, 'ZERO', 'impact', { gain: 0.6 }], [3.35, 'light breaks through the 0', 'whoosh', { len: 0.27, from: 500, to: 4200, gain: 0.3 }],
  [4, 'the 0 bursts, the sky is on', 'impact', { gain: 0.9 }], [4.5, 'the sky writes 2027', 'thud', { pitch: 90, to: 40, gain: 0.4 }],
  ...[0, 1, 2, 3].map((i) => [YEAR_AT + i * 0.25, `paper ${'2027'[i]}`, 'thud', { pitch: 130 + 12 * i, to: 60, gain: 0.5 }]),
  [8, 'FROHES', 'impact', { gain: 0.55 }], [9, 'NEUES JAHR', 'thud', { pitch: 100, to: 48, gain: 0.6 }],
  [11.6, 'golden paper sweeps up', 'whoosh', { len: 0.42, from: 500, to: 3000, gain: 0.34 }],
  [12.5, 'the sheet of today', 'thud', { pitch: 150, to: 80, gain: 0.4 }], [13, 'NUR NOCH', 'thud', { pitch: 120, to: 58, gain: 0.5 }], [14, 'HEUTE', 'thud', { pitch: 105, to: 50, gain: 0.6 }],
  [16, '70 %', 'impact', { gain: 0.85 }], [17, 'AUF DEN NORMALPREIS', 'click', { gain: 0.5 }], [18.5, 'MIT DIESEM CODE', 'thud', { pitch: 110, to: 56, gain: 0.45 }],
  [20, 'the page tears', 'thud', { pitch: 90, to: 40, gain: 0.55 }],
  ...Array.from({ length: 11 }, (_, i) => [CODE_AT + i * CODE_STEP, `code letter ${i + 1}`, 'tok', { pitch: SCALE[i], gain: 0.42 }]),
  [23.25, 'swipe to the prices', 'whoosh', { len: 0.26, from: 700, to: 2400, gain: 0.2 }],
  [24, '29,90 €', 'click', { gain: 0.45 }], [24.55, 'crossed out', 'whoosh', { len: 0.14, from: 2000, to: 5000, gain: 0.22 }], [25, '8,97 €', 'thud', { pitch: 110, to: 52, gain: 0.6 }], [25.05, 'cheaper', 'coins', { gain: 0.32 }],
  [26, '45,00 €', 'click', { gain: 0.45 }], [26.55, 'crossed out', 'whoosh', { len: 0.14, from: 2000, to: 5000, gain: 0.22 }], [27, '13,50 €', 'thud', { pitch: 110, to: 52, gain: 0.6 }], [27.05, 'cheaper', 'coins', { gain: 0.32 }],
  [27.7, 'back from the ticket', 'whoosh', { len: 0.42, from: 2600, to: 500, gain: 0.26 }], [28.5, 'EINMAL TIPPEN', 'thud', { pitch: 110, to: 54, gain: 0.5 }],
  [TAP, 'tap', 'pop', { gain: 0.7 }], [30.55, 'to the shop', 'whoosh', { len: 0.3, from: 600, to: 2600, gain: 0.24 }], [31, 'RABATT IST DRIN', 'thud', { pitch: 105, to: 50, gain: 0.55 }],
  [33, 'NUR BIS HEUTE', 'thud', { pitch: 110, to: 52, gain: 0.55 }], [34, '23:59 UHR', 'thud', { pitch: 95, to: 44, gain: 0.7 }],
  [36, 'the poster, the sky', 'impact', { gain: 0.9 }], [39, 'the dates', 'click', { gain: 0.45 }], [40, 'ZAEVEN.EU', 'thud', { pitch: 95, to: 46, gain: 0.6 }],
  [42, '70 % nur heute', 'thud', { pitch: 120, to: 60, gain: 0.5 }], [46, 'last stab', 'impact', { gain: 0.55 }],
];

// ------------------------------------------------------------------ helpers (as in the countdown film)
const BG = {};
const frac = (u) => ((u % 1) + 1) % 1;
const secs = (u, b) => M.TS(u) - M.TS(b);
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; draw(g); return c; };
const at = (ctx, x, y, rot, s, fn) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (s !== 1) ctx.scale(s, s); fn(); ctx.restore(); };
const pic = (ctx, im, w, h) => ctx.drawImage(im, -w / 2, -h / 2, w, h);
function soft(ctx, blur, y, a, fn) { ctx.save(); ctx.shadowColor = `rgba(20,10,0,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; fn(); ctx.restore(); }
function centred(g, str, x, y, f, color) {
  g.font = f; g.textAlign = 'left'; g.fillStyle = color;
  const m = g.measureText(str), w = m.actualBoundingBoxRight + m.actualBoundingBoxLeft, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  g.fillText(str, x - w / 2 + m.actualBoundingBoxLeft, y + h / 2 - m.actualBoundingBoxDescent);
}
const sizes = new Map();
function fit(ctx, str, f, w, max = 900) {               // the size at which str is w pixels wide
  const key = `${str}|${f(100)}|${w}|${max}`;
  if (!sizes.has(key)) { ctx.font = f(100); const m = ctx.measureText(str); sizes.set(key, Math.min(max, (100 * w) / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft))); }
  return sizes.get(key);
}
const press = (k, from) => (k < 1 ? lerp(from, 1, k) : 1 - (k - 1) * 0.5);
// a line that is stamped on at beat b (from close to the lens, overshoots, sits) and thrown off the top at beat out
function line(ctx, u, str, x, y, w, f, color, b, { out = 1e9, rot = 0, under = null, from = 1.75, back = null } = {}) {
  const k = springU(u, b - 0.1, SPRING.bouncy);
  if (k <= 0 || u > out + 0.6) return;
  const go = E.inCubic(prog(u, out, out + 0.5)), dir = hash01(b * 8, 5) - 0.5;
  at(ctx, x + go * dir * 500, y - go * 900, rot + (1 - k) * 0.09 + go * dir, press(k, from), () => {
    if (back) back(k);
    const s = f(fit(ctx, str, f, w));
    if (under) centred(ctx, str, 6, 8, s, under);
    centred(ctx, str, 0, 0, s, color);
  });
}
function brush(ctx, im, w, h) { pic(ctx, im, w, h); ctx.save(); ctx.scale(-1, -1); pic(ctx, im, w * 0.97, h * 0.88); ctx.restore(); }
function star(ctx, x, y, s, color) {
  if (s < 1) return;
  ctx.fillStyle = color; ctx.beginPath();
  for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8, r = k % 2 ? s * 0.13 : s; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
}
function glints(ctx, u, b, x, y, w, h) {                // light that runs over a word
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const life = frac((u - b) * 0.55 + hash01(i, 71)), n = Math.floor((u - b) * 0.55 + hash01(i, 71));
    star(ctx, x + (hash01(i + n * 13, 73) - 0.5) * 2 * w, y + (hash01(i + n * 13, 74) - 0.5) * 2 * h, Math.sin(life * Math.PI) ** 3 * (18 + 34 * hash01(i + n * 13, 72)), 'rgba(255,250,220,.95)');
  }
  ctx.restore();
}
function rays(ctx, cx, cy, turn, grow) {
  if (grow <= 0) return;
  const R = 1900 * grow; ctx.fillStyle = 'rgba(176,112,6,.34)'; ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = turn + (i * TAU) / 24, w = 0.05, r = R * (0.86 + 0.14 * hash01(i, 21));
    ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - w) * r, cy + Math.sin(a - w) * r); ctx.lineTo(cx + Math.cos(a + w) * r, cy + Math.sin(a + w) * r); ctx.closePath();
  }
  ctx.fill();
}
function flash(ctx, u, b, x, y) {                       // brightest where it comes from; screened, so that gold stays gold
  const t = secs(u, b), a = Math.min(1, 1.25 * Math.exp(-t * 11)), R = 1500 * (1 + 0.5 * E.outCubic(clamp(t / 0.3)));
  if (t < 0 || t > 0.45) return;
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = a; ctx.drawImage(BG.flash, x - R, y - R, 2 * R, 2 * R); ctx.restore();
}
const rim = (x, y, w, h) => (a, b) => {                 // sparks thrown outwards from the edge of something that lands
  const side = Math.floor(a * 4), q = a * 4 - side - 0.5, way = (b - 0.5) * 1.3;
  return side === 0 ? [x + q * w, y - h / 2, way - TAU / 4] : side === 1 ? [x + w / 2, y + q * h, way] : side === 2 ? [x + q * w, y + h / 2, way + TAU / 4] : [x - w / 2, y + q * h, way + TAU / 2];
};

// ------------------------------------------------------------------ fire (the website's sparkler, without chance)
const LIGHTS = ['#fff8e2', '#ffe9ad', '#ffd95e', '#ffb52e'];
function sparkler(ctx, u, x, y, r, { part, quick = false, k = 1, on = 1 }) {
  if (on <= 0) return;
  const f = Math.floor(M.TS(u) * 30), rnd = (i, s) => hash01(i + f * 977, s), a = part * TAU - TAU / 4, tail = quick ? TAU * 0.86 : clamp(part) * TAU;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const steps = quick ? 34 : Math.max(2, Math.ceil(part * 60));
  for (let i = 0; i < steps; i++) {
    const k0 = i / steps, k1 = (i + 1) / steps, far = quick ? k1 ** 2.2 : 0.75 + 0.25 * k1 ** 6;
    for (const [wide, ink, alpha] of [[15, '#ff9d14', 0.13], [5.5, '#ffc928', 0.4], [1.9, '#fff6d8', 0.95]]) {
      ctx.globalAlpha = alpha * far * on * (0.82 + 0.18 * rnd(i, 3)); ctx.strokeStyle = ink; ctx.lineWidth = wide * k;
      ctx.beginPath(); ctx.arc(x, y, r, a - tail * (1 - k0), a - tail * (1 - k1) + 0.004); ctx.stroke();
    }
  }
  const glitter = Math.round((quick ? 60 : 110) * clamp(tail / TAU, 0.05, 1));
  for (let i = 0; i < glitter; i++) {
    const q = quick ? Math.sqrt(rnd(i, 4)) : rnd(i, 4), w = a - tail * (1 - q), r0 = r + (rnd(i, 5) - 0.5) * 16 * k, len = (1.5 + 6 * rnd(i, 6)) * k, lean = w + (rnd(i, 7) - 0.5) * 1.8;
    ctx.globalAlpha = (quick ? q * q : 0.9) * (0.3 + 0.7 * rnd(i, 8)) * on; ctx.strokeStyle = LIGHTS[i % 4]; ctx.lineWidth = (0.7 + rnd(i, 9)) * k;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(w) * r0, y + Math.sin(w) * r0); ctx.lineTo(x + Math.cos(w) * r0 + Math.cos(lean) * len, y + Math.sin(w) * r0 + Math.sin(lean) * len); ctx.stroke();
  }
  const hx = x + Math.cos(a) * r, hy = y + Math.sin(a) * r, size = (92 + 18 * rnd(1, 10)) * k;
  ctx.globalAlpha = on; ctx.drawImage(BG.glow, hx - size / 2, hy - size / 2, size, size);
  for (let i = 0; i < 18; i++) {
    const d = rnd(i, 11) * TAU, len = (9 + 31 * rnd(i, 12)) * (rnd(i, 13) < 0.2 ? 1.6 : 1) * k;
    ctx.globalAlpha = (0.5 + 0.5 * rnd(i, 14)) * on; ctx.strokeStyle = LIGHTS[i % 4]; ctx.lineWidth = (0.8 + rnd(i, 15)) * k;
    ctx.beginPath(); ctx.moveTo(hx + Math.cos(d) * 3 * k, hy + Math.sin(d) * 3 * k); ctx.lineTo(hx + Math.cos(d) * len, hy + Math.sin(d) * len); ctx.stroke();
  }
  ctx.restore();
}
// a shower of sparks, thrown from a line of points at beat b
function shower(ctx, u, b, n, seed, from, power = 1) {
  const t = secs(u, b);
  if (t < 0 || t > 1.3) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const life = 0.45 + 0.8 * hash01(i, seed), q = 1 - t / life;
    if (q <= 0) continue;
    const [x, y, a] = from(hash01(i, seed + 1), hash01(i, seed + 2)), v = (300 + 1300 * hash01(i, seed + 3) ** 2) * power, e = Math.exp(-2.6 * t), d = (1 - e) / 2.6, vx = Math.cos(a) * v, vy = Math.sin(a) * v;
    const px = x + vx * d, py = y + vy * d + 520 * t * t;
    ctx.globalAlpha = Math.min(1, q * 1.6); ctx.strokeStyle = LIGHTS[i % 4]; ctx.lineWidth = 2 + 4 * q;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - vx * e * 0.03, py - (vy * e + 1040 * t) * 0.03); ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ fireworks: the website's three kinds, its inks and its writing
const INK = ['#ffc928', '#f2d27c', '#ffffff', '#ffa632'];
const FANS = new Map();
function sparks(kind, seed) {
  const key = kind + seed;
  if (!FANS.has(key)) {
    const r = (i, s) => hash01(i + seed * 57, s), a = Math.floor(r(0, 90) * 4), b = (a + 1 + Math.floor(r(1, 90) * 3)) % 4;
    const fan = (n, far, ink, more, o = 0) => Array.from({ length: n }, (_, i) => { const w = ((i + (r(i + o, 91) - 0.5) * 0.28) / n) * TAU; return { x: Math.cos(w) * far(i), y: Math.sin(w) * far(i), ink: INK[ink(i)], trail: 0.7, drop: 0.3, ...more }; });
    const n = 2 * Math.round(8 + 2 * r(2, 93));
    FANS.set(key, kind === 'willow' ? fan(20, (i) => 0.62 + 0.38 * r(i, 92), () => a, { trail: 1.1, drop: 0.95 })
      : kind === 'ring' ? [...fan(26, () => 1, () => a, { trail: 0.34 }), ...fan(12, () => 0.46, () => b, { trail: 0.5 }, 40)]
        : fan(n, (i) => (i % 2 ? 0.58 : 1), (i) => (i % 2 ? b : a), {}));
  }
  return FANS.get(key);
}
function burst(ctx, u, [b, size, x, y, kind], seed) {
  const t0 = secs(u, b), rise = 0.42, r = 268 * size;
  if (t0 < -rise || t0 > 2.6) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  if (t0 < 0) {                                         // the rocket on its way up
    if (b !== 4 && b !== 36) {
      const fx = x + (hash01(seed, 95) - 0.5) * 240, fy = Math.min(H - 330, y + r * 2.6), k = 1 + t0 / rise, q = (v) => { const c = clamp(v); return [fx + (x - fx) * c * c + Math.sin(v * 9) * 7, fy + (y - fy) * (1 - (1 - c) ** 2)]; };
      ctx.strokeStyle = ctx.fillStyle = INK[seed % 4];
      ctx.globalAlpha = 0.25; ctx.lineWidth = 24; ctx.beginPath(); ctx.moveTo(...q(k - 0.13)); ctx.lineTo(...q(k)); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = 9 * (1 - k * 0.45); ctx.beginPath(); ctx.moveTo(...q(k - 0.15)); ctx.lineTo(...q(k)); ctx.stroke();
      for (let i = 1; i < 8; i++) if (k > 0.15 + i * 0.05) { const [sx, sy] = q(k - 0.15 - i * 0.05); ctx.fillRect(sx + Math.sin(M.TS(u) * 60 + i * 2) * 7, sy, 7 - i * 0.7, 7 - i * 0.7); }
    }
    ctx.restore(); return;
  }
  const t = t0 / (kind === 'willow' ? 2.5 : 1.9), thick = clamp(size * 1.02, 0.7, 1.35);
  if (t >= 1) { ctx.restore(); return; }
  if (t < 0.26) { const q = (1 - t / 0.26) ** 1.5, R = r * 1.25; ctx.globalAlpha = 0.85 * q; ctx.drawImage(BG.glow, x - R, y - R, 2 * R, 2 * R); }
  const head = 1 - Math.exp(-8 * (t + 0.016)), end = 1 - clamp((t - 0.62) / 0.38);
  sparks(kind, seed).forEach((p, i) => {
    const q = (k) => [x + p.x * k * r, y + (p.y * k + p.drop * t * t * (k / head) ** 2) * r];
    const v = clamp((t - 0.05) / (0.12 + 0.62 * p.trail)), tail = head * v * v * (3 - 2 * v);
    ctx.strokeStyle = ctx.fillStyle = p.ink;
    if (v < 1) {
      const [x0, y0] = q(tail), [x1, y1] = q((tail + head) / 2), [x2, y2] = q(head);
      for (const [wide, alpha] of [[4.2, 0.13], [1, 1]]) {
        ctx.globalAlpha = alpha; ctx.lineWidth = 9 * thick * wide * (1 - 0.45 * v);
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(2 * x1 - (x0 + x2) / 2, 2 * y1 - (y0 + y2) / 2, x2, y2); ctx.stroke();
      }
    }
    if (t > 0.06 && !(t > 0.5 && Math.sin(t0 * 31 + i * 2.3) < -0.25 - end * 0.5)) {   // they flicker before they go out
      const [hx, hy] = q(head), s = 9 * thick * (0.35 + 0.65 * end);
      ctx.globalAlpha = 0.5; ctx.drawImage(BG.glow, hx - s * 4, hy - s * 4, s * 8, s * 8);
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(hx, hy, s, 0, TAU); ctx.fill();
    }
  });
  ctx.restore();
}
const lightAt = (u) => SKY.reduce((sum, [b, size]) => { const t = secs(u, b); return t < 0 ? sum : sum + size * 0.55 * Math.exp(-3.2 * t); }, 0);

// the writing: single strokes as on the website, a spark every GAP, half its width is 1
const STROKES = {
  0: [0.5, 0, 0.15, 0.12, 0, 0.45, 0, 0.95, 0.15, 1.28, 0.5, 1.4, 0.85, 1.28, 1, 0.95, 1, 0.45, 0.85, 0.12, 0.5, 0],
  2: [0, 0.38, 0.14, 0.1, 0.5, 0, 0.86, 0.1, 1, 0.4, 0.86, 0.72, 0, 1.4, 1, 1.4], 7: [0, 0, 1, 0, 0.35, 1.4],
};
const YEAR = [...'2027'].flatMap((c, n) => {
  const l = STROKES[c], out = [], half = (4 * 1.36 - 0.36) / 2;
  for (let i = 0; i < l.length - 2; i += 2) {
    const [x0, y0, x1, y1] = l.slice(i, i + 4), m = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 0.085));
    for (let j = 0; j < m; j++) out.push({ n, x: (n * 1.36 + x0 + ((x1 - x0) * j) / m - half) / half, y: (y0 + ((y1 - y0) * j) / m - 0.7) / half });
  }
  return out;
});
function skyYear(ctx, u, b, x, y, r, landed) {
  const t = secs(u, b);
  if (t < 0) return;
  const head = 1 - Math.exp(-6.5 * (t + 0.02));
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  YEAR.forEach((p, i) => {
    if (p.n < landed) return;                            // the paper number has taken its place
    const px = x + p.x * head * r, py = y + (p.y * head + 0.02 * t * t) * r, ink = i % 4 ? '#ffffff' : C.gold, tw = 1 + 0.28 * Math.sin(t * 24 + i * 2.3);
    if (t < 0.5) { ctx.globalAlpha = 0.5 * (1 - t / 0.5); ctx.strokeStyle = ink; ctx.lineWidth = 4; const k = head * clamp(t / 0.42); ctx.beginPath(); ctx.moveTo(x + p.x * k * r, y + p.y * k * r); ctx.lineTo(px, py); ctx.stroke(); }
    ctx.globalAlpha = 0.6; ctx.drawImage(BG.glow, px - 27, py - 27, 54, 54);
    ctx.globalAlpha = 1; ctx.fillStyle = ink; ctx.beginPath(); ctx.arc(px, py, 7.6 * tw, 0, TAU); ctx.fill();
  });
  ctx.restore();
}

// ------------------------------------------------------------------ golden paper in the air (the website's confetti, in closed form)
const PAPERS = ['#ffc928', '#fff2c9', '#b87d00', '#fffdf3', '#f2d27c', '#5c3d00'];
function confetti(ctx, u, b, x, y, n, seed, { dir = -TAU / 4, spread = 1.13, power = 1, g = 1500 } = {}) {
  const t = secs(u, b);
  if (t < 0 || t > 5) return;
  const drag = 2.1, e = Math.exp(-drag * t);
  for (let i = 0; i < n; i++) {
    const r = (s) => hash01(i, seed + s), a = dir + (r(1) - 0.5) * 2 * spread, v = (700 + 1900 * r(2)) * power, s = 14 + 20 * r(3), flip = r(4) * 6 + (5 + 6 * r(5)) * t;
    const px = x + (Math.cos(a) * v * (1 - e)) / drag + 34 * Math.sin(flip), py = y + (g * t) / drag + ((Math.sin(a) * v - g / drag) * (1 - e)) / drag;
    if (py > H + 50 || px < -50 || px > W + 50) continue;
    ctx.save(); ctx.translate(px, py); ctx.rotate(r(6) * 6 + (r(7) - 0.5) * 12 * t); ctx.scale(1, Math.cos(flip)); ctx.fillStyle = PAPERS[i % 6];
    ctx.beginPath(); ctx.moveTo(-s, -s * (0.4 + 0.4 * r(8))); ctx.lineTo(s * (0.6 + 0.4 * r(9)), -s * 0.6); ctx.lineTo(s, s * (0.3 + 0.4 * r(10))); ctx.lineTo(-s * (0.5 + 0.4 * r(11)), s * 0.6); ctx.closePath(); ctx.fill(); ctx.restore();
  }
}

// ------------------------------------------------------------------ paper that tears (as in the countdown film)
const LINES = new Map();
function tearLine(seed) {
  if (!LINES.has(seed)) {
    const x0 = 0.38 + 0.24 * hash01(1, seed), x1 = 0.38 + 0.24 * hash01(2, seed);
    LINES.set(seed, Array.from({ length: 23 }, (_, i) => { const y = i / 22; return [lerp(x0, x1, y) + (hash01(i, seed + 7) - 0.5) * 0.05 + 0.045 * Math.sin(y * 8 + seed) + 0.012 * Math.sin(y * 31 + seed * 3), y * 1.02 - 0.01, hash01(i, seed + 9)]; }));
  }
  return LINES.get(seed);
}
const face = (ctx, im, w, h) => ctx.drawImage(im, -w / 2, -h / 2, w, h);
function half(ctx, im, w, h, seed, side) {
  const L = tearLine(seed), far = side * 0.6;
  for (const rim of [1, 0]) {
    ctx.save(); ctx.beginPath(); ctx.moveTo(far * w, -0.52 * h);
    for (const [x, y, r] of L) ctx.lineTo((x - 0.5 - side * rim * (0.006 + 0.022 * r)) * w, (y - 0.5) * h);
    ctx.lineTo(far * w, 0.52 * h); ctx.closePath(); ctx.clip();
    if (rim) { ctx.fillStyle = C.white; ctx.fillRect(-w / 2, -h / 2, w, h); } else face(ctx, im, w, h);
    ctx.restore();
  }
}
function gap(ctx, w, h, seed, p, dark = C.night) {
  if (p <= 0.01) return;
  const L = tearLine(seed), open = [];
  for (const [i, [x, y]] of L.entries()) {
    if (y <= p) { open.push([x, y]); continue; }
    const [x0, y0] = L[i - 1] ?? L[i], q = y === y0 ? 0 : (p - y0) / (y - y0); open.push([x0 + (x - x0) * q, p]); break;
  }
  const wide = (y) => 0.001 + (1 - y / Math.max(p, 0.01)) * (0.012 + p * 0.085);
  ctx.beginPath();
  open.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo']((x - wide(y) - 0.5) * w, (y - 0.5) * h));
  open.reverse().forEach(([x, y]) => ctx.lineTo((x + wide(y) - 0.5) * w, (y - 0.5) * h));
  ctx.closePath(); ctx.fillStyle = dark; ctx.fill(); ctx.strokeStyle = C.white; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
}
function crack(ctx, w, h, seed, p, power) {             // the same tear with something bright behind it
  if (p <= 0.01) return;
  ctx.save(); ctx.shadowColor = '#ff9d14'; ctx.shadowBlur = 90 * power; gap(ctx, w, h, seed, p, '#fffdf0'); ctx.shadowBlur = 40; gap(ctx, w, h, seed, p, '#fffdf0'); ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [x, y] of tearLine(seed)) if (y <= p) { const r = (150 + 260 * power) * (1 - 0.6 * (y / p)); ctx.globalAlpha = 0.34 * power; ctx.drawImage(BG.glow, (x - 0.5) * w - r, (y - 0.5) * h - r, 2 * r, 2 * r); }
  ctx.restore();
}
function flight(ctx, im, w, h, seed, t, T = 0.8) {
  const k = t / T;
  if (k < 0 || k > 1.25) return;
  for (const side of [-1, 1]) {
    const far = 0.8 + 0.75 * hash01(side + 3, seed), up = 0.3 + 0.35 * hash01(side + 5, seed), spin = 0.7 + 0.9 * hash01(side + 7, seed);
    ctx.save(); ctx.translate(side * far * k * w, (-up * k + (up + 1.9) * k * k) * h); ctx.rotate(side * spin * k); const s = 1 + 0.35 * k; ctx.scale(s, s);
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 40; half(ctx, im, w, h, seed, side); ctx.restore();
  }
}
function pad(ctx, IMG, { x, y, w, h, rot = 0, s = 1 }, inside, bind = IMG.bind, torn = null) {
  at(ctx, x, y, rot, s, () => {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
    ctx.save(); ctx.rotate(-0.019); ctx.fillStyle = '#a8770f'; ctx.fillRect(-w / 2, -h * 0.48, w, h * 1.006); ctx.restore(); ctx.restore();
    ctx.save(); ctx.rotate(0.021); ctx.fillStyle = '#d9b45c'; ctx.fillRect(-w / 2, -h * 0.48, w, h * 0.996); ctx.restore();
    if (inside) inside(w, h);
    if (torn) torn(w, h);
    if (bind) {
      ctx.drawImage(bind, -w * 0.525, -h * 0.55, w * 1.05, h * 0.16);
      const g = ctx.createRadialGradient(-w * 0.012, -h * 0.575, 1, 0, -h * 0.565, w * 0.036); g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#c9a24a'); g.addColorStop(1, '#5c3d00');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -h * 0.565, w * 0.035, 0, TAU); ctx.fill();
    }
  });
}

// ------------------------------------------------------------------ the night and its crowd
function nightSky(ctx, heat) {
  ctx.globalAlpha = 1; ctx.drawImage(BG.night0, 0, 0);
  if (heat > 0) { ctx.globalAlpha = clamp(heat); ctx.drawImage(BG.night1, 0, 0); ctx.globalAlpha = 1; }
}
function crowd(ctx, u, heat, hop, y = 1036) {           // down on the beat, up between two
  const w = 1404, h = (w * 690) / 1080, dy = 30 - hop * 34 * Math.abs(Math.sin(Math.PI * u));
  ctx.drawImage(BG.crowd0, (W - w) / 2, y + dy, w, h); ctx.globalAlpha = clamp(heat); ctx.drawImage(BG.crowd1, (W - w) / 2, y + dy, w, h); ctx.globalAlpha = 1;
  ctx.fillStyle = '#1a0f02'; ctx.fillRect(0, y + dy + h - 2, W, 120);
}

// ------------------------------------------------------------------ 1  3, 2, 1, 0 (b0-4)
const PAD = { x: 540, y: 940, w: 700, h: 812 };
function scene1(ctx, u, IMG) {
  const i = Math.min(3, Math.floor(u)), f = u - i, n = 3 - i, near = E.inQuad(prog(u, 3.3, 4)), heat = 0.5 + 0.1 * i + 0.4 * Math.exp(-f * 5) + 0.3 * near;
  nightSky(ctx, heat); crowd(ctx, u, heat, 0.5);
  ctx.save();
  shake(ctx, u, i, 14 + 6 * i, 40 + i, 0.16);
  ctx.translate(near * 10 * noise1(u * 40, 5), near * 10 * noise1(u * 40, 6));
  M.zoomAbout(ctx, 1 + 0.05 * E.inQuad(u / 4) + 0.04 * Math.exp(-f * 7), PAD.x, PAD.y);
  line(ctx, u, 'MITTERNACHT', 540, 262, 760, BR, C.soft, -0.7, { rot: -0.02, under: 'rgba(0,0,0,.6)' });
  line(ctx, u, 'AUF ZAEVEN.EU', 540, 383, 560, BR, C.white, -0.6, { rot: -0.02, under: 'rgba(0,0,0,.6)' });
  sparkler(ctx, u, PAD.x, PAD.y, 486, n ? { part: u, quick: true, k: 2.1 } : { part: 1, k: 2.3 });
  const settle = springU(u, i - 0.02, SPRING.wobbly);
  pad(ctx, IMG, { ...PAD, rot: (1 - settle) * (i % 2 ? 0.05 : -0.05) }, (w, h) => {
    face(ctx, IMG[`s${n}`], w, h);
    if (n) gap(ctx, w, h, 100 + n, 0.55 * E.inQuad(prog(f, 0.3, 1))); else crack(ctx, w, h, 100, 0.96 * near, near);
  }, IMG.bind, (w, h) => { for (let j = Math.max(0, i - 1); j <= i; j++) flight(ctx, IMG[`s${4 - j}`], w, h, 104 - j, secs(u, j) + (j ? 0 : 0.05)); });
  for (let j = Math.max(0, i - 1); j <= i; j++) shower(ctx, u, j, 70 + 30 * j, 300 + j * 10, (a, b) => { const q = tearLine(104 - j)[Math.floor(b * 22)]; return [PAD.x + (q[0] - 0.5) * PAD.w, PAD.y + (q[1] - 0.5) * PAD.h, a * TAU]; }, 0.9 + 0.08 * j);
  ctx.restore();
}

// ------------------------------------------------------------------ 2  the sky (b4-12.6)
const YEAR_POS = { x: 540, y: 640, w: 214 };
function letter(ctx, u, im, x, y, w, rot, b, from = 2.6) {
  const k = springU(u, b - 0.07, SPRING.bouncy);
  if (k > 0) at(ctx, x, y, rot + (1 - k) * 0.5, press(k, from), () => pic(ctx, im, (w * im.width) / (im.width - 28), (w * im.height) / (im.width - 28)));
}
const TILT = { 1: -0.07, 2: 0.052, 3: -0.035, 4: 0.07, 5: -0.052, 6: 0.035 };   // the website's cut-out letters lean like this
function scene2(ctx, u, IMG) {
  const t = secs(u, 4), heat = lightAt(u), landed = Math.floor((u - YEAR_AT) / 0.25) + 1;
  nightSky(ctx, 0.35 + heat * 0.6);
  ctx.save();
  shake(ctx, u, 4, 44, 61, 0.26); for (let i = 0; i < 4; i++) shake(ctx, u, YEAR_AT + i * 0.25, 9, 62 + i, 0.1); shake(ctx, u, 8, 22, 66, 0.18); shake(ctx, u, 9, 13, 67, 0.14);
  M.zoomAbout(ctx, lerp(1.12, 1, E.outExpo(prog(u, 4, 5.4))) + 0.035 * prog(u, 5, 12), 540, 760);
  SKY.forEach((s, i) => { if (s[0] < 30) burst(ctx, u, s, i); });
  crowd(ctx, u, 0.25 + heat, 1);
  if (t < 0.9) pad(ctx, IMG, { ...PAD, y: PAD.y + 1500 * t + 7600 * t * t, rot: 1.4 * t * t }, null);
  at(ctx, PAD.x, PAD.y, 0, 1, () => flight(ctx, IMG.s0, PAD.w, PAD.h, 100, t + 0.03, 0.62));
  shower(ctx, u, 4, 260, 700, (a, b) => { const w = a * TAU; return [540 + Math.cos(w) * 486, PAD.y + Math.sin(w) * 486, w + (b - 0.5) * 0.9]; }, 1.7);
  if (landed < 4) skyYear(ctx, u, 4.5, YEAR_POS.x, YEAR_POS.y, 440, landed);
  // the words stand on their own shade, so that the sparks behind them do not eat them
  const shade = E.outCubic(prog(u, 7.9, 8.6));
  if (shade > 0) { const g = ctx.createRadialGradient(540, 0, 60, 540, 0, 600); g.addColorStop(0, `rgba(12,6,0,${0.66 * shade})`); g.addColorStop(0.6, `rgba(12,6,0,${0.5 * shade})`); g.addColorStop(1, 'rgba(12,6,0,0)'); ctx.save(); ctx.translate(0, 1020); ctx.scale(1, 0.46); ctx.fillStyle = g; ctx.fillRect(-100, -700, W + 200, 1400); ctx.restore(); }
  confetti(ctx, u, 8, 540, 1640, 130, 800, { power: 1.75, spread: 0.72 });
  confetti(ctx, u, 9.5, -20, 1500, 60, 840, { dir: -1.12, spread: 0.45, power: 1.5 }); confetti(ctx, u, 9.5, W + 20, 1500, 60, 860, { dir: -2.02, spread: 0.45, power: 1.5 });
  for (let i = 0; i < 4; i++) {
    const beat = u > 8 ? Math.exp(-frac(u) * 6) : 0;
    letter(ctx, u, IMG[`y${i}`], YEAR_POS.x + (i - 1.5) * 222, YEAR_POS.y + (i % 2 ? 8 : -8) - 14 * beat * ((i + Math.floor(u)) % 2), YEAR_POS.w, TILT[[5, 4, 1, 3][i]], YEAR_AT + i * 0.25);
    shower(ctx, u, YEAR_AT + i * 0.25, 46, 720 + i * 7, rim(YEAR_POS.x + (i - 1.5) * 222, YEAR_POS.y, 214, 250), 1);
  }
  line(ctx, u, 'FROHES', 496, 926, 560, BR, C.soft, 8, { rot: -0.03, under: 'rgba(0,0,0,.7)', from: 2.2 });
  line(ctx, u, 'NEUES JAHR!', 512, 1094, 812, BR, C.soft, 9, { rot: -0.025, under: 'rgba(0,0,0,.7)', from: 2.2 });
  ctx.restore();
  flash(ctx, u, 4, 540, 760);
}

// ------------------------------------------------------------------ golden paper sweeps up over the night (b11.6-12.8)
function edge(ctx, y, seed, amp) {                      // everything below a torn edge at height y
  ctx.beginPath(); ctx.moveTo(-60, H + 400); ctx.lineTo(-60, y);
  for (let i = 0; i <= 34; i++) ctx.lineTo(-60 + i * 36, y - i * 1.6 + (hash01(i, seed) - 0.5) * amp + 16 * Math.sin(i * 0.7 + seed));
  ctx.lineTo(W + 60, H + 400); ctx.closePath();
}
function sweep(ctx, u, b, below, above) {
  const front = lerp(H + 170, -330, E.inOutSine(prog(u, b, b + 0.95))), tail = lerp(H + 170, -330, E.inOutSine(prog(u, b + 0.34, b + 1.25)));
  if (front > -60) below();
  if (tail < H + 90) { ctx.save(); edge(ctx, tail, 11, 44); ctx.clip(); above(); ctx.restore(); }
  const pts = (y, seed, amp, d) => Array.from({ length: 35 }, (_, i) => [-60 + i * 36, y - i * 1.6 + (hash01(i, seed) - 0.5) * amp + 16 * Math.sin(i * 0.7 + seed) + d * (0.5 + hash01(i, seed + 40))]);
  const band = (d) => { const p = new Path2D(), a = pts(front, 23, 52, -d), z = pts(tail, 11, 44, d); a.forEach((q, i) => p[i ? 'lineTo' : 'moveTo'](...q)); z.reverse().forEach((q) => p.lineTo(...q)); p.closePath(); return p; };
  ctx.save(); ctx.shadowColor = 'rgba(20,6,0,.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = -20; ctx.fillStyle = C.white; ctx.fill(band(26)); ctx.restore();
  ctx.save(); ctx.clip(band(0)); ctx.drawImage(BG.foil, 0, front - 100, W, 2600);
  const g = ctx.createLinearGradient(0, front, 0, tail); g.addColorStop(0, 'rgba(60,30,0,.35)'); g.addColorStop(0.2, 'rgba(255,240,190,.2)'); g.addColorStop(0.75, 'rgba(60,30,0,0)'); g.addColorStop(1, 'rgba(60,30,0,.4)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
}

// ------------------------------------------------------------------ 3  only today: 70 % (b12-20)
function scene3(ctx, u, IMG) {
  const paper = 'rgba(255,248,220,.6)', big = springU(u, 15.9, SPRING.bouncy);
  ctx.drawImage(BG.gold, 0, 0);
  ctx.save();
  shake(ctx, u, 13, 8, 81, 0.12); shake(ctx, u, 14, 14, 82, 0.14); shake(ctx, u, 16, 42, 83, 0.24); shake(ctx, u, 17, 10, 84, 0.12);
  rays(ctx, 540, 850, u * 0.04, E.outExpo(prog(u, 12.5, 14)));
  M.zoomAbout(ctx, 1 + 0.012 * Math.exp(-frac(u) * 6) + 0.03 * prog(u, 12, 20), 540, 850);
  // today: first it fills the frame, then it makes room for the 70 %
  const day = springU(u, 12.42, SPRING.bouncy), p = springU(u, 15.45, { stiffness: 230, damping: 25 }), move = (x, y, k, fn) => at(ctx, lerp(540, x, p), lerp(y, fn.y, p), 0, lerp(k, 1, p), fn.draw);
  if (day > 0) at(ctx, lerp(540, 270, p), lerp(812, 432, p), lerp(0.035, -0.075, p) + (1 - day) * -0.6, press(day, 1.9) * lerp(1.9, 1, p), () => pad(ctx, IMG, { x: 0, y: 0, w: 322, h: 374 }, (w, h) => face(ctx, IMG.jan, w, h), BG.bind));
  move(722, 304, 1.56, { y: 336, draw: () => line(ctx, u, 'NUR NOCH', 0, 0, 500, BR, C.ink, 13, { rot: -0.03, under: paper }) });
  move(722, 1290, 1.5, { y: 506, draw: () => line(ctx, u, 'HEUTE!', 0, 0, 440, BR, C.sun, 14, { rot: -0.03, from: 2.2, back: () => brush(ctx, BG.brushInk, 590, 184) }) });
  if (big > 0) {
    line(ctx, u, '70 %', 540, 876, 790, BR, C.sun, 16, { rot: -0.03, from: 3, back: () => soft(ctx, 40, 20, 0.45, () => brush(ctx, BG.brushInk, 1130, 520)) });
    if (u > 16) glints(ctx, u, 16, 540, 876, 380, 140);
    shower(ctx, u, 16, 220, 740, rim(540, 876, 980, 330), 1.6);
  }
  line(ctx, u, 'AUF DEN NORMALPREIS', 520, 1206, 780, CO, C.ink, 17, { rot: -0.03, under: paper });
  line(ctx, u, 'MIT DIESEM CODE:', 520, 1366, 740, BR, C.ink, 18.5, { rot: -0.03, under: paper });
  ctx.restore();
}

// ------------------------------------------------------------------ 4  the real page in the phone: the ticket, its prices, the tap, the shop (b20-36)
const VW = 390, VH = 844, BAR = 92;
function phone(ctx, x, y, s, rot, paint) {              // x, y: middle of the screen's upper edge
  at(ctx, x, y, rot, s, () => {
    ctx.translate(-VW / 2, 0);
    ctx.save(); ctx.shadowColor = 'rgba(10,3,0,.55)'; ctx.shadowBlur = 46 * s; ctx.shadowOffsetY = 26 * s;
    ctx.fillStyle = '#0c0a09'; ctx.beginPath(); ctx.roundRect(-13, -13, VW + 26, VH + 26, 62); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#6d645a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.roundRect(-12, -12, VW + 24, VH + 24, 61); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.roundRect(0, 0, VW, VH, 49); ctx.clip(); paint(); ctx.restore();
  });
}
function status(ctx, time) {
  const back = '#efc65f', ink = C.ink, lock = 134;
  ctx.fillStyle = back; ctx.fillRect(0, 0, VW, BAR + 1);
  centred(ctx, time, 58, 25, CO(21), ink);
  ctx.strokeStyle = ink; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(318, 18.5, 25, 13, 4); ctx.stroke();
  ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(320.4, 20.9, 17, 8.2, 2); ctx.fill(); ctx.fillRect(344.4, 23, 2, 4);
  ctx.fillStyle = '#fbe5a6'; ctx.beginPath(); ctx.roundRect(22, 44, VW - 44, 42, 13); ctx.fill();
  ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(lock - 7, 62, 14, 11.5, 2.4); ctx.fill();
  ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(lock, 61.5, 4.4, Math.PI, 0); ctx.stroke();
  ctx.font = CO(29, 600); ctx.textAlign = 'left'; ctx.fillText('zaeven.eu', lock + 16, 74.5);
}
const NEAR = { s: 2.9, y: 230 }, FAR = { s: 1.6, y: 548 };
const SCROLL = [[0, TICKET.card.y - 12], [23.25, 790], [27.75, 600]];
const FULL = 27.62;                                     // from here on the page as it is: letters and prices are printed on it
function text(ctx, q, dx = 0, str = q.text) {           // one of the ticket's own texts, in its place
  ctx.font = `${q.weight === '500' ? 500 : q.weight} ${q.size}px ${q.family === 'Barlow' ? 'Body' : 'Cond'}`; ctx.textAlign = 'left'; ctx.fillStyle = q.color; ctx.letterSpacing = q.spacing === 'normal' ? '0px' : q.spacing;
  ctx.fillText(str.trimEnd(), q.x + dx, q.y); ctx.letterSpacing = '0px';
}
const grown = (ctx, q, s, rot, fn) => { const cx = q.x + q.w / 2, cy = q.y - q.size * 0.35; ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(s, s); ctx.translate(-cx, -cy); fn(); ctx.restore(); };
function printed(ctx, u, IMG) {                         // what lands on the empty ticket
  TICKET.letters.forEach((l, i) => {
    const b = CODE_AT + i * CODE_STEP, k = springU(u, b - 0.06, SPRING.bouncy);
    if (k <= 0) return;
    const im = IMG[`c${i}`], w = l.em * (l.k === 3 ? 0.9 : 1), kk = w / (im.width - 28);
    at(ctx, l.x + l.w / 2, l.y + l.h / 2, TILT[l.k] + (1 - k) * 0.7, press(k, 3.2), () => pic(ctx, im, im.width * kk, im.height * kk));
  });
  TICKET.rows.forEach((row, i) => {
    const b = 24 + 2 * i, [name, price, , old, without] = row.texts, still = E.inOutSine(prog(u, b + 1.2, b + 1.58)), won = lerp(springU(u, b + 0.9, SPRING.bouncy), 1, still), look = Math.exp(-(((u - b - 0.12) / 0.2) ** 2));
    text(ctx, name); ctx.fillStyle = TICKET.rule.color; ctx.fillRect(row.x, row.y + row.h - 2, row.w, 2);
    // the normal price stands where the new one will: it is looked at, struck out and pushed aside
    const go = lerp(springU(u, b + 0.88, SPRING.snappy), 1, still), strike = E.outCubic(prog(u, b + 0.55, b + 0.78)), s = lerp(1.62, 1, go) * (1 + 0.22 * look), ox = lerp(-15, 0, go);
    ctx.save(); ctx.translate(ox, 0);
    grown(ctx, old, s, 0, () => { text(ctx, old); if (strike > 0) { ctx.strokeStyle = go > 0.5 ? old.color : '#b3261e'; ctx.lineWidth = lerp(3.2, 1.7, go); ctx.lineCap = 'round'; ctx.beginPath(); const y = old.y - old.size * 0.33; ctx.moveTo(old.x - 1, y); ctx.lineTo(old.x + (old.w + 1) * strike, y); ctx.stroke(); } });
    ctx.restore();
    if (won > 0) { grown(ctx, price, press(won, 3.4), (1 - won) * -0.25, () => text(ctx, price)); ctx.globalAlpha = clamp(prog(u, b + 1.2, b + 1.4)); text(ctx, without); ctx.globalAlpha = 1; }
  });
}
const SHOP = { scroll: 236, price: { x: 78, y: 636, rx: 44, ry: 21 } };
function screen(ctx, u, IMG) {
  const y = springKeys(u, SCROLL, { stiffness: 170, damping: 24 }), go = springU(u, 30.55, { stiffness: 150, damping: 22 }), far = VH - BAR;
  if (go < 0.999) {
    ctx.save(); ctx.translate(0, BAR - y - go * far);
    ctx.drawImage(u < FULL ? IMG.blank : IMG.special, 0, 0, VW, IMG.special.height / 3);
    if (u < FULL) printed(ctx, u, IMG);
    const down = u > TAP - 0.06 && u < TAP + 0.3 ? 1 : 0, b = TICKET.button;            // the button gives way
    if (down) { ctx.fillStyle = '#fdecbb'; ctx.fillRect(b.x - 2, b.y - 2, b.w + 9, b.h + 9); ctx.drawImage(IMG.special, b.x * 3, b.y * 3, (b.w - 1) * 3, (b.h - 1) * 3, b.x + 3, b.y + 3, b.w - 1, b.h - 1); }
    ctx.restore();
  }
  if (go > 0) {
    ctx.save(); ctx.translate(0, BAR - SHOP.scroll + (1 - go) * far); ctx.drawImage(IMG.shop, 0, 0, VW, IMG.shop.height / 3);
    const p = E.inOutSine(prog(u, 31.35, 32.1)), { x, y: py, rx, ry } = SHOP.price;      // a pen circles the new price
    if (p > 0) { ctx.strokeStyle = '#b3261e'; ctx.lineWidth = 4.4; ctx.lineCap = 'round'; ctx.beginPath(); for (let i = 0; i <= 44 * p; i++) { const a = -2.4 + (i / 44) * TAU * 1.12, r = 1 + 0.06 * Math.sin(i * 0.4) + 0.05 * (i / 44); ctx.lineTo(x + Math.cos(a) * rx * r, py + Math.sin(a) * ry * r); } ctx.stroke(); }
    ctx.restore();
  }
  status(ctx, '12:00');
}
function scene4(ctx, u, IMG) {
  const back = E.inOutCubic(prog(u, 27.7, 28.55)), s = NEAR.s * (FAR.s / NEAR.s) ** back, tick = u > 28.6 ? Math.exp(-frac(u) * 8) : 0, hush = E.inQuad(prog(u, 35.4, 36));
  const x = 540, y = lerp(NEAR.y, FAR.y, back) + hush * 70, rot = -0.022 * back * (1 + 0.2 * Math.sin(u * 0.9)) + 0.004 * tick * (Math.floor(u) % 2 ? 1 : -1);
  ctx.drawImage(BG.gold, 0, 0);
  rays(ctx, 540, 1180, u * 0.04, back);
  ctx.save();
  for (let i = 0; i < 11; i++) shake(ctx, u, CODE_AT + i * CODE_STEP, 5, 100 + i, 0.06);
  shake(ctx, u, 25, 16, 121, 0.14); shake(ctx, u, 27, 16, 122, 0.14); shake(ctx, u, TAP, 9, 123, 0.1); shake(ctx, u, 34, 18, 124, 0.16);
  phone(ctx, x, y, s, rot, () => screen(ctx, u, IMG));
  const on = (px, py) => { const c = Math.cos(rot), n = Math.sin(rot), ax = (px - VW / 2) * s, ay = py * s; return [x + ax * c - ay * n, y + ax * n + ay * c]; };
  // the finger
  const b = TICKET.button, [tx, ty] = on(b.x + b.w * 0.6, BAR + b.y + b.h / 2 - 600), come = E.outCubic(prog(u, 29, 29.85)), leave = prog(u, 30.35, 30.7);
  if (come > 0 && leave < 1) {
    const press = 1 - 0.24 * Math.exp(-(((u - TAP) / 0.13) ** 2));
    ctx.save(); ctx.globalAlpha = 1 - leave;
    at(ctx, tx + (1 - come) * 330, ty + (1 - come) * 420, 0, press, () => soft(ctx, 26, 10, 0.5, () => { ctx.fillStyle = 'rgba(255,255,255,.86)'; ctx.beginPath(); ctx.arc(0, 0, 50, 0, TAU); ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 6; ctx.stroke(); }));
    ctx.restore();
  }
  const ring = prog(u, TAP, TAP + 0.9);
  if (ring > 0 && ring < 1) { ctx.strokeStyle = C.ink; ctx.globalAlpha = 1 - ring; ctx.lineWidth = 13 * (1 - ring) + 2; ctx.beginPath(); ctx.arc(tx, ty, 50 + 210 * E.outCubic(ring), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; }
  confetti(ctx, u, TAP, tx, ty, 80, 900, { power: 1.25, g: 3400 });
  const paper = 'rgba(255,248,220,.6)';
  line(ctx, u, 'EINMAL TIPPEN,', 540, 288, 800, BR, C.ink, 28.5, { out: 32.35, rot: -0.025, under: paper });
  line(ctx, u, 'RABATT IST DRIN.', 540, 436, 850, BR, C.ink, 31, { out: 32.45, rot: -0.025, under: paper });
  line(ctx, u, 'NUR BIS HEUTE,', 540, 276, 760, BR, C.ink, 33, { rot: -0.025, under: paper });
  line(ctx, u, '23:59 UHR!', 540, 440, 680, BR, C.sun, 34, { rot: -0.025, from: 2.3, back: () => soft(ctx, 24, 12, 0.4, () => brush(ctx, BG.brushInk, 960, 232)) });
  ctx.restore();
  if (u < 21.6) at(ctx, 540, 960, 0, 1, () => flight(ctx, BG.offer, W, H, 107, secs(u, 20) + 0.02, 0.62));   // the golden page, torn from top to bottom
}

// ------------------------------------------------------------------ 5  the tour (b36-48)
function scene5(ctx, u, IMG) {
  const heat = lightAt(u), beat = Math.exp(-frac(u) * 6), say = u > 43.7 ? 1 : 0;
  nightSky(ctx, 0.4 + heat * 0.6);
  ctx.save();
  shake(ctx, u, 36, 44, 141, 0.26); shake(ctx, u, 40, 16, 142, 0.14); shake(ctx, u, 42, 9, 143, 0.12); shake(ctx, u, 46, 20, 144, 0.18);
  SKY.forEach((s, i) => { if (s[0] > 30) burst(ctx, u, s, i); });
  crowd(ctx, u, 0.25 + heat, 1);
  confetti(ctx, u, 36, -20, 1330, 60, 940, { dir: -1.05, spread: 0.45, power: 1.5 }); confetti(ctx, u, 36, W + 20, 1330, 60, 960, { dir: -2.09, spread: 0.45, power: 1.5 });
  confetti(ctx, u, 46, -20, 1330, 50, 980, { dir: -1.05, spread: 0.45, power: 1.5 }); confetti(ctx, u, 46, W + 20, 1330, 50, 990, { dir: -2.09, spread: 0.45, power: 1.5 });
  flash(ctx, u, 36, 540, 700);
  const k = springU(u, 35.93, SPRING.bouncy);
  at(ctx, 540, 688, -0.022 + (1 - k) * 0.1 + 0.005 * Math.sin(u * 0.8), press(k, 1.55) * (1 + 0.01 * beat), () => soft(ctx, 60, 26, 0.7, () => pic(ctx, BG.poster, 748, 959)));
  // the sticker, beside the logo and never on it
  const st = springU(u, 41.92, SPRING.bouncy);
  if (st > 0) at(ctx, 905, 496, 0.16 + (1 - st) * 1.2 + 0.03 * beat, press(st, 2.2), () => {
    soft(ctx, 24, 12, 0.55, () => pic(ctx, BG.sticker, 288, 288));
    centred(ctx, '70 %', 0, -24, BR(fit(ctx, '70 %', BR, 190)), C.sun); centred(ctx, 'NUR HEUTE', 0, 62, CO(fit(ctx, 'NUR HEUTE', CO, 168)), C.white);
  });
  const b = springU(u, 39.93, SPRING.bouncy);
  if (b > 0) at(ctx, 515, 1304, -0.03, press(b, 2) * (1 + 0.035 * beat * say), () => {
    soft(ctx, 34, 16, 0.6, () => pic(ctx, IMG.strip, 1010, 258));
    const f = BR(fit(ctx, 'ZAEVEN.EU', BR, 740)); centred(ctx, 'ZAEVEN.EU', 6, 11, f, 'rgba(255,244,200,.75)'); centred(ctx, 'ZAEVEN.EU', 0, 3, f, C.ink);
  });
  const d = springU(u, 38.93, SPRING.bouncy), dates = '13 STÄDTE · 06.08. BIS 23.10.2027';
  if (d > 0) at(ctx, 500, lerp(1290, 1456, springU(u, 39.93, SPRING.snappy)), 0.012 + (1 - d) * 0.2, press(d, 1.6), () => {
    soft(ctx, 14, 7, 0.4, () => pic(ctx, IMG.tape, 830, 104)); centred(ctx, dates, 0, 2, CO(fit(ctx, dates, CO, 710)), C.ink);
  });
  ctx.restore();
}

M.film({
  fonts: ["400 100px 'Brush'", "500 100px 'Cond'", "600 100px 'Cond'", "700 100px 'Cond'", "400 100px 'Body'"],
  images: {
    sky0: 'assets/img/sky-0.jpg', sky1: 'assets/img/sky-1.jpg', crowd0: 'assets/img/crowd-0.webp', crowd1: 'assets/img/crowd-1.webp',
    foil: 'assets/img/gold-bg.jpg', leaf: 'assets/img/gold-paper.jpg', brushGold: 'assets/img/gold-brush-wide.webp', strip: 'assets/img/gold-strip.webp', tape: 'assets/img/tape-1.webp', bind: 'assets/img/bind.png',
    special: 'assets/img/page-special.jpg', blank: 'assets/img/page-blank.jpg', shop: 'assets/img/page-shop.jpg', hero: 'assets/img/hero.jpg', jan: 'assets/img/sheet-jan.jpg',
    ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`s${i}`, `assets/img/sheet-${i}.jpg`])),
    ...Object.fromEntries([0, 1, 2, 3].map((i) => [`y${i}`, `assets/img/letter-y${i}.png`])),
    ...Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`c${i}`, `assets/img/letter-c${i}.png`])),
  },
  hits: HITS,
  samples: (t) => { const u = M.U(t); return u < 6 || (u > 6.8 && u < 9.6) || (u > 11.5 && u < 14.6) || (u > 15.8 && u < 28.8) || (u > 29.8 && u < 31.5) || (u > 32.8 && u < 37.5) ? 10 : 6; },
  init(ctx, IMG) {
    const vignette = (g, color, a) => { const v = g.createRadialGradient(540, 860, 520, 540, 960, 1300); v.addColorStop(0, `rgba(${color},0)`); v.addColorStop(1, `rgba(${color},${a})`); g.fillStyle = v; g.fillRect(0, 0, W, H); };
    BG.foil = canvas(1080, 2600, (g) => M.cover(g, IMG.foil, 0, 0, 1080, 2600, { fx: 0.4 }));
    BG.gold = canvas(W, H, (g) => { M.cover(g, IMG.leaf, 0, 0, W, H, { zoom: 1 }); g.globalAlpha = 0.35; M.cover(g, IMG.foil, 0, 0, W, H, { fx: 0.7 }); g.globalAlpha = 1; vignette(g, '120,66,0', 0.5); });
    BG.night0 = canvas(W, H, (g) => g.drawImage(IMG.sky0, 0, 0, W, H)); BG.night1 = canvas(W, H, (g) => g.drawImage(IMG.sky1, 0, 0, W, H));
    for (const n of [0, 1]) BG[`crowd${n}`] = canvas(1080, 690, (g) => g.drawImage(IMG[`crowd${n}`], 0, 0, 1080, 690));
    const tint = (im, color, a) => canvas(im.width, im.height, (g) => { g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = a; g.fillStyle = color; g.fillRect(0, 0, im.width, im.height); });
    BG.bind = canvas(IMG.bind.width, IMG.bind.height, (g) => { const { width: w, height: h } = IMG.bind; g.drawImage(IMG.bind, 0, 0); g.drawImage(IMG.bind, w * 0.06, 0, w * 0.3, h, w * 0.35, 0, w * 0.3, h); });
    BG.brushInk = tint(IMG.brushGold, '#241803', 0.97);
    BG.glow = canvas(128, 128, (g) => { const l = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [q, c] of [[0, '#fffdf3'], [0.08, '#ffeeb5'], [0.25, '#ffc92888'], [0.6, '#ff9d1420'], [1, '#ff9d1400']]) l.addColorStop(q, c); g.fillStyle = l; g.fillRect(0, 0, 128, 128); });
    BG.flash = canvas(512, 512, (g) => { const l = g.createRadialGradient(256, 256, 0, 256, 256, 256); for (const [q, c] of [[0, '#ffffff'], [0.12, '#fffaf0'], [0.24, '#ffe7a6f5'], [0.42, '#ffb93ab8'], [0.7, '#ff860a55'], [1, '#ff6a0000']]) l.addColorStop(q, c); g.fillStyle = l; g.fillRect(0, 0, 512, 512); });
    // the poster: the top of the home page (390 x 482 of its pixels), torn out
    const ragged = (g, w, h, d, seed) => {
      const j = (i, s) => d * (0.25 + 0.75 * hash01(i, seed + s)), n = 30; g.beginPath();
      for (let i = 0; i <= n; i++) g.lineTo((w * i) / n, j(i, 1)); for (let i = 0; i <= n; i++) g.lineTo(w - j(i, 2), (h * i) / n);
      for (let i = n; i >= 0; i--) g.lineTo((w * i) / n, h - j(i, 3)); for (let i = n; i >= 0; i--) g.lineTo(j(i, 4), (h * i) / n); g.closePath();
    };
    const top = canvas(1170, 1446, (g) => { g.drawImage(IMG.hero, 0, 142 * 3, 1170, 1446, 0, 0, 1170, 1446); g.globalCompositeOperation = 'destination-in'; const l = g.createLinearGradient(0, 0, 0, 34); l.addColorStop(0, '#0000'); l.addColorStop(1, '#000'); g.fillStyle = l; g.fillRect(0, 0, 1170, 1446); });
    BG.poster = canvas(1170, 1500, (g) => { g.fillStyle = C.white; ragged(g, 1170, 1500, 9, 5); g.fill(); ragged(g, 1170, 1500, 40, 6); g.clip(); g.save(); g.translate(0, 108); g.scale(1, -1); g.drawImage(IMG.hero, 0, 142 * 3, 1170, 108, 0, 0, 1170, 108); g.restore(); g.drawImage(IMG.leaf, 0, 0, IMG.leaf.width, 60, 0, 0, 1170, 108); g.drawImage(top, 0, 54); });
    BG.sticker = canvas(576, 576, (g) => { for (const [r, color] of [[280, C.white], [262, C.ink]]) { g.fillStyle = color; g.beginPath(); for (let i = 0; i < 64; i++) { const a = (i * TAU) / 64, q = r * (0.965 + 0.035 * hash01(i, r)); g.lineTo(288 + Math.cos(a) * q, 288 + Math.sin(a) * q); } g.closePath(); g.fill(); } });
    BG.offer = canvas(W, H, (g) => scene3(g, 19.98, IMG));
  },
  draw(ctx, u, t, IMG) {
    ctx.imageSmoothingQuality = 'high';
    if (u < 4) return scene1(ctx, u, IMG);
    if (u < 11.6) return scene2(ctx, u, IMG);
    if (u < 12.9) return sweep(ctx, u, 11.6, () => scene2(ctx, u, IMG), () => scene3(ctx, u, IMG));
    if (u < 20) return scene3(ctx, u, IMG);
    if (u < 36) return scene4(ctx, u, IMG);
    return scene5(ctx, u, IMG);
  },
});
