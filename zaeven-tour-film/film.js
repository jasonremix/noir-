// ZAEVEN – 2027 Tour (YouTube film, 6:00, 16:9): a pure function of time. window.seek(t) paints frame t.
// Timing is in beats (u) on the measured grid (144 BPM, beats.json); docs/shotlist.md is the plan.
// The teaser's idea, given room: ZAEVEN is drawn from straight strokes only, and so is the whole film.
import * as M from './lib/motion.js';

const { W, H, E, prog, lerp, clamp, springU, springKeys, SPRING, font, layout, glyph, fill, shake, mix, mulberry32, hash01, fitSize, bump } = M;

// ---------------------------------------------------------------- tokens
const C = { bg: '#050505', white: '#F2F2EE', dim: '#6E6E6A', grey: '#2E2E2C', dark: '#1A1A1A', line: '#3A3A38' };
const DISPLAY = 'Display', UI = 'UI';
const CX = W / 2, CY = H / 2;
const LX = 150, LW = W - 300;                // the layout column (1620 px)
const S_LET = 640;                           // px per cap height while one letter fills the frame
const STIFF = { stiffness: 300, damping: 26 };
const CACHE = {};

const CITIES = ['BERLIN', 'MÜNCHEN', 'LEIPZIG', 'HAMBURG', 'KIEL', 'GELSENKIRCHEN', 'MAGDEBURG', 'KÖLN',
  'SAARBRÜCKEN', 'FRANKFURT AM MAIN', 'COTTBUS', 'POTSDAM'];
const TOUR0 = 448, CH = 16;                  // one city every 16 beats, b448..b640
const OVER0 = 640;

// ---------------------------------------------------------------- hits (every accent has a sound: sfx.mjs)
const HITS = [
  [0, 'hook: the old name, huge', 'thud+sub', { gain: 0.45, len: 1.2, pitch: 110, to: 40 }],
  [8, 'macro cut SON', 'click', { gain: 0.22 }],
  [16, 'macro cut REM', 'click', { gain: 0.22 }],
  [24, 'macro cut IX', 'click', { gain: 0.22 }],
  [32, 'pull back to the name', 'whoosh', { len: 2.4, from: 300, to: 2000, peak: 0.6, gain: 0.16 }],
  [48, 'the stroke slashes through', 'click+whoosh', { len: 0.35, from: 5200, to: 900, peak: 0.85, gain: 0.32 }],
  [48.3, 'stroke lands', 'thud', { pitch: 120, to: 45, gain: 0.35 }],
  [52, 'the name splits along the cut', 'thud+crash', { pitch: 95, to: 40, len: 0.9, gain: 0.45 }],
  [56, 'AUS', 'tick', { gain: 0.2 }],
  [72, 'halves slide out', 'click+whoosh', { len: 0.7, from: 400, to: 2600, peak: 0.75, gain: 0.28 }],
  [80, 'WIRD', 'tick+sub', { gain: 0.28, len: 0.8 }],
  [88, 'the stroke grows into the Z', 'click+swell', { len: 1.6, gain: 0.26 }],
  [96, 'Z top bar', 'click', { gain: 0.24 }],
  [100, 'Z bottom bar', 'click', { gain: 0.24 }],
  [112, 'ghost Zs', 'click+whoosh', { len: 0.8, from: 600, to: 3000, gain: 0.34 }],
  [208, 'pull back to the word', 'whoosh', { len: 3.0, from: 300, to: 1800, peak: 0.5, gain: 0.14 }],
  [256, 'DROP 1: ZAEVEN lights up', 'impact', { gain: 0.75 }],
  [272, 'echo stack', 'whoosh', { len: 0.4, from: 900, to: 3800, gain: 0.2 }],
  [304, 'line field', 'click', { gain: 0.22 }],
  [348, 'the word is cut', 'click+thud', { gain: 0.32, pitch: 130, to: 50 }],
  [352, 'bars become lines', 'whoosh', { len: 0.6, from: 3000, to: 600, gain: 0.24 }],
  [360, 'lines spread', 'click', { gain: 0.2 }],
  [400, '2027 lights up', 'thud', { pitch: 110, to: 42, gain: 0.45 }],
  [404, 'DIE', 'tick', { gain: 0.18 }], [405, 'ERSTE', 'tick', { gain: 0.18 }], [406, 'TOURNEE', 'tick', { gain: 0.18 }],
  [416, 'lockup: ZAEVEN', 'impact', { gain: 0.36 }],
  [418, 'TOUR', 'click+thud', { pitch: 120, to: 45, gain: 0.42 }],
  [432, 'lockup leaves', 'click+whoosh', { len: 0.5, from: 700, to: 3200, gain: 0.22 }],
  [433, '12 STÄDTE', 'thud', { pitch: 120, to: 45, gain: 0.3 }],
  [444, 'tour line', 'click', { gain: 0.22 }],
  [640, 'all twelve', 'click+thud', { pitch: 150, to: 55, gain: 0.36 }],
  [656, 'all twelve lit', 'crash', { len: 1.2, gain: 0.14 }],
  [664, 'TERMINE FOLGEN', 'click', { gain: 0.24 }],
  [692, 'list leaves', 'click+whoosh', { len: 1.2, from: 3200, to: 500, gain: 0.2 }],
  [704, 'FINALE: ZAEVEN', 'impact', { gain: 0.75 }],
  [720, 'city ticker', 'whoosh', { len: 0.5, from: 700, to: 3000, gain: 0.2 }],
  [752, 'line field', 'click', { gain: 0.22 }],
  [784, 'parts snap home', 'impact', { gain: 0.34 }],
  [786, '2027', 'thud', { pitch: 110, to: 42, gain: 0.36 }],
  [788, 'TOUR', 'thud', { pitch: 120, to: 45, gain: 0.32 }],
  [800, 'end card', 'impact', { gain: 0.6 }],
  [803, 'rule', 'click+blip', { gain: 0.42, pitch: 'C6' }],
  [804, 'TICKETS AB FEBRUAR', 'click+thud', { gain: 0.5, pitch: 160, to: 60 }],
  [804.5, 'VORBESTELLBAR', 'click', { gain: 0.46 }],
  [806, 'TERMINE FOLGEN', 'click+blip', { gain: 0.42, pitch: 'F5' }],
];
const LETTER_SHOTS = [['A', 128], ['E1', 144], ['V', 160], ['E2', 176], ['N', 192]];
for (const [n, b] of LETTER_SHOTS) {
  if (n.startsWith('E')) [0, 0.25, 0.5].forEach((o, i) => HITS.push([b + o, `${n} bar ${i + 1}`, 'click', { gain: 0.2 - 0.02 * i, pan: n === 'E1' ? -0.3 : 0.3 }]));
  else HITS.push([b, n, 'thud', { pitch: 140, to: 50, gain: 0.32 }]);
  HITS.push([b + 8, `${n} construction lines`, 'tick+whoosh', { len: 0.3, from: 2000, to: 6000, gain: 0.16 }]);
}
[288, 292, 296, 300].forEach((b) => HITS.push([b, 'splinters rearrange', 'whoosh', { len: 0.3, from: 1200, to: 4000, gain: 0.2 }]));
[768, 772, 776, 780].forEach((b) => HITS.push([b, 'splinters rearrange', 'whoosh', { len: 0.3, from: 1200, to: 4000, gain: 0.2 }]));
['Z', 'A', 'E1', 'V', 'E2', 'N'].forEach((n, i) => {
  HITS.push([320 + 4 * i, `macro ${n}`, 'thud', { pitch: 150, to: 60, gain: 0.24 }]);
  HITS.push([736 + 2 * i, `macro ${n}`, 'thud', { pitch: 150, to: 60, gain: 0.22 }]);
});
[0, 1, 2, 3].forEach((j) => HITS.push([384 + 4 * j, `digit ${j + 1}`, 'click+blip', { gain: 0.36, pitch: ['F5', 'Ab5', 'C6', 'Eb6'][j] }]));
CITIES.forEach((c, i) => {
  const b = TOUR0 + CH * i;
  HITS.push([b, c, 'click+thud', { gain: 0.26, pitch: 150, to: 55 }]);
  HITS.push([b + 6.5, `${c} underline`, 'tick', { gain: 0.16 }]);
  HITS.push([b + 14, `${c} leaves`, 'whoosh', { len: 0.4, from: 2500, to: 700, gain: 0.16 }]);
  if (i > 0) HITS.push([OVER0 + i, `list: ${c}`, 'tick', { gain: 0.16, pitch: 2400 + 120 * i }]);
});
HITS.sort((a, b) => a[0] - b[0]);

