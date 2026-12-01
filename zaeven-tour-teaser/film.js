// ZAEVEN – 2027 Tour teaser: a pure function of time. window.seek(t) paints frame t (lib/motion.js).
// Timing is in beats (u) on the measured grid (144 BPM, beats.json); docs/shotlist.md is the plan.
//
// The idea: ZAEVEN is drawn from straight strokes only. A stroke at the exact angle of the Z's diagonal
// crosses out "JASON REMIX", cuts the name in two, and becomes the Z. Each letter then draws itself,
// the camera pulls back to the word, it lights up on the drop. The E bars become the rules that carry
// "2027", the twelve cities and the end card.
import * as M from './lib/motion.js';

const { W, H, E, prog, lerp, clamp, springU, springKeys, SPRING, font, layout, glyph, fill, shake, mix, mulberry32, hash01, fitSize, bump } = M;

// ---------------------------------------------------------------- tokens
const C = { bg: '#050505', white: '#F2F2EE', dim: '#6E6E6A', dark: '#1C1C1C' };
const DISPLAY = 'Display', UI = 'UI';
const CX = 540, CY = 870;            // optical centre of the 9:16 safe area
const LX = 72, LW = 936;             // the layout column: the logo's width with 72 px margins
const S_LET = 560;                   // px per cap height while each letter fills the frame
const STIFF = { stiffness: 300, damping: 26 };   // stroke draw-on: quick, a hair of overshoot

const CITIES = ['BERLIN', 'MÜNCHEN', 'LEIPZIG', 'HAMBURG', 'KIEL', 'GELSENKIRCHEN', 'MAGDEBURG', 'KÖLN',
  'SAARBRÜCKEN', 'FRANKFURT AM MAIN', 'COTTBUS', 'POTSDAM'];
const CITY0 = 96, CITY_STEP = 2;     // first city on b96, one every 2 beats (b96..b118)

// Every accent: [beat, label, sfx, opts]. scripts/sfx.mjs voices them; picture and sound share this list.
const HITS = [
  [0, 'hook: JASON REMIX', 'thud+sub', { gain: 0.45, len: 1.2, pitch: 110, to: 40 }],
  [2, 'the stroke slashes through', 'click+whoosh', { len: 0.35, from: 5200, to: 900, peak: 0.85, gain: 0.32 }],
  [2.3, 'stroke lands', 'thud', { pitch: 120, to: 45, gain: 0.35 }],
  [4, 'the name splits along the cut', 'thud+crash', { pitch: 95, to: 40, len: 0.9, gain: 0.45 }],
  [8, 'AUS', 'tick', { gain: 0.18 }],
  [12, 'halves slide out', 'whoosh', { len: 0.7, from: 400, to: 2600, peak: 0.75, gain: 0.28 }],
  [14, 'WIRD', 'tick+sub', { gain: 0.28, len: 0.8 }],
  [20, 'the stroke grows into the Z', 'swell', { len: 1.6, gain: 0.18 }],
  [24, 'Z top bar', 'click', { gain: 0.22 }],
  [26, 'Z bottom bar', 'click', { gain: 0.22 }],
  [32, 'Λ', 'thud', { pitch: 140, to: 50, gain: 0.32 }],
  [36, 'E bar 1', 'click', { gain: 0.2, pan: -0.3 }],
  [36.25, 'E bar 2', 'click', { gain: 0.18, pan: -0.15 }],
  [36.5, 'E bar 3', 'click', { gain: 0.16 }],
  [40, 'V', 'thud', { pitch: 140, to: 50, gain: 0.32 }],
  [44, 'E bar 1', 'click', { gain: 0.2, pan: 0.3 }],
  [44.25, 'E bar 2', 'click', { gain: 0.18, pan: 0.15 }],
  [44.5, 'E bar 3', 'click', { gain: 0.16 }],
  [48, 'N', 'thud', { pitch: 140, to: 50, gain: 0.32 }],
  [52, 'pull back to the word', 'whoosh', { len: 2.2, from: 300, to: 1800, peak: 0.5, gain: 0.16 }],
  [64, 'DROP: ZAEVEN lights up', 'impact', { gain: 0.75 }],
  [68, 'echo stack', 'whoosh', { len: 0.4, from: 900, to: 3800, gain: 0.2 }],
  [72, 'bars become lines', 'whoosh', { len: 0.6, from: 3000, to: 600, gain: 0.24 }],
  [74, 'lines spread', 'click', { gain: 0.2 }],
  [76, '2', 'tick', { gain: 0.2, pitch: 'F5' }],
  [77, '0', 'tick', { gain: 0.2, pitch: 'Ab5' }],
  [78, '2', 'tick', { gain: 0.2, pitch: 'C6' }],
  [79, '7', 'tick', { gain: 0.22, pitch: 'Eb6' }],
  [80, '2027 lights up', 'thud', { pitch: 110, to: 42, gain: 0.45 }],
  [84, 'DIE', 'tick', { gain: 0.16 }],
  [84.5, 'ERSTE', 'tick', { gain: 0.16 }],
  [85, 'TOURNEE', 'tick', { gain: 0.16 }],
  [88, 'lockup: ZAEVEN', 'impact', { gain: 0.38 }],
  [90, 'TOUR', 'thud', { pitch: 120, to: 45, gain: 0.35 }],
  [94, 'lockup slides out', 'whoosh', { len: 0.5, from: 700, to: 3200, gain: 0.22 }],
  ...CITIES.map((c, i) => [CITY0 + i * CITY_STEP, c, 'click', { gain: 0.16, pan: -0.2 + 0.04 * i }]),
  [120, 'all twelve lit', 'crash', { len: 1.2, gain: 0.14 }],
  [124, 'list slides out', 'whoosh', { len: 0.6, from: 3200, to: 500, gain: 0.22 }],
  [128, 'end card', 'impact', { gain: 0.6 }],
  [130, 'rule', 'click+blip', { gain: 0.5, pitch: 'C6' }],
  [132, 'TICKETS AB FEBRUAR', 'click+thud', { gain: 0.4, pitch: 160, to: 60 }],
  [132.5, 'VORBESTELLBAR', 'click', { gain: 0.36 }],
];

