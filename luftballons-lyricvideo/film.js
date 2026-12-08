// ZAEVEN – 99 Luftballons (Melodic Hardstyle Remix): lyric video. Pure function of time: window.seek(t) paints frame t.
// Shots and accents in beats (u) on the measured grid (beats.json); words on their sung times (t, lyrics.json).
// docs/shotlist.md is the plan. The story runs across the surfaces of a phone, dusk to sunrise, in an iOS-like
// design language: no real app logos, names or replicated screens; every icon is a generic pictogram drawn here.
// The song text is not reproduced: timing.json (tools/make_timing.py) holds each sung word's time and length, and
// only the title words as text. Every other word is drawn as a placeholder of its length that lights up on the beat
// it is sung. A licensed lyrics sheet aligned into lyrics_licensed.json (README) replaces the placeholders with words.
// music.json holds kicks, chops and hook notes.
import * as M from './lib/motion.js';

const { W, H, E, TAU, prog, lerp, clamp, springU, SPRING, wobble, bump, kf, font, layout, fill, rrect, hash01,
  noise1, mix } = M;

const C = { red: '#FF453A', redDeep: '#B3261E', white: '#FFFFFF', ink: '#0B0B0D', grey: '#8E8E93' };
const DISPLAY = 'Display', UI = 'UI';
const A = (a) => `rgba(255,255,255,${a})`;
const K = (a) => `rgba(0,0,0,${a})`;

let LYR = [], ANCH = {}, MUS = null, SPR = {}, MAP = null, ASH = null, SKY = null;

// ---------------------------------------------------------------------------------------------- accents
// [beat, label, sfx, opts]: the visual hits (render.mjs --hits); the soundtrack is the remix master itself.
const HITS = [
  [-0.28, 'radio hook', null], [16, 'header collapses, voice', null], [88, 'map: balloons lift off', null],
  [152, 'feed', null], [200, 'DROP 1 stories', null], [232, 'stickers', null], [278, 'tape stop', null],
  [280, 'chat', null], [312, 'voice message', null], [344, 'ash map', null], [376, 'FINAL app overview', null],
  [408, 'final words', null], [440, 'notifications', null], [456, 'lock screen', null], [488, 'last hit, end card', null],
];

// ---------------------------------------------------------------------------------------------- lyrics
const L = (i) => LYR[i];
const wordOn = (w, t) => t >= w.t0 - 0.04;
const uw = (w) => M.U(w.t0);
const UA = (k) => M.U(ANCH[k]);                       // story anchor (a sung word), in beats

// a word's width in the current font: its text if it has one, else its length in average letters
const AVG = new Map();
function wordWidth(ctx, w) {
  if (w.key) return ctx.measureText(w.key).width;
  let a = AVG.get(ctx.font);
  if (a === undefined) { a = ctx.measureText('enirstadhulgomb').width / 15; AVG.set(ctx.font, a); }
  return w.n * a;
}
// draw a word with its left edge at x on baseline y: the text, or a rounded placeholder over the x-height
function drawWord(ctx, w, x, y, size, width, color, { stroke = 0, strokeColor = 'rgba(0,0,0,0.85)' } = {}) {
  if (w.key) {
    if (stroke) { ctx.lineWidth = stroke; ctx.strokeStyle = strokeColor; ctx.lineJoin = 'round'; ctx.strokeText(w.key, x, y); }
    ctx.fillStyle = color; ctx.fillText(w.key, x, y);
    return;
  }
  const h = size * 0.42, inset = size * 0.04;
  if (stroke) { rrect(ctx, x + inset - stroke / 2, y - size * 0.52 - stroke / 2, width - 2 * inset + stroke, h + stroke, (h + stroke) / 2); ctx.fillStyle = strokeColor; ctx.fill(); }
  rrect(ctx, x + inset, y - size * 0.52, width - 2 * inset, h, h / 2); ctx.fillStyle = color; ctx.fill();
}

// Lay a line out once per font: words with x offsets, wrapped into <= 2 rows at maxW.
const LCACHE = new Map();
function lineLayout(ctx, line, f, maxW, gapEm = 0.28) {
  const key = `${line.t0}|${f}|${maxW}`;
  if (LCACHE.has(key)) return LCACHE.get(key);
  ctx.font = f;
  const space = ctx.measureText(' ').width * (gapEm / 0.28);
  const ws = line.words.map((w) => ({ w, width: wordWidth(ctx, w) }));
  const total = ws.reduce((s, x) => s + x.width, 0) + space * (ws.length - 1);
  let rows = [ws];
  if (total > maxW && ws.length > 1) {          // two balanced rows
    let best = null;
    for (let k = 1; k < ws.length; k++) {
      const a = ws.slice(0, k), b = ws.slice(k);
      const wa = a.reduce((s, x) => s + x.width, 0) + space * (a.length - 1);
      const wb = b.reduce((s, x) => s + x.width, 0) + space * (b.length - 1);
      const sc = Math.max(wa, wb);
      if (!best || sc < best.sc) best = { sc, rows: [a, b] };
    }
    rows = best.rows;
  }
  const out = rows.map((r) => {
    let x = 0;
    const items = r.map((it) => { const o = { ...it, x }; x += it.width + space; return o; });
    return { items, width: x - space };
  });
  const res = { rows: out, width: Math.max(...out.map((r) => r.width)) };
  LCACHE.set(key, res);
  return res;
}
function fitFont(ctx, line, weight, family, maxW, maxSize, rows = 2) {
  for (let s = maxSize; s > 40; s -= 4) {
    const f = font(s, weight, family);
    const lay = lineLayout(ctx, line, f, maxW);
    if (lay.rows.length <= rows && lay.width <= maxW) return { f, size: s, lay };
  }
  const f = font(40, weight, family);
  return { f, size: 40, lay: lineLayout(ctx, line, f, maxW) };
}

// ---------------------------------------------------------------------------------------------- drawing kit
function vgrad(ctx, stops, y0 = 0, y1 = H) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function glow(ctx, x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace('A', a)); g.addColorStop(1, color.replace('A', 0));
  ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function clouds(ctx, u, seed, alpha, n = 7, yMax = 0.55, tint = '255,255,255') {
  for (let i = 0; i < n; i++) {
    const r = 200 + hash01(i, seed) * 260;
    const span = W + 900;
    const x = ((hash01(i, seed + 1) * span + u * (3 + hash01(i, seed + 2) * 5)) % span) - 450;
    const y = 60 + hash01(i, seed + 3) * H * yMax;
    for (let j = 0; j < 3; j++) {
      const ox = (j - 1) * r * 0.62, oy = (j === 1 ? -0.18 : 0.05) * r, rr = r * (j === 1 ? 0.8 : 0.62);
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
      g.addColorStop(0, `rgba(${tint},${alpha})`); g.addColorStop(1, `rgba(${tint},0)`);
      ctx.fillStyle = g; ctx.fillRect(x + ox - rr, y + oy - rr, 2 * rr, 2 * rr);
    }
  }
}
function glass(ctx, x, y, w, h, r, a = 0.13, edge = 0.22, dark = false) {
  rrect(ctx, x, y, w, h, r);
  ctx.fillStyle = dark ? `rgba(18,20,26,${a})` : A(a); ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = A(edge); ctx.stroke();
}
function label(ctx, str, x, y, size, weight, color, align = 'left', family = UI, track = 0) {
  ctx.font = font(size, weight, family); ctx.fillStyle = color; ctx.textAlign = align;
  ctx.letterSpacing = `${track}px`; ctx.fillText(str, x, y); ctx.letterSpacing = '0px';
}
function pill(ctx, str, x, y, size, bg, fg, padX = 22, padY = 12) {
  ctx.font = font(size, 600, UI);
  const w = ctx.measureText(str).width + 2 * padX, h = size + 2 * padY;
  rrect(ctx, x - w / 2, y - h / 2, w, h, h / 2); ctx.fillStyle = bg; ctx.fill();
  label(ctx, str, x, y + size * 0.36, size, 600, fg, 'center');
  return w;
}

// balloon sprite: body centre (100,110) in a 200x260 canvas, body height 200
function makeBalloon(top, mid, edge) {
  const cv = document.createElement('canvas'); cv.width = 200; cv.height = 260;
  const c = cv.getContext('2d');
  c.beginPath();
  c.moveTo(100, 10);
  c.bezierCurveTo(158, 10, 186, 58, 184, 108);
  c.bezierCurveTo(182, 160, 140, 200, 104, 210);
  c.lineTo(96, 210);
  c.bezierCurveTo(60, 200, 18, 160, 16, 108);
  c.bezierCurveTo(14, 58, 42, 10, 100, 10);
  const g = c.createRadialGradient(70, 64, 6, 100, 112, 128);
  g.addColorStop(0, top); g.addColorStop(0.5, mid); g.addColorStop(1, edge);
  c.fillStyle = g; c.fill();
  c.save(); c.translate(66, 62); c.rotate(-0.55); c.beginPath(); c.ellipse(0, 0, 15, 30, 0, 0, TAU);
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.fill(); c.restore();
  c.beginPath(); c.moveTo(100, 208); c.lineTo(90, 224); c.lineTo(110, 224); c.closePath(); c.fillStyle = edge; c.fill();
  return cv;
}
function balloon(ctx, x, y, h, { alpha = 1, rot = 0, string = true, sway = 0, img = SPR.red, strAlpha = 0.45 } = {}) {
  if (h < 1 || alpha <= 0.002) return;
  const s = h / 200;
  ctx.save(); ctx.globalAlpha *= alpha;
  if (string) {
    const ky = y + 116 * s;
    ctx.beginPath(); ctx.moveTo(x, ky);
    ctx.quadraticCurveTo(x + sway * h * 0.45, ky + h * 0.9, x + sway * h * 0.15, ky + h * 1.9);
    ctx.strokeStyle = A(strAlpha); ctx.lineWidth = Math.max(1, 2.2 * s); ctx.stroke();
  }
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.drawImage(img, -100 * s, -110 * s, 200 * s, 260 * s);
  ctx.restore();
}

