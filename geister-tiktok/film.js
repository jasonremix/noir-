// Geister (ZAEVEN Remix) – Emotional Uptempo · TikTok (9:16). Pure function of time: window.seek(t) paints frame t.
// Shots and accents on the remix grid (beats.json: 200 BPM, u = beats, kick times), words on their sung time
// (lyrics.json). Plan: docs/shotlist.md · look: docs/style_guide.md.
// Idea: ghosts are echoes. Every element can be drawn again at earlier times, fainter, in ghost light.
import * as M from './lib/motion.js';

const { W, H, E, prog, lerp, clamp, springU, spring, SPRING, wobble, font, layout, fitSize, glyph, text, fill, hash01, noise1, TAU, bump } = M;

const C = { bg: '#050506', white: '#F2F2EE', grey: '#3A3A3C', ghost: '#8FE3FF' };
const DISPLAY = 'Display', UI = 'UI';
const SAFE = M.FORMAT.safe;
const CX = SAFE.x + SAFE.w / 2;              // optical centre between the safe margins
const P = 0.3;                                // seconds per beat (200 BPM)

// Visual accents (no extra sound: the remix is the whole soundtrack). [beat, label, sfx]
const HITS = [
  [0, 'title GEISTER', null], [14.9, 'zwei: two lines', null], [24, 'stop', null], [32, 'DROP: GEIS-', null],
  [35.8, '-TERN', null], [40, 'voice line 1', null], [48, 'hook 2 column', null], [56, 'z-cut', null],
  [64, 'hook 3 tunnel', null], [72, 'voice circle', null], [80, 'hook 4 wall', null], [88, 'voice line 4', null],
  [96, 'lead drop: score', null], [110, 'screech', null], [112, 'chop radio', null], [126, 'screech', null],
  [128, 'zaag', null], [142, 'screech', null], [144, 'echo storm', null], [158, 'tape stop + stutter', null],
  [160, 'end card', null],
];

// ---------------------------------------------------------------- data (loaded in init)
let LY = null, PITCH = null, LOGO = null, KICKS = [];
const word = (sec, i) => LY[sec].words[i];

// melody of the lead (render.py MELODY, 16ths), one cycle every 16 u from u 96
const MELODY = [[0, 0, 2, 65], [0, 2, 10, 66], [0, 12, 4, 65], [1, 0, 14, 65], [1, 14, 2, 58], [2, 0, 8, 59], [2, 8, 8, 61],
  [3, 0, 2, 63], [3, 2, 2, 61], [3, 4, 2, 59], [3, 6, 2, 58], [3, 8, 8, 59]];
const NOTES = [];
for (const c of [96, 112, 128, 144]) for (const [b, s, l, m] of MELODY) NOTES.push({ u0: c + 4 * b + s / 4, u1: c + 4 * b + (s + l) / 4, m });

// snare roll of the build (render.py snare_roll on remix bars 24-29 / 30-31), in u
const SNARES = [];
for (const [bar, step, stop] of [[0, 1, 24], [1, 1, 24], [2, 0.5, 24], [3, 0.5, 24], [4, 0.25, 24], [5, 0.125, 24], [6, 0.5, 31.5], [7, 0.25, 31.5]]) {
  for (let b = 0; b < 4 - 1e-9; b += step) if (4 * bar + b < stop) SNARES.push(4 * bar + b);
}
const SCREECH = [110, 126, 142, 158];
const PEEPS = [107, 107.5, 123, 123.5, 139, 139.5, 155, 155.5];

// seconds since the last kick at or before t (Infinity if none)
function sinceKick(t) {
  let lo = 0, hi = KICKS.length - 1, k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (KICKS[m] <= t + 1e-6) { k = m; lo = m + 1; } else hi = m - 1; }
  return k < 0 ? Infinity : t - KICKS[k];
}
const kickPulse = (t, tau = 0.09) => Math.exp(-sinceKick(t) / tau);
const lastKicks = (t, win) => KICKS.filter((k) => k <= t + 1e-6 && t - k < win);

// ---------------------------------------------------------------- tape stop: the picture brakes with the sound
// audio: rate (1-p)^1.6 from u 158 to 160 -> picture time freezes at 47.4 + 0.6/2.6
function visT(t) {
  const a = 47.4, b = 48.0;
  if (t <= a) return t;
  const p = clamp((t - a) / (b - a));
  return a + (b - a) * (1 - (1 - p) ** 2.6) / 2.6;
}

// ---------------------------------------------------------------- the logo (traced vector, from zaeven-tour-teaser)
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
// A word whose glyphs rise behind its baseline from t0 (sung time). Returns its width.
function riseWord(ctx, str, x, y, f, size, color, t, t0, { stagger = 0.014, alpha = 1, track = 0 } = {}) {
  const L = layout(ctx, str, f, track);
  ctx.save();
  ctx.beginPath(); ctx.rect(x - size, y - size * 1.4, L.width + 2 * size, size * 1.4 + size * 0.32); ctx.clip();
  ctx.globalAlpha *= alpha;
  L.glyphs.forEach((g, j) => {
    const k = spring(t - (t0 - 0.04) - j * stagger, SPRING.snappy);
    if (k <= 0) return;
    glyph(ctx, g.ch, x + g.cx, y + (1 - k) * size * 1.05, f, color);
  });
  ctx.restore();
  return L.width;
}
// outline text (ghost copies)
function strokeWord(ctx, str, x, y, f, color, lw, align = 'center', track = 0) {
  ctx.save(); ctx.font = f; ctx.textAlign = align; ctx.letterSpacing = `${track}px`;
  ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.lineJoin = 'round';
  ctx.strokeText(str, x, y);
  ctx.restore();
}
function fillWord(ctx, str, x, y, f, color, align = 'center', track = 0) {
  ctx.save(); ctx.font = f; ctx.textAlign = align; ctx.letterSpacing = `${track}px`; ctx.fillStyle = color; ctx.fillText(str, x, y); ctx.restore();
}

