// chalk.js: the chalkboard toolkit for this film. Everything here is a pure function of its inputs;
// textures are built once in initChalk() from seeded noise and never change afterwards.
import * as M from './lib/motion.js';

const { lerp, clamp, mulberry32, hash01, noise1, TAU } = M;
// The film is drawn on a portrait board (world 1080x1920). For 9:16 that is the frame; for 16:9 the stage's
// safe band (y 240..1500) is scaled to the frame height and centred, and the board simply runs on at the sides.
export const W = 1080, H = 1920;
export const SCR_W = M.W, SCR_H = M.H;
export const FMT = (() => {
  const m = new DOMMatrix();
  if (SCR_W === W && SCR_H === H) return m;
  const [b0, b1] = [240, 1500], s = SCR_H / (b1 - b0);
  m.translateSelf(SCR_W / 2, SCR_H / 2); m.scaleSelf(s, s); m.translateSelf(-W / 2, -(b0 + b1) / 2);
  return m;
})();

export const C = {
  board: '#1E2723',
  chalk: '#EFECE3',
  accent: '#FFD24A',      // the one accent: yellow chalk
};

// ------------------------------------------------------------------ textures
export const TEX = { board: null, grain: {}, pat: {} };
const BOARD_PAD = 260;    // the board is larger than the frame so the camera can move

function grainCanvas(rgb, seed, density = 1) {
  const S = 512, cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const c = cv.getContext('2d');
  const im = c.createImageData(S, S), d = im.data, r = mulberry32(seed);
  // low-frequency "pressure" field (bilinear value noise on a coarse lattice) x fine tooth speckle
  const G = 16, lat = [];
  for (let i = 0; i < G * G; i++) lat.push(r());
  const at = (x, y) => lat[((y % G) + G) % G * G + (((x % G) + G) % G)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const gx = (x / S) * G, gy = (y / S) * G * 2.2;   // stretched: streaks run with the stroke-ish
    const ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
    const low = lerp(lerp(at(ix, iy), at(ix + 1, iy), fx), lerp(at(ix, iy + 1), at(ix + 1, iy + 1), fx), fy);
    const tooth = r();
    let a = tooth < 0.16 * density + 0.18 * (1 - low) ? 0 : 0.55 + 0.45 * r() * (0.6 + 0.4 * low);
    if (r() < 0.012) a = 1;
    const k = (y * S + x) * 4;
    d[k] = rgb[0]; d[k + 1] = rgb[1]; d[k + 2] = rgb[2]; d[k + 3] = Math.round(255 * a);
  }
  c.putImageData(im, 0, 0);
  return cv;
}

