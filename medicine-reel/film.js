// Medicine (Jason Remix) – TikTok preview. Pure function of time: window.seek(t) paints frame t.
// Plan: docs/shotlist.md. Shots are timed in beats (u, 125 BPM, beat 0 = bar 89 of the remix);
// lyrics on their sung times (t, lyrics.json). The protagonist is one red heart-monitor trace.
import * as M from './lib/motion.js';

const { W, H, FORMAT, E, prog, lerp, clamp, springU, springKeys, SPRING, wobble, font, layout, fitSize,
  glyph, text, fill, rrect, mulberry32, hash01, noise1, TAU } = M;

const C = { ink: '#0A0A0A', paper: '#F2F0EC', red: '#FF2D3A' };
const SERIF = 'DisplayI', UI = 'UI';
const SAFE = FORMAT.safe;                       // 9x16: x 72, y 250, w 858, h 1240
const BEAT = 0.48;
const T_DROP = 30.72, T_BREATH = 29.76, T_FADE = 58.94;
const HEAD_X = W - 170;                         // the write head of the monitor

// visual accents (no SFX: the song carries the sound; listed so render --hits / sync.py can check them)
const HITS = [
  [0, 'hook: spike at the head + "you"'],
  [32, 'snare roll starts driving the trace'],
  [62, 'the breath: flatline'],
  [64, 'DROP: flash, trace beats on every kick'],
  [72, 'stamp column'],
  [80, 'capsule splits'],
  [84, 'words ride the trace'],
  [100, 'MEDICINE column'],
  [112, 'end card'],
  [120, 'MELODIC TECHNO line'],
];

let LYR = null, EV = null;
const GRAIN = [];

// ================================================================== the trace
// scroll speed (px/s) over time; P(t) = paper position, so a point written at tau sits at
// x = HEAD_X - (P(t) - P(tau)). Tabulated once in init (deterministic, not frame state).
function speed(t) {
  const k = (a, b) => E.inOutSine(clamp((t - a) / (b - a)));
  let v = 230;
  v = lerp(v, 520, k(15.36, 29.0));
  v = lerp(v, 600, k(30.6, 30.8));
  v = lerp(v, 470, k(40.0, 40.6));
  v = lerp(v, 600, k(47.6, 48.2));
  v = lerp(v, 320, k(53.6, 54.4));
  return v;
}
const PT = { t0: -12, dt: 1 / 500, p: null };
function buildPaper() {
  const n = Math.ceil((64 - PT.t0) / PT.dt);
  PT.p = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) PT.p[i] = PT.p[i - 1] + speed(PT.t0 + (i - 0.5) * PT.dt) * PT.dt;
}
function paper(t) {
  const x = (t - PT.t0) / PT.dt, i = Math.max(0, Math.min(PT.p.length - 2, Math.floor(x)));
  return lerp(PT.p[i], PT.p[i + 1], clamp(x - i, 0, 1));
}
function paperInv(p) {
  let lo = 0, hi = PT.p.length - 1;
  if (p <= PT.p[0]) return PT.t0 + (p - PT.p[0]) / 230;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (PT.p[m] <= p) lo = m; else hi = m; }
  return PT.t0 + (lo + (p - PT.p[lo]) / (PT.p[hi] - PT.p[lo])) * PT.dt;
}

// heartbeat events [tau, amp, kind]  kind 0 = full PQRST, 1 = R spike only (snare roll)
const EVENTS = [];
function buildEvents() {
  for (let k = -8; k * 1.92 < 9.7; k++) EVENTS.push([k * 1.92, 0.55, 0]);               // a slow, tired heart
  for (const w of LYR.lines[2].words) EVENTS.push([w.t0, 0.85, 0]);                      // you, you, you …
  for (const [ts, vel] of EV.snare) EVENTS.push([ts, 0.3 + vel * 1.0, 1]);               // the roll
  EVENTS.push([LYR.lines[3].words[4].t0, 1.35, 0]);                                       // heart
  EVENTS.push([LYR.lines[4].words[4].t0, 1.1, 0]);                                        // brain
  for (const k of EV.kick) {                                                              // back alive
    const fade = k > T_FADE ? (1 - clamp((k - T_FADE) / 2.4)) ** 2 : 1;
    EVENTS.push([k, 1.0 * fade, 0]);
  }
  EVENTS.sort((a, b) => a[0] - b[0]);
}
const g = (x, s) => Math.exp(-(x * x) / (2 * s * s));
function pqrst(d) {
  return 0.10 * g(d + 0.15, 0.022) - 0.14 * g(d + 0.028, 0.009) + g(d, 0.011) - 0.3 * g(d - 0.03, 0.011) + 0.2 * g(d - 0.2, 0.038);
}
function rspike(d) { return g(d, 0.008) - 0.25 * g(d - 0.022, 0.008); }
function firstEvent(tau) {
  let lo = 0, hi = EVENTS.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (EVENTS[m][0] < tau) lo = m + 1; else hi = m; }
  return lo;
}
// chaos: the trace frays while "disintegrating" is sung, then dies in the breath
function signal(tau, t) {
  if (t >= T_BREATH && tau < T_DROP - 0.2) return 0;              // monitor wiped: flatline
  let s = 0;
  for (let i = Math.max(0, firstEvent(tau - 0.36) - 1); i < EVENTS.length && EVENTS[i][0] < tau + 0.3; i++) {
    const [e, a, k] = EVENTS[i];
    s += a * (k ? rspike(tau - e) : pqrst(tau - e));
  }
  const chaos = 0.35 * E.inQuad(clamp((tau - 28.3) / 1.4)) * (tau < T_BREATH ? 1 : 0);
  s += 0.018 * noise1(tau * 40, 7) + chaos * noise1(tau * 55, 11);
  return s;
}