// ---------------------------------------------------------------- the two lines ("nur wir zwei")
// x1/x2 centres, y0..y1 extent, g = how much the second one is a ghost (0..1), draw = 0..1 how far they are drawn
function twoLines(ctx, t, { x1, x2, y0, y1, g = 0, draw = 1, lw = 6, alpha = 1, echo = 0, jitter = 0 }) {
  const len = (y1 - y0) * draw;
  if (len <= 0 || alpha <= 0) return;
  const line = (x, col, a) => {
    ctx.globalAlpha = a; ctx.fillStyle = col; ctx.fillRect(x - lw / 2, y0, lw, len);
  };
  ctx.save();
  const j1 = jitter * noise1(t * 40, 11), j2 = jitter * noise1(t * 40, 23);
  line(x1 + j1, C.white, alpha);
  // the ghost: flickers, throws echoes sideways
  const fl = g > 0 ? 1 - g * 0.35 * (0.5 + 0.5 * noise1(t * 13, 5)) : 1;
  for (let k = echo; k >= 1; k--) line(x2 + j2 + k * 16 * g * Math.sin(t * 2.1 + k), C.ghost, alpha * g * 0.22 * 0.7 ** k);
  line(x2 + j2, M.mix(C.white, C.ghost, g), alpha * fl * (1 - 0.15 * g));
  ctx.restore();
}