// ---------------------------------------------------------------- the logo (traced vector, tools/trace_logo.py)
let LOGO = null;
async function loadLogo() {
  const j = await fetch('assets/logo/logo.json').then((r) => r.json());
  const letters = {};
  for (const l of j.letters) {
    const pts = l.parts.flat();
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const L = {
      polys: l.parts,
      paths: l.parts.map((poly) => { const p = new Path2D(); poly.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; }),
      x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys),
    };
    L.cx = (L.x0 + L.x1) / 2; L.cy = (L.y0 + L.y1) / 2;
    letters[l.name] = L;
  }
  // the Z's diagonal: its two long slanted edges -> centre line, direction, stroke thickness
  const z = letters.Z.polys[0];
  const edges = z.map((p, i) => [p, z[(i + 1) % z.length]])
    .filter(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1]; return Math.hypot(dx, dy) > 0.5 && Math.abs(dy) > 0.3 * Math.abs(dx); });
  let [a, b] = edges[0];
  let dv = [b[0] - a[0], b[1] - a[1]];
  const len = Math.hypot(...dv); dv = dv.map((v) => v / len);
  if (dv[1] < 0) dv = dv.map((v) => -v);                     // pointing down-left
  const nv = [dv[1], -dv[0]];                                // pointing down-right
  const off = edges.map(([p]) => nv[0] * p[0] + nv[1] * p[1]);
  const oc = (off[0] + off[1]) / 2;
  const diag = { dv, nv, th: Math.abs(off[0] - off[1]), qy: 0.5, qx: (oc - nv[1] * 0.5) / nv[0] };
  LOGO = { width: j.width, letters, order: ['Z', 'A', 'E1', 'V', 'E2', 'N'], diag };
}
const L_ = (n) => LOGO.letters[n];

// logo space -> screen: unit (fx, fy) lands on (sx, sy), scale s px per cap height
function toLogo(ctx, s, fx, fy, sx = CX, sy = CY) { ctx.translate(sx, sy); ctx.scale(s, s); ctx.translate(-fx, -fy); }
function fillLetter(ctx, n, color) { ctx.fillStyle = color; for (const p of L_(n).paths) ctx.fill(p); }
function fillClipped(ctx, n, color, x0, y0, x1, y1) {
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip(); fillLetter(ctx, n, color); ctx.restore();
}
// the diagonal as a band in logo units: thickness th, cut horizontally at yTop / yBot
function band(ctx, th, yTop, yBot, color) {
  const { dv, nv, qx, qy } = LOGO.diag;
  const xc = (y) => qx + ((y - qy) * dv[0]) / dv[1];
  const h = th / 2 / nv[0];
  ctx.beginPath();
  ctx.moveTo(xc(yTop) - h, yTop); ctx.lineTo(xc(yTop) + h, yTop);
  ctx.lineTo(xc(yBot) + h, yBot); ctx.lineTo(xc(yBot) - h, yBot);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}

