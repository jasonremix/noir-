// Magische Zeit (ZAEVEN Remix) – Winter Hardstyle · TikTok (9:16). Pure function of time: window.seek(t) paints frame t.
// Shots and accents on the remix grid (beats.json: 158 BPM, u = beats = kicks, 6 per bar), words on their sung time
// (lyrics.json). Plan: docs/shotlist.md · look: docs/style_guide.md.
// Idea: the clock strikes Christmas. A clock of thin strokes runs to midnight; on "Frohe" it strikes and the camera
// flies through its face into the snow; on the last kick it strikes again under the end card.
import * as M from './lib/motion.js';

const { W, H, E, prog, lerp, clamp, springU, spring, SPRING, wobble, font, layout, fitSize, glyph, text, fill, hash01, noise1, TAU } = M;

const C = { bg: '#050506', white: '#F2F2EE', grey: '#3A3A3C', mid: '#8A8A88', gold: '#FFC66B' };
const DISPLAY = 'Display', UI = 'UI';
const SAFE = M.FORMAT.safe;
const CX = SAFE.x + SAFE.w / 2;               // optical centre between the safe margins
const P = 0.379761;                           // seconds per beat (158 BPM)
const U0 = 5.4;                               // the film starts on u 5.4
const ut = (t) => t / P + U0;                 // film seconds -> u
const tu = (u) => (u - U0) * P;               // u -> film seconds

const HITS = [
  [5.4, 'clock 11:58', null], [8.25, 'WEIHNACHT', null], [11.9, 'hands hit 12', null], [12, 'DROP: fly through', null],
  [18, 'hook 2 lights', null], [24, 'hook 3 crystal', null], [29.5, 'Spürst du ...', null], [34.9, 'LUFT -> snow', null],
  [36, 'hook 4 column', null], [42, 'hook 5 clock', null], [48, 'hook 6 storm', null], [53.5, 'spiral', null],
  [60, 'MAGISCHE ZEIT', null], [66, 'last strike + end card', null],
];

// ---------------------------------------------------------------- data (init)
let LY = null, LOGO = null, KICKS = [], SNOW = null;
const W8 = (sec, i) => LY[sec].words[i];      // {w, t0, t1} in film seconds

function sinceKick(t) {
  let lo = 0, hi = KICKS.length - 1, k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (KICKS[m] <= t + 1e-6) { k = m; lo = m + 1; } else hi = m - 1; }
  return k < 0 ? Infinity : t - KICKS[k];
}
const kickPulse = (t, tau = 0.08) => Math.exp(-sinceKick(t) / tau);

// ---------------------------------------------------------------- snow: the film's own clock
// speed (px/s at depth 1) per section; integrated once in init into a table, so a flake's height is a pure
// function of t. Fast in the drops (the camera climbs through the snow), slow and airy elsewhere.
function snowSpeed(u) {
  const k = [[5.4, 55], [11.7, 70], [12.2, 1500], [29.0, 1500], [30.0, 120], [35.6, 160], [36.2, 1300], [53.0, 1300],
    [53.8, 140], [59.5, 140], [60.2, 220], [65.8, 220], [66.4, 70], [80, 60]];
  for (let i = 1; i < k.length; i++) if (u <= k[i][0]) return lerp(k[i - 1][1], k[i][1], E.inOutSine(prog(u, k[i - 1][0], k[i][0])));
  return 60;
}
function buildSnow() {
  const dt = 1 / 240, n = Math.ceil(30 / dt);
  const S = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) S[i] = S[i - 1] + snowSpeed(ut((i - 0.5) * dt)) * dt;
  SNOW = { S, dt };
}
const snowS = (t) => { const x = clamp(t / SNOW.dt, 0, SNOW.S.length - 2), i = Math.floor(x); return lerp(SNOW.S[i], SNOW.S[i + 1], x - i); };
// swirl amount (spiral scene)
const swirl = (u) => E.inOutSine(prog(u, 53.6, 55.0)) * (1 - E.inCubic(prog(u, 59.2, 60.1)));

function crystal(ctx, x, y, r, rot, lw, color, alpha = 1, arms = 6, draw = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let a = 0; a < arms; a++) {
    const th = (a / 6) * TAU, c = Math.cos(th), s = Math.sin(th), L = r * draw;
    ctx.moveTo(0, 0); ctx.lineTo(c * L, s * L);
    if (draw > 0.55) {
      const b = r * 0.55, bl = r * 0.3 * clamp((draw - 0.55) / 0.45);
      for (const sg of [-1, 1]) {
        const th2 = th + sg * 0.75;
        ctx.moveTo(c * b, s * b); ctx.lineTo(c * b + Math.cos(th2) * bl, s * b + Math.sin(th2) * bl);
      }
    }
  }
  ctx.stroke(); ctx.restore();
}