// ---------------------------------------------------------------- the voice as a line (pitch.json, 50 fps)
const midiAt = (tt) => { const i = Math.round(tt * PITCH.rate); return i >= 0 && i < PITCH.midi.length ? PITCH.midi[i] : null; };
// draws the voice from ta to min(t, tb); map(tt, midi) -> [x, y]
function voicePath(ctx, ta, tb, t, map, color, lw, alpha = 1) {
  const te = Math.min(t, tb);
  if (te <= ta) return null;
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  let pen = false, head = null;
  for (let tt = ta; tt <= te + 1e-9; tt += 0.02) {
    const m = midiAt(tt);
    if (m == null) { pen = false; continue; }
    const [x, y] = map(tt, m);
    if (!pen) { ctx.moveTo(x, y); pen = true; } else ctx.lineTo(x, y);
    head = [x, y];
  }
  ctx.stroke(); ctx.restore();
  return head;
}
function voiceLine(ctx, t, ta, tb, map, { echoes = 4, lw = 5 } = {}) {
  for (let k = echoes; k >= 1; k--) {
    ctx.save(); ctx.translate(0, -k * 30); voicePath(ctx, ta, tb, t - k * 0.09, map, C.ghost, lw * 0.75, 0.5 * 0.62 ** k); ctx.restore();
  }
  const head = voicePath(ctx, ta, tb, t, map, C.white, lw);
  if (head && t < tb + 0.1) {
    ctx.save(); ctx.fillStyle = C.white; ctx.globalAlpha = 0.95; ctx.beginPath(); ctx.arc(head[0], head[1], lw * 1.6, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.18; ctx.fillStyle = C.ghost; ctx.beginPath(); ctx.arc(head[0], head[1], lw * 5, 0, TAU); ctx.fill(); ctx.restore();
  }
}
const midiY = (m, yTop, yBot, lo = 56, hi = 68) => lerp(yBot, yTop, (m - lo) / (hi - lo));

// ---------------------------------------------------------------- dust: slow seeded points rising (the room)
function dust(ctx, t, { n = 70, speed = 22, alpha = 0.35 } = {}) {
  ctx.save(); ctx.fillStyle = C.white;
  for (let i = 0; i < n; i++) {
    const x = hash01(i, 3) * W, sp = speed * (0.4 + hash01(i, 4));
    const y = ((hash01(i, 5) * (H + 200) - t * sp) % (H + 200) + H + 200) % (H + 200) - 100;
    const a = alpha * (0.3 + 0.7 * hash01(i, 6)) * (0.6 + 0.4 * Math.sin(t * 0.9 + i));
    ctx.globalAlpha = a; ctx.fillRect(x, y, 2.4, 2.4);
  }
  ctx.restore();
}
function horizon(ctx, y, alpha = 0.5, x0 = 0, x1 = W) { ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = C.white; ctx.fillRect(x0, y, x1 - x0, 2); ctx.restore(); }

// =============================================================== SCENES
// S1 title (u 0..8): GEISTER stands on frame 0; each kick throws a ghost of it upward
function sceneTitle(ctx, u, t) {
  const size = fitSize(ctx, 'GEISTER', 900, DISPLAY, SAFE.w * 0.98, 300, -0.02);
  const f = font(size, 900, DISPLAY), tr = -0.02 * size;
  const L = layout(ctx, 'GEISTER', f, tr);
  const x0 = CX - L.width / 2, y = H * 0.44;
  // echoes from the last kicks
  for (const k of lastKicks(t, 1.2)) {
    const a = t - k, p = a / 1.2;
    ctx.save(); ctx.globalAlpha = 0.55 * (1 - p) ** 2;
    ctx.translate(CX, y - L.asc / 2); ctx.scale(1 + 0.08 * p, 1 + 0.08 * p); ctx.translate(-CX, -(y - L.asc / 2));
    strokeWord(ctx, 'GEISTER', x0, y - 260 * E.outCubic(p), f, C.ghost, 2.5, 'left', tr);
    ctx.restore();
  }
  // exit: glyphs rise and turn to ghosts from u 6
  L.glyphs.forEach((g, j) => {
    const ex = E.inCubic(prog(u, 6 + j * 0.12, 7.6 + j * 0.12));
    if (ex >= 1) return;
    ctx.save(); ctx.globalAlpha = 1 - ex;
    glyph(ctx, g.ch, x0 + g.cx, y - ex * 420, f, M.mix(C.white, C.ghost, ex));
    ctx.restore();
  });
  // credit row: logo + REMIX · EMOTIONAL UPTEMPO
  const out = E.inCubic(prog(u, 5.5, 7.2));
  if (out < 1) {
    ctx.save(); ctx.globalAlpha = 1 - out;
    const cap = 34, lw = LOGO.width * cap, yy = y + 110;
    const label = 'REMIX', fl = font(30, 500, UI), trl = 0.3 * 30;
    const wl = layout(ctx, label, fl, trl).width;
    const tot = lw + 28 + wl, xl = CX - tot / 2;
    logoWord(ctx, xl, yy - cap, cap, C.white);
    text(ctx, label, xl + lw + 28, yy - 2, fl, C.white, 'left', trl);
    text(ctx, 'EMOTIONAL UPTEMPO · 200 BPM', CX, yy + 66, font(30, 500, UI), C.ghost, 'center', 0.3 * 30);
    ctx.restore();
  }
}

// S2 the line (u 7.6..17): four rows, word on word
const ROWS = [[0, 1, 2], [3, 4], [5], [6, 7, 8]];
function sceneLine(ctx, u, t) {
  const size = 112, f = font(size, 300, DISPLAY), lh = size * 1.12;
  const y0 = H * 0.27;
  const out = prog(u, 15.6, 17.4);
  ctx.save();
  ROWS.forEach((row, r) => {
    let x = SAFE.x + 8;
    const y = y0 + r * lh - E.inCubic(out) * (200 + r * 60);
    row.forEach((i) => {
      const w = word('pre', i);
      const str = w.w.replace(/,$/, ',');
      const cur = t >= w.t0 - 0.04 && t < w.t1 + 0.25;
      const col = i === 8 ? M.mix(C.white, C.ghost, prog(t, w.t0 + 0.2, w.t0 + 0.8)) : C.white;
      const a = (1 - out) * (cur ? 1 : 0.88);
      // a ghost of each word drifts up from where it was sung
      const ga = prog(t, w.t0, w.t0 + 0.1) * (1 - prog(t, w.t0 + 0.1, w.t0 + 1.4));
      if (ga > 0) { ctx.save(); ctx.globalAlpha = 0.35 * ga * (1 - out); fillWord(ctx, str, x, y - 70 * prog(t, w.t0, w.t0 + 1.4), f, C.ghost, 'left'); ctx.restore(); }
      const wd = riseWord(ctx, str, x, y, f, size, col, t, w.t0, { alpha: a });
      x += wd + size * 0.26;
    });
  });
  ctx.restore();
}

// line geometry over the whole film (the two lines live from "zwei" to the end card)
function linesState(u, t) {
  const tz = word('pre', 8).t0;           // "zwei"
  const draw = E.outCubic(clamp((t - tz) / 0.35));
  const gap = M.kf(u, [[14, 150], [17, 130], [23.5, 46], [24, 70], [31.5, 34]], E.inOutSine);
  const top = lerp(H * 0.58, H * 0.16, E.inOutCubic(prog(u, 15.8, 18.5)));
  const cx = lerp(CX, CX + 250, E.inOutCubic(prog(u, 24.2, 26)));
  return { draw, gap, top, cx };
}

// S3 build (u 16..24): the two lines, snare rungs climbing between them, kick roll shakes them
function sceneBuild(ctx, u, t) {
  const { draw, gap, top } = linesState(u, t);
  const z = 1 * (1.32 / 1) ** E.inOutSine(prog(u, 15, 24));
  ctx.save(); M.zoomAbout(ctx, z, CX, H * 0.5);
  const y0 = top, y1 = H * 0.8;
  // rungs: one per snare hit, climbing from the bottom; brighter as the roll accelerates
  SNARES.filter((s) => s < 24 && s >= 8).forEach((s, i, arr) => {
    if (u < s) return;
    const p = i / (arr.length - 1);
    const age = (u - s) * P;
    const a = Math.exp(-age / 0.5) * (0.35 + 0.65 * p) + 0.12 * p;
    const y = lerp(y1 - 30, y0 + 40, p);
    ctx.globalAlpha = a; ctx.fillStyle = p > 0.75 ? C.ghost : C.white;
    ctx.fillRect(CX - gap + 6, y, 2 * gap - 12, 3);
  });
  ctx.globalAlpha = 1;
  const jit = u > 16 ? 9 * kickPulse(t, 0.05) * prog(u, 16, 23.5) : 0;
  twoLines(ctx, t, { x1: CX - gap, x2: CX + gap, y0, y1, draw, jitter: jit, lw: 6 });
  ctx.restore();
}

// S4 stop (u 24..32): almost empty; the second line becomes a ghost; "Jetzt / tanze / ich mit"
function sceneStop(ctx, u, t) {
  const { gap, cx } = linesState(u, t);
  const z = 1.32 * (1.42 / 1.32) ** prog(u, 24, 32);
  ctx.save(); M.zoomAbout(ctx, z, CX, H * 0.5);
  const g = E.inOutSine(prog(u, 24.5, 28));
  twoLines(ctx, t, { x1: cx - gap, x2: cx + gap, y0: H * 0.16, y1: H * 0.8, g, echo: 5, lw: 6 });
  ctx.restore();
  // words, left aligned in a column; the reverse swell pulls their ghosts toward the centre
  const rows = [[['hook1', 0]], [['hook1', 1]], [['hook1', 2], ['hook1', 3]]];
  const size = 150, f = font(size, 300, DISPLAY), lh = size * 1.06, y0 = H * 0.37;
  const swell = E.inCubic(prog(u, 28, 32));
  rows.forEach((row, r) => {
    let x = SAFE.x + 8;
    const y = y0 + r * lh;
    row.forEach(([sec, i]) => {
      const w = word(sec, i);
      if (swell > 0 && t > w.t0) {
        for (let k = 1; k <= 3; k++) {
          ctx.save(); ctx.globalAlpha = 0.22 * swell / k;
          fillWord(ctx, w.w, lerp(x - 120 * k, x, swell), y, f, C.ghost, 'left'); ctx.restore();
        }
      }
      const wd = riseWord(ctx, w.w, x, y, f, size, C.white, t, w.t0, { alpha: 1 - 0.9 * prog(u, 31.85, 32) });
      x += wd + size * 0.28;
    });
  });
}

// GEISTERN: GEIS from the "Geis-" time, TERN from "-tern"
function hookReveal(sec, t, j) {
  const off = LY[sec].words.length === 6 ? 4 : 1;
  const tg = word(sec, off).t0, tt = word(sec, off + 1).t0;
  return spring(t - ((j < 4 ? tg : tt) - 0.03) - (j % 4) * 0.018, SPRING.snappy);
}

// S5 drop / hook 1 (u 32..40): GEISTERN fills the width, echoes fly outward on every kick
function sceneHook1(ctx, u, t) {
  const size = fitSize(ctx, 'GEISTERN', 900, DISPLAY, SAFE.w * 1.02, 320, -0.02);
  const f = font(size, 900, DISPLAY), tr = -0.02 * size;
  const L = layout(ctx, 'GEISTERN', f, tr);
  const x0 = CX - L.width / 2, y = H * 0.47 + L.asc / 2;
  const pulse = 1 + 0.015 * kickPulse(t);
  ctx.save();
  if (Math.floor(u) % 4 === 0) M.shake(ctx, u, Math.floor(u), 10);
  M.zoomAbout(ctx, pulse, CX, H * 0.47);
  // the two lines stand tall behind the word, white and ghost
  twoLines(ctx, t, { x1: CX - 300, x2: CX + 300, y0: H * 0.12, y1: H * 0.86, g: 1, echo: 4, lw: 6, alpha: 0.55 });
  for (const k of lastKicks(t, 0.9)) {
    const p = (t - k) / 0.9;
    ctx.save(); ctx.globalAlpha = 0.6 * (1 - p) ** 2;
    M.zoomAbout(ctx, 1 + 0.55 * E.outCubic(p), CX, H * 0.47);
    L.glyphs.forEach((g, j) => { if (hookReveal('hook1', k, j) > 0.5) strokeWord(ctx, g.ch, x0 + g.cx, y, f, C.ghost, 3); });
    ctx.restore();
  }
  const dis = prog(u, 38.6, 40);
  L.glyphs.forEach((g, j) => {
    const k = hookReveal('hook1', t, j);
    if (k <= 0) return;
    if (dis > 0) {      // dissolve into rising vertical strokes
      const d = E.inCubic(clamp(dis * 1.4 - j * 0.05));
      ctx.save(); ctx.globalAlpha = 1 - d;
      glyph(ctx, g.ch, x0 + g.cx, y - d * 160, f, M.mix(C.white, C.ghost, d));
      ctx.restore();
      for (let s = 0; s < 3; s++) {
        const sx = x0 + g.x + (s + 0.5) / 3 * g.adv, a = d * (1 - d) * 3;
        ctx.save(); ctx.globalAlpha = clamp(a); ctx.fillStyle = C.ghost;
        ctx.fillRect(sx, y - L.asc - d * (500 + 300 * hash01(j * 3 + s, 7)), 3, L.asc * (0.4 + 0.6 * hash01(j * 3 + s, 8)));
        ctx.restore();
      }
      return;
    }
    glyph(ctx, g.ch, x0 + g.cx, y + (1 - k) * 90, f, C.white, 1, lerp(1.25, 1, k));
  });
  ctx.restore();
  // the one full flash of the film: the frame on u 32 is the word plus light
  const fl = 1 - prog(u, 32, 32.5);
  if (u >= 32 && fl > 0) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.75 * fl ** 2; fill(ctx, C.ghost); ctx.restore(); }
}