// icons (centre x,y; size s), stroked or filled in `col`
function icon(ctx, kind, x, y, s, col = C.white, lw = 0.09) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  switch (kind) {
    case 'heart':
      ctx.moveTo(0, 0.42); ctx.bezierCurveTo(-0.6, 0, -0.55, -0.5, -0.25, -0.5);
      ctx.bezierCurveTo(-0.08, -0.5, 0, -0.38, 0, -0.3); ctx.bezierCurveTo(0, -0.38, 0.08, -0.5, 0.25, -0.5);
      ctx.bezierCurveTo(0.55, -0.5, 0.6, 0, 0, 0.42); ctx.fill(); break;
    case 'comment':
      ctx.ellipse(0, -0.05, 0.48, 0.4, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-0.3, 0.2); ctx.lineTo(-0.42, 0.5); ctx.lineTo(-0.05, 0.32); ctx.fill(); break;
    case 'share':
      ctx.moveTo(0.48, -0.08); ctx.lineTo(0.02, -0.46); ctx.lineTo(0.02, -0.24);
      ctx.bezierCurveTo(-0.4, -0.2, -0.5, 0.15, -0.5, 0.42); ctx.bezierCurveTo(-0.35, 0.15, -0.15, 0.06, 0.02, 0.08);
      ctx.lineTo(0.02, 0.3); ctx.closePath(); ctx.fill(); break;
    case 'arrow':                                     // navigation: straight ahead
      ctx.moveTo(0, -0.55); ctx.lineTo(0.42, -0.08); ctx.lineTo(0.14, -0.08); ctx.lineTo(0.14, 0.55);
      ctx.lineTo(-0.14, 0.55); ctx.lineTo(-0.14, -0.08); ctx.lineTo(-0.42, -0.08); ctx.closePath(); ctx.fill(); break;
    case 'warn':
      ctx.moveTo(0, -0.5); ctx.lineTo(0.55, 0.45); ctx.lineTo(-0.55, 0.45); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#000'; ctx.fillRect(-0.045, -0.18, 0.09, 0.36); ctx.beginPath(); ctx.arc(0, 0.32, 0.055, 0, TAU); ctx.fill(); break;
    case 'send':
      ctx.moveTo(0, -0.45); ctx.lineTo(0.36, -0.06); ctx.moveTo(0, -0.45); ctx.lineTo(-0.36, -0.06);
      ctx.moveTo(0, -0.45); ctx.lineTo(0, 0.45); ctx.lineWidth = 0.14; ctx.stroke(); break;
    case 'play':
      ctx.moveTo(-0.25, -0.38); ctx.lineTo(0.4, 0); ctx.lineTo(-0.25, 0.38); ctx.closePath(); ctx.fill(); break;
    case 'eye':
      ctx.moveTo(-0.55, 0); ctx.quadraticCurveTo(0, -0.55, 0.55, 0); ctx.quadraticCurveTo(0, 0.55, -0.55, 0); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 0.16, 0, TAU); ctx.fill(); break;
    case 'drop':
      ctx.moveTo(0, -0.5); ctx.bezierCurveTo(0.35, -0.05, 0.4, 0.15, 0.4, 0.2); ctx.arc(0, 0.2, 0.4, 0, Math.PI);
      ctx.bezierCurveTo(-0.4, 0.15, -0.35, -0.05, 0, -0.5); ctx.fill(); break;
    case 'wind':
      ctx.moveTo(-0.5, -0.2); ctx.lineTo(0.2, -0.2); ctx.arc(0.2, -0.38, 0.18, Math.PI / 2, -Math.PI * 0.9, true);
      ctx.moveTo(-0.5, 0.05); ctx.lineTo(0.35, 0.05); ctx.moveTo(-0.5, 0.3); ctx.lineTo(0.1, 0.3);
      ctx.arc(0.1, 0.45, 0.15, -Math.PI / 2, Math.PI * 0.9); ctx.stroke(); break;
    case 'clock':
      ctx.arc(0, 0, 0.48, 0, TAU); ctx.moveTo(0, -0.28); ctx.lineTo(0, 0); ctx.lineTo(0.2, 0.12); ctx.stroke(); break;
    case 'note':
      ctx.ellipse(-0.18, 0.3, 0.17, 0.13, -0.4, 0, TAU); ctx.fill(); ctx.fillRect(-0.03, -0.45, 0.07, 0.75);
      ctx.beginPath(); ctx.moveTo(0.04, -0.45); ctx.quadraticCurveTo(0.42, -0.3, 0.3, -0.05); ctx.lineWidth = 0.1; ctx.stroke(); break;
    case 'pin':
      ctx.arc(0, -0.15, 0.32, Math.PI, 0); ctx.quadraticCurveTo(0.32, 0.1, 0, 0.5); ctx.quadraticCurveTo(-0.32, 0.1, -0.32, -0.15);
      ctx.fill(); ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(0, -0.15, 0.12, 0, TAU); ctx.fill(); break;
    case 'chevron':
      ctx.moveTo(0.15, -0.35); ctx.lineTo(-0.2, 0); ctx.lineTo(0.15, 0.35); ctx.lineWidth = 0.14; ctx.stroke(); break;
  }
  ctx.restore();
}

// melody as balloons: each note of the hook launches a balloon, height = pitch, one line (2 bars) per sweep
function melody(ctx, u, notes, { x0 = 260, x1 = 1660, yLo = 820, ySpan = 470, mLo = 73, mHi = 81, size = 64, octave = false,
  contour = 0.5, life = 8, alpha = 1, rise = 14 } = {}) {
  let prev = null;
  for (const [b, Ln, m] of notes) {
    if (b > u + 0.02 || u > b + life + 2) { prev = null; continue; }
    const ls = Math.floor(b / 8 + 1e-6) * 8;
    const x = lerp(x0, x1, (b - ls) / 8 + 0.03);
    const y0 = yLo - ((m - mLo) / (mHi - mLo)) * ySpan;
    const age = u - b;
    const k = springU(u, b - 0.06, SPRING.bouncy);
    const fade = (1 - prog(u, b + life, b + life + 2)) * alpha;
    const y = y0 - age * rise;
    if (prev && prev.ls === ls && contour > 0) {
      ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(x, y);
      ctx.strokeStyle = A(contour * fade * Math.min(1, k)); ctx.lineWidth = 4; ctx.stroke();
    }
    const h = size * (0.85 + Math.min(Ln, 2) * 0.22) * clamp(k, 0, 1.3);
    balloon(ctx, x, y, h, { alpha: fade, sway: Math.sin(b * 1.7 + age) * 0.25, rot: Math.sin(b * 2.3) * 0.08 });
    if (octave) balloon(ctx, x + size * 0.35, y - size * 0.95, h * 0.6, { alpha: fade * 0.9, sway: 0.2, string: false });
    prev = { x, y, ls };
  }
}

function lastBefore(list, u) { let r = -1e9; for (const k of list) { if (k <= u) r = k; else break; } return r; }
function kickPulse(u, amp = 0.012) { const k = lastBefore(MUS.kicks, u); return 1 + amp * Math.exp(-(u - k) * 6); }

// ---------------------------------------------------------------------------------------------- map
function buildMap() {
  const R = M.mulberry32(99);
  const m = { sea: new Path2D(), lake: new Path2D(), river: new Path2D(), parks: new Path2D(), major: new Path2D(),
    minor: new Path2D(), labels: [] };
  m.sea.moveTo(5100, -800);
  for (let y = -800; y <= 4400; y += 160) m.sea.lineTo(5000 + noise1(y / 500, 7) * 160 + noise1(y / 140, 8) * 30, y);
  m.sea.lineTo(9000, 4400); m.sea.lineTo(9000, -800); m.sea.closePath();
  m.lake.ellipse(2150, 820, 300, 170, 0.2, 0, TAU);
  m.river.moveTo(-800, 2700);
  for (let x = -800; x <= 5100; x += 100) m.river.lineTo(x, 2500 - x * 0.16 + noise1(x / 600, 3) * 220);
  [[700, 600, 380, 240], [3300, 2950, 460, 260], [2800, 650, 300, 200], [4200, 2100, 260, 340]].forEach(([x, y, w, h]) =>
    m.parks.roundRect(x, y, w, h, 60));
  for (let i = 0; i < 6; i++) {                   // major roads, east-west and north-south
    const y0 = 300 + i * 620 + R() * 200;
    m.major.moveTo(-800, y0);
    for (let x = -800; x <= 5100; x += 150) m.major.lineTo(x, y0 + noise1(x / 900 + i * 3, 11) * 160);
    const x0 = 200 + i * 820 + R() * 200;
    m.major.moveTo(x0, -800);
    for (let y = -800; y <= 4400; y += 150) m.major.lineTo(x0 + noise1(y / 900 + i * 5, 13) * 180, y);
  }
  for (let gx = -400; gx < 5000; gx += 165) {      // minor street grid with gaps
    for (let gy = -400; gy < 4200; gy += 165) {
      const j = R();
      if (j < 0.62) { m.minor.moveTo(gx, gy + R() * 20); m.minor.lineTo(gx + 165, gy + R() * 20); }
      if (R() < 0.62) { m.minor.moveTo(gx + R() * 20, gy); m.minor.lineTo(gx + R() * 20, gy + 165); }
    }
  }
  m.labels = [[1200, 1700, 'Altstadt'], [2900, 2350, 'Hafen'], [2150, 640, 'Nordsee-Park'], [3900, 900, 'Oberstadt'],
    [600, 3100, 'Südufer']];
  // the route: from home to the horizon
  const P = [[1200, 2000], [2300, 2650], [3900, 1150], [5650, 1450]];
  const pts = [];
  for (let i = 0; i <= 240; i++) {
    const s = i / 240, a = 1 - s;
    pts.push([a * a * a * P[0][0] + 3 * a * a * s * P[1][0] + 3 * a * s * s * P[2][0] + s * s * s * P[3][0],
      a * a * a * P[0][1] + 3 * a * a * s * P[1][1] + 3 * a * s * s * P[2][1] + s * s * s * P[3][1]]);
  }
  m.route = pts;
  m.routePath = new Path2D(); pts.forEach(([x, y], i) => (i ? m.routePath.lineTo(x, y) : m.routePath.moveTo(x, y)));
  return m;
}
function routeAt(p) {
  const pts = MAP.route, f = clamp(p) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), r = f - i;
  const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
  const dx = bx - ax, dy = by - ay, n = Math.hypot(dx, dy) || 1;
  return { x: lerp(ax, bx, r), y: lerp(ay, by, r), nx: -dy / n, ny: dx / n };
}
const PAL = {
  night: { land: '#171B23', water: '#0B1726', park: '#152019', minor: '#252B36', major: '#363E4E', label: 'rgba(160,170,190,0.55)' },
  ash: { land: '#3A3A3C', water: '#2A2A2D', park: '#363638', minor: '#444448', major: '#55555A', label: 'rgba(220,220,225,0.35)' },
  dawn: { land: '#F3E3DA', water: '#9CC3DD', park: '#CFE3C3', minor: '#FFFFFF', major: '#FFE2B8', label: 'rgba(60,40,50,0.5)' },
};
function drawMap(ctx, cx, cy, z, pal, { labels = true } = {}) {
  ctx.fillStyle = pal.land; ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(W / 2 - cx * z, H / 2 - cy * z); ctx.scale(z, z);
  ctx.fillStyle = pal.park; ctx.fill(MAP.parks);
  ctx.fillStyle = pal.water; ctx.fill(MAP.sea); ctx.fill(MAP.lake);
  ctx.strokeStyle = pal.water; ctx.lineWidth = 90; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(MAP.river);
  ctx.strokeStyle = pal.minor; ctx.lineWidth = Math.max(2.2 / z, 12); ctx.stroke(MAP.minor);
  ctx.strokeStyle = pal.major; ctx.lineWidth = Math.max(5 / z, 34); ctx.stroke(MAP.major);
  ctx.restore();
  if (labels) {
    for (const [x, y, s] of MAP.labels) label(ctx, s, W / 2 + (x - cx) * z, H / 2 + (y - cy) * z, 30, 600, pal.label, 'center', UI, 1);
    label(ctx, 'Horizont', W / 2 + (5800 - cx) * z, H / 2 + (1500 - cy) * z, Math.max(30, 120 * z), 300, pal.label, 'center', DISPLAY, 4);
  }
}
const toS = (x, y, cx, cy, z) => [W / 2 + (x - cx) * z, H / 2 + (y - cy) * z];

