// Wolke 7 – Love Hardstyle / Hardtekk Remix: TikTok preview, 9:16, 60 s. A pure function of time:
// window.seek(t) paints frame t (lib/motion.js). Shots on the 160 BPM grid (u = beats, u 0 = remix bar 39),
// words on their sung times (lyrics.json). docs/shotlist.md is the plan this file follows.
import * as M from './lib/motion.js';

const { W, H, FORMAT, E, prog, lerp, clamp, spring, SPRING, font, mulberry32, hash01, noise1 } = M;
const TAU = Math.PI * 2;

// The cover's world: night blue -> violet -> magenta, pink clouds. ONE accent: neon pink.
const C = {
  night: '#06061a', deep: '#120b3c', violet: '#34166b', magenta: '#7c2384',
  accent: '#ff3d9a', paper: '#fff3fa', ink: '#0b0620',
};
const DISPLAY = 'Display', UI = 'UI';
const SAFE = FORMAT.safe, CX = W / 2;
const P = 0.375;                               // seconds per beat (160 BPM)
let OFF = 1.21875;                             // t of u 0 (from beats.json)
const tOf = (u) => OFF + u * P;

// Every visual accent. No SFX: the remix carries every hit (sfx null); listed for the sync check.
const HITS = [
  [-2.6, 'DEIN BLICK', null], [3.3, 'KEIN STURM', null], [17.9, 'DU HEBST MICH', null],
  [20, 'DROP: through the clouds, flash', null], [20.3, 'HOCH', null], [22.5, 'float: ICH SEH DIE WELT', null],
  [32.1, 'neon 7 (sieben)', null], [33.9, 'two hearts', null], [40.2, 'hearts merge (Herz)', null],
  [43.6, 'heart lifted (aufgehoben)', null], [45.5, 'shooting star', null], [51.6, 'ring of words', null],
  [59.7, 'FREI', null], [61.6, 'infinity loop', null], [74.55, 'MOMENT freeze', null], [78.6, 'AUF WOLKE SIEBEN', null],
  [87.4, 'BRENNT', null], [90.6, 'zoom through the heart', null], [92, 'LEAD DROP: piano roll', null],
  [108.6, 'chop AUF WOLKE SIEBEN', null], [112, 'highway', null], [124.6, 'chop 2', null], [128, 'balloons', null],
  [139.5, 'whip to end card', null], [141.1, 'WOLKE', null], [142.2, 'neon 7', null], [154, 'tape stop', null],
];

// ---------------------------------------------------------------- data + sprites (init)
let LY = null, KICKS = [], LEAD = [], MN = 60, MX = 80;
const S = {};                                  // offscreen sprites, built once, seeded

const up = (s) => s.replace(/[.,!?]/g, '').toUpperCase();
const clean = (s) => s.replace(/[.,!?]/g, '');
const wrap = (x, m) => ((x % m) + m) % m;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function lastKick(t) {
  let lo = 0, hi = KICKS.length - 1, k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (KICKS[m] <= t) { k = m; lo = m + 1; } else hi = m - 1; }
  return k < 0 ? null : KICKS[k];
}
const kickEnv = (t, rate = 9) => { const k = lastKick(t); return k == null ? 0 : Math.exp(-(t - k) * rate); };

function makeCloud(seed, w, h, top, bot) {
  const cv = canvas(w, h), c = cv.getContext('2d'), r = mulberry32(seed);
  for (let i = 0; i < 34; i++) {
    const px = w * (0.1 + 0.8 * r()), edge = 1 - Math.abs(px / w - 0.5) * 2;
    const rad = h * (0.12 + 0.2 * r()) * (0.6 + 0.6 * edge);
    const py = h * 0.7 - edge * h * 0.28 * r() - rad * 0.2;
    const g = c.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.55, 'rgba(255,255,255,0.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(px, py, rad, 0, TAU); c.fill();
  }
  c.globalCompositeOperation = 'source-atop';
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, top); g.addColorStop(1, bot);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  return cv;
}

function makeSkyline(seed, hMin, hMax, body, winP, winA) {
  const w = W + 240, h = 1100, cv = canvas(w, h), c = cv.getContext('2d'), r = mulberry32(seed);
  let x = -30;
  while (x < w) {
    const bw = 60 + r() * 130, bh = hMin + r() * (hMax - hMin);
    c.fillStyle = body; c.fillRect(x, h - bh, bw, bh);
    if (r() < 0.35) c.fillRect(x + bw * (0.3 + 0.4 * r()) - 3, h - bh - 30 - r() * 70, 6, 100);
    if (r() < 0.25) { c.fillRect(x + bw * 0.15, h - bh - 24, bw * 0.7, 26); }
    for (let wy = h - bh + 20; wy < h - 12; wy += 28) {
      for (let wx = x + 12; wx < x + bw - 16; wx += 21) {
        if (r() < winP) {
          const pink = r() < 0.1;
          c.fillStyle = pink ? `rgba(255,61,154,${0.75 * winA + 0.25})` : `rgba(255,222,240,${winA * (0.35 + 0.65 * r())})`;
          c.fillRect(wx, wy, 10, 14);
        }
      }
    }
    x += bw + r() * 6;
  }
  return cv;
}

function makeStars(seed) {
  const cv = canvas(W, H), c = cv.getContext('2d'), r = mulberry32(seed);
  for (let i = 0; i < 520; i++) {
    const x = r() * W, y = r() * H, s = r() ** 3 * 2.6 + 0.6;
    c.globalAlpha = 0.25 + 0.75 * r(); c.fillStyle = r() < 0.08 ? '#ffc4e4' : '#ffffff';
    c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill();
    if (s > 2.6) { c.globalAlpha *= 0.5; c.fillRect(x - s * 4, y - 0.6, s * 8, 1.2); c.fillRect(x - 0.6, y - s * 4, 1.2, s * 8); }
  }
  return cv;
}

function makeGlow(rad, color, a0 = 1) {
  const cv = canvas(rad * 2, rad * 2), c = cv.getContext('2d');
  const g = c.createRadialGradient(rad, rad, 0, rad, rad, rad);
  const [R, G, B] = M.hexRgb(color);
  g.addColorStop(0, `rgba(${R},${G},${B},${a0})`); g.addColorStop(0.35, `rgba(${R},${G},${B},${a0 * 0.35})`); g.addColorStop(1, `rgba(${R},${G},${B},0)`);
  c.fillStyle = g; c.fillRect(0, 0, rad * 2, rad * 2);
  return cv;
}

