// Violetta 2 · OLE431 × JASON REMIX (ZAEVEN) · Official Lyric Music Video
// A pure function of time: window.seek(t) paints frame t (lib/motion.js). 1920×1080, 24 fps.
// The same film drives the promo cuts (../violetta2-preview-*, ../violetta2-outnow): their film.json sets
// "offset" (song time of the clip's first frame), "cardIn" and "version"; ?format=9x16 recomposes it upright.
// Clocks: words on their sung times (lyrics.json, aligned to the vocal stem); sections and light on the
// measured beat map (beats.json) and the song's own envelopes (audio/env.json). docs/shotlist.md is the plan.
import * as M from './lib/motion.js';
import * as FX from './lib/fx.js';

const { E, clamp, lerp, prog, bump, spring, hash01, noise1, mulberry32, TAU } = M;
// The world is composed on a 16:9 stage (W × H). The frame (FW × FH) is the output format: for 16:9 the
// two are the same; upright (9:16) the stage is scaled by SC about its centre and VIS is the part of the
// stage the frame shows. Type is laid out in frame coordinates, per format (LY).
const W = 1920, H = 1080;
const FW = M.W, FH = M.H, V = M.FORMAT.portrait;
const SC = V ? 1.1 : 1;
const VIS = { x0: W / 2 - FW / (2 * SC), y0: H / 2 - FH / (2 * SC), w: FW / SC, h: FH / SC };
// promo cuts (film.json): song time = clip time + OFF
let OFF = 0, PROMO = null;
const { rgba, wordSprite, drawSprite } = FX;
const PARAMS = new URLSearchParams(location.search);
const FPS = Number(PARAMS.get('fps') || 24);

// ---------------------------------------------------------------- tokens (docs/style_guide.md)
const C = { void: '#06030B', deep: '#12071F', aub: '#22093A', violet: '#4A1A7E', lila: '#7B3FC0',
  lav: '#B9A0F2', lilac: '#DCCCFF', white: '#F8F5FF' };
const UI = 'Manrope', DISP = 'Cormorant';
const GLOW = 'rgba(185,160,242,0.42)';

// Section times (s), on downbeats of the beat map or on sung words.
const T = { open: 1.0, hookB: 16.53, bend: 27.3, drop: 31.25, ring: 33.09, wide: 38.63, dive: 44.16,
  verse: 46.01, v2: 60.74, fern: 74.76, v3: 75.47, slab: 88.9, bridge: 90.18, egal: 91.91, meet: 98.3,
  hit: 101.21, fdrop: 112.18, outro: 126.80, end: 135.94, lastHit: 143.25, dur: 146.52 };

// No sound is added to the song: HITS only documents the visual accents (render.mjs --hits).
const HITS = [];

// ---------------------------------------------------------------- data + sprites (built once in init)
let LYR = [], ENV = null, KICK = null;
const S = {};
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const logLerp = (a, b, p) => a * (b / a) ** p;
function envAt(arr, t) {
  if (!arr) return 0;
  const x = t * 100, i = Math.floor(x);
  if (i < 0) return 0;
  if (i >= arr.length - 1) return arr[arr.length - 1] || 0;
  return arr[i] + (arr[i + 1] - arr[i]) * (x - i);
}
const kick = (t) => envAt(KICK, t);
const vocal = (t) => envAt(ENV && ENV.vocalS, t);

// ---------------------------------------------------------------- lyric styles + layout
const strip = (s) => s.replace(/[.,!?]+$/, '');
const ACCENT = new Set(['Piatella', 'Herz', 'Bunker', 'Klunker', 'aktiv', 'Activi', 'Joint', 'Joints', 'König', 'brenzlig',
  'Blue', 'Magic', 'fantastisch', 'hektisch', 'Fernlicht', 'Teller', 'Keller', 'Schwester', 'gebunkert']);

function styleFor(L) {
  const s = L.section;
  if (s === 'hookA' || s === 'hookA2') return 'focus';
  if (s === 'hookB' || s === 'hookB2') return 'sweep';
  if (s === 'verse') return L.t0 < T.v2 - 0.2 ? 'stack' : L.t0 < T.v3 ? 'punch' : 'slit';
  if (s === 'bridge') return L.text.startsWith('Bunker') ? 'stamp' : 'drift';
  if (s === 'echo') return 'echo';
  return 'halo';
}
const SIZE = V ? { focus: 92, sweep: 84, stack: 76, punch: 84, slit: 76, stamp: 90, drift: 74, halo: 88, echo: 92 }
  : { focus: 96, sweep: 92, stack: 86, punch: 90, slit: 84, stamp: 88, drift: 80, halo: 100, echo: 104 };
const HERO = { focus: 1.62, sweep: 1.5, stack: 1.42, punch: 1.45, slit: 1.4, stamp: 1.4, drift: 1.55, halo: 1.9, echo: 1.75 };
const MAXW = V ? { focus: 820, sweep: 790, stack: 800, punch: 820, slit: 800, stamp: 820, drift: 800, halo: 820, echo: 820 }
  : { focus: 1720, sweep: 1320, stack: 1300, punch: 1480, slit: 1180, stamp: 1560, drift: 1300, halo: 1560, echo: 1560 };
// text column: centre x of centred lines (upright: the centre of the safe area, clear of the side buttons)
const TX = V ? 510 : FW / 2;

function wordLook(w, size, style) {
  const s = strip(w.d);
  if (s === 'Violetta') {
    const hs = Math.round(size * HERO[style]);
    return { f: `italic 500 ${hs}px ${DISP}`, size: hs, track: 0, hero: true,
      opt: { grad: ['#FFFFFF', C.lilac, C.lav], glow: 'rgba(185,160,242,0.75)', glowBlur: 26 } };
  }
  if (s === 'Mansory') return { f: `300 ${size}px ${UI}`, size, track: Math.round(size * 0.16), badge: true,
    opt: { fill: C.white, glow: GLOW, glowBlur: 20 } };
  const acc = style === 'stack' || style === 'punch' || style === 'slit' ? ACCENT.has(s) : false;
  return { f: `600 ${size}px ${UI}`, size, track: -Math.round(size * 0.012), accent: acc,
    opt: { fill: acc ? '#CDB8FA' : C.white, glow: acc ? 'rgba(185,160,242,0.6)' : GLOW, glowBlur: 18 } };
}

const MEAS = document.createElement('canvas').getContext('2d');
const LAYOUT = new Map();
function layoutLine(L, sizeIn = SIZE[L.style]) {
  const key = `${L.i}|${sizeIn}`;
  if (LAYOUT.has(key)) return LAYOUT.get(key);
  let size = sizeIn, out;
  for (let tries = 0; tries < 8; tries++) {
    const items = L.words.map((w) => {
      const lk = wordLook(w, size, L.style);
      MEAS.font = lk.f; MEAS.letterSpacing = `${lk.track}px`;
      const width = MEAS.measureText(w.d).width - lk.track;
      MEAS.letterSpacing = '0px';
      return { w, lk, width };
    });
    MEAS.font = `600 ${size}px ${UI}`;
    const sp = MEAS.measureText(' ').width * 1.04;
    const widthOf = (a, b) => items.slice(a, b).reduce((s, it) => s + it.width, 0) + sp * Math.max(0, b - a - 1);
    const total = widthOf(0, items.length);
    let rows = [[0, items.length]];
    if (total > MAXW[L.style] && items.length > 1) {
      let best = 1, bw = 1e9;
      for (let k = 1; k < items.length; k++) { const m = Math.max(widthOf(0, k), widthOf(k, items.length)); if (m < bw) { bw = m; best = k; } }
      rows = [[0, best], [best, items.length]];
      if (V && bw > MAXW[L.style] && items.length > 2) {
        // upright frames: three balanced rows when two are still too wide
        let b3 = 1e9;
        for (let k1 = 1; k1 < items.length - 1; k1++) for (let k2 = k1 + 1; k2 < items.length; k2++) {
          const m = Math.max(widthOf(0, k1), widthOf(k1, k2), widthOf(k2, items.length));
          if (m < b3) { b3 = m; rows = [[0, k1], [k1, k2], [k2, items.length]]; }
        }
      }
    }
    const widest = Math.max(...rows.map(([a, b]) => widthOf(a, b)));
    if (widest > MAXW[L.style] && tries < 7) { size = Math.round(size * 0.94); continue; }
    const rowH = rows.map(([a, b]) => Math.max(size * 1.2, ...items.slice(a, b).map((it) => (it.lk.hero ? it.lk.size * 0.98 : 0))));
    let y = 0;
    rows.forEach(([a, b], r) => {
      if (r > 0) y += rowH[r] * 0.92;
      const rw = widthOf(a, b);
      let x = 0;
      for (let k = a; k < b; k++) { items[k].x = x; items[k].y = y; items[k].row = r; items[k].rw = rw; x += items[k].width + sp; }
    });
    out = { items, rows: rows.length, rowWidths: rows.map(([a, b]) => widthOf(a, b)), height: y, size };
    break;
  }
  LAYOUT.set(key, out);
  return out;
}
// x of an item given the row alignment (0 = left, 0.5 = centre, 1 = right) at anchor ax
const itemX = (it, ax, align) => ax - it.rw * align + it.x;

function sprite(it, extra = {}) { return wordSprite(it.w.d, it.lk.f, { track: it.lk.track, ...it.lk.opt, ...extra }); }

// Per-glyph sprites of a hero word (letters cascade in)
const GLY = new Map();
function heroGlyphs(it) {
  const key = it.lk.f;
  if (GLY.has(key + it.w.d)) return GLY.get(key + it.w.d);
  MEAS.font = it.lk.f;
  const chars = [...it.w.d];
  const gl = chars.map((ch, i) => {
    const x = MEAS.measureText(chars.slice(0, i + 1).join('')).width - MEAS.measureText(ch).width;
    return { ch, x, s: wordSprite(ch, it.lk.f, { ...it.lk.opt, glowBlur: 22 }) };
  });
  GLY.set(key + it.w.d, gl);
  return gl;
}