// ---------------------------------------------------------------------------------------------- S1 WEATHER (u < 88)
function radar(ctx, u, x, y) {
  for (const p of MUS.pings) {
    const d = u - p;
    if (d < 0 || d > 6) continue;
    for (let k = 0; k < 3; k++) {
      const q = (d - k * 0.6) / 5;
      if (q <= 0 || q >= 1) continue;
      ctx.beginPath(); ctx.arc(x, y, 60 + q * 900, 0, TAU);
      ctx.strokeStyle = A(0.28 * (1 - q)); ctx.lineWidth = 2; ctx.stroke();
    }
  }
}
function weatherCard(ctx, kind, x, y, w, h, u, t) {
  glass(ctx, x, y, w, h, 34, 0.12, 0.2);
  const pad = 36;
  const head = (ic, str) => { icon(ctx, ic, x + pad + 14, y + pad + 12, 28, A(0.6), 0.1); label(ctx, str, x + pad + 40, y + pad + 22, 26, 600, A(0.6), 'left', UI, 2); };
  if (kind === 'hourly') {
    head('clock', 'STÜNDLICH');
    const hrs = ['Jetzt', '21', '22', '23', '0', '1', '2', '3', '4', '5'];
    hrs.forEach((s, i) => {
      const cx = x + pad + 60 + i * ((w - 2 * pad - 120) / 9);
      label(ctx, s, cx, y + 128, 30, 600, A(0.9), 'center');
      balloon(ctx, cx, y + 178 + Math.sin(u * 0.9 + i) * 4, 44, { string: false });
      label(ctx, `${99 - i}°`, cx, y + h - 34, 34, 500, A(0.95), 'center');
    });
  } else if (kind === 'sight') {
    head('eye', 'SICHTWEITE');
    label(ctx, 'bis zum Horizont', x + pad, y + 150, 64, 300, C.white, 'left', DISPLAY);
    label(ctx, 'Klare Sicht. 99 Objekte am Himmel.', x + pad, y + h - 40, 30, 500, A(0.75));
  } else if (kind === 'humid') {
    head('drop', 'LUFTFEUCHTIGKEIT');
    label(ctx, '99 %', x + pad, y + 160, 92, 200, C.white, 'left', DISPLAY);
    label(ctx, 'Taupunkt: 9° gerade jetzt.', x + pad, y + h - 40, 30, 500, A(0.75));
  } else if (kind === 'rain') {
    head('drop', 'NIEDERSCHLAG');
    label(ctx, 'Luftballons', x + pad, y + 140, 58, 300, C.white, 'left', DISPLAY);
    for (let i = 0; i < 12; i++) {
      const bh = 40 + 60 * (0.5 + 0.5 * Math.sin(i * 0.9 + 1));
      const bx = x + pad + i * ((w - 2 * pad) / 12) + 14;
      rrect(ctx, bx, y + h - 34 - bh * 0.6, 18, bh * 0.6, 9); ctx.fillStyle = A(0.25); ctx.fill();
      balloon(ctx, bx + 9, y + h - 44 - bh * 0.6 - 16 + Math.sin(u * 1.3 + i) * 3, 26, { string: false });
    }
  } else if (kind === 'feels') {
    head('clock', 'GEFÜHLT');
    label(ctx, '99°', x + pad, y + 170, 110, 200, C.white, 'left', DISPLAY);
    label(ctx, 'Wie ein Sommer, der nicht endet.', x + pad, y + h - 40, 30, 500, A(0.75));
  } else if (kind === 'wind') {
    head('wind', 'WIND');
    label(ctx, '99', x + pad, y + 170, 110, 200, C.white, 'left', DISPLAY);
    label(ctx, 'km/h · Richtung Horizont', x + pad, y + 222, 30, 500, A(0.75));
    const cx = x + w - 160, cy = y + h / 2 + 10, r = 104;
    compass(ctx, u, cx, cy, r);
  }
}
function compass(ctx, u, cx, cy, r) {
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.strokeStyle = A(0.25); ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * TAU, l = i % 15 === 0 ? 16 : 7;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * (r - l), cy + Math.sin(a) * (r - l)); ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.strokeStyle = A(i % 15 === 0 ? 0.8 : 0.35); ctx.lineWidth = 2; ctx.stroke();
  }
  [['N', -Math.PI / 2], ['O', 0], ['S', Math.PI / 2], ['W', Math.PI]].forEach(([s, a]) =>
    label(ctx, s, cx + Math.cos(a) * (r - 36), cy + Math.sin(a) * (r - 36) + 9, 24, 600, A(0.7), 'center'));
  const ang = lerp(-2.2, 0.32, E.outCubic(prog(u, 66, 74))) + Math.sin(u * 2.1) * 0.03;   // swings to the horizon (ESE)
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
  ctx.beginPath(); ctx.moveTo(r * 0.78, 0); ctx.lineTo(-r * 0.2, -11); ctx.lineTo(-r * 0.2, 11); ctx.closePath();
  ctx.fillStyle = C.red; ctx.fill();
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fillStyle = C.white; ctx.fill();
  ctx.restore();
}
function karaoke(ctx, line, t, x, y, maxW, size, weight, { align = 'left', dim = 0.4, family = DISPLAY, enter = 1, lift = 0, accent = null } = {}) {
  const fitted = fitFont(ctx, line, weight, family, maxW, size);
  const { lay, f, size: sz } = fitted;
  ctx.font = f; ctx.textAlign = 'left';
  lay.rows.forEach((row, ri) => {
    const rx = align === 'center' ? x - row.width / 2 : x;
    const ry = y + ri * sz * 1.08 - (lay.rows.length - 1) * sz * 1.08 * (align === 'center' ? 0.5 : 0) - lift;
    row.items.forEach((it) => {
      const on = wordOn(it.w, t);
      const cur = accent && on && t < it.w.t1 + 0.12;
      ctx.globalAlpha = enter * (on ? 1 : dim);
      drawWord(ctx, it.w, rx + it.x, ry, sz, it.width, cur ? accent : C.white);
    });
  });
  ctx.globalAlpha = 1;
  return fitted;
}
// which line of [a..b] is on screen at time t (from 0.6 s before it starts until the next one takes over)
function activeLine(a, b, t, lead = 0.6) {
  let cur = -1;
  for (let i = a; i <= b; i++) if (t >= L(i).t0 - lead) cur = i;
  return cur;
}
function sceneWeather(ctx, u, t) {
  const k = prog(u, 0, 84);
  vgrad(ctx, [[0, mix('#16223F', '#0C1630', k)], [0.55, mix('#5A4877', '#2F4A7A', k)], [1, mix('#E98A7B', '#88A1CC', k)]]);
  clouds(ctx, u, 1, 0.09, 7, 0.6);
  // zoom into the compass at the turn (u 84-88): log scale towards the needle
  const zp = E.inCubic(prog(u, 84.4, 88));
  const z = Math.pow(16, zp);
  const cx0 = 96 + 840 + 24 + 840 - 160, cy0 = 690 + 150 + 10;      // compass centre in the wind card
  ctx.save();
  if (zp > 0) { ctx.translate(lerp(cx0, W / 2, zp), lerp(cy0, H / 2, zp)); ctx.scale(z, z); ctx.translate(-cx0, -cy0); }
  radar(ctx, u, W / 2, 330);
  // header: big centred, then collapses into the top-left (u 15.5-18)
  const c = E.inOutCubic(prog(u, 15.5, 18));
  const kin = springU(u, -1.7, SPRING.gentle);
  ctx.save();
  ctx.translate(lerp(W / 2, 330, c), lerp(330, 150, c)); ctx.scale(lerp(1, 0.36, c), lerp(1, 0.36, c));
  ctx.globalAlpha = clamp(kin * 1.5);
  label(ctx, 'Horizont', 0, -170 + (1 - kin) * 60, 56, 500, C.white, 'center');
  label(ctx, '99°', 30, 110 + (1 - kin) * 140, 330, 100, C.white, 'center', DISPLAY);
  const lb = springU(u, 2.6, SPRING.gentle);
  ctx.globalAlpha = clamp(lb * 1.4);
  label(ctx, 'Luftballons', 0, 185 + (1 - lb) * 30, 50, 500, C.white, 'center');
  label(ctx, 'H: 99°   T: 9°', 0, 250 + (1 - lb) * 30, 42, 500, A(0.85), 'center');
  ctx.restore();
  // cards
  const cardY = lerp(700, 690, c), cardH = 300;
  const stages = [[-99, 'hourly', null], [L(2).u0 - 1.5, 'sight', 'humid'], [L(4).u0 - 1.5, 'rain', 'feels'], [L(6).u0 - 1.5, 'wind', null]];
  const entry = springU(u, 7.5, SPRING.gentle);
  ctx.save(); ctx.translate(0, (1 - entry) * 420);
  stages.forEach(([us, a, b], i) => {
    const next = stages[i + 1];
    const kIn = i === 0 ? 1 : springU(u, us, SPRING.gentle);
    const kOut = next ? springU(u, next[0], SPRING.gentle) : 0;
    if (kIn <= 0 || kOut >= 1) return;
    const dx = (1 - kIn) * W * 0.6 - kOut * W * 0.6;
    ctx.globalAlpha = clamp(kIn) * (1 - clamp(kOut));
    if (a === 'hourly') weatherCard(ctx, a, 96 + dx, cardY, 1728, cardH, u, t);
    else if (a === 'wind') { weatherCard(ctx, 'feels', 96 + dx, cardY, 840, cardH, u, t); weatherCard(ctx, a, 96 + 864 + dx, cardY, 864, cardH, u, t); }
    else { weatherCard(ctx, a, 96 + dx, cardY, 840, cardH, u, t); weatherCard(ctx, b, 96 + 864 + dx, cardY, 864, cardH, u, t); }
  });
  ctx.globalAlpha = 1; ctx.restore();
  // balloons rising through the cards on the title words (lines 3 and 7)
  for (const [li, n, seed, sz] of [[2, 6, 3, 90], [6, 40, 7, 34]]) {
    const w0 = UA(li === 2 ? 'rise1' : 'rise2') - 0.5;
    for (let i = 0; i < n; i++) {
      const d = u - w0 - hash01(i, seed) * 3;
      if (d < 0 || d > 22) continue;
      const x = 160 + hash01(i, seed + 1) * 1600 + Math.sin(d * 0.5 + i) * 30;
      const y = H + 120 - d * (48 + hash01(i, seed + 2) * 30) * (sz > 50 ? 1.4 : 1);
      balloon(ctx, x, y, sz * (0.7 + hash01(i, seed + 3) * 0.6), { sway: Math.sin(d + i) * 0.3, alpha: sz > 50 ? 1 : 0.85 });
    }
  }
  // the lyric: the big thin line where the temperature was
  const li = activeLine(0, 7, t);
  if (li >= 0 && u >= 16) {
    const ln = L(li), nx = li < 7 ? L(li + 1) : null;
    const kin2 = springU(M.U(t), M.U(ln.t0 - 0.6), SPRING.gentle);
    const out = nx ? springU(M.U(t), M.U(nx.t0 - 0.6), SPRING.gentle) : prog(u, 83, 84.5);
    ctx.save(); ctx.globalAlpha = 1;
    karaoke(ctx, ln, t, 96, 520 + (1 - kin2) * 70 - out * 90, 1728, 132, 200, { enter: clamp(kin2) * (1 - clamp(out)), dim: 0.38 });
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------- S2 MAP (88..152)
function mapCam(u) {
  const zKeys = [[88, 1.6], [89, 0.42], [100, 0.4], [120, 0.36], [135.5, 0.36], [137, 0.24]];
  const xKeys = [[88, 1200], [89, 1700], [100, 2300], [120, 3100], [135.5, 3500], [137, 3300]];
  const yKeys = [[88, 2000], [89, 2000], [100, 2050], [120, 1800], [135.5, 1650], [137, 1800]];
  const sp = (keys) => { let v = keys[0][1]; for (let i = 1; i < keys.length; i++) v += (keys[i][1] - keys[i - 1][1]) * springU(u, keys[i][0], SPRING.gentle); return v; };
  // zoom in log space: spring the exponent
  let lz = Math.log(zKeys[0][1]);
  for (let i = 1; i < zKeys.length; i++) lz += (Math.log(zKeys[i][1]) - Math.log(zKeys[i - 1][1])) * springU(u, zKeys[i][0], SPRING.gentle);
  return { cx: sp(xKeys), cy: sp(yKeys), z: Math.exp(lz) };
}
function sceneMap(ctx, u, t) {
  const { cx, cy, z } = mapCam(u);
  drawMap(ctx, cx, cy, z, PAL.night);
  const uAl = UA('warn');
  const tint = prog(u, uAl, uAl + 0.5) * (1 - prog(u, 135, 137));
  if (tint > 0) { ctx.fillStyle = `rgba(255,40,30,${tint * (0.12 + 0.06 * Math.sin(u * Math.PI))})`; ctx.fillRect(0, 0, W, H); }
  // restricted zone grows from the command pin
  const uGen = UA('zone');
  const zk = springU(u, uGen, SPRING.gentle);
  if (zk > 0) {
    const [px, py] = toS(2500, 2850, cx, cy, z);
    ctx.save(); ctx.globalAlpha = clamp(zk) * (1 - prog(u, 147, 150));
    ctx.beginPath(); ctx.ellipse(px, py - 120 * z, 900 * z * zk, 520 * z * zk, -0.2, 0, TAU);
    ctx.fillStyle = 'rgba(255,69,58,0.16)'; ctx.fill();
    ctx.setLineDash([14, 10]); ctx.strokeStyle = C.red; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
    icon(ctx, 'pin', px, py - 30, 70, C.red);
    pill(ctx, 'Sperrgebiet', px, py + 44, 26, 'rgba(255,69,58,0.9)', C.white);
    ctx.restore();
  }
  // route
  ctx.save();
  ctx.translate(W / 2 - cx * z, H / 2 - cy * z); ctx.scale(z, z);
  ctx.setLineDash([3 / z * 6, 3 / z * 8]); ctx.lineDashOffset = -u * 30 / z;
  ctx.strokeStyle = A(0.85); ctx.lineWidth = 5 / z; ctx.lineCap = 'round'; ctx.stroke(MAP.routePath);
  ctx.restore(); ctx.setLineDash([]);
  // home: the location arrow (match cut from the compass needle)
  const [hx, hy] = toS(1200, 2000, cx, cy, z);
  const pr = 0.5 + 0.5 * Math.sin(u * Math.PI);
  ctx.beginPath(); ctx.arc(hx, hy, 46 + pr * 18, 0, TAU); ctx.fillStyle = A(0.12); ctx.fill();
  ctx.save(); ctx.translate(hx, hy); ctx.rotate(0.32);
  const asz = Math.max(26, 60 * z);
  ctx.beginPath(); ctx.moveTo(asz * 1.1, 0); ctx.lineTo(-asz * 0.5, -asz * 0.6); ctx.lineTo(-asz * 0.2, 0); ctx.lineTo(-asz * 0.5, asz * 0.6); ctx.closePath();
  ctx.fillStyle = C.white; ctx.fill(); ctx.restore();
  // 99 balloons along the route; "unknown objects" (grey ?) from the UFO word until the last line
  const uUfo = UA('unknown'), uBack = UA('back');
  for (let i = 0; i < 99; i++) {
    const d0 = 88.2 + hash01(i, 21) * 6;
    const p = E.outCubic(prog(u, d0, 160)) * (0.55 + hash01(i, 22) * 0.5);
    if (u < d0) continue;
    const r = routeAt(p), off = (hash01(i, 23) - 0.5) * 900 * Math.min(1, (u - d0) / 8);
    const wx = r.x + r.nx * off + noise1(u * 0.2 + i, 24) * 60, wy = r.y + r.ny * off + noise1(u * 0.2 + i, 25) * 60;
    const [sx, sy] = toS(wx, wy, cx, cy, z);
    if (sx < -60 || sx > W + 60 || sy < -80 || sy > H + 80) continue;
    const lift = springU(u, d0, SPRING.bouncy);
    const fl = clamp((u - uUfo - hash01(i, 26) * 2) / 0.5) * (1 - clamp((u - uBack - hash01(i, 27) * 1.5) / 0.5));
    const flip = Math.cos(fl * Math.PI);
    const sz = (34 + hash01(i, 28) * 16) * clamp(lift, 0, 1.2);
    ctx.save(); ctx.translate(sx, sy); ctx.scale(Math.abs(flip) + 0.02, 1);
    if (flip >= 0) balloon(ctx, 0, 0, sz, { sway: Math.sin(u + i) * 0.3, strAlpha: 0.35 });
    else {
      ctx.beginPath(); ctx.arc(0, 0, sz * 0.48, 0, TAU); ctx.fillStyle = '#5B606C'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = A(0.5); ctx.stroke();
      label(ctx, '?', 0, sz * 0.2, sz * 0.55, 700, C.white, 'center');
    }
    ctx.restore();
  }
  if (u > uUfo + 0.8 && u < uBack) {
    const k = springU(u, uUfo + 0.8, SPRING.snappy) * (1 - prog(u, uBack - 1, uBack));
    const c = routeAt(0.42), [lx, ly] = toS(c.x, c.y - 300, cx, cy, z);
    ctx.globalAlpha = clamp(k); pill(ctx, 'Unbekannte Objekte', lx, ly - (1 - k) * 20, 30, 'rgba(40,44,54,0.92)', C.white, 26, 14); ctx.globalAlpha = 1;
  }
  // the squadron: five jets in a V with contrails
  const uJet = UA('jets');
  const jp = prog(u, uJet - 0.5, uJet + 9);
  if (jp > 0 && jp < 1) {
    for (let j = 0; j < 5; j++) {
      const off = [0, -1, 1, -2, 2][j];
      const back = Math.abs(off) * 0.035;
      const q = jp - back;
      const x = lerp(-200, W + 300, q) + off * 40, y = lerp(H * 0.86, H * 0.12, q) + Math.abs(off) * 70;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 900 * 0.6, y + 900 * 0.32);
      const g = ctx.createLinearGradient(x, y, x - 540, y + 290); g.addColorStop(0, A(0.6)); g.addColorStop(1, A(0));
      ctx.strokeStyle = g; ctx.lineWidth = 4; ctx.stroke();
      ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5);
      ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(-18, -16); ctx.lineTo(-10, 0); ctx.lineTo(-18, 16); ctx.closePath();
      ctx.fillStyle = C.white; ctx.fill(); ctx.restore();
    }
  }
  // bottom sheet
  const sk = springU(u, 89, SPRING.gentle);
  ctx.save(); ctx.translate(0, (1 - sk) * 260);
  glass(ctx, 96, 852, 700, 168, 34, 0.82, 0.16, true);
  balloon(ctx, 160, 922, 56, { string: false });
  label(ctx, '99 Luftballons', 210, 918, 40, 600, C.white);
  label(ctx, 'Unterwegs · Ziel: Horizont', 210, 964, 30, 500, A(0.6));
  const cnt = Math.round(99 * E.outCubic(prog(u, 88, 96)));
  label(ctx, `${cnt}`, 760, 962, 84, 200, C.white, 'right', DISPLAY);
  ctx.restore();
  // alert banner
  const ak = springU(u, uAl - 0.2, SPRING.snappy) - springU(u, 135, SPRING.snappy);
  // navigation banner with the lyric as the instruction
  const nb = springU(u, 88.5, SPRING.snappy);
  const by = 60 - (1 - nb) * 260 + clamp(ak) * 170;
  glass(ctx, 96, by, 1728, 210, 40, 0.86, 0.14, true);
  icon(ctx, 'arrow', 196, by + 92, 110, C.white);
  label(ctx, `${Math.max(1, Math.round(99 - (u - 88) * 1.4))} m`, 196, by + 186, 30, 600, A(0.65), 'center');
  const li = activeLine(8, 15, t, 0.45);
  if (li >= 0) {
    const ln = L(li), nx = li < 15 ? L(li + 1) : null;
    const out = nx ? clamp((t - (nx.t0 - 0.45)) / 0.25) : 0;
    ctx.save(); rrect(ctx, 290, by + 10, 1520, 190, 30); ctx.clip();
    const fitted = fitFont(ctx, ln, 600, UI, 1480, 88, 1);
    ctx.font = fitted.f; ctx.textAlign = 'left';
    for (const it of fitted.lay.rows[0].items) {
      const q = clamp((t - (it.w.t0 - 0.04)) / 0.12);
      if (q <= 0) continue;
      ctx.globalAlpha = q * (1 - out);
      drawWord(ctx, it.w, 310 + it.x, by + 136 + (1 - E.outCubic(q)) * 30 - out * 50, fitted.size, it.width, C.white);
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if (ak > 0.001) {
    const ay = 60 - (1 - clamp(ak)) * 220;
    ctx.save(); ctx.globalAlpha = clamp(ak * 1.5);
    rrect(ctx, 96, ay, 1728, 150, 36); ctx.fillStyle = 'rgba(255,69,58,0.94)'; ctx.fill();
    icon(ctx, 'warn', 170, ay + 75, 70, C.white);
    label(ctx, 'Warnung', 240, ay + 66, 40, 700, C.white);
    label(ctx, 'Unbekannte Flugobjekte über dem Horizont', 240, ay + 112, 32, 500, A(0.92));
    label(ctx, 'jetzt', 1780, ay + 66, 28, 500, A(0.8), 'right');
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------------------------- S3 FEED (152..200)
const SWIPES = () => [151.5, L(17).u0 - 0.4, L(18).u0 - 0.4, L(19).u0 - 0.4, 184, 185, 186, 187, 188, 189, 190, 191, 192, 192.5, 193,
  193.5, 194, 194.5, 195, 195.5];
function feedVideo(ctx, kind, w, h, u) {
  const k = ((kind % 5) + 5) % 5;
  if (k === 0 || k === 1) {                         // jets over a dusk sky
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2B2440'); g.addColorStop(1, '#D9845F');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const n = k === 0 ? 3 : 9;
    for (let j = 0; j < n; j++) {
      const off = k === 1 ? [0, -1, 1, -2, 2, -3, 3, -4, 4][j] : j - 1;
      const q = ((u * 0.12 + hash01(j, 4 + k) * (k === 0 ? 1 : 0.02)) % 1.4) - 0.2;
      const x = lerp(-80, w + 80, q) + (k === 1 ? -Math.abs(off) * 34 : 0), y = h * (k === 1 ? 0.42 : 0.3 + j * 0.18) + (k === 1 ? Math.abs(off) * 26 + off * 8 : 0);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 300, y + 30); ctx.strokeStyle = A(0.35); ctx.lineWidth = 3; ctx.stroke();
      ctx.save(); ctx.translate(x, y); ctx.scale(1.4, 1.4);
      ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-14, -12); ctx.lineTo(-8, 0); ctx.lineTo(-14, 12); ctx.closePath();
      ctx.fillStyle = '#121218'; ctx.fill(); ctx.restore();
    }
  } else if (k === 2) {                             // stars rushing past
    const gs = ctx.createLinearGradient(0, 0, 0, h); gs.addColorStop(0, '#0B1A3A'); gs.addColorStop(1, '#3A2D6B');
    ctx.fillStyle = gs; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 140; i++) {
      const a = hash01(i, 31) * TAU, d0 = hash01(i, 32);
      const d = ((d0 + u * 0.35) % 1) ** 2.2;
      const r0 = d * Math.max(w, h) * 0.9, r1 = r0 * 0.86;
      ctx.beginPath(); ctx.moveTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1); ctx.lineTo(w / 2 + Math.cos(a) * r0, h / 2 + Math.sin(a) * r0);
      ctx.strokeStyle = A(0.3 + 0.7 * d); ctx.lineWidth = 1 + 3 * d; ctx.stroke();
    }
  } else if (k === 3) {                             // fireworks
    const gf = ctx.createLinearGradient(0, 0, 0, h); gf.addColorStop(0, '#120A26'); gf.addColorStop(1, '#4A1F4A');
    ctx.fillStyle = gf; ctx.fillRect(0, 0, w, h);
    for (let b = 0; b < 6; b++) {
      const u0 = Math.floor((u - b * 0.7) / 4.2) * 4.2 + b * 0.7;
      fireworkAt(ctx, u, u0, w * (0.2 + hash01(b + Math.floor(u0), 41) * 0.6), h * (0.2 + hash01(b, 42) * 0.35), b + Math.floor(u0), 0.6);
    }
  } else {                                          // a cloud of balloons
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3A6EA5'); g.addColorStop(1, '#BFD6EA');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) {
      const y = h + 80 - ((u * 40 + hash01(i, 51) * h * 1.4) % (h * 1.4));
      balloon(ctx, hash01(i, 52) * w, y, 40 + hash01(i, 53) * 50, { sway: Math.sin(u + i) * 0.3 });
    }
  }
}
function fireworkAt(ctx, u, u0, x, y, seed, sc = 1) {
  const d = u - u0;
  if (d < 0 || d > 3.2) return;
  const n = 46, a = 1 - d / 3.2;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * TAU + hash01(i, seed) * 0.12;
    const sp = (230 + hash01(i, seed + 1) * 120) * sc;
    const e = E.outCubic(Math.min(1, d / 1.3));
    const px = x + Math.cos(ang) * sp * e, py = y + Math.sin(ang) * sp * e + d * d * 22 * sc;
    const e2 = E.outCubic(Math.max(0, Math.min(1, (d - 0.25) / 1.3)));
    const qx = x + Math.cos(ang) * sp * e2, qy = y + Math.sin(ang) * sp * e2 + Math.max(0, d - 0.25) ** 2 * 22 * sc;
    const col = i % 3 === 0 ? `rgba(255,69,58,${a})` : `rgba(255,236,214,${a})`;
    ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(px, py); ctx.strokeStyle = col; ctx.lineWidth = 2.6 * sc; ctx.stroke();
  }
  if (d < 0.35) glow(ctx, x, y, 260 * sc, 'rgba(255,230,200,A)', 0.5 * (1 - d / 0.35));
}
function sceneFeed(ctx, u, t) {
  fill(ctx, '#07070A');
  const sw = SWIPES();
  let f = 0;
  for (const s of sw) f += clamp(springU(u, s, SPRING.snappy), 0, 1.15);
  // stutter on the chops: the video content repeats its slice
  let uc = u;
  for (const [c0, len, kind] of MUS.chops) if ((kind === 'st') && u >= c0 && u < c0 + len) uc = c0;
  // the frame grows to full screen with the roll (u 192-196)
  const g = E.inOutCubic(prog(u, 191, 196));
  const ch = lerp(1000, H, g), cw = lerp(562, W, g), cxp = W / 2, cy0 = lerp(40, 0, g), rad = lerp(40, 0, g);
  // side feeds
  for (const side of [-1, 1]) {
    const sx = cxp + side * lerp(600, 1400, g), sh = 860, sw2 = 484;
    ctx.save(); rrect(ctx, sx - sw2 / 2, 110, sw2, sh, 34); ctx.clip(); ctx.translate(sx - sw2 / 2, 110);
    feedVideo(ctx, Math.floor(f) + side * 2 + 1, sw2, sh, uc + side * 3);
    ctx.fillStyle = K(0.55); ctx.fillRect(0, 0, sw2, sh);
    ctx.restore();
  }
  // the centre feed: videos stacked vertically, f scrolls them up
  ctx.save(); rrect(ctx, cxp - cw / 2, cy0, cw, ch, rad); ctx.clip();
  const fi = Math.floor(f), fr = f - fi;
  for (const j of [fi, fi + 1]) {
    ctx.save(); ctx.translate(cxp - cw / 2, cy0 + (j - f) * ch);
    feedVideo(ctx, j, cw, ch, uc);
    ctx.restore();
  }
  ctx.restore();
  // overlays on the centre card: action column, handle, sound
  const ox = cxp + cw / 2 - 58, ov = 1 - g * 0.6;
  ctx.save(); ctx.globalAlpha = ov;
  const likes = 9.9 + (u - 152) * 0.21;
  [['heart', 520, `${likes.toFixed(1)}K`], ['comment', 640, `${Math.floor(99 + (u - 152) * 7)}`], ['share', 760, 'Teilen']].forEach(([ic, y, s], i) => {
    const pop = 1 + 0.25 * bump(u, sw[Math.min(sw.length - 1, i + 1)], 0.3);
    icon(ctx, ic, ox, y, 64 * pop, ic === 'heart' ? C.red : C.white);
    label(ctx, s, ox, y + 66, 24, 600, C.white, 'center');
  });
  label(ctx, '@horizont', cxp - cw / 2 + 32, cy0 + ch - 92, 30, 600, C.white);
  icon(ctx, 'note', cxp - cw / 2 + 44, cy0 + ch - 48, 30, C.white);
  label(ctx, 'Originalton – ZAEVEN', cxp - cw / 2 + 66, cy0 + ch - 38, 26, 500, A(0.85));
  ctx.restore();
  // caption: the lyric, word stamps, white with a dark outline
  const li = activeLine(16, 19, t, 0.3);
  if (li >= 0 && u < 184.5) {
    const ln = L(li);
    const fitted = fitFont(ctx, ln, 700, UI, 1100, 92, 2);
    ctx.font = fitted.f; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    fitted.lay.rows.forEach((row, ri) => {
      const rx = W / 2 - row.width / 2, ry = 400 + ri * fitted.size * 1.12 - (fitted.lay.rows.length - 1) * fitted.size * 0.56;
      row.items.forEach((it) => {
        const s = springU(t / 0.4, (it.w.t0 - 0.04) / 0.4, SPRING.snappy);
        if (s <= 0) return;
        const sc = lerp(1.35, 1, clamp(s));
        ctx.save(); ctx.translate(rx + it.x + it.width / 2, ry); ctx.scale(sc, sc); ctx.globalAlpha = clamp(s * 2);
        drawWord(ctx, it.w, -it.width / 2, 0, fitted.size, it.width, C.white, { stroke: 12 });
        ctx.restore();
      });
    });
  }
  // the breath: everything freezes and goes dark, the last word alone
  const br = prog(u, 196, 197.2);
  if (br > 0) {
    ctx.fillStyle = K(0.92 * br); ctx.fillRect(0, 0, W, H);
    const lk = springU(u, 197.9, SPRING.gentle);
    if (lk > 0) { ctx.globalAlpha = clamp(lk); label(ctx, 'Luft—', W / 2, H / 2 + 40 - (1 - lk) * 20, 130, 100, C.white, 'center', DISPLAY); ctx.globalAlpha = 1; }
  }
}