// ---------------------------------------------------------------- the letter camera (b0..b64)
const LETTER_SHOTS = [['A', 32], ['E1', 36], ['V', 40], ['E2', 44], ['N', 48]];
const S_END = () => LW / LOGO.width;                       // the whole word across the layout column
function camera(u) {
  const Z = L_('Z');
  if (u < 28) return { s: S_LET, fx: Z.cx, fy: Z.cy };
  if (u < 32) return { s: S_LET * 1.05 ** E.inOutSine(prog(u, 28, 32)), fx: Z.cx, fy: Z.cy };
  if (u < 52) {
    let shot = LETTER_SHOTS[0];
    for (const sh of LETTER_SHOTS) if (u >= sh[1]) shot = sh;
    const Lt = L_(shot[0]);
    return { s: S_LET * 1.035 ** E.outQuad(prog(u, shot[1], shot[1] + 4)), fx: Lt.cx, fy: Lt.cy };
  }
  // pull back: log zoom about a fixed anchor, from the N to the whole word (no cut)
  const s0 = S_LET * 1.035, s1 = S_END(), r = s0 / s1;
  const N = L_('N'), cx = LOGO.width / 2, cy = 0.5;
  const ax = (cx - N.cx * r) / (1 - r), ay = (cy - N.cy * r) / (1 - r);
  const p = E.inOutCubic(prog(u, 52, 62.5));
  const s = s0 * (s1 / s0) ** p;
  return { s, fx: ax + (N.cx - ax) * (s0 / s), fy: ay + (N.cy - ay) * (s0 / s) };
}

// Each letter draws itself in its own stroke order; after its shot it is simply complete.
function drawLetter(ctx, n, u, color) {
  const Lt = L_(n);
  const pad = 0.2;
  if (n === 'Z') {
    if (u >= 28) { fillLetter(ctx, 'Z', color); return; }
    drawZ(ctx, u, color); return;
  }
  const start = { A: 32, E1: 36, V: 40, E2: 44, N: 48 }[n];
  if (u >= start + 4) { fillLetter(ctx, n, color); return; }
  if (u < start) return;
  const first = (k) => 0.3 + 0.7 * k;                       // the cut's first frame already shows ink
  if (n === 'A') {
    const p = first(springU(u, start, STIFF));
    fillClipped(ctx, n, color, Lt.x0 - pad, Lt.y1 - p * (Lt.y1 - Lt.y0) - 0.01, Lt.x1 + pad, Lt.y1 + pad);
  } else if (n === 'V') {
    const p = first(springU(u, start, STIFF));
    fillClipped(ctx, n, color, Lt.x0 - pad, Lt.y0 - pad, Lt.x1 + pad, Lt.y0 + p * (Lt.y1 - Lt.y0) + 0.01);
  } else if (n === 'E1' || n === 'E2') {
    const dir = n === 'E1' ? -1 : 1;
    Lt.paths.forEach((path, i) => {
      const k = springU(u, start - 0.1 + i * 0.25, SPRING.snappy);
      if (k <= 0) return;
      ctx.save(); ctx.translate(dir * 1.4 * (1 - k), 0); ctx.fillStyle = color; ctx.fill(path); ctx.restore();
    });
  } else if (n === 'N') {
    const p1 = first(springU(u, start, STIFF)), p2 = springU(u, start + 0.5, STIFF), p3 = springU(u, start + 1.1, STIFF);
    const stem = 0.15;
    fillClipped(ctx, n, color, Lt.x0 - pad, Lt.y1 - p1 * 1.02, Lt.x0 + stem, Lt.y1 + pad);
    if (p2 > 0) fillClipped(ctx, n, color, Lt.x0 + stem - 0.001, Lt.y0 - pad, Lt.x1 - stem + 0.001, Lt.y0 + p2 * 1.02);
    if (p3 > 0) fillClipped(ctx, n, color, Lt.x1 - stem, Lt.y1 - p3 * 1.02, Lt.x1 + pad, Lt.y1 + pad);
  }
}