function buildBoard() {
  const bw = W + 2 * BOARD_PAD, bh = H + 2 * BOARD_PAD;
  const cv = document.createElement('canvas');
  cv.width = bw; cv.height = bh;
  const c = cv.getContext('2d');
  const r = mulberry32(77);
  c.fillStyle = C.board; c.fillRect(0, 0, bw, bh);
  // slate mottling
  for (let i = 0; i < 70; i++) {
    const x = r() * bw, y = r() * bh, rad = 120 + r() * 520;
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    const light = r() < 0.5;
    g.addColorStop(0, light ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // old eraser swirls: wide, faint, blurred arcs (a board that has been used)
  c.save(); c.filter = 'blur(14px)'; c.lineCap = 'round';
  for (let i = 0; i < 26; i++) {
    const x = r() * bw, y = r() * bh, rad = 140 + r() * 420, a0 = r() * TAU;
    c.strokeStyle = `rgba(239,236,227,${0.018 + r() * 0.03})`;
    c.lineWidth = 50 + r() * 90;
    c.beginPath(); c.arc(x, y, rad, a0, a0 + 0.8 + r() * 1.6); c.stroke();
  }
  // long horizontal wipe bands
  for (let i = 0; i < 9; i++) {
    const y = r() * bh;
    c.fillStyle = `rgba(239,236,227,${0.012 + r() * 0.02})`;
    c.fillRect(-50, y, bw + 100, 40 + r() * 120);
  }
  c.restore();
  // fine dust speckle
  const im = c.getImageData(0, 0, bw, bh), d = im.data;
  for (let k = 0; k < d.length; k += 4) {
    const v = r();
    if (v < 0.035) { const a = 8 + r() * 26; d[k] += a; d[k + 1] += a; d[k + 2] += a; }
    else if (v < 0.07) { d[k] -= 6; d[k + 1] -= 6; d[k + 2] -= 6; }
  }
  c.putImageData(im, 0, 0);
  // vignette (into the board, so it moves with the camera only slightly: re-drawn screen-fixed in post too)
  return cv;
}

export function initChalk(ctx) {
  TEX.board = buildBoard();
  TEX.grain.chalk = grainCanvas([239, 236, 227], 11);
  TEX.grain.accent = grainCanvas([255, 210, 74], 23);
  TEX.grain.dense = grainCanvas([239, 236, 227], 31, 0.4);
  TEX.grain.denseAccent = grainCanvas([255, 210, 74], 37, 0.4);
  for (const k of Object.keys(TEX.grain)) TEX.pat[k] = ctx.createPattern(TEX.grain[k], 'repeat');
}

// ------------------------------------------------------------------ camera
// CAM maps board/world coordinates (frame-sized, origin top-left of the frame) to the screen.
export let CAM = new DOMMatrix();
export function setCamera(ctx, { x = 0, y = 0, s = 1, r = 0, cx = W / 2, cy = H / 2 } = {}) {
  const m = new DOMMatrix();
  m.translateSelf(cx, cy); m.rotateSelf(r * 180 / Math.PI); m.scaleSelf(s, s); m.translateSelf(-cx + x, -cy + y);
  CAM = FMT.multiply(m);
  ctx.setTransform(CAM);
}
// the board, tiled with mirrored copies (no seams) over whatever part of the world the camera sees
export function drawBoard(ctx) {
  const inv = CAM.inverse();
  const pts = [[0, 0], [SCR_W, 0], [0, SCR_H], [SCR_W, SCR_H]].map(([x, y]) => inv.transformPoint(new DOMPoint(x, y)));
  const x0 = Math.min(...pts.map((p) => p.x)), x1 = Math.max(...pts.map((p) => p.x));
  const y0 = Math.min(...pts.map((p) => p.y)), y1 = Math.max(...pts.map((p) => p.y));
  const TW = TEX.board.width, TH = TEX.board.height;
  for (let i = Math.floor((x0 + BOARD_PAD) / TW); i <= Math.floor((x1 + BOARD_PAD) / TW); i++) {
    for (let j = Math.floor((y0 + BOARD_PAD) / TH); j <= Math.floor((y1 + BOARD_PAD) / TH); j++) {
      ctx.save();
      ctx.translate(-BOARD_PAD + i * TW + (i & 1 ? TW : 0), -BOARD_PAD + j * TH + (j & 1 ? TH : 0));
      ctx.scale(i & 1 ? -1 : 1, j & 1 ? -1 : 1);
      ctx.drawImage(TEX.board, 0, 0);
      ctx.restore();
    }
  }
}
// boil: during the build the hand jitter re-seeds 12x a second (the chalk lines vibrate)
export const STATE = { boil: 0, wob: 1 };
// the chalk grain is anchored to the board, whatever local transform a drawing uses
function pattern(key) {
  const p = TEX.pat[key];
  p.setTransform(ctx_inv_current.multiply(CAM));
  return p;
}
let ctx_inv_current = new DOMMatrix();
function bindPattern(ctx, key) {
  ctx_inv_current = ctx.getTransform().inverse();
  return pattern(key);
}
const colKey = (col, dense) => (col === 'accent' ? (dense ? 'denseAccent' : 'accent') : (dense ? 'dense' : 'chalk'));

// ------------------------------------------------------------------ geometry helpers
export function ellipsePts(cx, cy, rx, ry, a0 = 0, a1 = TAU, n = 64, rot = 0) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * (i / n);
    const x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    out.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  return out;
}
export function linePts(x0, y0, x1, y1, n = 6) {
  const out = [];
  for (let i = 0; i <= n; i++) out.push([lerp(x0, x1, i / n), lerp(y0, y1, i / n)]);
  return out;
}
export function polyPts(arr, close = false, sub = 4) {
  const out = [];
  const P = close ? [...arr, arr[0]] : arr;
  for (let i = 0; i < P.length - 1; i++) {
    for (let k = 0; k < sub; k++) out.push([lerp(P[i][0], P[i + 1][0], k / sub), lerp(P[i][1], P[i + 1][1], k / sub)]);
  }
  out.push(P[P.length - 1].slice());
  return out;
}
export function rrectPts(x, y, w, h, r, n = 6) {
  const pts = [];
  const arc = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI / 2) * (i / n); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  arc(x + w - r, y + r, -Math.PI / 2); arc(x + w - r, y + h - r, 0); arc(x + r, y + h - r, Math.PI / 2); arc(x + r, y + r, Math.PI);
  pts.push(pts[0].slice());
  return polyPts(pts, false, 3);
}
export function transformPts(pts, { x = 0, y = 0, s = 1, r = 0, sx = 1, sy = 1 } = {}) {
  const c = Math.cos(r), sn = Math.sin(r);
  return pts.map(([px, py]) => { const a = px * s * sx, b = py * s * sy; return [x + a * c - b * sn, y + a * sn + b * c]; });
}
function lengths(pts) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return L;
}
export function pointAt(pts, p) {
  const L = lengths(pts), tot = L[L.length - 1], d = clamp(p) * tot;
  let i = 1;
  while (i < L.length - 1 && L[i] < d) i++;
  const f = (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
  const a = pts[i - 1], b = pts[i];
  return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), Math.atan2(b[1] - a[1], b[0] - a[0])];
}