// ---------------------------------------------------------------- the logo (traced vector)
let LOGO = null, PARTS = [];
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
  const z = letters.Z.polys[0];
  const edges = z.map((p, i) => [p, z[(i + 1) % z.length]])
    .filter(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1]; return Math.hypot(dx, dy) > 0.5 && Math.abs(dy) > 0.3 * Math.abs(dx); });
  const [a, b] = edges[0];
  let dv = [b[0] - a[0], b[1] - a[1]];
  const len = Math.hypot(...dv); dv = dv.map((v) => v / len);
  if (dv[1] < 0) dv = dv.map((v) => -v);
  const nv = [dv[1], -dv[0]];
  const off = edges.map(([p]) => nv[0] * p[0] + nv[1] * p[1]);
  const oc = (off[0] + off[1]) / 2;
  LOGO = { width: j.width, letters, order: ['Z', 'A', 'E1', 'V', 'E2', 'N'],
    diag: { dv, nv, th: Math.abs(off[0] - off[1]), qy: 0.5, qx: (oc - nv[1] * 0.5) / nv[0] } };
  for (const n of LOGO.order) {
    const Lt = letters[n];
    Lt.polys.forEach((poly, i) => {
      const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
      PARTS.push({ n, path: Lt.paths[i], cx: (Math.min(...xs) + Math.max(...xs)) / 2, cy: (Math.min(...ys) + Math.max(...ys)) / 2 });
    });
  }
}
const L_ = (n) => LOGO.letters[n];
const S_WORD = () => LW / LOGO.width;       // the whole word across the column: 130 px cap