// the voice line in four shapes (melismas)
function sceneVoice(ctx, u, t, n) {
  const spans = { 1: [11.95, 14.15], 2: [16.75, 18.85], 3: [21.55, 23.7], 4: [26.35, 28.8] };
  const [ta, tb] = spans[n];
  // the two lines dance: a slow turn around the centre (x = r cos phase, depth = scale of alpha)
  const ph = (t - ta) * 2.4 + n;
  const r = 170;
  const xa = CX + r * Math.cos(ph), xb = CX - r * Math.cos(ph);
  const front = Math.sin(ph);
  ctx.save();
  ctx.globalAlpha = 1;
  twoLines(ctx, t, { x1: xa, x2: xb, y0: H * 0.2, y1: H * 0.78, g: 1, echo: 3, lw: 5, alpha: 0.35 + 0.15 * front });
  ctx.restore();
  if (n === 1 || n === 4) {
    const x0 = SAFE.x, x1 = SAFE.x + SAFE.w;
    const lift = n === 4 ? -260 * E.inCubic(prog(t, 27.4, 28.8)) : 0;
    voiceLine(ctx, t, ta, tb, (tt, m) => [lerp(x0, x1, (tt - ta) / (tb - ta)), midiY(m, H * 0.36, H * 0.6) + lift], { lw: 8 });
  } else if (n === 2) {
    const yb = H * 0.78, yt = H * 0.2;
    voiceLine(ctx, t, ta, tb, (tt, m) => [lerp(SAFE.x + 60, SAFE.x + SAFE.w - 60, (m - 55) / 11), lerp(yb, yt, (tt - ta) / (tb - ta))], { lw: 8 });
  } else {
    voiceLine(ctx, t, ta, tb, (tt, m) => {
      const a = -Math.PI / 2 + TAU * (tt - ta) / (tb - ta), rr = 250 + (m - 58) * 22;
      return [CX + rr * Math.cos(a), H * 0.48 + rr * Math.sin(a)];
    }, { lw: 8 });
  }
  // "mit": the pickup of the next hook, small, under the line
  const nxt = { 1: 'hook2', 2: 'hook3', 3: 'hook4' }[n];
  if (nxt) {
    const w = word(nxt, 0);
    riseWord(ctx, 'mit', SAFE.x + 8, H * 0.7, font(96, 300, DISPLAY), 96, C.white, t, w.t0);
  }
}