// ---------------------------------------------------------------------------------------------- S4 STORIES (200..280)
function skyline(ctx, base, u, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha;
  for (const b of SKY) {
    ctx.fillStyle = '#04050A'; ctx.fillRect(b.x, base - b.h, b.w, b.h + 4);
    for (const wdw of b.win) {
      const on = hash01(wdw.i + Math.floor(u / 8), 61) > 0.35;
      if (!on) continue;
      ctx.fillStyle = `rgba(255,214,160,${0.35 + 0.4 * hash01(wdw.i, 62)})`;
      ctx.fillRect(b.x + wdw.x, base - b.h + wdw.y, 6, 9);
    }
  }
  ctx.restore();
}
function storyScene(ctx, kind, u, u0) {
  const d = u - u0;
  vgrad(ctx, [[0, '#04050C'], [0.6, '#160F2E'], [1, '#3A1838']]);
  for (let i = 0; i < 70; i++) {                    // stars
    ctx.fillStyle = A(0.25 + 0.5 * hash01(i, 71)); ctx.fillRect(hash01(i, 72) * W, hash01(i, 73) * H * 0.6, 2, 2);
  }
  if (kind === 0) {                                 // a wall of balloons from below
    for (let layer = 0; layer < 3; layer++) {
      for (let i = 0; i < 26; i++) {
        const sp = [70, 110, 170][layer], sz = [40, 70, 120][layer];
        const y = H + 200 - ((d * sp + hash01(i, 80 + layer) * 1700) % 1700);
        balloon(ctx, hash01(i, 83 + layer) * W, y, sz * (0.8 + hash01(i, 86) * 0.4), { alpha: [0.35, 0.5, 0.7][layer], sway: Math.sin(d + i) * 0.3, img: SPR.dim, strAlpha: 0.2 });
      }
    }
  } else if (kind === 1) {                          // over the city
    for (let i = 0; i < 40; i++) {
      const y = 760 - ((d * 50 + hash01(i, 90) * 900) % 900);
      balloon(ctx, hash01(i, 91) * W, y, 30 + hash01(i, 92) * 40, { alpha: 0.6, sway: Math.sin(d + i) * 0.2, img: SPR.dim, strAlpha: 0.2 });
    }
    skyline(ctx, H, u);
  } else if (kind === 2) {                          // one balloon, close
    for (let i = 0; i < 18; i++) glow(ctx, hash01(i, 95) * W, hash01(i, 96) * H, 60 + hash01(i, 97) * 80, 'rgba(255,190,150,A)', 0.12);
    const s = 1 + d * 0.02;
    balloon(ctx, W * 0.5 + Math.sin(d * 0.6) * 30, 500 - d * 6, 620 * s, { rot: Math.sin(d * 0.7) * 0.06, sway: Math.sin(d * 0.8) * 0.2, strAlpha: 0.3, img: SPR.dim, alpha: 0.75 });
  } else {                                          // fireworks wide over the skyline
    skyline(ctx, H, u, 0.9);
  }
}
function storyFireworks(ctx, u, from, to, scale = 1) {
  for (let k = Math.floor(u - 3.2); k <= Math.floor(u); k++) {
    if (k < from || k >= to || k % 2 !== 0) continue;
    fireworkAt(ctx, u, k, 240 + hash01(k, 101) * 1440, 160 + hash01(k, 102) * 380, k, scale * (0.8 + hash01(k, 103) * 0.6));
  }
}
const STORY = [[200, 0], [208, 1], [216, 2], [224, 3], [232, 1], [240, 3], [248, 0], [256, 2], [264, 0], [272, 3]];
function sceneStories(ctx, u, t) {
  // stutter + tape stop remap the content clock
  let uc = u;
  if (u >= 276 && u < 278) uc = 276 + ((u - 276) % 0.25);
  if (u >= 278) { const d = Math.min(u - 278, 1.6); uc = 278 + d - (d * d) / 3.2; }
  const st = STORY.filter(([s]) => s <= uc).pop() || STORY[0];
  const ts = u >= 278 ? 1 - E.inCubic(prog(u, 278, 279.6)) : 1;
  ctx.save();
  if (ts < 1) { ctx.translate(0, H / 2); ctx.scale(1, Math.max(0.004, ts)); ctx.translate(0, -H / 2); }
  const kp = kickPulse(uc, 0.014) * (1 + 0.07 * (1 - clamp(springU(u, 200, SPRING.snappy))) * (u >= 200 ? 1 : 0));
  ctx.save(); M.zoomAbout(ctx, kp, W / 2, H / 2);
  storyScene(ctx, st[1], uc, st[0]);
  storyFireworks(ctx, uc, 200, 278, st[1] === 3 ? 1.4 : 1);
  if (st[1] === 3) skyline(ctx, H, uc, 1);
  // the lead as balloons (drop 1, reprise)
  melody(ctx, uc, MUS.lead, { size: 70, contour: 0.8 });
  // chop answers: reactions floating up
  for (const [c0, , kind] of MUS.chops) {
    if (kind !== 'lb' || c0 < 200 || c0 > 280) continue;
    const d = uc - c0;
    if (d < 0 || d > 5) continue;
    for (let i = 0; i < 9; i++) {
      const q = d - i * 0.12;
      if (q < 0) continue;
      balloon(ctx, 1640 + Math.sin(q * 2 + i) * 50 + i * 12, 980 - q * 170, 36, { string: false, alpha: 1 - prog(q, 3, 4.5) });
    }
    const pk = springU(uc, c0, SPRING.bouncy);
    ctx.save(); ctx.globalAlpha = clamp(pk) * (1 - prog(d, 2.6, 3.4)); ctx.translate(1640, 900); ctx.rotate(-0.08); ctx.scale(clamp(pk, 0, 1.2), clamp(pk, 0, 1.2));
    pill(ctx, 'Luftballons', 0, 0, 34, C.white, C.ink, 26, 14); ctx.restore();
  }
  ctx.restore();
  // story chrome: bars (one per bar) + avatar row
  const seg0 = uc < 232 ? 200 : uc < 264 ? 232 : 264, nSeg = seg0 === 264 ? 4 : 8;
  const gw = (1728 - (nSeg - 1) * 8) / nSeg;
  for (let i = 0; i < nSeg; i++) {
    const p = clamp((uc - seg0 - i * 4) / 4);
    rrect(ctx, 96 + i * (gw + 8), 40, gw, 6, 3); ctx.fillStyle = A(0.35); ctx.fill();
    if (p > 0) { rrect(ctx, 96 + i * (gw + 8), 40, gw * p, 6, 3); ctx.fillStyle = C.white; ctx.fill(); }
  }
  ctx.beginPath(); ctx.arc(132, 104, 30, 0, TAU); ctx.fillStyle = '#1C1C22'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = C.red; ctx.stroke();
  balloon(ctx, 132, 102, 34, { string: false });
  label(ctx, '99 Luftballons', 180, 114, 32, 600, C.white);
  label(ctx, 'jetzt', 420, 114, 28, 500, A(0.6));
  // stickers: the voice lines of drop 1
  for (let li = 20; li <= 23; li++) {
    const ln = L(li), nx = li < 23 ? L(li + 1) : null;
    const uin = M.U(ln.t0) - 0.3, uout = nx ? M.U(nx.t0) - 0.3 : 266;
    if (uc < uin || uc > uout + 3) continue;
    const pin = springU(uc, uin, SPRING.bouncy), pout = springU(uc, uout, SPRING.gentle);
    const rot = [-0.045, 0.035, -0.03, 0.04][li - 20];
    const fitted = fitFont(ctx, ln, 700, UI, 1300, 86, 1);
    const tw = fitted.lay.width, th = fitted.size;
    ctx.save();
    ctx.translate(W / 2, 760 - clamp(pout) * 330); ctx.rotate(rot); const s = clamp(pin, 0, 1.25) * lerp(1, 0.55, clamp(pout)); ctx.scale(s, s);
    ctx.globalAlpha = 1 - clamp(pout) * 0.9;
    rrect(ctx, -tw / 2 - 40, -th * 0.95, tw + 80, th * 1.45, 26); ctx.fillStyle = C.white; ctx.fill();
    ctx.font = fitted.f; ctx.textAlign = 'left';
    for (const it of fitted.lay.rows[0].items) {
      const on = wordOn(it.w, t);
      drawWord(ctx, it.w, -tw / 2 + it.x, th * 0.18, th, it.width, on ? C.ink : 'rgba(11,11,13,0.2)');
      if (on && t < it.w.t1 + 0.1) { ctx.fillStyle = C.red; ctx.fillRect(-tw / 2 + it.x, th * 0.3, it.width, 8); }
    }
    ctx.restore();
  }
  // flash on the drop (one of two)
  const fl = 1 - prog(u, 200, 200.7);
  if (u >= 200 && fl > 0) { ctx.fillStyle = A(0.65 * fl * fl); ctx.fillRect(0, 0, W, H); }
  ctx.restore();
  if (u >= 278) { ctx.fillStyle = `rgba(0,0,0,${prog(u, 278.6, 279.6)})`; ctx.fillRect(0, 0, W, H); }
  if (u >= 279.6) fill(ctx, '#000');
}
function glitch(ctx, u) {
  // post pass: horizontal slice offsets for the screech (u 270.55-271.6) and the stutter (u 276-278)
  const on = (u >= 270.55 && u < 271.6) || (u >= 276 && u < 278 && ((u - 276) % 0.25) < 0.06);
  if (!on) return;
  const seed = Math.floor(u * 16);
  for (let i = 0; i < 9; i++) {
    const y = Math.floor(hash01(i, seed) * H), h = 20 + Math.floor(hash01(i, seed + 1) * 90), dx = (hash01(i, seed + 2) - 0.5) * 120;
    ctx.drawImage(ctx.canvas, 0, y, W, h, dx, y, W, h);
  }
  ctx.fillStyle = 'rgba(255,69,58,0.08)'; ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------------------------------------- S5 CHAT (280..344)
function sceneChat(ctx, u, t) {
  const quiet = prog(u, 294, 297) * (1 - prog(u, 310, 313));
  fill(ctx, mix('#0E0E11', '#050506', quiet));
  // wallpaper of balloon doodles with the piano/strings
  const wp = prog(u, 312, 330) * 0.07;
  if (wp > 0) {
    ctx.save(); ctx.globalAlpha = wp; ctx.strokeStyle = C.white; ctx.lineWidth = 3;
    for (let gy = 0; gy < 9; gy++) for (let gx = 0; gx < 15; gx++) {
      const x = gx * 140 + (gy % 2) * 70, y = 170 + gy * 130 - ((u - 312) * 6) % 130;
      ctx.beginPath(); ctx.ellipse(x, y, 22, 27, 0, 0, TAU); ctx.moveTo(x, y + 27); ctx.quadraticCurveTo(x + 10, y + 50, x, y + 70); ctx.stroke();
    }
    ctx.restore();
  }
  // messages: typing indicator before each line, then the bubble; the newest sits at the bottom
  const items = [];
  for (let li = 24; li <= 27; li++) items.push({ kind: 'text', li, u0: M.U(L(li).t0) - 0.35 });
  items.push({ kind: 'voice', u0: 311.3 });
  const shown = items.filter((it) => u >= it.u0);
  const nextIt = items.find((it) => u < it.u0);
  const typing = nextIt && u > nextIt.u0 - 3.2 && u < nextIt.u0 ? nextIt : null;
  const big = (it) => (it.li >= 26 ? 96 : 84);
  const hOf = (it) => (it.kind === 'voice' ? 190 : big(it) * 1.12 + 70);
  let y = 960 - (typing ? 130 : 0);
  const kick = u >= 328 ? Math.exp(-((u % 1) * 7)) * 4 : 0;
  const RECT = {};                                   // where each bubble sits this frame (for reactions)
  for (let i = shown.length - 1; i >= 0; i--) {
    const it = shown[i];
    const k = springU(u, it.u0, SPRING.gentle);
    const hh = hOf(it);
    const yy = y - hh * clamp(k);
    if (yy + hh < 150) break;
    ctx.save(); ctx.translate(0, (1 - clamp(k)) * 60 + kick); ctx.globalAlpha = clamp(k * 1.6);
    if (it.kind === 'text') {
      const ln = L(it.li), sz = big(it);
      const fitted = fitFont(ctx, ln, 500, UI, 1500, sz, 1);
      const bw = fitted.lay.width + 80;
      rrect(ctx, 150, yy, bw, hh - 22, 44); ctx.fillStyle = '#26262B'; ctx.fill();
      ctx.font = fitted.f; ctx.textAlign = 'left';
      for (const w of fitted.lay.rows[0].items) {
        const on = wordOn(w.w, t);
        drawWord(ctx, w.w, 190 + w.x, yy + fitted.size * 1.02 + 6, fitted.size, w.width, on ? (t < w.w.t1 + 0.1 ? C.white : A(0.9)) : A(0.22));
      }
      label(ctx, '01:5' + (2 + it.li - 24), 150 + bw - 24, yy + hh - 38, 22, 500, A(0.4), 'right');
      RECT[it.li] = { x: 150 + bw, y: yy + (1 - clamp(k)) * 60 + kick };
    } else {
      const bw = 1100;
      rrect(ctx, 150, yy, bw, hh - 22, 44); ctx.fillStyle = '#26262B'; ctx.fill();
      ctx.beginPath(); ctx.arc(240, yy + (hh - 22) / 2, 52, 0, TAU); ctx.fillStyle = C.red; ctx.fill();
      icon(ctx, 'play', 244, yy + (hh - 22) / 2, 52, C.white);
      const notes = MUS.piano.filter(([b]) => b >= 312 && b < 344);
      const bars = 48, x0 = 320, x1 = 1110;
      for (let j = 0; j < bars; j++) {
        const nb = notes[Math.floor((j / bars) * notes.length)];
        const hb = 16 + ((nb[2] - 61) / 8) * 70 + 10 * hash01(j, 111);
        const bx = lerp(x0, x1, j / (bars - 1));
        const played = (u - 312) / 32 >= j / bars;
        rrect(ctx, bx - 4, yy + (hh - 22) / 2 - hb / 2, 8, hb, 4); ctx.fillStyle = played ? C.white : A(0.3); ctx.fill();
      }
      const el = clamp((u - 312) / 32) * 12.8;
      label(ctx, `0:${String(Math.floor(el)).padStart(2, '0')}`, 1230, yy + (hh - 22) / 2 + 12, 30, 500, A(0.6), 'right');
      RECT.voice = { y: yy + (hh - 22) / 2 + (1 - clamp(k)) * 60 + kick, x0, x1, notes };
    }
    ctx.restore();
    y = yy - 24;
  }
  // reactions on the pings: a balloon tapback pops onto the bubble that was just sung
  for (const [ur, li] of [[296, 25], [304, 26]]) {
    const r = RECT[li], pk = springU(u, ur, SPRING.bouncy);
    if (!r || pk <= 0) continue;
    const s2 = clamp(pk, 0, 1.25);
    ctx.save(); ctx.translate(r.x - 6, r.y - 4); ctx.scale(s2, s2);
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, TAU); ctx.fillStyle = '#3A3A40'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = mix('#0E0E11', '#050506', quiet); ctx.stroke();
    balloon(ctx, 0, -2, 34, { string: false });
    ctx.restore();
  }
  // the voice message lets its notes go: each piano note leaves its bar as a balloon
  if (RECT.voice) {
    const { y: vy, x0, x1, notes } = RECT.voice;
    notes.forEach(([b, , m], j) => {
      const d = u - b;
      if (d < 0 || d > 9) return;
      const x = lerp(x0, x1, (b - 312) / 32) + (hash01(j, 161) - 0.5) * 120 + d * (20 + hash01(j, 162) * 60) + Math.sin(d * 0.9 + j) * 18;
      const yb = vy - 50 - d * (46 + hash01(j, 163) * 30) - (m - 61) * 10;
      balloon(ctx, x, yb, (36 + (m - 61) * 3) * clamp(springU(u, b, SPRING.bouncy), 0, 1.2), { alpha: 1 - prog(d, 6, 9), sway: Math.sin(d + j) * 0.3, strAlpha: 0.3 });
    });
  }
  if (typing) {
    const k = springU(u, typing.u0 - 3.2, SPRING.gentle) * (1 - prog(u, typing.u0 - 0.1, typing.u0));
    ctx.save(); ctx.globalAlpha = clamp(k);
    rrect(ctx, 150, 860, 170, 96, 48); ctx.fillStyle = '#26262B'; ctx.fill();
    for (let d = 0; d < 3; d++) {
      const a = 0.35 + 0.65 * Math.max(0, Math.sin((u * 2.5 - d * 0.33) * Math.PI));
      ctx.beginPath(); ctx.arc(200 + d * 36, 908 - 6 * Math.max(0, Math.sin((u * 2.5 - d * 0.33) * Math.PI)), 11, 0, TAU); ctx.fillStyle = A(a); ctx.fill();
    }
    ctx.restore();
  }
  // header (drawn last, over the scroll)
  ctx.fillStyle = 'rgba(18,18,22,0.94)'; ctx.fillRect(0, 0, W, 150);
  ctx.fillStyle = A(0.1); ctx.fillRect(0, 150, W, 1.5);
  icon(ctx, 'chevron', 100, 75, 60, C.red);
  ctx.beginPath(); ctx.arc(200, 75, 44, 0, TAU); ctx.fillStyle = '#2A2A30'; ctx.fill();
  balloon(ctx, 200, 72, 50, { string: false });
  label(ctx, '99 Luftballons', 266, 68, 40, 600, C.white);
  label(ctx, typing ? 'schreibt …' : '99 Mitglieder', 266, 110, 28, 500, typing ? C.red : A(0.5));
  pill(ctx, 'Heute', W / 2, 200, 24, 'rgba(255,255,255,0.08)', A(0.6));
  // the tape-stop black lifts into the chat
  const lift = 1 - prog(u, 280, 280.6);
  if (lift > 0) { ctx.fillStyle = K(lift); ctx.fillRect(0, 0, W, H); }
}