function snow(ctx, t, u, { n = 230, alpha = 1, near = true } = {}) {
  const S = snowS(t), sw = swirl(u);
  ctx.save();
  for (let i = 0; i < n; i++) {
    const z = 0.25 + 1.45 * hash01(i, 11) ** 1.6;              // depth: most flakes far
    if (!near && z > 1.2) continue;
    const span = H + 400;
    let y = (((hash01(i, 12) * span + S * z) % span) + span) % span - 200;
    let x = hash01(i, 13) * (W + 200) - 100 + Math.sin(t * (0.35 + 0.5 * hash01(i, 14)) + i) * 26 * z + noise1(t * 0.3 + i, 15) * 30;
    if (sw > 0) {                                               // spiral: flakes orbit the centre
      const r0 = 120 + hash01(i, 16) * 900, a0 = hash01(i, 17) * TAU, w = 0.9 + 1.6 * (300 / (r0 + 150));
      const sx = CX + Math.cos(a0 + t * w) * r0, sy = H * 0.45 + Math.sin(a0 + t * w) * r0 * 0.85;
      x = lerp(x, sx, sw); y = lerp(y, sy, sw);
    }
    const a = alpha * (0.35 + 0.65 * clamp(z / 1.2)) * (0.8 + 0.2 * Math.sin(t * 1.7 + i));
    ctx.globalAlpha = a;
    if (z > 1.18) crystal(ctx, x, y, 9 + 14 * (z - 1.1), t * (0.4 + hash01(i, 18)) + i, 2.2, C.white);
    else { ctx.fillStyle = C.white; const s = 2.2 + 3.4 * z; ctx.beginPath(); ctx.arc(x, y, s / 2, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the clock (thin strokes, like the logo)
// lit(i) 0..1 lights minute tick i in gold; m = minute hand (0..60), h = hour hand (0..12)
function clock(ctx, cx, cy, R, { m = 58, h = 11.97, lit = null, ring = 1, alpha = 1, hands = 1, lw = 4 } = {}) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineCap = 'round';
  if (ring > 0) {
    ctx.strokeStyle = C.white; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * ring); ctx.stroke();
  }
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU - Math.PI / 2, big = i % 5 === 0;
    if (i / 60 > ring + 1e-6) continue;
    const l = lit ? lit(i) : 0;
    const r0 = R - (big ? 0.15 : 0.065) * R - 10, r1 = R - 10;
    ctx.strokeStyle = l > 0 ? M.mix(big ? C.white : C.mid, C.gold, l) : (big ? C.white : C.mid);
    ctx.lineWidth = big ? lw * 1.4 : lw * 0.7;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); ctx.stroke();
  }
  if (hands > 0) {
    ctx.globalAlpha *= hands;
    const ah = (h / 12) * TAU - Math.PI / 2, am = (m / 60) * TAU - Math.PI / 2;
    ctx.strokeStyle = C.white; ctx.lineWidth = lw * 2;
    ctx.beginPath(); ctx.moveTo(cx - Math.cos(ah) * R * 0.08, cy - Math.sin(ah) * R * 0.08); ctx.lineTo(cx + Math.cos(ah) * R * 0.5, cy + Math.sin(ah) * R * 0.5); ctx.stroke();
    ctx.strokeStyle = C.gold; ctx.lineWidth = lw * 1.2;
    ctx.beginPath(); ctx.moveTo(cx - Math.cos(am) * R * 0.12, cy - Math.sin(am) * R * 0.12); ctx.lineTo(cx + Math.cos(am) * R * 0.8, cy + Math.sin(am) * R * 0.8); ctx.stroke();
    ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(cx, cy, lw * 2.2, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the logo (traced vector)
async function loadLogo() {
  const j = await fetch('assets/logo/logo.json').then((r) => r.json());
  const letters = {};
  for (const l of j.letters) {
    const pts = l.parts.flat();
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    letters[l.name] = {
      paths: l.parts.map((poly) => { const p = new Path2D(); poly.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; }),
      x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys),
    };
  }
  LOGO = { width: j.width, letters, order: ['Z', 'A', 'E1', 'V', 'E2', 'N'] };
}
function logoWord(ctx, x, y, cap, color, reveal = null) {
  ctx.save(); ctx.translate(x, y); ctx.scale(cap, cap);
  LOGO.order.forEach((n, i) => {
    const L = LOGO.letters[n];
    const r = reveal ? reveal(i) : 1;
    if (r <= 0) return;
    ctx.save();
    if (r < 1) { ctx.beginPath(); ctx.rect(L.x0 - 0.1, L.y1 + 0.1 - (L.y1 - L.y0 + 0.2) * r, L.x1 - L.x0 + 0.2, (L.y1 - L.y0 + 0.2) * r); ctx.clip(); }
    ctx.fillStyle = color; for (const p of L.paths) ctx.fill(p);
    ctx.restore();
  });
  ctx.restore();
}

// ---------------------------------------------------------------- type helpers
// the sung word is gold while it sounds, white after; glyphs rise behind the baseline from t0 (40 ms early)
const sungColor = (t, w) => (t < w.t1 + 0.12 ? C.gold : C.white);
function riseWord(ctx, str, x, y, f, size, color, t, t0, { stagger = 0.016, alpha = 1, track = 0, align = 'left', cfg = SPRING.snappy } = {}) {
  const L = layout(ctx, str, f, track);
  const x0 = align === 'center' ? x - L.width / 2 : align === 'right' ? x - L.width : x;
  ctx.save();
  ctx.beginPath(); ctx.rect(x0 - size, y - size * 1.25, L.width + 2 * size, size * 1.25 + size * 0.3); ctx.clip();
  ctx.globalAlpha *= alpha;
  L.glyphs.forEach((g, j) => {
    const k = spring(t - (t0 - 0.04) - j * stagger, cfg);
    if (k <= 0) return;
    glyph(ctx, g.ch, x0 + g.cx, y + (1 - k) * size * 1.05, f, color);
  });
  ctx.restore();
  return L.width;
}
function strokeText(ctx, str, x, y, f, color, lw, align = 'center') {
  ctx.save(); ctx.font = f; ctx.textAlign = align; ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.lineJoin = 'round';
  ctx.strokeText(str, x, y); ctx.restore();
}
// WEIHNACHT across the safe width, rising on its sung time
function weihnacht(ctx, t, w, y, { color = null, maxW = SAFE.w, alpha = 1 } = {}) {
  const size = fitSize(ctx, 'WEIHNACHT', 900, DISPLAY, maxW, 260, -0.01);
  const f = font(size, 900, DISPLAY);
  riseWord(ctx, 'WEIHNACHT', CX, y, f, size, color || sungColor(t, w), t, w.t0, { align: 'center', track: -0.01 * size, alpha, stagger: 0.022 });
  return size;
}

// =============================================================== SCENES
// S1 (u 5.4..12.6): the clock runs to midnight. Every kick of the roll and every snare of the stop lights the next ticks.
let EVENTS = [];
function buildEvents() {
  const ev = KICKS.filter((k) => ut(k) < 8.6).map(ut);
  for (let u = 8.5; u < 11.3; u += 0.25) ev.push(u);       // the quiet 16th snare under "Weihnacht ist hier" (render.py)
  EVENTS = ev.sort((a, b) => a - b);
}
function countdown(u) {                                       // 0..1: share of the hour that has passed
  let p = 0.0;
  const n = EVENTS.length;
  EVENTS.forEach((e, i) => { p += springU(u, e, SPRING.snappy) / (n + 1); });
  p += springU(u, 11.9, SPRING.snappy) / (n + 1);
  return clamp(p, 0, 1);
}
function sceneClock(ctx, u, t) {
  const cy = H * 0.37, R = 300;
  const p = countdown(u);
  const thru = prog(u, 11.88, 12.45);                         // fly through the face (log zoom)
  const s = 24 ** E.inQuad(thru);
  ctx.save();
  M.zoomAbout(ctx, s, CX, cy);
  ctx.globalAlpha = 1 - E.inQuad(thru);
  const draw = E.outCubic(prog(u, 5.0, 6.2));
  clock(ctx, CX, cy, R, {
    m: p * 60, h: 11 + p, ring: 0.999, lit: (i) => (i / 60 < p ? 1 : 0), hands: 1,
  });
  ctx.restore();
  // lyrics: WEIHNACHT / IST HIER (a cappella)
  const w = W8('hier', 0), ist = W8('hier', 1), hier = W8('hier', 2);
  const whip = E.inCubic(prog(u, 11.7, 11.9));               // whip up and out just before "Fro-"
  const out = 1 - whip;
  if (out > 0) {
    ctx.save(); ctx.globalAlpha = out; ctx.translate(0, -700 * whip);
    weihnacht(ctx, t, w, H * 0.665, { maxW: SAFE.w * 0.98 });
    const f2 = font(118, 900, DISPLAY), sz = 118;
    const wi = layout(ctx, 'IST ', f2).width, wh = layout(ctx, 'HIER', f2).width, x0 = CX - (wi + wh) / 2;
    riseWord(ctx, 'IST', x0, H * 0.665 + 150, f2, sz, sungColor(t, ist), t, ist.t0);
    riseWord(ctx, 'HIER', x0 + wi, H * 0.665 + 150, f2, sz, sungColor(t, hier), t, hier.t0);
    ctx.restore();
  }
}

// S2 (u 11.8..18): hook 1 - the stairs. FROHE x3 climbs with the melody, WEIHNACHT on top.
function sceneStairs(ctx, u, t) {
  const sec = 'h1';
  const size = 150, f = font(size, 900, DISPLAY);
  const steps = [[SAFE.x + 6, H * 0.665], [SAFE.x + 6 + 175, H * 0.56], [SAFE.x + 6 + 350, H * 0.455]];
  const lift = 60 * E.inOutSine(prog(u, 12, 18));
  const ex = E.inCubic(prog(u, 17.15, 17.6));
  if (ex >= 1) return;
  ctx.save(); ctx.translate(0, -lift - ex * 900); ctx.globalAlpha = 1 - ex;
  for (let i = 0; i < 3; i++) {
    const w = W8(sec, i), [x, y] = steps[i];
    const tw = E.outCubic(prog(t, w.t0 - 0.03, w.t0 + 0.25));         // the stair tread under the word
    if (tw > 0) { ctx.fillStyle = C.white; ctx.globalAlpha = 0.9; ctx.fillRect(x - 6, y + 26, (layout(ctx, 'FROHE', f).width + 12) * tw, 5); ctx.globalAlpha = 1; }
    riseWord(ctx, 'FROHE', x, y, f, size, sungColor(t, w), t, w.t0);
  }
  weihnacht(ctx, t, W8(sec, 3), H * 0.33);
  ctx.restore();
}

// S3 (u 17.6..24): hook 2 - the string of lights; FROHE banners drop in and swing, WEIHNACHT lights everything.
function sceneLights(ctx, u, t) {
  const sec = 'h2';
  const y0 = H * 0.245, sag = 120, x0 = -40, x1 = W + 40;
  const enter = E.outCubic(prog(u, 17.5, 18.2));
  const exit = E.inCubic(prog(u, 23.15, 23.6));
  const yOf = (x) => y0 + sag * (1 - ((2 * (x - x0)) / (x1 - x0) - 1) ** 2) - (1 - enter) * 500 - exit * 1400;
  ctx.save();
  // the string
  ctx.strokeStyle = C.white; ctx.lineWidth = 3; ctx.beginPath();
  for (let x = x0; x <= x1; x += 20) (x === x0 ? ctx.moveTo(x, yOf(x)) : ctx.lineTo(x, yOf(x)));
  ctx.stroke();
  // bulbs: each sung syllable lights the next third; WEIHNACHT lights all, they flicker on the kicks
  const ws = [0, 1, 2, 3].map((i) => W8(sec, i));
  const nb = 15;
  for (let b = 0; b < nb; b++) {
    const x = lerp(30, W - 30, b / (nb - 1)), y = yOf(x) + 16;
    const third = Math.floor((b * 3) / nb);
    let on = clamp((t - ws[third].t0) / 0.08);
    on = Math.max(on, clamp((t - ws[3].t0) / 0.08));
    const fl = on * (0.75 + 0.25 * Math.exp(-sinceKick(t) / 0.12) * (b % 2 ? 1 : 0.4));
    ctx.fillStyle = C.grey; ctx.beginPath(); ctx.arc(x, y, 12, 0, TAU); ctx.fill();
    if (fl > 0) {
      ctx.globalAlpha = 0.22 * fl; ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(x, y, 30, 0, TAU); ctx.fill();
      ctx.globalAlpha = fl; ctx.beginPath(); ctx.arc(x, y, 12, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    }
  }
  // three FROHE banners hang (vertical words), drop in on their sung time and swing
  const size = 128, f = font(size, 900, DISPLAY);
  [CX - 285, CX, CX + 285].forEach((hx, i) => {
    const w = ws[i];
    const k = spring(t - (w.t0 - 0.04), SPRING.bouncy);
    if (k <= 0) return;
    const hy = yOf(hx) + 16, drop = (1 - k) * -260;
    const sw = 0.16 * wobble((t - w.t0) / P, 0.55, 0.9) * (i === 1 ? -1 : 1) + 0.03 * Math.sin(t * 2 + i);
    ctx.save(); ctx.translate(hx, hy + drop); ctx.rotate(sw);
    ctx.strokeStyle = C.white; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 60); ctx.stroke();
    ctx.translate(0, 70); ctx.rotate(Math.PI / 2);
    text(ctx, 'FROHE', 0, size * 0.36, f, sungColor(t, w), 'left');
    ctx.restore();
  });
  ctx.translate(0, -exit * 1400);
  weihnacht(ctx, t, ws[3], H * 0.735);
  ctx.restore();
}

// S4 (u 23.6..29.6): hook 3 - the crystal grows an arm pair with every FROHE; WEIHNACHT completes it.
function sceneCrystal(ctx, u, t) {
  const sec = 'h3', cy = H * 0.43, R = 400;
  const ws = [0, 1, 2, 3].map((i) => W8(sec, i));
  const out = prog(u, 28.9, 29.7);
  const s = (1 / 14) ** E.inCubic(out);
  const rot = 0.12 * E.outCubic(prog(t, ws[3].t0, ws[3].t0 + 1.2)) * Math.PI + 0.02 * Math.sin(t);
  ctx.save();
  M.zoomAbout(ctx, s * (1 + 0.012 * kickPulse(t)), CX, cy);
  ctx.globalAlpha = 1 - E.inQuad(out);
  ctx.save(); ctx.translate(CX, cy); ctx.rotate(rot);
  ctx.strokeStyle = C.white; ctx.lineCap = 'round';
  for (let a = 0; a < 6; a++) {
    const word = Math.min(3, Math.floor(a / 2));
    const d = E.outCubic(clamp((t - ws[word].t0 + 0.04) / 0.32));
    if (d <= 0) continue;
    const th = (a / 6) * TAU - Math.PI / 2, c = Math.cos(th), sn = Math.sin(th);
    ctx.globalAlpha = 1; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(c * 60, sn * 60); ctx.lineTo(c * R * d, sn * R * d); ctx.stroke();
    for (const [pos, len] of [[0.42, 0.24], [0.68, 0.17], [0.86, 0.1]]) {
      const bd = clamp((d - pos) / (1 - pos));
      if (bd <= 0) continue;
      ctx.lineWidth = 4;
      for (const sg of [-1, 1]) {
        const th2 = th + sg * 0.95;
        ctx.beginPath(); ctx.moveTo(c * R * pos, sn * R * pos);
        ctx.lineTo(c * R * pos + Math.cos(th2) * R * len * bd, sn * R * pos + Math.sin(th2) * R * len * bd); ctx.stroke();
      }
    }
  }
  // the centre hexagon closes on WEIHNACHT
  const hx = E.outCubic(clamp((t - ws[3].t0) / 0.3));
  if (hx > 0) {
    ctx.strokeStyle = C.gold; ctx.lineWidth = 5; ctx.beginPath();
    for (let a = 0; a <= 6 * hx; a += 0.05) { const th = (a / 6) * TAU - Math.PI / 2; const x = Math.cos(th) * 120, y = Math.sin(th) * 120; a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.restore();
  // the sung word stands in the middle: FROHE stamps (one at a time), then WEIHNACHT over it
  const size = 150, f = font(size, 900, DISPLAY);
  for (let i = 0; i < 3; i++) {
    const w = ws[i], next = i < 2 ? ws[i + 1].t0 : ws[3].t0;
    if (t < w.t0 - 0.05 || t > next - 0.02) continue;
    const k = spring(t - (w.t0 - 0.04), SPRING.bouncy);
    ctx.save(); M.zoomAbout(ctx, 1.25 - 0.25 * k, CX, cy);
    ctx.fillStyle = C.bg; ctx.globalAlpha = 0.85; ctx.fillRect(CX - 300, cy - 110, 600, 150);
    ctx.globalAlpha = clamp(k * 3);
    text(ctx, 'FROHE', CX, cy + size * 0.36, f, C.gold, 'center');
    ctx.restore();
  }
  if (t >= ws[3].t0 - 0.06) {
    ctx.save(); ctx.fillStyle = C.bg; ctx.globalAlpha = 0.85 * clamp((t - ws[3].t0 + 0.06) / 0.1); ctx.fillRect(SAFE.x - 10, cy - 150, SAFE.w + 20, 200); ctx.restore();
    weihnacht(ctx, t, ws[3], cy + 70);
  }
  ctx.restore();
}

// S5 / S9: "Spürst du das in der Luft?" - S5 in rows, LUFT turns into snow; S9 on a spiral
function sceneAir(ctx, u, t) {
  const sec = 'luft1';
  const ws = [0, 1, 2, 3, 4, 5].map((i) => W8(sec, i));
  const fL = font(112, 300, DISPLAY), szL = 112;
  const rows = [[['SPÜRST', 0], ['DU', 1]], [['DAS', 2], ['IN', 3], ['DER', 4]]];
  const ex = E.inCubic(prog(u, 35.35, 35.8));
  ctx.save(); ctx.globalAlpha = 1 - ex;
  rows.forEach((row, ri) => {
    const sp = layout(ctx, ' ', fL).width;
    const tot = row.reduce((s, [wd]) => s + layout(ctx, wd, fL).width, 0) + sp * (row.length - 1);
    let x = CX - tot / 2;
    const y = H * 0.36 + ri * 150;
    for (const [wd, i] of row) {
      const w = ws[i];
      x += riseWord(ctx, wd, x, y, fL, szL, sungColor(t, w), t, w.t0, { cfg: SPRING.gentle }) + sp;
    }
  });
  // LUFT? (Black, big) - then its letters lift off and turn into snowflakes
  const w = ws[5], size = 250, f = font(size, 900, DISPLAY);
  const L = layout(ctx, 'LUFT?', f), x0 = CX - L.width / 2, y = H * 0.36 + 2 * 150 + 210;
  const lift = (j) => E.inOutSine(prog(t, w.t1 + 0.05 + j * 0.07, w.t1 + 1.25 + j * 0.07));
  L.glyphs.forEach((g, j) => {
    const k = spring(t - (w.t0 - 0.04) - j * 0.02, SPRING.snappy);
    if (k <= 0) return;
    const l = lift(j);
    const gx = x0 + g.cx + noise1(t * 0.8 + j, 40) * 60 * l, gy = y + (1 - k) * size * 0.9 - l * (380 + 60 * j);
    ctx.save(); ctx.globalAlpha *= 1 - l;
    glyph(ctx, g.ch, gx, gy, f, sungColor(t, w), 1 - 0.5 * l, 1 - 0.5 * l, 0.6 * l * (j % 2 ? 1 : -1));
    ctx.restore();
    if (l > 0.05) crystal(ctx, gx, gy - size * 0.35, 10 + 30 * l, t + j, 2.2, C.white, clamp(l * 2) * (1 - E.inQuad(prog(l, 0.7, 1))));
  });
  ctx.restore();
}
// text on a circle: glyphs follow the arc (top: reads left to right over the top; bottom: left to right under it)
function arcText(ctx, str, cx, cy, r, mid, f, colorOf, alphaOf, bottom = false, track = 6) {
  const L = layout(ctx, str, f, track);
  const span = L.width / r;
  L.glyphs.forEach((g, j) => {
    const a = bottom ? mid + span / 2 - g.cx / r : mid - span / 2 + g.cx / r;
    const al = alphaOf(j);
    if (al <= 0) return;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.rotate(bottom ? a - Math.PI / 2 : a + Math.PI / 2);
    ctx.globalAlpha *= al;
    ctx.font = f; ctx.fillStyle = colorOf(j); ctx.textAlign = 'center';
    ctx.fillText(g.ch, 0, bottom ? f.includes('900') ? 0 : 0 : 0);
    ctx.restore();
  });
}
function sceneSpiral(ctx, u, t) {
  const sec = 'luft2';
  const ws = [0, 1, 2, 3, 4].map((i) => W8(sec, i));
  const cy = H * 0.45, R = 372;
  const pull = E.inCubic(prog(u, 59.3, 60.0));
  const spin = 0.06 * Math.sin(t * 0.7) - 0.35 * pull;
  ctx.save();
  M.zoomAbout(ctx, 1 - 0.5 * pull, CX, cy);
  ctx.globalAlpha = 1 - pull;
  ctx.strokeStyle = C.white; ctx.lineWidth = 2;
  ctx.save(); ctx.globalAlpha *= 0.4 * E.outCubic(prog(u, 53.3, 54.3));
  ctx.beginPath(); ctx.arc(CX, cy, R - 110, 0, TAU); ctx.stroke(); ctx.restore();
  const f = font(100, 900, DISPLAY);
  // which word each glyph belongs to, for its colour and its entrance
  const owner = (parts) => { const o = []; parts.forEach(([wd, i], k) => { for (const _ of wd) o.push(i); if (k < parts.length - 1) o.push(-1); }); return o; };
  const lineTop = [['SPÜRST', 0], ['DU', 1], ['DAS', 2]], lineBot = [['IN', 3], ['DER', 4]];
  for (const [parts, mid, bottom, rr] of [[lineTop, -Math.PI / 2 + spin, false, R], [lineBot, Math.PI / 2 + spin, true, R + 72]]) {
    const str = parts.map((p) => p[0]).join(' '), own = owner(parts);
    arcText(ctx, str, CX, cy, rr, mid, f,
      (j) => (own[j] < 0 ? C.white : sungColor(t, ws[own[j]])),
      (j) => (own[j] < 0 ? 0 : clamp((t - ws[own[j]].t0 + 0.06) / 0.12)), bottom, 4);
  }
  const w = W8(sec, 5), size = 230, fL = font(size, 900, DISPLAY);
  if (t > w.t0 - 0.06) riseWord(ctx, 'LUFT?', CX, cy + size * 0.36, fL, size, sungColor(t, w), t, w.t0, { align: 'center' });
  ctx.restore();
}

// S6 (u 35.8..42): hook 4 - the column. FROHE x3 stamped in from alternating sides, WEIHNACHT underneath.
function sceneColumn(ctx, u, t) {
  const sec = 'h4';
  const ws = [0, 1, 2, 3].map((i) => W8(sec, i));
  const size = 168, f = font(size, 900, DISPLAY), ex = E.inCubic(prog(u, 41.25, 41.65));
  if (ex >= 1) return;
  ctx.save(); ctx.translate(-ex * W * 1.1, 0); ctx.globalAlpha = 1 - ex;
  for (let i = 0; i < 3; i++) {
    const w = ws[i], k = spring(t - (w.t0 - 0.05), SPRING.snappy);
    if (k <= 0) continue;
    const side = i % 2 ? 1 : -1, y = H * 0.33 + i * 175;
    ctx.save(); ctx.translate(side * (1 - k) * W, 0);
    text(ctx, 'FROHE', CX, y, f, sungColor(t, w), 'center');
    const bw = layout(ctx, 'FROHE', f).width;
    ctx.fillStyle = sungColor(t, w); ctx.fillRect(CX - bw / 2, y + 22, bw * clamp((t - w.t0) / 0.3), 6);
    ctx.restore();
  }
  weihnacht(ctx, t, ws[3], H * 0.33 + 3 * 175 + 40);
  ctx.restore();
}

// S7 (u 41.6..48): hook 5 - the clock returns; FROHE at 10, 12 and 2 o'clock, WEIHNACHT across, hands fly.
function sceneClock2(ctx, u, t) {
  const sec = 'h5', cy = H * 0.45, R = 410;
  const ws = [0, 1, 2, 3].map((i) => W8(sec, i));
  ws[3] = { ...ws[3], t0: Math.max(ws[3].t0, tu(44.8)) };    // the aligner crushed "frohe" here; same timing as the other hooks
  const inn = E.outCubic(prog(u, 41.6, 42.3)), ex = E.inCubic(prog(u, 47.2, 47.62));
  if (ex >= 1) return;
  ctx.save();
  M.zoomAbout(ctx, (0.6 + 0.4 * inn) * (1 + 0.012 * kickPulse(t)) * (1 + 2 * ex), CX, cy);
  ctx.globalAlpha = (1 - ex);
  const turn = (u - 42) / 6;                                   // one turn of the minute hand per bar
  clock(ctx, CX, cy, R, { m: (turn * 60 + 60) % 60, h: (12 + turn) % 12, lit: (i) => (i % 5 === 0 ? 1 : 0), lw: 4 });
  const size = 80, f = font(size, 900, DISPLAY);
  [-157, -90, -23].forEach((deg, i) => {
    const w = ws[i], k = spring(t - (w.t0 - 0.04), SPRING.bouncy);
    if (k <= 0) return;
    const a = (deg * Math.PI) / 180, r = R * 0.69;
    ctx.save(); ctx.translate(CX + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.rotate(a + Math.PI / 2);
    M.zoomAbout(ctx, 0.6 + 0.4 * k, 0, 0);
    text(ctx, 'FROHE', 0, size * 0.36, f, sungColor(t, w), 'center');
    ctx.restore();
  });
  if (t > ws[3].t0 - 0.06) {
    ctx.fillStyle = C.bg; ctx.globalAlpha = 0.85 * (1 - ex); ctx.fillRect(CX - R * 0.95, cy + 20, R * 1.9, 170); ctx.globalAlpha = 1 - ex;
    weihnacht(ctx, t, ws[3], cy + 150, { maxW: R * 1.75 });
  }
  ctx.restore();
}

// S8 (u 47.6..53.6): hook 6 - the storm wall. Rows of outlined FROHE race upward, the sung word stands filled.
function sceneStorm(ctx, u, t) {
  const sec = 'h6';
  const ws = [0, 1, 2, 3].map((i) => W8(sec, i));
  const size = 140, f = font(size, 900, DISPLAY), rowH = 170;
  const S = snowS(t) * 0.55;
  const slow = E.inOutSine(prog(u, 52.6, 53.6));
  ctx.save(); ctx.globalAlpha = 1 - slow;
  const Lw = layout(ctx, 'FROHE ', f).width;
  for (let r = -1; r < Math.ceil(H / rowH) + 2; r++) {
    const y = ((r * rowH - S) % (H + 2 * rowH) + H + 2 * rowH) % (H + 2 * rowH) - rowH;
    const off = (hash01(r + 1000, 5) * Lw) | 0;
    for (let x = -off; x < W + Lw; x += Lw) strokeText(ctx, 'FROHE', x, y, f, C.grey, 2, 'left');
  }
  ctx.restore();
  // the sung word, filled, on a black band
  const cy = H * 0.42;
  let cur = -1;
  for (let i = 0; i < 3; i++) if (t >= ws[i].t0 - 0.04 && t < (i < 2 ? ws[i + 1].t0 : ws[3].t0) - 0.04) cur = i;
  if (cur >= 0) {
    const w = ws[cur], k = spring(t - (w.t0 - 0.04), SPRING.snappy);
    ctx.save(); ctx.fillStyle = C.bg; ctx.fillRect(0, cy - 150, W, 210);
    M.zoomAbout(ctx, 1.3 - 0.3 * k, CX, cy - 40);
    text(ctx, 'FROHE', CX, cy + 12, font(190, 900, DISPLAY), cur === 2 ? C.gold : C.white, 'center');
    ctx.restore();
  }
  const out = E.inCubic(prog(u, 53.0, 53.42));
  if (t >= ws[3].t0 - 0.06 && out < 1) {
    ctx.save(); ctx.globalAlpha = 1 - out; ctx.fillStyle = C.bg; ctx.fillRect(0, cy - 150, W, 210);
    ctx.translate(0, -160 * out); weihnacht(ctx, t, ws[3], cy + 30); ctx.restore();
  }
}

// S10 + S11 (u 59.8..end): MAGISCHE ZEIT on the sung words, the clock counts the last bar, strikes 12 on the
// last kick (u 66): bell rings, logo + REMIX, WINTER HARDSTYLE.
function sceneTitle(ctx, u, t) {
  const sec = 'title';
  const wm = W8(sec, 0), wz = W8(sec, 1), wb = [2, 3, 4].map((i) => W8(sec, i));
  const cy = H * 0.43, R = 452;
  // the clock: ring draws while MAGISCHE is sung, ticks fill over the last bar, hands meet at 12 on u 66
  const ringD = E.outCubic(prog(u, 59.9, 61.4));
  const p = prog(u, 60, 66);
  const m = lerp(30, 60, E.inCubic(prog(u, 60, 66))), h = lerp(11.5, 12, E.inCubic(prog(u, 60, 66)));
  ctx.save();
  M.zoomAbout(ctx, 1 + 0.03 * Math.exp(-Math.max(0, u - 66) / 0.5) * (u >= 66 ? 1 : 0), CX, cy);
  clock(ctx, CX, cy, R, { m: u >= 66 ? 60 : m, h: u >= 66 ? 12 : h, ring: ringD, lit: (i) => (i / 60 < p || u >= 66 ? 1 : 0),
    hands: E.outCubic(prog(u, 60.5, 61.5)), alpha: 0.95, lw: 3.5 });
  ctx.restore();
  // bell rings: thin gold circles from the clock on the strike (the church bell)
  if (u >= 66) {
    for (const [d, a] of [[0, 1], [0.9, 0.7], [1.8, 0.5]]) {
      const q = (u - 66 - d) / 5;
      if (q <= 0 || q >= 1) continue;
      ctx.save(); ctx.globalAlpha = a * (1 - q) ** 1.5; ctx.strokeStyle = C.gold; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(CX, cy, R * (1 + 1.4 * E.outCubic(q)), 0, TAU); ctx.stroke(); ctx.restore();
    }
  }
  // MAGISCHE / ZEIT
  const sM = fitSize(ctx, 'MAGISCHE', 900, DISPLAY, R * 1.72, 200, -0.01), fM = font(sM, 900, DISPLAY);
  const sZ = 300, fZ = font(sZ, 900, DISPLAY);
  riseWord(ctx, 'MAGISCHE', CX, cy - 40, fM, sM, u >= 66 ? C.white : sungColor(t, wm), t, wm.t0, { align: 'center', stagger: 0.03, cfg: SPRING.gentle });
  riseWord(ctx, 'ZEIT', CX, cy - 40 + sZ * 0.92, fZ, sZ, u >= 66 ? C.gold : sungColor(t, wz), t, wz.t0, { align: 'center', stagger: 0.04, cfg: SPRING.gentle });
  // "bist du bereit?" small, under the clock - replaced by the credits on the strike
  const fb = font(86, 300, DISPLAY), yb = cy + R + 120;
  const out = E.inCubic(prog(u, 66, 66.35));
  if (out < 1) {
    ctx.save(); ctx.globalAlpha = 1 - out;
    const parts = ['bist ', 'du ', 'bereit?'];
    const tot = parts.reduce((s, x) => s + layout(ctx, x, fb).width, 0);
    let x = CX - tot / 2;
    parts.forEach((pt, i) => { x += riseWord(ctx, pt, x, yb, fb, 86, sungColor(t, wb[i]), t, wb[i].t0); });
    ctx.restore();
  }
  if (u >= 66) {
    const cap = 52, lw = LOGO.width * cap, label = 'REMIX', fl = font(46, 500, UI), trl = 0.3 * 46;
    const wl = layout(ctx, label, fl, trl).width, tot = lw + 34 + wl, xl = CX - tot / 2, yy = yb - 14;
    logoWord(ctx, xl, yy - cap, cap, C.white, (i) => clamp(springU(u, 66.55 + i * 0.3, SPRING.snappy)));
    const kr = E.outCubic(prog(u, 68.4, 69.4));
    ctx.save(); ctx.globalAlpha = kr; text(ctx, label, xl + lw + 34, yy - 4 + (1 - kr) * 20, fl, C.white, 'left', trl); ctx.restore();
    const k2 = E.outCubic(prog(u, 69.4, 70.8));
    ctx.save(); ctx.globalAlpha = k2;
    text(ctx, 'WINTER HARDSTYLE', CX, yy + 96 + (1 - k2) * 24, font(46, 500, UI), C.gold, 'center', 0.3 * 46);
    ctx.restore();
  }
}

// full-frame flash: only the drop (u 12) and the last strike (u 66)
function flash(ctx, u) {
  let a = 0;
  for (const [u0, d, g] of [[12, 0.55, 0.9], [66, 0.8, 0.75]]) if (u >= u0) a = Math.max(a, g * Math.exp(-(u - u0) / d * 3));
  if (a > 0.01) { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = C.white; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}

// =============================================================== the film
M.film({
  fonts: [font(100, 900, DISPLAY), font(100, 300, DISPLAY), font(100, 200, DISPLAY), font(40, 500, UI)],
  hits: HITS,
  samples: 10,
  async init() {
    const ly = await fetch('lyrics.json').then((r) => r.json());
    LY = {}; for (const l of ly.lines) LY[l.section] = l;
    KICKS = M.GRID.kicks;
    buildSnow();
    buildEvents();
    await loadLogo();
  },
  draw(ctx, u, t) {
    fill(ctx, C.bg);
    const drop = (u >= 12 && u < 29.5) || (u >= 36 && u < 53.5);
    // snow behind everything
    snow(ctx, t, u, { alpha: drop ? 0.8 : 1 });
    ctx.save();
    if (drop) {
      M.zoomAbout(ctx, 1 + 0.012 * kickPulse(t), CX, H * 0.45);
      const bar = Math.floor(u / 6) * 6;
      if (u - bar < 0.6) M.shake(ctx, u, bar, 9);
    }
    if (u < 12.5) sceneClock(ctx, u, t);
    if (u >= 11.8 && u < 17.6) sceneStairs(ctx, u, t);
    if (u >= 17.5 && u < 23.6) sceneLights(ctx, u, t);
    if (u >= 23.6 && u < 29.7) sceneCrystal(ctx, u, t);
    if (u >= 29.3 && u < 35.8) sceneAir(ctx, u, t);
    if (u >= 35.8 && u < 42) sceneColumn(ctx, u, t);
    if (u >= 41.6 && u < 48) sceneClock2(ctx, u, t);
    if (u >= 47.6 && u < 53.7) sceneStorm(ctx, u, t);
    if (u >= 53.3 && u < 60.2) sceneSpiral(ctx, u, t);
    if (u >= 59.8) sceneTitle(ctx, u, t);
    ctx.restore();
    flash(ctx, u);
  },
  post(ctx, u, t) {
    const g = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.25, W / 2, H * 0.45, H * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const fr = Math.floor(t * 60);
    ctx.save(); ctx.globalAlpha = 0.05; ctx.fillStyle = '#fff';
    for (let i = 0; i < 900; i++) ctx.fillRect(hash01(fr * 977 + i, 81) * W, hash01(fr * 977 + i, 83) * H, 2, 2);
    ctx.restore();
  },
});
