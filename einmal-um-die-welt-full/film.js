// Einmal um die Welt (Hardstyle Remix), full video: chalkboard lyric film, 9:16, 2:40 @ 160 bpm.
// The preview's scenes run here time-shifted (inst(scene, shift, sectionMap)); verses, breakdown, build,
// the longer world tour and the first outro part are new.
// Pure function of time: window.seek(t) paints frame t. Shots on the beat grid (u), words on their
// sung times (t, lyrics.json, forced-aligned). docs/shotlist.md is the plan this file follows.
import * as M from './lib/motion.js';
import {
  C, STATE, initChalk, loadGlyphs, setCamera, drawBoard, chalk, chalkSet, tipOf, dustTrail, dustBurst,
  anton, drawAnton, script, scriptWidth, ellipsePts, linePts, transformPts, pointAt, rrectPts, polyPts, W, H, SCR_W, SCR_H, FMT,
} from './chalk.js';
import {
  globe, plane, bill, suitcase, toothbrush, dashes, hand, priceTag, flatMap, mapXY, pin, house, figure,
  safe, sun, heart, smiley, bow, cloud, eraser, LANDMARK, compass, needleTip, calendar, tree, bread, bottle, flute, caviar, star, asterisk,
  cup, croissant, bag, card, car, heel, boxes, check, tub, cart, phone, note, moon, circ2,
} from './drawings.js';

const { E, prog, lerp, clamp, springU, SPRING, wobble, hash01, noise1, TS, U, TAU } = M;

let LY = null;                                         // lyrics.json lines (full-video time)
// The active scene instance: its beat shift (full beat = scene beat + SH), section map and options.
let SH = 0, MAP = {}, OPT = {};
const BEAT = 0.375;
const lineCache = new Map();
function line(sec, k) {
  const s = MAP[sec] || sec, key = `${s}|${k}|${SH}`;
  if (lineCache.has(key)) return lineCache.get(key);
  const src = LY.filter((l) => l.section === s)[k], dt = SH * BEAT;
  const out = src && { ...src, t0: src.t0 - dt, t1: src.t1 - dt, words: src.words.map((w) => ({ ...w, t0: w.t0 - dt, t1: w.t1 - dt })) };
  lineCache.set(key, out);
  return out;
}
const linesOf = (...secs) => secs.flatMap((s) => { const n = LY.filter((l) => l.section === (MAP[s] || s)).length; return [...Array(n).keys()].map((k) => line(s, k)); });
const norm = (w) => w.toLowerCase().replace(/[^\p{L}0-9]/gu, '');
const findW = (ws, txt, from = 0) => ws.slice(from).find((w) => norm(w.w).startsWith(norm(txt)));
function inst(scene, shift, map = {}, opts = {}) {
  const set = () => { SH = shift; MAP = map; OPT = opts; };
  return {
    art(ctx, u, t) { set(); scene.art(ctx, u - shift, t - shift * BEAT); },
    text(ctx, u, t) { set(); scene.text(ctx, u - shift, t - shift * BEAT); },
    shift, scene, opts,
  };
}

// Visual accents (for sync.py). The supplied track carries all the sound: no extra SFX.
const HITS = [
  [0, 'globe starts drawing', null], [24, 'wipe to count-in', null], [32, 'drop 1', null], [64, 'wipe to verse 1', null],
  [128, 'wipe to pre', null], [160, 'drop 2', null], [192, 'wipe to verse 2', null], [256, 'breakdown', null],
  [304, 'climax flash', null], [336, 'lead drop: Paris', null], [368, 'outro globe', null], [416, 'end card flash', null],
];

// ================================================================= shared helpers
function kickPulse(u) {
  const f = Math.exp(-(u - Math.floor(u)) * 7), R = (a, b) => u >= a && u < b;
  if ((R(32, 64) && !R(37, 40)) || (R(160, 192) && !R(165, 168)) || (R(304, 336) && !R(309, 312)) || R(336, 400)) return f;
  if (R(64, 127) || R(192, 255)) return 0.6 * f;
  if (R(144, 159)) return 0.5 * f;
  return 0;
}
// an element erased by a quick swipe at tE (seconds): clip shrinks from the left, smear at the edge
function erased(ctx, t, tE, [x0, y0, x1, y1], fn) {
  if (t >= tE + 0.2) return;
  const q = clamp((t - tE) / 0.2);
  if (q <= 0) { fn(); return; }
  const xe = lerp(x0, x1, E.inOutCubic(q));
  ctx.save(); ctx.beginPath(); ctx.rect(xe, y0 - 400, x1 - xe + 400, y1 - y0 + 800); ctx.clip(); fn(); ctx.restore();
  smear(ctx, xe, y0, y1 - y0);
}
function smear(ctx, x, y, h) {
  const g = ctx.createLinearGradient(x - 160, 0, x + 20, 0);
  g.addColorStop(0, 'rgba(239,236,227,0)'); g.addColorStop(0.8, 'rgba(239,236,227,0.10)'); g.addColorStop(1, 'rgba(239,236,227,0)');
  ctx.fillStyle = g; ctx.fillRect(x - 160, y, 180, h);
}
// one Anton glyph drawn around its own centre (for arcs)
function glyphAt(ctx, gl, size, x, y, rot, k, opts) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(k, k);
  const one = { glyphs: [{ ...gl, x: 0, contours: gl.contours.map((c) => c.map(([a, b]) => [a - gl.x - gl.adv / 2, b])) }], size, width: gl.adv };
  drawAnton(ctx, one, 0, 0, opts);
  ctx.restore();
}
function arcTitle(ctx, str, cx, cy, r, size, reveal, col = 'chalk') {
  const L = anton(str, size, 4);
  const span = L.width / r;
  L.glyphs.forEach((gl, i) => {
    const p = reveal(i, L.glyphs.length);
    if (p <= 0) return;
    const a = -Math.PI / 2 - span / 2 + (gl.x + gl.adv / 2) / r;
    glyphAt(ctx, gl, size, cx + Math.cos(a) * r, cy + Math.sin(a) * r, a + Math.PI / 2, E.outBack(p, 2.2), { trace: 1, fill: clamp(p * 1.5 - 0.3), col, seed: 30 + i });
  });
}
// handwriting along the bottom of a circle (a smile), revealed per word at its time
function scriptArc(ctx, words, cx, cy, r, size, t, accentWord) {
  ctx.save(); ctx.font = `700 ${size}px UI`;
  const str = words.map((w) => w.w).join(' ');
  const chars = [...str];
  const widths = chars.map((_, i) => ctx.measureText(chars.slice(0, i + 1).join('')).width);
  const total = widths[widths.length - 1];
  ctx.restore();
  let wi = 0;
  const owner = chars.map((ch) => { const o = wi; if (ch === ' ') wi++; return o; });
  chars.forEach((ch, i) => {
    if (ch === ' ') return;
    const w = words[owner[i]];
    const p = clamp((t - (w.t0 - 0.04)) / 0.12);
    if (p <= 0) return;
    const mid = widths[i] - (widths[i] - (i ? widths[i - 1] : 0)) / 2;
    const a = Math.PI / 2 + (total / 2 - mid) / r;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r); ctx.rotate(a - Math.PI / 2);
    const k = E.outBack(p, 2);
    ctx.scale(k, k);
    script(ctx, ch, 0, size * 0.3, size, 1, { col: w.w.startsWith(accentWord) ? 'accent' : 'chalk', align: 'center' });
    ctx.restore();
  });
}
function flash(ctx, u, u0) {
  if (u < u0 || u > u0 + 1.2) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = `rgba(239,236,227,${0.85 * Math.exp(-(u - u0) * 4.5)})`;
  ctx.fillRect(0, 0, SCR_W, SCR_H); ctx.restore();
}

// ================================================================= S1 teaser   (u 0..8)
const G1 = { cx: 540, cy: 860, R: 300 };
function orbitPts(cx, cy, R) { return ellipsePts(cx, cy, R * 1.28, R * 0.42, Math.PI * 0.95, Math.PI * 0.95 + TAU, 140, -0.26); }
function planeOnOrbit(ctx, cx, cy, R, p, size, seed) {
  const orbit = orbitPts(cx, cy, R);
  const f = ((p % 1) + 1) % 1;
  const [px, py, ang] = pointAt(orbit, f);
  const a = Math.PI * 0.95 + TAU * f;
  const behind = Math.sin(a) < -0.1 && Math.hypot(px - cx, py - cy) < R;
  if (!behind) chalkSet(ctx, plane(px, py, size, ang), 1, { w: 4.5, col: 'accent', seed });
}
const teaser = {
  art(ctx, u, t) {
    const { cx, cy, R } = G1;
    const g = globe(cx, cy, R, 8 + u * 4, 18);
    const pO = E.outCubic(prog(u, -0.45, 1.3));
    chalkSet(ctx, g.outline, pO, { w: 9, seed: 2 });
    dustTrail(ctx, (p) => tipOf(g.outline, E.outCubic(p) * 0.999), TS(-0.45), TS(1.3), t, { n: 30, seed: 21 });
    chalkSet(ctx, g.land, E.inOutCubic(prog(u, 0.9, 3.4)), { w: 5, seed: 5 });
    chalkSet(ctx, g.grid, prog(u, 2.4, 5), { w: 3, alpha: 0.3, seed: 9 });
    const orbit = orbitPts(cx, cy, R);
    const pr = E.inOutCubic(prog(u, 3.6, 7.6));
    dashes(orbit, 16, 14).forEach((d, i, arr) => { if (i / arr.length < pr) chalk(ctx, d, { w: 4.5, alpha: 0.8, seed: 70 + i }); });
    if (pr > 0) planeOnOrbit(ctx, cx, cy, R, Math.min(pr, 0.999), 0.95, 90);
  },
  text(ctx, u, t) {
    const { cx, cy, R } = G1;
    const words = line('teaser', 0).words;
    arcTitle(ctx, 'EINMAL UM DIE', cx, cy, R + 58, 104, (i) => {
      const wi = i < 6 ? 0 : i < 8 ? 1 : 2;
      const t0 = words[wi].t0 - 0.04 + (wi === 0 ? i * 0.05 : (i - (wi === 1 ? 6 : 8)) * 0.04);
      return clamp((t - t0) / 0.16);
    });
    const L = anton('WELT', 250, 6);
    const tw = words[3].t0 - 0.04;
    const k = springU(U(t), U(tw), SPRING.bouncy);
    ctx.save(); ctx.translate(cx, 1452); ctx.scale(lerp(0.6, 1, k), lerp(0.6, 1, k)); ctx.rotate(-0.04);
    drawAnton(ctx, L, -L.width / 2, 0, { trace: (i) => clamp((t - tw - i * 0.05) / 0.22), fill: (i) => clamp((t - tw - 0.1 - i * 0.05) / 0.12), col: 'accent', seed: 40 });
    ctx.restore();
    dustBurst(ctx, cx, 1340, tw + 0.05, t, { n: 46, spread: 300, seed: 12, col: C.accent });
  },
};

// ================================================================= S2 count-in   (u 8..16)
const countin = {
  art(ctx, u, t) {
    // the snare roll: a zigzag scribble racing across the top, accelerating
    const zz = [];
    for (let i = 0; i <= 44; i++) zz.push([130 + i * 19, i % 2 ? 360 : 440]);
    chalk(ctx, zz, { w: 6, p: 0.04 + 0.96 * prog(u, 7.9, 15.8) ** 2.2, alpha: 0.85, seed: 5 });
    // tally marks, one per count; the fifth crosses the first four
    const ws = line('countin', 0).words;
    ws.forEach((w, k) => {
      const p = clamp((t - w.t0) / 0.1);
      const pts = k === 4 ? linePts(300, 1452, 545, 1352, 6) : linePts(330 + (k < 4 ? k : 5) * 58, 1350, 322 + (k < 4 ? k : 5) * 58, 1450, 4);
      chalk(ctx, pts, { w: 9, p, col: k === 5 ? 'accent' : 'chalk', seed: 40 + k });
    });
  },
  text(ctx, u, t) {
    const ws = line('countin', 0).words;
    let k = -1;
    ws.forEach((w, i) => { if (t >= w.t0 - 0.04) k = i; });
    if (k < 0) return;
    const w = ws[k];
    const L = anton(String(k < 2 ? k + 1 : k - 1), 760);
    const s = springU(U(t), U(w.t0 - 0.04), SPRING.bouncy);
    ctx.save(); ctx.translate(540, 1200);
    ctx.rotate((hash01(k, 3) - 0.5) * 0.14); ctx.scale(lerp(1.35, 1, s), lerp(1.35, 1, s));
    drawAnton(ctx, L, -L.width / 2, 0, { trace: clamp((t - w.t0 + 0.04) / 0.1), fill: clamp((t - w.t0) / 0.08), col: k === 5 ? 'accent' : 'chalk', w: 14, seed: 60 + k * 11 });
    ctx.restore();
    ws.forEach((ww, i) => dustBurst(ctx, 540, 900, ww.t0, t, { n: 34, spread: 330, seed: 80 + i, col: i === 5 ? C.accent : C.chalk }));
  },
};