function makeMoon() {
  const cv = canvas(520, 520), c = cv.getContext('2d');
  c.drawImage(makeGlow(260, '#ffd6ef', 0.55), 0, 0);
  const g = c.createRadialGradient(240, 240, 10, 260, 260, 92);
  g.addColorStop(0, '#fffaf6'); g.addColorStop(0.8, '#ffe3f1'); g.addColorStop(1, '#f6c3e0');
  c.fillStyle = g; c.beginPath(); c.arc(260, 260, 92, 0, TAU); c.fill();
  c.globalAlpha = 0.12; c.fillStyle = '#b37fb0';
  [[230, 230, 18], [290, 270, 24], [250, 300, 12], [300, 220, 9]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); });
  return cv;
}

function makeVignette() {
  const cv = canvas(W, H), c = cv.getContext('2d');
  const g = c.createRadialGradient(CX, H * 0.45, H * 0.25, CX, H * 0.45, H * 0.78);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(3,2,14,0.6)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  return cv;
}

function makeGrain(seed) {
  const w = 540, h = 960, cv = canvas(w, h), c = cv.getContext('2d'), r = mulberry32(seed);
  const img = c.createImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = (r() * 255) | 0; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  c.putImageData(img, 0, 0);
  return cv;
}

// Curves drawn as neon tubes: point lists in unit space, revealed by arc length.
const HEART = (() => {
  const pts = [];
  for (let i = 0; i <= 260; i++) {
    const a = (i / 260) * TAU;
    const x = 16 * Math.sin(a) ** 3, y = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
    pts.push([x / 16, (y - 2) / 16]);
  }
  return pts;
})();
const LEMN = (phi) => { const s = Math.sin(phi), c = Math.cos(phi), d = 1 + s * s; return [c / d, (s * c) / d]; };
const LOOP = Array.from({ length: 301 }, (_, i) => LEMN((i / 300) * TAU));
const SEVEN = [[-0.44, -0.52], [0.46, -0.52], [0.36, -0.36], [-0.06, 0.56]];

function polyPath(pts, cx, cy, sx, sy, frac = 1, close = false, jit = 0, seed = 1, ut = 0) {
  const p = new Path2D();
  const n = Math.max(2, Math.ceil((pts.length - 1) * clamp(frac)) + 1);
  for (let i = 0; i < n && i < pts.length; i++) {
    let [x, y] = pts[i];
    if (jit) { const j = 1 + jit * noise1(i * 0.22 + ut * 7, seed); x *= j; y *= j; }
    if (i) p.lineTo(cx + x * sx, cy + y * sy); else p.moveTo(cx + x * sx, cy + y * sy);
  }
  if (close && frac >= 1) p.closePath();
  return p;
}
const heartPath = (cx, cy, s, frac = 1, jit = 0, ut = 0) => polyPath(HEART, cx, cy, s, s, frac, true, jit, 5, ut);
// a straight polyline revealed by length (the 7)
function linePath(pts, cx, cy, s, frac) {
  const segs = []; let L = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(d); L += d; }
  let left = L * clamp(frac);
  const p = new Path2D(); p.moveTo(cx + pts[0][0] * s, cy + pts[0][1] * s);
  for (let i = 1; i < pts.length && left > 0; i++) {
    const k = Math.min(1, left / segs[i - 1]);
    p.lineTo(cx + lerp(pts[i - 1][0], pts[i][0], k) * s, cy + lerp(pts[i - 1][1], pts[i][1], k) * s);
    left -= segs[i - 1];
  }
  return p;
}

function neon(ctx, path, lw, a = 1, color = C.accent, core = 0.9) {
  if (a <= 0.003) return;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color;
  ctx.globalAlpha = 0.13 * a; ctx.lineWidth = lw * 6; ctx.stroke(path);
  ctx.globalAlpha = 0.33 * a; ctx.lineWidth = lw * 2.6; ctx.stroke(path);
  ctx.globalAlpha = a; ctx.lineWidth = lw; ctx.stroke(path);
  if (core) { ctx.globalAlpha = core * a; ctx.strokeStyle = '#fff'; ctx.lineWidth = lw * 0.36; ctx.stroke(path); }
  ctx.restore();
}

// ---------------------------------------------------------------- type
const rowCache = new Map();
function rowLayout(ctx, words, size, weight, family) {
  const key = `${words.join('|')}|${size}|${weight}|${family}`;
  let L = rowCache.get(key);
  if (L) return L;
  ctx.font = font(size, weight, family);
  const ws = words.map((w) => ctx.measureText(w).width), gap = size * 0.3;
  const tot = ws.reduce((a, b) => a + b, 0) + gap * (words.length - 1);
  let x = -tot / 2;
  const xs = ws.map((w) => { const c = x + w / 2; x += w + gap; return c; });
  L = { xs, ws, tot }; rowCache.set(key, L);
  return L;
}
function fitRows(ctx, rows, weight, family, max, maxW = SAFE.w) {
  let s = max;
  for (const r of rows) s = Math.min(s, Math.floor((100 * maxW) / rowLayout(ctx, r, 100, weight, family).tot));
  return s;
}
function ink(ctx, s, x, y, size, weight, family, color, alpha = 1, outline = 0.11, align = 'center') {
  if (alpha <= 0.003) return;
  ctx.font = font(size, weight, family); ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  if (outline) {
    ctx.globalAlpha = alpha * 0.7; ctx.lineJoin = 'round'; ctx.lineWidth = size * outline; ctx.strokeStyle = C.ink;
    ctx.strokeText(s, x, y);
  }
  ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillText(s, x, y);
  ctx.globalAlpha = 1;
}
const appear = (w) => w.t0 - 0.04;             // the eye leads the ear
function curIndex(words, t) { let c = -1; words.forEach((w, i) => { if (t >= appear(w)) c = i; }); return c; }

// Stacked stamp: each word pops up on its sung time; the newest word is pink. exit: [u0, u1] whip up.
function stamp(ctx, t, u, rows, o = {}) {
  const weight = o.weight || 900, fam = o.family || DISPLAY;
  const txt = rows.map((r) => r.map((w) => up(w.w)));
  const size = o.size || fitRows(ctx, txt, weight, fam, o.max || 128);
  const lh = size * (o.lh || 1.16);
  const all = rows.flat(), cur = o.noCur ? -1 : curIndex(all, t);
  let i = 0;
  rows.forEach((r, ri) => {
    const L = rowLayout(ctx, txt[ri], size, weight, fam);
    r.forEach((w, wi) => {
      const idx = i++;
      const k = spring(t - appear(w), o.spring || SPRING.bouncy);
      if (k <= 0.001) return;
      let y = o.y + ri * lh + (1 - k) * size * 0.6;
      if (o.exit) y -= E.inBack(prog(u, o.exit[0] + idx * 0.035, o.exit[1] + idx * 0.035), 1.5) * H * 0.85;
      const sc = 0.72 + 0.28 * k;
      ctx.save(); ctx.translate(CX + L.xs[wi] * (o.sx || 1), y); ctx.scale(sc, sc);
      ink(ctx, txt[ri][wi], 0, 0, size, weight, fam, idx === cur ? C.accent : C.paper, clamp(k * 1.8));
      ctx.restore();
    });
  });
}

