// The Other Side – TikTok teaser: a pure function of time. window.seek(t) paints frame t (lib/motion.js).
// Timing in beats (u) on the measured grid (90 bpm, 30 beats = 20 s); docs/shotlist.md is the plan.
// Everything is drawn here, in the storyboard's own picture language (silhouettes, corridor, sign,
// mirror). Textures (fog, grain, photo, clock) are built once in init() from seeded noise.
import * as M from './lib/motion.js';

const { W, H, FORMAT, E, TAU, prog, lerp, clamp, springU, SPRING, wobble, ring, kf, shake, hash01, noise1, mulberry32 } = M;

// Palette from assets/brand.json. One accent (oxblood) marks the other side; sign yellow only on the sign.
const C = {
  black: '#050607', ground: '#0d1113', ink: '#e8e4dc', mut: '#a4acaf', acc: '#c4543f',
  warm: '#ffcf8a', moon: '#9db4c4', sign: '#f2c200',
};
const DISPLAY = 'Display', UI = 'UI';
const fD = (size, w = 600) => `${w} ${Math.round(size)}px ${DISPLAY}`;
const fI = (size, w = 600) => `italic ${w} ${Math.round(size)}px ${DISPLAY}`;
const fU = (size) => `500 ${Math.round(size)}px ${UI}`;
const LAG = 0.2;                       // 8 frames at 60 fps on a 0.667 s beat: the other side is late
const S = FORMAT.safe;

// Every accent: [beat, label, sfx, opts]. Most sounds live in audio/score.py (drone, knocks, glass,
// stab, boom); those hits carry no sfx here, so sync.py still checks them against the mix.
const HITS = [
  [0, 'hook: „Mit wem redest du?“', null],
  [2, '„Mit dir.“ + Noah turns', null],
  [4, '„Nein. Der andere Ethan.“', null],
  [6, 'knock 1', null], [6.5, 'knock 2', null], [7, 'knock 3', null],
  [8, 'cut: the sign', 'thud', { pitch: 70, to: 38, gain: 0.8 }],
  [9, '„Ihr hättet niemals …“', null],
  [12, 'cut: the mirror', null],
  [12.5, 'Ethan raises his hand', null],
  [12.9, 'the reflection follows, late (silent)', null],
  [14, '„Es kann dich nicht verlassen.“', null],
  [15, 'second Ethan + „ersetzen“', null],
  [16, 'cut: photo 1945', 'click', { gain: 0.7 }],
  [17, 'cut: two clocks', 'click', { gain: 0.7, pan: -0.2 }],
  [18, 'cut: phone', 'click', { gain: 0.7, pan: 0.2 }],
  [19, 'cut: two Noahs', 'click', { gain: 0.7 }],
  [20, 'black', null],
  [20.5, '„Du weißt doch, wer ich bin.“', null],
  [22, 'title slams', null],
  [23, 'Die andere Seite', null],
  [25, 'Bald.', null],
  [27, 'knock', null], [27.5, 'knock', null], [28, 'knock', null],
];

// ================================================================ textures (init, seeded)
const TX = {};
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function makeFog(size, seed, rgb, lo = 0.38, gain = 2.2) {
  const c = canvas(size, size), g = c.getContext('2d', { willReadFrequently: true });
  const r = mulberry32(seed);
  g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  for (const [n, a] of [[5, 1], [10, 0.55], [20, 0.32], [40, 0.18], [80, 0.1]]) {
    const s = canvas(n, n), sg = s.getContext('2d'), id = sg.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const v = r() * 255; id.data.set([v, v, v, 255], i * 4); }
    sg.putImageData(id, 0, 0);
    g.globalAlpha = a; g.drawImage(s, 0, 0, size, size);
  }
  g.globalAlpha = 1;
  const b = canvas(size, size), bg = b.getContext('2d', { willReadFrequently: true });
  bg.filter = 'blur(10px)'; bg.drawImage(c, 0, 0); bg.filter = 'none';
  const d = bg.getImageData(0, 0, size, size);
  for (let i = 0; i < d.data.length; i += 4) {
    const a = clamp((d.data[i] / 255 - lo) * gain);
    d.data[i] = rgb[0]; d.data[i + 1] = rgb[1]; d.data[i + 2] = rgb[2]; d.data[i + 3] = a * 255;
  }
  bg.putImageData(d, 0, 0);
  return b;
}

function makeGrain(seed) {
  const w = 600, h = 1000, c = canvas(w, h), g = c.getContext('2d');
  const id = g.createImageData(w, h), r = mulberry32(seed);
  for (let i = 0; i < w * h; i++) { const v = 128 + (r() + r() + r() - 1.5) * 120; id.data.set([v, v, v, 255], i * 4); }
  g.putImageData(id, 0, 0);
  return c;
}

function makeVignette() {
  const c = canvas(W, H), g = c.getContext('2d');
  const gr = g.createRadialGradient(W / 2, H * 0.46, W * 0.42, W / 2, H * 0.46, H * 0.68);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.78)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  return c;
}

function makeWood() {
  const c = canvas(W, H), g = c.getContext('2d'), r = mulberry32(77);
  g.fillStyle = '#120d0a'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 140; i++) {
    const y0 = r() * H, amp = 6 + r() * 20, f = 0.002 + r() * 0.004, ph = r() * TAU;
    g.strokeStyle = `rgba(${60 + r() * 40},${40 + r() * 25},${25 + r() * 15},${0.12 + r() * 0.18})`;
    g.lineWidth = 1 + r() * 3;
    g.beginPath();
    for (let x = -10; x <= W + 10; x += 20) g.lineTo(x, y0 + amp * Math.sin(x * f + ph) + x * 0.06);
    g.stroke();
  }
  return c;
}

function makeBricks() {
  const c = canvas(W, H), g = c.getContext('2d'), r = mulberry32(31);
  g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, W, H);
  const bw = 150, bh = 62;
  for (let row = 0; row * bh < H + bh; row++) {
    for (let col = -1; col * bw < W + bw; col++) {
      const x = col * bw + (row % 2 ? bw / 2 : 0), y = row * bh;
      const v = 18 + r() * 14;
      g.fillStyle = `rgb(${v + 4},${v},${v - 3})`;
      g.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
  }
  return c;
}