// ---------------------------------------------------------------------------------------------- S6 ASH MAP (344..376)
function sceneAsh(ctx, u, t) {
  fill(ctx, '#1C1C1E');
  // ASH: the grey map snapshot (world centre 3000,1800 at 0.75 px/unit -> 3600x2025); the start zoom fills the frame
  const uF = UA('found');
  const dive = E.inOutCubic(prog(u, uF - 0.5, 368));
  const z0 = 0.48 * Math.pow(1.2, prog(u, 344, 376)) * Math.pow(2.0, dive);
  const fx = lerp(3000, 3400, dive), fy = lerp(1800, 1950, dive);
  const sc = z0 / 0.75;
  const uC = UA('crack');
  const cr = springU(u, uC, SPRING.wobbly);
  const nx = 6, ny = 4, tw = 3600 / nx, th = 2025 / ny;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const ox = (hash01(i + j * 9, 121) - 0.5) * 34 * cr, oy = (hash01(i + j * 9, 122) - 0.5) * 34 * cr, rot = (hash01(i + j * 9, 123) - 0.5) * 0.03 * cr;
    const wx = 3000 + (i * tw - 1800) / 0.75, wy = 1800 + (j * th - 1012.5) / 0.75;
    const [sx, sy] = toS(wx, wy, fx, fy, z0);
    ctx.save(); ctx.translate(sx + ox + tw * sc / 2, sy + oy + th * sc / 2); ctx.rotate(rot);
    ctx.drawImage(ASH, i * tw, j * th, tw, th, -tw * sc / 2 + cr * 3, -th * sc / 2 + cr * 3, tw * sc - cr * 6, th * sc - cr * 6);
    ctx.restore();
  }
  // ash drifting down
  for (let i = 0; i < 80; i++) {
    const x = (hash01(i, 131) * W + Math.sin(u * 0.5 + i) * 40) % W, y = (hash01(i, 132) * H + u * (18 + hash01(i, 133) * 22)) % H;
    ctx.fillStyle = A(0.25 + 0.3 * hash01(i, 134)); ctx.fillRect(x, y, 3, 3);
  }
  // the one balloon that is found
  const fk = springU(u, uF, SPRING.bouncy);
  if (fk > 0) {
    const [bx, by] = toS(3400, 1950, fx, fy, z0);
    glow(ctx, bx, by, 260, 'rgba(255,69,58,A)', 0.25 * clamp(fk));
    balloon(ctx, bx, by - 20, 70 * clamp(fk, 0, 1.2) * Math.pow(z0 / 0.48, 0.6), { sway: Math.sin(u) * 0.3 });
  }
  // the composer: each line typed on its sung words, sent at the end; the last one on its last word
  const li = activeLine(28, 31, t, 0.2);
  const send = (i) => (i === 31 ? M.U(L(31).words[L(31).words.length - 1].t0) : M.U(L(i).t1) + 0.2);
  glass(ctx, 0, 900, W, 180, 0, 0.9, 0.08, true);
  rrect(ctx, 96, 926, 1600, 124, 62); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill(); ctx.strokeStyle = A(0.18); ctx.lineWidth = 1.5; ctx.stroke();
  let typed = false;
  for (let i = 28; i <= 31; i++) {
    const ln = L(i), us = send(i);
    const fitted = fitFont(ctx, ln, 500, UI, 1500, 80, 1);
    if (u < us && i === li) {
      ctx.font = fitted.f; ctx.textAlign = 'left';
      for (const w of fitted.lay.rows[0].items) {
        const q = clamp((t - (w.w.t0 - 0.04)) / 0.08);
        if (q <= 0) continue;
        typed = true; ctx.globalAlpha = q; drawWord(ctx, w.w, 140 + w.x, 1015, fitted.size, w.width, C.white);
      }
      ctx.globalAlpha = 1;
    }
    // sent bubble rises away
    const fk2 = prog(u, us, us + 3.5);
    if (fk2 > 0 && fk2 < 1) {
      const e = E.inOutCubic(fk2), bw = fitted.lay.width + 80;
      ctx.save(); ctx.globalAlpha = 1 - prog(fk2, 0.55, 1);
      const bx = lerp(140 - 40, W - 96 - bw, Math.min(1, e * 2.5)), by2 = lerp(926, -160, e);
      rrect(ctx, bx, by2, bw, 124, 50); ctx.fillStyle = C.red; ctx.fill();
      ctx.font = fitted.f; ctx.textAlign = 'left';
      for (const w of fitted.lay.rows[0].items) drawWord(ctx, w.w, bx + 40 + w.x, by2 + 92, fitted.size, w.width, C.white);
      ctx.restore();
    }
  }
  if (!typed) label(ctx, 'Nachricht', 140, 1008, 44, 500, A(0.35));
  const pressed = [28, 29, 30, 31].some((i) => bump(u, send(i), 0.35) > 0);
  const pk = Math.max(...[28, 29, 30, 31].map((i) => bump(u, send(i), 0.35)));
  ctx.beginPath(); ctx.arc(1780, 988, 52 * (1 - 0.12 * pk), 0, TAU); ctx.fillStyle = typed || pressed ? C.red : A(0.15); ctx.fill();
  icon(ctx, 'send', 1780, 988, 56, C.white);
  // breath: black, the balloon and the last word
  const br = prog(u, 372, 372.8);
  if (br > 0) {
    ctx.fillStyle = K(br); ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = br;
    balloon(ctx, W / 2, 470 - (u - 372) * 10, 260, { sway: Math.sin(u * 1.4) * 0.2, strAlpha: 0.5 });
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------------------------- S7 FINAL: APP OVERVIEW (376..456)
const CARD_STEPS = [376, 384, 392, 400, 408, 416, 424, 432, 440, 448];
function miniApp(ctx, kind, w, h, u) {
  const k = ((kind % 5) + 5) % 5;
  if (k === 0) {                                     // weather
    const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#4A6FA5'); g.addColorStop(1, '#F2B28C');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    label(ctx, 'Horizont', w / 2, 150, 38, 500, C.white, 'center');
    label(ctx, '99°', w / 2 + 14, 330, 180, 100, C.white, 'center', DISPLAY);
    label(ctx, 'Luftballons', w / 2, 400, 32, 500, C.white, 'center');
    glass(ctx, 30, 520, w - 60, 200, 28, 0.16, 0.25);
    for (let i = 0; i < 5; i++) balloon(ctx, 90 + i * ((w - 180) / 4), 610 + Math.sin(u + i) * 4, 40, { string: false });
  } else if (k === 1) {                              // map
    ctx.save(); ctx.scale(w / W, w / W);
    drawMap(ctx, 3000, 1900, 0.32, PAL.dawn, { labels: false });
    ctx.restore();
    ctx.save(); ctx.scale(w / W, w / W);
    ctx.translate(W / 2 - 3000 * 0.32, H / 2 - 1900 * 0.32); ctx.scale(0.32, 0.32);
    ctx.setLineDash([30, 40]); ctx.strokeStyle = '#3A2A40'; ctx.lineWidth = 18; ctx.stroke(MAP.routePath); ctx.setLineDash([]);
    ctx.restore();
    for (let i = 0; i < 5; i++) balloon(ctx, 60 + hash01(i, 141) * (w - 120), 160 + hash01(i, 142) * (h - 400), 34, { string: false });
  } else if (k === 2) {                              // feed
    feedVideo(ctx, 1, w, h, u);
    icon(ctx, 'heart', w - 60, h * 0.55, 54, C.red); icon(ctx, 'comment', w - 60, h * 0.66, 54, C.white); icon(ctx, 'share', w - 60, h * 0.77, 54, C.white);
  } else if (k === 3) {                              // story
    vgrad(ctx, [[0, '#2B1B3D'], [1, '#FF9F6B']], 0, h);
    for (let i = 0; i < 4; i++) { rrect(ctx, 24 + i * ((w - 48) / 4), 26, (w - 48) / 4 - 8, 6, 3); ctx.fillStyle = A(i < 2 ? 1 : 0.4); ctx.fill(); }
    for (let i = 0; i < 5; i++) balloon(ctx, hash01(i, 151) * w, h - ((u * 30 + hash01(i, 152) * h) % h), 50 + hash01(i, 153) * 40, { sway: Math.sin(u + i) * 0.3, img: SPR.dim });
  } else {                                           // chat
    ctx.fillStyle = '#F2F2F7'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, 120);
    balloon(ctx, 70, 62, 40, { string: false });
    label(ctx, '99 Luftballons', 112, 72, 30, 600, '#111');
    [[0, 0.7], [1, 0.5], [0, 0.62], [1, 0.42], [0, 0.55]].forEach(([me, ww], i) => {
      const bw = (w - 60) * ww, bx = me ? w - 30 - bw : 30;
      rrect(ctx, bx, 170 + i * 120, bw, 86, 40); ctx.fillStyle = me ? C.red : '#E5E5EA'; ctx.fill();
    });
  }
}
function sceneFinal(ctx, u, t) {
  vgrad(ctx, [[0, '#1E1436'], [0.5, '#5E3460'], [1, '#FF9B6A']]);
  glow(ctx, W / 2, H + 120, 900, 'rgba(255,200,150,A)', 0.55);
  // choir as soft light beams
  for (let i = 0; i < 5; i++) {
    const x = 200 + i * 380 + Math.sin(u * 0.2 + i) * 60, a = 0.05 + 0.04 * Math.sin(u * 0.5 + i * 1.7);
    const g = ctx.createLinearGradient(x, 0, x + 200, H); g.addColorStop(0, A(a)); g.addColorStop(1, A(0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - 60, 0); ctx.lineTo(x + 60, 0); ctx.lineTo(x + 360, H); ctx.lineTo(x + 120, H); ctx.fill();
  }
  // cards slide one step every 8 beats
  let s = 0; for (const c of CARD_STEPS) s += springU(u, c, SPRING.snappy);
  const kp = kickPulse(u, 0.01);
  const names = ['Wetter', 'Karte', 'Feed', 'Story', 'Chat'];
  const cw = 520, ch = 900, gap = 620;
  const voice = prog(u, 406, 408) * (1 - prog(u, 452, 455));
  const enter = springU(u, 376, SPRING.gentle);
  ctx.save(); M.zoomAbout(ctx, kp * lerp(1.25, 1, clamp(enter)), W / 2, H / 2);
  for (let i = Math.floor(s) - 2; i <= Math.floor(s) + 3; i++) {
    const dx = (i - s) * gap, x = W / 2 + dx - cw / 2;
    if (x > W + 40 || x + cw < -40) continue;
    const sc = 1 - 0.1 * Math.min(1.5, Math.abs(i - s));
    ctx.save(); ctx.translate(W / 2 + dx, 600); ctx.scale(sc, sc); ctx.translate(-cw / 2, -ch / 2 + 40);
    const nm = names[((i % 5) + 5) % 5];
    balloon(ctx, 26, -46, 34, { string: false });
    label(ctx, nm, 54, -34, 34, 600, C.white);
    ctx.save(); rrect(ctx, 0, 0, cw, ch, 48); ctx.clip();
    miniApp(ctx, i, cw, ch, u);
    ctx.restore();
    rrect(ctx, 0, 0, cw, ch, 48); ctx.strokeStyle = A(0.25); ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  if (voice > 0) { ctx.fillStyle = K(0.6 * voice); ctx.fillRect(0, 0, W, H); }
  // the lead (octaves) rising through everything
  melody(ctx, u, MUS.lead_final, { size: 70, octave: true, yLo: 860, ySpan: 520, alpha: u >= 436 ? 0.45 : 1, contour: 0.7 });
  // the giant words: one stamp per word, the current one red
  const li = activeLine(32, 36, t, 0.15);
  if (li >= 0) {
    const ln = L(li), nx = li < 36 ? L(li + 1) : null;
    const out = nx ? clamp((t - (nx.t0 - 0.15)) / 0.2) : prog(u, 456, 457);
    const fitted = fitFont(ctx, ln, 700, DISPLAY, 1720, 210, 2);
    ctx.font = fitted.f; ctx.textAlign = 'left';
    const rows = fitted.lay.rows, sz = fitted.size;
    rows.forEach((row, ri) => {
      const rx = W / 2 - row.width / 2, ry = 740 + ri * sz * 1.04 - (rows.length - 1) * sz * 0.52;
      row.items.forEach((it) => {
        const sp = springU(t / 0.4, (it.w.t0 - 0.04) / 0.4, SPRING.snappy);
        if (sp <= 0) return;
        const sc = lerp(1.5, 1, clamp(sp));
        ctx.save(); ctx.translate(rx + it.x + it.width / 2, ry - out * 60); ctx.scale(sc, sc);
        ctx.globalAlpha = clamp(sp * 2) * (1 - out);
        ctx.shadowColor = K(0.5); ctx.shadowBlur = 30;
        drawWord(ctx, it.w, -it.width / 2, 0, sz, it.width, t < it.w.t1 + 0.1 ? C.red : C.white);
        ctx.restore();
      });
    });
  }
  // notifications cascade: Luftballon 1 ... 99, the count lands on the last word
  const last = L(36).words[L(36).words.length - 1];
  const uEnd = uw(last);
  if (u >= 440) {
    const p = prog(u, 440, uEnd);
    const n = Math.max(1, Math.round(99 * Math.pow(p, 1.6)));
    const collapse = E.inOutCubic(prog(u, 453, 456));
    for (let j = 0; j < 3; j++) {
      const idx = n - j;
      if (idx < 1) continue;
      const ua = 440 + Math.pow((idx - 1) / 99, 1 / 1.6) * (uEnd - 440);
      const k = springU(u, ua, SPRING.snappy);
      const y = lerp(40 + j * 128, 40 + j * 14, collapse) - (1 - clamp(k)) * 140;
      ctx.save(); ctx.globalAlpha = clamp(k) * (1 - j * 0.25) * (j === 0 ? 1 : 1 - collapse);
      const bw = 900 - j * 20, bx = W / 2 - bw / 2;
      rrect(ctx, bx, y, bw, 112, 30); ctx.fillStyle = 'rgba(245,245,250,0.82)'; ctx.fill();
      rrect(ctx, bx + 22, y + 22, 68, 68, 16); ctx.fillStyle = '#1C1C22'; ctx.fill();
      balloon(ctx, bx + 56, y + 54, 46, { string: false });
      label(ctx, '99 Luftballons', bx + 110, y + 50, 30, 600, '#111');
      label(ctx, `Luftballon ${idx} von 99 ist unterwegs`, bx + 110, y + 88, 28, 500, '#3A3A3C');
      label(ctx, 'jetzt', bx + bw - 26, y + 50, 24, 500, '#6E6E73', 'right');
      ctx.restore();
    }
  }
  const fl = 1 - prog(u, 376, 376.8);
  if (u >= 376 && fl > 0) { ctx.fillStyle = A(0.75 * fl * fl); ctx.fillRect(0, 0, W, H); }
}

// ---------------------------------------------------------------------------------------------- S8 LOCK SCREEN + END (456..)
function sceneLock(ctx, u, t) {
  const k = prog(u, 456, 500);
  vgrad(ctx, [[0, mix('#1F2550', '#3B5BA0', k)], [0.55, mix('#7A4F7E', '#E59A9A', k)], [1, mix('#FF9B6A', '#FFD3A0', k)]]);
  glow(ctx, W / 2, H + 60 - k * 220, 760, 'rgba(255,230,190,A)', 0.6);
  clouds(ctx, u, 9, 0.07, 6, 0.5);
  const drop = springU(u, 455.2, SPRING.gentle);
  const endk = E.inOutCubic(prog(u, 488.5, 491));
  ctx.save(); ctx.translate(0, -(1 - drop) * 300); ctx.globalAlpha = clamp(drop) * (1 - endk);
  label(ctx, 'Dienstag, 8. Dezember', W / 2, 170, 46, 600, A(0.9), 'center');
  label(ctx, '6:09', W / 2, 420, 290, 200, C.white, 'center', DISPLAY);
  // the one notification left
  rrect(ctx, W / 2 - 450, 760, 900, 120, 30); ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.fill();
  rrect(ctx, W / 2 - 428, 786, 68, 68, 16); ctx.fillStyle = '#1C1C22'; ctx.fill();
  balloon(ctx, W / 2 - 394, 818, 46, { string: false });
  label(ctx, '99 Luftballons', W / 2 - 336, 812, 30, 600, C.white);
  label(ctx, '99 neue Mitteilungen · Ein Luftballon ist angekommen', W / 2 - 336, 852, 27, 500, A(0.85));
  label(ctx, '6:09', W / 2 + 426, 812, 24, 500, A(0.8), 'right');
  // the title, far away, on the vocal chop (u 472): one word per beat
  ctx.font = font(84, 200, DISPLAY);
  const words = ['99', 'Luftballons'];
  const tot = words.reduce((s, w) => s + ctx.measureText(w).width, 0) + 28;
  let x = W / 2 - tot / 2;
  words.forEach((w, i) => {
    const q = clamp((u - 472 - i * 1 + 0.1) / 0.3) * (1 - prog(u, 480, 484));
    ctx.globalAlpha = clamp(drop) * q * 0.9 * (1 - endk); ctx.fillStyle = C.white; ctx.textAlign = 'left';
    ctx.fillText(w, x, 600 + (1 - q) * 20); x += ctx.measureText(w).width + 28;
  });
  ctx.restore(); ctx.globalAlpha = 1;
  // piano hook: small balloons rising
  ctx.save(); ctx.globalAlpha = 1 - endk;
  melody(ctx, u, MUS.piano.filter(([b]) => b >= 456), { mLo: 61, mHi: 69, yLo: 1040, ySpan: 110, size: 44, contour: 0.45, rise: 8 });
  ctx.restore();
  // the last hit: the last balloon leaves, the end card stays
  if (u >= 486) {
    const d = u - 488;
    balloon(ctx, W / 2, lerp(H + 260, -400, E.inCubic(prog(u, 487.2, 494))), 260, { sway: Math.sin(u) * 0.2, strAlpha: 0.6 });
    const ek = springU(u, 489, SPRING.gentle);
    if (ek > 0) {
      ctx.globalAlpha = clamp(ek);
      label(ctx, 'ZAEVEN', W / 2 + 18, 560 + (1 - ek) * 40, 190, 500, C.white, 'center', DISPLAY, 36);
      const ek2 = springU(u, 490, SPRING.gentle);
      ctx.globalAlpha = clamp(ek2);
      label(ctx, '99 Luftballons (Melodic Hardstyle Remix)', W / 2, 660 + (1 - ek2) * 30, 50, 500, A(0.92), 'center');
      ctx.globalAlpha = 1;
    }
    if (d < 0.6 && d >= 0) { ctx.fillStyle = A(0.35 * (1 - d / 0.6)); ctx.fillRect(0, 0, W, H); }
  }
  // fade with the music's last 1.8 s
  const endT = CFGDUR() - 1.8;
  if (t > endT) { ctx.fillStyle = K(clamp((t - endT) / 1.8)); ctx.fillRect(0, 0, W, H); }
}
const CFGDUR = () => Number(M.CFG.duration || 200);

// ---------------------------------------------------------------------------------------------- transitions + film
function whipV(ctx, p, a, b) {
  const e = E.inOutCubic(clamp(p));
  ctx.save(); ctx.translate(0, -e * H); a(); ctx.restore();
  ctx.save(); ctx.translate(0, (1 - e) * H); b(); ctx.restore();
}

M.film({
  fonts: [font(100, 100, DISPLAY), font(100, 200, DISPLAY), font(100, 300, DISPLAY), font(100, 500, DISPLAY), font(100, 700, DISPLAY),
    font(40, 400, UI), font(40, 500, UI), font(40, 600, UI), font(40, 700, UI)],
  hits: HITS,
  samples: (t) => { const u = M.U(t); return (u > 150 && u < 200) || (u > 270 && u < 280) || (u > 374 && u < 378) ? 8 : 4; },
  async init(ctx) {
    const [tim, mus, lic] = await Promise.all([fetch('timing.json').then((r) => r.json()), fetch('music.json').then((r) => r.json()),
      fetch('lyrics_licensed.json').then((r) => (r.ok ? r.json() : null)).catch(() => null)]);
    ANCH = tim.anchors;
    // with a licensed sheet every word carries its text; without one only the title words do
    const lines = lic ? lic.lines.map((l) => ({ ...l, words: l.words.map((w) => ({ ...w, n: w.w.length, key: w.w })) })) : tim.lines;
    LYR = lines.map((l) => ({ ...l, u0: M.U(l.t0), u1: M.U(l.t1) }));
    MUS = mus;
    SPR.red = makeBalloon('#FF9A8F', C.red, '#8E1A12');
    SPR.dim = makeBalloon('#8E5A78', '#5A2F55', '#2A1530');   // night-muted, for crowds behind the melody
    MAP = buildMap();
    ASH = document.createElement('canvas'); ASH.width = 3600; ASH.height = 2025;
    const ac = ASH.getContext('2d');
    // render the grey map at world centre (3000,1800), 0.75 px/unit, into the 3600x2025 snapshot
    ac.save(); ac.scale(3600 / W, 2025 / H); drawMap(ac, 3000, 1800, 0.75 * (W / 3600), PAL.ash); ac.restore();
    const R = M.mulberry32(7);
    SKY = [];
    for (let x = -20; x < W + 40;) {
      const w = 60 + R() * 120, h = 90 + R() * 260, win = [];
      for (let yy = 20; yy < h - 20; yy += 26) for (let xx = 12; xx < w - 12; xx += 20) win.push({ x: xx, y: yy, i: win.length + Math.floor(x) });
      SKY.push({ x, w, h, win }); x += w + 6;
    }
  },
  draw(ctx, u, t) {
    if (u < 88) sceneWeather(ctx, u, t);
    else if (u < 150.6) sceneMap(ctx, u, t);
    else if (u < 152) whipV(ctx, prog(u, 150.6, 152), () => sceneMap(ctx, u, t), () => sceneFeed(ctx, u, t));
    else if (u < 200) sceneFeed(ctx, u, t);
    else if (u < 280) sceneStories(ctx, u, t);
    else if (u < 342.6) sceneChat(ctx, u, t);
    else if (u < 344) whipV(ctx, prog(u, 342.6, 344), () => sceneChat(ctx, u, t), () => sceneAsh(ctx, u, t));
    else if (u < 376) sceneAsh(ctx, u, t);
    else if (u < 454.6) sceneFinal(ctx, u, t);
    else if (u < 456) {
      const p = E.inOutCubic(prog(u, 454.6, 456));
      sceneFinal(ctx, u, t);
      ctx.save(); ctx.translate(0, -(1 - p) * H); sceneLock(ctx, u, t); ctx.restore();
    } else sceneLock(ctx, u, t);
  },
  post(ctx, u) { glitch(ctx, u); },
});