// The Z: the slash (b2) is its diagonal seen thin and endless; from b20 it thickens to the real stroke
// and its ends retract to the letter, then the top bar (b24) and bottom bar (b26) draw out of it.
const SLASH_TH = 14 / S_LET;
function drawZ(ctx, u, color) {
  const Z = L_('Z'), d = LOGO.diag;
  if (u < 2) return;
  const draw = E.outCubic(prog(u, 2, 2.3));
  const k = springU(u, 20, SPRING.gentle), k2 = springU(u, 20.5, SPRING.gentle);
  const th = lerp(SLASH_TH, d.th, k);
  const yTop = lerp(-2.4, Z.y0, k2);
  const yBotFull = lerp(3.2, Z.y1, k2);
  band(ctx, th, yTop, lerp(-2.4, yBotFull, draw), color);
  if (u >= 24) {
    const p = springU(u, 24, STIFF);
    fillClipped(ctx, 'Z', color, Z.x1 - p * (Z.x1 - Z.x0) - 0.02, Z.y0 - 0.1, Z.x1 + 0.1, 0.16);
  }
  if (u >= 26) {
    const p = springU(u, 26, STIFF);
    fillClipped(ctx, 'Z', color, Z.x0 - 0.1, 0.84, Z.x0 + p * (Z.x1 - Z.x0) + 0.02, Z.y1 + 0.1);
  }
}

// ---------------------------------------------------------------- type helpers
// Per-glyph rise from behind a baseline mask (the type's own baseline + descender).
function rise(ctx, u, str, x, base, f, track, color, u0, stagger = 0.04, cfg = SPRING.snappy, maskY = null) {
  const L = layout(ctx, str, f, track);
  const my = maskY ?? base + L.desc + 2;
  ctx.save();
  ctx.beginPath(); ctx.rect(-3000, -3000, 9000, my + 3000); ctx.clip();
  L.glyphs.forEach((g, j) => {
    const k = springU(u, u0 + j * stagger, cfg);
    if (k <= 0) return;
    glyph(ctx, g.ch, x + g.cx, base + (1 - k) * (L.asc + L.desc + 12), f, color);
  });
  ctx.restore();
  return L;
}
// tracking that makes str exactly `width` wide (justified to the layout column)
function justify(ctx, str, f, width) {
  const n = [...str].length;
  return (width - layout(ctx, str, f, 0).width) / (n - 1);
}
const CACHE = {};