// Karaoke: the whole line stands (unsung words dimmed), sung words fill white, the current one pink.
function karaoke(ctx, t, u, rows, o) {
  const weight = o.weight || 700, fam = o.family || UI;
  const txt = rows.map((r) => r.map((w) => clean(w.w)));
  const size = fitRows(ctx, txt, weight, fam, o.max || 96);
  const lh = size * 1.22, all = rows.flat(), cur = curIndex(all, t);
  const kin = spring((u - o.in) * P, SPRING.gentle);
  if (kin <= 0.001) return;
  let i = 0;
  rows.forEach((r, ri) => {
    const L = rowLayout(ctx, txt[ri], size, weight, fam);
    r.forEach((w, wi) => {
      const idx = i++;
      let y = o.y + ri * lh + (1 - kin) * 120;
      if (o.exit) y -= E.inBack(prog(u, o.exit[0] + idx * 0.03, o.exit[1] + idx * 0.03), 1.5) * H * 0.85;
      const sung = t >= appear(w);
      const pop = sung ? 1 + 0.12 * Math.exp(-(t - appear(w)) * 9) : 1;
      ctx.save(); ctx.translate(CX + L.xs[wi], y); ctx.scale(pop, pop);
      ink(ctx, txt[ri][wi], 0, 0, size, weight, fam, idx === cur ? C.accent : C.paper, kin * (sung ? 1 : 0.62), sung ? 0.11 : 0.16);
      ctx.restore();
    });
  });
}

// ---------------------------------------------------------------- backgrounds
function sky(ctx, stops) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function stars(ctx, dy, a = 1) {
  ctx.globalAlpha = a;
  const y = wrap(dy, H);
  ctx.drawImage(S.stars, 0, y - H); ctx.drawImage(S.stars, 0, y);
  ctx.globalAlpha = 1;
}
// a band of puffs whose lower (or upper) edge sits at y
function puffRow(ctx, spr, y, sc, drift, n, seed, a = 1, anchor = 'bottom') {
  const sw = spr[0].width * sc, sh = spr[0].height * sc, span = W + sw;
  ctx.globalAlpha = a;
  for (let i = 0; i < n; i++) {
    const x = wrap((i / n) * span + hash01(i, seed) * 90 + drift, span) - sw * 0.75;
    const jy = (hash01(i, seed + 3) - 0.5) * sh * 0.25;
    ctx.drawImage(spr[i % spr.length], x, (anchor === 'bottom' ? y - sh * 0.78 : y - sh * 0.4) + jy, sw, sh);
  }
  ctx.globalAlpha = 1;
}
// the sea of clouds seen from above, top edge at yTop
function cloudSea(ctx, yTop, drift, a = 1) {
  const g = ctx.createLinearGradient(0, yTop, 0, H);
  g.addColorStop(0, '#8d5bb8'); g.addColorStop(0.3, '#4b2380'); g.addColorStop(1, '#170b38');
  ctx.globalAlpha = a; ctx.fillStyle = g; ctx.fillRect(0, yTop + 70, W, H - yTop); ctx.globalAlpha = 1;
  for (let row = 0; row < 4; row++) {
    puffRow(ctx, S.sea, yTop + 30 + row * 120, 0.55 + row * 0.32, drift * (0.5 + row * 0.55), 6, 11 + row, a);
  }
}
// clouds rushing past the camera at the edges (we are rising)
function streamClouds(ctx, ua, speed, a, spr = S.sea) {
  if (a <= 0.01) return;
  for (let i = 0; i < 7; i++) {
    const side = i % 2 ? 1 : -1, sc = 1.1 + hash01(i, 41) * 0.9;
    const sw = spr[0].width * sc, sh = spr[0].height * sc;
    const x = CX + side * (330 + hash01(i, 42) * 220) - sw / 2;
    const y = wrap(hash01(i, 43) * 2600 + ua * speed * (0.8 + 0.4 * hash01(i, 44)), 2600) - sh - 200;
    ctx.globalAlpha = a * (0.35 + 0.3 * hash01(i, 45));
    ctx.drawImage(spr[i % spr.length], x, y, sw, sh);
  }
  ctx.globalAlpha = 1;
}
function aboveBg(ctx, ua, horizon = 1430) {
  sky(ctx, [[0, '#04041a'], [0.45, '#140c45'], [0.7, '#3a1a72'], [1, '#6d2a8a']]);
  stars(ctx, ua * 6, 0.9);
  ctx.drawImage(S.moon, 865 - 260, 320 - 260);
  cloudSea(ctx, horizon, -ua * 22);
}