// ================================================================= karaoke (hook 1)
const TX = M.FORMAT.portrait ? 505 : 540;                                   // text centre: clear of TikTok's right-hand buttons
const kCache = new Map(), chunkCache = new Map();
// a long sung line is shown in two halves (each up to two rows), so the type can stay big
function chunksOf(ln) {
  if (chunkCache.has(ln)) return chunkCache.get(ln);
  const len = (ws) => ws.map((w) => w.w).join(' ').length;
  let out = [{ words: ln.words }];
  if (len(ln.words) > 18) {
    let best = null;
    for (let c = 1; c < ln.words.length; c++) {
      const d = Math.abs(len(ln.words.slice(0, c)) - len(ln.words.slice(c)));
      if (!best || d < best.d) best = { c, d };
    }
    out = [{ words: ln.words.slice(0, best.c) }, { words: ln.words.slice(best.c) }];
  }
  chunkCache.set(ln, out);
  return out;
}
function karaokeLayout(ln, maxW = 820, maxSize = 200) {
  if (kCache.has(ln)) return kCache.get(ln);
  const words = ln.words.map((w) => ({ ...w, up: w.w.toUpperCase() }));
  let best = { cut: words.length, wmax: anton(words.map((w) => w.up).join(' '), 100, 2).width };
  if (words.length > 1 && best.wmax * maxSize / 100 > maxW) {
    best = null;
    for (let cut = 1; cut < words.length; cut++) {
      const r1 = words.slice(0, cut).map((w) => w.up).join(' '), r2 = words.slice(cut).map((w) => w.up).join(' ');
      const wmax = Math.max(anton(r1, 100, 2).width, anton(r2, 100, 2).width);
      if (!best || wmax < best.wmax) best = { cut, wmax };
    }
  }
  const size = Math.min(maxSize, Math.floor((100 * maxW) / best.wmax));
  const rows = [words.slice(0, best.cut), words.slice(best.cut)].filter((r) => r.length).map((ws) => {
    const sp = anton(' ', size, 2).width;
    let x = 0;
    const items = ws.map((w) => { const L = anton(w.up, size, 2); const it = { ...w, L, x }; x += L.width + sp; return it; });
    return { items, width: x - sp };
  });
  const out = { rows, size };
  kCache.set(ln, out);
  return out;
}
function karaoke(ctx, ln, t, { exitAt = null, seed = 1 } = {}) {
  const ch = chunksOf(ln);
  ch.forEach((c, i) => karaokeChunk(ctx, c, t, { exitAt: i + 1 < ch.length ? ch[i + 1].words[0].t0 - 0.14 : exitAt, seed: seed + i * 17 }));
}
function karaokeChunk(ctx, ln, t, { y = 1190, enter = 0.22, exitAt = null, seed = 1 } = {}) {
  const K = karaokeLayout(ln);
  const t0 = ln.words[0].t0 - 0.08;
  if (t < t0) return;
  const lh = K.size * 1.08;
  const wipe = exitAt != null ? clamp((t - exitAt) / 0.18) : 0;
  if (wipe >= 1) return;
  ctx.save();
  if (wipe > 0) { ctx.beginPath(); ctx.rect(W * wipe, 0, W * 3, H); ctx.clip(); }
  K.rows.forEach((row, r) => {
    const x0 = TX - row.width / 2, base = y + r * lh;
    row.items.forEach((it, j) => {
      const outlineP = clamp((t - t0 - (r * 0.12 + j * 0.05)) / enter);
      const sung = t >= it.t0 - 0.04;
      const k = sung ? springU(U(t), U(it.t0 - 0.04), SPRING.bouncy) : 0;
      const next = j + 1 < row.items.length ? row.items[j + 1].t0 : (K.rows[r + 1]?.items[0].t0 ?? it.t1 + 0.25);
      const current = sung && t < next - 0.04;
      ctx.save();
      ctx.translate(x0 + it.x + it.L.width / 2, base); const s = sung ? lerp(1.18, 1, k) : 1; ctx.scale(s, s);
      drawAnton(ctx, it.L, -it.L.width / 2, 0, {
        trace: outlineP, fill: sung ? clamp((t - it.t0 + 0.04) / 0.07) : outlineP, fillAlpha: sung ? 0.92 : 0.16,
        col: current || it.up.startsWith('GELD') || it.up.startsWith('WELT') ? 'accent' : 'chalk',
        w: K.size * (sung ? 0.042 : 0.036), seed: seed + r * 50 + j * 7,
      });
      ctx.restore();
    });
  });
  ctx.restore();
  if (wipe > 0) smear(ctx, W * wipe, y - K.size, lh + K.size * 1.3);
}
// banknotes bursting out of (x, y) at t0, fluttering down
function bills(ctx, t, t0, x, y, n, seed, spread = 1) {
  const age = t - t0;
  if (age < 0 || age > 4) return;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (hash01(i, seed) - 0.5) * 2.8 * spread;
    const v = (900 + hash01(i, seed + 1) * 800) * spread;
    const drag = (1 - Math.exp(-age * 3.2)) / 3.2;
    const px = x + Math.cos(a) * v * drag + 40 * Math.sin(age * 3 + i);
    const py = y + Math.sin(a) * v * drag + 130 * age * age;
    const rot = (hash01(i, seed + 2) - 0.5) * 1.6 + Math.sin(age * 4 + i) * 0.5;
    const flip = Math.cos(age * (3 + hash01(i, seed + 3) * 3) + i);
    const w = 150 + hash01(i, seed + 4) * 50;
    const col = i % 3 === 0 ? 'accent' : 'chalk';
    chalkSet(ctx, bill(w).map((s) => transformPts(s, { x: px, y: py, r: rot, sy: flip })), 1, { w: 4.5, col, seed: 200 + i });
    if (Math.abs(flip) > 0.3) {
      const e = anton('€', w * 0.26);
      ctx.save(); ctx.translate(px, py); ctx.rotate(rot); ctx.scale(1, flip);
      drawAnton(ctx, e, -e.width / 2, e.cap / 2, { trace: 1, fill: 0.9, col, seed: 230 + i });
      ctx.restore();
    }
  }
}

// ================================================================= S3 hook 1   (u 16..48)
const ROUTE_CITIES = [[13, 52], [-74, 41], [-43, -23], [18, -34], [55, 25], [140, 36]];   // Berlin NY Rio Kapstadt Dubai Tokio
const MAP1 = { cx: 540, cy: 700, w: 1500 };
let routeCache = null;
function route1() {
  if (routeCache) return routeCache;
  const P = ROUTE_CITIES.map(([lo, la]) => mapXY(lo, la, MAP1.cx, MAP1.cy, MAP1.w));
  const out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const [a, b] = [P[i], P[i + 1]];
    const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.25];
    for (let k = i ? 1 : 0; k <= 16; k++) { const q = k / 16; out.push([(1 - q) ** 2 * a[0] + 2 * (1 - q) * q * c[0] + q * q * b[0], (1 - q) ** 2 * a[1] + 2 * (1 - q) * q * c[1] + q * q * b[1]]); }
  }
  routeCache = { pts: out, cities: P };
  return routeCache;
}
const planeP1 = (t) => E.inOutSine(prog(t, 12.8, 16.6));
function hook1Cam(t) {
  // the camera follows the plane across the map (u 34..48)
  if (t < 12.6) return 0;
  const [px] = pointAt(route1().pts, planeP1(t));
  return clamp(540 - px, -230, 230) * clamp((t - 12.6) / 0.6);
}
const hook1 = {
  art(ctx, u, t) {
    const L = [0, 1, 2, 3].map((k) => line('hook1', k));
    const t2 = L[1].words[0].t0, t3 = L[2].words[0].t0;
    // the count-in "4" lands on the drop: it swells and bursts into dust
    if (t < 6.5) {
      const q = clamp((t - 5.98) / 0.45);
      const L4 = anton('4', 760);
      ctx.save(); ctx.translate(540, 1200); ctx.rotate((hash01(5, 3) - 0.5) * 0.14); ctx.scale(1 + 0.5 * q, 1 + 0.5 * q);
      drawAnton(ctx, L4, -L4.width / 2, 0, { trace: 1 - q, fill: 1 - q, col: 'accent', w: 14, seed: 115 });
      ctx.restore();
    }
    dustBurst(ctx, 540, 900, TS(16), t, { n: 110, spread: 640, seed: 116, life: 1.1, size: 4, col: C.accent });
    // line 1: worry cloud, crossed out on the beat stop; bills burst on GELD
    erased(ctx, t, t2 - 0.05, [300, 380, 800, 920], () => {
      const cl = cloud(540, 640, 1.5);
      chalkSet(ctx, cl.outline, E.outCubic(prog(u, 16, 18.5)), { w: 7, seed: 3 });
      chalkSet(ctx, cl.rain, prog(u, 18, 20), { w: 5, seed: 8 });
      const tS = L[0].words[6].t0;
      chalk(ctx, linePts(330, 470, 760, 860, 10), { w: 13, col: 'accent', p: clamp((t - tS) / 0.15), seed: 31 });
      chalk(ctx, linePts(760, 470, 330, 860, 10), { w: 13, col: 'accent', p: clamp((t - tS - 0.16) / 0.15), seed: 32 });
    });
    const tG = L[0].words[8].t0;
    bills(ctx, t, tG - 0.03, 540, 660, 9, 5);
    dustBurst(ctx, 540, 660, tG - 0.03, t, { n: 60, spread: 380, seed: 14 });
    // line 2: hands reach in and meet on "Hand"; a globe with a price tag drops in on "Welt"
    if (t >= t2 - 0.12) {
      erased(ctx, t, t3 - 0.05, [0, 300, W, 1100], () => {
        const tH = L[1].words[4].t0, tK = L[1].words[6].t0, tW = L[1].words[10].t0;
        const k = springU(U(t), U(t2 - 0.12), SPRING.gentle);
        const bump = 0.05 * wobble(U(t) - U(tH), 2.4, 6);
        chalkSet(ctx, hand(lerp(-260, 330, k), 900, 2.1 * (1 + bump)), clamp(k * 1.6), { w: 7, seed: 41 });
        chalkSet(ctx, hand(lerp(1340, 750, k), 900, 2.1 * (1 + bump), true), clamp(k * 1.6), { w: 7, seed: 47 });
        if (t >= tK - 0.1) {
          const kg = springU(U(t), U(tK - 0.1), SPRING.bouncy);
          const hop = t > tW ? -60 * Math.max(0, Math.sin(Math.min(1, (t - tW) / 0.3) * Math.PI)) : 0;
          const gy = lerp(-260, 580, kg) + hop;
          const g = globe(540, gy, 175, 30 + u * 6 + Math.max(0, t - tW) * 220, 18);
          chalkSet(ctx, [...g.outline, ...g.land], 1, { w: 6, seed: 51 });
          const sw = 0.5 * wobble(U(t) - U(tW + 0.2), 1.1, 1.2);
          chalkSet(ctx, priceTag(540 + 124, gy + 124, 1.3, -0.6 + sw), 1, { w: 5, col: 'accent', seed: 55 });
          dustBurst(ctx, 540, 760, tW + 0.12, t, { n: 40, spread: 260, seed: 57 });
        }
      });
    }
    // lines 3+4: the world map; the plane flies the route, pins pop; then it blasts off on "ab"
    if (t >= t3 - 0.1) {
      const R = route1();
      chalkSet(ctx, flatMap(MAP1.cx, MAP1.cy, MAP1.w), E.inOutCubic(clamp((t - t3 + 0.1) / 0.8)), { w: 4.5, seed: 61, alpha: 0.9 });
      const pp = planeP1(t);
      const ds = dashes(R.pts, 18, 15);
      ds.forEach((d, i) => { if ((i + 1) / ds.length <= pp + 0.002) chalk(ctx, d, { w: 6, col: 'accent', seed: 70 + i }); });
      R.cities.forEach(([x, y], i) => {
        const tc = lerp(12.8, 16.6, i / (R.cities.length - 1));
        const kp = springU(U(t), U(tc), SPRING.bouncy);
        if (kp > 0) { ctx.save(); ctx.translate(x, y); ctx.scale(kp, kp); chalkSet(ctx, pin(0, 0, 1.1), 1, { w: 5, seed: 80 + i }); ctx.restore(); }
      });
      const tAb = L[3].words[3].t0;
      const [px, py, ang] = pointAt(R.pts, Math.min(pp, 0.999));
      if (t < tAb - 0.05) chalkSet(ctx, plane(px, py, 1.15, ang), 1, { w: 5, col: 'accent', seed: 90 });
      else {
        const q = E.inCubic(clamp((t - tAb + 0.05) / 0.45));
        const ex = lerp(px, px + 900, q), ey = lerp(py, py - 900, q), s = lerp(1.15, 2.6, q);
        chalkSet(ctx, plane(ex, ey, s, -Math.PI / 4), 1, { w: 6, col: 'accent', seed: 91 });
        for (let i = 0; i < 4; i++) {
          const o = (i - 1.5) * 26 * s;
          chalk(ctx, linePts(ex - 120 * s + o * 0.7, ey + 120 * s + o * 0.7, ex - 260 * s + o * 0.7, ey + 260 * s + o * 0.7, 3), { w: 5, alpha: 0.8 * (1 - q * 0.5), seed: 95 + i });
        }
      }
    }
  },
  text(ctx, u, t) {
    const L = [0, 1, 2, 3].map((k) => line('hook1', k));
    for (let k = 0; k < 4; k++) karaoke(ctx, L[k], t, { exitAt: k < 3 ? L[k + 1].words[0].t0 - 0.14 : 99, seed: 100 + k * 40 });
  },
};