function toLogo(ctx, s, fx, fy, sx = CX, sy = CY) { ctx.translate(sx, sy); ctx.scale(s, s); ctx.translate(-fx, -fy); }
function fillLetter(ctx, n, color) { ctx.fillStyle = color; for (const p of L_(n).paths) ctx.fill(p); }
function fillClipped(ctx, n, color, x0, y0, x1, y1) {
  ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip(); fillLetter(ctx, n, color); ctx.restore();
}
function band(ctx, th, yTop, yBot, color) {
  const { dv, nv, qx, qy } = LOGO.diag;
  const xc = (y) => qx + ((y - qy) * dv[0]) / dv[1];
  const h = th / 2 / nv[0];
  ctx.beginPath();
  ctx.moveTo(xc(yTop) - h, yTop); ctx.lineTo(xc(yTop) + h, yTop);
  ctx.lineTo(xc(yBot) + h, yBot); ctx.lineTo(xc(yBot) - h, yBot);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
// the whole word, top-left at (x, y), cap s; xf(part, i) -> {dx, dy, rot} for the splinter scenes
function word(ctx, x, y, s, color, xf = null) {
  ctx.fillStyle = color;
  PARTS.forEach((p, i) => {
    ctx.save();
    ctx.translate(x + s * p.cx, y + s * p.cy);
    if (xf) { const o = xf(p, i); ctx.translate(o.dx, o.dy); ctx.rotate(o.rot); }
    ctx.scale(s, s); ctx.translate(-p.cx, -p.cy);
    ctx.fill(p.path);
    ctx.restore();
  });
}
const wordTop = () => CY - S_WORD() / 2;

// ---------------------------------------------------------------- type helpers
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
function justify(ctx, str, f, width) {
  const n = [...str].length;
  return (width - layout(ctx, str, f, 0).width) / (n - 1);
}
function drawText(ctx, str, x, base, f, track, color) {
  const L = layout(ctx, str, f, track);
  L.glyphs.forEach((g) => glyph(ctx, g.ch, x + g.cx, base, f, color));
  return L;
}
const kickPulse = (u) => ((u >= 256 && u < 384) || (u >= 448 && u < 640) || (u >= 704 && u < 800) ? Math.exp(-(u - Math.floor(u)) * 7) : 0);

// ================================================================ CH 1: JASON REMIX (b0-96)
function nameLayout(ctx) {
  if (CACHE.name) return CACHE.name;
  const size = fitSize(ctx, 'JASON REMIX', 900, DISPLAY, LW, 600, -0.02);
  const f = font(size, 900, DISPLAY), track = -0.02 * size;
  const L = layout(ctx, 'JASON REMIX', f, track);
  const x0 = CX - L.width / 2, base = CY + L.asc / 2;
  CACHE.name = { size, f, track, L, x0, base };
  return CACHE.name;
}
const MACRO = [[0, 1], [2, 4], [6, 8], [9, 10]];     // JA, SON, REM, IX
function nameCam(u, N) {
  const kM = 1250 / N.L.asc;
  const focus = (i) => {
    const [a, b] = MACRO[i];
    const g0 = N.L.glyphs[a], g1 = N.L.glyphs[b];
    return [N.x0 + (g0.cx + g1.cx) / 2, N.base - N.L.asc / 2];
  };
  if (u < 32) {
    const i = Math.min(3, Math.floor(u / 8)), p = prog(u, i * 8, i * 8 + 8);
    const [fx, fy] = focus(i);
    return { k: kM * 1.05 ** p, fx: fx + 0.06 * N.size * (p - 0.5) * (i % 2 ? -1 : 1), fy };
  }
  const k0 = kM * 1.05, [f0x, f0y] = focus(3);
  const f0 = [f0x + 0.03 * N.size, f0y];
  const r = k0;                                     // zoom out to k = 1 about a fixed anchor
  const ax = (CX - f0[0] * r) / (1 - r), ay = (CY - f0[1] * r) / (1 - r);
  const p = E.inOutCubic(prog(u, 32, 46));
  const k = k0 ** (1 - p);
  return { k, fx: ax + (f0[0] - ax) * (k0 / k), fy: ay + (f0[1] - ay) * (k0 / k) };
}
function sceneName(ctx, u) {
  const N = nameLayout(ctx), d = LOGO.diag, Z = L_('Z');
  const qs = [CX + S_LET * (d.qx - Z.cx), CY + S_LET * (d.qy - Z.cy)];
  const [dx, dy] = d.dv, [nx, ny] = d.nv;
  const split = springU(u, 52, SPRING.bouncy);
  const drift = E.inOutSine(prog(u, 52, 72));
  const exit = E.inBack(prog(u, 72, 73.6), 1.2);
  const slide = 30 * split + 70 * drift + 3200 * exit;
  const gap = 18 * split + 30 * drift;
  const push = 1.04 ** E.inOutSine(prog(u, 46, 72));
  if (u < 74) {
    for (const side of [-1, 1]) {
      if (u < 52 && side === 1) continue;
      ctx.save();
      if (u >= 52) {
        const far = 5000;
        ctx.beginPath();
        ctx.moveTo(qs[0] - dx * far, qs[1] - dy * far); ctx.lineTo(qs[0] + dx * far, qs[1] + dy * far);
        ctx.lineTo(qs[0] + dx * far + side * nx * far, qs[1] + dy * far + side * ny * far);
        ctx.lineTo(qs[0] - dx * far + side * nx * far, qs[1] - dy * far + side * ny * far);
        ctx.closePath(); ctx.clip();
        ctx.translate(side * (dx * slide + nx * gap), side * (dy * slide + ny * gap));
      }
      if (u < 46) { const c = nameCam(u, N); ctx.translate(CX, CY); ctx.scale(c.k, c.k); ctx.translate(-c.fx, -c.fy); }
      else M.zoomAbout(ctx, push, qs[0], qs[1]);
      rise(ctx, u, 'JASON REMIX', N.x0, N.base, N.f, N.track, C.white, -0.7, 0.03, SPRING.gentle);
      if (u >= 55.8) rise(ctx, u, 'AUS', N.x0 + 6, N.base - N.L.asc - 54, font(84, 500, UI), 0.3 * 84, C.white, 56, 0.07, SPRING.snappy);
      ctx.restore();
    }
  }
  if (u >= 79.8 && u < 92) {
    const out = E.inBack(prog(u, 88, 89.2), 1.4);
    ctx.save(); ctx.translate(dx * 1800 * out, dy * 1800 * out);
    rise(ctx, u, 'WIRD', 1010, 870, font(200, 300, DISPLAY), 0.3 * 200, C.white, 80, 0.07, SPRING.gentle);
    ctx.restore();
  }
}

// ================================================================ CH 2-3: the Z, the letters, the pull back (b48-256)
const SLASH_TH = 16 / S_LET;
function drawZ(ctx, u, color) {
  const Z = L_('Z'), d = LOGO.diag;
  if (u < 48) return;
  if (u >= 104) { fillLetter(ctx, 'Z', color); return; }
  const draw = E.outCubic(prog(u, 48, 48.3));
  const k = springU(u, 88, SPRING.gentle), k2 = springU(u, 88.5, SPRING.gentle);
  band(ctx, lerp(SLASH_TH, d.th, k), lerp(-2.6, Z.y0, k2), lerp(-2.6, lerp(3.4, Z.y1, k2), draw), color);
  if (u >= 96) fillClipped(ctx, 'Z', color, Z.x1 - springU(u, 96, STIFF) * (Z.x1 - Z.x0) - 0.02, Z.y0 - 0.1, Z.x1 + 0.1, 0.16);
  if (u >= 100) fillClipped(ctx, 'Z', color, Z.x0 - 0.1, 0.84, Z.x0 + springU(u, 100, STIFF) * (Z.x1 - Z.x0) + 0.02, Z.y1 + 0.1);
}
function drawLetter(ctx, n, u, color) {
  if (n === 'Z') { drawZ(ctx, u, color); return; }
  const Lt = L_(n), pad = 0.2;
  const start = { A: 128, E1: 144, V: 160, E2: 176, N: 192 }[n];
  if (u >= start + 4) { fillLetter(ctx, n, color); return; }
  if (u < start - 0.15) return;
  const first = (k) => 0.3 + 0.7 * k;
  if (n === 'A') {
    const p = first(springU(u, start, STIFF));
    fillClipped(ctx, n, color, Lt.x0 - pad, Lt.y1 - p * (Lt.y1 - Lt.y0) - 0.01, Lt.x1 + pad, Lt.y1 + pad);
  } else if (n === 'V') {
    const p = first(springU(u, start, STIFF));
    fillClipped(ctx, n, color, Lt.x0 - pad, Lt.y0 - pad, Lt.x1 + pad, Lt.y0 + p * (Lt.y1 - Lt.y0) + 0.01);
  } else if (n === 'E1' || n === 'E2') {
    const dir = n === 'E1' ? -1 : 1;
    Lt.paths.forEach((path, i) => {
      const k = springU(u, start - 0.12 + i * 0.25, SPRING.snappy);
      if (k <= 0) return;
      ctx.save(); ctx.translate(dir * 1.3 * (1 - k), 0); ctx.fillStyle = color; ctx.fill(path); ctx.restore();
    });
  } else if (n === 'N') {
    const p1 = first(springU(u, start, STIFF)), p2 = springU(u, start + 0.5, STIFF), p3 = springU(u, start + 1.1, STIFF);
    const stem = 0.15;
    fillClipped(ctx, n, color, Lt.x0 - pad, Lt.y1 - p1 * 1.02, Lt.x0 + stem, Lt.y1 + pad);
    if (p2 > 0) fillClipped(ctx, n, color, Lt.x0 + stem - 0.001, Lt.y0 - pad, Lt.x1 - stem + 0.001, Lt.y0 + p2 * 1.02);
    if (p3 > 0) fillClipped(ctx, n, color, Lt.x1 - stem, Lt.y1 - p3 * 1.02, Lt.x1 + pad, Lt.y1 + pad);
  }
}
// construction lines: the letter's own edges, extended across the frame and pulled back
function construction(ctx, n, u, b0, s) {
  const f = springU(u, b0, SPRING.snappy) - springU(u, b0 + 3, SPRING.gentle);
  if (f <= 0.005) return;
  const L = f * 7;
  ctx.strokeStyle = mix(C.bg, C.white, 0.5); ctx.lineWidth = 2.4 / s;
  ctx.beginPath();
  for (const poly of L_(n).polys) {
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length];
      const ex = q[0] - p[0], ey = q[1] - p[1], len = Math.hypot(ex, ey);
      if (len < 0.25) return;
      const ux = ex / len, uy = ey / len;
      ctx.moveTo(p[0] - ux * L, p[1] - uy * L); ctx.lineTo(q[0] + ux * L, q[1] + uy * L);
    });
  }
  ctx.stroke();
}
function camera(u) {
  const Z = L_('Z');
  if (u < 104) return { s: S_LET, fx: Z.cx, fy: Z.cy };
  if (u < 128) return { s: S_LET * 1.06 ** E.inOutSine(prog(u, 104, 128)), fx: Z.cx, fy: Z.cy };
  if (u < 208) {
    let shot = LETTER_SHOTS[0];
    for (const sh of LETTER_SHOTS) if (u >= sh[1]) shot = sh;
    const Lt = L_(shot[0]);
    return { s: S_LET * 1.035 ** E.outQuad(prog(u, shot[1], shot[1] + 16)), fx: Lt.cx, fy: Lt.cy };
  }
  const s0 = S_LET * 1.035, s1 = S_WORD(), r = s0 / s1;
  const N = L_('N'), cx = LOGO.width / 2, cy = 0.5;
  const ax = (cx - N.cx * r) / (1 - r), ay = (cy - N.cy * r) / (1 - r);
  const p = E.inOutCubic(prog(u, 208, 236));
  const s = s0 * (s1 / s0) ** p;
  return { s, fx: ax + (N.cx - ax) * (s0 / s), fy: ay + (N.cy - ay) * (s0 / s) };
}
function sceneLetters(ctx, u) {
  const cam = camera(u), d = LOGO.diag;
  ctx.save();
  toLogo(ctx, cam.s, cam.fx, cam.fy);
  // ghost Zs trail up the diagonal and run back in (b112-124)
  const g = springU(u, 112, SPRING.gentle) - springU(u, 120, SPRING.gentle);
  if (u >= 112 && u < 128 && g > 0.003) {
    for (let k = 4; k >= 1; k--) {
      ctx.save(); ctx.translate(-d.dv[0] * 0.55 * k * g, -d.dv[1] * 0.55 * k * g);
      fillLetter(ctx, 'Z', mix(C.bg, C.white, 0.5 / k)); ctx.restore();
    }
  }
  // the word flickers with the roll (b240-252), powers down (b252-254), and is dark for the silence
  for (const [i, n] of LOGO.order.entries()) {
    let col = C.white;
    if (u >= 240 && u < 252) {
      const step = Math.floor(u * 4), density = prog(u, 240, 252);
      if (hash01(step * 7 + i, 11) < 0.15 + 0.45 * density) col = mix(C.white, C.bg, 0.55);
    } else if (u >= 252) col = mix(C.white, C.dark, E.inQuad(prog(u, 252, 254)));
    drawLetter(ctx, n, u, col);
  }
  for (const [n, b] of LETTER_SHOTS) if (u >= b + 7.5 && u < b + 16) construction(ctx, n, u, b + 8, cam.s);
  ctx.restore();
}