// ---------------------------------------------------------------- S1 city   (u -3.25 .. 20)
function alt(u) {
  if (u < 12) return 3 * (u + 3.25);
  const p = prog(u, 12, 19.85);
  return 45.75 + 2000 * (Math.exp(4.2 * p) - 1) / (Math.exp(4.2) - 1);
}
function sceneCity(ctx, u, t) {
  const A = alt(u), ua = u;
  sky(ctx, [[0, '#0a0828'], [0.4, '#22125a'], [0.72, '#5a1f7e'], [1, '#a03a8e']]);
  stars(ctx, A * 0.08, 0.55);
  // horizon haze from the city lights
  const hz = ctx.createLinearGradient(0, 1050 + A * 0.5, 0, 1700 + A * 0.5);
  hz.addColorStop(0, 'rgba(255,61,154,0)'); hz.addColorStop(1, 'rgba(255,90,170,0.35)');
  ctx.fillStyle = hz; ctx.fillRect(0, 0, W, H);
  // the neon heart in the sky draws itself, then beats with the tease kicks
  const hcy = 700 + A * 0.22, env = kickEnv(t);
  const frac = 0.18 + 0.82 * E.outCubic(prog(u, -3.25, -0.4));
  const hs = 215 * (1 + 0.07 * env) * (1 + 0.0015 * Math.max(0, u - 12) ** 2);
  ctx.drawImage(S.glowPink, CX - 380, hcy - 380, 760, 760);
  neon(ctx, heartPath(CX, hcy, hs, frac), 13, 0.9 + 0.1 * env);
  // skyline, three layers of parallax
  [[S.skyFar, 0.45, -60], [S.skyMid, 0.7, -30], [S.skyNear, 1, 0]].forEach(([img, par, dx]) => {
    ctx.drawImage(img, dx - 100 + noise1(ua * 0.05, 3) * 10, H - img.height + 140 + A * par);
  });
  // "Kein Sturm der Welt": rain driven across the frame
  const rain = bump(u, 8.5, 6.5);
  if (rain > 0.01) {
    ctx.save(); ctx.strokeStyle = C.paper; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    for (let i = 0; i < 120; i++) {
      const len = 60 + hash01(i, 21) * 110, sp = 2300 + hash01(i, 22) * 1400;
      const y = wrap(hash01(i, 23) * 2400 + t * sp, 2400) - 240, x = wrap(hash01(i, 24) * 1400 - y * 0.32, 1400) - 160;
      ctx.globalAlpha = rain * (0.12 + 0.22 * hash01(i, 25));
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len * 0.32, y - len); ctx.stroke();
    }
    ctx.restore();
  }
  // the cloud ceiling comes down as the camera rises
  const yb = 330 + A * 0.95;
  const cg = ctx.createLinearGradient(0, yb - 700, 0, yb);
  cg.addColorStop(0, '#2d1660'); cg.addColorStop(1, '#a24c9e');
  ctx.fillStyle = cg; ctx.fillRect(0, 0, W, Math.max(0, yb - 120));
  puffRow(ctx, S.ceil, yb - 200, 0.9, ua * 9, 5, 31, 1, 'top');
  puffRow(ctx, S.ceil, yb - 60, 1.25, -ua * 14, 5, 32, 1, 'top');
  if (u > 17.6) streamClouds(ctx, alt(u) / 400, 1300, prog(u, 17.6, 18.6), S.ceil);

  // lyrics
  const L0 = LY[0].words, L1 = LY[1].words, L2 = LY[2].words;
  if (u < 3.4) stamp(ctx, t, u, [L0.slice(0, 2), L0.slice(2, 4)], { y: 1235, max: 124, exit: [2.6, 3.15] });
  if (u > 3 && u < 6.6) stamp(ctx, t, u, [L1.slice(0, 2), L1.slice(2, 4)], { y: 1235, max: 124, exit: [5.75, 6.3] });
  if (u > 6 && u < 18.2) {
    const grow = 1 + 0.05 * E.inQuad(prog(u, 12, 17.5)), jit = prog(u, 12, 17.6) * 5;
    ctx.save(); ctx.translate(noise1(u * 30, 7) * jit, noise1(u * 30, 8) * jit);
    ctx.translate(CX, 1300); ctx.scale(grow, grow); ctx.translate(-CX, -1300);
    stamp(ctx, t, u, [L1.slice(4, 7), L1.slice(7, 10)], { y: 1235, max: 116, exit: [17.35, 17.85] });
    ctx.restore();
  }
  if (u > 17.5) {
    const rise = -E.inCubic(prog(u, 18, 19.95)) * 260;
    ctx.save(); ctx.translate(0, rise);
    stamp(ctx, t, u, [L2.slice(0, 2), L2.slice(2, 3)], { y: 960, max: 170, lh: 1.08 });
    ctx.restore();
  }
  // the last half beat: white-out inside the cloud
  const wo = prog(u, 19.5, 19.95);
  if (wo > 0) { ctx.globalAlpha = E.inQuad(wo); ctx.fillStyle = '#e6b9e8'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}
const bump = M.bump;