// The 1945 photo: sepia print, villa, two identical young men. Drawn once.
function makePhoto() {
  const pw = 760, ph = 590, c = canvas(pw, ph), g = c.getContext('2d'), r = mulberry32(1945);
  g.fillStyle = '#e4dac4'; g.fillRect(0, 0, pw, ph);
  const ix = 28, iy = 28, iw = pw - 56, ih = 452;
  const sky = g.createLinearGradient(0, iy, 0, iy + ih);
  sky.addColorStop(0, '#c2a983'); sky.addColorStop(0.62, '#a38962'); sky.addColorStop(0.63, '#7c6648'); sky.addColorStop(1, '#5e4b33');
  g.fillStyle = sky; g.fillRect(ix, iy, iw, ih);
  g.save(); g.beginPath(); g.rect(ix, iy, iw, ih); g.clip();
  // villa
  const vx = ix + 70, vw = iw - 140, vy = iy + 150, vh = 150;
  g.fillStyle = '#3d3122';
  g.beginPath(); g.moveTo(vx - 10, vy); g.lineTo(vx + vw * 0.18, vy - 85); g.lineTo(vx + vw * 0.82, vy - 85); g.lineTo(vx + vw + 10, vy); g.fill();
  g.fillRect(vx, vy, vw, vh); g.fillRect(vx + vw * 0.7, vy - 120, 18, 40);
  g.fillStyle = '#6e5b42';
  for (let i = 0; i < 6; i++) for (let j = 0; j < 2; j++) if (!(i === 2 && j === 1)) g.fillRect(vx + 26 + i * 86, vy + 20 + j * 66, 36, 44);
  g.fillStyle = '#241c13'; g.fillRect(vx + 26 + 2 * 86, vy + 86, 40, 64);
  // the two Johanns
  for (const x of [ix + iw * 0.42, ix + iw * 0.58]) {
    personPath(g, x, iy + ih - 18, 300, {});
    g.fillStyle = '#2a2016'; g.fill();
    const hc = headCenter(x, iy + ih - 18, 300, {});
    const fg = g.createRadialGradient(hc[0], hc[1] + 3, 2, hc[0], hc[1] + 3, 18);
    fg.addColorStop(0, 'rgba(160,135,100,0.55)'); fg.addColorStop(1, 'rgba(160,135,100,0)');
    g.fillStyle = fg; g.fillRect(hc[0] - 22, hc[1] - 22, 44, 44);
  }
  // age: grain, scratches, vignette
  const id = g.getImageData(ix, iy, iw, ih);
  for (let i = 0; i < id.data.length; i += 4) {
    const n = (r() - 0.5) * 34;
    id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n * 0.8;
  }
  g.putImageData(id, ix, iy);
  g.strokeStyle = 'rgba(240,228,200,0.35)';
  for (let i = 0; i < 9; i++) {
    g.lineWidth = 0.6 + r(); const x0 = ix + r() * iw, y0 = iy + r() * ih;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + (r() - 0.5) * 60, y0 + 40 + r() * 160); g.stroke();
  }
  const vg = g.createRadialGradient(ix + iw / 2, iy + ih / 2, ih * 0.3, ix + iw / 2, iy + ih / 2, iw * 0.7);
  vg.addColorStop(0, 'rgba(40,25,10,0)'); vg.addColorStop(1, 'rgba(40,25,10,0.55)');
  g.fillStyle = vg; g.fillRect(ix, iy, iw, ih);
  g.restore();
  g.font = fI(44); g.fillStyle = '#4a3b2a'; g.textAlign = 'left';
  g.fillText('Ziesar, April 1945', ix + 6, ph - 40);
  // paper wear
  const pv = g.createRadialGradient(pw / 2, ph / 2, ph * 0.4, pw / 2, ph / 2, pw * 0.75);
  pv.addColorStop(0, 'rgba(90,60,20,0)'); pv.addColorStop(1, 'rgba(90,60,20,0.35)');
  g.fillStyle = pv; g.fillRect(0, 0, pw, ph);
  return c;
}

function clockFace(g, cx, cy, rr, hh, mm, ss, cream = '#e6e0d3') {
  g.fillStyle = cream; g.beginPath(); g.arc(cx, cy, rr, 0, TAU); g.fill();
  g.strokeStyle = '#1a1714';
  for (let i = 0; i < 60; i++) {
    const a = (i * TAU) / 60, big = i % 5 === 0;
    g.lineWidth = big ? rr * 0.035 : rr * 0.012;
    const r0 = rr * (big ? 0.78 : 0.86), r1 = rr * 0.92;
    g.beginPath(); g.moveTo(cx + Math.sin(a) * r0, cy - Math.cos(a) * r0); g.lineTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1); g.stroke();
  }
  const hand = (a, len, w) => { g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - Math.sin(a) * len * 0.15, cy + Math.cos(a) * len * 0.15); g.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len); g.stroke(); };
  hand(((hh % 12) + mm / 60) * TAU / 12, rr * 0.5, rr * 0.06);
  hand((mm / 60) * TAU, rr * 0.76, rr * 0.04);
  if (ss != null) hand((ss / 60) * TAU, rr * 0.82, rr * 0.012);
  g.fillStyle = '#1a1714'; g.beginPath(); g.arc(cx, cy, rr * 0.05, 0, TAU); g.fill();
}

function makeWallClock() {
  const s = 440, c = canvas(s, s), g = c.getContext('2d');
  const tmp = canvas(s, s), t = tmp.getContext('2d');
  t.fillStyle = '#2a2018'; t.beginPath(); t.arc(s / 2, s / 2, 190, 0, TAU); t.fill();
  clockFace(t, s / 2, s / 2, 170, 2, 0, null, '#cfc6b4');
  g.filter = 'blur(7px)'; g.drawImage(tmp, 0, 0); g.filter = 'none';
  return c;
}