// draw one trace: y0 baseline, amp px per unit, alpha, width; dt shifts the signal (stacked copies)
function trace(ctx, t, y0, { amp = 250, alpha = 1, width = 5, shift = 0, head = true, x0 = 0 } = {}) {
  const pNow = paper(t);
  const pts = [];
  for (let x = x0; x <= HEAD_X; x += 1.5) {
    const tau = paperInv(pNow - (HEAD_X - x)) - shift;
    pts.push(x, y0 - signal(tau, t) * amp);
  }
  const path = () => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); };
  const grad = (a) => {
    const gr = ctx.createLinearGradient(x0, 0, HEAD_X, 0);
    gr.addColorStop(0, `rgba(255,45,58,${0.06 * a})`); gr.addColorStop(0.55, `rgba(255,45,58,${0.45 * a})`);
    gr.addColorStop(1, `rgba(255,45,58,${a})`);
    return gr;
  };
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  path(); ctx.strokeStyle = grad(alpha * 0.10); ctx.lineWidth = width * 5; ctx.stroke();      // phosphor bloom
  path(); ctx.strokeStyle = grad(alpha * 0.28); ctx.lineWidth = width * 2.2; ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  path(); ctx.strokeStyle = grad(alpha); ctx.lineWidth = width; ctx.stroke();
  if (head) {
    const hy = pts[pts.length - 1];
    const rg = ctx.createRadialGradient(HEAD_X, hy, 0, HEAD_X, hy, 34);
    rg.addColorStop(0, `rgba(255,120,128,${0.55 * alpha})`); rg.addColorStop(1, 'rgba(255,45,58,0)');
    ctx.fillStyle = rg; ctx.fillRect(HEAD_X - 34, hy - 34, 68, 68);
    ctx.beginPath(); ctx.arc(HEAD_X, hy, width * 1.35, 0, TAU); ctx.fillStyle = `rgba(255,236,236,${alpha})`; ctx.fill();
  }
  ctx.restore();
  return pts[pts.length - 1];
}

function monitorGrid(ctx, a) {
  if (a <= 0) return;
  ctx.save();
  for (let x = 0; x <= W; x += 54) {
    ctx.fillStyle = `rgba(255,45,58,${(x % 270 === 0 ? 0.07 : 0.035) * a})`; ctx.fillRect(x, 0, 1.5, H);
  }
  for (let y = 0; y <= H; y += 54) {
    ctx.fillStyle = `rgba(255,45,58,${(y % 270 === 0 ? 0.07 : 0.035) * a})`; ctx.fillRect(0, y, W, 1.5);
  }
  ctx.restore();
}

// ================================================================== type helpers
const on = (t, t0) => t >= t0 - 0.04;
// the word being sung: from its start until the next word starts (or the line ends)
function current(words, i, t, end) {
  const t1 = i + 1 < words.length ? words[i + 1].t0 : end;
  return t >= words[i].t0 - 0.04 && t < t1 - 0.04;
}
// glyphs rising out of a baseline mask; k is a spring 0..~1.05
function riseGlyphs(ctx, L, x0, base, f, color, u, u0, size, stagger = 0.03, cfg = SPRING.gentle) {
  ctx.save();
  ctx.beginPath(); ctx.rect(-W, -H, 3 * W, base + size * 0.32 + H); ctx.clip();
  L.glyphs.forEach((gl, j) => {
    const k = springU(u, u0 + j * stagger, cfg);
    if (k <= 0.001) return;
    glyph(ctx, gl.ch, x0 + gl.cx, base + (1 - k) * size * 1.05, f, color);
  });
  ctx.restore();
}
// a line laid out once, words revealed on their times, current word red
function lineWords(ctx, words, f, track = 0) {
  const key = words.map((w) => w.w).join(' ');
  const L = layout(ctx, key, f, track);
  let c = 0;
  return { L, spans: words.map((w) => { const a = c; c += [...w.w].length + 1; return [a, a + [...w.w].length]; }) };
}
const U_ = (t) => t / BEAT;