// ================================================================ CH 4: DROP 1 (b256-384) and the finale's shared moves
function echoes(ctx, u, b0, s, top) {          // on every kick an echo above and below dies away
  const ph = u - Math.floor(u), k = Math.exp(-ph * 4.5);
  if (u < b0 + 0.9) return;
  for (const [row, g] of [[1, 0.55], [2, 0.26]]) {
    const off = s * 1.9 * row * (0.82 + 0.18 * E.outCubic(Math.min(1, ph * 3)));
    const col = mix(C.bg, C.white, g * k);
    word(ctx, LX, top - off, s, col); word(ctx, LX, top + off, s, col);
  }
}
function stack(ctx, u, b0, b1, s, top) {       // the word repeats up and down, one row per beat
  const sp = s * 1.65;
  const spread = springU(u, b0, SPRING.bouncy) - springU(u, b1 - 0.8, SPRING.snappy);
  if (sp * spread < 1.5) { word(ctx, LX, top, s, C.white); return; }
  const keys = [[b0, 0]];
  for (let b = b0 + 1; b < b1 - 1; b++) keys.push([b, b - b0]);
  const scroll = springKeys(u, keys, SPRING.snappy);
  const rows = [];
  for (let k = -6; k <= b1 - b0 + 6; k++) {
    const y = top + (k - scroll) * sp * spread;
    const dist = Math.abs(y - top) / (3.4 * sp);
    if (dist < 1) rows.push([dist, y]);
  }
  rows.sort((a, b) => b[0] - a[0]);
  for (const [dist, y] of rows) word(ctx, LX, y, s, mix(C.white, C.bg, Math.min(1, dist * 1.1)));
}
function splinters(ctx, u, b0, s, top, seed) {  // the ten parts fly apart, rearrange every 4 beats, snap home
  const R = (j, k, sd) => hash01(j * 31 + k * 7, seed + sd) * 2 - 1;
  word(ctx, LX, top, s, C.white, (p, j) => {
    const keys = [[b0 - 0.1, [0, 0, 0]]];
    for (let k = 0; k < 4; k++) keys.push([b0 + 4 * k, [R(j, k, 1) * 620, R(j, k, 2) * 330, R(j, k, 3) * 0.9]]);
    keys.push([b0 + 15, [0, 0, 0]]);
    const [dx, dy, rot] = springKeys(u, keys, { stiffness: 150, damping: 15 });
    return { dx, dy, rot };
  });
}
function lineField(ctx, u, b0, b1, gap) {      // parallel Z diagonals, one spacing per beat, a clear frame around the word
  const { dv, nv } = LOGO.diag, sp = 120;
  const keys = [[b0, 0]];
  for (let b = b0 + 1; b < b1; b++) keys.push([b, b - b0]);
  const shift = springKeys(u, keys, SPRING.snappy) * sp * 0.5;
  const grow = E.outCubic(prog(u, b0, b0 + 1.2)), shrink = E.inCubic(prog(u, b1 - 1.2, b1));
  const half = 1500 * (grow - shrink);
  if (half <= 0) return;
  ctx.save();
  ctx.lineWidth = 3;
  for (let j = -14; j <= 14; j++) {
    const o = j * sp + (shift % (sp * 2));
    const px = CX + nv[0] * o, py = CY + nv[1] * o;
    ctx.strokeStyle = j % 3 === 0 ? mix(C.bg, C.white, 0.55) : C.line;
    ctx.beginPath(); ctx.moveTo(px - dv[0] * half, py - dv[1] * half); ctx.lineTo(px + dv[0] * half, py + dv[1] * half); ctx.stroke();
  }
  ctx.restore();
  if (gap) { ctx.fillStyle = C.bg; ctx.fillRect(gap[0], gap[1], gap[2], gap[3]); }
}
function macro(ctx, u, n, b0, dur) {
  const Lt = L_(n), p = prog(u, b0, b0 + dur);
  const s = 700 * 1.07 ** E.outQuad(p);
  ctx.save(); toLogo(ctx, s, Lt.cx + 0.08 * (p - 0.5), Lt.cy); fillLetter(ctx, n, C.white); ctx.restore();
}
const MACRO_ORDER = ['Z', 'A', 'E1', 'V', 'E2', 'N'];
function sceneDrop1(ctx, u) {
  const s = S_WORD(), top = wordTop();
  ctx.save();
  shake(ctx, u, 256, 18, 7, 0.18);
  M.zoomAbout(ctx, 1 + 0.012 * kickPulse(u), CX, CY);
  if (u < 272) { echoes(ctx, u, 256, s, top); word(ctx, LX, top, s, C.white); }
  else if (u < 288) stack(ctx, u, 272, 288, s, top);
  else if (u < 304) splinters(ctx, u, 288, s, top, 5);
  else if (u < 320) { lineField(ctx, u, 304, 320, [LX - 50, top - 50, LW + 100, s + 100]); word(ctx, LX, top, s, C.white); }
  else if (u < 344) { const i = Math.floor((u - 320) / 4); macro(ctx, u, MACRO_ORDER[i], 320 + 4 * i, 4); }
  else if (u < 352) sceneCut(ctx, u, s, top);
  ctx.restore();
}
function sceneCut(ctx, u, s, top) {              // a horizontal cut through the word (the opening's move, sideways)
  const k = springU(u, 348, SPRING.bouncy) - springU(u, 351.2, SPRING.snappy);
  for (const [side, y0, y1] of [[-1, 0, CY], [1, CY, H]]) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, y0, W, y1 - y0); ctx.clip();
    ctx.translate(side * 46 * k, 0); word(ctx, LX, top, s, C.white); ctx.restore();
  }
  const draw = E.outCubic(prog(u, 348, 348.3)), gone = E.inCubic(prog(u, 351, 351.8));
  if (draw > 0 && gone < 1) { ctx.fillStyle = C.white; ctx.fillRect(W * gone, CY - 1.5, W * (draw - gone), 3); }
}