// Line lifetimes: in = first word (minus lead), exit start, gone.
const LEAD = 0.07;
function lifetimes() {
  const EXIT = { focus: 0.36, sweep: 0.3, stack: 0.4, punch: 0.2, slit: 0.18, stamp: 0.16, drift: 0.42, halo: 0.4, echo: 2.6 };
  const SECTION_END = { hookA: 16.4, hookA2: 16.4, hookB: 31.2, hookB2: 31.5, verse: 90.2, bridge: 98.3, final: 112.4, final2: 112.45, echo: 121.0 };
  LYR.forEach((L, i) => {
    L.tin = L.words[0].t0 - LEAD;
    const next = LYR[i + 1];
    let ex = EXIT[L.style];
    let tExit;
    const nextIn = next ? next.words[0].t0 - LEAD : 1e9;
    if (L.style === 'punch') tExit = Math.max(L.t1 - 0.02, nextIn - 0.16);
    else if (L.style === 'stamp') tExit = Math.max(L.t1 - 0.03, nextIn - 0.02);
    else if (L.style === 'slit') tExit = Math.max(L.t1, nextIn - ex);
    else if (L.style === 'halo' && nextIn - L.t1 < 0.45) { ex = 0.2; tExit = Math.max(L.t1 - 0.12, nextIn - 0.18); L.early = true; }
    else tExit = Math.max(L.t1 + 0.05, Math.min(L.t1 + 1.4, nextIn - ex * 0.85));
    tExit = Math.min(tExit, SECTION_END[L.section] - ex);
    if (L.style === 'echo') tExit = 117.6;
    if (L.section === 'hookB2' && L.text.startsWith('Und fahr')) tExit = 31.12;
    if (L.text.startsWith('Wenn ich will')) tExit = 90.12;
    L.tExit = L.early ? tExit : Math.max(tExit, L.t1 - 0.02);
    L.tGone = L.style === 'echo' ? 123.6 : L.tExit + ex;
    // the last refrain line is gone by the final-drop cut: the orbit shot opens clean
    if (L.section === 'final2' && L.text.startsWith('Und fahr')) { L.tExit = T.fdrop - 0.2; L.tGone = T.fdrop + 0.02; }
    // promo cuts: whatever is still on screen is gone by the card's downbeat
    if (PROMO && L.tin < PROMO.cardIn && L.tGone > PROMO.cardIn - 0.04) {
      L.tGone = PROMO.cardIn - 0.04; L.tExit = Math.min(L.tExit, L.tGone - 0.28);
    }
    L.exitDur = L.tGone - L.tExit;
  });
}

// ---------------------------------------------------------------- the planet world (horizon → orbit)
// Camera keys: [t, apexX, apexY, R (screen px), roll°]. apex = top point of the planet's limb.
// R is interpolated in log space (a dolly), apex linearly, all with a sine ease per segment.
const CAM = [
  [0, 960, 712, 60000, 0], [T.hookB, 960, 640, 42000, 0], [T.bend, 960, 648, 30000, 0], [T.drop, 960, 770, 2300, -1.5],
  [T.wide, 960, 730, 1520, -9], [43.3, 960, 268, 330, 3.5], [T.dive, 960, 262, 318, 4],
  [T.hit, 960, 805, 1900, 2.2], [T.fdrop - 0.001, 960, 795, 1760, -0.4], [T.fdrop, 960, 196, 560, 4], [121.5, 960, 170, 640, -1.5],
  [133.2, 960, 75, 360, 0], [T.dur, 960, 75, 360, 0],
];
// Ring keys: [t, rr (× R), k (minor/major), psi°]
const RING = [
  [0, 1.4, 0.92, -12], [T.drop, 1.4, 0.92, -12], [T.wide, 1.46, 0.8, -10], [43.3, 1.75, 0.3, -14], [T.dive, 1.75, 0.3, -14],
  [T.hit, 1.5, 0.87, -9], [T.fdrop - 0.001, 1.5, 0.87, -9], [T.fdrop, 1.7, 0.32, -12], [121.5, 1.72, 0.28, -8], [133.2, 1.75, 0.2, -3], [T.end, 1.75, 0.0, 0], [T.dur, 1.75, 0.0, 0],
];
function keyed(keys, t, logIdx = -1) {
  if (t <= keys[0][0]) return keys[0].slice(1);
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const a = keys[i - 1], b = keys[i], p = E.inOutSine((t - a[0]) / (b[0] - a[0]));
      return a.slice(1).map((v, j) => (j + 1 === logIdx ? logLerp(v, b[j + 1], p) : lerp(v, b[j + 1], p)));
    }
  }
  return keys[keys.length - 1].slice(1);
}
function planetAt(t) {
  // the hit is a cut (the flash hides it): before it the bridge, after it the orbit framed for the refrain
  const [ax, ay, R, roll] = t >= T.hit || t < T.dive + 2 ? keyed(CAM, t, 3) : keyed(CAM, T.dive, 3);
  const [rr, k, psi] = t >= T.hit || t < T.dive + 2 ? keyed(RING, t) : keyed(RING, T.dive);
  return { cx: ax, cy: ay + R, ax, ay, R, roll: roll * Math.PI / 180, rr, k, psi: psi * Math.PI / 180 };
}
// sun: angle on the limb (0 = top), lift above the limb (× R, negative = still below), strength
function sunAt(t) {
  if (t < T.drop - 0.6) return { a: 0.05, lift: -0.02, s: 0 };
  if (t < T.hit) {
    const rise = ss(T.drop - 0.6, T.drop + 1.8, t);
    const a = lerp(0.06, -0.72, ss(T.wide, 43.3, t));
    return { a, lift: lerp(-0.012, 0.022, rise) + 0.05 * ss(T.wide, 43.3, t), s: rise };
  }
  const set = ss(127.5, 134.0, t);
  if (t < T.fdrop) return { a: lerp(0.07, 0.02, prog(t, T.hit, T.fdrop)), lift: 0.07, s: 1 };
  return { a: lerp(-0.62, -0.48, ss(T.fdrop, 133.2, t)), lift: lerp(0.03, -0.03, set), s: 1 - 0.85 * set };
}
function limbPoint(p, ang, lift = 0) {
  // ang 0 = top of the planet; positive clockwise
  const r = p.R * (1 + lift);
  return [p.cx + Math.sin(ang) * r, p.cy - Math.cos(ang) * r];
}
function withRoll(ctx, p, fn) {
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.rotate(p.roll); ctx.translate(-W / 2, -H / 2);
  fn();
  ctx.restore();
}

function drawPlanet(ctx, t, p, o) {
  const { cx, cy, R } = p;
  const GA = ctx.globalAlpha;
  const sun = sunAt(t);
  const [sx, sy] = limbPoint(p, sun.a);
  const k = kick(t);
  const lit = o.lit * (0.86 + 0.28 * k);
  const A = Math.min(R * 0.16, 170);
  // atmosphere: violet haze outside the limb, strongest near the sun
  let g = ctx.createRadialGradient(cx, cy, R - 4, cx, cy, R + A);
  g.addColorStop(0, rgba(C.lila, 0.42 * o.atmo)); g.addColorStop(0.18, rgba(C.violet, 0.3 * o.atmo));
  g.addColorStop(0.6, rgba(C.violet, 0.08 * o.atmo)); g.addColorStop(1, rgba(C.violet, 0));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R + A, 0, TAU); ctx.fill();
  // body
  const bo = Math.min(R * 1.1, 1500);
  const bg = ctx.createRadialGradient(sx, sy + bo * 0.12, 30, sx, sy + bo * 0.25, bo);
  bg.addColorStop(0, '#1E0B33'); bg.addColorStop(0.25, '#120720'); bg.addColorStop(1, '#07030D');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
  // inner rim light (volume)
  const ig = ctx.createRadialGradient(cx, cy, R - Math.min(R * 0.1, 240), cx, cy, R);
  ig.addColorStop(0, rgba(C.violet, 0)); ig.addColorStop(0.85, rgba(C.lila, 0.12 * lit)); ig.addColorStop(1, rgba(C.lav, 0.32 * lit));
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
  ctx.fillStyle = ig; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.restore();
  // the limb: thin white line, brightest at the sun, with layered glow
  const span = Math.min(Math.PI, Math.asin(Math.min(1, (W * 0.85) / R)) + 0.25);
  const lg = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.min(R * 1.25, W * (o.spread || 0.62)));
  lg.addColorStop(0, rgba(C.white, 1)); lg.addColorStop(0.35, rgba(C.lilac, 0.6)); lg.addColorStop(0.7, rgba(C.lav, 0.22)); lg.addColorStop(1, rgba(C.lav, 0.05));
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = lg;
  const a0 = -Math.PI / 2 - span + sun.a * 0, a1 = -Math.PI / 2 + span;
  const draw = o.draw === undefined ? 1 : o.draw;   // opening: the line draws out from the centre
  const mid = -Math.PI / 2 + sun.a;
  const half = draw >= 1 ? span : Math.min(span, (draw * W * 0.62) / R);
  [[1.6, 0.95], [4.5, 0.32], [14, 0.12], [40, 0.05]].forEach(([w, a]) => {
    ctx.globalAlpha = GA * a * lit; ctx.lineWidth = w;
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.max(a0, mid - half), Math.min(a1, mid + half)); ctx.stroke();
  });
  ctx.restore();
  // sunrise glow stretched along the limb tangent
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(sx, sy); ctx.rotate(sun.a);
  ctx.globalAlpha = GA * 0.5 * lit * (0.35 + 0.65 * sun.s);
  const gw = Math.min(R * 1.4, W * 1.1) * (o.glowW || 1);
  ctx.drawImage(S.glowL, -gw / 2, -110, gw, 220);
  ctx.restore();
  // the sun itself
  if (sun.s > 0.01) {
    const [px, py] = limbPoint(p, sun.a, sun.lift);
    const vis = ss(-0.012, 0.012, sun.lift);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = GA * sun.s * vis * o.sun;
    const r = 240 * (0.9 + 0.2 * k);
    ctx.drawImage(S.glowW, px - r, py - r, r * 2, r * 2);
    ctx.drawImage(S.glowW, px - 26, py - 26, 52, 52);
    ctx.globalAlpha = GA * sun.s * vis * o.sun * 0.85;
    ctx.drawImage(S.flare, px - 1100, py - 45, 2200, 90);
    ctx.restore();
  }
}

// The orbit ring: ellipse around the planet (rr × R, flattened by k, rotated psi); the back half is
// hidden where it passes behind the planet. Comets on it are the "car" driving around the world.
function ringPoint(p, th) {
  const a = p.rr * p.R, b = a * p.k;
  const x = a * Math.cos(th), y = b * Math.sin(th);
  const c = Math.cos(p.psi), s = Math.sin(p.psi);
  return [p.cx + x * c - y * s, p.cy + x * s + y * c];
}
const hidden = (p, th, x, y) => Math.sin(th) < 0 && Math.hypot(x - p.cx, y - p.cy) < p.R * 1.003;
function drawRing(ctx, t, p, alpha, drawOn = 1) {
  alpha *= ctx.globalAlpha;
  if (alpha <= 0.003) return;
  const N = 220, th0 = -Math.PI * 0.62;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const passes = [[1.4, 0.75], [5, 0.16], [16, 0.05]];
  for (const [lw, la] of passes) {
    ctx.lineWidth = lw;
    let prev = null;
    for (let i = 0; i <= N * drawOn; i++) {
      const th = th0 + (i / N) * TAU;
      const [x, y] = ringPoint(p, th);
      const front = Math.sin(th) > 0 ? 1 : 0.55;
      if (prev && !hidden(p, th, x, y) && !prev.h && x > VIS.x0 - 200 && x < VIS.x0 + VIS.w + 200 && y > VIS.y0 - 200 && y < VIS.y0 + VIS.h + 200) {
        ctx.globalAlpha = alpha * la * front;
        ctx.strokeStyle = C.lilac;
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(x, y); ctx.stroke();
      }
      prev = { x, y, h: hidden(p, th, x, y) };
    }
  }
  ctx.restore();
}
function ringPhase(t) {
  // angular position of the comets (rad): steady, faster from the final drop, calmer in the outro
  return 0.42 * t + 0.85 * Math.max(0, t - T.fdrop) - 0.7 * Math.max(0, t - 121.5) - 0.3 * Math.max(0, t - 130);
}
function drawComets(ctx, t, p, alpha, n = 5) {
  alpha *= ctx.globalAlpha;
  if (alpha <= 0.003) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const ph = ringPhase(t);
  for (let c = 0; c < n; c++) {
    const head = ph * (1 + 0.12 * c) + c * (TAU / n) + hash01(c, 9) * 0.6;
    const len = 0.32 + 0.16 * hash01(c, 4);
    const SEG = 16;
    let prev = null;
    for (let s = 0; s <= SEG; s++) {
      const th = head - len * (s / SEG);
      const [x, y] = ringPoint(p, th);
      const h = hidden(p, th, x, y);
      if (prev && !h && !prev.h) {
        const f = 1 - s / SEG;
        ctx.globalAlpha = alpha * f * f * (Math.sin(th) > 0 ? 1 : 0.6);
        ctx.strokeStyle = s < 3 ? C.white : C.lilac;
        ctx.lineWidth = 1 + 3.2 * f;
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(x, y); ctx.stroke();
      }
      prev = { x, y, h };
    }
    const [hx, hy] = ringPoint(p, head);
    if (!hidden(p, head, hx, hy)) {
      ctx.globalAlpha = alpha * (Math.sin(head) > 0 ? 1 : 0.6);
      ctx.drawImage(S.glowW, hx - 34, hy - 34, 68, 68);
    }
  }
  ctx.restore();
}