// ================================================================ figures
// A human silhouette as one path: body template (left side, mirrored) + head ellipse.
// dx/dy are fractions of the height h, measured from the feet. o: child, tilt (rad), turn (0..1).
function figureSpec(o) {
  const child = !!o.child;
  return {
    hr: child ? 0.088 : 0.064, sh: child ? 0.12 : 0.142, shY: child ? 0.79 : 0.835,
    neckW: child ? 0.026 : 0.03, crotch: child ? 0.4 : 0.46,
  };
}
function headCenter(x, footY, h, o) {
  const { hr } = figureSpec(o);
  const neck = [x, footY - (1 - 2 * hr + 0.02) * h];
  const a = o.tilt || 0, d = (hr - 0.02) * h;
  return [neck[0] + Math.sin(a) * d, neck[1] - Math.cos(a) * d];
}
function personPath(ctx, x, footY, h, o = {}) {
  const { hr, sh, shY, neckW, crotch } = figureSpec(o);
  const neckTop = 1 - 2 * hr + 0.012;
  const P = (dx, dy) => [x + dx * h, footY - dy * h];
  const segs = [
    [[-neckW, shY + 0.02]],
    [[-neckW - 0.03, shY + 0.016], [-sh + 0.01, shY + 0.012], [-sh, shY - 0.03]],
    [[-sh - 0.012, shY - 0.09], [-sh + 0.004, shY - 0.22], [-sh + 0.006, shY - 0.33]],
    [[-sh + 0.03, shY - 0.33]],
    [[-sh + 0.035, shY - 0.25], [-sh + 0.04, shY - 0.16], [-sh + 0.045, shY - 0.12]],
    [[-sh + 0.05, shY - 0.22], [-sh + 0.045, crotch + 0.07], [-sh + 0.05, crotch + 0.02]],
    [[-sh + 0.055, crotch - 0.15], [-sh + 0.065, 0.12], [-sh + 0.07, 0]],
    [[-0.012, 0]],
    [[-0.012, 0.15], [-0.008, crotch - 0.12], [0, crotch]],
  ];
  // the right side mirrors the left; with a raised arm it is the torso alone and the arm is drawn apart
  const rsegs = o.armR == null ? segs : [segs[0], segs[1],
    [[-sh + 0.02, shY - 0.15], [-sh + 0.04, crotch + 0.15], [-sh + 0.05, crotch + 0.02]], segs[6], segs[7], segs[8]];
  const ends = (list) => [[-neckW, neckTop], ...list.map((s) => s[s.length - 1])];
  const eL = ends(segs), eR = ends(rsegs);
  const m = ([dx, dy]) => P(-dx, dy);
  ctx.beginPath();
  ctx.moveTo(...P(...eL[0]));
  segs.forEach((s) => (s.length === 1 ? ctx.lineTo(...P(...s[0])) : ctx.bezierCurveTo(...P(...s[0]), ...P(...s[1]), ...P(...s[2]))));
  for (let i = rsegs.length - 1; i >= 0; i--) {
    const s = rsegs[i], to = eR[i];
    if (s.length === 1) ctx.lineTo(...m(to));
    else ctx.bezierCurveTo(...m(s[1]), ...m(s[0]), ...m(to));
  }
  ctx.closePath();
  if (o.armR != null) {
    const [sx, sy] = P(sh - 0.022, shY - 0.025), th = o.armR, L = 0.37 * h;
    const dx = Math.sin(th), dy = Math.cos(th), nx = -dy, ny = dx;
    const w0 = 0.058 * h / 2, w1 = 0.04 * h / 2, ex = sx + dx * L, ey = sy + dy * L;
    // every subpath winds the same way as the body (negative area on screen), so overlaps never cancel
    let q = [[sx + nx * w0, sy + ny * w0], [ex + nx * w1, ey + ny * w1], [ex - nx * w1, ey - ny * w1], [sx - nx * w0, sy - ny * w0]];
    const area = q.reduce((a, p, i) => { const r = q[(i + 1) % 4]; return a + p[0] * r[1] - r[0] * p[1]; }, 0);
    if (area > 0) q = q.reverse();
    ctx.moveTo(...q[0]); q.slice(1).forEach((p) => ctx.lineTo(...p)); ctx.closePath();
    ctx.moveTo(sx + w0 * 1.1, sy); ctx.arc(sx, sy, w0 * 1.1, 0, TAU, true);
    const hx2 = ex + dx * 0.02 * h, hy2 = ey + dy * 0.02 * h;
    ctx.moveTo(hx2 + 0.034 * h, hy2); ctx.arc(hx2, hy2, 0.034 * h, 0, TAU, true);
  }
  const [hx, hy] = headCenter(x, footY, h, o), a = o.tilt || 0;
  const rx = hr * h * 0.84, ry = hr * h;
  ctx.moveTo(hx + Math.cos(a) * rx, hy + Math.sin(a) * rx);
  ctx.ellipse(hx, hy, rx, ry, a, 0, TAU, true);
  if (o.turn > 0.02) {           // a profile edge (nose, brow) as the head turns
    const t = o.turn, nx = hx + Math.cos(a) * rx * 0.86, ny = hy + Math.sin(a) * rx * 0.86 + ry * 0.12;
    ctx.moveTo(nx + Math.cos(a) * rx * 0.2 * t, ny + Math.sin(a) * rx * 0.2 * t);
    ctx.ellipse(nx, ny, rx * 0.2 * t, ry * 0.13, a, 0, TAU, true);
  }
}
// Fill the current path near-black, then an inside rim of light (path stays current).
// Backlit: a soft halo of light around the edge (no inner strokes that would show the construction).
function silhouette(ctx, rimColor, rimW, fillCol = '#030404') {
  ctx.save();
  if (rimColor) { ctx.shadowColor = rimColor; ctx.shadowBlur = rimW * 5; }
  ctx.fillStyle = fillCol; ctx.fill();
  ctx.restore();
}
// A featureless lit face on a front-facing figure: a soft oval, two darker sockets.
function faceGlow(ctx, x, footY, h, o, col, a) {
  const [hx, hy] = headCenter(x, footY, h, o), { hr } = figureSpec(o), R = hr * h;
  const g = ctx.createRadialGradient(hx, hy + R * 0.1, R * 0.1, hx, hy + R * 0.1, R * 1.05);
  g.addColorStop(0, col.replace('A', String(a))); g.addColorStop(1, col.replace('A', '0'));
  ctx.save();
  ctx.beginPath(); ctx.ellipse(hx, hy, R * 0.84, R, o.tilt || 0, 0, TAU); ctx.clip();
  ctx.fillStyle = g; ctx.fillRect(hx - R, hy - R, 2 * R, 2 * R);
  ctx.fillStyle = `rgba(0,0,0,${0.55 * a})`;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(hx + s * R * 0.32, hy - R * 0.02, R * 0.16, R * 0.1, 0, 0, TAU); ctx.fill(); }
  ctx.restore();
}