// ================================================================= S5 pre: handwritten notes, build   (u 48..80)
const preRows = new Map();
function preLine(ctx, ln, t, y, key, exitAt) {
  if (t < ln.words[0].t0 - 0.05) return;
  const size = 122, maxW = 790;
  if (!preRows.has(ln)) {
    const rows = [[]]; let wsum = 0;
    ln.words.forEach((w) => {
      const ww = scriptWidth(ctx, w.w + ' ', size);
      if (wsum + ww > maxW && rows[rows.length - 1].length) { rows.push([]); wsum = 0; }
      rows[rows.length - 1].push({ ...w, ww, x: wsum }); wsum += ww;
    });
    preRows.set(ln, rows);
  }
  const rows = preRows.get(ln);
  for (let pg = 0; pg < rows.length; pg += 2) {
    const nextT = pg + 2 < rows.length ? rows[pg + 2][0].t0 - 0.2 : exitAt;
    prePage(ctx, rows.slice(pg, pg + 2), t, y, key, nextT, pg);
  }
}
function prePage(ctx, rows, t, y, key, exitAt, pg) {
  const size = 122;
  if (t < rows[0][0].t0 - 0.05) return;
  const wipe = exitAt != null ? clamp((t - exitAt) / 0.18) : 0;
  if (wipe >= 1) return;
  ctx.save();
  if (wipe > 0) { ctx.beginPath(); ctx.rect(W * wipe, 0, W * 3, H); ctx.clip(); }
  rows.forEach((row, r) => {
    row.forEach((w) => {
      const dur = Math.min(0.28, Math.max(0.1, w.t1 - w.t0));
      const p = clamp((t - (w.t0 - 0.04)) / dur);
      if (p <= 0) return;
      const isKey = w.w.replace(/[^\p{L}]/gu, '') === key;
      const x = 110 + w.x, yy = y + r * size * 1.02;
      // "lang" is drawn out: the letters stretch as the note holds
      const stretch = key === 'lang' && isKey ? 1 + 0.9 * E.outCubic(clamp((t - w.t0) / 0.5)) : 1;
      ctx.save(); ctx.translate(x, yy); ctx.scale(stretch, 1); ctx.translate(-x, -yy);
      const tip = script(ctx, w.w, x, yy, size, p, { col: isKey ? 'accent' : 'chalk' });
      ctx.restore();
      if (isKey) chalk(ctx, linePts(x - 4, yy + 18, x + tip[2] * stretch + 6, yy + 12, 8), { w: 6, col: 'accent', p: clamp((t - w.t1) / 0.2), seed: 61 });
      if (p < 1) dustTrail(ctx, () => tip, w.t0 - 0.04, w.t0 - 0.04 + dur, t, { n: 8, seed: 50 + r + pg });
    });
  });
  ctx.restore();
  if (wipe > 0) smear(ctx, W * wipe, y - size, size * 2.4);
}
const HOMES = [[13, 52], [-74, 40], [-43, -23], [139, 35], [18, -34], [151, -34], [-118, 34]];
const VP = [540, 640];                        // vanishing point of the road
const pre = {
  art(ctx, u, t) {
    const L = [0, 1, 2, 3].map((k) => line('pre', k));
    const tL = L.map((l) => l.words[0].t0);
    // line 1: suitcase; the toothbrush arcs in on "Zahnbürste" and dives in; the case hops on "ein"
    const tZ = L[0].words[4].t0, tEin = L[0].words[5].t0;
    erased(ctx, t, tL[1] - 0.05, [280, 300, 800, 960], () => {
      const sq = 0.07 * wobble(U(t) - U(tEin), 2.5, 6);
      ctx.save(); ctx.translate(540, 930); ctx.scale(1 + sq, 1 - sq); ctx.translate(-540, -930);
      chalkSet(ctx, suitcase(430, 0).map((s) => transformPts(s, { x: 540, y: 930 })), E.outCubic(prog(u, 48, 50.5)), { w: 7, seed: 13 });
      chalkSet(ctx, [ellipsePts(400, 840, 34, 34, 0, TAU, 24)], prog(u, 50, 51), { w: 5, col: 'accent', seed: 14 });
      ctx.restore();
      const fp = E.inOutCubic(clamp((t - (tZ - 0.1)) / 0.5));
      if (fp > 0 && fp < 1) {
        const bx = lerp(900, 545, fp), by = lerp(330, 840, fp) - Math.sin(fp * Math.PI) * 170;
        ctx.save(); ctx.beginPath(); ctx.rect(-500, -500, W + 1000, 930 - 430 * 0.68 - 2 + 500); ctx.clip();
        chalkSet(ctx, toothbrush(330).map((s) => transformPts(s, { x: bx, y: by, r: lerp(-0.5, Math.PI / 2, fp) })), 1, { w: 5, col: 'accent', seed: 17 });
        ctx.restore();
      }
      dustBurst(ctx, 540, 900, tEin, t, { n: 30, spread: 220, seed: 19 });
    });
    // line 2: a map outline; little houses pop up on pins, one per word from "mehr"; the last one yellow
    if (t >= tL[1] - 0.1) {
      erased(ctx, t, tL[2] - 0.05, [60, 300, 1020, 1060], () => {
        chalkSet(ctx, flatMap(540, 690, 900), E.inOutCubic(clamp((t - tL[1] + 0.1) / 0.7)), { w: 4, seed: 101, alpha: 0.85 });
        const ws = L[1].words.slice(5);              // mehr als an nur einem Ort daheim
        HOMES.forEach(([lo, la], i) => {
          const w = ws[Math.min(i, ws.length - 1)];
          const k = springU(U(t), U(w.t0 - 0.04), SPRING.bouncy);
          if (k <= 0) return;
          const [x, y] = mapXY(lo, la, 540, 690, 900);
          const last = i === HOMES.length - 1;
          ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
          chalkSet(ctx, house(0, -8, last ? 1.25 : 0.9), 1, { w: 4.5, col: last ? 'accent' : 'chalk', seed: 110 + i });
          ctx.restore();
          dustBurst(ctx, x, y - 30, w.t0, t, { n: 14, spread: 90, seed: 120 + i });
        });
      });
    }
    // line 3: two stick figures hand in hand ("Hand"), a safe on the wall ("Safe") with a spinning dial
    if (t >= tL[2] - 0.1) {
      erased(ctx, t, tL[3] - 0.05, [60, 300, 1020, 1100], () => {
        const tB = L[2].words[2].t0, tH = L[2].words[5].t0, tS = L[2].words[8].t0;
        chalkSet(ctx, figure(250, 1010, 1.55, { reach: 1 }), clamp((t - tB + 0.1) / 0.5), { w: 6, seed: 131 });
        chalkSet(ctx, figure(430, 1010, 1.55, { reach: -1, wave: clamp((t - tH) / 0.2) }), clamp((t - tB) / 0.5), { w: 6, seed: 137 });
        const kh = springU(U(t), U(tH), SPRING.bouncy);
        if (kh > 0) { ctx.save(); ctx.translate(340, 700); ctx.scale(kh, kh); chalkSet(ctx, heart(0, 0, 3.2), 1, { w: 6, col: 'accent', seed: 141 }); ctx.restore(); }
        const ks = clamp((t - tS + 0.15) / 0.4);
        const dial = (t - tS) * 9 * clamp((t - tS) / 0.1);
        chalkSet(ctx, safe(770, 1000, 1.15, dial), ks, { w: 6, seed: 151 });
        if (t > tS) dustBurst(ctx, 770, 860, tS, t, { n: 20, spread: 160, seed: 155 });
      });
    }
    // line 4: a road to the horizon; the camera races down it (see camFor)
    if (t >= tL[3] - 0.1) {
      const pr = E.inOutCubic(clamp((t - tL[3] + 0.1) / 0.5));
      const [vx, vy] = VP;
      chalk(ctx, linePts(40, vy + 10, 1040, vy + 10, 12), { w: 5, p: pr, seed: 161 });
      chalk(ctx, linePts(vx - 18, vy + 10, 60, 1700, 12), { w: 7, p: pr, seed: 162 });
      chalk(ctx, linePts(vx + 18, vy + 10, 1020, 1700, 12), { w: 7, p: pr, seed: 163 });
      chalkSet(ctx, sun(vx, vy, 120, 9, 0, true), pr, { w: 6, col: 'accent', seed: 165 });
      // centre dashes rush toward the camera, faster and faster
      const speed = Math.max(0, t - tL[3]) ** 2 * 1.6;
      for (let i = 0; i < 9; i++) {
        const z = ((i / 9) + speed) % 1;
        const d0 = z ** 2.2, d1 = Math.min(1, (z + 0.045) ** 2.2);
        chalk(ctx, [[vx, lerp(vy + 14, 1750, d0)], [vx, lerp(vy + 14, 1750, d1)]], { w: lerp(3, 18, d0), alpha: pr, seed: 170 + i });
      }
    }
  },
  text(ctx, u, t) {
    const L = [0, 1, 2, 3].map((k) => line('pre', k));
    const keys = ['Zahnbürste', 'daheim', 'Safe', 'lang'];
    for (let k = 0; k < 4; k++) preLine(ctx, L[k], t, 1230, keys[k], k < 3 ? L[k + 1].words[0].t0 - 0.25 : 99);
  },
};
// the gap (u 79..80): chalk dust hanging in the air
function hangingDust(ctx, u) {
  if (u < 79 || u >= 80) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = C.chalk;
  for (let i = 0; i < 140 * (SCR_W * SCR_H) / (1080 * 1920); i++) {
    const x = hash01(i, 7) * SCR_W, y = hash01(i, 8) * SCR_H, s = 1 + hash01(i, 9) * 3;
    ctx.globalAlpha = 0.25 + 0.5 * hash01(i, 10);
    ctx.fillRect(x, y + (u - 79) * 6 * hash01(i, 11), s, s);
  }
  ctx.restore();
}