// ------------------------------------------------------------------ chalk strokes
// pts: polyline in the current local coordinates. p: fraction drawn (write-on). wobble: hand jitter (px).
export function chalk(ctx, pts, { w = 7, col = 'chalk', p = 1, alpha = 1, wob = 1.6, seed = 1, dense = false } = {}) {
  if (p <= 0 || pts.length < 2 || alpha <= 0) return;
  let P = pts;
  wob *= STATE.wob; seed += STATE.boil;
  if (wob > 0) P = pts.map(([x, y]) => [x + wob * noise1(x * 0.021 + y * 0.013, seed), y + wob * noise1(y * 0.019 - x * 0.011, seed + 5)]);
  let n = P.length;
  if (p < 1) {
    const L = lengths(P), d = L[n - 1] * p;
    let i = 1;
    while (i < n && L[i] <= d) i++;
    if (i >= n) i = n - 1;
    const f = (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
    P = P.slice(0, i); P.push([lerp(P[i - 1][0], pts[i][0], f), lerp(P[i - 1][1], pts[i][1], f)]);
    n = P.length;
  }
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]);
  for (let i = 1; i < n; i++) ctx.lineTo(P[i][0], P[i][1]);
  ctx.strokeStyle = bindPattern(ctx, colKey(col, dense));
  ctx.globalAlpha = alpha; ctx.lineWidth = w;
  ctx.stroke();
  ctx.globalAlpha = alpha * 0.65; ctx.lineWidth = w * 0.5;
  ctx.translate(w * 0.12, -w * 0.08);
  ctx.stroke();
  ctx.restore();
}
// several strokes drawn one after another over one progress value (a drawing's write-on)
export function chalkSet(ctx, strokes, p, opts = {}) {
  if (p <= 0) return;
  const lens = strokes.map((s) => { const L = lengths(s); return L[L.length - 1]; });
  const tot = lens.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  strokes.forEach((s, i) => {
    const a = acc / tot, b = (acc + lens[i]) / tot;
    acc += lens[i];
    const q = clamp((p - a) / Math.max(1e-6, b - a));
    if (q > 0) chalk(ctx, s, { ...opts, p: q, seed: (opts.seed || 1) + i * 7 });
  });
}
// where the chalk tip is at progress p of a stroke set (for dust)
export function tipOf(strokes, p) {
  const lens = strokes.map((s) => { const L = lengths(s); return L[L.length - 1]; });
  const tot = lens.reduce((a, b) => a + b, 0) || 1;
  let acc = 0;
  for (let i = 0; i < strokes.length; i++) {
    const b = (acc + lens[i]) / tot;
    if (p <= b || i === strokes.length - 1) return pointAt(strokes[i], clamp((p - acc / tot) / Math.max(1e-6, lens[i] / tot)));
    acc += lens[i];
  }
  return [0, 0, 0];
}
// solid chalk fill of a closed shape (scribble-dense), e.g. a stamped word
export function chalkFill(ctx, pathFn, { col = 'chalk', alpha = 0.9 } = {}) {
  ctx.save();
  ctx.fillStyle = bindPattern(ctx, colKey(col, true));
  ctx.globalAlpha = alpha;
  ctx.beginPath(); pathFn(ctx); ctx.fill('nonzero');
  ctx.restore();
}
// hatch fill: diagonal chalk lines clipped to a shape; p reveals the hatch left to right
export function hatchFill(ctx, pathFn, bbox, { col = 'chalk', gap = 11, w = 4, angle = -0.9, p = 1, alpha = 0.85, seed = 3 } = {}) {
  if (p <= 0) return;
  ctx.save();
  ctx.beginPath(); pathFn(ctx); ctx.clip('nonzero');
  const [x0, y0, x1, y1] = bbox;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + 10;
  const ca = Math.cos(angle), sa = Math.sin(angle);
  const n = Math.ceil((2 * R) / gap);
  for (let i = 0; i <= n; i++) {
    const off = -R + i * gap;
    if (i / n > p) break;
    const ax = cx + ca * -R - sa * off, ay = cy + sa * -R + ca * off;
    const bx = cx + ca * R - sa * off, by = cy + sa * R + ca * off;
    chalk(ctx, linePts(ax, ay, bx, by, 8), { w, col, alpha, wob: 1.2, seed: seed + i });
  }
  ctx.restore();
}