// S7 hook 2 (u 47..56): "mit" + GEISTERN as a vertical column; a Z-diagonal cut opens it at the end
function sceneHook2(ctx, u, t) {
  const letters = [...'GEISTERN'];
  const top = 300, bot = H - 470, step = (bot - top) / letters.length;
  const size = step * 1.02, f = font(size, 900, DISPLAY);
  const cut = E.inOutCubic(prog(u, 55.2, 56.4));
  const ang = 0.92;   // the Z diagonal
  const draw = () => {
    riseWord(ctx, 'mit', SAFE.x + 8, top + step * 0.7, font(96, 300, DISPLAY), 96, C.white, t, word('hook2', 0).t0);
    letters.forEach((ch, j) => {
      const k = hookReveal('hook2', t, j);
      if (k <= 0) return;
      const y = top + (j + 1) * step - step * 0.12;
      // echoes slide down from each letter on the kicks
      for (const kk of lastKicks(t, 0.6)) {
        const p = (t - kk) / 0.6;
        ctx.save(); ctx.globalAlpha = 0.45 * (1 - p) ** 2 * k;
        strokeWord(ctx, ch, CX + 70, y + 120 * E.outCubic(p), f, C.ghost, 2.5); ctx.restore();
      }
      glyph(ctx, ch, CX + 70, y - (1 - k) * 260, f, C.white);
    });
    twoLines(ctx, t, { x1: SAFE.x + 40, x2: SAFE.x + SAFE.w - 10, y0: H * 0.14, y1: H * 0.8, g: 1, echo: 3, lw: 5, alpha: 0.4 });
  };
  if (cut <= 0) { draw(); return; }
  // signature cut: the frame splits along the diagonal, halves slide apart along it
  const dx = Math.cos(ang), dy = Math.sin(ang), d = cut * 900;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.beginPath();
    const nx = -dy * side, ny = dx * side;
    ctx.moveTo(CX - dx * 3000, H / 2 - dy * 3000); ctx.lineTo(CX + dx * 3000, H / 2 + dy * 3000);
    ctx.lineTo(CX + dx * 3000 + nx * 4000, H / 2 + dy * 3000 + ny * 4000); ctx.lineTo(CX - dx * 3000 + nx * 4000, H / 2 - dy * 3000 + ny * 4000);
    ctx.closePath(); ctx.clip();
    ctx.translate(dx * d * side, dy * d * side);
    draw();
    ctx.restore();
  }
  ctx.save(); ctx.globalAlpha = 1 - cut; ctx.strokeStyle = C.white; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(CX - dx * 1400, H / 2 - dy * 1400); ctx.lineTo(CX + dx * 1400, H / 2 + dy * 1400); ctx.stroke(); ctx.restore();
}

// S9 hook 3 (u 63..72): a tunnel of GEISTERN outlines receding to a vanishing point above;
// on every kick the stack moves one plane toward the camera and the front plane flies past
function sceneHook3(ctx, u, t) {
  const size = fitSize(ctx, 'GEISTERN', 900, DISPLAY, SAFE.w * 0.92, 300, -0.02);
  const f = font(size, 900, DISPLAY), tr = -0.02 * size;
  const L = layout(ctx, 'GEISTERN', f, tr);
  const ks = KICKS.filter((k) => k <= t + 1e-6 && k >= 18.8);
  const frac = ks.length ? E.outCubic(clamp((t - ks[ks.length - 1]) / (0.3 * P))) : 0;
  const cy = H * 0.5, vy = H * 0.5 - 560;          // word centre, vanishing point
  const plane = (z) => ({ s: 1 / z ** 0.9, y: lerp(vy, cy, 1 / z) });
  const into = E.outCubic(prog(u, 62.8, 64));
  for (let i = 8; i >= 0; i--) {
    const z = 1 + i - frac;                          // i = 0 is the plane passing the camera
    if (z <= 0.25) continue;
    const { s, y } = plane(z);
    let a = (z >= 1 ? 0.75 * (1 - (z - 1) / 8.5) : 0.3 * (z - 0.25) / 0.75) * into;
    if (a <= 0.01) continue;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(CX, y); ctx.scale(s, s);
    strokeWord(ctx, 'GEISTERN', -L.width / 2, L.asc / 2, f, z < 1.05 ? C.white : C.ghost, 2.6 / s, 'left', tr);
    ctx.restore();
  }
  // the front word, filled as it is sung, always on the z = 1 plane
  const pulse = 1 + 0.015 * kickPulse(t);
  ctx.save(); ctx.fillStyle = C.bg; ctx.globalAlpha = 0.8; ctx.fillRect(0, cy - L.asc / 2 - 20, W, L.asc + 40); ctx.restore();
  ctx.save(); M.zoomAbout(ctx, pulse, CX, cy);
  L.glyphs.forEach((g, j) => {
    const k = hookReveal('hook3', t, j);
    if (k <= 0) return;
    glyph(ctx, g.ch, CX - L.width / 2 + g.cx, cy + L.asc / 2, f, C.white, lerp(0.7, 1, k), lerp(0.7, 1, k));
  });
  ctx.restore();
  riseWord(ctx, 'mit', SAFE.x + 8, cy + L.asc / 2 + 150, font(96, 300, DISPLAY), 96, C.white, t, word('hook3', 0).t0,
    { alpha: 1 - prog(u, 66, 68) });
}

// S11 hook 4 (u 79..88): a wall of GEISTERN rows; the sung row stays in the centre, the wall scrolls per kick
function sceneHook4(ctx, u, t) {
  const size = fitSize(ctx, 'GEISTERN', 900, DISPLAY, SAFE.w * 0.98, 300, -0.02);
  const f = font(size, 900, DISPLAY), tr = -0.02 * size;
  const L = layout(ctx, 'GEISTERN', f, tr);
  const rowH = L.asc * 1.12, cy = H * 0.47 + L.asc / 2, x0 = CX - L.width / 2;
  const ks = KICKS.filter((k) => k <= t + 1e-6 && k >= 23.6);
  const steps = ks.length + (ks.length ? E.outCubic(clamp((t - ks[ks.length - 1]) / (0.3 * P))) - 1 : 0);
  const off = (steps * rowH * 0.5) % rowH;
  const into = E.outCubic(prog(u, 78.8, 80));
  for (let r = -8; r <= 8; r++) {
    if (r === 0) continue;
    const y = cy + r * rowH - off;
    const a = (0.55 * 0.8 ** Math.abs(r)) * into;
    if (a < 0.02 || y < -rowH || y > H + rowH) continue;
    ctx.save(); ctx.globalAlpha = a; strokeWord(ctx, 'GEISTERN', x0, y, f, C.ghost, 2.5, 'left', tr); ctx.restore();
  }
  // the sung row: black band behind it so it reads
  ctx.save(); ctx.fillStyle = C.bg; ctx.globalAlpha = 0.85 * into; ctx.fillRect(0, cy - L.asc - 18, W, L.asc + 36); ctx.restore();
  const pulse = 1 + 0.015 * kickPulse(t);
  ctx.save(); M.zoomAbout(ctx, pulse, CX, cy - L.asc / 2);
  L.glyphs.forEach((g, j) => {
    const k = hookReveal('hook4', t, j);
    if (k <= 0) return;
    glyph(ctx, g.ch, x0 + g.cx, cy + (1 - k) * 80, f, C.white);
  });
  ctx.restore();
  riseWord(ctx, 'mit', SAFE.x + 8, cy - L.asc - 50, font(96, 300, DISPLAY), 96, C.white, t, word('hook4', 0).t0, { alpha: into < 1 ? 1 : 1 - prog(u, 82, 84) });
}