// Distant lights on the horizon (Hook A, second half): seeded points just below the limb, twinkling.
function drawHorizonLights(ctx, t, p, amt) {
  if (amt <= 0.01) return;
  const GA = ctx.globalAlpha, k = kick(t);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 38; i++) {
    const born = ss(6.6 + 8.6 * hash01(i, 31), 7.6 + 8.6 * hash01(i, 31), t);
    if (born <= 0) continue;
    const x = W / 2 + (hash01(i, 32) - 0.5) * VIS.w * 0.94 * (0.35 + 0.65 * hash01(i, 33));
    const dx = (x - p.cx) / p.R;
    if (Math.abs(dx) >= 0.98) continue;
    const depth = hash01(i, 34) ** 2;
    const y = p.cy - p.R * Math.sqrt(1 - dx * dx) + 3 + 9 * depth;
    const tw = 0.5 + 0.5 * noise1(t * 1.4 + i * 5.7, 13);
    const r = 5 + 10 * depth;
    ctx.globalAlpha = GA * amt * born * tw * (0.45 + 0.5 * depth) * (0.85 + 0.3 * k);
    ctx.drawImage(S.glowL, x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
    ctx.drawImage(S.glowW, x - r * 0.5, y - r * 0.5, r, r);
  }
  ctx.restore();
}

// Light runners on the limb ("fahr' einmal um die Welt"): short streaks racing along the planet's edge.
const RUNNERS = [];
function drawLimbRunners(ctx, t, p, amt) {
  if (amt <= 0.01) return;
  const GA = ctx.globalAlpha, k = kick(t);
  const span = Math.min(Math.PI * 0.9, Math.asin(Math.min(1, (W * 0.62) / p.R)) + 0.1);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const r of RUNNERS) {
    const dt = t - r.t;
    if (dt < 0 || dt > 9) continue;
    const head = -r.dir * span + (r.dir * dt * r.speed) / p.R;
    const tl = r.len / p.R;
    if (r.dir * head - tl > span) continue;
    const rad = p.R * (1 + r.lift), SEG = 14;
    let prev = null;
    for (let s = 0; s <= SEG; s++) {
      const ang = head - r.dir * tl * (s / SEG);
      const x = p.cx + Math.sin(ang) * rad, y = p.cy - Math.cos(ang) * rad;
      if (prev) {
        const f = 1 - s / SEG;
        const al = GA * amt * f * f * r.w * (0.8 + 0.4 * k);
        ctx.strokeStyle = s < 3 ? C.white : C.lilac;
        ctx.globalAlpha = Math.min(1, al); ctx.lineWidth = 1.2 + 3.6 * f;
        ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(x, y); ctx.stroke();
        ctx.globalAlpha = al * 0.16; ctx.lineWidth = 10 + 16 * f;
        ctx.beginPath(); ctx.moveTo(prev[0], prev[1]); ctx.lineTo(x, y); ctx.stroke();
      }
      prev = [x, y];
    }
    const hx = p.cx + Math.sin(head) * rad, hy = p.cy - Math.cos(head) * rad;
    ctx.globalAlpha = Math.min(1, GA * amt * r.w);
    ctx.drawImage(S.glowW, hx - 40, hy - 40, 80, 80);
  }
  ctx.restore();
}

// The horizon answers every sung "Violetta" with a slow bloom.
let VIO = [];
function vbloom(t) {
  let s = 0;
  for (const v of VIO) { const d = t - v; if (d > -0.15 && d < 5) s += d < 0 ? 1 + d / 0.15 : Math.exp(-d / 1.1); }
  return Math.min(1.4, s);
}

// ---------------------------------------------------------------- shared atmosphere
function drawHaze(ctx, t, amt = 1, floor = 1) {
  ctx.fillStyle = C.void; ctx.fillRect(VIS.x0, VIS.y0, VIS.w, VIS.h);
  if (amt <= 0) return;
  // floor glow + slow nebula
  let g = ctx.createRadialGradient(W / 2, H * 1.15, 0, W / 2, H * 1.15, H * 1.25);
  g.addColorStop(0, rgba(C.violet, 0.55 * floor * amt)); g.addColorStop(0.5, rgba(C.aub, 0.35 * floor * amt)); g.addColorStop(1, rgba(C.deep, 0));
  ctx.fillStyle = g; ctx.fillRect(VIS.x0, VIS.y0, VIS.w, VIS.h);
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.34 * amt;
  const sc = 4.2, sz = S.neb.width * sc;
  ctx.translate(W * 0.5 + 90 * noise1(t * 0.03, 3), H * 0.42 + 40 * noise1(t * 0.025, 5));
  ctx.rotate(t * 0.004);
  ctx.drawImage(S.neb, -sz / 2, -sz / 2, sz, sz);
  ctx.restore();
}