// ================================================================= S7 hook 2 / climax   (u 80..112)
const G2 = { cx: 540, cy: 760, R: 330 };
function hook2Spin(u) {
  // fast spin; frozen on the beat stop (85..88); faster again while the plane orbits (98..106)
  const a = Math.min(u, 85) - 80, b = Math.max(0, u - 88);
  return 20 + a * 16 + b * 16 + Math.max(0, Math.min(u, 106) - 98) * 20;
}
const H2Wc = new Map();
function stampWord(ctx, w, t, seed) {
  const up = w.w.toUpperCase();
  const size = Math.min(250, Math.floor(250 * 800 / anton(up, 250, 3).width));
  const L = anton(up, size, 3);
  const k = springU(U(t), U(w.t0 - 0.04), SPRING.bouncy);
  const accent = /^(GELD|WELT)/.test(up);
  ctx.save(); ctx.translate(TX, 1390);
  ctx.rotate((hash01(seed, 5) - 0.5) * 0.1);
  ctx.scale(lerp(1.5, 1, k), lerp(1.5, 1, k));
  drawAnton(ctx, L, -L.width / 2, 0, { trace: clamp((t - w.t0 + 0.04) / 0.09), fill: clamp((t - w.t0) / 0.06), col: accent ? 'accent' : 'chalk', w: size * 0.045, seed: 300 + seed * 7 });
  ctx.restore();
  if (accent) dustBurst(ctx, 540, 1300, w.t0, t, { n: 40, spread: 300, seed: 310 + seed, col: C.accent });
}
function lyricStamps(ctx, t) {
  const hk = `${MAP.hook2 || 'hook2'}|${SH}`;
  if (!H2Wc.has(hk)) H2Wc.set(hk, [0, 1, 2, 3].flatMap((k) => line('hook2', k).words.map((w, i) => ({ ...w, line: k, idx: i }))));
  const H2W = H2Wc.get(hk);
  const stop = (w) => w.line === 0 && ['nie', 'mehr', 'sorgen'].includes(norm(w.w));      // nie mehr Sorgen: handwritten
  let cur = -1;
  H2W.forEach((w, i) => { if (t >= w.t0 - 0.04) cur = i; });
  if (cur < 0) return;
  const w = H2W[cur];
  if (t > w.t1 + 0.55) return;
  if (stop(w)) {
    const ws = H2W.filter(stop);
    const size = 150, total = scriptWidth(ctx, ws.map((x) => x.w).join(' '), size);
    let x = TX - total / 2;
    ws.forEach((x0) => {
      const p = clamp((t - (x0.t0 - 0.04)) / 0.25);
      if (p > 0) script(ctx, x0.w, x, 1380, size, p, { col: x0.w.startsWith('Sorgen') ? 'accent' : 'chalk' });
      x += scriptWidth(ctx, x0.w + ' ', size);
    });
    return;
  }
  stampWord(ctx, w, t, cur);
}
const hook2 = {
  art(ctx, u, t) {
    const { cx, cy, R } = G2;
    const g = globe(cx, cy, R, hook2Spin(u), 15);
    const draw = E.outCubic(prog(u, 80, 81.5));
    chalkSet(ctx, g.outline, 1, { w: 10, seed: 2 });
    chalkSet(ctx, g.land, draw, { w: 5.5, seed: 5 });
    chalkSet(ctx, g.grid, draw, { w: 3, alpha: 0.3, seed: 9 });
    dustBurst(ctx, cx, cy, TS(80), t, { n: 90, spread: 620, seed: 400, life: 1.2, size: 4 });
    const W1 = line('hook2', 0).words, W2 = line('hook2', 1).words, W3 = line('hook2', 2).words, W4 = line('hook2', 3).words;
    // um GELD: bills burst out of both sides of the globe
    const tG = findW(W1, 'Geld').t0;
    bills(ctx, t, tG - 0.03, cx - 220, cy, 9, 11, 1.1);
    bills(ctx, t, tG - 0.03, cx + 220, cy, 9, 17, 1.1);
    // "Welt": the globe becomes a present (yellow ribbon + bow) until the plane line
    const tW = W2[W2.length - 1].t0;
    if (t >= tW - 0.05 && t < W3[0].t0 + 0.2) {
      const k = springU(U(t), U(tW - 0.05), SPRING.bouncy);
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R - 4, 0, TAU); ctx.clip();
      chalk(ctx, linePts(cx, cy - R, cx, cy + R, 12), { w: 14, col: 'accent', p: clamp(k), seed: 410 });
      chalk(ctx, linePts(cx - R, cy, cx + R, cy, 12), { w: 14, col: 'accent', p: clamp(k), seed: 411 });
      ctx.restore();
      ctx.save(); ctx.translate(cx, cy - R - 10); ctx.scale(k, k);
      chalkSet(ctx, bow(0, 0, 1.6), 1, { w: 7, col: 'accent', seed: 415 });
      ctx.restore();
    }
    // the plane orbits (line 3), then breaks out toward the camera and fills the frame (line 4)
    const orbit = orbitPts(cx, cy, R);
    const tO = W3[0].t0;
    const pO = E.inOutSine(clamp((t - tO) / 3.4));
    if (t >= tO - 0.1) dashes(orbit, 20, 16).forEach((d, i, arr) => { if (i / arr.length < pO * 2) chalk(ctx, d, { w: 5, col: 'accent', alpha: 0.85, seed: 420 + i }); });
    const tOut = W4[1].t0;              // "sofort"
    if (t >= tO - 0.1 && t < tOut) planeOnOrbit(ctx, cx, cy, R, pO * 2, 1.25, 430);
    if (t >= tOut) (OPT.exit === 'fly' ? planeFly : planeExit)(ctx, t, tOut, cx, cy, R);
  },
  text(ctx, u, t) { lyricStamps(ctx, t); },
};
// drop 2 ending: the plane breaks out of its orbit and blasts off the top right (the wipe follows)
function planeFly(ctx, t, tOut, cx, cy, R) {
  const [px, py] = pointAt(orbitPts(cx, cy, R), 0.25);
  const q = E.inCubic(clamp((t - tOut) / 0.6));
  const ex = lerp(px, px + 900, q), ey = lerp(py, py - 1000, q), s = lerp(1.25, 2.8, q);
  chalkSet(ctx, plane(ex, ey, s, -Math.PI / 4), 1, { w: 6, col: 'accent', seed: 445 });
  for (let i = 0; i < 4; i++) {
    const o = (i - 1.5) * 26 * s;
    chalk(ctx, linePts(ex - 120 * s + o * 0.7, ey + 120 * s + o * 0.7, ex - 260 * s + o * 0.7, ey + 260 * s + o * 0.7, 3), { w: 5, alpha: 0.8 * (1 - q * 0.5), seed: 446 + i });
  }
}
// the plane flies at the camera and fills the frame (push-through into the lead drop at u 112)
function planeExit(ctx, t, tOut) {
  const q = clamp((t - tOut) / (TS(112.35) - tOut));
  if (q >= 1) return;
  const e = E.inOutCubic(q);
  const s = 1.25 * 40 ** E.inCubic(q);
  const strokes = plane(lerp(870, 540, e), lerp(560, 860, e), s, lerp(-0.4, -Math.PI / 2, e));
  ctx.save(); ctx.beginPath();
  strokes.forEach((st) => { ctx.moveTo(st[0][0], st[0][1]); st.forEach(([a, b]) => ctx.lineTo(a, b)); ctx.closePath(); });
  ctx.fillStyle = C.board; ctx.fill('nonzero');
  ctx.restore();
  chalkSet(ctx, strokes, 1, { w: lerp(5, 40, E.inCubic(q)), col: 'accent', seed: 440 });
}

// ================================================================= S8 lead drop: world tour   (u 112..136)
const STATIONS = [['PARIS', 'paris'], ['LONDON', 'london'], ['NEW YORK', 'newyork'], ['L.A.', 'la'], ['RIO', 'rio'], ['TOKIO', 'tokio'], ['DUBAI', 'dubai'], ['KAIRO', 'kairo']];
const TOUR_B = [116, 120, 124, 128, 132, 136, 140, 144];
const tourPos = (u) => TOUR_B.reduce((s, b) => s + E.inOutCubic(prog(u, b - 0.5, b + 0.3)), 0);
const leaddrop = {
  art(ctx, u, t) {
    STATIONS.forEach(([name, key], i) => {
      const u0 = 112 + 4 * i;
      if (u < u0 - 0.7 || u > u0 + 4.6) return;
      const ox = i * W;
      const strokes = LANDMARK[key]().map((s) => transformPts(s, { x: ox + 540, y: 1080, s: 0.92 }));
      const p = E.outCubic(prog(u, u0 - 0.5, u0 + 1.0));
      chalkSet(ctx, strokes, p, { w: 6, seed: 500 + i * 30 });
      if (p > 0 && p < 1) dustTrail(ctx, (q) => tipOf(strokes, q), TS(u0 - 0.5), TS(u0 + 1), t, { n: 24, seed: 520 + i });
      const L = anton(name, 200, 6);
      const ul = i === 0 ? 113.6 : u0 + 0.25;           // PARIS waits for the last sung word to clear
      const k = springU(u, ul, SPRING.bouncy);
      ctx.save(); ctx.translate(ox + 540, 1350); ctx.scale(lerp(0.7, 1, k), lerp(0.7, 1, k));
      drawAnton(ctx, L, -L.width / 2, 0, { trace: (j) => clamp((u - ul + 0.15 - j * 0.12) / 0.6), fill: (j) => clamp((u - ul - 0.15 - j * 0.12) / 0.8), hatch: true, col: i % 2 ? 'chalk' : 'accent', seed: 540 + i * 9 });
      ctx.restore();
      chalkSet(ctx, dashes(linePts(ox - 540, 1450, ox + 540, 1450, 20), 20, 16), prog(u, u0 - 0.6, u0 + 0.3), { w: 5, col: 'accent', alpha: 0.7, seed: 560 + i });
    });
  },
  text(ctx, u, t) {
    if (t < 42.6) lyricStamps(ctx, t);            // the last sung word ("passt") lands just after the cut
    TOUR_B.forEach((b, i) => {                     // the plane crosses the frame on every pan
      const q = prog(u, b - 0.7, b + 0.35);
      if (q <= 0 || q >= 1) return;
      const x = lerp(-220, 1300, q), y = 330 - Math.sin(q * Math.PI) * 40;
      chalkSet(ctx, plane(x, y, 1.3, -0.05), 1, { w: 5, col: 'accent', seed: 600 + i });
      for (let j = 0; j < 3; j++) chalk(ctx, linePts(x - 90 - j * 6, y - 26 + j * 26, x - 230 - j * 30, y - 26 + j * 26, 3), { w: 4, alpha: 0.7, seed: 610 + j });
    });
    if (u < 112.5) planeExit(ctx, t, line('hook2', 3).words[1].t0);
  },
};