// ---------------------------------------------------------------- S2 above the clouds   (u 20 .. 92)
const freezeAt = () => (LY ? (LY[6].words[7].t0 - OFF) / P : 74.55);
function ambient(u) {                           // the clock for drifting things: MOMENT stops it for 1.5 beats
  const f = freezeAt();
  return u - clamp(u - f, 0, 1.5);
}
function sceneAbove(ctx, u, t) {
  const ua = ambient(u), env = kickEnv(t);
  const pump = 1 + 0.012 * env;
  ctx.save(); ctx.translate(CX, H / 2); ctx.scale(pump, pump); ctx.translate(-CX, -H / 2);
  aboveBg(ctx, ua);
  streamClouds(ctx, ua, 520, 1 - prog(u, 88, 90.5));
  // shooting star in the instrumental gap
  const ss = prog(u, 45.4, 46.9);
  if (ss > 0 && ss < 1) {
    const x = lerp(980, 140, E.inOutSine(ss)), y = lerp(260, 620, E.inOutSine(ss));
    const tail = new Path2D(); tail.moveTo(x, y); tail.lineTo(x + 230, y - 98);
    neon(ctx, tail, 4, Math.sin(ss * Math.PI), C.paper, 0.6);
  }

  const L = (i) => LY[i].words;
  const hcx = CX; let hcy = 820, hs = 205 * (1 + 0.09 * env), hA = 1;
  const tw = (i, j) => L(i)[j].t0;
  // heart visibility per section
  let heart = true, heartJit = 0, burn = 0;
  if (u < 21) hs *= E.outBack(prog(u, 20, 21));
  if (u > 31.6 && u < 51.2) heart = false;                 // the 7, then the two hearts take over
  if (u >= 51.2 && u < 61.4) { hs *= 0.72; hcy = lerp(820, 860, prog(u, 50.4, 51.2)); }
  if (u >= 59.6 && u < 61.4) { const k = spring(t - tw(5, 9), SPRING.gentle); hs = lerp(hs, 330, k); hA = (1 - 0.65 * k) * (1 - prog(u, 60.8, 61.35)); }
  if (u >= 61.4 && u < 78) { hs = 62 * (1 + 0.15 * env) * spring((u - 61.4) * P, SPRING.bouncy) * (1 - prog(u, 77.4, 78)); hcy = 860; }
  if (u >= 78) { hs = 205 * (1 + 0.09 * env) * (u < 79 ? E.outBack(prog(u, 78, 79)) : 1); hcy = 800; }
  if (u < 31.8 && u > 31) hs *= 1 - E.inBack(prog(u, 31.45, 31.95));
  if (u >= 78) { burn = spring(t - tw(7, 6), SPRING.gentle); heartJit = 0.035 * burn; }
  if (heart && hs > 1) {
    ctx.drawImage(S.glowPink, hcx - hs * 1.9, hcy - hs * 1.9, hs * 3.8, hs * 3.8);
    if (burn > 0.01) {
      const fadeFill = 1 - prog(u, 90.3, 90.9);
      const g = ctx.createRadialGradient(hcx, hcy - hs * 0.1, 0, hcx, hcy, hs * 1.1);
      g.addColorStop(0, '#ffd2e8'); g.addColorStop(0.5, C.accent); g.addColorStop(1, '#a3125e');
      ctx.globalAlpha = burn * 0.9 * fadeFill * (0.9 + 0.1 * noise1(u * 10, 4));
      ctx.fillStyle = g; ctx.fill(heartPath(hcx, hcy, hs, 1, heartJit, u)); ctx.globalAlpha = 1;
      // flames: the outline doubled, licking upward
      for (let f = 0; f < 3; f++) {
        const fs = hs * (1.08 + f * 0.09 + 0.03 * noise1(u * 6 + f, 9));
        neon(ctx, heartPath(hcx, hcy - f * 16 - 8, fs, 1, 0.06 + f * 0.03, u + f), 5 - f, burn * (0.55 - f * 0.15) * fadeFill, C.accent, 0.4);
      }
    }
    neon(ctx, heartPath(hcx, hcy, hs, 1, heartJit, u), 13, hA * (0.85 + 0.15 * env));
  }

  // ---- lyrics + per-line visuals
  // HOCH: the drop word
  if (u > 20 && u < 22.6) {
    const w = L(2)[3], k = spring(t - appear(w), SPRING.bouncy);
    if (k > 0.001) {
      const size = fitRows(ctx, [['HOCH']], 900, DISPLAY, 300), ex = E.inBack(prog(u, 22.0, 22.45), 1.6);
      ctx.save(); ctx.translate(CX, 960 - ex * H * 0.9); ctx.scale(0.5 + 0.5 * k, 0.5 + 0.5 * k);
      ink(ctx, 'HOCH', 0, size * 0.36, size, 900, DISPLAY, C.paper, 1, 0.08);
      ctx.restore();
    }
  }
  // ICH SEH DIE WELT / VON OBEN: words float up out of the clouds
  const floaty = { stiffness: 90, damping: 12 };
  if (u > 22 && u < 26.6) stamp(ctx, t, u, [L(3).slice(0, 2), L(3).slice(2, 4)], { y: 1200, max: 132, spring: floaty, exit: [25.85, 26.3] });
  if (u > 26 && u < 29.8) stamp(ctx, t, u, [L(3).slice(4, 6)], { y: 1260, max: 150, spring: floaty, exit: [29.0, 29.5] });
  // AUF WOLKE + the neon 7 on "sieben"
  if (u > 29 && u < 34) {
    stamp(ctx, t, u, [L(3).slice(6, 8)], { y: 1300, max: 124, exit: [33.25, 33.7] });
    const s7 = tw(3, 8) - 0.04;
    const fr = E.outCubic(clamp((t - s7) / 0.32));
    if (fr > 0) {
      const off = prog(u, 33.35, 33.85), flick = off > 0 ? (hash01(Math.floor(u * 24), 77) > off ? 1 : 0.15) : 1;
      const k = spring(t - s7, SPRING.bouncy);
      ctx.drawImage(S.glowPink, CX - 420, 820 - 420, 840, 840);
      neon(ctx, linePath(SEVEN, CX, 830, 560 * (0.9 + 0.1 * k), fr), 30, flick * (1 - off * 0.85), C.accent, 0.95);
    }
  }
  // NUR WIR ZWEI: two hearts orbit, merge on HERZ, lifted on AUFGEHOBEN
  if (u > 33.4 && u < 51.2) {
    const tz = tw(4, 0) - 0.04, kin = spring(t - tz, SPRING.bouncy);
    const m = spring(t - (tw(4, 6) - 0.04), SPRING.gentle);
    const lift = spring(t - (tw(4, 9) - 0.04), { stiffness: 70, damping: 11 });
    const out = E.inOutCubic(prog(u, 50.0, 51.2));
    const r = lerp(240, 150, prog(u, 34, 40)) * (1 - m) * kin;
    const sz = lerp(lerp(88, 205, m), 148, out) * (1 + 0.09 * env) * kin;
    const ang = ua * (TAU / 4);
    const cy = lerp(820 - 120 * lift, 860, out);
    for (let s = 0; s < (m > 0.97 ? 1 : 2); s++) {
      const a = ang + s * Math.PI, x = CX + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.45;
      if (sz > 1) {
        ctx.drawImage(S.glowPink, x - sz * 1.9, y - sz * 1.9, sz * 3.8, sz * 3.8);
        neon(ctx, heartPath(x, y, sz), lerp(8, 13, m), 0.95);
      }
    }
    if (lift > 0.01) {                          // a ring goes out when the heart is lifted
      const tl = t - (tw(4, 9) - 0.04), rr = 210 + tl * 900;
      const ring = new Path2D(); ring.arc(CX, cy, rr, 0, TAU);
      neon(ctx, ring, 4, Math.max(0, 1 - tl / 0.7) * 0.8, C.accent, 0.4);
    }
    if (u < 38.6) stamp(ctx, t, u, [L(4).slice(0, 3)], { y: 1260, max: 120, exit: [38.05, 38.45] });
    if (u > 38 && u < 41.5) karaoke(ctx, t, u, [L(4).slice(3, 5), L(4).slice(5, 7)], { y: 1150, in: 38.15, max: 124, exit: [40.95, 41.35] });
    if (u > 40.8) karaoke(ctx, t, u, [L(4).slice(7, 9), L(4).slice(9, 10)], { y: 1150, in: 41.0, max: 124, exit: [49.4, 49.9] });
  }
  // ring of words around the heart; FREI throws them out
  if (u > 51 && u < 61.6) {
    const words = L(5).slice(0, 9), rot = -(ua - 51) * 0.07, RS = 66;
    const tf = tw(5, 9) - 0.04, burst = E.inCubic(clamp((t - tf) / 0.6));
    const R = 385 + burst * 900;
    if (!S.ring) {                              // angular slots by word width, a gap between the phrases
      ctx.font = font(RS, 900, DISPLAY);
      const wd = words.map((w, i) => ctx.measureText(up(w.w)).width + RS * 0.55 + (i === 3 || i === 7 ? RS * 1.1 : 0));
      const tot = wd.reduce((a, b) => a + b, 0), sc = Math.min(1, (TAU * 385 * 0.95) / tot);
      let acc = 0; S.ring = wd.map((w, i) => { const gapBefore = i === 3 || i === 7 ? RS * 1.1 : 0; const c = acc + gapBefore + (w - gapBefore) / 2; acc += w; return (c * sc) / 385; });
    }
    words.forEach((w, i) => {
      const k = spring(t - appear(w), SPRING.bouncy);
      if (k <= 0.001) return;
      const a = -Math.PI / 2 - 1.2 + S.ring[i] + rot;
      const x = CX + Math.cos(a) * R, y = 860 + Math.sin(a) * R;
      const lower = Math.sin(a) > 0.25;          // keep the words upright on the lower half
      ctx.save(); ctx.translate(x, y); ctx.rotate(lower ? a - Math.PI / 2 : a + Math.PI / 2); ctx.scale(k, k);
      ink(ctx, up(w.w), 0, lower ? 0 : RS * 0.36, RS, 900, DISPLAY, i === curIndex(words, t) && t < tf ? C.accent : C.paper, 1 - burst * 0.6);
      ctx.restore();
    });
    const kf = spring(t - tf, SPRING.bouncy);
    if (kf > 0.001) {
      const ex = E.inBack(prog(u, 61.05, 61.5), 1.6);
      ctx.save(); ctx.translate(CX, 920 - ex * H * 0.8); ctx.scale(0.4 + 0.6 * kf, 0.4 + 0.6 * kf);
      ink(ctx, 'FREI', 0, 0, fitRows(ctx, [['FREI']], 900, DISPLAY, 230), 900, DISPLAY, C.accent, 1, 0.08);
      ctx.restore();
    }
  }
  // the infinity loop: KEIN ENDE, KEIN ANFANG, words riding the loop; MOMENT freezes the frame
  if (u > 61.2 && u < 78.4) {
    const draw = E.outCubic(prog(u, 61.4, 63.6)) * (1 - E.inCubic(prog(u, 76.9, 78.1)));
    const a = 340, cy = 860;
    ctx.drawImage(S.glowPink, CX - 520, cy - 300, 1040, 600);
    neon(ctx, polyPath(LOOP, CX, cy, a, a * 1.25, draw), 11, 0.95);
    const words = L(6).slice(0, 7), psi = ua * (TAU / 36);
    const ex = (i) => E.inBack(prog(u, 77.3 + i * 0.03, 77.8 + i * 0.03), 1.5) * H * 0.85;
    words.forEach((w, i) => {
      const life = t - appear(w), next = words[i + 2] ? appear(words[i + 2]) : 1e9;
      const k = spring(life, SPRING.bouncy) * (1 - clamp((t - next) / 0.3));
      if (k <= 0.001) return;
      const phi = 1.15 - i * (TAU / 7.4) + psi;
      const [lx, ly] = LEMN(phi);
      ctx.font = font(80, 900, DISPLAY);
      const hw2 = ctx.measureText(up(w.w)).width / 2;
      const x = clamp(CX + lx * a, SAFE.x + hw2, SAFE.x + SAFE.w - hw2), y = cy + ly * a * 1.25 - 66;
      ctx.save(); ctx.translate(x, y - ex(i)); ctx.scale(k, k);
      ink(ctx, up(w.w), 0, 0, 80, 900, DISPLAY, i === curIndex(words, t) ? C.accent : C.paper, 1);
      ctx.restore();
    });
    const wm = L(6)[7], km = spring(t - appear(wm), SPRING.snappy);
    if (km > 0.001) {
      const hold = t - appear(wm) < 0.56;
      ctx.save(); ctx.translate(CX, 1290 - ex(8)); ctx.scale(0.6 + 0.4 * km, 0.6 + 0.4 * km);
      ink(ctx, 'MOMENT', 0, 0, fitRows(ctx, [['MOMENT']], 900, DISPLAY, 150), 900, DISPLAY, hold ? C.accent : C.paper, 1);
      ctx.restore();
    }
  }
  // AUF WOLKE SIEBEN / WO UNSERE LIEBE BRENNT
  if (u > 78.2 && u < 83.6) stamp(ctx, t, u, [L(7).slice(0, 2), L(7).slice(2, 3)], { y: 1230, max: 124, exit: [83.0, 83.4] });
  if (u > 83 && u < 91) {
    const fl = burn > 0.01 ? 1 + 0.04 * noise1(u * 14, 12) * burn : 1;
    ctx.save(); ctx.translate(CX, 1300); ctx.scale(fl, fl); ctx.translate(-CX, -1300);
    stamp(ctx, t, u, [L(7).slice(3, 5), L(7).slice(5, 7)], { y: 1230, max: 112, exit: [90.25, 90.7] });
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- S3 lead drop   (u 92 .. 140)
const PXS = 470;                                // piano-roll scroll, px per second
const pitchY = (m) => lerp(1200, 520, (m - MN) / (MX - MN));
const pitch01 = (m) => (m - MN) / (MX - MN);
function noteHeart(ctx, x, y, s, lit, a) {
  if (s < 1 || a <= 0.01) return;
  if (lit > 0.02) ctx.drawImage(S.glowPink, x - s * 2.6, y - s * 2.6, s * 5.2, s * 5.2);
  if (lit > 0.02) { ctx.globalAlpha = a * lit * 0.85; ctx.fillStyle = C.accent; ctx.fill(heartPath(x, y, s)); ctx.globalAlpha = 1; }
  neon(ctx, heartPath(x, y, s), Math.max(3, s * 0.13), a * (0.45 + 0.55 * lit), C.accent, lit * 0.9);
}
function sceneLead(ctx, u, t) {
  const env = kickEnv(t), pump = 1 + 0.012 * env;
  ctx.save(); ctx.translate(CX, H / 2); ctx.scale(pump, pump); ctx.translate(-CX, -H / 2);
  const hw = E.inOutCubic(prog(u, 111.6, 112.6));              // piano roll -> highway
  const bal = u >= 128 ? 1 : 0;
  const horizon = 1450 + (bal ? -60 * E.outCubic(prog(u, 128, 130)) : 0);
  sky(ctx, [[0, '#04041a'], [0.45, '#140c45'], [0.72, '#3a1a72'], [1, '#6d2a8a']]);
  stars(ctx, u * 4, 0.9);
  ctx.drawImage(S.moon, 865 - 260, 320 - 260);
  cloudSea(ctx, horizon, bal ? -u * 20 : -t * PXS * 0.35);
  // beam at the playhead (roll) / lanes (highway)
  if (!bal) {
    if (hw < 1) {
      ctx.globalAlpha = (1 - hw) * (0.35 + 0.35 * env); ctx.drawImage(S.glowPink, CX - 90, 330, 180, 1100); ctx.globalAlpha = 1;
    }
    if (hw > 0) {
      for (let l = 0; l < 6; l++) {
        const lx = lerp(-420, 420, l / 5), p = new Path2D();
        p.moveTo(CX + lx / 12, 560); p.lineTo(CX + lx * 1.35, 1560);
        neon(ctx, p, 3, hw * 0.55, C.accent, 0.3);
      }
      const hl = new Path2D(); hl.moveTo(CX - 520, 1380); hl.lineTo(CX + 520, 1380);
      neon(ctx, hl, 4, hw * (0.4 + 0.5 * env), C.accent, 0.5);
    }
  }
  // the hook melody as one neon line through the note heads (roll only), then one heart per note
  if (!bal && hw < 0.6) {
    const rib = new Path2D(); let first = true;
    LEAD.forEach(([tn, dur, m]) => {
      const x = CX + (tn - t) * PXS;
      if (x < -300 || x > W + 300) return;
      const y = pitchY(m);
      if (first) { rib.moveTo(x, y); first = false; } else rib.lineTo(x, y);
      rib.lineTo(x + dur * PXS, y);
    });
    neon(ctx, rib, 4, 0.45 * (1 - hw / 0.6), C.accent, 0.35);
  }
  LEAD.forEach(([tn, dur, m], i) => {
    const dt = t - tn, lit = dt >= 0 ? Math.max(Math.exp(-dt * 3.5), dt < dur ? 0.85 : 0) : 0;
    const pop = dt >= 0 ? 1 + 0.6 * Math.exp(-dt * 9) : 1;
    if (bal) {
      if (dt < 0) return;
      const y = horizon + 40 - dt * 520, x = lerp(200, 880, pitch01(m)) + 34 * Math.sin(dt * 2.6 + i);
      if (y < -120) return;
      noteHeart(ctx, x, y, (30 + dur * 70) * pop, Math.max(lit, 0.35), 1);
      return;
    }
    // roll position
    const rx = CX + (tn - t) * PXS, ry = pitchY(m), rs = 56 + dur * 60;
    // highway position
    const z = tn - t, d = 1 + Math.max(-0.4, z) * 1.5;
    const hx = CX + lerp(-340, 340, pitch01(m)) / d, hy = 560 + (1380 - 560) / d, hs = 120 / d;
    const x = lerp(rx, hx, hw), y = lerp(ry, hy, hw), s = lerp(rs, hs, hw) * pop;
    if (x < -150 || x > W + 150 || y > H + 100 || (hw > 0.5 && z < -0.35)) return;
    const a = hw > 0.5 ? clamp(1 - Math.max(0, z - 2.2) / 1.2) : clamp(1 - Math.abs(x - CX) / 620);
    if (!hw && dt > 0 && dur > 0.2) {                      // the held part of the note as a tube
      const tail = new Path2D(); tail.moveTo(x, y); tail.lineTo(CX + (tn + dur - t) * PXS, y);
      neon(ctx, tail, 6, a * 0.7, C.accent, lit * 0.6);
    }
    noteHeart(ctx, x, y, s, lit, a);
    if (dt >= 0 && dt < 0.5) {
      const ring = new Path2D(); ring.arc(x, y, s * 1.2 + dt * 420, 0, TAU);
      neon(ctx, ring, 3, (1 - dt / 0.5) * 0.7, C.accent, 0.3);
    }
  });
  // chop 1 (u 108.4): AUF / WOLKE / SIEBEN, the radio voice: slices jitter in
  const ch1 = [108.63, 108.9, 109.32], ch2 = [124.63, 124.9, 125.32];
  if (u > 108.4 && u < 112.2) {
    const ex = E.inBack(prog(u, 111.3, 111.9), 1.5);
    ['AUF', 'WOLKE', 'SIEBEN'].forEach((w, i) => {
      const ta = tOf(ch1[i]) - 0.04, k = spring(t - ta, SPRING.snappy);
      if (k <= 0.001) return;
      const y = 470 + i * 118, x = SAFE.x + 6 - ex * W;
      const g = clamp(1 - (t - ta) / 0.22);
      for (let s = 0; s < 3; s++) {                         // three horizontal slices
        ctx.save(); ctx.beginPath(); ctx.rect(0, y - 100 + s * 38, W, 38); ctx.clip();
        const dx = g * 60 * noise1(s * 3.1 + u * 40, 13);
        ink(ctx, w, x + dx, y, 104, 900, DISPLAY, i === 2 ? C.accent : C.paper, k, 0.1, 'left');
        ctx.restore();
      }
    });
  }
  // chop 2 (u 124.4): one word at a time, huge
  if (u > 124.4 && u < 128) {
    let i = -1; ch2.forEach((c, j) => { if (t >= tOf(c) - 0.04) i = j; });
    if (i >= 0) {
      const w = ['AUF', 'WOLKE', 'SIEBEN'][i], ta = tOf(ch2[i]) - 0.04;
      const k = E.outExpo(clamp((t - ta) / 0.18)), ex = prog(u, 127.3, 127.9);
      const size = fitRows(ctx, [['SIEBEN']], 900, DISPLAY, 220);
      ctx.save(); ctx.translate(CX, 600); const sc = (1.35 - 0.35 * k) * (1 + ex * 1.6); ctx.scale(sc, sc);
      ink(ctx, w, 0, size * 0.36, size, 900, DISPLAY, i === 2 ? C.accent : C.paper, k * (1 - ex), 0.08);
      ctx.restore();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- S4 end card   (u 140 .. 157)
function tapeClock(u) {                         // the tape stop: time slows to a halt at u 155.6
  if (u < 154) return u;
  const p = prog(u, 154, 155.6);
  return 154 + 1.6 * (p - (p * p) / 2);
}
function sceneEnd(ctx, u, t, IMG) {
  const uc = tapeClock(u), ts = prog(u, 154, 155.6), sag = E.inCubic(ts);
  const flick = (seed) => (ts > 0.35 ? (hash01(Math.floor(u * 22), seed) > ts * 0.9 ? 1 : 0.18) : 1);
  ctx.save(); ctx.translate(0, sag * 70);
  sky(ctx, [[0, '#04041a'], [0.5, '#170d4a'], [0.8, '#43197a'], [1, '#7a2c8e']]);
  stars(ctx, uc * 3, 0.8);
  cloudSea(ctx, 1500, -uc * 14);
  ctx.restore();
  if (sag > 0) { ctx.globalAlpha = sag * 0.6; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }

  // the cover, framed
  const kin = spring((u - 139.6) * P, SPRING.gentle);
  const cw = 600, cx = CX - cw / 2, cy = 380 + Math.sin(uc * 0.35) * 8 + (1 - kin) * 300 + sag * 40;
  ctx.drawImage(S.glowPink, CX - 520, cy + cw / 2 - 520, 1040, 1040);
  ctx.save(); ctx.globalAlpha = 1 - sag * 0.25;
  ctx.beginPath(); ctx.roundRect(cx, cy, cw, cw, 34); ctx.clip();
  if (IMG.cover) ctx.drawImage(IMG.cover, cx, cy, cw, cw);
  ctx.restore();
  const fr = new Path2D(); fr.roundRect(cx - 10, cy - 10, cw + 20, cw + 20, 42);
  neon(ctx, fr, 5, 0.9 * flick(81), C.accent, 0.6);
  // little hearts on the lead notes around the card
  LEAD.forEach(([tn, dur, m], i) => {
    const dt = t - tn;
    if (dt < 0 || dt > 0.9 || u > 154) return;
    const side = i % 2 ? 1 : -1, x = CX + side * (cw / 2 + 70 + hash01(i, 61) * 60), y = cy + 80 + hash01(i, 62) * (cw - 120) - dt * 120;
    neon(ctx, heartPath(x, y, 22 + dur * 30), 4, 1 - dt / 0.9, C.accent, 0.5);
  });
  // WOLKE on "Wolke", the 7 on "sieben" (chop at u 140.4)
  const tW = tOf(141.12) - 0.04, t7 = tOf(142.23) - 0.04;
  const size = fitRows(ctx, [['WOLKE   ']], 900, DISPLAY, 170), base = 1180 + sag * 40;
  ctx.font = font(size, 900, DISPLAY);
  const L = M.layout(ctx, 'WOLKE', font(size, 900, DISPLAY), 0);
  const tot = L.width + size * 1.08, x0 = CX - tot / 2;
  L.glyphs.forEach((g, j) => {
    const k = spring(t - tW - j * 0.035, SPRING.bouncy);
    if (k <= 0.001) return;
    ctx.save(); ctx.translate(x0 + g.cx, base + (1 - k) * 90); ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
    ink(ctx, g.ch, 0, 0, size, 900, DISPLAY, C.paper, clamp(k * 2) * (1 - sag * 0.2));
    ctx.restore();
  });
  const f7 = E.outCubic(clamp((t - t7) / 0.3));
  if (f7 > 0) neon(ctx, linePath(SEVEN, x0 + L.width + size * 0.66, base - size * 0.38, size * 0.86, f7), size * 0.12, flick(83), C.accent, 0.95);
  // LOVE HARDSTYLE / HARDTEKK REMIX
  [['LOVE HARDSTYLE', 143.4], ['HARDTEKK REMIX', 143.9]].forEach(([s, ua], i) => {
    const k = spring((u - ua) * P, SPRING.snappy);
    if (k <= 0.001) return;
    ctx.save(); ctx.translate(CX, base + 112 + i * 78 + (1 - k) * 40 + sag * 30);
    ctx.letterSpacing = '4px';
    ink(ctx, s, 0, 0, 62, 700, UI, i ? C.accent : C.paper, k * (1 - sag * 0.2), 0.12, 'center');
    ctx.letterSpacing = '0px';
    ctx.restore();
  });
}

// ---------------------------------------------------------------- the film
M.film({
  fonts: [font(100, 900, DISPLAY), font(100, 700, DISPLAY), font(50, 700, UI), font(50, 500, UI)],
  images: { cover: 'assets/cover.jpg' },
  hits: HITS,
  samples: (t) => { const u = (t - OFF) / P; return (u > 17 && u < 21) || (u > 90 && u < 92.2) || (u > 139 && u < 141) ? 12 : 8; },
  async init(ctx) {
    OFF = M.GRID.offset;
    KICKS = M.GRID.kicks || [];
    LEAD = M.GRID.lead_notes || [];
    if (LEAD.length) { MN = Math.min(...LEAD.map((n) => n[2])) - 1; MX = Math.max(...LEAD.map((n) => n[2])) + 1; }
    LY = (await fetch('lyrics.json').then((r) => r.json())).lines;
    S.ceil = [1, 2, 3, 4].map((s) => makeCloud(100 + s, 620, 300, '#5a2a8a', '#ff8fcf'));
    S.sea = [1, 2, 3, 4].map((s) => makeCloud(200 + s, 620, 300, '#f2d6f7', '#6a3596'));
    S.skyFar = makeSkyline(7, 380, 780, '#2b1557', 0.18, 0.35);
    S.skyMid = makeSkyline(8, 300, 640, '#190d3d', 0.24, 0.6);
    S.skyNear = makeSkyline(9, 200, 520, '#0a0620', 0.3, 0.9);
    S.stars = makeStars(17);
    S.moon = makeMoon();
    S.glowPink = makeGlow(256, C.accent, 0.42);
    S.vig = makeVignette();
    S.grain = [1, 2, 3, 4].map((s) => makeGrain(300 + s));
  },
  draw(ctx, u, t, IMG) {
    if (!LY) return;
    if (u < 20) { sceneCity(ctx, u, t); return; }
    if (u < 92) {
      sceneAbove(ctx, u, t);
      // zoom through the heart: the lead scene waits inside it
      const zp = prog(u, 90.6, 92);
      if (zp > 0) {
        const z = 40 ** E.inCubic(zp), hy = 800;
        ctx.globalAlpha = 0.55 * E.outCubic(prog(u, 90.6, 91.2)); ctx.fillStyle = '#04030f'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1;
        ctx.save();
        ctx.translate(CX, hy); ctx.scale(z, z); ctx.translate(-CX, -hy);
        ctx.clip(heartPath(CX, hy, 205));
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        sceneLead(ctx, u, t);
        ctx.restore();
        ctx.save(); ctx.translate(CX, hy); ctx.scale(z, z); ctx.translate(-CX, -hy);
        neon(ctx, heartPath(CX, hy, 205), 13, 1 - zp * 0.6);
        ctx.restore();
      }
      return;
    }
    if (u < 139.4) { sceneLead(ctx, u, t); return; }
    // whip up into the end card: both shots on screen
    const p = E.inOutCubic(prog(u, 139.4, 140.25));
    if (p < 1) { ctx.save(); ctx.translate(0, -H * p); sceneLead(ctx, u, t); ctx.restore(); }
    ctx.save(); ctx.translate(0, H * (1 - p)); sceneEnd(ctx, u, t, IMG); ctx.restore();
    // the flash budget: one, on the drop (in sceneAbove's first beat, drawn in post)
  },
  post(ctx, u, t) {
    // the drop: break through the clouds (the film's one full flash)
    const fl = u >= 20 ? Math.exp(-(u - 20) * 4.2) : 0;
    if (fl > 0.01) { ctx.globalAlpha = 0.85 * fl; ctx.fillStyle = '#ffe6f3'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    ctx.drawImage(S.vig, 0, 0);
    ctx.globalAlpha = 0.045; ctx.globalCompositeOperation = 'overlay';
    ctx.drawImage(S.grain[Math.floor(t * 24) % 4], 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  },
});