// Dust motes in depth: far = small sharp points, near = big soft bokeh discs (depth of field).
function drawDust(ctx, t, amt, { drift = 1, wind = 0 } = {}) {
  if (amt <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const N = 110;
  for (let i = 0; i < N; i++) {
    const z = hash01(i, 21);                       // 0 near .. 1 far
    const sp = (0.006 + 0.02 * (1 - z)) * drift;
    const u = (hash01(i, 22) + wind * t * (0.02 + 0.05 * (1 - z)) + 0.02 * noise1(t * 0.1 + i, 7)) % 1;
    const v = ((hash01(i, 23) - t * sp) % 1 + 1) % 1;
    const x = VIS.x0 + (u + 1) % 1 * (VIS.w + 200) - 100, y = VIS.y0 + v * (VIS.h + 200) - 100;
    const tw = 0.6 + 0.4 * noise1(t * 0.7 + i * 3.1, 11);
    if (z < 0.16) {
      const r = 26 + 60 * (0.16 - z) / 0.16;
      ctx.globalAlpha = amt * 0.16 * tw;
      ctx.drawImage(S.bokeh, x - r, y - r, r * 2, r * 2);
    } else {
      const r = 1.2 + 3.2 * (1 - z);
      ctx.globalAlpha = amt * (0.25 + 0.55 * (1 - z)) * tw;
      ctx.drawImage(S.glowW, x - r * 4, y - r * 4, r * 8, r * 8);
    }
  }
  ctx.restore();
}

// Horizontal light trails (headlights in the night) at three depths; events are seeded constants.
const TRAILS = [];
function buildTrails() {
  const R = mulberry32(431);
  // hero trail on the Hook B downbeat
  TRAILS.push({ t: T.hookB - 0.18, layer: 2, y: 0.8, dir: 1, speed: 5600, len: 2300, hero: true });
  let t = T.hookB + 0.25;
  while (t < T.drop + 0.2) {
    const layer = R() < 0.34 ? 0 : R() < 0.55 ? 1 : 2;
    TRAILS.push({ t, layer, y: [0.615, 0.68, 0.84][layer] + (R() - 0.5) * [0.012, 0.04, 0.1][layer],
      dir: R() < 0.5 ? 1 : -1, speed: [900, 2100, 4200][layer] * (0.8 + 0.4 * R()), len: [380, 820, 1500][layer] * (0.8 + 0.4 * R()) });
    t += 0.24 + R() * 0.46;
  }
  // limb runners: the instrumental and the final refrain
  const R2 = mulberry32(77);
  for (const [a, b] of [[T.drop - 0.1, T.wide + 3.5], [T.hit + 0.6, T.fdrop - 0.4]]) {
    let u = a;
    while (u < b) {
      RUNNERS.push({ t: u, dir: R2() < 0.5 ? 1 : -1, speed: 1600 + 1700 * R2(), len: 420 + 520 * R2(), lift: 0.0015 + 0.006 * R2(), w: 0.85 + 0.45 * R2() });
      u += 0.32 + 0.55 * R2();
    }
  }
  // far cars on the road (verse 2)
  t = T.v2 + 0.4;
  while (t < T.fern) {
    TRAILS.push({ t, layer: 0, y: 0.585 + (R() - 0.5) * 0.01, dir: R() < 0.5 ? 1 : -1, speed: 700 + 500 * R(), len: 300 + 200 * R(), road: true });
    t += 0.9 + R() * 1.2;
  }
}
function drawTrails(ctx, t, amt, { road = false, yShift = 0 } = {}) {
  if (amt <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const tr of TRAILS) {
    if (!!tr.road !== road) continue;
    const dt = t - tr.t;
    if (dt < 0 || dt > (W + tr.len * 2) / tr.speed) continue;
    const head = -tr.len * 0.2 + dt * tr.speed;           // px travelled
    const x = tr.dir > 0 ? head : W - head;
    const y = tr.y * H + yShift;
    const h = tr.hero ? 120 : [30, 50, 88][tr.layer];
    ctx.globalAlpha = amt * (tr.road ? [0.55, 0.75, 0.9][tr.layer] : [0.72, 0.92, 1][tr.layer]);
    ctx.save();
    ctx.translate(x, y); if (tr.dir < 0) ctx.scale(-1, 1);
    ctx.drawImage(S.streak, -tr.len, -h / 2, tr.len, h);
    const hr = tr.hero ? 120 : [22, 30, 46][tr.layer];
    ctx.drawImage(S.glowW, -hr, -hr, hr * 2, hr * 2);
    if (tr.hero) { ctx.globalAlpha *= 0.5; ctx.drawImage(S.flare, -1400, -50, 2800, 100); }
    ctx.restore();
  }
  ctx.restore();
}

// Smoke (verse 1): domain-warped clouds drifting at different depths.
function drawSmoke(ctx, t, amt) {
  if (amt <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  const k = kick(t);
  for (let i = 0; i < 5; i++) {
    const tex = S.smoke[i % S.smoke.length];
    const sc = 3.4 + 0.7 * i, sz = tex.width * sc;
    const dir = i % 2 ? 1 : -1;
    const x = W * (0.12 + 0.2 * i) + dir * (t - 40) * (10 + 4 * i) + 140 * noise1(t * 0.05 + i * 7, 2);
    const y = H * (0.55 + 0.18 * Math.sin(i * 2.1)) - (t - 40) * (3 + i) + 60 * noise1(t * 0.04 + i * 3, 4);
    ctx.globalAlpha = amt * (0.26 + 0.05 * i) * (0.9 + 0.25 * k);
    ctx.save(); ctx.translate(x, y); ctx.rotate(dir * (t - 40) * 0.012 + i * 1.3);
    ctx.drawImage(tex, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
  }
  ctx.restore();
  // light from top-left through the smoke
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = amt * 0.22;
  ctx.translate(W * 0.12, -H * 0.05); ctx.rotate(0.55);
  ctx.drawImage(S.glowL, -1100, -260, 2200, 520);
  ctx.restore();
}

// Night road (verse 2): ground, road edges, a centre line rushing at us, two headlights approaching.
function carZ(t) { return 1.0 + 70 * (1 - prog(t, T.v2 - 0.6, T.fern + 0.55)) ** 1.7; }
function drawRoad(ctx, t, amt) {
  if (amt <= 0.01) return;
  const hy = H * 0.585, vx = W / 2, f = 900, camH = 1.25;
  ctx.save();
  ctx.globalAlpha = amt;
  let g = ctx.createLinearGradient(0, hy, 0, H);
  g.addColorStop(0, rgba(C.aub, 0.55)); g.addColorStop(0.4, rgba(C.deep, 0.5)); g.addColorStop(1, rgba(C.void, 0.2));
  ctx.fillStyle = g; ctx.fillRect(VIS.x0, hy, VIS.w, VIS.y0 + VIS.h - hy);
  ctx.globalCompositeOperation = 'lighter';
  // horizon line
  const hg = ctx.createLinearGradient(0, 0, W, 0);
  hg.addColorStop(0, rgba(C.lav, 0)); hg.addColorStop(0.5, rgba(C.lilac, 0.55)); hg.addColorStop(1, rgba(C.lav, 0));
  ctx.fillStyle = hg; ctx.fillRect(0, hy - 0.8, W, 1.6);
  // road edges
  const edge = (xw) => {
    const z0 = 1.2, z1 = 400;
    const lg = ctx.createLinearGradient(0, hy, 0, H);
    lg.addColorStop(0, rgba(C.lav, 0)); lg.addColorStop(1, rgba(C.lav, 0.32));
    ctx.strokeStyle = lg; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(vx + (f * xw) / z1, hy + (f * camH) / z1); ctx.lineTo(vx + (f * xw) / z0, hy + (f * camH) / z0); ctx.stroke();
  };
  edge(-2.2); edge(2.2);
  // centre dashes
  const speed = 26, period = 5;
  const off = (t * speed) % period;
  for (let k = 0; k < 40; k++) {
    const z0 = 1.3 + k * period - off, z1 = z0 + 1.8;
    if (z0 < 1.3) continue;
    const y0 = hy + (f * camH) / z0, y1 = hy + (f * camH) / z1;
    const w0 = (f * 0.06) / z0, w1 = (f * 0.06) / z1;
    ctx.globalAlpha = amt * 0.4 * Math.exp(-z0 / 60) * ss(1.3, 4, z0);
    ctx.fillStyle = C.lilac;
    ctx.beginPath(); ctx.moveTo(vx - w0, y0); ctx.lineTo(vx + w0, y0); ctx.lineTo(vx + w1, y1); ctx.lineTo(vx - w1, y1); ctx.fill();
  }
  ctx.restore();
}
function drawHeadlights(ctx, t, amt) {
  if (amt <= 0.01 || t > T.v3 + 0.5) return;
  const hy = H * 0.585, vx = W / 2, f = 900;
  const z = carZ(t);
  const pass = prog(t, T.fern + 0.55, T.v3 + 0.3);            // the whip: lights fly out of frame
  const spread = (f * 0.75) / z * (1 + 9 * E.inCubic(pass));
  const r = Math.min(900, 2600 / z) * (1 + 2 * pass);
  const fern = bump(t, T.fern + 0.32, 0.45);                     // "Fernlicht": high beams
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const sgn of [-1, 1]) {
    const x = vx + sgn * spread, y = hy - 6 + 40 * pass;
    ctx.globalAlpha = amt * clamp(0.35 + 0.65 * (1 - z / 70)) * (1 - pass);
    ctx.drawImage(S.glowW, x - r * 0.5, y - r * 0.5, r, r);
    ctx.drawImage(S.glowW, x - 14 - 30 / z, y - 14 - 30 / z, 28 + 60 / z, 28 + 60 / z);
    ctx.globalAlpha = amt * clamp(1 - z / 50) * (0.55 + 0.8 * fern) * (1 - pass);
    const fw = 900 + 2600 * fern + 1800 / z;
    ctx.drawImage(S.flare, x - fw / 2, y - 40, fw, 80);
  }
  // high-beam bloom (lavender, not white)
  ctx.globalAlpha = amt * 0.55 * fern;
  ctx.drawImage(S.glowL, vx - W, hy - H * 0.9, W * 2, H * 1.8);
  ctx.restore();
}

// Corridor of light slats (verse 3, "Keller"/"Bunker"), the camera dollying forward.
function drawCorridor(ctx, t, amt) {
  if (amt <= 0.01) return;
  const vx = W / 2, vy = H * 0.5, f = 760, wall = 1.7, top = 1.05, bot = 1.05, gap = 1.25;
  const s = 2.3 * (t - T.v3) + 0.9 * Math.max(0, t - T.bridge) * 0;   // dolly
  const off = ((s % gap) + gap) % gap;
  const k = kick(t);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // end-of-corridor glow
  ctx.globalAlpha = amt * 0.35;
  ctx.drawImage(S.glowL, vx - 260, vy - 260, 520, 520);
  for (let i = 30; i >= 0; i--) {
    const z = 0.55 + i * gap - off;
    if (z < 0.45) continue;
    const fog = Math.exp(-z / 13) * ss(0.45, 1.4, z);
    const dx = (f * wall) / z, y0 = vy - (f * top) / z, y1 = vy + (f * bot) / z;
    const lw = Math.max(1, 7 / z);
    for (const sg of [-1, 1]) {
      const x = vx + sg * dx;
      if (x < -60 || x > W + 60) continue;
      const lg = ctx.createLinearGradient(0, y0, 0, y1);
      lg.addColorStop(0, rgba(C.lav, 0)); lg.addColorStop(0.2, rgba(C.lilac, 0.9)); lg.addColorStop(0.5, rgba(C.white, 1));
      lg.addColorStop(0.8, rgba(C.lilac, 0.9)); lg.addColorStop(1, rgba(C.lav, 0));
      ctx.strokeStyle = lg;
      ctx.globalAlpha = amt * fog * (0.75 + 0.35 * k);
      ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
      ctx.globalAlpha = amt * fog * 0.12 * (0.75 + 0.35 * k);
      ctx.lineWidth = lw * 7; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
    }
    // floor reflection strip under each slat pair
    ctx.globalAlpha = amt * fog * 0.1;
    ctx.fillStyle = C.lav;
    ctx.fillRect(vx - dx, y1 - 1, dx * 2, Math.max(1, 3 / z));
  }
  ctx.restore();
}

// Bunker doors: two dark slabs with lit edges close step by step on the chant.
function slabGap(t) {
  const steps = [[T.slab, 0.62, 0.9], [90.36, 0.47, 0.14], [90.79, 0.37, 0.14], [91.29, 0.3, 0.14], [91.72, 0.25, 0.14],
    [92.05, 0.42, 0.8], [T.meet + 0.2, 0.58, 2.8]];
  let g = 1.25;
  for (const [t0, v, d] of steps) {
    const p = d > 0.5 ? E.inOutCubic(prog(t, t0, t0 + d)) : E.outExpo(prog(t, t0, t0 + d));
    g = lerp(g, v, p);
  }
  if (t >= T.hit - 0.05) g = lerp(g, 1.5, E.outCubic(prog(t, T.hit - 0.05, T.hit + 0.35)));
  return g;
}
function drawSlabs(ctx, t) {
  if (t < T.slab || t > T.hit + 0.5) return;
  const g = slabGap(t) * H, yT = H / 2 - g / 2, yB = H / 2 + g / 2;
  ctx.save();
  ctx.fillStyle = C.void;
  ctx.fillRect(VIS.x0, VIS.y0 - 10, VIS.w, yT - VIS.y0 + 10); ctx.fillRect(VIS.x0, yB, VIS.w, VIS.y0 + VIS.h - yB + 10);
  // lit edges
  ctx.globalCompositeOperation = 'lighter';
  for (const y of [yT, yB]) {
    const lg = ctx.createLinearGradient(0, 0, W, 0);
    lg.addColorStop(0, rgba(C.lav, 0.05)); lg.addColorStop(0.5, rgba(C.lilac, 0.85)); lg.addColorStop(1, rgba(C.lav, 0.05));
    ctx.fillStyle = lg; ctx.fillRect(0, y - 0.9, W, 1.8);
    ctx.globalAlpha = 0.25; ctx.fillRect(0, y - 6, W, 12); ctx.globalAlpha = 1;
  }
  ctx.restore();
}
// screen shake on each Bunker stamp
function stampShake(t) {
  let a = 0;
  for (const s of [90.36, 90.79, 91.29, 91.72]) if (t >= s) a += 11 * Math.exp(-(t - s) / 0.07) * (t - s < 0.4 ? 1 : 0);
  return [a * noise1(t * 60, 3), a * noise1(t * 60, 8)];
}

// "du und ich": two small lights circling each other, meeting on "nur du und ich", then one light
// that grows into the hit.
function drawTwoLights(ctx, t) {
  if (t < T.egal - 0.4 || t > T.hit + 0.05) return;
  const a = ss(T.egal - 0.4, T.egal + 0.8, t);
  const meet = E.inOutCubic(prog(t, 96.9, T.meet));
  const rx = lerp(V ? 400 : 560, 0, meet), ry = lerp(70, 0, meet);
  const ph = 1.1 * (t - T.egal) + 2.2 * meet * meet;
  const cx = W / 2, cy = H / 2 - 4;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const build = ss(T.meet, T.hit, t);
  for (const k of [0, Math.PI]) {
    const x = cx + rx * Math.cos(ph + k), y = cy + ry * Math.sin(ph + k);
    const r = 70 + 50 * build;
    ctx.globalAlpha = a * (Math.sin(ph + k) > 0 ? 1 : 0.7);
    ctx.drawImage(S.glowW, x - r, y - r, r * 2, r * 2);
    ctx.drawImage(S.glowW, x - 9, y - 9, 18, 18);
  }
  // build: a forming ring around the merged light
  if (build > 0) {
    ctx.globalAlpha = build * 0.9;
    const rr = lerp(20, 380, E.outCubic(build));
    ctx.strokeStyle = C.lilac;
    for (const [lw, al] of [[1.4, 0.8], [6, 0.14]]) {
      ctx.lineWidth = lw; ctx.globalAlpha = build * al;
      ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.24, -0.16, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = build * build;
    const R2 = 120 + 360 * build * build;
    ctx.drawImage(S.glowW, cx - R2, cy - R2, R2 * 2, R2 * 2);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- lyric renderers (one style per section)
const SHADE = 0.55;
function lineAlphaExit(L, t) { return 1 - E.inQuad(prog(t, L.tExit, L.tGone)); }
const wk = (t, w, d) => prog(t, w.t0 - LEAD, w.t0 - LEAD + d);

function drawFocusLine(ctx, L, t) {
  const lay = layoutLine(L);
  const ex = prog(t, L.tExit, L.tGone);
  const ay = FH * (V ? 0.38 : 0.505) - (lay.rows - 1) * lay.size * 0.55 - E.inCubic(ex) * 36;
  for (const it of lay.items) {
    const k = E.outCubic(wk(t, it.w, 0.5));
    if (k <= 0) continue;
    const x = itemX(it, TX, 0.5), y = ay + it.y;
    const a = (1 - E.inQuad(ex));
    if (it.lk.hero) {
      for (const [j, g] of heroGlyphs(it).entries()) {
        const kj = E.outCubic(prog(t, it.w.t0 - LEAD + j * 0.04, it.w.t0 - LEAD + j * 0.04 + 0.55));
        if (kj <= 0) continue;
        drawSprite(ctx, g.s, x + g.x, y + (1 - kj) * 40, { alpha: kj * a });
      }
      continue;
    }
    const blurA = (1 - k) * Math.min(1, k * 3) + ex * 0.8;
    drawSprite(ctx, sprite(it, { blur: 9 }), x, y + (1 - k) * 26, { alpha: blurA * a });
    drawSprite(ctx, sprite(it), x, y + (1 - k) * 26, { alpha: k * k * a * (1 - ex) });
  }
}

function sweepPos(L) {
  // alternate lower-left / upper-right thirds
  if (V) return L.si % 2 === 0 ? { ax: 84, ay: FH * 0.72, align: 0 } : { ax: 930, ay: FH * 0.295, align: 1 };
  return L.si % 2 === 0 ? { ax: 190, ay: H * 0.76, align: 0 } : { ax: W - 190, ay: H * 0.3, align: 1 };
}
function drawSweepLine(ctx, L, t) {
  const lay = layoutLine(L);
  const pos = sweepPos(L);
  const ex = E.inCubic(prog(t, L.tExit, L.tGone));
  const dir = pos.align === 1 ? -1 : 1;
  const ay = pos.ay - (pos.ay > FH / 2 ? lay.height : 0);
  for (const it of lay.items) {
    const k = wk(t, it.w, 0.32);
    if (k <= 0) continue;
    const s = sprite(it);
    const x = itemX(it, pos.ax, pos.align) + dir * ex * 50, y = ay + it.y;
    const rev = E.outCubic(k);
    // reveal: clip grows left → right, a light edge rides the front
    const x0 = x - s.ox, wFull = s.c.width;
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, y - s.oy - 4, wFull * rev, s.c.height + 8); ctx.clip();
    drawSprite(ctx, s, x, y, { alpha: 1 - ex });
    ctx.restore();
    const edge = 1 - ss(0.75, 1, k);
    if (edge > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = edge * (1 - ex);
      const ex0 = x0 + wFull * rev, hh = it.lk.size * 1.25;
      ctx.drawImage(S.glowW, ex0 - 30, y - hh * 0.75, 60, hh);
      ctx.fillStyle = C.white; ctx.fillRect(ex0 - 1, y - it.lk.size * 0.8, 2, it.lk.size * 0.95);
      ctx.restore();
    }
  }
}

function drawStack(ctx, t) {
  const lines = LYR.filter((l) => l.style === 'stack');
  const yC = FH * (V ? 0.6 : 0.62), ax = V ? 84 : 180;
  for (let i = 0; i < lines.length; i++) {
    const L = lines[i];
    if (t < L.tin) continue;
    const lay = layoutLine(L);
    // each newer line pushes this one up by the newer line's height, on a spring
    let push = 0, slots = 0;
    for (let j = i + 1; j < lines.length; j++) {
      const N = lines[j];
      const sp = spring(t - (N.tin - 0.28), { stiffness: 300, damping: 30 });
      if (sp <= 0) break;
      const prevL = layoutLine(lines[j - 1]);
      push += sp * (prevL.height + prevL.size * 1.3);
      slots += sp;
    }
    if (slots >= 2.2) continue;
    const sc = lerp(1, 0.72, clamp(slots));
    const a = slots < 1 ? lerp(1, 0.5, slots) : lerp(0.5, 0, clamp(slots - 1));
    const sectionOut = 1 - E.inQuad(prog(t, T.v2 - 0.35, T.v2 + 0.15));
    const baseY = yC - push - (slots > 0 ? 0 : 0);
    ctx.save();
    ctx.translate(ax, baseY); ctx.scale(sc, sc); ctx.translate(-ax, -baseY);
    for (const it of lay.items) {
      const k = spring(t - (it.w.t0 - LEAD), { stiffness: 320, damping: 24 });
      const kk = clamp(k);
      if (k <= 0) continue;
      const x = itemX(it, ax, 0), y = baseY - lay.height + it.y + (lay.rows === 1 ? 0 : 0) + (1 - k) * 44;
      const al = Math.min(1, (t - (it.w.t0 - LEAD)) / 0.12) * a * sectionOut;
      drawSprite(ctx, sprite(it), x, y + lay.height, { alpha: al, rot: (1 - kk) * 0.05 });
    }
    ctx.restore();
  }
}

function drawPunchLine(ctx, L, t) {
  const lay = layoutLine(L);
  const ex = E.outQuad(prog(t, L.tExit, L.tGone));
  const ay = FH * (L.si % 2 ? (V ? 0.48 : 0.47) : (V ? 0.33 : 0.31)) - (lay.rows - 1) * lay.size * 0.62 - ex * 90;
  const sc0 = 1 - 0.2 * ex;
  ctx.save();
  ctx.translate(TX, ay); ctx.scale(sc0, sc0); ctx.translate(-TX, -ay);
  for (const it of lay.items) {
    const k = wk(t, it.w, 0.3);
    if (k <= 0) continue;
    const e = E.outExpo(k);
    const x = itemX(it, TX, 0.5), y = ay + it.y;
    const a = Math.min(1, k * 2.5) * (1 - ex);
    drawSprite(ctx, sprite(it, { blur: 7 }), x, y, { alpha: (1 - e) * a, scale: 1 + 0.3 * (1 - e) });
    drawSprite(ctx, sprite(it), x, y, { alpha: e * a, scale: 1 + 0.28 * (1 - e) });
  }
  ctx.restore();
}

function drawSlitLine(ctx, L, t) {
  const lay = layoutLine(L);
  const ex = prog(t, L.tExit, L.tGone);
  const ay = FH * (L.si % 2 ? (V ? 0.56 : 0.6) : (V ? 0.38 : 0.4)) - (lay.rows - 1) * lay.size * 0.6 + lay.size * 0.32;
  // type-on: letters appear one by one inside each word's sung span; a light caret leads
  let caret = null;
  for (const it of lay.items) {
    const s = sprite(it);
    const n = [...it.w.d].length;
    const dur = Math.max(0.1, Math.min(0.3, it.w.t1 - it.w.t0));
    const k = prog(t, it.w.t0 - LEAD, it.w.t0 - LEAD + dur);
    if (k <= 0) continue;
    const x = itemX(it, TX, 0.5), y = ay + it.y;
    const shown = Math.ceil(k * n);
    MEAS.font = it.lk.f; MEAS.letterSpacing = `${it.lk.track}px`;
    const wpx = shown >= n ? s.c.width : MEAS.measureText([...it.w.d].slice(0, shown).join('')).width + s.ox;
    MEAS.letterSpacing = '0px';
    const slide = E.inCubic(ex) * 60;
    ctx.save();
    ctx.beginPath(); ctx.rect(x - s.ox + slide, y - s.oy - 4, wpx, s.c.height + 8); ctx.clip();
    drawSprite(ctx, s, x + slide, y, { alpha: 1 - E.inQuad(ex) });
    ctx.restore();
    caret = { x: x - s.ox + wpx + 6 + slide, y, size: it.lk.size };
  }
  if (caret) {
    const blink = t > L.t1 ? 0.5 + 0.5 * Math.cos((t - L.t1) * TAU * 2.2) : 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = blink * (1 - ex);
    ctx.fillStyle = C.lilac; ctx.fillRect(caret.x, caret.y - caret.size * 0.82, 3, caret.size * 1.0);
    ctx.globalAlpha = 0.6 * blink * (1 - ex);
    ctx.drawImage(S.glowL, caret.x - 40, caret.y - caret.size * 0.9, 83, caret.size * 1.2);
    ctx.restore();
  }
}

function drawStampLine(ctx, L, t) {
  const lay = layoutLine(L);
  const ex = prog(t, L.tExit, L.tGone);
  const ay = V ? FH / 2 - 33 - (lay.rows - 1) * lay.size * 0.5 : H / 2 - 30;
  for (const it of lay.items) {
    const k = prog(t, it.w.t0 - LEAD, it.w.t0 - LEAD + 0.13);
    if (k <= 0) continue;
    const e = E.outExpo(k);
    const x = itemX(it, TX, 0.5), y = ay + it.y - E.inQuad(ex) * 70;
    const a = Math.min(1, k * 3) * (1 - ex);
    drawSprite(ctx, sprite(it, { fill: C.white, glow: 'rgba(185,160,242,0.7)', glowBlur: 24 }), x, y, { alpha: a, scale: 1 + 0.75 * (1 - e) });
  }
}

const DRIFT_Y = V ? [84, -60, 112] : [70, -46, 92];
function drawDriftLine(ctx, L, t) {
  const lay = layoutLine(L);
  const ex = prog(t, L.tExit, L.tGone);
  const di = L.si;
  const ay = FH / 2 + lay.size * 0.36 - (lay.rows - 1) * lay.size * 0.62 + DRIFT_Y[di % 3];
  for (const it of lay.items) {
    const k = E.outCubic(wk(t, it.w, 0.6));
    if (k <= 0) continue;
    const x = itemX(it, TX, 0.5), y = ay + it.y + (1 - k) * 16 - E.inQuad(ex) * 22;
    drawSprite(ctx, sprite(it), x, y, { alpha: k * (1 - E.inQuad(ex)) });
  }
}

function drawHaloLine(ctx, L, t) {
  const lay = layoutLine(L);
  const ex = prog(t, L.tExit, L.tGone);
  // leaving lines sink toward the planet while the next one opens above
  const ay = FH * (V ? 0.34 : 0.4) - (lay.rows - 1) * lay.size * 0.7 + E.outCubic(ex) * 44;
  for (const it of lay.items) {
    const k = wk(t, it.w, 0.5);
    if (k <= 0) continue;
    const x = itemX(it, TX, 0.5), y = ay + it.y;
    const a = 1 - E.inQuad(ex);
    // bloom: a lavender glow flashes on the word as it is sung and settles
    const bloom = Math.exp(-(((t - it.w.t0) / 0.28) ** 2)) * 0.9;
    drawSprite(ctx, sprite(it, { blur: 14, fill: C.lav, shade: 0 }), x, y, { alpha: (bloom + 0.15 * (1 - k) + ex * 0.5) * a, scale: 1.03 });
    drawSprite(ctx, sprite(it), x, y, { alpha: E.outCubic(Math.min(1, k * 1.8)) * a * (1 - ex * 0.6), scale: lerp(0.94, 1, E.outCubic(k)) });
  }
}

// Echo times: the sung echo after the last line, measured from the vocal stem (repeats of the line's end)
const ECHO = [115.11, 115.39, 115.58, 115.84, 116.06, 116.31, 116.51, 116.76, 116.98, 117.23, 117.93, 118.38, 118.61, 118.83, 119.62, 120.06, 120.54, 121.0];
function drawEchoLine(ctx, L, t) {
  const lay = layoutLine(L);
  const ex = E.inOutCubic(prog(t, L.tExit, L.tExit + 2.6));
  const ay = FH * (V ? 0.4 : 0.47) - (lay.rows - 1) * lay.size * 0.6;
  const cx = TX, cy = ay + lay.height / 2 - lay.size * 0.35;
  const drawAll = (alpha, scale, dy, blur = 0) => {
    ctx.save();
    ctx.translate(cx, cy + dy); ctx.scale(scale, scale); ctx.translate(-cx, -cy);
    for (const it of lay.items) {
      const k = wk(t, it.w, 0.32);
      if (k <= 0) continue;
      const e = E.outExpo(k);
      const x = itemX(it, TX, 0.5), y = ay + it.y;
      drawSprite(ctx, sprite(it, blur ? { blur } : {}), x, y, { alpha: alpha * Math.min(1, k * 2.5), scale: 1 + 0.2 * (1 - e) });
    }
    ctx.restore();
  };
  // ghosts trail the words as they are sung (the vocal doubles into its echo): soft, larger, behind
  for (let g = 2; g >= 1; g--) {
    const lag = 0.23 * g;
    const vis = ss(L.t0 + lag - 0.1, L.t0 + lag + 0.25, t) * (1 - ss(L.t1 + 0.3, L.t1 + 1.0, t));
    if (vis > 0.01) drawAll(vis * (0.2 - 0.05 * g), 1 + 0.06 * g, 0, 5 + g * 4);
  }
  // after the line: each sung echo repeat sends a soft ripple of the line outwards
  for (const e of ECHO) {
    const d = t - e;
    if (d < 0 || d > 1.6) continue;
    const p = d / 1.6;
    drawAll(0.18 * (1 - p) ** 2 * (0.6 + 0.4 * vocal(e)) * (1 - ex) ** 2, lerp(1.0, 1.18, E.outCubic(p)), 0, 6 + 10 * p);
  }
  drawAll(1 - ex, lerp(1, 0.72, ex), -ex * 120, 0);
}

function drawLyrics(ctx, t) {
  let stackDone = false;
  for (const L of LYR) {
    if (L.style === 'stack') {
      if (!stackDone && t > 45 && t < T.v2 + 0.3) { drawStack(ctx, t); }
      stackDone = true;
      continue;
    }
    if (t < L.tin || t > L.tGone) continue;
    if (PROMO && L.tin >= PROMO.cardIn - 0.3) continue;   // promo cuts: no new line under the card
    switch (L.style) {
      case 'focus': drawFocusLine(ctx, L, t); break;
      case 'sweep': drawSweepLine(ctx, L, t); break;
      case 'punch': drawPunchLine(ctx, L, t); break;
      case 'slit': drawSlitLine(ctx, L, t); break;
      case 'stamp': drawStampLine(ctx, L, t); break;
      case 'drift': drawDriftLine(ctx, L, t); break;
      case 'halo': drawHaloLine(ctx, L, t); break;
      case 'echo': drawEchoLine(ctx, L, t); break;
    }
  }
}

// ---------------------------------------------------------------- end card
function drawEndCard(ctx, t) {
  if (t < T.end - 1.5) return;
  const fadeIn = E.inOutSine(prog(t, 136.4, 140.2));
  const sub = E.inOutSine(prog(t, 139.4, 141.6));
  const out = 1 - E.inOutSine(prog(t, 143.7, 146.25));
  const pulse = 1 + 0.35 * Math.exp(-(((t - T.lastHit) / 0.5) ** 2));
  const cx = W / 2, yX = 435;
  ctx.save();
  // soft violet light behind the names
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5 * fadeIn * out * pulse;
  ctx.drawImage(S.glowV, cx - 900, yX - 520, 1800, 1040);
  ctx.globalCompositeOperation = 'source-over';
  // hairlines either side of the ×: the orbit ring collapsed into a line, then into two
  const col = E.inOutCubic(prog(t, T.end - 0.4, 138.6));
  const full = 1.75 * 360;
  const inner = lerp(0, 74, col), outer = lerp(full, 230, col);
  const lineA = ss(T.end - 1.5, T.end, t) * out;
  if (lineA > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const sg of [-1, 1]) {
      const x0 = cx + sg * inner, x1 = cx + sg * outer;
      const lg = ctx.createLinearGradient(x0, 0, x1, 0);
      lg.addColorStop(0, rgba(C.white, 0.95)); lg.addColorStop(1, rgba(C.lav, 0));
      ctx.fillStyle = lg; ctx.globalAlpha = lineA;
      ctx.fillRect(Math.min(x0, x1), yX - 0.75, Math.abs(x1 - x0), 1.5);
      ctx.globalAlpha = lineA * 0.25; ctx.fillRect(Math.min(x0, x1), yX - 4, Math.abs(x1 - x0), 8);
    }
    ctx.restore();
  }
  // names: same face, size, colour and timing (equal billing), racking into focus
  const size = 118, track = lerp(0.3, 0.16, E.outCubic(fadeIn)) * size;
  const f = `500 ${size}px CormorantLN`;
  const nameOpt = { fill: C.white, glow: 'rgba(160,110,240,0.55)', glowBlur: 30, shade: 0 };
  const names = [['OLE431', 338], ['JASON REMIX', 603]];
  for (const [n, y] of names) {
    const tr = Math.round(track);
    const sh = wordSprite(n, f, { ...nameOpt, track: tr });
    const sb = wordSprite(n, f, { ...nameOpt, track: tr, blur: 10 });
    const x = cx - sh.adv / 2;
    const yy = y + (1 - fadeIn) * 14;
    drawSprite(ctx, sb, x, yy, { alpha: (1 - fadeIn) * Math.min(1, fadeIn * 4) * out });
    drawSprite(ctx, sh, x, yy, { alpha: fadeIn * fadeIn * out });
  }
  // ×
  const xs = wordSprite('×', `italic 400 96px ${DISP}`, { fill: C.lilac, glow: 'rgba(185,160,242,0.8)', glowBlur: 24, shade: 0 });
  drawSprite(ctx, xs, cx - xs.adv / 2, yX + 30, { alpha: fadeIn * out, scale: lerp(0.6, 1, E.outCubic(fadeIn)) });
  // (ZAEVEN) — part of artist 2's name, set as its subtitle
  const zt = Math.round(42 * 0.34);
  const z = wordSprite('(ZAEVEN)', `500 42px ${UI}`, { fill: '#E9E1FF', glow: 'rgba(185,160,242,0.45)', glowBlur: 16, track: zt, shade: 0 });
  drawSprite(ctx, z, cx - z.adv / 2, 676 + (1 - fadeIn) * 10, { alpha: fadeIn * 0.92 * out });
  // OFFICIAL LYRIC MUSIC VIDEO
  const ot = Math.round(28 * 0.46);
  const o = wordSprite('OFFICIAL LYRIC MUSIC VIDEO', `500 28px ${UI}`, { fill: C.lav, glow: 'rgba(185,160,242,0.35)', glowBlur: 12, track: ot, shade: 0 });
  ctx.save();
  ctx.globalAlpha = sub * out * 0.55;
  ctx.fillStyle = C.lav; ctx.fillRect(cx - 28, 768, 56, 1);
  ctx.restore();
  drawSprite(ctx, o, cx - o.adv / 2, 822 + (1 - sub) * 8, { alpha: sub * 0.9 * out });
  ctx.restore();
}

// ---------------------------------------------------------------- the frame
function orbitWorld(ctx, t, p, { lit = 1, atmo = 1, sun = 1, ring = 1, comets = 1, draw = 1, spread, glowW, lights = 0, runners = 0 } = {}) {
  withRoll(ctx, p, () => {
    drawPlanet(ctx, t, p, { lit, atmo, sun, draw, spread, glowW });
    drawHorizonLights(ctx, t, p, lights);
    drawLimbRunners(ctx, t, p, runners);
    drawRing(ctx, t, p, ring, 1);
    drawComets(ctx, t, p, comets);
  });
}

function draw(ctx, u, tau) {
  const t = tau + OFF;            // song time
  const sh = stampShake(t);
  ctx.save();
  if (V) { ctx.fillStyle = C.void; ctx.fillRect(0, 0, FW, FH); }
  ctx.translate(sh[0], sh[1]);
  const pulseAmt = ss(T.drop - 0.1, T.drop + 0.3, t) * (1 - ss(T.dive - 0.5, T.dive, t)) + ss(T.hit, T.hit + 0.4, t) * (1 - ss(121, 124, t));
  if (pulseAmt > 0) {
    const zp = 1 + 0.016 * pulseAmt * kick(t);
    ctx.translate(FW / 2, FH / 2); ctx.scale(zp, zp); ctx.translate(-FW / 2, -FH / 2);
  }
  // the world on its stage (upright: scaled about the centre)
  ctx.save();
  if (V) { ctx.translate(FW / 2, FH / 2); ctx.scale(SC, SC); ctx.translate(-W / 2, -H / 2); }

  // ---- background worlds
  if (t < T.verse + 0.8) {
    // haze + horizon/planet (Hook A, Hook B, the bend, the instrumental, the dive)
    const open = E.outCubic(prog(t, 0.1, 2.6));
    drawHaze(ctx, t, ss(0, 2.5, t) * (1 - 0.6 * ss(T.drop - 0.5, T.drop + 2, t)), 1);
    const p = planetAt(t);
    // the dive: zoom into the sunlit rim; the atmosphere turns to haze
    const dv = prog(t, T.dive, T.verse);
    const ringA = ss(T.ring - 0.3, T.ring + 2.2, t) * (1 - clamp(2 * dv));
    const cometA = ss(T.ring + 1.0, T.ring + 3.5, t) * 0.95 * (1 - clamp(2 * dv));
    const vb = vbloom(t) * (t < T.hookB ? 0.5 : 0.32);
    const burst = t >= T.drop ? Math.exp(-(t - T.drop) / 0.4) : 0;
    let lit = open * (t < T.hookB ? 0.8 : 1) * (1 + 0.25 * ss(T.drop - 0.2, T.drop + 0.6, t)) * (1 + vb + 0.7 * burst);
    const lights = ss(6.4, 9, t) * (1 - ss(T.bend, T.drop - 0.3, t));
    const runners = ss(T.drop - 0.2, T.drop + 0.6, t) * (1 - ss(T.wide + 1.5, T.wide + 3.8, t));
    ctx.save();
    if (dv > 0) {
      const sun = sunAt(t);
      const pr = planetAt(t);
      const [zx0, zy0] = limbPoint(pr, sun.a, 0.01);
      // the zoom point in screen space (after roll)
      const cr = Math.cos(pr.roll), sr = Math.sin(pr.roll);
      const zx = W / 2 + (zx0 - W / 2) * cr - (zy0 - H / 2) * sr, zy = H / 2 + (zx0 - W / 2) * sr + (zy0 - H / 2) * cr;
      const z = logLerp(1, 36, E.inCubic(dv));
      const tx = lerp(zx, W / 2, E.inOutSine(dv)), ty = lerp(zy, H / 2, E.inOutSine(dv));
      ctx.translate(tx, ty); ctx.scale(z, z); ctx.translate(-zx, -zy);
    }
    const worldA = 1 - ss(T.verse - 0.55, T.verse + 0.2, t);
    ctx.globalAlpha = worldA;
    orbitWorld(ctx, t, p, { lit, atmo: open, sun: 1 + 0.8 * burst, ring: ringA, comets: cometA, draw: open, glowW: 1 + 0.6 * vb + 0.8 * burst, lights, runners });
    ctx.restore();
    ctx.globalAlpha = 1;
    drawTrails(ctx, t, 1, {});
    drawDust(ctx, t, (0.5 + 0.5 * ss(T.drop - 1, T.drop + 1, t)) * ss(0.5, 3, t) * worldA, { drift: 1 });
    // dive haze
    const haze = bump(t, T.verse - 0.35, 1.25) * 0.82;
    if (haze > 0.01) {
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = haze;
      ctx.drawImage(S.glowV, -W * 0.6, -H * 0.9, W * 2.2, H * 2.8); ctx.restore();
    }
  }
  if (t >= T.verse - 1.4 && t < T.v3 + 0.6) {
    // verse 1 smoke → verse 2 night road
    if (t >= T.verse + 0.8) drawHaze(ctx, t, 0.7, 0.7);
    const smokeA = ss(T.verse - 1.4, T.verse + 0.4, t) * lerp(1, 0.3, ss(T.v2 - 1.0, T.v2 + 1.2, t)) * (1 - ss(T.fern, T.v3, t));
    const roadA = ss(T.v2 - 0.8, T.v2 + 1.6, t) * (1 - ss(T.v3 - 0.05, T.v3 + 0.25, t));
    drawSmoke(ctx, t, smokeA);
    drawRoad(ctx, t, roadA);
    drawTrails(ctx, t, roadA, { road: true });
    drawHeadlights(ctx, t, ss(T.v2 - 0.2, T.v2 + 2.4, t));
    drawDust(ctx, t, 0.5 * smokeA + 0.25 * roadA, { drift: 0.6, wind: 0.3 });
  }
  if (t >= T.v3 - 0.05 && t < T.hit + 0.1) {
    // verse 3 corridor → bunker → du und ich → build
    if (t >= T.v3 + 0.6) drawHaze(ctx, t, 0.45, 0.4);
    const corA = ss(T.v3 - 0.05, T.v3 + 0.5, t) * (1 - 0.55 * ss(T.slab, T.bridge + 0.3, t)) * (1 - 0.8 * ss(91.9, 93.2, t));
    drawCorridor(ctx, t, corA);
    drawDust(ctx, t, 0.25, { drift: 0.4 });
    drawTwoLights(ctx, t);
    drawSlabs(ctx, t);
  }
  if (t >= T.hit) {
    // final refrain, final drop, outro, into the end card
    drawHaze(ctx, t, 1 - 0.8 * ss(133, 137, t), 1);
    const p = planetAt(t);
    const push = 1 + 0.06 * E.outExpo(prog(t, T.fdrop, T.fdrop + 0.6)) * (1 - E.inOutSine(prog(t, 116, 124)));
    const vb = vbloom(t) * 0.3;
    const fade = 1 - ss(134.2, 136.6, t);
    ctx.save();
    ctx.translate(W / 2, H * 0.55); ctx.scale(push, push); ctx.translate(-W / 2, -H * 0.55);
    ctx.globalAlpha = fade;
    const ringLine = ss(133.5, T.end, t);   // the ring flattens to a line and stays for the card
    orbitWorld(ctx, t, p, { lit: (1 + 0.25 * ss(T.fdrop - 0.1, T.fdrop + 0.4, t)) * (1 + vb), atmo: 1, sun: 1, glowW: 1 + 0.5 * vb,
      ring: 1 - ringLine, comets: (1 - ss(130, 134, t)) * (1 + 0.4 * ss(T.fdrop, T.fdrop + 1, t)),
      runners: ss(T.hit + 0.5, T.hit + 1.2, t) * (1 - ss(T.fdrop - 0.6, T.fdrop - 0.05, t)) });
    ctx.restore();
    ctx.globalAlpha = 1;
    drawDust(ctx, t, 0.9 * (1 - 0.7 * ss(130, 137, t)), { drift: 1 });
  }

  ctx.restore();

  // ---- type
  drawLyrics(ctx, t);
  drawEndCard(ctx, t);

  // ---- the one flash: the hit into the final refrain
  const fl = t < T.hit ? E.inExpo(prog(t, T.hit - 0.32, T.hit - 0.02)) : Math.exp(-(t - T.hit) / 0.22);
  if (fl > 0.01 && t > T.hit - 0.4 && t < T.hit + 1.5) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, fl) * 0.9;
    ctx.drawImage(S.glowW, FW / 2 - W * 1.2, FH / 2 - W * 1.2, W * 2.4, W * 2.4);
    ctx.fillStyle = rgba(C.lilac, 0.55 * Math.min(1, fl));
    ctx.fillRect(0, 0, FW, FH);
    ctx.restore();
  }
  ctx.restore();
  // ---- promo cuts: title, card
  drawPromo(ctx, tau, t);
}

// ---------------------------------------------------------------- promo cuts (film.json "version": preview | outnow)
// Opening: artists + title for the first seconds (out now: with OUT NOW, held until the card). The card lands on
// a downbeat ("cardIn", song time): the world dims and keeps moving, title, both artists with equal billing, the call.
const TITLE = 'Violetta 2', ART1 = 'OLE431', ART2 = 'JASON REMIX', ART2SUB = '(ZAEVEN)';
const LINK = V ? 'LINK IN BIO' : 'LINK IN DER BESCHREIBUNG';
const fUI = (w) => (sz) => `${w} ${sz}px ${UI}`;
const fTitle = (sz) => `italic 500 ${sz}px CormorantLNi`;
const fName = (sz) => `500 ${sz}px CormorantLN`;
const TITLE_OPT = { grad: ['#FFFFFF', C.lilac, C.lav], glow: 'rgba(185,160,242,0.75)', glowBlur: 26 };
const NAME_OPT = { fill: C.white, glow: 'rgba(160,110,240,0.55)', glowBlur: 22 };
// a text sprite, shrunk until it fits maxW; trackEm in em
function tsp(str, face, size, opt = {}, trackEm = 0, maxW = 1e9, blur = 0) {
  let sz = size, s;
  for (let i = 0; i < 12; i++) {
    s = wordSprite(str, face(sz), { shade: 0, ...opt, track: Math.round(sz * trackEm), blur });
    if (s.adv <= maxW) break;
    sz = Math.round(sz * 0.95);
  }
  return s;
}
// rack focus in: blurred → sharp, a small rise (k 0..1)
function rack(ctx, str, face, size, opt, trackEm, maxW, cx, y, k, alpha = 1, scale = 1) {
  if (k <= 0 || alpha <= 0) return;
  const sh = tsp(str, face, size, opt, trackEm, maxW);
  const sb = tsp(str, face, size, opt, trackEm, maxW, 9);
  const x = cx - sh.adv / 2, yy = y + (1 - k) * 16;
  drawSprite(ctx, sb, x, yy, { alpha: alpha * (1 - k) * Math.min(1, k * 4), scale });
  drawSprite(ctx, sh, x, yy, { alpha: alpha * k * k, scale });
}
function drawPromo(ctx, tau, t) {
  if (!PROMO) return;
  const out = PROMO.kind === 'outnow';
  const c = PROMO.cardIn;
  const cx = TX;
  const mw = V ? 820 : 1500;
  ctx.save();
  // ---- opening title
  const la = (out ? 1 - ss(c - 0.45, c - 0.05, t) : 1 - ss(3.7, 4.5, tau));
  if (la > 0.01) {
    const k = E.outCubic(prog(tau, -0.35, 0.7));
    const y0 = V ? 306 : 92;
    let y = y0;
    if (out) {
      rack(ctx, 'OUT NOW', fUI(600), V ? 36 : 28, { fill: C.lilac, glow: 'rgba(185,160,242,0.7)', glowBlur: 16 }, 0.32, mw, cx, y, k, la);
      y += V ? 76 : 62;
    }
    rack(ctx, TITLE, fTitle, V ? 74 : 58, TITLE_OPT, 0, mw, cx, y, E.outCubic(prog(tau, -0.3, 0.8)), la);
    y += V ? 50 : 42;
    rack(ctx, `${ART1} × ${ART2} ${ART2SUB}`, fUI(500), V ? 27 : 22, { fill: '#E9E1FF', glow: 'rgba(185,160,242,0.4)', glowBlur: 12 }, 0.16, mw, cx, y, E.outCubic(prog(tau, -0.2, 0.95)), la * 0.92);
  }
  // ---- the card
  const a0 = prog(t, c - 0.12, c + 0.55);
  if (a0 > 0) {
    const life = t - c;
    const dim = E.outCubic(a0);
    ctx.globalAlpha = 0.62 * dim; ctx.fillStyle = C.void; ctx.fillRect(0, 0, FW, FH);
    ctx.globalAlpha = 1;
    // slow push on the whole card
    const push = 1 + 0.02 * E.inOutSine(clamp(life / 4));
    const cy0 = V ? FH * 0.48 : FH * 0.5;
    ctx.translate(cx, cy0); ctx.scale(push, push); ctx.translate(-cx, -cy0);
    // violet light behind the block
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.5 * dim * (1 + 0.6 * Math.exp(-Math.max(0, life) / 0.35));
    const gw = V ? 1300 : 1900, gh = V ? 1500 : 1000;
    ctx.drawImage(S.glowV, cx - gw / 2, cy0 - gh / 2, gw, gh);
    ctx.restore();
    const K = (d) => E.outCubic(prog(t, c + d - 0.08, c + d + 0.62));
    // layout per format/kind: [y of OUT NOW, title, hairline, names..., call]
    const L = V
      ? (out ? { now: 566, title: 752, tSize: 150, hair: 812, n1: 912, x: 976, n2: 1062, sub: 1112, cta: 1262, ctaS: 1312, link: 1356 }
             : { title: 700, tSize: 176, hair: 770, n1: 880, x: 946, n2: 1032, sub: 1082, cta: 1252, ctaS: 1304, link: 1348 })
      : (out ? { now: 300, title: 468, tSize: 128, hair: 520, n: 616, sub: 660, cta: 800, link: 850 }
             : { title: 420, tSize: 150, hair: 478, n: 584, sub: 628, cta: 774, link: 824 });
    // OUT NOW: stamped on the downbeat
    if (out) {
      const k = prog(t, c - 0.06, c + 0.1);
      if (k > 0) {
        const e = E.outExpo(k);
        const s = tsp('OUT NOW', fUI(600), V ? 118 : 104, { fill: C.white, glow: 'rgba(185,160,242,0.8)', glowBlur: 28 }, 0.14, mw);
        drawSprite(ctx, s, cx - s.adv / 2, L.now, { alpha: Math.min(1, k * 3), scale: 1 + 0.55 * (1 - e) });
      }
    }
    const d0 = out ? 0.28 : 0;
    // title
    rack(ctx, TITLE, fTitle, L.tSize, TITLE_OPT, 0, mw, cx, L.title, K(d0), 1, lerp(1.06, 1, K(d0)));
    // hairline
    const hk = K(d0 + 0.16);
    if (hk > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const hw = (V ? 120 : 150) * hk;
      const lg = ctx.createLinearGradient(cx - hw, 0, cx + hw, 0);
      lg.addColorStop(0, rgba(C.lav, 0)); lg.addColorStop(0.5, rgba(C.white, 0.9)); lg.addColorStop(1, rgba(C.lav, 0));
      ctx.fillStyle = lg; ctx.fillRect(cx - hw, L.hair - 0.75, hw * 2, 1.5);
      ctx.restore();
    }
    // names: same face, size, colour and timing (equal billing)
    const kn = K(d0 + 0.3);
    const xo = { fill: C.lilac, glow: 'rgba(185,160,242,0.8)', glowBlur: 20 };
    const zo = { fill: '#E9E1FF', glow: 'rgba(185,160,242,0.45)', glowBlur: 14 };
    if (V) {
      rack(ctx, ART1, fName, 70, NAME_OPT, 0.16, mw, cx, L.n1, kn);
      rack(ctx, '×', (sz) => `italic 400 ${sz}px ${DISP}`, 76, xo, 0, mw, cx, L.x + 6, kn);
      rack(ctx, ART2, fName, 70, NAME_OPT, 0.16, mw, cx, L.n2, kn);
      rack(ctx, ART2SUB, fUI(500), 30, zo, 0.34, mw, cx, L.sub, kn, 0.92);
    } else {
      const ns = 56, tr = 0.16;
      const s1 = tsp(ART1, fName, ns, NAME_OPT, tr), s2 = tsp(ART2, fName, ns, NAME_OPT, tr);
      const sx = tsp('×', (sz) => `italic 400 ${sz}px ${DISP}`, 66, xo);
      const gap = 34, total = s1.adv + gap + sx.adv + gap + s2.adv;
      const x1 = cx - total / 2, xx = x1 + s1.adv + gap, x2 = xx + sx.adv + gap;
      rack(ctx, ART1, fName, ns, NAME_OPT, tr, mw, x1 + s1.adv / 2, L.n, kn);
      rack(ctx, '×', (sz) => `italic 400 ${sz}px ${DISP}`, 66, xo, 0, mw, xx + sx.adv / 2, L.n - 2, kn);
      rack(ctx, ART2, fName, ns, NAME_OPT, tr, mw, x2 + s2.adv / 2, L.n, kn);
      rack(ctx, ART2SUB, fUI(500), 24, zo, 0.34, mw, x2 + s2.adv / 2, L.sub, kn, 0.92);
    }
    // the call
    const kc = K(d0 + 0.62);
    const callO = { fill: C.white, glow: 'rgba(185,160,242,0.55)', glowBlur: 16 };
    const smallO = { fill: C.lav, glow: 'rgba(185,160,242,0.35)', glowBlur: 10 };
    if (out) {
      if (V) {
        rack(ctx, 'JETZT AUF SPOTIFY', fUI(600), 46, callO, 0.16, mw, cx, L.cta, kc);
        rack(ctx, '& ALLEN PLATTFORMEN', fUI(500), 29, smallO, 0.26, mw, cx, L.ctaS + 4, kc, 0.95);
        rack(ctx, LINK, fUI(500), 29, { ...smallO, fill: C.lilac }, 0.26, mw, cx, L.link + 12, K(d0 + 0.8), 0.95);
      } else {
        rack(ctx, 'JETZT AUF SPOTIFY & ALLEN PLATTFORMEN', fUI(600), 38, callO, 0.14, mw, cx, L.cta, kc);
        rack(ctx, LINK, fUI(500), 25, smallO, 0.3, mw, cx, L.link, K(d0 + 0.8), 0.95);
      }
    } else if (V) {
      rack(ctx, 'JETZT ÜBERALL', fUI(600), 50, callO, 0.2, mw, cx, L.cta, kc);
      rack(ctx, 'AUF SPOTIFY & ALLEN PLATTFORMEN', fUI(500), 28, smallO, 0.2, mw, cx, L.ctaS + 4, kc, 0.95);
      rack(ctx, LINK, fUI(500), 28, { ...smallO, fill: C.lilac }, 0.26, mw, cx, L.link + 12, K(d0 + 0.8), 0.95);
    } else {
      rack(ctx, 'JETZT ÜBERALL', fUI(600), 42, callO, 0.2, mw, cx, L.cta, kc);
      rack(ctx, `AUF SPOTIFY & ALLEN PLATTFORMEN · ${LINK}`, fUI(500), 24, smallO, 0.24, mw, cx, L.link, K(d0 + 0.8), 0.95);
    }
  }
  ctx.restore();
}

// After the motion-blur accumulation: vignette, grain (dither against banding), final fade to black.
function post(ctx, u, tau) {
  const t = tau + OFF;
  ctx.drawImage(S.vig, 0, 0);
  const f = Math.floor(tau * FPS);
  const tile = S.grain[f % S.grain.length];
  const ox = Math.floor(hash01(f, 5) * 256), oy = Math.floor(hash01(f, 6) * 256);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 1;
  for (let y = -oy; y < FH; y += 256) for (let x = -ox; x < FW; x += 256) ctx.drawImage(tile, x, y);
  ctx.restore();
  // opening from black and the last frames to black (promo cuts: open on the image, close to black)
  const dur = window.DURATION;
  const black = PROMO ? ss(dur - 0.5, dur - 0.08, tau) : Math.max(1 - ss(0, 0.5, t), ss(146.2, 146.45, t));
  if (black > 0) { ctx.globalAlpha = black; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, FW, FH); ctx.globalAlpha = 1; }
}