// ================================================================= S9 outro   (u 136..152)
const G3c = () => ({ cx: (OPT.ox ?? 6 * W) + 540, cy: 900, R: 255 });
const outro = {
  art(ctx, u, t) {
    const { cx, cy, R } = G3c();
    const g = globe(cx, cy, R, 40 + (u - 130) * 3, 18);
    const p = OPT.noDraw ? 1 : E.outCubic(prog(u, 135.4, 137.5));
    chalkSet(ctx, g.outline, p, { w: 9, seed: 702 });
    chalkSet(ctx, g.land, p, { w: 5, seed: 705 });
    chalkSet(ctx, g.grid, p, { w: 3, alpha: 0.3, seed: 709 });
    const ws = line('outro', 0).words;              // Nur wir zwei, einmal um die Welt
    const sw = Math.sin(u * Math.PI / 2);          // legs swing on the half-bar
    chalkSet(ctx, figure(cx - 80, cy - R + 20, 1.05, { pose: 'sit', reach: 1, swing: sw }), clamp((t - ws[0].t0 + 0.05) / 0.4), { w: 5.5, seed: 711 });
    chalkSet(ctx, figure(cx + 60, cy - R + 20, 1.05, { pose: 'sit', reach: -1, swing: -sw }), clamp((t - ws[1].t0 + 0.05) / 0.4), { w: 5.5, seed: 715 });
    const kh = springU(U(t), U(ws[2].t0), SPRING.bouncy) * (1 + 0.12 * Math.exp(-(u - Math.floor(u)) * 6));
    if (kh > 0) { ctx.save(); ctx.translate(cx - 10, 470); ctx.scale(kh, kh); chalkSet(ctx, heart(0, 0, 2.6), 1, { w: 6, col: 'accent', seed: 720 }); ctx.restore(); }
    const a = line('outro', 1).words;                // aha, okay: a winking smiley
    chalkSet(ctx, smiley(cx + 215, 1405, 58), clamp((t - a[1].t0 + 0.05) / 0.35), { w: 6, col: 'accent', seed: 730 });
  },
  text(ctx, u, t) {
    const { cx, cy, R } = G3c();
    const ws = line('outro', 0).words;
    const three = ws.slice(0, 3), sz = 120;
    const wsz = three.map((w) => scriptWidth(ctx, w.w + ' ', sz));
    let x = cx - 35 - wsz.reduce((a, b) => a + b, 0) / 2;
    three.forEach((w, i) => {
      const p = clamp((t - (w.t0 - 0.04)) / 0.25);
      if (p > 0) script(ctx, w.w, x, 372, sz, p, { col: i === 2 ? 'accent' : 'chalk' });
      x += wsz[i];
    });
    scriptArc(ctx, ws.slice(3), cx, cy - 40, R + 66, 112, t, 'Welt');
    const a = line('outro', 1).words;
    const p1 = clamp((t - (a[0].t0 - 0.04)) / 0.25), p2 = clamp((t - (a[1].t0 - 0.04)) / 0.25);
    if (p1 > 0) script(ctx, 'aha,', cx - 270, 1440, 110, p1, {});
    if (p2 > 0) script(ctx, 'okay', cx - 75, 1440, 110, p2, {});
  },
};

// ================================================================= S10 end card   (u 152..160)
const endcard = {
  art(ctx, u, t) {
    const cx = (OPT.ox ?? 6 * W) + 540, cy = 790, R = 220;
    const g = globe(cx, cy, R, 60 + (u - 152) * 6, 18);
    const p = E.outCubic(prog(u, 152, 153.2));
    chalkSet(ctx, g.outline, p, { w: 8, seed: 802 });
    chalkSet(ctx, g.land, p, { w: 4.5, seed: 805 });
    chalkSet(ctx, g.grid, p, { w: 3, alpha: 0.3, seed: 809 });
    const pr = E.inOutCubic(prog(u, 153, 156));
    dashes(orbitPts(cx, cy, R), 14, 12).forEach((d, i, arr) => { if (i / arr.length < pr) chalk(ctx, d, { w: 4, alpha: 0.8, seed: 820 + i }); });
    if (pr > 0) planeOnOrbit(ctx, cx, cy, R, (u - 153) / 7, 0.75, 830);
    dustBurst(ctx, cx, cy, TS(152), t, { n: 90, spread: 600, seed: 840, life: 1.2, size: 4 });
  },
  text(ctx, u, t) {
    const cx = (OPT.ox ?? 6 * W) + 540, cy = 790, R = 220;
    const cro = anton('CRO', 120, 10);
    const k0 = springU(u, 152.1, SPRING.bouncy);
    ctx.save(); ctx.translate(cx, 400); ctx.scale(lerp(0.5, 1, k0), lerp(0.5, 1, k0));
    drawAnton(ctx, cro, -cro.width / 2, 0, { trace: clamp((u - 152.1) / 0.6), fill: clamp((u - 152.4) / 0.4), seed: 850 });
    ctx.restore();
    arcTitle(ctx, 'EINMAL UM DIE', cx, cy, R + 50, 88, (i) => clamp((u - 152.3 - i * 0.06) / 0.4));
    const L = anton('WELT', 240, 6);
    const k = springU(u, 153.0, SPRING.bouncy);
    ctx.save(); ctx.translate(cx, 1265); ctx.scale(lerp(0.6, 1, k), lerp(0.6, 1, k)); ctx.rotate(-0.04);
    drawAnton(ctx, L, -L.width / 2, 0, { trace: (i) => clamp((u - 153 - i * 0.1) / 0.5), fill: (i) => clamp((u - 153.2 - i * 0.1) / 0.3), col: 'accent', seed: 860 });
    ctx.restore();
    dustBurst(ctx, cx, 1170, TS(153.1), t, { n: 40, spread: 260, seed: 870, col: C.accent });
    const ph = clamp((u - 154) / 1.4);
    if (ph > 0) script(ctx, 'Hardstyle Remix', cx, 1415, 120, ph, { align: 'center' });
  },
};

// ================================================================= NEW: intro (u 0..24): the teaser, extended over two chops
const STAR_POS = [[120, 330], [960, 300], [200, 540], [890, 560], [80, 780], [1000, 820], [130, 1060], [960, 1090], [330, 270], [760, 260], [70, 1300], [1010, 1290]];
const intro = {
  art(ctx, u, t) {
    const { cx, cy, R } = G1;
    const g = globe(cx, cy, R, 8 + u * 4, 18);
    const pO = E.outCubic(prog(u, -0.45, 1.3));
    chalkSet(ctx, g.outline, pO, { w: 9, seed: 2 });
    dustTrail(ctx, (p) => tipOf(g.outline, E.outCubic(p) * 0.999), TS(-0.45), TS(1.3), t, { n: 30, seed: 21 });
    chalkSet(ctx, g.land, E.inOutCubic(prog(u, 0.9, 3.4)), { w: 5, seed: 5 });
    chalkSet(ctx, g.grid, prog(u, 2.4, 5), { w: 3, alpha: 0.3, seed: 9 });
    const orbit = orbitPts(cx, cy, R);
    const pr = E.inOutCubic(prog(u, 3.6, 7.6));
    dashes(orbit, 16, 14).forEach((d, i, arr) => { if (i / arr.length < pr) chalk(ctx, d, { w: 4.5, alpha: 0.8, seed: 70 + i }); });
    if (pr > 0) planeOnOrbit(ctx, cx, cy, R, u < 7.6 ? Math.min(pr, 0.999) : 0.999 + (u - 7.6) / 5, 0.95, 90);
    // stars pop in one per beat once the hats come in, then twinkle
    STAR_POS.forEach(([x, y], i) => {
      const k = springU(u, 12 + i, SPRING.bouncy);
      if (k <= 0) return;
      const tw = 0.55 + 0.45 * Math.sin(t * 5 + i * 1.7);
      chalkSet(ctx, asterisk(x, y, 16 * k), 1, { w: 4, alpha: tw, col: i % 4 === 0 ? 'accent' : 'chalk', seed: 950 + i });
    });
  },
  text(ctx, u, t) {
    teaser.text(ctx, u, t);
    // chop 2: the title words light up yellow as they are sung again; WELT gets a yellow swoosh
    const w2 = line('chop2', 0).words;
    const { cx, cy, R } = G1;
    arcTitle(ctx, 'EINMAL UM DIE', cx, cy, R + 58, 104, (i) => {
      const wi = i < 6 ? 0 : i < 8 ? 1 : 2;
      const on = t >= w2[wi].t0 - 0.04 && t < w2[wi + 1].t0 - 0.04;
      return on ? 1 : 0;
    }, 'accent');
    const tw = w2[3].t0;
    chalk(ctx, polyPts([[330, 1500], [540, 1478], [760, 1492]], false, 10), { w: 12, col: 'accent', p: clamp((t - tw) / 0.25), seed: 960 });
    dustBurst(ctx, cx, 1380, tw, t, { n: 40, spread: 300, seed: 961, col: C.accent });
  },
};