// ================================================================ the rules: bars -> lines -> 2027 / lockup -> tour line (b352-448)
function lock2027(ctx) {
  if (CACHE.l27) return CACHE.l27;
  const f = font(412, 200, DISPLAY);
  const tr = justify(ctx, '2027', f, LW);
  const L = layout(ctx, '2027', f, tr);
  const tf = font(205, 200, DISPLAY);
  const tt = justify(ctx, 'TOUR', tf, LW);
  const TL = layout(ctx, 'TOUR', tf, tt);
  const r1 = 290, base = r1 + 50 + L.asc, r2 = base + 50;
  const sub = r2 + 40 + 46, r3a = sub + 44, tbase = r2 + 44 + TL.asc, r3b = tbase + 44;
  CACHE.l27 = { f, tr, L, tf, tt, TL, r1, base, r2, sub, r3a, tbase, r3b, logoTop: r1 - 44 - S_WORD() };
  return CACHE.l27;
}
function sceneRules(ctx, u) {
  const s = S_WORD(), top = wordTop(), Y = lock2027(ctx);
  const E1 = L_('E1'), E2 = L_('E2');
  ctx.save();
  M.zoomAbout(ctx, 1 + 0.008 * kickPulse(u), CX, CY);
  // b352: Z, Λ go up, V, N go down; the six bars grow into three full-width rules
  if (u < 354.5) {
    ctx.save(); ctx.translate(LX, top); ctx.scale(s, s);
    ['Z', 'A', 'V', 'N'].forEach((n, i) => {
      const off = E.inBack(prog(u, 352 + i * 0.07, 353.2 + i * 0.07), 1.3) * (n === 'Z' || n === 'A' ? -1200 : 1200);
      ctx.save(); ctx.translate(0, off / s); fillLetter(ctx, n, C.white); ctx.restore();
    });
    ctx.restore();
  }
  const ext = E.inOutCubic(prog(u, 352.4, 354.2));
  const spread = springU(u, 360, SPRING.gentle);
  // b368-380 the rules dance on the beats, b380 they settle where 2027 will stand
  const dance = springKeys(u, [[364, [0, 0, 0]], [368, [160, -150, -190]], [372, [-90, -150, 60]], [376, [250, 0, -250]], [380, [0, 0, 0]]], SPRING.snappy);
  const lockR3 = springU(u, 416, SPRING.gentle);
  const leave = E.inCubic(prog(u, 432, 433.2));
  const toMid = springU(u, 432.3, SPRING.snappy), toRoute = springU(u, 441, SPRING.gentle);
  const targets = [Y.r1 + dance[0], Y.r2 + dance[1], lerp(Y.r3a, Y.r3b, lockR3) + dance[2]];
  for (let r = 0; r < 3; r++) {
    const b1 = E1.polys[r], b2 = E2.polys[r];
    const y0 = top + s * b1[0][1], y1 = top + s * b1[2][1];
    const th = lerp(y1 - y0, 6, spread);
    let yc = lerp((y0 + y1) / 2, targets[r], spread);
    let x0 = lerp(LX + s * E1.x0, -20, ext), x1 = lerp(LX + s * E2.x1, W + 20, ext);
    const midX = (LX + s * E1.x1 + LX + s * E2.x0) / 2;
    const L0r = lerp(LX + s * E1.x1, midX + 1, ext), L1l = lerp(LX + s * E2.x0, midX - 1, ext);
    let dy = r < 2 ? -1300 * leave : 0;
    if (r === 2) {                                   // the bottom rule stays: centre (12 STÄDTE), then the tour line
      yc = lerp(lerp(yc, 560, toMid), 960, toRoute);
      x0 = lerp(x0, LX, toRoute); x1 = lerp(x1, LX + LW, toRoute);
    }
    ctx.fillStyle = r === 2 && u >= 441 ? mix(C.white, C.line, toRoute) : C.white;
    if (ext < 1) { ctx.fillRect(x0, yc - th / 2 + dy, L0r - x0, th); ctx.fillRect(L1l, yc - th / 2 + dy, x1 - L1l, th); }
    else ctx.fillRect(x0, yc - th / 2 + dy, x1 - x0, th);
  }
  if (u >= 444) tourLine(ctx, u, -1);
  ctx.restore();
  if (u < 383.8) return;
  ctx.save(); ctx.translate(0, -1300 * leave);
  const lit = springU(u, 399.95, SPRING.snappy);
  rise(ctx, u, '2027', LX, Y.base, Y.f, Y.tr, mix(C.dim, C.white, lit), 383.9, 4, SPRING.snappy, Y.r2 - 3);
  if (u >= 403.8 && u < 418) {
    const sf = font(72, 500, UI), st = 0.22 * 72;
    const drop = E.inBack(prog(u, 416, 416.7), 1.3) * 160;
    const bot = lerp(Y.r3a, Y.r3b, lockR3);
    ctx.save(); ctx.beginPath(); ctx.rect(0, Y.r2 + 4, W, bot - 3 - (Y.r2 + 4)); ctx.clip(); ctx.translate(0, drop);
    let x = LX;
    ['DIE', 'ERSTE', 'TOURNEE'].forEach((w, i) => {
      const Lw = rise(ctx, u, w, x, Y.sub, sf, st, C.white, 404 + i, 0.03, SPRING.snappy, Y.sub + 14);
      x += Lw.width + st + 40;
    });
    ctx.restore();
  }
  if (u >= 415.8) {
    ctx.save(); ctx.translate(LX, Y.logoTop); ctx.scale(s, s);
    LOGO.order.forEach((n, i) => {
      const k = springU(u, 415.9 + i * 0.09, SPRING.snappy);
      if (k <= 0) return;
      const Lt = L_(n);
      ctx.save(); ctx.beginPath(); ctx.rect(Lt.x0 - 0.2, -0.3, Lt.x1 - Lt.x0 + 0.4, 1.32); ctx.clip();
      ctx.translate(0, (1 - k) * 1.25); fillLetter(ctx, n, C.white); ctx.restore();
    });
    ctx.restore();
  }
  if (u >= 417.8) rise(ctx, u, 'TOUR', LX, Y.tbase, Y.tf, Y.tt, C.white, 417.85, 0.07, SPRING.gentle, Y.tbase + 30);
  ctx.restore();
  // 12 STÄDTE sits on the bottom rule at the centre (b433), sinks behind it (b440)
  if (u >= 432.8 && u < 441.5) {
    const sf = font(200, 300, DISPLAY), tr = 0.2 * 200;
    const sink = E.inBack(prog(u, 440, 441), 1.3) * 260;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, 557); ctx.clip(); ctx.translate(0, sink);
    const Lw = layout(ctx, '12 STÄDTE', sf, tr);
    rise(ctx, u, '12 STÄDTE', CX - Lw.width / 2, 520, sf, tr, C.white, 433, 0.05, SPRING.gentle, 555);
    ctx.restore();
  }
}