// ---------------------------------------------------------------- 1-6: JASON REMIX, the cut, AUS ... WIRD
function sceneIntro(ctx, u) {
  const d = LOGO.diag, Z = L_('Z');
  // the cut line in screen space: the diagonal's centre line under the letter camera
  const qs = [CX + S_LET * (d.qx - Z.cx), CY + S_LET * (d.qy - Z.cy)];
  if (!CACHE.name) {
    const size = Math.min(fitSize(ctx, 'JASON', 900, DISPLAY, 858, 400, -0.02), fitSize(ctx, 'REMIX', 900, DISPLAY, 858, 400, -0.02));
    CACHE.name = { size, f: font(size, 900, DISPLAY), track: -0.02 * size };
  }
  const { size, f, track } = CACHE.name;
  const b1 = 800, b2 = b1 + size * 0.9;
  // the halves: slide along the cut (A up-right, B down-left) and open a gap across it
  const split = springU(u, 4, SPRING.bouncy);
  const drift = E.inOutSine(prog(u, 4, 12));
  const exit = E.inBack(prog(u, 12, 13.6), 1.2);
  const slide = 26 * split + 50 * drift + 2300 * exit;
  const gap = 16 * split + 26 * drift;
  const zoom = 1.06 ** E.inOutSine(prog(u, 0, 12));
  const [dx, dy] = d.dv, [nx, ny] = d.nv;
  const halves = [
    { side: -1, ox: -dx * slide - nx * gap, oy: -dy * slide - ny * gap },
    { side: 1, ox: dx * slide + nx * gap, oy: dy * slide + ny * gap },
  ];
  if (u < 14) {
    for (const hf of halves) {
      ctx.save();
      if (u >= 4) {      // clip to this side of the cut line (a huge quad)
        const far = 4000;
        ctx.beginPath();
        ctx.moveTo(qs[0] - dx * far, qs[1] - dy * far); ctx.lineTo(qs[0] + dx * far, qs[1] + dy * far);
        ctx.lineTo(qs[0] + dx * far + hf.side * nx * far, qs[1] + dy * far + hf.side * ny * far);
        ctx.lineTo(qs[0] - dx * far + hf.side * nx * far, qs[1] - dy * far + hf.side * ny * far);
        ctx.closePath(); ctx.clip();
        ctx.translate(hf.ox, hf.oy);
      } else if (hf.side === 1) { ctx.restore(); continue; }    // before the cut: draw the name once
      M.zoomAbout(ctx, zoom, qs[0], qs[1]);
      rise(ctx, u, 'JASON', LX, b1, f, track, C.white, -0.62, 0.035, SPRING.gentle);
      rise(ctx, u, 'REMIX', LX, b2, f, track, C.white, -0.5, 0.035, SPRING.gentle);
      // AUS sits over the name's top-left and leaves with the upper half
      if (u >= 7.8) rise(ctx, u, 'AUS', LX + 4, b1 - size * 0.78 - 40, font(76, 500, UI), 0.3 * 76, C.white, 8, 0.06, SPRING.snappy);
      ctx.restore();
    }
  }
  // WIRD: the hinge of the sentence, big and light, under the line
  if (u >= 13.8 && u < 22) {
    const out = E.inBack(prog(u, 20, 21.2), 1.4);
    ctx.save(); ctx.translate(dx * 1500 * out, dy * 1500 * out);
    rise(ctx, u, 'WIRD', 300, 1250, font(150, 300, DISPLAY), 0.3 * 150, C.white, 14, 0.07, SPRING.gentle);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- 7-13: the letters (logo world under the camera)
function sceneLetters(ctx, u) {
  const cam = camera(u);
  ctx.save();
  toLogo(ctx, cam.s, cam.fx, cam.fy);
  // b62.5-63.5 the lit word powers down; half a beat of silence; on b64 it comes back on
  const off = E.inQuad(prog(u, 62.4, 63.5));
  const col = u < 52 ? C.white : mix(C.white, C.dark, off);
  for (const n of LOGO.order) drawLetter(ctx, n, u, col);
  ctx.restore();
}

// ---------------------------------------------------------------- 14-15: the drop, the echo stack
const kickPulse = (u) => (u >= 64 && u < 128 ? Math.exp(-(u - Math.floor(u)) * 7) : 0);
function logoWord(ctx, x, y, s, color, letterFn = null) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  for (const n of LOGO.order) {
    if (letterFn) { ctx.save(); if (letterFn(ctx, n) === false) { ctx.restore(); continue; } }
    fillLetter(ctx, n, color);
    if (letterFn) ctx.restore();
  }
  ctx.restore();
}
function sceneDrop(ctx, u) {
  const s = S_END();
  const pulse = 1 + 0.014 * kickPulse(u);
  ctx.save();
  shake(ctx, u, 64, 16, 7, 0.18);
  M.zoomAbout(ctx, pulse, CX, CY);
  const top = CY - s / 2;
  if (u < 68) {
    // on every kick an echo of the word kicks out above and below and dies away (the stack to come)
    const ph = u - Math.floor(u), k = Math.exp(-ph * 4.5);
    if (u >= 64.9) {
      for (const [row, g] of [[1, 0.55], [2, 0.28]]) {
        const off = s * 1.9 * row * (0.82 + 0.18 * E.outCubic(Math.min(1, ph * 3)));
        const col = mix(C.bg, C.white, g * k);
        logoWord(ctx, LX, top - off, s, col); logoWord(ctx, LX, top + off, s, col);
      }
    }
    logoWord(ctx, LX, top, s, C.white); ctx.restore(); return;
  }
  // echo stack: the word repeats up and down, one row per beat, brightest in the middle
  const sp = s * 1.9;
  const spread = springU(u, 68, SPRING.bouncy) - springU(u, 71.2, SPRING.snappy);
  const scroll = springKeys(u, [[68, 0], [69, 1], [70, 2], [71, 3]], SPRING.snappy);
  const rows = [];
  if (sp * spread < 1.5) { logoWord(ctx, LX, top, s, C.white); ctx.restore(); return; }   // collapsed: one word, not 18 stacked copies
  for (let k = -7; k <= 10; k++) {
    const y = top + (k - scroll) * sp * spread;
    const dist = Math.abs(y - top) / (4.6 * sp);
    if (dist >= 1) continue;
    rows.push([dist, y]);
  }
  rows.sort((a, b) => b[0] - a[0]);
  for (const [dist, y] of rows) logoWord(ctx, LX, y, s, mix(C.white, C.bg, Math.min(1, dist * 1.15)));
  ctx.restore();
}

// ---------------------------------------------------------------- 16-19: lines, 2027, DIE ERSTE TOURNEE, ZAEVEN 2027 TOUR
function layout2027(ctx) {
  if (CACHE.y2027) return CACHE.y2027;
  const size = fitSize(ctx, '2027', 200, DISPLAY, LW, 600, 0);
  const f = font(size, 200, DISPLAY);
  const L = layout(ctx, '2027', f, 0);
  const tf = font(Math.round(size * 0.5), 200, DISPLAY);
  const tt = justify(ctx, 'TOUR', tf, LW);
  const TL = layout(ctx, 'TOUR', tf, tt);
  const top = 600, base = top + 44 + L.asc, mid = base + 42;
  const sub = mid + 36 + 42, bot = sub + 34;
  const tbase = mid + 40 + TL.asc, tbot = tbase + 40;
  CACHE.y2027 = { size, f, L, tf, tt, TL, top, base, mid, sub, bot, tbase, tbot, logoTop: top - 44 - S_END() };
  return CACHE.y2027;
}
function sceneLines(ctx, u) {
  const s = S_END(), top0 = CY - s / 2;
  M.zoomAbout(ctx, 1 + 0.01 * kickPulse(u) * (1 - prog(u, 90, 92)), CX, CY);
  const Y = layout2027(ctx);
  const E1 = L_('E1'), E2 = L_('E2');
  const out = E.inCubic(prog(u, 94, 95.1));          // the lockup leaves upwards
  const lift = -1500 * out;
  // the other letters leave: Z, Λ up, V, N down (b72)
  const gone = (n, i) => E.inBack(prog(u, 72 + i * 0.07, 73.2 + i * 0.07), 1.3) * (n === 'Z' || n === 'A' ? -1100 : 1100);
  if (u < 74.5) {
    ctx.save(); ctx.translate(LX, top0); ctx.scale(s, s);
    ['Z', 'A', 'V', 'N'].forEach((n, i) => { ctx.save(); ctx.translate(0, gone(n, i) / s); fillLetter(ctx, n, C.white); ctx.restore(); });
    ctx.restore();
  }
  // the six bars -> three full-width rules -> they spread to frame 2027
  const ext = E.inOutCubic(prog(u, 72.4, 74.2));
  const spread = springU(u, 74, SPRING.gentle);
  const lock = springU(u, 88, SPRING.gentle);        // the bottom rule makes room for TOUR
  const toList = springU(u, 94.3, SPRING.snappy);     // ... and then becomes the top rule of the city list
  const targets = [Y.top, Y.mid, lerp(Y.bot, Y.tbot, lock)];
  for (let r = 0; r < 3; r++) {
    const b1 = E1.polys[r], b2 = E2.polys[r];
    const y0 = top0 + s * b1[0][1], y1 = top0 + s * b1[2][1];
    const th0 = y1 - y0, th = lerp(th0, 6, spread);
    let yc = lerp((y0 + y1) / 2, targets[r], spread);
    let dy = lift * (r === 2 ? 0 : 1);
    if (r === 2) yc = lerp(yc, 280, toList);
    const ex1 = LX + s * E1.x1, ex0 = LX + s * E1.x0, fx0 = LX + s * E2.x0, fx1 = LX + s * E2.x1;
    const midX = (ex1 + fx0) / 2;
    const L0 = lerp(ex0, -20, ext), R0 = lerp(ex1, midX + 1, ext);
    const L1 = lerp(fx0, midX - 1, ext), R1 = lerp(fx1, W + 20, ext);
    ctx.fillStyle = C.white;
    ctx.fillRect(L0, yc - th / 2 + dy, R0 - L0, th);
    ctx.fillRect(L1, yc - th / 2 + dy, R1 - L1, th);
  }
  if (u < 75.8) return;
  ctx.save(); ctx.translate(0, lift);
  // 2027 rises out of the middle rule one digit per beat (grey), and lights up white on b80
  const lit = springU(u, 79.95, SPRING.snappy);
  rise(ctx, u, '2027', LX + (LW - Y.L.width) / 2, Y.base, Y.f, 0, mix(C.dim, C.white, lit), 75.9, 1, SPRING.snappy, Y.mid - 3);
  // DIE ERSTE TOURNEE, word by word; drops back behind the rule on b88
  if (u < 89.5) {
    const sf = font(58, 500, UI), st = 0.24 * 58;
    const drop = E.inBack(prog(u, 88, 88.7), 1.3) * 140;
    const botNow = lerp(Y.bot, Y.tbot, lock);           // it sinks behind the bottom rule as that moves down
    ctx.save(); ctx.beginPath(); ctx.rect(0, Y.mid + 4, W, botNow - 3 - (Y.mid + 4)); ctx.clip(); ctx.translate(0, drop);
    let x = LX;
    ['DIE', 'ERSTE', 'TOURNEE'].forEach((w, i) => {
      const Lw = rise(ctx, u, w, x, Y.sub, sf, st, C.white, 84 + i * 0.5, 0.03, SPRING.snappy, Y.sub + 12);
      x += Lw.width + st + 30;
    });
    ctx.restore();
  }
  // ZAEVEN draws itself above the top rule (b88), TOUR lands under 2027 (b90)
  if (u >= 88) {
    ctx.save(); ctx.translate(LX, Y.logoTop); ctx.scale(s, s);
    LOGO.order.forEach((n, i) => {
      const k = springU(u, 87.9 + i * 0.09, SPRING.snappy);
      if (k <= 0) return;
      const Lt = L_(n);
      ctx.save(); ctx.beginPath(); ctx.rect(Lt.x0 - 0.2, -0.3, Lt.x1 - Lt.x0 + 0.4, 1.32); ctx.clip();
      ctx.translate(0, (1 - k) * 1.25); fillLetter(ctx, n, C.white); ctx.restore();
    });
    ctx.restore();
  }
  if (u >= 89.8) rise(ctx, u, 'TOUR', LX, Y.tbase, Y.tf, Y.tt, C.white, 89.85, 0.07, SPRING.gentle, Y.mid + 60 + Y.TL.asc);
  ctx.restore();
}

// ---------------------------------------------------------------- 20: the twelve cities
const ROW0 = 280, ROW_H = 99;
function sceneCities(ctx, u) {
  if (!CACHE.city) {
    const size = Math.min(64, fitSize(ctx, 'FRANKFURT AM MAIN', 500, UI, 788, 64, 0.05));
    CACHE.city = { sf: font(size, 500, UI), st: 0.05 * size };
  }
  const { sf, st } = CACHE.city, nf = font(30, 500, UI), nt = 0.12 * 30;
  // the top rule arrived from the lockup; it leaves with the list
  const exitAll = (i) => -1250 * E.inCubic(prog(u, 125 + i * 0.13, 125.9 + i * 0.13));
  ctx.fillStyle = C.white;
  if (u >= 96) ctx.fillRect(exitAll(-1) - 20, ROW0 - 3, W + 40, 6);
  const shown = Math.floor((u - CITY0) / CITY_STEP);
  const allLit = springU(u, 119.9, SPRING.snappy);
  CITIES.forEach((city, i) => {
    const b = CITY0 + i * CITY_STEP;
    if (u < b - 0.15) return;
    const rowTop = ROW0 + i * ROW_H, base = rowTop + 72, line = rowTop + ROW_H;
    const ox = exitAll(i);
    // the newest city is white; the ones before step back to grey, until all twelve light up on b120
    const back = i < shown ? springU(u, CITY0 + (i + 1) * CITY_STEP, SPRING.snappy) : 0;
    const col = mix(C.white, C.dim, clamp(back * (1 - allLit)));
    ctx.save(); ctx.translate(ox, 0);
    rise(ctx, u, String(i + 1).padStart(2, '0'), LX, base - 2, nf, nt, C.dim, b - 0.1, 0.05, SPRING.snappy, base + 6);
    rise(ctx, u, city, LX + 70, base, sf, st, col, b - 0.15, 0.022, SPRING.snappy, base + 14);
    const draw = E.outCubic(prog(u, b, b + 0.9));
    ctx.fillStyle = mix(C.white, '#3A3A38', clamp(back * (1 - allLit)));
    ctx.fillRect(LX, line - 1.5, LW * draw, 3);
    ctx.restore();
  });
}

// ---------------------------------------------------------------- 21: end card
function sceneEnd(ctx, u) {
  const s = S_END();
  M.zoomAbout(ctx, 1.035 ** prog(u, 128, 144), CX, CY);     // a slow push keeps the held card alive
  const top = 600;
  const land = springU(u, 127.9, SPRING.snappy);
  const beat = (b) => bump(u, b + 0.08, 0.28);
  const heart = 0.012 * (beat(132) + 0.6 * beat(132.5) + beat(136) + 0.6 * beat(136.5) + beat(140) + 0.6 * beat(140.5));
  const sc = lerp(1.07, 1, land) + heart;
  ctx.save(); M.zoomAbout(ctx, sc, LX + LW / 2, top + s / 2);
  logoWord(ctx, LX, top, s, C.white);
  ctx.restore();
  const tf = font(116, 300, DISPLAY);
  if (!CACHE.endTrack) CACHE.endTrack = justify(ctx, '2027 TOUR', tf, LW);
  const tb = top + s + 46 + layout(ctx, '2027', tf, 0).asc;
  rise(ctx, u, '2027 TOUR', LX, tb, tf, CACHE.endTrack, C.white, 128.4, 0.045, SPRING.gentle);
  const rule = tb + 48;
  ctx.fillStyle = C.white;
  ctx.fillRect(LX, rule - 1.5, LW * E.outCubic(prog(u, 130, 131.2)), 3);
  const uf = font(64, 500, UI), ut = 0.12 * 64;
  rise(ctx, u, 'TICKETS AB FEBRUAR', LX, rule + 112, uf, ut, C.white, 132, 0.03, SPRING.snappy);
  rise(ctx, u, 'VORBESTELLBAR', LX, rule + 200, uf, ut, C.white, 132.5, 0.03, SPRING.snappy);
}

// ---------------------------------------------------------------- post: bloom, the one flash, grain, vignette
let SMALL = null, SCTX = null, BLUR = null, BCTX = null, GRAIN = [], VIG = null;
function bloomAmount(u) {
  let b = 0.14;
  b += 0.5 * Math.exp(-Math.max(0, u - 2.2) * 3) * (u >= 2 ? 1 : 0);
  b += 0.25 * bump(u, 24, 1.5) + 0.25 * bump(u, 26, 1.5);
  if (u >= 64 && u < 128) b += 0.7 * Math.exp(-(u - 64) * 1.2) + 0.16 * kickPulse(u);
  if (u >= 128) b += 0.55 * Math.exp(-(u - 128) * 1.5);
  return b;
}
function initPost() {
  SMALL = document.createElement('canvas'); SMALL.width = W / 4; SMALL.height = H / 4;
  SCTX = SMALL.getContext('2d');
  BLUR = document.createElement('canvas'); BLUR.width = W / 4; BLUR.height = H / 4;
  BCTX = BLUR.getContext('2d');
  for (let g = 0; g < 4; g++) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d'), img = c.createImageData(256, 256), r = mulberry32(1000 + g);
    for (let i = 0; i < img.data.length; i += 4) { const v = r() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    c.putImageData(img, 0, 0);
    GRAIN.push(cv);
  }
  VIG = document.createElement('canvas'); VIG.width = W; VIG.height = H;
  const vc = VIG.getContext('2d');
  const gr = vc.createRadialGradient(W / 2, H * 0.46, H * 0.28, W / 2, H * 0.46, H * 0.72);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.6)');
  vc.fillStyle = gr; vc.fillRect(0, 0, W, H);
}
function post(ctx, u, t) {
  // bloom: quarter-res blur of the frame, added back
  SCTX.globalCompositeOperation = 'copy';
  SCTX.drawImage(ctx.canvas, 0, 0, W / 4, H / 4);
  BCTX.globalCompositeOperation = 'copy';
  BCTX.filter = 'blur(5px)'; BCTX.drawImage(SMALL, 0, 0); BCTX.filter = 'none';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = clamp(bloomAmount(u), 0, 1);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(BLUR, 0, 0, W, H);
  ctx.restore();
  // the one full-frame flash: the drop
  if (u >= 64 && u < 65) {
    ctx.save(); ctx.globalAlpha = 0.9 * Math.exp(-(u - 64) * 9); ctx.fillStyle = C.white; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  ctx.drawImage(VIG, 0, 0);
  // grain at 30 fps, seeded
  const fr = Math.floor(t * 30);
  const g = GRAIN[fr % 4];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.03;
  ctx.translate(-Math.floor(hash01(fr, 3) * 256), -Math.floor(hash01(fr, 5) * 256));
  ctx.fillStyle = ctx.createPattern(g, 'repeat'); ctx.fillRect(0, 0, W + 256, H + 256);
  ctx.restore();
}

// ---------------------------------------------------------------- the film
M.film({
  fonts: [font(100, 900, DISPLAY), font(100, 300, DISPLAY), font(100, 200, DISPLAY), font(40, 500, UI)],
  hits: HITS,
  async init() { await loadLogo(); initPost(); },
  draw(ctx, u) {
    fill(ctx, C.bg);
    if (u < 20) { sceneIntro(ctx, u); ctx.save(); const c = camera(u); toLogo(ctx, c.s, c.fx, c.fy); drawZ(ctx, u, C.white); ctx.restore(); }
    else if (u < 64) sceneLetters(ctx, u);
    else if (u < 72) sceneDrop(ctx, u);
    else if (u < 96) { sceneLines(ctx, u); if (u >= 95) sceneCities(ctx, u); }
    else if (u < 128) sceneCities(ctx, u);
    else sceneEnd(ctx, u);
  },
  post,
});