// ================================================================= NEW: verses: one drawing per line + keyword labels
// a keyword label: the word in Anton inside a chalk box, stamped on its sung time
function label(ctx, txt, x, y, t0, t, accent, seed, maxW = 740, maxSize = 140) {
  if (t < t0) return;
  const up = txt.toUpperCase();
  const size = Math.min(maxSize, Math.floor((maxSize * maxW) / anton(up, maxSize, 3).width));
  const L = anton(up, size, 3);
  const k = springU(U(t), U(t0), SPRING.bouncy);
  const col = accent ? 'accent' : 'chalk';
  ctx.save(); ctx.translate(x, y); ctx.rotate((hash01(seed, 7) - 0.5) * 0.08); ctx.scale(lerp(1.4, 1, k), lerp(1.4, 1, k));
  const pad = size * 0.24, bw = L.width + pad * 2, bh = L.cap + pad * 2;
  chalkSet(ctx, [rrectPts(-bw / 2, -L.cap - pad, bw, bh, size * 0.12)], clamp((t - t0) / 0.2), { w: 5, col, seed });
  drawAnton(ctx, L, -L.width / 2, 0, { trace: clamp((t - t0) / 0.1), fill: clamp((t - t0 - 0.03) / 0.07), col, seed: seed + 3 });
  ctx.restore();
}
const wt = (ln, txt) => (findW(ln.words, txt) || ln.words[0]).t0;
const pop = (t, t0) => springU(U(t), U(t0 - 0.04), SPRING.bouncy);
function scaled(ctx, x, y, k, fn) { if (k <= 0) return; ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.translate(-x, -y); fn(); ctx.restore(); }
function verseScene(secs, specs) {
  const bounds = (L, i) => [L[i].words[0].t0 - 0.12, i + 1 < L.length ? L[i + 1].words[0].t0 - 0.1 : 1e9];
  return {
    art(ctx, u, t) {
      const L = linesOf(...secs);
      L.forEach((ln, i) => {
        const [tA, tE] = bounds(L, i);
        if (!specs[i] || t < tA || t > tE + 0.2) return;
        erased(ctx, t, tE, [40, 240, 1040, 1130], () => specs[i].art(ctx, u, t, ln, tA));
      });
    },
    text(ctx, u, t) {
      const L = linesOf(...secs);
      L.forEach((ln, i) => {
        const [tA, tE] = bounds(L, i);
        if (!specs[i] || t < tA || t > tE + 0.2) return;
        const keys = specs[i].keys;
        erased(ctx, t, tE, [40, 1100, 1040, 1480], () => keys.forEach((k, j) => {
          const y = k.y ?? (keys.length === 1 ? 1330 : 1255 + j * 165);
          const x = k.x ?? (keys.length === 1 ? TX : TX + (j ? 50 : -50));
          label(ctx, k.text, x, y, wt(ln, k.at || k.text.split(' ')[0]) - 0.04, t, k.accent, 700 + i * 13 + j, k.maxW, k.maxSize);
        }));
      });
    },
  };
}
const NOSW = [['N', -Math.PI / 2], ['O', 0], ['S', Math.PI / 2], ['W', Math.PI]];
const verse1 = verseScene(['verse1a', 'verse1b'], [
  { keys: [{ text: 'West' }, { text: 'Nord', accent: true }], art(ctx, u, t, ln, tA) {         // compass
    const tWe = wt(ln, 'West'), tNo = wt(ln, 'Nord');
    let ang = -Math.PI / 2 + (t - tA) * 9;
    if (t >= tWe) ang = lerp(-Math.PI / 2 + (tWe - tA) * 9, Math.PI * 3, springU(U(t), U(tWe), SPRING.wobbly));
    if (t >= tNo) ang = lerp(Math.PI * 3, Math.PI * 3.5, springU(U(t), U(tNo), SPRING.wobbly));
    const p = E.outCubic(clamp((t - tA) / 0.5));
    chalkSet(ctx, compass(540, 700, 250, ang), p, { w: 6, seed: 1001 });
    NOSW.forEach(([ch, a], i) => {
      const L = anton(ch, 70);
      drawAnton(ctx, L, 540 + Math.cos(a) * 305 - L.width / 2, 700 + Math.sin(a) * 305 + L.cap / 2, { trace: p, fill: p, col: (ch === 'W' && t >= tWe && t < tNo) || (ch === 'N' && t >= tNo) ? 'accent' : 'chalk', seed: 1010 + i });
    });
  } },
  { keys: [{ text: 'London' }, { text: 'New York', accent: true }], art(ctx, u, t, ln, tA) {        // London -> New York
    const tL = wt(ln, 'London'), tN = wt(ln, 'New');
    chalkSet(ctx, LANDMARK.london().map((s) => transformPts(s, { x: 230, y: 1060, s: 0.5 })), E.outCubic(clamp((t - tA) / Math.max(0.4, tL - tA))), { w: 5, seed: 1021 });
    chalkSet(ctx, LANDMARK.newyork().map((s) => transformPts(s, { x: 820, y: 1060, s: 0.5 })), E.outCubic(clamp((t - tN + 0.2) / 0.5)), { w: 5, seed: 1025 });
    const arc = ellipsePts(525, 690, 300, 230, Math.PI * 1.05, Math.PI * 1.95, 60);
    const q = E.inOutSine(clamp((t - tL) / (tN - tL + 0.5)));
    dashes(arc, 18, 14).forEach((d, i, a) => { if ((i + 1) / a.length <= q) chalk(ctx, d, { w: 5, col: 'accent', seed: 1030 + i }); });
    if (q > 0) { const [px, py, an] = pointAt(arc, Math.min(q, 0.999)); chalkSet(ctx, plane(px, py, 1.1, an), 1, { w: 5, col: 'accent', seed: 1040 }); }
  } },
  { keys: [{ text: 'Jeden Tag', accent: true }], art(ctx, u, t, ln, tA) {                       // calendar flipping a day per beat
    const p = E.outCubic(clamp((t - tA) / 0.4));
    chalkSet(ctx, calendar(540, 720, 400), p, { w: 6, seed: 1051 });
    const day = 1 + Math.floor(Math.max(0, U(t) - U(tA)) * (t > wt(ln, 'jeden') ? 2 : 1));
    const L = anton(String(((day - 1) % 31) + 1), 230);
    const k = 1 + 0.12 * Math.exp(-(U(t) * 2 % 1) * 6);
    scaled(ctx, 540, 830, k * p, () => drawAnton(ctx, L, 540 - L.width / 2, 830, { trace: 1, fill: 1, col: t > wt(ln, 'Tag') ? 'accent' : 'chalk', seed: 1055 }));
  } },
  { keys: [{ text: 'Geld', accent: true }, { text: 'Brot' }], art(ctx, u, t, ln, tA) {               // park, money thrown like bread
    const tP = wt(ln, 'Park'), tG = wt(ln, 'Geld'), tB = wt(ln, 'Brot');
    chalkSet(ctx, tree(210, 1080, 1.05), E.outCubic(clamp((t - tA) / Math.max(0.4, tP - tA + 0.2))), { w: 5, seed: 1061 });
    chalkSet(ctx, tree(880, 1080, 0.7), E.outCubic(clamp((t - tA - 0.3) / 0.8)), { w: 4, seed: 1062 });
    bills(ctx, t, tG - 0.03, 520, 820, 7, 1065, 0.8);
    scaled(ctx, 830, 960, pop(t, tB), () => chalkSet(ctx, bread(830, 960, 1.25), 1, { w: 6, seed: 1068 }));
    for (let i = 0; i < 6; i++) {                     // crumbs (or coins) scattered on "Brot"
      const k = pop(t, tB + i * 0.05);
      if (k > 0) chalkSet(ctx, [circ2(700 + i * 50, 1060 + (i % 2) * 22, 9 * k, 8)], 1, { w: 4, col: 'accent', seed: 1070 + i });
    }
  } },
  { keys: [{ text: 'Kaviar' }, { text: 'Champagner', accent: true }], art(ctx, u, t, ln, tA) {        // caviar, bottle, glass with bubbles
    const tK = wt(ln, 'Kaviar'), tC = wt(ln, 'Champagner');
    chalk(ctx, linePts(120, 1085, 960, 1085, 16), { w: 5, p: E.outCubic(clamp((t - tA) / 0.5)), seed: 1080 });     // the table
    scaled(ctx, 270, 1000, Math.max(pop(t, tA + 0.15) * 0.85, pop(t, tK)), () => chalkSet(ctx, caviar(270, 1000, 1.35), 1, { w: 6, col: t >= tK ? 'accent' : 'chalk', seed: 1081 }));
    scaled(ctx, 610, 1060, pop(t, tC), () => chalkSet(ctx, bottle(610, 1060, 1.45, 0.22), 1, { w: 6, seed: 1083 }));
    scaled(ctx, 860, 1060, pop(t, tC + 0.15), () => chalkSet(ctx, flute(860, 1060, 1.3), 1, { w: 6, col: 'accent', seed: 1085 }));
    for (let i = 0; i < 10; i++) {
      const age = t - tC - 0.2 - (i * 0.37) % 1.6;
      if (age < 0 || age > 1.1) continue;
      const y = 1060 - 110 - age * 180, x = 860 + Math.sin(age * 9 + i) * 10;
      chalkSet(ctx, [circ2(x, y, 6 + (i % 3) * 2, 8)], 1, { w: 3, alpha: 1 - age / 1.1, seed: 1090 + i });
    }
  } },
  { keys: [{ text: 'Jeden Wunsch', accent: true }], art(ctx, u, t, ln, tA) {                     // a shooting star lands on "Wunsch"
    const tW = wt(ln, 'Wunsch');
    const q = E.inOutCubic(clamp((t - tA) / (tW - tA)));
    const path = polyPts([[110, 330], [380, 520], [540, 690]], false, 12);
    const [sx, sy] = pointAt(path, q);
    dashes(path, 16, 14).forEach((d, i, a) => { if ((i + 1) / a.length <= q) chalk(ctx, d, { w: 4, alpha: 0.7, seed: 1100 + i }); });
    const big = t >= tW ? lerp(1, 2.6, springU(U(t), U(tW), SPRING.bouncy)) : 1;
    chalkSet(ctx, star(sx, sy, 50 * big, t * 0.6), 1, { w: 6, col: t >= tW ? 'accent' : 'chalk', seed: 1110 });
    if (t >= tW) [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], i) => { const k = pop(t, tW + 0.1 + i * 0.06); if (k > 0) chalkSet(ctx, asterisk(sx + a * 190, sy + b * 170, 22 * k), 1, { w: 4, col: 'accent', seed: 1115 + i }); });
  } },
  { keys: [{ text: 'Frühstück' }, { text: 'Paris', accent: true }], art(ctx, u, t, ln) {          // breakfast in Paris
    const tF = wt(ln, 'Frühstück'), tP = wt(ln, 'Paris');
    chalkSet(ctx, LANDMARK.paris().map((s) => transformPts(s, { x: 540, y: 1010, s: 0.72 })), E.outCubic(clamp((t - tP + 0.1) / 0.6)), { w: 5, seed: 1121 });
    scaled(ctx, 240, 1060, pop(t, tF), () => chalkSet(ctx, cup(240, 1060, 1.0), 1, { w: 6, seed: 1125 }));
    for (let i = 0; i < 3; i++) {                     // steam
      const pts = []; for (let k = 0; k <= 16; k++) pts.push([215 + i * 25 + Math.sin(k * 0.7 + t * 4 + i) * 10, 920 - k * 9]);
      chalk(ctx, pts, { w: 3, alpha: 0.6 * clamp((t - tF) / 0.4), seed: 1127 + i });
    }
    scaled(ctx, 840, 1040, pop(t, tF + 0.2), () => chalkSet(ctx, croissant(840, 1040, 1.0), 1, { w: 6, col: 'accent', seed: 1130 }));
  } },
  { keys: [{ text: 'Shoppen' }, { text: 'L.A.', at: 'L.A.', accent: true }], art(ctx, u, t, ln, tA) {   // shopping bags pop on the beat
    const tS = wt(ln, 'shoppen');
    chalkSet(ctx, LANDMARK.la().map((s) => transformPts(s, { x: 540, y: 1010, s: 0.85 })), E.outCubic(clamp((t - tA) / Math.max(0.5, tS - tA))), { w: 5, alpha: t > tS ? 0.45 : 1, seed: 1150 });
    [[300, 1070, 190, 230], [540, 1090, 230, 280], [780, 1070, 190, 230]].forEach(([x, y, w, h], i) => {
      const k = pop(t, tS + i * BEAT * 0.5);
      scaled(ctx, x, y, k, () => chalkSet(ctx, bag(x, y, w, h), 1, { w: 6, col: i === 1 ? 'accent' : 'chalk', seed: 1140 + i }));
    });
  } },
]);
const verse2 = verseScene(['verse2a', 'verse2b'], [
  { keys: [{ text: 'Kreditkarten', accent: true }, { text: 'Mietwagen' }], art(ctx, u, t, ln, tA) {
    const tK = wt(ln, 'Kreditkarten'), tM = wt(ln, 'Mietwagen');
    const bump = 1 + 0.15 * wobble(U(t) - U(tK), 2.4, 5);
    scaled(ctx, 330, 640, bump, () => chalkSet(ctx, card(330, 640, 380, -0.14), E.outCubic(clamp((t - tA + 0.2) / 0.5)), { w: 6, col: t >= tK ? 'accent' : 'chalk', seed: 1201 }));
    if (t >= tM - 0.3) {
      const x = lerp(1400, 640, E.outCubic(clamp((t - tM + 0.3) / 0.5)));
      chalkSet(ctx, car(x, 1050, 1.25), 1, { w: 6, seed: 1205 });
      for (let i = 0; i < 3; i++) chalk(ctx, linePts(x + 240, 960 + i * 32, x + 360 + i * 30, 960 + i * 32, 3), { w: 4, alpha: 0.8 * (1 - clamp((t - tM) / 0.6)), seed: 1208 + i });
    }
  } },
  { keys: [{ text: 'Designerschuhe', accent: true }], art(ctx, u, t, ln, tA) {
    const tD = wt(ln, 'Designerschuhe');
    const bump = 1 + 0.12 * wobble(U(t) - U(tD), 2.4, 5);
    scaled(ctx, 540, 860, bump, () => chalkSet(ctx, heel(540, 860, 1.9), E.outCubic(clamp((t - tA + 0.1) / Math.max(0.4, tD - tA + 0.1))), { w: 7, col: t >= tD ? 'accent' : 'chalk', seed: 1211 }));
    [[260, 520], [820, 560], [300, 980], [860, 1000]].forEach(([x, y], i) => { const k = pop(t, tD + 0.15 + i * 0.08); if (k > 0) chalkSet(ctx, asterisk(x, y, 22 * k), 1, { w: 4, col: 'accent', seed: 1215 + i }); });
  } },
  { keys: [{ text: 'Manolo Blahnik', y: 1235 }, { text: 'Prada', x: 230, y: 1410, maxW: 250 }, { text: 'Gucci', x: 505, y: 1410, maxW: 250, accent: true }, { text: 'Lacoste', x: 790, y: 1410, maxW: 260 }],
    art(ctx, u, t, ln) {                                // a stack of shoe boxes, one per brand
      const ts = ['Manolo', 'Prada', 'Gucci', 'Lacoste'].map((w) => wt(ln, w));
      ts.forEach((t0, i) => {
        const f = E.outBounce(clamp((t - t0 + 0.05) / 0.35));
        if (t < t0 - 0.05) return;
        const w = 300 - i * 30, h = 100, y = 1080 - i * h - (1 - f) * 700, x = 540 + ((i % 2) - 0.5) * 30;
        chalkSet(ctx, [rrectPts(x - w / 2, y - h, w, h, 6), linePts(x - w / 2, y - h + 26, x + w / 2, y - h + 26, 6)], 1, { w: 6, col: i === 2 ? 'accent' : 'chalk', seed: 1221 + i });
      });
    } },
  { keys: [{ text: 'Kein Problem', accent: true }], art(ctx, u, t, ln, tA) {
    const tK = wt(ln, 'Kein');
    chalkSet(ctx, check(540, 640, 2.2), E.outCubic(clamp((t - tK + 0.05) / 0.3)), { w: 16, col: 'accent', seed: 1231 });
    const tS = ln.words[ln.words.length - 1].t0;        // the whole stack lands on the last word
    if (t > tS - 0.6) chalkSet(ctx, boxes(540, 1100, 4, 1.1, E.outBounce(clamp((t - tS + 0.6) / 0.6))), 1, { w: 5, seed: 1235 });
  } },
  { keys: [{ text: 'In Geld baden', at: 'Geld', accent: true }, { text: 'Pelz' }], art(ctx, u, t, ln, tA) {
    const tG = wt(ln, 'Geld');
    chalkSet(ctx, tub(540, 1030, 1.5), E.outCubic(clamp((t - tA) / 0.5)), { w: 6, seed: 1241 });
    for (let i = 0; i < 7; i++) {                     // bills poke out of the tub
      const k = pop(t, tG + i * 0.05);
      if (k <= 0) continue;
      const x = 260 + i * 92, y = 850 - (i % 2) * 30, r = (hash01(i, 3) - 0.5) * 0.9;
      scaled(ctx, x, y, k, () => chalkSet(ctx, bill(150).map((s) => transformPts(s, { x, y, r })), 1, { w: 4.5, col: i % 3 === 0 ? 'accent' : 'chalk', seed: 1245 + i }));
    }
    for (let i = 0; i < 8; i++) {
      const age = (t - tA - i * 0.3) % 1.4;
      if (t - tA < i * 0.3) continue;
      chalkSet(ctx, [circ2(320 + i * 60 + Math.sin(age * 6 + i) * 8, 800 - age * 220, 10 + (i % 3) * 4, 10)], 1, { w: 3, alpha: 1 - age / 1.4, seed: 1255 + i });
    }
  } },
  { keys: [{ text: 'Schnell fahren' }, { text: 'Einmal um die Welt', at: 'einmal', accent: true }], art(ctx, u, t, ln, tA) {
    const g = globe(540, 720, 200, 30 + t * 40, 18);
    chalkSet(ctx, [...g.outline, ...g.land], E.outCubic(clamp((t - tA) / 0.4)), { w: 5, seed: 1261 });
    const orb = ellipsePts(540, 720, 330, 120, 0, TAU, 120, -0.2);
    const q = ((t - wt(ln, 'schnell')) * 0.7) % 1;
    if (t >= wt(ln, 'schnell')) {
      const a = q * TAU, [x, y] = [540 + Math.cos(a) * 330 * Math.cos(-0.2) - Math.sin(a) * 120 * Math.sin(-0.2), 720 + Math.cos(a) * 330 * Math.sin(-0.2) + Math.sin(a) * 120 * Math.cos(-0.2)];
      if (Math.sin(a) > -0.2 || Math.hypot(x - 540, y - 720) > 200) chalkSet(ctx, car(x, y, 0.45), 1, { w: 4, col: 'accent', seed: 1265 });
      dashes(orb, 14, 12).forEach((d, i) => chalk(ctx, d, { w: 3.5, alpha: 0.6, seed: 1270 + i }));
    }
  } },
  { keys: [{ text: 'Kaufen', accent: true }, { text: 'Was sie wollte', at: 'was' }], art(ctx, u, t, ln, tA) {
    const tK = wt(ln, 'kaufen');
    chalkSet(ctx, cart(540, 1060, 1.35), E.outCubic(clamp((t - tA) / 0.5)), { w: 6, seed: 1281 });
    for (let i = 0; i < 5; i++) {                     // goods drop into the cart, one per beat
      const t0 = tK + i * BEAT;
      if (t < t0) continue;
      const f = E.outBounce(clamp((t - t0) / 0.3)), x = 330 + i * 85, y = lerp(250, 760 - (i % 2) * 40, f);
      chalkSet(ctx, i % 2 ? bag(x, y + 50, 90, 110) : [rrectPts(x - 45, y - 40, 90, 80, 6)], 1, { w: 5, col: i === 2 ? 'accent' : 'chalk', seed: 1285 + i });
    }
  } },
  { keys: [{ text: 'American Express', accent: true }], art(ctx, u, t, ln, tA) {
    const tA2 = wt(ln, 'American');
    const k = 1 + 0.15 * wobble(U(t) - U(tA2), 2.4, 5);
    scaled(ctx, 540, 740, k, () => chalkSet(ctx, card(540, 740, 600, 0.06 + 0.05 * Math.sin(t * 2)), E.outCubic(clamp((t - tA + 0.1) / Math.max(0.4, tA2 - tA + 0.1))), { w: 7, col: t >= tA2 ? 'accent' : 'chalk', seed: 1291 }));
    [[200, 470], [880, 500], [230, 1000], [860, 1010], [540, 420]].forEach(([x, y], i) => { const kk = pop(t, tA2 + 0.2 + i * 0.07); if (kk > 0) chalkSet(ctx, asterisk(x, y, (18 + 6 * Math.sin(t * 6 + i)) * kk), 1, { w: 4, col: 'accent', seed: 1295 + i }); });
  } },
]);