// ================================================================== shots
// S1–S2  (u 0–17): "you" hook, "when you / met me", "when I / met you" — style A, serif word reveals
const A_ROWS = [[['when', 'you'], ['met', 'me']], [['when', 'I'], ['met', 'you']]];
const A_CACHE = [];
function styleA(ctx, li) {
  if (A_CACHE[li]) return A_CACHE[li];
  const rows = A_ROWS[li], strs = rows.map((r) => r.join(' '));
  const size = Math.min(220, ...strs.map((x) => fitSize(ctx, x, 400, SERIF, SAFE.w * 0.86, 220)));
  const f = font(size, 400, SERIF);
  const words = [];
  rows.forEach((r, ri) => {
    const L = layout(ctx, strs[ri], f, 0);
    const x0 = SAFE.x + 24 + ri * size * 0.75, base = H * 0.27 + ri * size * 1.0;
    let c = 0;
    r.forEach((w) => { const n = [...w].length; const gl = L.glyphs.slice(c, c + n); words.push({ glyphs: gl, x0, base, cx: x0 + (gl[0].x + gl[n - 1].x + gl[n - 1].adv) / 2 }); c += n + 1; });
  });
  return (A_CACHE[li] = { size, f, words });
}
function lyricsA(ctx, u, t) {
  if (t < 1.6) {                         // hook: the "you" already sounding on frame 0
    const size = 360, f = font(size, 400, SERIF);
    const L = layout(ctx, 'you', f, 0);
    const lift = E.inCubic(prog(t, 0.95, 1.5));
    ctx.save(); ctx.globalAlpha = 1 - lift * 0.6;
    L.glyphs.forEach((gl) => glyph(ctx, gl.ch, W / 2 - L.width / 2 + gl.cx, H * 0.40 - lift * H * 0.5, f, C.red));
    ctx.restore();
  }
  [0, 1].forEach((li) => {
    const line = LYR.lines[li], A = styleA(ctx, li);
    let dy = 0, alpha = 1;
    if (li === 0) {                      // leaves upward when the next line starts
      const k = springU(u, U_(line.t1 - 0.1), SPRING.gentle);
      dy = -k * A.size * 2.6; alpha = 1 - clamp(k);
    }
    line.words.forEach((w, i) => {
      if (!on(t, w.t0)) return;
      const red = current(line.words, i, t, line.t1);
      const P = A.words[i];
      if (li === 1 && i === 3) { if (t >= 8.3) return; }          // handed to the stamp scene
      const out = li === 1 ? E.inCubic(prog(t, 8.3, 9.0)) : 0;
      if (out >= 1 || alpha <= 0) return;
      ctx.save(); ctx.globalAlpha = alpha * (1 - out);
      if (li === 1 && i === 1) {         // the held "I" grows with the note
        const s = 1 + 0.18 * E.inOutSine(prog(t, 5.5, 6.7)), gl = P.glyphs[0];
        const k = springU(u, U_(w.t0 - 0.04), SPRING.gentle);
        glyph(ctx, gl.ch, P.x0 + gl.cx, P.base + (1 - k) * A.size + dy - out * 260, A.f, red ? C.red : C.paper, s, s);
      } else {
        riseGlyphs(ctx, { glyphs: P.glyphs }, P.x0, P.base + dy - out * 260, A.f, red ? C.red : C.paper, u, U_(w.t0 - 0.04), A.size);
      }
      ctx.restore();
    });
  });
}
function shotBreakdown(ctx, u, t) {
  const yT = H * 0.60;
  const cam = Math.exp(Math.log(1.08) * E.inOutSine(prog(u, 10, 17)));
  ctx.save(); M.zoomAbout(ctx, cam, HEAD_X - 120, yT);
  monitorGrid(ctx, 0.8);
  trace(ctx, t, yT, { amp: 230 });
  ctx.restore();
}