M.film({
  fonts: [`600 100px ${UI}`, `300 100px ${UI}`, `500 40px ${UI}`, `italic 500 100px ${DISP}`, `italic 400 100px ${DISP}`, `500 100px ${DISP}`],
  hits: HITS,
  samples: (tau) => { const t = tau + OFF; return (t > T.dive - 0.2 && t < T.verse + 0.3) || (t > T.fern && t < T.v3 + 0.6) || (t > T.hit - 0.4 && t < T.hit + 0.8) || (t > 90.2 && t < 92) ? 10 : 6; },
  async init() {
    const [lyr, env] = await Promise.all([fetch('lyrics.json').then((r) => r.json()), fetch('audio/env.json').then((r) => r.json())]);
    ENV = env;
    // end-card names: the display face with lining figures (OLE431, not old-style 4-3-1)
    const ln = new FontFace('CormorantLN', await fetch('fonts/display-500-normal.woff2').then((r) => r.arrayBuffer()), { weight: '500', featureSettings: '"lnum" 1' });
    await ln.load(); document.fonts.add(ln);
    // promo cuts: the title "Violetta 2" in the hero italic, also with lining figures
    const lni = new FontFace('CormorantLNi', await fetch('fonts/display-500-italic.woff2').then((r) => r.arrayBuffer()), { style: 'italic', weight: '500', featureSettings: '"lnum" 1' });
    await lni.load(); document.fonts.add(lni);
    OFF = Number(M.CFG.offset || 0);
    PROMO = M.CFG.version ? { kind: M.CFG.version, cardIn: Number(M.CFG.cardIn) } : null;
    // envelope followers (fast attack, ~120 ms release), computed once: constants, not frame state
    const follow = (arr, rel) => { const o = new Float32Array(arr.length); let v = 0; for (let i = 0; i < arr.length; i++) { v = Math.max(arr[i], v * rel); o[i] = v; } return o; };
    KICK = follow(env.kick, 0.92);
    ENV.vocalS = follow(env.vocal, 0.9);
    LYR = lyr.lines.map((L, i) => {
      const words = L.words.map((w, j) => ({ ...w, d: j === L.words.length - 1 ? w.w.replace(/\.$/, '') : w.w }));
      const o = { ...L, i, words };
      o.style = styleFor(o);
      return o;
    });
    const cnt = {};
    LYR.forEach((L) => { L.si = cnt[L.style] = (cnt[L.style] ?? -1) + 1; });
    VIO = LYR.flatMap((L) => L.words.filter((w) => strip(w.d) === 'Violetta').map((w) => w.t0));
    lifetimes();
    if (PARAMS.has('debug')) window.__lyr = LYR;   // timing checks (scripts in the scratchpad), never in renders
    buildTrails();
    S.glowW = FX.glow(256, C.white);
    S.glowL = FX.glow(256, C.lav, 0.1);
    S.glowV = FX.glow(256, C.lila, 0.05);
    S.bokeh = FX.bokeh(64);
    S.streak = FX.streak(1024, 64, C.lilac);
    S.flare = FX.flare(1600, 90, C.lav);
    S.neb = FX.cloud(320, 11, { scale: 2.0, lo: 0.25, hi: 0.95, gamma: 1.2, color: C.violet, color2: C.lila, edge: 0.72, oct: 4 });
    S.smoke = [1, 2, 3, 4].map((s) => FX.cloud(320, 100 + s * 13, { scale: 3.0, lo: 0.42, hi: 0.86, gamma: 1.6, color: C.lila, color2: C.lav, edge: 0.55 }));
    S.grain = FX.grainTiles(6, 256, 7);
    S.vig = FX.vignette(FW, FH, C.void, 0.75);
    // warm the sprite cache so the first frames don't pay for it
    for (const L of LYR) { const lay = layoutLine(L); lay.items.forEach((it) => { sprite(it); if (it.lk.hero) heroGlyphs(it); }); }
  },
  draw,
  post,
});