// ================================================================ captions
// Words rise out of a baseline mask, one after another. A line is visible from u0 until u1 (hard
// switch). lag: an accent copy drawn behind, LAG beats late, with an offset that decays and twitches.
const wrapCache = new Map();
function wrap(ctx, str, f, maxW) {
  const key = `${f}|${maxW}|${str}`;
  if (wrapCache.has(key)) return wrapCache.get(key);
  ctx.font = f;
  const lines = [];
  for (const part of str.split('|')) {          // '|' forces a line break
    lines.push([]);
    for (const w of part.split(' ')) {
      const cur = lines[lines.length - 1], test = [...cur, w].join(' ');
      if (cur.length && ctx.measureText(test).width > maxW) lines.push([w]); else cur.push(w);
    }
  }
  const sp = ctx.measureText(' ').width;
  const out = lines.map((ws) => {
    const widths = ws.map((w) => ctx.measureText(w).width);
    const total = widths.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
    let x = 0;
    return { total, words: ws.map((w, i) => { const o = { w, x, width: widths[i] }; x += widths[i] + sp; return o; }) };
  });
  wrapCache.set(key, out);
  return out;
}
function caption(ctx, str, u, u0, u1, o = {}) {
  if (u < u0 - 1 || u >= u1) return;
  const size = o.size || 92, f = o.font ? o.font(size) : fI(size);
  const lines = wrap(ctx, str, f, o.maxW || S.w - 10);
  const lh = size * 1.12, cx = o.x ?? W / 2;
  const yLast = o.y ?? 1410;
  const draw = (uu, color, dx, dy, shadow) => {
    let k = 0;
    lines.forEach((L, li) => {
      const base = yLast - (lines.length - 1 - li) * lh + dy;
      const x0 = (o.align === 'left' ? cx : cx - L.total / 2) + dx;
      ctx.save();
      ctx.beginPath(); ctx.rect(x0 - 40, base - size * 1.05, L.total + 80, size * 1.35); ctx.clip();
      ctx.font = f; ctx.textAlign = 'left'; ctx.fillStyle = color;
      if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 22; }
      for (const wd of L.words) {
        const p = springU(uu, u0 + k * 0.1, SPRING.gentle);
        k++;
        if (p <= 0) continue;
        ctx.fillText(wd.w, x0 + wd.x, base + (1 - p) * size * 0.95);
      }
      ctx.restore();
    });
  };
  if (o.lag) {
    const j = o.lag(u);
    draw(u - LAG, C.acc, j[0], j[1], false);
  }
  draw(u, o.color || C.ink, 0, 0, o.shadow !== false);
}