// S3–S4 (u 17–46): "you" stamps with delay echoes, then the build: riser sine, snare-driven trace
const SLOTS = [[0.30, 0.25, 200, -0.05], [0.64, 0.36, 230, 0.04], [0.35, 0.47, 270, -0.03], [0.63, 0.65, 300, 0.05], [0.44, 0.755, 330, -0.02]];
function youWord(ctx, x, base, size, rot, color, alpha, outline = false) {
  const f = font(size, 400, SERIF);
  const L = layout(ctx, 'you', f, 0);
  ctx.save(); ctx.translate(x, base); ctx.rotate(rot); ctx.globalAlpha = alpha;
  ctx.font = f; ctx.textAlign = 'left';
  if (outline) { ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.strokeText('you', -L.width / 2, 0); }
  else { ctx.fillStyle = color; ctx.fillText('you', -L.width / 2, 0); }
  ctx.restore();
}
function shotYou(ctx, u, t) {
  const yT = H * 0.53;
  const push = Math.exp(Math.log(1.22) * E.inOutSine(prog(u, 36, 46)));
  ctx.save(); M.zoomAbout(ctx, push, HEAD_X - 60, yT);
  monitorGrid(ctx, 0.8);
  // the riser: a thin white sine climbing in pitch, folding into the trace at the end
  if (u >= 36) {
    const p = prog(u, 36, 45.6), cyc = 1.5 * (26 / 1.5) ** p, A = 18 + 130 * E.inQuad(p) * (1 - E.inExpo(prog(u, 45, 46)));
    ctx.save(); ctx.beginPath();
    for (let x = 0; x <= HEAD_X; x += 2) {
      const y = yT - 300 * (1 - E.inOutSine(prog(u, 44, 46))) + A * Math.sin(TAU * cyc * x / W - t * 9);
      x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.strokeStyle = `rgba(242,240,236,${0.65 * prog(u, 36, 38)})`; ctx.lineWidth = 2.2; ctx.stroke(); ctx.restore();
  }
  trace(ctx, t, yT, { amp: 240 });
  ctx.restore();

  const words = LYR.lines[2].words;
  const drift = E.inCubic(prog(u, 37, 42)) * H * 0.95;
  // the last "you" of the line before glides into slot 0 (match), then the real stamps take over
  if (t < words[0].t0 + 0.5) {
    const k = springU(u, U_(8.3), SPRING.gentle), A = styleA(ctx, 1), P = A.words[3];
    const size = lerp(A.size, SLOTS[0][2], k), x = lerp(P.cx, W * SLOTS[0][0], k), b = lerp(P.base, H * SLOTS[0][1], k);
    youWord(ctx, x, b, size, SLOTS[0][3] * k, C.paper, lerp(1, 0.5, k));
  }
  words.forEach((w, i) => {
    if (!on(t, w.t0)) return;
    const [sx, sy, size, rot] = SLOTS[i];
    const k = springU(u, U_(w.t0 - 0.04), SPRING.snappy);
    const sc = 1.3 - 0.3 * clamp(k);
    const age = words.filter((v) => on(t, v.t0)).length - 1 - i;
    const cur = current(words, i, t, 17.9);
    const alpha = cur ? 1 : [1, 0.55, 0.38, 0.28, 0.22][Math.min(age, 4)];
    const x = W * sx, base = H * sy - drift;
    // delay echoes: outlined copies a dotted eighth apart, drifting off like the throws in the mix
    for (let e = 1; e <= 2; e++) {
      const te = w.t0 + e * 0.36;
      if (t < te) continue;
      const ke = E.outCubic(prog(t, te, te + 0.5));
      youWord(ctx, x + e * 26 * ke, base + e * 18 * ke, size * sc, rot, C.paper, (0.32 / e) * (1 - prog(t, te + 1.2, te + 3.2)), true);
    }
    youWord(ctx, x, base, size * sc, rot, cur ? C.red : C.paper, alpha);
  });
  bpmReadout(ctx, u, t, yT);
}

// diegetic heart-rate readout next to the write head (from the build on)
function bpmReadout(ctx, u, t, yT, alpha = 1) {
  if (u < 40 || u >= 72) return;
  let bpm;
  if (t < 15.36) bpm = 31;
  else if (t < T_BREATH) {
    const n = EV.snare.filter(([ts]) => ts <= t && ts > t - 1.0).length;   // hits in the last second
    bpm = Math.round(clamp(n * 60 / 4 + 31, 31, 240));
  } else if (t < T_DROP) bpm = 0;
  else bpm = 125;
  const k = springU(u, 40, SPRING.gentle) * alpha * (1 - prog(u, 70, 72));
  const blink = t >= T_BREATH && t < T_DROP ? (Math.floor((t - T_BREATH) / 0.24) % 2 ? 0.25 : 1) : 1;
  const x = SAFE.x + SAFE.w, y = yT + 170;
  ctx.save(); ctx.globalAlpha = clamp(k) * blink; ctx.textAlign = 'right';
  ctx.font = font(92, 600, UI); ctx.fillStyle = C.red; ctx.fillText(String(bpm), x, y);
  ctx.font = font(26, 600, UI); ctx.letterSpacing = '6px'; ctx.fillStyle = 'rgba(242,240,236,0.7)';
  ctx.fillText('BPM', x - 4, y + 40); ctx.letterSpacing = '0px';
  ctx.restore();
}

// S5–S8 (u 46–64): karaoke lines in caps, then "disintegrating" shatters, then the breath
function karaoke(ctx, u, t, line, rows, key, base0, enterU, exitU) {
  const size = Math.min(...rows.map((r) => fitSize(ctx, r, 600, UI, SAFE.w * 0.98, 130, 0.02)));
  const f = font(size, 600, UI), track = 0.02 * size;
  const kIn = springU(u, enterU, SPRING.gentle), kOut = exitU != null ? springU(u, exitU, SPRING.gentle) : 0;
  const lift = (1 - kIn) * 160 + kOut * size * 2.6;
  const alpha = clamp(kIn) * (1 - 0.75 * clamp(kOut)) * (1 - prog(u, exitU != null ? exitU + 1.4 : 999, exitU != null ? exitU + 2 : 1000));
  let wi = 0;
  rows.forEach((r, ri) => {
    const L = layout(ctx, r, f, track);
    const base = base0 + ri * size * 1.08 + lift;
    const x0 = W / 2 - L.width / 2;
    let c = 0;
    r.split(' ').forEach((word) => {
      const n = [...word].length, w = line.words[wi];
      const sung = on(t, w.t0);
      const col = sung ? (word.replace(/[^A-Z]/g, '') === key ? C.red : C.paper) : 'rgba(242,240,236,0.4)';
      ctx.save(); ctx.globalAlpha = alpha;
      L.glyphs.slice(c, c + n).forEach((gl) => {
        const pop = sung ? 1 + 0.06 * wobble(t - w.t0, 3, 7) : 1;
        glyph(ctx, gl.ch, x0 + gl.cx, base, f, col, pop, pop);
      });
      ctx.restore();
      c += n + 1; wi++;
    });
  });
}
const SHARDS = [];
function buildShards(ctx) {
  const word = 'disintegrating';
  const size = fitSize(ctx, word, 400, SERIF, SAFE.w * 0.96, 175);
  const f = font(size, 400, SERIF);
  const L = layout(ctx, word, f, 0);
  const r = mulberry32(4242);
  const snares = EV.snare.map(([ts]) => ts).filter((ts) => ts > 28.95 && ts < T_BREATH);
  L.glyphs.forEach((gl, gi) => {
    const w = Math.max(gl.adv, size * 0.25) * 1.7, top = -size * 0.98, bot = size * 0.36, xc = gl.cx + gl.adv * 0.08;
    const nx = 2, ny = 3;
    const px = (i, j) => [xc - w / 2 + (i / nx) * w + (i % nx ? (r() - 0.5) * w * 0.3 : 0), top + (j / ny) * (bot - top) + (j % ny ? (r() - 0.5) * size * 0.12 : 0)];
    const grid = [];
    for (let i = 0; i <= nx; i++) { grid.push([]); for (let j = 0; j <= ny; j++) grid[i].push(px(i, j)); }
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1];
      for (const tri of (r() < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]])) {
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        // later letters and later hits break more; a few shards hold until the drop blows them away
        const pick = Math.min(snares.length - 1, Math.floor((0.25 + 0.75 * r() ** 0.7) * snares.length * (0.55 + 0.45 * gi / L.glyphs.length)));
        SHARDS.push({ tri, cx, cy, ch: gl.ch, gx: gl.cx, rel: r() < 0.35 ? 99 : snares[pick],
          vx: (r() - 0.5) * 170, vy: -40 - r() * 130, spin: (r() - 0.5) * 1.8, red: r() < 0.18 });
      }
    }
  });
  SHARDS.meta = { size, f, width: L.width };
}
function shotBuildDrop(ctx, u, t) {
  const yT = u < 64 ? H * 0.62 : H * 0.5;
  // camera: jitter while it frays
  const jit = t > 28.4 && t < T_BREATH ? 9 * E.inQuad(prog(t, 28.4, T_BREATH)) : 0;
  ctx.save(); ctx.translate(jit * noise1(t * 31, 2), jit * noise1(t * 29, 5));
  // drop: kick zoom pulse
  if (u >= 64) { const ph = u - Math.floor(u); M.zoomAbout(ctx, 1 + 0.028 * Math.exp(-ph * 6), W / 2, H / 2); }
  monitorGrid(ctx, u >= 62 && u < 64 ? 0.25 : 0.8);
  if (u < 64) trace(ctx, t, yT, { amp: u < 62 ? 240 : 0, alpha: u < 62 ? 1 : 0.85 });
  else {
    const sep = (1 - E.inCubic(prog(u, 70, 72))), out = E.inCubic(prog(u, 70, 72)) * H * 0.4;
    trace(ctx, t, yT - 250 * sep - out, { amp: 150, alpha: 0.45, width: 3.2, shift: 0.12, head: false });
    trace(ctx, t, yT + 250 * sep + out, { amp: 150, alpha: 0.45, width: 3.2, shift: 0.24, head: false });
    trace(ctx, t, yT, { amp: 260 });
  }
  ctx.restore();

  if (u < 57.5) {
    const l3 = LYR.lines[3], l4 = LYR.lines[4];
    if (u < 54) karaoke(ctx, u, t, l3, ['YOU’VE GOT A', 'WARM HEART,'], 'HEART', H * 0.27, U_(l3.t0) - 0.6, U_(l4.t0) - 0.2);
    if (u > 51) karaoke(ctx, u, t, l4, ['YOU’VE GOT A', 'BEAUTIFUL BRAIN'], 'BRAIN', H * 0.27, U_(l4.t0) - 0.2, U_(27.3) - 0.3);
  }
  // "but it's" + "disintegrating" shattering on the 32nd snares, frozen in the breath, blown out at the drop
  const l5 = LYR.lines[5];
  if (t >= l5.t0 - 0.3 && t < T_DROP + 1.2) {
    const smallF = font(72, 600, UI);
    const inK = springU(u, U_(l5.t0 - 0.3), SPRING.gentle);
    const outA = 1 - prog(t, T_BREATH - 0.2, T_BREATH + 0.1);
    ctx.save(); ctx.globalAlpha = clamp(inK) * outA; ctx.letterSpacing = '9px';
    ['BUT', 'IT’S'].forEach((w, i) => {
      if (!on(t, l5.words[i].t0)) return;
      ctx.font = smallF; ctx.fillStyle = C.paper; ctx.textAlign = 'left';
      ctx.fillText(w, SAFE.x + 10 + i * 215, H * 0.30);
    });
    ctx.letterSpacing = '0px'; ctx.restore();

    const w0 = l5.words[2].t0;
    if (on(t, w0)) {
      const { size, f, width } = SHARDS.meta;
      const x0 = W / 2 - width / 2, base = H * 0.43;
      const k = springU(u, U_(w0 - 0.04), SPRING.gentle);
      const te = Math.min(t, T_BREATH);                         // frozen in the breath
      const blow = E.outExpo(prog(t, T_DROP, T_DROP + 0.6));
      const cxw = x0 + width / 2, cyw = base - size * 0.3;
      for (const s of SHARDS) {
        const dt = Math.max(0, te - s.rel);
        const dx = s.vx * (1 - Math.exp(-dt * 2.2)) / 2.2 + (x0 + s.cx - cxw) * blow * 3.2 + s.vx * blow * 3;
        const dy = s.vy * (1 - Math.exp(-dt * 2.2)) / 2.2 + 40 * dt * dt + (base + s.cy - cyw) * blow * 5 + s.vy * blow * 2 - (1 - k) * size;
        const rot = s.spin * (1 - Math.exp(-dt * 2));
        ctx.save();
        ctx.translate(x0 + s.cx + dx, base + s.cy + dy); ctx.rotate(rot); ctx.translate(-(x0 + s.cx), -(base + s.cy));
        ctx.beginPath(); s.tri.forEach(([px, py], i) => (i ? ctx.lineTo(x0 + px, base + py) : ctx.moveTo(x0 + px, base + py))); ctx.closePath();
        ctx.clip();
        const red = s.red && dt > 0;
        glyph(ctx, s.ch, x0 + s.gx, base, f, red ? C.red : C.paper);
        ctx.restore();
      }
    }
  }
  // the drop: one red flash, gone in a fifth of a second (the new picture is under it from frame 1)
  if (t >= T_DROP && t < T_DROP + 0.3) {
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(255,45,58,${0.6 * Math.exp(-(t - T_DROP) * 14)})`; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  bpmReadout(ctx, u, t, yT);
}

// S10 (u 72–84): stamped column, MEDICINE in a capsule that splits on beat 80
function capsule(ctx, cx, cy, w, h, half, drawP, fillRed) {
  // half: -1 left, 1 right, 0 both; drawP: 0..1 outline reveal
  ctx.save();
  rrect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  if (fillRed) { ctx.fillStyle = C.red; ctx.fill(); }
  const per = 2 * (w - h) + Math.PI * h;
  ctx.setLineDash([per * drawP, per]); ctx.lineWidth = 7; ctx.strokeStyle = C.paper; ctx.stroke();
  ctx.restore();
}
function shotStamp(ctx, u, t) {
  const yT = H * 0.72;
  const ph = u - Math.floor(u);
  ctx.save(); M.zoomAbout(ctx, 1 + 0.022 * Math.exp(-ph * 6), W / 2, H / 2);
  monitorGrid(ctx, 0.6);
  trace(ctx, t, yT, { amp: 200 });
  ctx.restore();
  bpmReadout(ctx, u, t, yT, 0.8);

  const l = LYR.lines[6];
  const out = E.inCubic(prog(u, 82.5, 84));
  const small = font(118, 400, SERIF);
  ['from', 'all', 'the'].forEach((w, i) => {
    if (!on(t, l.words[i].t0)) return;
    const k = springU(u, U_(l.words[i].t0 - 0.04), SPRING.snappy);
    const sc = 1.25 - 0.25 * clamp(k);
    const cur = current(l.words, i, t, l.t1);
    ctx.save(); ctx.globalAlpha = 1 - out;
    ctx.translate(SAFE.x + 20, H * (0.24 + i * 0.075) - out * 500); ctx.scale(sc, sc);
    ctx.font = small; ctx.textAlign = 'left'; ctx.fillStyle = cur ? C.red : C.paper; ctx.fillText(w, 0, 0);
    ctx.restore();
  });
  const wm = l.words[3];
  if (on(t, wm.t0)) {
    const size = fitSize(ctx, 'MEDICINE', 600, UI, SAFE.w * 0.74, 170, 0.04);
    const f = font(size, 600, UI), track = 0.04 * size;
    const L = layout(ctx, 'MEDICINE', f, track);
    const cy = H * 0.50, cw = L.width + size * 0.9, ch = size * 1.45;
    const k = springU(u, U_(wm.t0 - 0.04), SPRING.snappy);
    const sc = 1.35 - 0.35 * clamp(k);
    const split = springU(u, 80, SPRING.gentle);                 // the pill opens on the downbeat
    const fly = E.inExpo(prog(u, 82.6, 84));
    const halves = [-1, 1];
    for (const hs of halves) {
      const gap = split * 70 + fly * W * 0.9;
      const rot = split * 0.10 * hs;
      ctx.save();
      ctx.translate(W / 2 + hs * gap, cy + hs * split * 26); ctx.rotate(rot); ctx.scale(sc, sc); ctx.translate(-W / 2, -cy);
      ctx.beginPath(); ctx.rect(hs < 0 ? 0 : W / 2, 0, W / 2, H); ctx.clip();
      capsule(ctx, W / 2, cy, cw, ch, hs, E.outCubic(prog(t, wm.t0, wm.t0 + 0.7)), hs < 0 && split > 0.02);
      const x0 = W / 2 - L.width / 2;
      L.glyphs.forEach((gl) => glyph(ctx, gl.ch, x0 + gl.cx, cy + size * 0.36, f, hs < 0 && split > 0.02 ? C.ink : C.red));
      ctx.restore();
    }
  }
}

// S11 (u 84–100): the words ride the trace, dutch angle
function shotRide(ctx, u, t) {
  const yT = H * 0.58;
  const tilt = 0.105 * (springU(u, 84, SPRING.gentle) - springU(u, 98.6, SPRING.gentle));
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-tilt); ctx.scale(1.12, 1.12); ctx.translate(-W / 2, -H / 2);
  monitorGrid(ctx, 0.7);
  trace(ctx, t, yT, { amp: 230 });
  const l = LYR.lines[7];
  const pNow = paper(t);
  l.words.forEach((w, i) => {
    if (!on(t, w.t0)) return;
    const big = i === 3;
    const size = big ? 200 : 160;
    const f = font(size, 400, SERIF);
    const L = layout(ctx, w.w, f, 0);
    const x = HEAD_X - 20 - (pNow - paper(w.t0)) - L.width / 2;
    const k = springU(u, U_(w.t0 - 0.04), SPRING.bouncy);
    const base = yT - 300 - (big ? 190 : 0) + (1 - clamp(k)) * 150;
    const cur = current(l.words, i, t, l.t1 + 1.2);
    ctx.save(); ctx.globalAlpha = clamp(k * 1.4);
    L.glyphs.forEach((gl) => glyph(ctx, gl.ch, x + gl.cx - L.width / 2, base, f, cur ? C.red : C.paper, k, k));
    ctx.restore();
  });
  ctx.restore();
  bpmReadout(ctx, u, t, yT, 0.8);
}

// S12 (u 100–112): MEDICINE as a full-height column, one letter per beat, red on the sung word
const COLX = 0.67;
function colCell(i) { const top = SAFE.y + 40, h = (SAFE.h - 60) / 8; return [W * COLX, top + h * (i + 0.82), h]; }
function shotColumn(ctx, u, t) {
  const yT = H * 0.5;
  const ph = u - Math.floor(u);
  ctx.save(); M.zoomAbout(ctx, 1 + 0.02 * Math.exp(-ph * 6), W / 2, H / 2);
  monitorGrid(ctx, 0.5);
  trace(ctx, t, yT, { amp: 210, alpha: 0.55 });
  ctx.restore();
  const l = LYR.lines[8];
  const sung = on(t, l.words[3].t0);
  const pulse = 1 + 0.05 * Math.exp(-ph * 5) * (u >= 100 ? 1 : 0);
  [...'MEDICINE'].forEach((ch, i) => {
    const uu = 100 + i * 1.3;
    if (u < uu - 0.05) return;
    const [x, y, h] = colCell(i);
    const k = springU(u, uu - 0.05, SPRING.snappy);
    const f = font(h * 0.86, 600, UI);
    const sc = (1.4 - 0.4 * clamp(k)) * pulse;
    glyph(ctx, ch, x, y, f, sung ? C.red : C.paper, sc, sc);
  });
  ['from', 'all', 'the'].forEach((w, i) => {
    if (!on(t, l.words[i].t0)) return;
    const k = springU(u, U_(l.words[i].t0 - 0.04), SPRING.gentle);
    const f = font(122, 400, SERIF);
    const cur = current(l.words, i, t, l.words[3].t0);
    const out = E.inCubic(prog(u, 110.8 + i * 0.12, 111.9 + i * 0.12));
    ctx.save(); ctx.globalAlpha = clamp(k) * (1 - out);
    ctx.font = f; ctx.fillStyle = cur ? C.red : C.paper; ctx.textAlign = 'left';
    ctx.fillText(w, SAFE.x + 6 - (1 - clamp(k)) * 120 - out * 500, H * (0.25 + i * 0.07));
    ctx.restore();
  });
  bpmReadout(ctx, u, t, yT, 0.55);
}

// S13 (u 112–128): end card; the column letters fly into the title
function shotEnd(ctx, u, t) {
  const yT = H * 0.60;
  monitorGrid(ctx, 0.35);
  trace(ctx, t, yT, { amp: 170, alpha: 0.9 });
  const title = 'Medicine';
  const tsize = fitSize(ctx, title, 400, SERIF, SAFE.w * 0.86, 280);
  const tf = font(tsize, 400, SERIF);
  const TL = layout(ctx, title, tf, 0);
  const tx0 = W / 2 - TL.width / 2, tbase = H * 0.47;
  [...'MEDICINE'].forEach((ch, i) => {
    const k = springU(u, 112 + i * 0.07, SPRING.gentle);
    const [cx, cy, h] = colCell(i);
    const gx = tx0 + TL.glyphs[i].cx;
    const x = lerp(cx, gx, k), y = lerp(cy, tbase, k);
    const m = clamp((k - 0.55) / 0.45);
    if (m < 1) { ctx.save(); ctx.globalAlpha = 1 - m; glyph(ctx, ch, x, y, font(lerp(h * 0.86, tsize * 0.7, k), 600, UI), C.red, 1, 1); ctx.restore(); }
    if (m > 0) { ctx.save(); ctx.globalAlpha = m; glyph(ctx, TL.glyphs[i].ch, x, y, tf, C.paper); ctx.restore(); }
  });
  const credit = 'DAUGHTER — JASON REMIX';
  const cf = font(52, 600, UI), ctr = 0.2 * 52;
  const CL = layout(ctx, credit, cf, ctr);
  const ck = springU(u, 113.5, SPRING.gentle);
  ctx.save(); ctx.globalAlpha = clamp(ck);
  riseGlyphs(ctx, CL, W / 2 - CL.width / 2, H * 0.31, cf, C.paper, u, 113.5, 52, 0.02);
  ctx.restore();
  if (VERSION() === 'youtube') { youtubeCTA(ctx, u, t); return; }
  const sub = 'MELODIC TECHNO · 125 BPM';
  const sf = font(42, 600, UI);
  const SL = layout(ctx, sub, sf, 0.2 * 42);
  riseGlyphs(ctx, SL, W / 2 - SL.width / 2, H * 0.70, sf, 'rgba(242,240,236,0.8)', u, 120, 42, 0.02);
}

// ================================================================== version "youtube" (medicine-reel-youtube/)
// Same film; film.json "version": "youtube" adds the announcement on frame 0 and the CTA end card.
const VERSION = () => (M.CFG && M.CFG.version) || 'teaser';
const CX = SAFE.x + SAFE.w / 2;                // centre of the safe area (keeps clear of TikTok's right-hand buttons)
// a generic play mark (circle + triangle), drawn, not a platform logo
function playMark(ctx, cx, cy, r, k, color = C.red) {
  if (k <= 0.001) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.lineWidth = r * 0.14; ctx.strokeStyle = color; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-r * 0.32, -r * 0.45); ctx.lineTo(r * 0.5, 0); ctx.lineTo(-r * 0.32, r * 0.45); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
  ctx.restore();
}
// frame 0: "DAS MUSIKVIDEO IST ONLINE / JETZT AUF YOUTUBE" under the trace, gone before the build
function youtubeBanner(ctx, u, t) {
  if (t > 7.2) return;
  const out = E.inCubic(prog(t, 6.2, 7.0));
  const l1 = 'DAS MUSIKVIDEO IST ONLINE', l2 = 'JETZT AUF YOUTUBE';
  const s1 = Math.min(66, fitSize(ctx, l1, 600, UI, SAFE.w * 0.98, 66, 0.08)), f1 = font(s1, 600, UI), L1 = layout(ctx, l1, f1, 0.08 * s1);
  const s2 = Math.min(90, fitSize(ctx, l2, 600, UI, SAFE.w * 0.8, 90, 0.04)), f2 = font(s2, 600, UI), L2 = layout(ctx, l2, f2, 0.04 * s2);
  const r = s2 * 0.62, gap = r * 0.9, w2 = 2 * r + gap + L2.width;
  const y1 = H * 0.695, y2 = y1 + s2 * 1.35;
  ctx.save(); ctx.globalAlpha = 1 - out; ctx.translate(0, out * 120);
  // already on screen at frame 0 (the hook), settling in a touch
  const k1 = 0.94 + 0.06 * E.outCubic(prog(t, 0, 0.5)), k2 = springU(u, -0.6, SPRING.snappy);
  L1.glyphs.forEach((gl) => glyph(ctx, gl.ch, CX - L1.width / 2 + gl.cx, y1, f1, C.paper, k1, k1));
  const x2 = CX - w2 / 2;
  playMark(ctx, x2 + r, y2 - s2 * 0.36, r, k2);
  riseGlyphs(ctx, L2, x2 + 2 * r + gap, y2, f2, C.red, u, -0.6, s2, 0.02, SPRING.snappy);
  ctx.restore();
}
function youtubeCTA(ctx, u, t) {
  const l1 = 'DAS MUSIKVIDEO', l2 = 'JETZT AUF YOUTUBE', l3 = 'LINK IN BIO';
  const f1 = font(56, 600, UI), L1 = layout(ctx, l1, f1, 0.16 * 56);
  const s2 = Math.min(90, fitSize(ctx, l2, 600, UI, SAFE.w * 0.8, 90, 0.04)), f2 = font(s2, 600, UI), L2 = layout(ctx, l2, f2, 0.04 * s2);
  const f3 = font(48, 600, UI), L3 = layout(ctx, l3, f3, 0.26 * 48);
  riseGlyphs(ctx, L1, CX - L1.width / 2, H * 0.675, f1, 'rgba(242,240,236,0.85)', u, 114, 56, 0.02);
  const r = s2 * 0.62, gap = r * 0.9, w2 = 2 * r + gap + L2.width, x2 = CX - w2 / 2, y2 = H * 0.722;
  playMark(ctx, x2 + r, y2 - s2 * 0.36, r, springU(u, 114.6, SPRING.bouncy));
  riseGlyphs(ctx, L2, x2 + 2 * r + gap, y2, f2, C.red, u, 114.6, s2, 0.02, SPRING.snappy);
  // "link in bio" nudges on every bar so the eye goes there
  const nudge = u >= 116 ? 1 + 0.06 * Math.max(0, wobble(((u - 116) % 4) * 0.48, 2.6, 6)) : 1;
  ctx.save(); ctx.globalAlpha = clamp(springU(u, 116, SPRING.gentle));
  L3.glyphs.forEach((gl) => glyph(ctx, gl.ch, CX + (gl.cx - L3.width / 2) * nudge, H * 0.768, f3, C.paper, nudge, nudge));
  ctx.restore();
}

// ================================================================== film
function vignette(ctx, a) {
  const gr = ctx.createRadialGradient(W / 2, H * 0.48, W * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.6);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${a})`);
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
}