// ------------------------------------------------------------------ dust
// Chalk dust: particles shed at the tip while drawing (t0..t1, tip(p) gives the position), falling.
export function dustTrail(ctx, tipFn, t0, t1, t, { n = 26, seed = 9, col = C.chalk, life = 0.55, size = 2.2 } = {}) {
  if (t < t0 || t > t1 + life) return;
  ctx.save(); ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const ts = lerp(t0, t1, (i + hash01(i, seed)) / n);
    const age = t - ts;
    if (age < 0 || age > life) continue;
    const [x, y] = tipFn((ts - t0) / Math.max(1e-6, t1 - t0));
    const vx = (hash01(i, seed + 1) - 0.5) * 60, vy = -20 + hash01(i, seed + 2) * 30;
    const px = x + vx * age, py = y + vy * age + 260 * age * age;
    ctx.globalAlpha = (1 - age / life) * 0.8;
    const s = size * (0.5 + hash01(i, seed + 3));
    ctx.fillRect(px - s / 2, py - s / 2, s, s);
  }
  ctx.restore();
}
// a puff of dust at an impact (time t0 seconds)
export function dustBurst(ctx, x, y, t0, t, { n = 40, spread = 260, seed = 4, col = C.chalk, life = 0.9, size = 3 } = {}) {
  const age = t - t0;
  if (age < 0 || age > life) return;
  ctx.save(); ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = hash01(i, seed) * TAU, sp = spread * (0.3 + 0.7 * hash01(i, seed + 1));
    const k = 1 - Math.exp(-age * 5.5);
    const px = x + Math.cos(a) * sp * k, py = y + Math.sin(a) * sp * k * 0.7 + 90 * age * age;
    ctx.globalAlpha = (1 - age / life) ** 1.5 * 0.85;
    const s = size * (0.4 + 1.2 * hash01(i, seed + 2));
    ctx.fillRect(px - s / 2, py - s / 2, s, s);
  }
  // soft cloud
  const g = ctx.createRadialGradient(x, y, 0, x, y, spread * 0.9);
  g.addColorStop(0, `rgba(239,236,227,${0.22 * (1 - age / life)})`);
  g.addColorStop(1, 'rgba(239,236,227,0)');
  ctx.globalAlpha = 1; ctx.fillStyle = g;
  ctx.fillRect(x - spread, y - spread, spread * 2, spread * 2);
  ctx.restore();
}