// ================================================================= NEW: breakdown + build (u 256..304): night, then lift-off
const GB = { cx: 540, cy: 720, R: 250 };
const NIGHT = Array.from({ length: 22 }, (_, i) => [60 + hash01(i, 41) * 960, 260 + hash01(i, 42) * 1000]).filter(([x, y]) => Math.hypot(x - GB.cx, y - GB.cy) > GB.R + 70 && Math.hypot(x - 850, y - 360) > 110);
const bdLon = (u) => 10 + Math.min(u - 256, 32) * 2 + Math.max(0, u - 288) * 2 + Math.max(0, u - 288) ** 2 * 0.9;
const breakdown = {
  art(ctx, u, t) {
    const { cx, cy, R } = GB;
    const build = clamp((u - 288) / 15);
    dustBurst(ctx, cx, cy, TS(256), t, { n: 60, spread: 520, seed: 1301, life: 1.4 });
    // stars twinkle; in the build they streak outwards (warp)
    NIGHT.forEach(([x, y], i) => {
      const k = pop(t, TS(256 + i * 0.5));
      if (k <= 0) return;
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 2.2 + i));
      if (build > 0) {
        const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), L = 8 + 140 * build ** 2;
        chalk(ctx, [[x, y], [x + (dx / d) * L, y + (dy / d) * L]], { w: 4, alpha: 0.9, seed: 1310 + i });
      } else chalkSet(ctx, asterisk(x, y, 13 * k), 1, { w: 3.5, alpha: tw, seed: 1310 + i });
    });
    chalkSet(ctx, moon(850, 360, 70), E.outCubic(prog(u, 256.5, 258.5)), { w: 6, col: 'accent', seed: 1340 });
    const g = globe(cx, cy, R, bdLon(u), 18);
    const p = E.outCubic(prog(u, 256, 258.5));
    chalkSet(ctx, g.outline, p, { w: 8, seed: 1341 });
    chalkSet(ctx, g.land, p, { w: 5, seed: 1342 });
    chalkSet(ctx, g.grid, p, { w: 3, alpha: 0.3, seed: 1343 });
    const L = linesOf('hook3');
    // line 1: a few bills drift down slowly like leaves
    const tG = wt(L[0], 'Geld');
    for (let i = 0; i < 5; i++) {
      const age = t - tG - i * 0.25;
      if (age < 0 || age > 6) continue;
      const x = 160 + i * 190 + Math.sin(age * 1.6 + i) * 60, y = 180 + age * 150, r = Math.sin(age * 1.3 + i) * 0.6;
      chalkSet(ctx, bill(140).map((s) => transformPts(s, { x, y, r, sy: Math.cos(age * 1.5 + i) })), 1, { w: 4, col: i % 2 ? 'chalk' : 'accent', alpha: 0.9, seed: 1350 + i });
    }
    // line 2: two hands hold the globe from below (until the build lifts it off)
    const tH = wt(L[1], 'Hand');
    if (t >= tH - 0.3) erased(ctx, t, TS(289), [0, 800, W, 1200], () => {
      const k = springU(U(t), U(tH - 0.3), SPRING.gentle);
      chalkSet(ctx, hand(lerp(-200, 330, k), cy + R + 40, 1.5), clamp(k * 1.5), { w: 6, seed: 1361 });
      chalkSet(ctx, hand(lerp(1280, 750, k), cy + R + 40, 1.5, true), clamp(k * 1.5), { w: 6, seed: 1365 });
    });
    // line 3 on: the plane orbits; in the build two more orbits join and everything speeds up
    const tF = wt(L[2], 'fliegen');
    const rings = [[0, -0.26], [1, 0.5], [2, -0.9]];
    rings.forEach(([j, tilt]) => {
      const t0 = j === 0 ? tF - 0.2 : TS(288 + j * 4);
      if (t < t0) return;
      const orb = ellipsePts(cx, cy, R * (1.28 + j * 0.12), R * (0.42 + j * 0.05), Math.PI * 0.95, Math.PI * 0.95 + TAU, 140, tilt);
      const pr = clamp((t - t0) / 1.2);
      dashes(orb, 16, 14).forEach((d, i, a) => { if (i / a.length < pr) chalk(ctx, d, { w: 4.5, col: j === 0 ? 'accent' : 'chalk', alpha: 0.85, seed: 1370 + j * 50 + i }); });
      const speed = 0.3 + 2.5 * build ** 2;
      const ph = (j * 0.33 + (t - t0) * speed) % 1;
      const [px, py, an] = pointAt(orb, ph);
      const a = Math.PI * 0.95 + TAU * ph;
      if (!(Math.sin(a) < -0.1 && Math.hypot(px - cx, py - cy) < R)) chalkSet(ctx, plane(px, py, 0.9, an), 1, { w: 4.5, col: 'accent', seed: 1380 + j });
    });
  },
  text(ctx, u, t) {
    const L = linesOf('hook3');
    const keys = ['Geld', 'Welt', 'Welt', 'gefällt'];
    L.forEach((ln, k) => preLine(ctx, ln, t, 1250, keys[k], k < 3 ? L[k + 1].words[0].t0 - 0.25 : TS(289.5)));
    // the delay throw on the last word, written again and again, smaller each time
    const tw = wt(L[3], 'gefällt');
    for (let k = 1; k <= 7; k++) {
      const te = tw + k * 3 * BEAT / 4;
      const p = clamp((t - te) / 0.15);
      if (p <= 0 || t > TS(303)) continue;
      const a = -Math.PI / 2 + k * 0.9;
      script(ctx, 'gefällt', GB.cx + Math.cos(a) * (GB.R + 150) - 100, GB.cy + Math.sin(a) * (GB.R + 120), 110 * 0.88 ** k, p, { col: k % 2 ? 'accent' : 'chalk', alpha: 0.95 * 0.86 ** k });
    }
  },
};

// ================================================================= NEW: outro part 1 (u 368..400): hummed bars, "Baby, du weißt Bescheid", phone, house
const outro1 = {
  art(ctx, u, t) {
    const { cx, cy, R } = G3c();
    const g = globe(cx, cy, R, 40 + (u - 394) * 3, 18);
    const p = E.outCubic(prog(u, 367.6, 369.6));
    chalkSet(ctx, g.outline, p, { w: 9, seed: 1402 });
    chalkSet(ctx, g.land, p, { w: 5, seed: 1405 });
    chalkSet(ctx, g.grid, p, { w: 3, alpha: 0.3, seed: 1409 });
    const tNur = line('outro2', 0).words[0].t0;
    // the hummed bars: music notes float up from the globe, one per beat
    for (let i = 0; i < 18; i++) {
      const t0 = TS(369 + i);
      const age = t - t0;
      if (age < 0 || age > 2.2 || t0 > TS(381)) continue;
      const x = cx + (hash01(i, 5) - 0.5) * 420 + Math.sin(age * 3 + i) * 30, y = cy - R - 20 - age * 260;
      chalkSet(ctx, note(x, y, 1.1), 1, { w: 5, col: i % 3 ? 'chalk' : 'accent', alpha: 1 - age / 2.2, seed: 1420 + i });
    }
    const L = linesOf('outro1');
    const tV = wt(L[1], 'vorbei'), tR = wt(L[1], 'ruf'), tK = wt(L[2], 'Kein');
    erased(ctx, t, tNur - 0.3, [0, 500, W, 1500].map((v, i) => (i % 2 ? v : v + (OPT.ox ?? 0))), () => {
      scaled(ctx, cx + 190, cy - R + 70, pop(t, tV), () => chalkSet(ctx, house(cx + 190, cy - R + 70, 2.1), 1, { w: 6, col: 'accent', seed: 1440 }));
      const ring = t >= tR ? Math.sin((t - tR) * 40) * 6 * Math.exp(-(t - tR) * 1.5) : 0;
      scaled(ctx, cx - 250, 1370, pop(t, tR), () => chalkSet(ctx, phone(cx - 250 + ring, 1370, 0.95, t >= tR ? 1 : 0), 1, { w: 6, seed: 1445 }));
      chalkSet(ctx, check(cx + 250, 1330, 0.95), E.outCubic(clamp((t - tK + 0.05) / 0.3)), { w: 12, col: 'accent', seed: 1450 });
    });
  },
  text(ctx, u, t) {
    const L = linesOf('outro1');
    const keys = ['Bescheid', 'vorbei', 'Ding'];
    const tNur = line('outro2', 0).words[0].t0;
    ctx.save(); ctx.translate(OPT.ox ?? 0, 0);
    L.forEach((ln, k) => preLine(ctx, ln, t, 360, keys[k], k < 2 ? L[k + 1].words[0].t0 - 0.25 : tNur - 0.35));
    ctx.restore();
  },
};