// ================================================================ CH 6: the tour (b448-640)
// the tour line: twelve ticks across the column; the route is drawn up to the current city
function tourLine(ctx, u, cur) {
  const y = 960, appear = (j) => springU(u, 444 + j * 0.12, SPRING.snappy);
  const leave = E.inCubic(prog(u, 640, 641.5));
  ctx.save(); ctx.translate(0, 140 * leave);
  ctx.fillStyle = C.line; ctx.fillRect(LX, y - 1.5, LW, 3);
  const progX = cur < 0 ? 0 : springKeys(u, CITIES.map((_, j) => [TOUR0 + CH * j, j]), SPRING.gentle) / 11;
  if (u >= TOUR0) { ctx.fillStyle = C.white; ctx.fillRect(LX, y - 1.5, LW * progX, 3); }
  for (let j = 0; j < 12; j++) {
    const k = appear(j);
    if (k <= 0) continue;
    const x = LX + (LW * j) / 11;
    const on = u >= TOUR0 + CH * j - 0.2;
    const isCur = j === cur;
    const hgt = (isCur ? 46 : on ? 24 : 16) * k;
    ctx.fillStyle = isCur ? C.white : on ? mix(C.white, C.line, 0.35) : C.line;
    ctx.fillRect(x - 1.5, y - hgt / 2, 3, hgt);
  }
  ctx.restore();
}
// background motifs, one per city, all from the logo's strokes (kept dim: the name carries the frame)
function motif(ctx, u, kind, b0) {
  const inn = E.outCubic(prog(u, b0 - 0.2, b0 + 1.6)), out = E.inCubic(prog(u, b0 + 14, b0 + 15.9));
  const a = inn * (1 - out);
  if (a <= 0) return;
  const col = mix(C.bg, '#4A4A47', a);
  const t = u - b0;
  ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3;
  if (kind === 0) {                       // Z diagonals drifting
    const { dv, nv } = LOGO.diag, sp = 150, sh = (t * 18) % sp;
    for (let j = -12; j <= 12; j++) {
      const o = j * sp + sh, px = CX + nv[0] * o, py = CY + nv[1] * o;
      ctx.beginPath(); ctx.moveTo(px - dv[0] * 1400, py - dv[1] * 1400); ctx.lineTo(px + dv[0] * 1400, py + dv[1] * 1400); ctx.stroke();
    }
  } else if (kind === 1) {                // E bars: triplets sliding through
    const r = mulberry32(b0 * 13);
    for (let j = 0; j < 9; j++) {
      const y = 80 + r() * 820, len = 200 + r() * 420, sp = (r() * 2 - 1) * 70, x = (r() * W + sp * t + 4 * W) % (W + len) - len;
      for (let k = 0; k < 3; k++) ctx.fillRect(x, y + k * 26, len * (k === 1 ? 0.92 : 1), 7);
    }
  } else if (kind === 2) {                // Λ / V chevrons scrolling up
    const sp = 120, sh = (t * 22) % (sp * 2);
    for (let row = -2; row < 12; row++) {
      const y = row * sp - sh, flip = row % 2 ? 1 : -1;
      ctx.beginPath();
      for (let x = -100; x < W + 200; x += 220) { ctx.moveTo(x, y); ctx.lineTo(x + 70, y + flip * 60); ctx.lineTo(x + 140, y); }
      ctx.stroke();
    }
  } else {                                // N zigzag drawn across the frame
    const draw = E.inOutSine(prog(u, b0, b0 + 10)) * (1 - out);
    ctx.lineWidth = 6;
    ctx.beginPath();
    const yT = 170, yB = 830, step = 260;
    let first = true;
    for (let x = -200; x <= -200 + (W + 600) * draw; x += step / 2) {
      const i = Math.round((x + 200) / (step / 2));
      const y = i % 2 ? yB : yT;
      if (first) { ctx.moveTo(x, yB); first = false; }
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}
function cityLines(c) { return c === 'FRANKFURT AM MAIN' ? ['FRANKFURT', 'AM MAIN'] : [c]; }
function citySize(ctx, lines) {           // each city as large as its own name allows (KIEL big, GELSENKIRCHEN wide)
  const key = 'city:' + lines.join('|');
  if (CACHE[key]) return CACHE[key];
  const size = Math.min(340, ...lines.map((w) => fitSize(ctx, w, 300, DISPLAY, LW, 340, 0.04)));
  CACHE[key] = size;
  return size;
}
function sceneTour(ctx, u) {
  const i = clamp(Math.floor((u - TOUR0) / CH), 0, 11), b0 = TOUR0 + CH * i;
  motif(ctx, u, i % 4, b0);
  if (u >= b0 + CH - 0.2 && i < 11) motif(ctx, u, (i + 1) % 4, b0 + CH);
  tourLine(ctx, u, i);
  drawCity(ctx, u, i, b0);
  if (u >= b0 + CH - 0.2 && i < 11) drawCity(ctx, u, i + 1, b0 + CH);
}
function drawCity(ctx, u, i, b0) {
  const city = CITIES[i], lines = cityLines(city);
  const size = citySize(ctx, lines), f = font(size, 300, DISPLAY), tr = 0.04 * size;
  const lh = size * 0.92;
  const ent = i % 3;
  const L0 = layout(ctx, lines[0], f, tr);
  const blockH = L0.asc + (lines.length - 1) * lh;
  const base0 = CY + 40 - blockH / 2 + L0.asc;
  const push = 1.03 ** prog(u, b0, b0 + CH);
  const exitP = E.inBack(prog(u, b0 + 14, b0 + 15.6), 1.3);
  ctx.save(); M.zoomAbout(ctx, push, CX, CY);
  // number above the name
  const nf = font(48, 500, UI);
  const nb = base0 - L0.asc - 56;
  rise(ctx, u, `${String(i + 1).padStart(2, '0')} / 12`, LX + 4, nb + exitP * 90, nf, 0.2 * 48, mix(C.dim, C.white, 0.35), b0 - 0.1, 0.03, SPRING.snappy, nb + 12);
  lines.forEach((ln, li) => {
    const base = base0 + li * lh, L = layout(ctx, ln, f, tr);
    const u0 = b0 - 0.15 + li * 0.25;
    ctx.save();
    if (ent === 0) {                       // rise from behind the baseline, leave the same way
      rise(ctx, u, ln, LX, base + exitP * (L.asc + L.desc + 40), f, tr, C.white, u0, 0.035, SPRING.snappy, base + L.desc + 4);
    } else if (ent === 1) {                // a diagonal stroke sweeps across, the name is behind it
      const { dv } = LOGO.diag;
      const sweep = (p) => -200 + (W + 1900) * p;           // far enough that the slanted edge clears the frame
      const pIn = E.outCubic(prog(u, u0, u0 + 0.8)), pOut = E.inCubic(prog(u, b0 + 14, b0 + 15.4));
      const xa = sweep(pIn), xb = sweep(pOut);
      const slope = dv[0] / dv[1];
      const quad = (xTop) => { ctx.moveTo(xTop, -50); ctx.lineTo(xTop + slope * (H + 100), H + 50); };
      ctx.save();
      ctx.beginPath(); quad(xb); ctx.lineTo(xa + slope * (H + 100), H + 50); ctx.lineTo(xa, -50); ctx.closePath(); ctx.clip();
      drawText(ctx, ln, LX, base, f, tr, C.white);
      ctx.restore();
      ctx.strokeStyle = C.white; ctx.lineWidth = 4;          // the stroke itself, while it sweeps
      for (const [pp, xx] of [[pIn, xa], [pOut, xb]]) if (pp > 0 && pp < 1) { ctx.beginPath(); quad(xx); ctx.stroke(); }
    } else {                               // three slats slide in from alternate sides (the E)
      const cap = L.asc;
      for (let k = 0; k < 3; k++) {
        const y0 = base - cap + (cap * k) / 3 - (k === 0 ? 40 : 0), y1 = base - cap + (cap * (k + 1)) / 3 + (k === 2 ? L.desc + 10 : 0);
        const kk = springU(u, u0 + k * 0.18, SPRING.snappy);
        const dir = k % 2 ? 1 : -1;
        const off = dir * (1 - kk) * 1400 - dir * exitP * 2000;
        ctx.save(); ctx.beginPath(); ctx.rect(0, y0, W, y1 - y0); ctx.clip(); ctx.translate(off, 0);
        drawText(ctx, ln, LX, base, f, tr, C.white); ctx.restore();
      }
    }
    ctx.restore();
  });
  // the underline draws in on the second stab (+6.5) and leaves with the name
  const lastBase = base0 + (lines.length - 1) * lh;
  const ul = E.outCubic(prog(u, b0 + 6.5, b0 + 8)), ulOut = E.inCubic(prog(u, b0 + 14, b0 + 15));
  const wMax = Math.max(...lines.map((ln) => layout(ctx, ln, f, tr).width));
  if (ul > 0) { ctx.fillStyle = C.white; ctx.fillRect(LX + wMax * ulOut, lastBase + 46, wMax * (ul - ulOut), 4); }
  ctx.restore();
}

// ================================================================ CH 7: all twelve (b640-704)
function sceneOverview(ctx, u) {
  const sf = font(58, 500, UI), st = 0.06 * 58, nf = font(30, 500, UI);
  const colW = LW / 2;
  const leaveRow = (j) => -1300 * E.inCubic(prog(u, 692 + j * 0.7, 693.2 + j * 0.7));
  // the small word on top
  const ws = 46, wy = 110;
  const wIn = springU(u, 640, SPRING.snappy), wOut = E.inCubic(prog(u, 699, 700.2));
  ctx.save(); ctx.beginPath(); ctx.rect(0, wy - 10, W, ws + 20); ctx.clip();
  ctx.translate(0, (1 - wIn) * 80 - wOut * 120); word(ctx, LX, wy, ws, C.white); ctx.restore();
  const lit = springU(u, 655.9, SPRING.snappy);
  CITIES.forEach((city, j) => {
    const b = OVER0 + j;
    if (u < b - 0.15) return;
    const col = Math.floor(j / 6), row = j % 6;
    const x = LX + col * colW, base = 290 + row * 104, line = base + 30;
    const back = j < Math.floor(u - OVER0) ? springU(u, b + 1, SPRING.snappy) : 0;
    const c = mix(C.white, C.dim, clamp(back * (1 - lit)));
    ctx.save(); ctx.translate(leaveRow(j), 0);
    rise(ctx, u, String(j + 1).padStart(2, '0'), x, base - 2, nf, 4, C.dim, b - 0.1, 0.05, SPRING.snappy, base + 6);
    rise(ctx, u, city, x + 62, base, sf, st, c, b - 0.15, 0.02, SPRING.snappy, base + 14);
    ctx.fillStyle = mix(C.white, C.line, clamp(back * (1 - lit)));
    ctx.fillRect(x, line - 1.5, (colW - 60) * E.outCubic(prog(u, b, b + 0.9)), 3);
    ctx.restore();
  });
  if (u >= 663.8) {
    const out = E.inCubic(prog(u, 698, 699.2));
    ctx.save(); ctx.translate(-1300 * out, 0);
    rise(ctx, u, 'TERMINE FOLGEN', LX, 960, font(52, 500, UI), 0.28 * 52, C.white, 664, 0.03, SPRING.snappy);
    ctx.restore();
  }
}

// ================================================================ CH 8: finale (b704-800)
function ticker(ctx, u) {
  const sf = font(64, 500, UI), st = 0.1 * 64;
  if (!CACHE.tick) {
    const str = CITIES.join('   ·   ') + '   ·   ';
    CACHE.tick = { str, w: layout(ctx, str, sf, st).width + st };
  }
  const { str, w } = CACHE.tick;
  const inn = E.outCubic(prog(u, 720, 721)), out = E.inCubic(prog(u, 735, 736));
  const speed = 260;                               // px per beat
  const x = W - (u - 720) * speed;
  ctx.save(); ctx.beginPath(); ctx.rect(0, 800, W, 110); ctx.clip(); ctx.translate(0, (1 - inn) * 110 + out * 110);
  for (let k = 0; k < 3; k++) drawText(ctx, str, x + k * w - w, 880, sf, st, C.white);
  ctx.restore();
  ctx.fillStyle = C.line; ctx.fillRect(0, 796, W * inn * (1 - out), 3);
}
function sceneFinale(ctx, u) {
  const s = S_WORD(), top = wordTop();
  ctx.save();
  shake(ctx, u, 704, 18, 9, 0.18);
  M.zoomAbout(ctx, 1 + 0.012 * kickPulse(u), CX, CY);
  if (u < 720) stack(ctx, u, 704, 720, s, top);
  else if (u < 736) {
    const up = springU(u, 720, SPRING.gentle) * 150;
    word(ctx, LX, top - up, s, C.white); ticker(ctx, u);
  } else if (u < 748) { const i = Math.floor((u - 736) / 2); macro(ctx, u, MACRO_ORDER[i], 736 + 2 * i, 2); }
  else if (u < 752) { echoes(ctx, u, 748, s, top); word(ctx, LX, top, s, C.white); }
  else if (u < 768) { lineField(ctx, u, 752, 768, [LX - 50, top - 50, LW + 100, s + 100]); word(ctx, LX, top, s, C.white); }
  else if (u < 784) splinters(ctx, u, 768, s, top, 9);
  else sceneLockupFinal(ctx, u, s);
  ctx.restore();
}
function sceneLockupFinal(ctx, u, s) {           // ZAEVEN / 2027 / TOUR builds once more (b784-800)
  const Y = lock2027(ctx);
  const mv = springU(u, 784.2, SPRING.gentle);
  word(ctx, LX, lerp(wordTop(), Y.logoTop, mv), s, C.white);
  const rule = (y, b) => { const d = E.outCubic(prog(u, b, b + 0.9)); ctx.fillStyle = C.white; ctx.fillRect(-20, y - 3, (W + 40) * d, 6); };
  rule(Y.r1, 785); rule(Y.r2, 785.3); rule(Y.r3b, 785.6);
  rise(ctx, u, '2027', LX, Y.base, Y.f, Y.tr, C.white, 785.9, 0.1, SPRING.snappy, Y.r2 - 3);
  rise(ctx, u, 'TOUR', LX, Y.tbase, Y.tf, Y.tt, C.white, 787.85, 0.07, SPRING.gentle, Y.tbase + 30);
}

// ================================================================ CH 9: end card (b800-864), right half kept free for the YouTube end screen
function sceneEnd(ctx, u) {
  const s = 74, x = LX;
  const ww = LOGO.width * s;
  const top = 285;
  M.zoomAbout(ctx, 1.03 ** prog(u, 800, 864), x + ww / 2, CY);
  const land = springU(u, 799.9, SPRING.snappy);
  const beat = (b) => bump(u, b + 0.08, 0.28);
  let heart = 0;
  for (let b = 808; b < 856; b += 8) heart += beat(b) + 0.6 * beat(b + 0.5);
  ctx.save(); M.zoomAbout(ctx, lerp(1.08, 1, land) + 0.012 * heart, x + ww / 2, top + s / 2);
  word(ctx, x, top, s, C.white);
  ctx.restore();
  const tf = font(120, 300, DISPLAY);
  if (!CACHE.endTr) CACHE.endTr = justify(ctx, '2027 TOUR', tf, ww);
  const tb = top + s + 44 + layout(ctx, '2027', tf, 0).asc;
  rise(ctx, u, '2027 TOUR', x, tb, tf, CACHE.endTr, C.white, 800.4, 0.045, SPRING.gentle);
  const rule = tb + 46;
  ctx.fillStyle = C.white; ctx.fillRect(x, rule - 1.5, ww * E.outCubic(prog(u, 803, 804.2)), 3);
  const uf = font(66, 500, UI), ut = 0.12 * 66;
  rise(ctx, u, 'TICKETS AB FEBRUAR', x, rule + 108, uf, ut, C.white, 804, 0.03, SPRING.snappy);
  rise(ctx, u, 'VORBESTELLBAR', x, rule + 194, uf, ut, C.white, 804.5, 0.03, SPRING.snappy);
  rise(ctx, u, 'TERMINE FOLGEN', x, rule + 282, font(42, 500, UI), 0.28 * 42, mix(C.dim, C.white, 0.3), 806, 0.03, SPRING.snappy);
}

// ================================================================ post: bloom, two flashes, grain, vignette
let SMALL = null, SCTX = null, BLUR = null, BCTX = null, GRAIN = [], VIG = null;
function bloomAmount(u) {
  let b = 0.12;
  b += 0.45 * Math.exp(-Math.max(0, u - 48.2) * 3) * (u >= 48 ? 1 : 0);
  b += 0.22 * (bump(u, 96, 1.5) + bump(u, 100, 1.5));
  if (u >= 256 && u < 384) b += 0.65 * Math.exp(-(u - 256) * 1.2) + 0.14 * kickPulse(u);
  if (u >= 448 && u < 640) b += 0.08 * kickPulse(u);
  if (u >= 704 && u < 800) b += 0.65 * Math.exp(-(u - 704) * 1.2) + 0.14 * kickPulse(u);
  if (u >= 800) b += 0.5 * Math.exp(-(u - 800) * 1.5);
  return b;
}
function initPost() {
  SMALL = document.createElement('canvas'); SMALL.width = W / 4; SMALL.height = H / 4; SCTX = SMALL.getContext('2d');
  BLUR = document.createElement('canvas'); BLUR.width = W / 4; BLUR.height = H / 4; BCTX = BLUR.getContext('2d');
  for (let g = 0; g < 4; g++) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256;
    const c = cv.getContext('2d'), img = c.createImageData(256, 256), r = mulberry32(2000 + g);
    for (let i = 0; i < img.data.length; i += 4) { const v = r() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    c.putImageData(img, 0, 0); GRAIN.push(cv);
  }
  VIG = document.createElement('canvas'); VIG.width = W; VIG.height = H;
  const vc = VIG.getContext('2d');
  const gr = vc.createRadialGradient(CX, CY, H * 0.45, CX, CY, W * 0.62);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.6)');
  vc.fillStyle = gr; vc.fillRect(0, 0, W, H);
}
function post(ctx, u, t) {
  SCTX.globalCompositeOperation = 'copy'; SCTX.drawImage(ctx.canvas, 0, 0, W / 4, H / 4);
  BCTX.globalCompositeOperation = 'copy'; BCTX.filter = 'blur(5px)'; BCTX.drawImage(SMALL, 0, 0); BCTX.filter = 'none';
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(bloomAmount(u), 0, 1);
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(BLUR, 0, 0, W, H); ctx.restore();
  for (const fb of [256, 704]) {
    if (u >= fb && u < fb + 1) { ctx.save(); ctx.globalAlpha = 0.9 * Math.exp(-(u - fb) * 9); ctx.fillStyle = C.white; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  }
  ctx.drawImage(VIG, 0, 0);
  const fr = Math.floor(t * 30), g = GRAIN[fr % 4];
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.022;
  ctx.translate(-Math.floor(hash01(fr, 3) * 256), -Math.floor(hash01(fr, 5) * 256));
  ctx.fillStyle = ctx.createPattern(g, 'repeat'); ctx.fillRect(0, 0, W + 256, H + 256); ctx.restore();
}

// ================================================================ the film
M.film({
  fonts: [font(100, 900, DISPLAY), font(100, 300, DISPLAY), font(100, 200, DISPLAY), font(40, 500, UI)],
  hits: HITS,
  samples: 10,
  async init() { await loadLogo(); initPost(); },
  draw(ctx, u) {
    fill(ctx, C.bg);
    if (u < 92) sceneName(ctx, u);
    if (u < 256) sceneLetters(ctx, u);
    else if (u < 352) sceneDrop1(ctx, u);
    else if (u < 448) sceneRules(ctx, u);
    else if (u < 640) sceneTour(ctx, u);
    else if (u < 704) sceneOverview(ctx, u);
    else if (u < 800) sceneFinale(ctx, u);
    else sceneEnd(ctx, u);
  },
  post,
});