// lead drop: the melody as a light score running through the two lines (white = now, ghost = just gone)
const NOWX = SAFE.x + 200, PPU = 120;
function score(ctx, u, t, { echo = 0, alpha = 1, yTop = H * 0.24, yBot = H * 0.56 } = {}) {
  const xOf = (uu) => NOWX + (uu - u) * PPU;
  const yOf = (m) => midiY(m, yTop, yBot, 56, 68);
  // the two lines: the white one is "now", the ghost sways just behind it
  twoLines(ctx, t, { x1: NOWX, x2: NOWX - 70 + 30 * Math.sin(t * 2.3), y0: H * 0.12, y1: H * 0.8, g: 1, echo: 3, lw: 5, alpha: 0.75 * alpha });
  ctx.save();
  for (let k = echo; k >= 0; k--) {
    for (const n of NOTES) {
      const xa = xOf(n.u0 + k * 0.5), xb = xOf(n.u1 + k * 0.5);
      if (xb < -40 || xa > W + 40) continue;
      const act = u >= n.u0 && u < n.u1, past = u >= n.u1;
      const a = k ? 0.4 * 0.62 ** k : (act ? 1 : past ? 0.5 : 0.32);
      const th = act && !k ? 22 : 14;
      ctx.globalAlpha = a * alpha; ctx.fillStyle = k || past ? C.ghost : C.white;
      ctx.fillRect(xa + 4, yOf(n.m) - k * 22 - th / 2, xb - xa - 8, th);
    }
  }
  // note-on: a ring on the now line, the sounding note lit
  for (const n of NOTES) {
    const age = (u - n.u0) * P;
    if (age < 0 || age > 0.6) continue;
    const p = age / 0.6, y = yOf(n.m);
    ctx.globalAlpha = 0.7 * (1 - p) ** 2 * alpha; ctx.strokeStyle = C.ghost; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(NOWX, y, 18 + 120 * E.outCubic(p), 0, TAU); ctx.stroke();
  }
  for (const n of NOTES) if (u >= n.u0 && u < n.u1) {
    const y = yOf(n.m);
    ctx.globalAlpha = 0.22 * alpha; ctx.fillStyle = C.ghost; ctx.beginPath(); ctx.arc(NOWX, y, 46, 0, TAU); ctx.fill();
    ctx.globalAlpha = alpha; ctx.fillStyle = C.white; ctx.beginPath(); ctx.arc(NOWX, y, 13, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
// lasers: thin fans from two floor points, the angle steps on every kick
function lasers(ctx, u, t, { n = 5, alpha = 1, color = C.ghost } = {}) {
  const ks = KICKS.filter((k) => k <= t + 1e-6);
  const ki = ks.length;
  const age = ki ? t - ks[ki - 1] : 9;
  const a = alpha * (0.25 + 0.75 * Math.exp(-age / 0.12));
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [ex, side] of [[SAFE.x + 30, 1], [SAFE.x + SAFE.w - 30, -1]]) {
    const ey = H - 360;
    const spread = 0.5 + 0.35 * hash01(ki, 17), base = side * (0.15 + 0.3 * hash01(ki, 19));
    for (let i = 0; i < n; i++) {
      const ang = base + side * (i / (n - 1) - 0.5) * spread;
      const len = 2200;
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.globalAlpha = a * 0.55;
      ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.sin(ang) * len, ey - Math.cos(ang) * len); ctx.stroke();
      ctx.lineWidth = 8; ctx.globalAlpha = a * 0.08; ctx.stroke();
    }
  }
  ctx.restore();
}
function screech(ctx, u) {
  for (const s of SCREECH) {
    const a = u - s;
    if (a < 0 || a > 2) continue;
    const k = Math.exp(-a / 0.5);
    const x = SAFE.x + SAFE.w * (0.25 + 0.5 * hash01(s, 29));
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = k; ctx.fillStyle = C.white; ctx.fillRect(x - 2, 0, 4, H);
    ctx.globalAlpha = 0.3 * k; ctx.fillStyle = C.ghost; ctx.fillRect(x - 26, 0, 52, H);
    ctx.restore();
  }
}
// glitch slices (post, so the sub-frame average doesn't blur them): screech + stutter
function sliceGlitch(ctx, u) {
  let amt = 0;
  for (const s of SCREECH) if (u >= s && u < s + 1) amt = Math.max(amt, Math.exp(-(u - s) / 0.35));
  if (amt < 0.05) return;
  const seed = Math.floor(u * 16);
  for (let i = 0; i < 6; i++) {
    const y = hash01(seed * 7 + i, 41) * H, h = 20 + 90 * hash01(seed * 7 + i, 43);
    const dx = (hash01(seed * 7 + i, 47) - 0.5) * 120 * amt;
    ctx.drawImage(ctx.canvas, 0, y, W, h, dx, y, W, h);
  }
}
// sawtooth horizon (zaag kick)
function zaag(ctx, u, t, alpha = 1) {
  const y = H * 0.66, per = 90, amp = 14 + 46 * kickPulse(t, 0.07);
  const ph = (t * 3) % 1;
  ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = C.white; ctx.lineWidth = 3; ctx.lineJoin = 'miter';
  ctx.beginPath();
  for (let x = -per; x <= W + per; x += per) {
    const xx = x - ph * per;
    ctx.lineTo(xx, y + amp); ctx.lineTo(xx + per, y - amp);
  }
  ctx.stroke();
  ctx.globalAlpha = alpha * 0.3; ctx.strokeStyle = C.ghost; ctx.translate(0, 26); ctx.stroke();
  ctx.restore();
  // peep accents: bright points on the saw
  for (const p of PEEPS) {
    const a = u - p;
    if (a < 0 || a > 1) continue;
    const k = Math.exp(-a / 0.2);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k; ctx.fillStyle = C.white;
    const x = SAFE.x + SAFE.w * hash01(p * 4, 53);
    ctx.beginPath(); ctx.arc(x, y - 60, 10 + 30 * (1 - k), 0, TAU); ctx.fill(); ctx.restore();
  }
}
// a chop word: GEISTERN in radio look (scanlines, flicker)
function chopWord(ctx, u, t, t0, t1, look) {
  if (t < t0 - 0.05 || t > t1 + 0.4) return;
  const size = fitSize(ctx, 'GEISTERN', 900, DISPLAY, SAFE.w * 0.98, 300, -0.02);
  const f = font(size, 900, DISPLAY), tr = -0.02 * size;
  const L = layout(ctx, 'GEISTERN', f, tr);
  const x0 = CX - L.width / 2, y = H * 0.73;
  const a = prog(t, t0 - 0.04, t0 + 0.02) * (1 - prog(t, t1, t1 + 0.4));
  ctx.save();
  if (look === 'radio') {
    const fl = 0.75 + 0.25 * noise1(t * 30, 61);
    ctx.globalAlpha = a * fl;
    const jx = 6 * noise1(t * 25, 67);
    fillWord(ctx, 'GEISTERN', x0 + jx, y, f, C.white, 'left', tr);
    ctx.globalAlpha = a; ctx.fillStyle = C.bg;
    for (let yy = y - L.asc; yy < y + 4; yy += 7) ctx.fillRect(0, yy, W, 3);
  } else {   // storm: 8 echoes radiating
    for (let k = 8; k >= 1; k--) {
      const p = ((t - t0) * 1.6 + k / 8) % 1;
      ctx.save(); ctx.globalAlpha = a * 0.45 * (1 - p); M.zoomAbout(ctx, 1 + 0.9 * p, CX, y - L.asc / 2);
      strokeWord(ctx, 'GEISTERN', x0, y, f, C.ghost, 2.5, 'left', tr); ctx.restore();
    }
    ctx.globalAlpha = a; fillWord(ctx, 'GEISTERN', x0, y, f, C.white, 'left', tr);
  }
  ctx.restore();
}

function sceneLead(ctx, u, t) {
  // four cycles of the lead, four looks: plain score / score with echoes + radio chop / zaag / echo storm
  const cyc = Math.min(3, Math.floor((u - 96) / 16)), cu = u - 96 - 16 * cyc;
  const z = 1.0 * (1.07 / 1.0) ** (cu / 16);                 // a slow dolly in each cycle, reset on its downbeat
  ctx.save();
  M.zoomAbout(ctx, z, CX, H * 0.45);
  if (cyc === 2) { ctx.translate(CX, H * 0.45); ctx.rotate(-0.035 * Math.sin(cu / 16 * Math.PI)); ctx.translate(-CX, -H * 0.45); }
  if (Math.floor(u) % 4 === 0 && u - Math.floor(u) < 0.5) M.shake(ctx, u, Math.floor(u), cyc === 2 ? 14 : 7);
  lasers(ctx, u, t, { n: 3, alpha: cyc === 2 ? 0.55 : 0.4 });
  score(ctx, u, t, { echo: cyc === 0 ? 0 : 3 });
  if (cyc === 2 || (cyc === 3 && cu < 1)) zaag(ctx, u, t, cyc === 2 ? E.outCubic(clamp(cu / 0.6)) : 1 - cu);
  else horizon(ctx, H * 0.7, 0.3);
  ctx.restore();
  // chops: radio "Geistern" (33.6 s), the "oh" chop as a voice line (40.9 s), the storm (43.2 s)
  chopWord(ctx, u, t, 33.6, 35.8, 'radio');
  if (t > 40.8 && t < 42.6) {
    const ta = 40.86, tb = 42.2;
    voiceLine(ctx, t, ta, tb, (tt, m) => [lerp(SAFE.x + 60, SAFE.x + SAFE.w, (tt - ta) / (tb - ta)), midiY(m, H * 0.76, H * 0.86)], { echoes: 3, lw: 7 });
  }
  chopWord(ctx, u, t, 43.2, 45.6, 'storm');
  screech(ctx, u);
}

// stutter "GEI" stamps (u 158..159.5), drawn over the tape stop
function stutter(ctx, u) {
  const size = 230, f = font(size, 900, DISPLAY);
  for (let i = 0; i < 6; i++) {
    const s = 158 + i * 0.25;
    if (u < s) continue;
    const a = Math.exp(-(u - s) / 0.35);
    const x = CX + (i % 2 ? 1 : -1) * 120 * (i / 5), y = H * 0.45 + i * 18;
    ctx.save(); ctx.globalAlpha = a; fillWord(ctx, 'GEI', x, y, f, i === 5 ? C.ghost : C.white); ctx.restore();
  }
}

// S18 end card (u 160..176): GEISTER, then [ZAEVEN logo] REMIX, EMOTIONAL UPTEMPO; the ghost line fades
function sceneEnd(ctx, u, t) {
  const size = fitSize(ctx, 'GEISTER', 900, DISPLAY, SAFE.w * 0.98, 300, -0.02);
  const f = font(size, 900, DISPLAY), tr = -0.02 * size;
  const L = layout(ctx, 'GEISTER', f, tr);
  const x0 = CX - L.width / 2, y = H * 0.42;
  L.glyphs.forEach((g, j) => {                       // first glyphs are already rising on the cut (u 160)
    const k = springU(u, 159.75 + j * 0.1, SPRING.gentle);
    if (k <= 0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, y - L.asc - 30, W, L.asc + 60); ctx.clip();
    glyph(ctx, g.ch, x0 + g.cx, y + (1 - k) * (L.asc + 40), f, C.white);
    ctx.restore();
  });
  // credit row: the logo letter by letter, then REMIX
  const cap = 46, lw = LOGO.width * cap, label = 'REMIX', fl = font(38, 500, UI), trl = 0.3 * 38;
  const wl = layout(ctx, label, fl, trl).width, tot = lw + 30 + wl, xl = CX - tot / 2, yy = y + 120;
  logoWord(ctx, xl, yy - cap, cap, C.white, (i) => clamp(springU(u, 161.2 + i * 0.25, SPRING.snappy)));
  const kr = E.outCubic(prog(u, 162.8, 164));
  ctx.save(); ctx.globalAlpha = kr; text(ctx, label, xl + lw + 30, yy - 2 + (1 - kr) * 20, fl, C.white, 'left', trl); ctx.restore();
  const k2 = E.outCubic(prog(u, 164, 165.5));
  ctx.save(); ctx.globalAlpha = k2;
  text(ctx, 'EMOTIONAL UPTEMPO', CX, yy + 78 + (1 - k2) * 24, font(32, 500, UI), C.ghost, 'center', 0.3 * 32);
  ctx.restore();
  // the two lines: the ghost fades out while the song goes on
  const fade = 1 - E.inOutSine(prog(u, 166, 175));
  const dr = E.outCubic(prog(u, 160, 162.5));
  const ly0 = H * 0.6, ly1 = H * 0.76;
  ctx.save();
  ctx.fillStyle = C.white; ctx.fillRect(CX - 60 - 3, ly0, 6, (ly1 - ly0) * dr);
  const fl2 = 0.75 + 0.25 * noise1(t * 9, 71);
  for (let k = 3; k >= 1; k--) { ctx.globalAlpha = 0.18 * fade * 0.6 ** k; ctx.fillStyle = C.ghost; ctx.fillRect(CX + 60 - 3 + k * 12 * Math.sin(t + k), ly0, 6, (ly1 - ly0) * dr); }
  ctx.globalAlpha = fade * fl2; ctx.fillStyle = C.ghost; ctx.fillRect(CX + 60 - 3, ly0, 6, (ly1 - ly0) * dr);
  ctx.restore();
}

// =============================================================== the film
M.film({
  fonts: [font(100, 900, DISPLAY), font(100, 300, DISPLAY), font(100, 200, DISPLAY), font(40, 500, UI)],
  hits: HITS,
  samples: 12,
  async init() {
    const [ly, pitch] = await Promise.all([fetch('lyrics.json').then((r) => r.json()), fetch('assets/pitch.json').then((r) => r.json())]);
    LY = {}; for (const l of ly.lines) LY[l.section] = l;
    PITCH = pitch;
    KICKS = M.GRID.kicks;
    await loadLogo();
  },
  draw(ctx, u0, t0) {
    const t = visT(t0), u = t / P;
    fill(ctx, C.bg);
    const ts = prog(t0, 47.4, 48.0);                        // tape stop: sag + dim
    ctx.save();
    if (ts > 0 && u0 < 160) { ctx.translate(0, 260 * ts ** 2); ctx.globalAlpha = 1 - ts ** 1.5; }
    // room: dust + horizon breathe under everything until the end card
    if (u0 < 160) dust(ctx, t, { alpha: u < 24 ? 0.3 : 0.22, speed: u < 24 ? 22 + 60 * prog(u, 16, 24) : 26 });
    if (u < 8) sceneTitle(ctx, u, t);
    if (u >= 7.2 && u < 17.5) sceneLine(ctx, u, t);
    if (u >= 14.8 && u < 24) sceneBuild(ctx, u, t);
    if (u >= 24 && u < 32) sceneStop(ctx, u, t);
    if (u >= 31.9 && u < 40) sceneHook1(ctx, u, t);
    if (u >= 40 && u < 47) sceneVoice(ctx, u, t, 1);
    if (u >= 47 && u < 56.4) sceneHook2(ctx, u, t);
    if (u >= 56 && u < 63) sceneVoice(ctx, u, t, 2);
    if (u >= 63 && u < 72) sceneHook3(ctx, u, t);
    if (u >= 72 && u < 79) sceneVoice(ctx, u, t, 3);
    if (u >= 79 && u < 88) sceneHook4(ctx, u, t);
    if (u >= 88 && u < 96) {
      const pull = E.inCubic(prog(u, 94, 96));               // everything pulls into one point
      ctx.save(); M.zoomAbout(ctx, 1 - 0.75 * pull, CX, H * 0.47); sceneVoice(ctx, u, t, 4); ctx.restore();
    }
    if (u >= 96 && u0 < 160) {
      const open = E.outCubic(prog(u, 96, 97));
      ctx.save(); M.zoomAbout(ctx, (0.78 + 0.22 * open) * (1 + 0.01 * kickPulse(t)), CX, H * 0.47); sceneLead(ctx, u, t); ctx.restore();
    }
    ctx.restore();
    if (u0 >= 158 && u0 < 160) stutter(ctx, u0);
    if (u0 >= 160) sceneEnd(ctx, u0, t0);
  },
  post(ctx, u, t) {
    sliceGlitch(ctx, u);
    // vignette + seeded grain
    const g = ctx.createRadialGradient(W / 2, H * 0.47, H * 0.25, W / 2, H * 0.47, H * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const fr = Math.floor(t * 60);
    ctx.save(); ctx.globalAlpha = 0.05; ctx.fillStyle = '#fff';
    for (let i = 0; i < 900; i++) ctx.fillRect(hash01(fr * 977 + i, 81) * W, hash01(fr * 977 + i, 83) * H, 2, 2);
    ctx.restore();
  },
});