M.film({
  fonts: [font(100, 400, SERIF), font(40, 600, UI), font(40, 500, UI)],
  hits: HITS,
  // sub-frame blur: more samples where things move fast (the drop, stamps, flights)
  samples: (t) => (t > 30.5 && t < 31.6) || (t > 53.6 && t < 55) ? 10 : 6,
  async init(ctx) {
    // absolute paths: medicine-reel-youtube/ runs this same file from its own page
    [LYR, EV] = await Promise.all([fetch('/medicine-reel/lyrics.json').then((r) => r.json()), fetch('/medicine-reel/assets/music_events.json').then((r) => r.json())]);
    buildPaper();
    buildEvents();
    await document.fonts.load(font(100, 400, SERIF));
    buildShards(ctx);
    for (let n = 0; n < 4; n++) {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const gx = c.getContext('2d'), im = gx.createImageData(256, 256), r = mulberry32(911 + n * 7);
      for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (r() + r() + r() - 1.5) * 120; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      gx.putImageData(im, 0, 0); GRAIN.push(c);
    }
  },
  draw(ctx, u, t) {
    fill(ctx, C.ink);
    if (u < 17) shotBreakdown(ctx, u, t);
    else if (u < 46) shotYou(ctx, u, t);
    else if (u < 72) shotBuildDrop(ctx, u, t);
    else if (u < 84) shotStamp(ctx, u, t);
    else if (u < 100) shotRide(ctx, u, t);
    else if (u < 112) shotColumn(ctx, u, t);
    else shotEnd(ctx, u, t);
    if (u < 19) lyricsA(ctx, u, t);
    if (VERSION() === 'youtube') youtubeBanner(ctx, u, t);
    vignette(ctx, 0.55);
  },
  post(ctx, u, t) {
    const fi = Math.floor(t * 24);
    const pat = ctx.createPattern(GRAIN[fi % GRAIN.length], 'repeat');
    const ox = Math.floor(hash01(fi, 3) * 256), oy = Math.floor(hash01(fi, 5) * 256);
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.13;
    ctx.translate(-ox, -oy); ctx.fillStyle = pat; ctx.fillRect(0, 0, W + 256, H + 256); ctx.restore();
  },
});