// ================================================================ shot 1 + 2: the corridor (u 0..8)
const VP = [540, 900], END = { x0: 380, x1: 700, y0: 560, y1: 1160 }, DOOR = { x0: 462, x1: 618, y0: 806, y1: 1160 };
const yTopL = (x) => END.y0 * (x / END.x0), yBotL = (x) => H - (H - END.y1) * (x / END.x0);
const yTopR = (x) => END.y0 * ((W - x) / (W - END.x1)), yBotR = (x) => H - (H - END.y1) * ((W - x) / (W - END.x1));
function wallQuad(ctx, x0, x1, a, b, right) {
  const yt = right ? yTopR : yTopL, yb = right ? yBotR : yBotL;
  const q = (x, f) => yt(x) + (yb(x) - yt(x)) * f;
  ctx.beginPath(); ctx.moveTo(x0, q(x0, a)); ctx.lineTo(x1, q(x1, a)); ctx.lineTo(x1, q(x1, b)); ctx.lineTo(x0, q(x0, b)); ctx.closePath();
}
function corridor(ctx, u, leak) {
  ctx.fillStyle = C.black; ctx.fillRect(-200, -200, W + 400, H + 400);
  const { x0, x1, y0, y1 } = END;
  // walls, ceiling, floor
  let g = ctx.createLinearGradient(0, 0, x0, 0);
  g.addColorStop(0, '#070809'); g.addColorStop(1, '#14161a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-200, -300); ctx.lineTo(x0, y0); ctx.lineTo(x0, y1); ctx.lineTo(-200, H + 400); ctx.fill();
  g = ctx.createLinearGradient(W, 0, x1, 0);
  g.addColorStop(0, '#070809'); g.addColorStop(1, '#14161a');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(W + 200, -300); ctx.lineTo(x1, y0); ctx.lineTo(x1, y1); ctx.lineTo(W + 200, H + 400); ctx.fill();
  ctx.fillStyle = '#060607'; ctx.beginPath(); ctx.moveTo(-200, -300); ctx.lineTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(W + 200, -300); ctx.fill();
  g = ctx.createLinearGradient(0, y1, 0, H);
  g.addColorStop(0, '#191512'); g.addColorStop(1, '#060505');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-200, H + 400); ctx.lineTo(x0, y1); ctx.lineTo(x1, y1); ctx.lineTo(W + 200, H + 400); ctx.fill();
  // floorboards toward the vanishing point
  ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 2;
  for (let k = -7; k <= 7; k++) {
    const xe = 540 + k * 23, t = (H + 200 - VP[1]) / (y1 - VP[1]);
    ctx.beginPath(); ctx.moveTo(xe, y1); ctx.lineTo(VP[0] + (xe - VP[0]) * t, H + 200); ctx.stroke();
  }
  // end wall + its paper
  g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, '#0f1113'); g.addColorStop(1, '#1b1714');
  ctx.fillStyle = g; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  // chair rail + side doors + picture frames on the walls
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-200, yBotL(-200) - (yBotL(-200) - yTopL(-200)) * 0.36); ctx.lineTo(x0, y1 - (y1 - y0) * 0.36); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W + 200, yBotR(W + 200) - (yBotR(W + 200) - yTopR(W + 200)) * 0.36); ctx.lineTo(x1, y1 - (y1 - y0) * 0.36); ctx.stroke();
  ctx.fillStyle = '#050506';
  wallQuad(ctx, 150, 250, 0.3, 1, false); ctx.fill();
  wallQuad(ctx, 290, 330, 0.34, 0.5, false); ctx.fill();
  wallQuad(ctx, 760, 810, 0.32, 0.52, true); ctx.fill();
  // moonlight: a window on the right wall and its patch on the floor
  g = ctx.createLinearGradient(1010, 0, 860, 0);
  g.addColorStop(0, 'rgba(157,180,196,0.13)'); g.addColorStop(1, 'rgba(157,180,196,0)');
  ctx.fillStyle = g; wallQuad(ctx, 860, 1010, 0.22, 0.6, true); ctx.fill();
  g = ctx.createRadialGradient(430, 1640, 20, 430, 1640, 330);
  g.addColorStop(0, 'rgba(157,180,196,0.07)'); g.addColorStop(1, 'rgba(157,180,196,0)');
  ctx.save(); ctx.translate(430, 1640); ctx.scale(1.3, 0.45); ctx.translate(-430, -1640);
  ctx.fillStyle = g; ctx.fillRect(60, 1300, 740, 680); ctx.restore();
  // the cellar door
  const { x0: dx0, x1: dx1, y0: dy0, y1: dy1 } = DOOR;
  const jig = leak.jig || 0;
  ctx.fillStyle = '#0c0907'; ctx.fillRect(dx0 - 14, dy0 - 14, dx1 - dx0 + 28, dy1 - dy0 + 14);
  ctx.save(); ctx.translate(jig, 0);
  g = ctx.createLinearGradient(dx0, 0, dx1, 0);
  g.addColorStop(0, '#1d1611'); g.addColorStop(1, '#130e0b');
  ctx.fillStyle = g; ctx.fillRect(dx0, dy0, dx1 - dx0, dy1 - dy0 - 4);
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 4;
  ctx.strokeRect(dx0 + 22, dy0 + 26, dx1 - dx0 - 44, 130); ctx.strokeRect(dx0 + 22, dy0 + 190, dx1 - dx0 - 44, 130);
  ctx.fillStyle = 'rgba(255,220,170,0.5)'; ctx.beginPath(); ctx.arc(dx1 - 26, 986, 4, 0, TAU); ctx.fill();   // keyhole
  ctx.restore();
  // the light under the door
  const L = leak.level;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(255,207,138,${clamp(0.75 * L)})`; ctx.fillRect(dx0 + 2, dy1 - 5, dx1 - dx0 - 4, 5);
  g = ctx.createRadialGradient(540, dy1 + 4, 4, 540, dy1 + 4, 260);
  g.addColorStop(0, `rgba(255,190,110,${clamp(0.38 * L)})`); g.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.save(); ctx.translate(540, dy1); ctx.scale(1, 0.24); ctx.translate(-540, -dy1);
  ctx.fillStyle = g; ctx.fillRect(200, dy1 - 280, 680, 560);
  ctx.restore();
  ctx.restore();
}
function noah(ctx, u, x, footY, h, turn, dip) {
  personPath(ctx, x, footY - dip, h, { child: true, turn });
  silhouette(ctx, 'rgba(255,196,130,0.55)', 4);
}
function dustLight(ctx, u, seed, n, box, alpha) {
  // slow dust drifting in a light: positions are functions of u, no state
  for (let i = 0; i < n; i++) {
    const r1 = hash01(i, seed), r2 = hash01(i, seed + 1), r3 = hash01(i, seed + 2);
    const x = box[0] + ((r1 * box[2] + noise1(u * 0.3 + i, seed) * 30) % box[2]);
    const y = box[1] + (((r2 * box[3] - u * 14 * (0.5 + r3)) % box[3]) + box[3]) % box[3];
    ctx.fillStyle = `rgba(220,215,205,${alpha * (0.4 + 0.6 * r3)})`;
    ctx.beginPath(); ctx.arc(x, y, 1.2 + r3 * 1.8, 0, TAU); ctx.fill();
  }
}
function shotCorridor(ctx, u) {
  const knocks = [6, 6.5, 7];
  let level = 1 + 0.08 * noise1(u * 3, 5);
  let jig = 0;
  for (const k of knocks) { level += 2.4 * Math.exp(-Math.max(0, u - k) / 0.12) * (u >= k ? 1 : 0); jig += 3.5 * wobble(u - k, 7, 9); }
  ctx.save();
  if (u < 6) {
    const s = 1.6 * (2.05 / 1.6) ** (u / 6);
    M.zoomAbout(ctx, s, 540, 1010);
  } else {
    for (const k of knocks) shake(ctx, u, k, 16, 3 + k, 0.1);
    M.zoomAbout(ctx, 2.7 * 1.04 ** prog(u, 6, 8), 525, 1005);
  }
  corridor(ctx, u, { level, jig });
  dustLight(ctx, u, 11, 26, [260, 1380, 420, 420], 0.35);
  // Noah: turns his head on „Mit dir.“, flinches at the first knock
  const turn = springU(u, 2, SPRING.gentle);
  const dip = u >= 6 ? 7 * ring(u - 6, 3, 6) : 0;
  noah(ctx, u, 522 - 8 * springU(u, 6, SPRING.snappy), 1162, 222, turn, dip);
  // dust shaken off the door frame on each knock
  if (u >= 6) {
    for (const k of knocks) {
      if (u < k) continue;
      const ts = (u - k) * M.GRID.period;
      for (let i = 0; i < 16; i++) {
        const r1 = hash01(i, k * 10), r2 = hash01(i, k * 10 + 1);
        const x = DOOR.x0 - 10 + r1 * (DOOR.x1 - DOOR.x0 + 20) + (r2 - 0.5) * 30 * ts;
        const y = DOOR.y0 - 12 + (20 + r2 * 40) * ts + 0.5 * 260 * ts * ts;
        const a = clamp(1 - ts / 1.1) * 0.6;
        if (a <= 0 || y > DOOR.y1) continue;
        ctx.fillStyle = `rgba(210,200,185,${a})`; ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  ctx.restore();
  // Ethan in the foreground, over his shoulder (hook only), drifting out as the camera pushes past
  if (u < 6) {
    const p = u / 6;
    personPath(ctx, 70 - 60 * p, 3050 + 120 * p, 1950, { tilt: -0.06 });
    silhouette(ctx, 'rgba(157,180,196,0.35)', 4, '#020303');
  }
  caption(ctx, '„Mit wem redest du?“', u, -0.55, 2);
  caption(ctx, '„Mit dir.“', u, 2, 4);
  caption(ctx, '„Nein. Der andere Ethan.“', u, 4, 6, { size: 80 });
}

// ================================================================ shot 3: the sign (u 8..12)
function trees(ctx, seed, n, yBase, hMin, hMax, col, xs = 0) {
  const r = mulberry32(seed);
  ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const x = -100 + r() * (W + 200) + xs, h = hMin + r() * (hMax - hMin), w = h * (0.22 + r() * 0.08);
    ctx.beginPath(); ctx.moveTo(x - w, yBase); ctx.lineTo(x, yBase - h); ctx.lineTo(x + w, yBase); ctx.fill();
    ctx.fillRect(x - 4, yBase - 4, 8, 40);
  }
}
function fogLayer(ctx, tex, u, speed, scale, alpha, y, seedX = 0) {
  const w = tex.width * scale, h = tex.height * scale;
  const x = -((u * speed + seedX) % w);
  ctx.globalAlpha = alpha;
  for (let k = -1; k <= Math.ceil(W / w) + 1; k++) ctx.drawImage(tex, x + k * w, y, w, h);
  ctx.globalAlpha = 1;
}
function sign(ctx, x, y, w, h) {
  M.rrect(ctx, x, y, w, h, 22); ctx.fillStyle = C.sign; ctx.fill();
  ctx.lineWidth = 10; ctx.strokeStyle = '#111';
  M.rrect(ctx, x + 16, y + 16, w - 32, h - 32, 12); ctx.stroke();
  const size = M.fitSize(ctx, 'Ziesar', 500, UI, (w - 64) * 0.8, 170);
  ctx.font = fU(size); ctx.textAlign = 'center'; ctx.fillStyle = '#111';
  ctx.lineWidth = size * 0.035; ctx.strokeStyle = '#111';
  ctx.strokeText('Ziesar', x + w / 2, y + h * 0.58); ctx.fillText('Ziesar', x + w / 2, y + h * 0.58);
  ctx.font = fU(30); ctx.fillText('Landkreis Potsdam-Mittelmark', x + w / 2, y + h * 0.82);
}
function shotSign(ctx, u) {
  const p = prog(u, 8, 12);
  const sx = 240, sy = 600, sw = 600, sh = 310;
  ctx.save();
  M.zoomAbout(ctx, 1.12 ** p, 540, 760);
  let g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#05080a'); g.addColorStop(0.52, '#162027'); g.addColorStop(0.62, '#0d1317'); g.addColorStop(1, '#050607');
  ctx.fillStyle = g; ctx.fillRect(-100, -100, W + 200, H + 200);
  trees(ctx, 4, 34, 1080, 200, 380, '#18222a', -u * 6);
  fogLayer(ctx, TX.fogCool, u, 30, 2.6, 0.32, 520);
  trees(ctx, 9, 22, 1130, 320, 560, '#0c1216', -u * 10);
  fogLayer(ctx, TX.fogCool, u, 55, 3.2, 0.22, 640, 700);
  // road edge and verge
  ctx.fillStyle = '#07090a'; ctx.beginPath(); ctx.moveTo(-100, 1180); ctx.lineTo(W + 100, 1150); ctx.lineTo(W + 100, H + 100); ctx.lineTo(-100, H + 100); ctx.fill();
  ctx.strokeStyle = 'rgba(200,200,190,0.12)'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(120, H + 50); ctx.lineTo(480, 1185); ctx.stroke();
  // posts + sign
  ctx.fillStyle = '#2a2d30'; ctx.fillRect(sx + 110, sy + sh, 16, 280); ctx.fillRect(sx + sw - 126, sy + sh, 16, 280);
  sign(ctx, sx, sy, sw, sh);
  // the beam sweeps across: darkness everywhere but the beam
  const bx = lerp(-120, 1340, E.inOutSine(prog(u, 6.6, 11.8)));
  const lit = clamp(1 - Math.abs(bx - (sx + sw / 2)) / 640);
  g = ctx.createRadialGradient(bx, 760, 80, bx, 760, 700);
  g.addColorStop(0, 'rgba(0,0,0,0.05)'); g.addColorStop(0.55, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0.9)');
  ctx.fillStyle = g; ctx.fillRect(-100, -100, W + 200, H + 200);
  // light shafts in the fog: two headlight cones from below the frame
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const off of [-150, 120]) {
    const ox = bx * 0.5 + 200 + off, tx = bx + off * 0.4, oy = H + 500;
    for (const [wf, a] of [[1, 0.035], [0.72, 0.045], [0.45, 0.055]]) {   // feathered: nested passes
      ctx.save();
      ctx.beginPath(); ctx.moveTo(ox - 40 * wf, oy); ctx.lineTo(tx - 380 * wf, 500); ctx.lineTo(tx + 380 * wf, 500); ctx.lineTo(ox + 40 * wf, oy); ctx.closePath(); ctx.clip();
      const cg = ctx.createLinearGradient(0, oy, 0, 500);
      cg.addColorStop(0, `rgba(225,232,235,${a * 2})`); cg.addColorStop(1, 'rgba(225,232,235,0)');
      ctx.fillStyle = cg; ctx.fillRect(-100, 480, W + 200, oy);
      fogLayer(ctx, TX.fogCool, u, 70, 2.2, a * 1.6, 700, 300);
      ctx.restore();
    }
  }
  // retroreflective bloom on the sign when the beam crosses it
  if (lit > 0.01) {
    ctx.shadowColor = `rgba(242,194,0,${0.7 * lit})`; ctx.shadowBlur = 90;
    ctx.fillStyle = `rgba(242,194,0,${0.18 * lit})`;
    M.rrect(ctx, sx, sy, sw, sh, 22); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
  fogLayer(ctx, TX.fogCool, u, 90, 3.6, 0.1, 860, 1200);
  ctx.restore();
  // headlights off: the scene drops to black in the last 0.3 beat
  const off = prog(u, 11.7, 12);
  if (off > 0) { ctx.fillStyle = `rgba(0,0,0,${E.inQuad(off)})`; ctx.fillRect(0, 0, W, H); }
  caption(ctx, '„Ihr hättet niemals zurückkommen dürfen.“', u, 9, 12);
}

// ================================================================ shot 4: the mirror (u 12..16)
const MIR = { x: 296, y: 380, w: 488, h: 920, fr: 28 };
function shotMirror(ctx, u) {
  const flick = u >= 14.85 && u < 15 ? 0.12 : 1;
  const MLAG = 0.5;   // in the glass the other side is visibly late: Ethan has stopped, then it moves
  const armE = (uu) => 2.15 * springU(uu, 12.4, SPRING.gentle);           // Ethan raises his hand
  const tiltE = (uu) => 0.16 * springU(uu, 12.6, SPRING.gentle);
  const turnE = (uu) => clamp(0.6 * springU(uu, 12.6, SPRING.gentle));
  ctx.save();
  shake(ctx, u, 15, 12, 21, 0.12);
  M.zoomAbout(ctx, 1.08 ** prog(u, 12, 16), 540, 820);
  ctx.globalAlpha = 0.6; ctx.drawImage(TX.bricks, 0, 0); ctx.globalAlpha = 1;
  // the bulb above, off-frame: a warm pool on the wall around the mirror
  let g = ctx.createRadialGradient(540, 300, 40, 540, 300, 1100);
  g.addColorStop(0, `rgba(255,200,140,${0.16 * flick})`); g.addColorStop(1, 'rgba(255,200,140,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = `rgba(0,0,0,${1 - 0.55 * flick})`; ctx.fillRect(0, 0, W, H);
  // frame
  const { x, y, w, h, fr } = MIR;
  ctx.fillStyle = '#1a130e'; ctx.fillRect(x - fr, y - fr, w + 2 * fr, h + 2 * fr);
  ctx.strokeStyle = `rgba(255,210,160,${0.18 * flick})`; ctx.lineWidth = 2; ctx.strokeRect(x - fr + 5, y - fr + 5, w + 2 * fr - 10, h + 2 * fr - 10);
  // glass + what it shows
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, '#141a1d'); g.addColorStop(1, '#07090a');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  g = ctx.createRadialGradient(540, y + 120, 20, 540, y + 120, 700);
  g.addColorStop(0, `rgba(255,205,150,${0.22 * flick})`); g.addColorStop(1, 'rgba(255,205,150,0)');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  // the other Ethan, from b15: further away in the glass, partly behind the reflection
  if (u >= 15) {
    const o2 = { tilt: 0.05 };
    personPath(ctx, 660, 1360, 600, o2);
    silhouette(ctx, 'rgba(196,84,63,0.85)', 5, '#040505');
    faceGlow(ctx, 660, 1360, 600, o2, 'rgba(200,120,100,A)', 0.35);
  }
  // the reflection: same tilt, 8 frames late
  const oR = { tilt: tiltE(u - MLAG), turn: turnE(u - MLAG), armR: armE(u - MLAG) };
  personPath(ctx, 548, 1380, 720, oR);
  silhouette(ctx, `rgba(255,200,140,${0.55 * flick})`, 4, '#040505');
  faceGlow(ctx, 548, 1380, 720, oR, 'rgba(255,205,160,A)', 0.4 * flick);
  ctx.globalAlpha = 0.06; ctx.drawImage(TX.fogCool, x - 200, y - 100, w + 400, h + 200); ctx.globalAlpha = 1;   // smudges
  ctx.strokeStyle = 'rgba(255,255,255,0.03)'; ctx.lineWidth = 40;
  ctx.beginPath(); ctx.moveTo(x - 40, y + h * 0.75); ctx.lineTo(x + w * 0.7, y - 40); ctx.stroke();
  ctx.restore();
  // Ethan in the foreground, from behind
  const oE = { tilt: tiltE(u), turn: turnE(u), armR: armE(u) };
  personPath(ctx, 520, 2640, 1560, oE);
  silhouette(ctx, `rgba(255,200,140,${0.4 * flick})`, 7);
  ctx.restore();
  caption(ctx, '„Es kann dich nicht verlassen.“', u, 13.85, 15, { size: 74, y: 1440 });
  caption(ctx, '„Aber es kann dich ersetzen.“', u, 15, 16, { size: 74, y: 1440 });
}

// ================================================================ shot 5: montage (u 16..20)
function shotPhoto(ctx, u) {
  ctx.save();
  M.zoomAbout(ctx, 1.05 ** prog(u, 16, 17), 540, 880);
  ctx.drawImage(TX.wood, 0, 0);
  const g = ctx.createRadialGradient(540, 820, 100, 540, 820, 900);
  g.addColorStop(0, 'rgba(255,215,160,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.translate(540, 880); ctx.rotate(-0.06);
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
  ctx.drawImage(TX.photo, -380, -295);
  ctx.restore();
}
function shotClocks(ctx, u, t) {
  ctx.save();
  M.zoomAbout(ctx, 1.05 ** prog(u, 17, 18), 500, 1050);
  // kitchen: a dark wall with the blurred clock, the table edge, the watch on the table
  ctx.fillStyle = '#0b0c0d'; ctx.fillRect(0, 0, W, 760);
  let g = ctx.createRadialGradient(760, 520, 40, 760, 520, 620);
  g.addColorStop(0, 'rgba(255,215,160,0.16)'); g.addColorStop(1, 'rgba(255,215,160,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 760);
  ctx.drawImage(TX.wallClock, 760 - 220, 500 - 220);
  ctx.drawImage(TX.wood, 0, 740, W, H - 740);
  g = ctx.createLinearGradient(0, 740, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(0.3, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(0,0,0,0.65)');
  ctx.fillStyle = g; ctx.fillRect(0, 740, W, H - 740);
  ctx.fillStyle = 'rgba(255,220,180,0.12)'; ctx.fillRect(0, 740, W, 3);
  const cx = 470, cy = 1200, rr = 215;
  // straps: leather from the lugs, lying on the table and running off-frame sideways
  const band = (pts, w) => {
    ctx.lineCap = 'butt'; ctx.lineWidth = w; ctx.strokeStyle = '#2b1d14';
    ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); ctx.stroke();
    ctx.lineWidth = w - 10; ctx.strokeStyle = '#3a281c';
    ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,230,200,0.16)'; ctx.setLineDash([9, 9]);
    for (const off of [-w * 0.38, w * 0.38]) {
      ctx.save(); ctx.translate(0, off);
      ctx.beginPath(); ctx.moveTo(...pts[0]); ctx.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); ctx.stroke();
      ctx.restore();
    }
    ctx.setLineDash([]);
  };
  band([[cx + 20, cy - rr * 0.75], [cx + 90, cy - rr * 1.55], [cx + 380, cy - rr * 1.5], [W + 80, cy - rr * 1.05]], 150);
  band([[cx - 20, cy + rr * 0.75], [cx - 80, cy + rr * 1.6], [cx - 300, cy + rr * 1.85], [-80, cy + rr * 1.6]], 150);
  ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 16;
  g = ctx.createLinearGradient(cx - rr, cy - rr, cx + rr, cy + rr);
  g.addColorStop(0, '#d9d4cc'); g.addColorStop(0.5, '#6f6b66'); g.addColorStop(1, '#2a2826');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rr + 24, 0, TAU); ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  const sec = Math.floor(t) % 60;
  clockFace(ctx, cx, cy, rr, 4, 10, 37 + sec);
  g = ctx.createLinearGradient(cx - rr, cy - rr, cx + rr * 0.3, cy);
  g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.fill();
  ctx.restore();
}
function shotPhone(ctx, u) {
  ctx.save();
  M.zoomAbout(ctx, 1.05 ** prog(u, 18, 19), 540, 900);
  ctx.drawImage(TX.wood, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(0, 0, W, H);
  let g = ctx.createRadialGradient(540, 900, 100, 540, 900, 760);
  g.addColorStop(0, 'rgba(150,185,215,0.22)'); g.addColorStop(1, 'rgba(150,185,215,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // buzzing: short bursts of a fast jitter
  const ph = ((u - 18) * 4) % 1, on = ph < 0.7 ? 1 : 0;
  const jx = on * 5 * Math.sin(u * 260), jy = on * 3 * Math.sin(u * 310 + 1);
  ctx.translate(540 + jx, 900 + jy); ctx.rotate(0.05);
  const pw = 440, phh = 900;
  ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20;
  M.rrect(ctx, -pw / 2, -phh / 2, pw, phh, 60); ctx.fillStyle = '#050506'; ctx.fill();
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  M.rrect(ctx, -pw / 2 + 16, -phh / 2 + 16, pw - 32, phh - 32, 46);
  g = ctx.createLinearGradient(0, -phh / 2, 0, phh / 2);
  g.addColorStop(0, '#1a2329'); g.addColorStop(1, '#0a0e11');
  ctx.fillStyle = g; ctx.fill();
  ctx.textAlign = 'center'; ctx.fillStyle = C.mut; ctx.font = fU(30); ctx.fillText('03:12', 0, -phh / 2 + 80);
  ctx.strokeStyle = 'rgba(232,228,220,0.5)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, -150, 70, 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(232,228,220,0.35)';
  ctx.beginPath(); ctx.arc(0, -168, 24, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -110, 42, 26, 0, Math.PI, TAU); ctx.fill();
  ctx.fillStyle = C.ink; ctx.font = fU(66); ctx.fillText('Unbekannt', 0, 0);
  ctx.fillStyle = C.mut; ctx.font = fU(34); ctx.fillText('ruft an …', 0, 56);
  // decline (accent) / accept (outline)
  ctx.fillStyle = C.acc; ctx.beginPath(); ctx.arc(-110, phh / 2 - 150, 56, 0, TAU); ctx.fill();
  ctx.strokeStyle = C.ink; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(110, phh / 2 - 150, 56, 0, TAU); ctx.stroke();
  for (const [x, rot] of [[-110, 2.36], [110, 0]]) {
    ctx.save(); ctx.translate(x, phh / 2 - 150); ctx.rotate(rot);
    ctx.strokeStyle = C.ink; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 8, 22, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
function shotTwins(ctx, u) {
  // flicker from 19.5: seeded on/off, a pure function of the frame
  let lightOn = 1;
  if (u >= 19.5) { const f = Math.floor(u * 22); lightOn = hash01(f, 19) > 0.45 ? 1 : 0.06; }
  ctx.save();
  M.zoomAbout(ctx, 1.05 ** prog(u, 19, 20), 540, 1000);
  ctx.globalAlpha = 0.55; ctx.drawImage(TX.bricks, 0, 0); ctx.globalAlpha = 1;
  ctx.fillStyle = `rgba(0,0,0,${1 - 0.6 * lightOn})`; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  let g = ctx.createRadialGradient(540, 420, 10, 540, 420, 900);
  g.addColorStop(0, `rgba(255,205,140,${0.32 * lightOn})`); g.addColorStop(1, 'rgba(255,205,140,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  ctx.fillStyle = `rgba(255,205,140,${0.1 * lightOn})`;
  ctx.beginPath(); ctx.ellipse(540, 1310, 380, 70, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(120,110,100,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(540, -10); ctx.lineTo(540, 405); ctx.stroke();
  ctx.fillStyle = lightOn > 0.5 ? '#fff2d2' : '#3a3530';
  ctx.beginPath(); ctx.arc(540, 420, 16, 0, TAU); ctx.fill();
  for (const x of [415, 665]) {
    const o = { child: true };
    personPath(ctx, x, 1310, 540, o);
    silhouette(ctx, `rgba(255,200,140,${0.5 * lightOn})`, 4);
    faceGlow(ctx, x, 1310, 540, o, 'rgba(255,205,160,A)', 0.45 * lightOn);
  }
  ctx.restore();
}

// ================================================================ shot 6: silence (u 20..22)
const lagJitter = (base) => (u) => {
  const settle = 1 - springU(u, base + LAG, SPRING.gentle);
  let jx = 10 * settle, jy = 5 * settle;
  for (const k of [27, 27.5, 28]) {
    if (u >= k) { const a = Math.exp(-(u - k) / 0.18); jx += 16 * a * (hash01(k * 2, 4) - 0.5) * 2; jy += 10 * a * (hash01(k * 2, 5) - 0.5) * 2; }
  }
  return [jx, jy];
};
function shotSilence(ctx, u) {
  ctx.fillStyle = C.black; ctx.fillRect(0, 0, W, H);
  caption(ctx, '„Du weißt doch,|wer ich bin.“', u, 20.5, 22, { size: 112, y: 1030, lag: lagJitter(20.5), shadow: false });
}

// ================================================================ shot 7 + 8: title + end card (u 22..30)
function shotTitle(ctx, u) {
  ctx.fillStyle = C.black; ctx.fillRect(0, 0, W, H);
  fogLayer(ctx, TX.fogCool, u, 18, 3.2, 0.07, 300);
  const lines = ['THE', 'OTHER', 'SIDE'];
  const size = M.fitSize(ctx, 'OTHER', 600, DISPLAY, S.w - 10, 330);
  const lh = size * 0.86, x0 = S.x + 4, top = 470 + size * 0.7;
  const yEnd = top + 2 * lh;
  const block = (uu, color) => {
    const k = springU(uu, 22, SPRING.snappy);
    if (k <= 0) return;
    const s = 1 + 0.09 * (1 - k);
    ctx.save();
    M.zoomAbout(ctx, s, W / 2, top + lh);
    ctx.font = fD(size); ctx.fillStyle = color; ctx.textAlign = 'left';
    lines.forEach((L, i) => ctx.fillText(L, x0, top + i * lh));
    ctx.restore();
  };
  ctx.save();
  shake(ctx, u, 22, 26, 7, 0.14);
  for (const k of [27, 27.5, 28]) shake(ctx, u, k, 7, 11 + k, 0.1);
  M.zoomAbout(ctx, 1.04 ** prog(u, 22, 30), W / 2, 900);
  const j = lagJitter(22)(u);
  ctx.save(); ctx.translate(j[0] * 1.6, j[1] * 1.6); block(u - LAG, C.acc); ctx.restore();
  block(u, C.ink);
  // the light under the door, now under the title
  const wipe = E.outCubic(prog(u, 22.3, 23.3));
  if (wipe > 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.shadowColor = 'rgba(255,190,110,0.9)'; ctx.shadowBlur = 30;
    ctx.fillStyle = 'rgba(255,207,138,0.9)';
    ctx.fillRect(x0, yEnd + 56, (S.w - 10) * wipe, 5);
    ctx.restore();
  }
  ctx.restore();
  caption(ctx, 'Die andere Seite', u, 23, 99, { size: 88, y: yEnd + 175, x: x0 + 2, align: 'left', color: C.mut, shadow: false });
  caption(ctx, 'Bald.', u, 25, 99, { size: 136, y: yEnd + 400, x: x0 + 2, align: 'left', shadow: false });
}

// ================================================================ post: grain + vignette
function post(ctx, u, t) {
  ctx.drawImage(TX.vignette, 0, 0);
  const f = Math.round(t * 60), tile = TX.grain[f % TX.grain.length];
  const ox = hash01(f, 2) * 60, oy = hash01(f, 3) * 80;
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.5;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tile, -ox, -oy, 1200, 2000);
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

M.film({
  fonts: [fD(100), fI(100), fU(40)],
  hits: HITS,
  samples: 12,
  init() {
    TX.fogCool = makeFog(512, 7, [170, 190, 200]);
    TX.grain = [1, 2, 3, 4].map(makeGrain);
    TX.vignette = makeVignette();
    TX.wood = makeWood();
    TX.bricks = makeBricks();
    TX.photo = makePhoto();
    TX.wallClock = makeWallClock();
  },
  post,
  draw(ctx, u, t) {
    if (u < 8) shotCorridor(ctx, u);
    else if (u < 12) shotSign(ctx, u);
    else if (u < 16) shotMirror(ctx, u);
    else if (u < 17) shotPhoto(ctx, u);
    else if (u < 18) shotClocks(ctx, u, t);
    else if (u < 19) shotPhone(ctx, u);
    else if (u < 20) shotTwins(ctx, u);
    else if (u < 22) shotSilence(ctx, u);
    else shotTitle(ctx, u);
  },
});