// ================================================================= 16:9 side wings
const WING = Array.from({ length: 12 }, (_, i) => {
  const side = i % 2 ? 1 : -1, k = Math.floor(i / 2);
  return { x: side < 0 ? -120 - hash01(i, 61) * 400 : W + 120 + hash01(i, 61) * 400, y: 290 + k * 200 + (hash01(i, 62) - 0.5) * 150, kind: (i * 3 + 1) % 5, seed: 1500 + i * 7 };
});
function sideWings(ctx, u, t) {
  if (SCR_W <= SCR_H) return;
  ctx.save(); ctx.setTransform(FMT);
  const kp = kickPulse(u);
  WING.forEach((d, i) => {
    const k = springU(u, 0.5 + i * 0.6, SPRING.bouncy) * (1 + 0.1 * kp);
    if (k <= 0) return;
    const a = 0.35 + 0.25 * Math.sin(t * 1.7 + i * 2.1);
    const sz = 0.55 * k;
    const strokes = d.kind === 0 ? plane(d.x, d.y, 0.55 * k, -0.4 + 0.08 * Math.sin(t + i))
      : d.kind === 1 ? heart(d.x, d.y, 1.4 * k)
      : d.kind === 2 ? note(d.x, d.y, 0.9 * k)
      : d.kind === 3 ? star(d.x, d.y, 26 * k, t * 0.3 + i)
      : asterisk(d.x, d.y, 18 * k);
    chalkSet(ctx, strokes, 1, { w: 4, alpha: a, col: i % 4 === 1 ? 'accent' : 'chalk', seed: d.seed });
  });
  ctx.restore();
}

// ================================================================= YouTube thumbnail (16:9 screen space)
function thumbnail(ctx) {
  setCamera(ctx, {});
  drawBoard(ctx);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const sx = SCR_W / 1920, sy = SCR_H / 1080; ctx.scale(sx, sy);
  const g = globe(500, 560, 360, 15, 18);
  chalkSet(ctx, g.grid, 1, { w: 4, alpha: 0.35, seed: 1601 });
  chalkSet(ctx, g.land, 1, { w: 7, seed: 1602 });
  chalkSet(ctx, g.outline, 1, { w: 13, seed: 1603 });
  const orb = ellipsePts(490, 560, 430, 140, Math.PI * 0.95, Math.PI * 0.95 + TAU, 160, -0.26);
  dashes(orb, 24, 18).forEach((d, i) => chalk(ctx, d, { w: 7, col: 'accent', alpha: 0.9, seed: 1610 + i }));
  const [px, py, an] = pointAt(orb, 0.08);
  chalkSet(ctx, plane(px, py, 2.0, an), 1, { w: 8, col: 'accent', seed: 1690 });
  const col = (str, size, y, c, track = 4) => { const L = anton(str, size, track); drawAnton(ctx, L, 1410 - L.width / 2, y, { trace: 1, fill: 1, col: c, w: size * 0.04, seed: 1700 + y }); return L; };
  col('CRO', 110, 250, 'chalk', 14);
  col('EINMAL UM', 205, 500, 'chalk');
  col('DIE WELT', 250, 790, 'accent');
  script(ctx, 'Hardstyle Remix', 1410, 960, 140, 1, { align: 'center' });
  [[120, 140], [1830, 140], [1060, 1010], [90, 960], [1860, 1000], [980, 120]].forEach(([x, y], i) => chalkSet(ctx, asterisk(x, y, 20), 1, { w: 4, alpha: 0.7, col: i % 2 ? 'accent' : 'chalk', seed: 1720 + i }));
  ctx.restore();
}

// ================================================================= sequencing + camera
const OX8 = 8 * W;
const introI = inst(intro, 0, { teaser: 'chop1' });
const countI = inst(countin, 16);
const drop1I = inst(hook1, 16);
const v1I = inst(verse1, 0);
const preI = inst(pre, 80);
const drop2I = inst(hook2, 80, {}, { exit: 'fly' });
const v2I = inst(verse2, 0);
const bdI = inst(breakdown, 0);
const climI = inst(hook2, 224, { hook2: 'hook4' }, { exit: 'push' });
const leadI = inst(leaddrop, 224, { hook2: 'hook4' });
const out1I = inst(outro1, 0, {}, { ox: OX8 });
const out2I = inst(outro, 264, { outro: 'outro2' }, { ox: OX8, noDraw: true });
const endI = inst(endcard, 264, {}, { ox: OX8 });
const SCENES = [[0, 24, introI], [24, 32, countI], [32, 64, drop1I], [64, 128, v1I], [128, 160, preI], [160, 192, drop2I], [192, 256, v2I],
  [256, 304, bdI], [304, 336, climI], [336, 368, leadI], [368, 402, out1I], [402, 416, out2I], [416, 440, endI]];
const sceneAt = (u) => SCENES.find(([a, b]) => u >= a && u < b) || SCENES[SCENES.length - 1];
const WIPES = [[23.5, 24.5, introI, countI], [63.75, 64.75, drop1I, v1I], [127.75, 128.75, v1I, preI], [191.75, 192.75, drop2I, v2I]];
const FREEZE = [[159, 160, preI], [303, 304, bdI]];          // the gaps before the drops: the drawing holds still

function camFor(u, t, layer) {
  const kp = kickPulse(u);
  const c = { x: noise1(t * 0.35, 4) * 10, y: noise1(t * 0.3, 8) * 8, s: 1, r: noise1(t * 0.2, 6) * 0.004, cx: W / 2, cy: H / 2 };
  c.s *= 1 + (u >= 304 && u < 368 ? 0.02 : 0.012) * kp * (layer === 'text' ? 0.5 : 1);
  if (u < 24) c.s *= 1 + 0.05 * prog(u, 0, 24);
  if (u >= 49 && u < 65 && layer === 'art') c.x += hook1Cam(t - 16 * BEAT);
  const shakeZone = (a, b) => {
    if (u < a || u >= b) return;
    const amp = 14 * prog(u, a, b) ** 1.5 * (layer === 'text' ? 0.35 : 1);
    c.x += amp * noise1(t * 40, 2); c.y += amp * noise1(t * 40, 3);
  };
  shakeZone(144, 159); shakeZone(288, 303);
  if (u >= 152 && u < 160 && layer === 'art') { c.cx = VP[0]; c.cy = VP[1]; c.s *= 2.2 ** E.inQuad(prog(Math.min(u, 159), 152, 159)); }
  if (u >= 256 && u < 288) c.s *= 1 + 0.05 * prog(u, 256, 288);
  if (u >= 288 && u < 304 && layer === 'art') { c.cx = GB.cx; c.cy = GB.cy; c.s *= 1.05 * 2.1 ** E.inQuad(prog(Math.min(u, 303), 288, 303)); }
  if (u >= 336) c.x -= W * tourPos(u - 224);
  return c;
}
function drawScene(ctx, S, u, t) {
  setCamera(ctx, camFor(u, t, 'art'));
  const fz = FREEZE.find(([a, b, I]) => I === S && u >= a && u < b);
  if (fz) S.art(ctx, fz[0], TS(fz[0])); else S.art(ctx, u, t);
  setCamera(ctx, camFor(u, t, 'text'));
  S.text(ctx, u, t);
}
function hangDust(ctx, u) { for (const [a, b] of FREEZE) if (u >= a && u < b) hangingDust(ctx, u - a + 79); }

M.film({
  fonts: [M.font(100, 400, 'Display'), M.font(60, 700, 'UI')],
  hits: HITS,
  samples: 8,
  async init(ctx) {
    initChalk(ctx);
    await loadGlyphs();
    LY = (await fetch('lyrics.json').then((r) => r.json())).lines;
  },
  draw(ctx, u, t) {
    if (t > 160.55) { thumbnail(ctx); return; }      // a still beyond the end: the YouTube thumbnail (render --poster 161)
    const build = (u >= 144 && u < 159) || (u >= 288 && u < 303);
    STATE.boil = build ? Math.floor(t * 12) * 7 : 0;
    STATE.wob = u >= 144 && u < 159 ? 1 + 1.5 * prog(u, 144, 159) : u >= 288 && u < 303 ? 1 + 1.5 * prog(u, 288, 303) : 1;
    setCamera(ctx, camFor(u, t, 'art'));
    drawBoard(ctx);
    const wipe = WIPES.find(([a, b]) => u >= a && u < b);
    if (wipe) {
      const [a, b, A, B] = wipe;
      const q = E.inOutCubic(prog(u, a, b));
      const yb = lerp(-260, SCR_H + 260, q), tilt = 0.12;
      const clip = (above) => {
        ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath();
        if (above) { ctx.moveTo(-10, -10); ctx.lineTo(SCR_W + 10, -10); ctx.lineTo(SCR_W + 10, yb + tilt * SCR_W / 2); ctx.lineTo(-10, yb - tilt * SCR_W / 2); }
        else { ctx.moveTo(-10, yb - tilt * SCR_W / 2); ctx.lineTo(SCR_W + 10, yb + tilt * SCR_W / 2); ctx.lineTo(SCR_W + 10, SCR_H + 10); ctx.lineTo(-10, SCR_H + 10); }
        ctx.closePath(); ctx.clip();
      };
      ctx.save(); clip(false); drawScene(ctx, A, u, t); ctx.restore();
      ctx.save(); clip(true); drawScene(ctx, B, u, t); ctx.restore();
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      const g = ctx.createLinearGradient(0, yb - 220, 0, yb);
      g.addColorStop(0, 'rgba(239,236,227,0)'); g.addColorStop(1, 'rgba(239,236,227,0.16)');
      ctx.fillStyle = g; ctx.fillRect(0, yb - 300, SCR_W, 300);
      const er = eraser(SCR_W / 2, yb - 40, SCR_W * 1.17, tilt);
      ctx.beginPath(); er[0].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
      ctx.fillStyle = '#121714'; ctx.fill();
      ctx.save(); ctx.clip(); ctx.translate(SCR_W / 2, yb - 40); ctx.rotate(tilt);
      ctx.fillStyle = '#8f8b80'; ctx.fillRect(-SCR_W * 0.65, SCR_W * 1.17 * 0.26 * 0.18, SCR_W * 1.3, SCR_W * 1.17 * 0.26 * 0.4);
      ctx.restore();
      chalkSet(ctx, er, 1, { w: 9, seed: 900 });
      ctx.restore();
    } else {
      drawScene(ctx, sceneAt(u)[2], u, t);
    }
    sideWings(ctx, u, t);
    setCamera(ctx, { x: 0, y: 0, s: 1 });
    hangDust(ctx, u);
    flash(ctx, u, 304);
    flash(ctx, u, 416);
  },
  post(ctx) {
    const R0 = Math.max(SCR_W, SCR_H);
    const g = ctx.createRadialGradient(SCR_W / 2, SCR_H / 2, R0 * 0.32, SCR_W / 2, SCR_H / 2, R0 * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${SCR_W > SCR_H ? 0.5 : 0.45})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, SCR_W, SCR_H);
  },
});