// ------------------------------------------------------------------ Anton lettering (baked outlines)
export let GLY = null;
export async function loadGlyphs() {
  GLY = await fetch('assets/anton_glyphs.json').then((r) => r.json());
}
const antonCache = new Map();
// Lay out a string in Anton at `size` px: glyph offsets + scaled contours, cached.
export function anton(str, size, track = 0) {
  const key = `${str}|${size}|${track}`;
  if (antonCache.has(key)) return antonCache.get(key);
  const k = size / GLY.meta.size;
  const out = []; let x = 0;
  const chars = [...str];
  chars.forEach((ch, i) => {
    const g = GLY.glyphs[ch] || GLY.glyphs['?'];
    if (ch !== ' ') out.push({ ch, x, adv: g.adv * k, contours: g.c.map((c) => c.map(([a, b]) => [a * k + x, b * k])) });
    x += g.adv * k + track;
    if (i < chars.length - 1) x += (GLY.kern[ch + chars[i + 1]] || 0) * k;
  });
  const L = { glyphs: out, width: x - track, size, cap: GLY.meta.capHeight * k };
  antonCache.set(key, L);
  return L;
}
// Draw laid-out Anton text with baseline-left at (x, y).
//   trace: outline write-on progress (0..1) per glyph (number or fn(i, n) -> 0..1)
//   fill:  chalk fill amount (0..1) per glyph (number or fn)
export function drawAnton(ctx, L, x, y, { trace = 1, fill = 1, col = 'chalk', w = null, fillAlpha = 0.92, hatch = false, seed = 1 } = {}) {
  const n = L.glyphs.length;
  const lw = w ?? Math.max(2.5, L.size * 0.035);
  ctx.save(); ctx.translate(x, y);
  L.glyphs.forEach((g, i) => {
    const tr = typeof trace === 'function' ? trace(i, n) : trace;
    const fl = typeof fill === 'function' ? fill(i, n) : fill;
    if (fl > 0) {
      const path = (c) => { for (const ct of g.contours) { c.moveTo(ct[0][0], ct[0][1]); for (let j = 1; j < ct.length; j++) c.lineTo(ct[j][0], ct[j][1]); c.closePath(); } };
      if (hatch) {
        const xs = g.contours.flat();
        const bb = [Math.min(...xs.map((p) => p[0])), Math.min(...xs.map((p) => p[1])), Math.max(...xs.map((p) => p[0])), Math.max(...xs.map((p) => p[1]))];
        hatchFill(ctx, path, bb, { col, p: fl, gap: Math.max(7, L.size * 0.075), w: Math.max(2.5, L.size * 0.03), seed: seed + i });
      } else chalkFill(ctx, path, { col, alpha: fillAlpha * fl });
    }
    if (tr > 0) chalkSet(ctx, g.contours, tr, { w: lw, col, wob: Math.max(0.8, L.size * 0.008), seed: seed + i * 13 });
  });
  ctx.restore();
}

// ------------------------------------------------------------------ handwriting (Caveat)
// A handwritten line revealed left to right; p in 0..1. Returns the tip position (for dust).
export function script(ctx, str, x, y, size, p, { col = 'chalk', align = 'left', alpha = 1 } = {}) {
  ctx.save();
  ctx.font = `700 ${size}px UI`;
  const w = ctx.measureText(str).width;
  const x0 = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  if (p < 1) { ctx.beginPath(); ctx.rect(x0 - size, y - size * 1.4, size + w * clamp(p), size * 2.2); ctx.clip(); }
  ctx.fillStyle = bindPattern(ctx, colKey(col, true));
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'left';
  ctx.fillText(str, x0, y);
  ctx.globalAlpha = alpha * 0.5; ctx.fillText(str, x0 + 1.2, y - 0.8);
  ctx.restore();
  return [x0 + w * clamp(p), y - size * 0.3, w];
}
export function scriptWidth(ctx, str, size) { ctx.save(); ctx.font = `700 ${size}px UI`; const w = ctx.measureText(str).width; ctx.restore(); return w; }
