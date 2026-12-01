// Medicine (Jason Remix) – the full music video, 16:9. Pure function of time: window.seek(t) paints frame t.
// Plan: docs/shotlist.md. Shots in beats (u, 125 BPM, beat 0 = bar 1 at 0.0 s); lyrics on their sung times
// (t, lyrics.json). The heart-monitor trace reads the real arrangement (assets/music_events.json).
// Story: flatline -> resuscitation ("start again") -> life -> disintegration -> the breath -> life -> flatline.
import * as M from './lib/motion.js';

const { W, H, FORMAT, E, prog, lerp, clamp, springU, springKeys, SPRING, wobble, font, layout, fitSize,
  glyph, fill, rrect, mulberry32, hash01, noise1, TAU } = M;

const C = { ink: '#0A0A0A', paper: '#F2F0EC', red: '#FF2D3A' };
const SERIF = 'DisplayI', UI = 'UI';
const SAFE = FORMAT.safe;                         // 16x9: x 96, y 60, w 1728, h 960
const BEAT = 0.48, BAR = 1.92, PV = 168.96;       // PV: where the TikTok preview starts (bar 89)
const HEAD_X = W - 300;
const GAPS = [[198.72, 199.68], [290.88, 291.84]];          // the breaths before drop 1 and drop 2
const KICK_ON = [[30.72, 138.24], [199.68, 261.12], [284.16, 368.64]];
const SLOW = [[138.24, 184.32], [261.12, 276.48]];          // kick out: the slow heart
const ROLLS = [[184.32, 198.72], [276.48, 290.88]];

const HITS = [
  [0, 'flatline'], [49.8, 'pick it up: first compression'], [64, 'resuscitation: first heartbeat'], [96, 'white pleth curve'],
  [128, 'verse monitor'], [200, 'capsules'], [244, 'canon of three traces'], [256, 'medicine calls'],
  [288, 'impact: breakdown'], [352, 'preview section'], [416, 'DROP 1 flash'], [480, 'lead melody visible'],
  [544, 'break 2'], [592, 'stutter capsules'], [608, 'DROP 2: monitor wall'], [672, 'wall merges'],
  [704, 'outro'], [768, 'kick stops: the heart slows'], [788, 'end card'],
];

let LYR = null, EV = null;
const GRAIN = [];
const inR = (t, rs) => rs.some(([a, b]) => t >= a && t < b);
const U_ = (t) => t / BEAT;

// ================================================================== lyrics access
// a line with this id whose start is nearest to tNear (each clip recurs; ids repeat)
function ln(id, tNear) {
  let best = null, d = 1e9;
  for (const l of LYR.lines) if (l.id === id && Math.abs(l.t0 - tNear) < d) { d = Math.abs(l.t0 - tNear); best = l; }
  return best;
}
const on = (t, t0) => t >= t0 - 0.04;
function current(words, i, t, end) {
  const t1 = i + 1 < words.length ? words[i + 1].t0 : end;
  return t >= words[i].t0 - 0.04 && t < t1 - 0.04;
}

// ================================================================== the trace engine
function speed(t) {
  const k = (a, b) => E.inOutSine(clamp((t - a) / (b - a)));
  let v = 260;
  v = lerp(v, 420, k(30.72, 61.44));
  v = lerp(v, 500, k(61.0, 62.0));
  v = lerp(v, 580, k(122.5, 123.5));
  v = lerp(v, 300, k(137.8, 139.0));
  v = lerp(v, 680, k(184.32, 197.96));
  v = lerp(v, 780, k(199.56, 199.76));
  v = lerp(v, 610, k(208.96, 209.56));
  v = lerp(v, 780, k(216.56, 217.16));
  v = lerp(v, 680, k(229.9, 230.9));
  v = lerp(v, 300, k(260.6, 261.6));
  v = lerp(v, 650, k(276.48, 290.0));
  v = lerp(v, 780, k(291.7, 291.95));
  v = lerp(v, 600, k(337.4, 338.4));
  v = lerp(v, 260, k(368.6, 380.0));
  return v;
}
const PT = { t0: -12, dt: 1 / 400, p: null };
function buildPaper() {
  const n = Math.ceil((400 - PT.t0) / PT.dt);
  PT.p = new Float64Array(n + 1);
  for (let i = 1; i <= n; i++) PT.p[i] = PT.p[i - 1] + speed(PT.t0 + (i - 0.5) * PT.dt) * PT.dt;
}
function paper(t) {
  const x = (t - PT.t0) / PT.dt, i = Math.max(0, Math.min(PT.p.length - 2, Math.floor(x)));
  return lerp(PT.p[i], PT.p[i + 1], clamp(x - i, 0, 1));
}
function paperInv(p) {
  if (p <= PT.p[0]) return PT.t0 + (p - PT.p[0]) / 260;
  let lo = 0, hi = PT.p.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (PT.p[m] <= p) lo = m; else hi = m; }
  return PT.t0 + (lo + (p - PT.p[lo]) / (PT.p[hi] - PT.p[lo])) * PT.dt;
}

// events [tau, amp, kind]: 0 PQRST, 1 R-spike (snare), 2 wide compression bump (CPR)
const EVENTS = [];
function buildEvents() {
  const push = (t, a, k = 0) => EVENTS.push([t, a, k]);
  for (const [ts, st] of EV.intro_onsets) if (ts > 0.3 && ts < 30.4) push(ts, 0.05 + 0.1 * st, 1); // guitar + piano: a faint pulse
  for (const id of ['A1', 'A2']) for (const w of ln(id, 25).words) push(w.t0, 0.42, 2);   // "pick it up": compressions
  EV.kick_soft.forEach((k) => {
    const a = k < 100 ? lerp(0.22, 0.9, clamp((k - 30.72) / 15.36)) : 0.62;
    push(k, a);
  });
  for (const k of EV.kick) push(k, 1.0);
  for (const [a, b] of SLOW) for (let t = a; t < b - 0.1; t += BAR) push(t, 0.55);
  for (const t0 of [179.36, 317.6]) for (const w of ln('I', t0).words) if (t0 < 200) push(w.t0, 0.85);
  for (const [ts, vel] of EV.snare) push(ts, 0.3 + vel, 1);
  for (const tn of [83.8, 191.32]) { push(ln('D1', tn).words[4].t0, 1.35); push(ln('D2', tn + 2.7).words[4].t0, 1.1); }
  // after the last kick the heart slows down and stops
  let t = 368.64, gapS = 0.6, a = 0.9;
  while (t < 383 && a > 0.08) { t += gapS; push(t, a); gapS *= 1.22; a *= 0.86; }
  push(384.0, 0.28);
  EVENTS.sort((x, y) => x[0] - y[0]);
}
const g = (x, s) => Math.exp(-(x * x) / (2 * s * s));
function pqrst(d) { return 0.10 * g(d + 0.15, 0.022) - 0.14 * g(d + 0.028, 0.009) + g(d, 0.011) - 0.3 * g(d - 0.03, 0.011) + 0.2 * g(d - 0.2, 0.038); }
function rspike(d) { return g(d, 0.008) - 0.25 * g(d - 0.022, 0.008); }
function bumpCPR(d) { return g(d - 0.06, 0.07) - 0.25 * g(d - 0.22, 0.06); }
function firstEvent(tau) {
  let lo = 0, hi = EVENTS.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (EVENTS[m][0] < tau) lo = m + 1; else hi = m; }
  return lo;
}
const CHAOS = [[88.9, 90.3, 0.13], [197.26, 198.72, 0.35], [365.4, 367.4, 0.09]];
function signal(tau, t) {
  for (const [g0, g1] of GAPS) if (t >= g0 && tau < g1 - 0.2 && tau > g0 - 40) return 0;   // monitor wiped
  let s = 0;
  for (let i = Math.max(0, firstEvent(tau - 0.4) - 1); i < EVENTS.length && EVENTS[i][0] < tau + 0.35; i++) {
    const [e, a, k] = EVENTS[i];
    s += a * (k === 0 ? pqrst(tau - e) : k === 1 ? rspike(tau - e) : bumpCPR(tau - e));
  }
  let chaos = 0;
  for (const [a, b, amp] of CHAOS) if (tau > a - 0.5 && tau < b) chaos += amp * E.inQuad(clamp((tau - a) / (b - a)));
  const riser = tau > 23 && tau < 30.72 ? 0.06 * E.inQuad((tau - 23) / 7.72) : 0;
  return s + 0.016 * noise1(tau * 40, 7) + (chaos + riser) * noise1(tau * 55, 11);
}

// white second curve: the arp as a pleth wave (amplitude follows the arp's automation), or the lead melody
function arpAmp(tau) {
  if (tau < 46.08) return 0;
  if (tau < 138.24) return lerp(0.25, 0.85, clamp((tau - 46.08) / 76.8)) * (1 - clamp((tau - 137.5) / 0.7));
  if (tau < 168.96) return 0;
  if (tau < 360.96) return 0.85 * clamp((tau - 168.96) / 15.36);
  return 0.85 * (1 - clamp((tau - 360.96) / 7.68));
}
function pleth(tau) {
  const ph = ((tau / BEAT) % 1 + 1) % 1;
  return (ph < 0.18 ? E.inOutSine(ph / 0.18) : Math.exp(-(ph - 0.18) * 4.2)) + 0.12 * g(ph - 0.45, 0.05);
}
const LEADMEL = [];
function buildLead() {
  // lead pattern over 8-bar cycles in bars 104-136 and 152-176 (cycle 168-176 an octave up)
  const P = [[0, 1.5, 72], [1.5, 0.5, 75], [2, 1.5, 82], [3.5, 0.5, 84], [4, 3.5, 79], [8, 1.5, 82], [9.5, 0.5, 79], [10, 2, 75], [12, 1.5, 82], [13.5, 0.5, 84], [14, 2, 79],
    [16, 1.5, 82], [17.5, 0.5, 79], [18, 2, 75], [20, 1.5, 82], [21.5, 0.5, 84], [22, 2, 82], [24, 1.5, 82], [25.5, 0.5, 79], [26, 1.5, 75], [27.5, 0.5, 79], [28, 4, 77]];
  for (const [a, b] of [[104, 136], [152, 176]]) for (let cyc = a; cyc < b; cyc += 8) {
    const up = cyc === 168 ? 12 : 0;
    for (const [bt, d, m] of P) { const t0 = (cyc + bt / 4) * BAR; if (!inR(t0, GAPS)) LEADMEL.push([t0, t0 + d * BEAT * 0.95, m + up]); }
  }
}
function melody(tau) {
  let lo = 0, hi = LEADMEL.length;                        // last note that has started
  while (lo < hi) { const m = (lo + hi) >> 1; if (LEADMEL[m][0] <= tau) lo = m + 1; else hi = m; }
  const i = lo - 1, n = LEADMEL[i];
  if (!n || tau > n[1] + 0.45) return null;
  const pv = LEADMEL[i - 1];
  if (pv && n[0] - pv[1] < 0.3) return pv[2] + (n[2] - pv[2]) * E.inOutSine(clamp((tau - n[0]) / 0.06));
  return n[2];
}

// one trace in a box: [x0, head] horizontally, baseline y0; scale shrinks the paper (monitor wall cells)
function trace(ctx, t, y0, { amp = 220, alpha = 1, width = 5, shift = 0, head = true, x0 = 0, hx = HEAD_X, scale = 1, step = 1.6,
  white = false, fn = null } = {}) {
  const pNow = paper(t);
  const pts = [];
  for (let x = x0; x <= hx; x += step) {
    const tau = paperInv(pNow - (hx - x) / scale) - shift;
    pts.push(x, y0 - (fn ? fn(tau, t) : signal(tau, t)) * amp);
  }
  const path = () => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); };
  const rgb = white ? '242,240,236' : '255,45,58';
  const grad = (a) => {
    const gr = ctx.createLinearGradient(x0, 0, hx, 0);
    gr.addColorStop(0, `rgba(${rgb},${0.05 * a})`); gr.addColorStop(0.55, `rgba(${rgb},${0.42 * a})`); gr.addColorStop(1, `rgba(${rgb},${a})`);
    return gr;
  };
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  path(); ctx.strokeStyle = grad(alpha * (white ? 0.06 : 0.10)); ctx.lineWidth = width * 5; ctx.stroke();
  path(); ctx.strokeStyle = grad(alpha * (white ? 0.16 : 0.28)); ctx.lineWidth = width * 2.2; ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  path(); ctx.strokeStyle = grad(alpha); ctx.lineWidth = width; ctx.stroke();
  if (head) {
    const hy = pts[pts.length - 1], r = 30 * Math.sqrt(scale);
    const rg = ctx.createRadialGradient(hx, hy, 0, hx, hy, r);
    rg.addColorStop(0, `rgba(255,${white ? 250 : 120},${white ? 245 : 128},${0.55 * alpha})`); rg.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = rg; ctx.fillRect(hx - r, hy - r, 2 * r, 2 * r);
    ctx.beginPath(); ctx.arc(hx, hy, width * 1.35, 0, TAU); ctx.fillStyle = `rgba(255,236,236,${alpha})`; ctx.fill();
  }
  ctx.restore();
  return pts[pts.length - 1];
}
const plethFn = (tau) => arpAmp(tau) * pleth(tau);
const melFn = (tau) => { const m = melody(tau); return m == null ? 0 : (m - 72) / 12; };

function monitorGrid(ctx, a, x0 = 0, y0 = 0, w = W, h = H, step = 54) {
  if (a <= 0) return;
  ctx.save();
  for (let x = 0; x <= w; x += step) { ctx.fillStyle = `rgba(255,45,58,${(Math.round(x / step) % 5 === 0 ? 0.07 : 0.035) * a})`; ctx.fillRect(x0 + x, y0, 1.5, h); }
  for (let y = 0; y <= h; y += step) { ctx.fillStyle = `rgba(255,45,58,${(Math.round(y / step) % 5 === 0 ? 0.07 : 0.035) * a})`; ctx.fillRect(x0, y0 + y, w, 1.5); }
  ctx.restore();
}
function clapFlash(t) {
  let a = 0;
  for (const c of EV.clap) { if (c > t) break; if (t - c < 0.3) a = Math.max(a, Math.exp(-(t - c) * 12)); }
  return a;
}

// heart-rate readout to the right of the write head
function bpmValue(t) {
  if (inR(t, GAPS)) return 0;
  if (t < 30.72) return 0;
  if (t < 46.08) return Math.round(125 * E.outCubic(prog(t, 30.72, 46.08)));
  if (inR(t, ROLLS)) {
    const n = EV.snare.filter(([ts]) => ts <= t && ts > t - 1.0).length;
    return Math.round(clamp(n * 15 + 31, 31, 240));
  }
  if (inR(t, SLOW)) return 31;
  if (t >= 368.64) {
    const i = firstEvent(t) - 1;
    if (i < 1 || t - EVENTS[i][0] > 3.2 || t > 384.5) return 0;
    return Math.round(60 / (EVENTS[i][0] - EVENTS[i - 1][0]));
  }
  return 125;
}
function bpmReadout(ctx, t, yT, alpha = 1) {
  if (alpha <= 0) return;
  const bpm = bpmValue(t);
  const flat = bpm === 0;
  const blink = flat ? (Math.floor(t / 0.48) % 2 ? 0.3 : 1) : 1;
  const x = SAFE.x + SAFE.w, y = yT + 34;
  ctx.save(); ctx.globalAlpha = alpha * blink; ctx.textAlign = 'right';
  ctx.font = font(96, 600, UI); ctx.fillStyle = C.red; ctx.fillText(String(bpm), x, y);
  ctx.font = font(26, 600, UI); ctx.letterSpacing = '6px'; ctx.fillStyle = 'rgba(242,240,236,0.7)';
  ctx.fillText('BPM', x - 4, y + 40); ctx.letterSpacing = '0px';
  ctx.restore();
}

// ================================================================== type styles
function riseGlyphs(ctx, glyphs, x0, base, f, color, u, u0, size, stagger = 0.03, cfg = SPRING.gentle) {
  ctx.save();
  ctx.beginPath(); ctx.rect(-W, -H, 3 * W, base + size * 0.32 + H); ctx.clip();
  glyphs.forEach((gl, j) => {
    const k = springU(u, u0 + j * stagger, cfg);
    if (k <= 0.001) return;
    glyph(ctx, gl.ch, x0 + gl.cx, base + (1 - k) * size * 1.05, f, color);
  });
  ctx.restore();
}
// rows of words (style A/B): rows = [['when','you'],['met','me']]; words revealed on their times
const ROWCACHE = new Map();
function rowLayout(ctx, rows, size, x, y, indent = 0, lead = 1.0) {
  const key = JSON.stringify([rows, size, x, y, indent, lead]);
  if (ROWCACHE.has(key)) return ROWCACHE.get(key);
  const f = font(size, 400, SERIF), words = [];
  rows.forEach((r, ri) => {
    const str = r.join(' '), L = layout(ctx, str, f, 0);
    const x0 = x + ri * indent, base = y + ri * size * lead;
    let c = 0;
    r.forEach((w) => { const n = [...w].length; words.push({ glyphs: L.glyphs.slice(c, c + n), x0, base }); c += n + 1; });
  });
  const R = { f, size, words };
  ROWCACHE.set(key, R);
  return R;
}
function serifRows(ctx, u, t, line, rows, size, x, y, { indent = 0, exitT = null, exitDy = -260, alpha = 1, keyRed = null, lead = 1.0 } = {}) {
  if (!line) return;
  const R = rowLayout(ctx, rows, size, x, y, indent, lead);
  const end = exitT ?? line.t1;
  const out = E.inCubic(prog(t, end, end + 0.7));
  if (out >= 1) return;
  line.words.forEach((w, i) => {
    if (!on(t, w.t0) || !R.words[i]) return;
    const P = R.words[i];
    const red = current(line.words, i, t, line.t1) || (keyRed && w.w.replace(/[^a-z]/gi, '').toLowerCase() === keyRed);
    ctx.save(); ctx.globalAlpha = alpha * (1 - out);
    riseGlyphs(ctx, P.glyphs, P.x0, P.base + out * exitDy, R.f, red ? C.red : C.paper, u, U_(w.t0 - 0.04), R.size);
    ctx.restore();
  });
}
// style C: karaoke caps, unsung words visible at 40 %, key word red
function karaoke(ctx, u, t, line, rows, key, cx, base0, enterU, exitU, maxSize = 120, maxW = SAFE.w * 0.7) {
  if (!line) return;
  const size = Math.min(...rows.map((r) => fitSize(ctx, r, 600, UI, maxW, maxSize, 0.02)));
  const f = font(size, 600, UI), track = 0.02 * size;
  const kIn = springU(u, enterU, SPRING.gentle), kOut = exitU != null ? springU(u, exitU, SPRING.gentle) : 0;
  const lift = (1 - kIn) * 140 + kOut * size * 2.6;
  const alpha = clamp(kIn) * (1 - 0.75 * clamp(kOut)) * (exitU != null ? 1 - prog(u, exitU + 1.4, exitU + 2) : 1);
  if (alpha <= 0) return;
  let wi = 0;
  rows.forEach((r, ri) => {
    const L = layout(ctx, r, f, track);
    const base = base0 + ri * size * 1.08 + lift;
    const x0 = cx - L.width / 2;
    let c = 0;
    r.split(' ').forEach((word) => {
      const n = [...word].length, w = line.words[wi];
      const sung = w && on(t, w.t0);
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
// style E: one huge word at a time, centred; the previous word lifts away
function bigWords(ctx, u, t, line, y, size = 230) {
  if (!line) return;
  line.words.forEach((w, i) => {
    const tNext = i + 1 < line.words.length ? line.words[i + 1].t0 : line.t1;
    if (t < w.t0 - 0.04 || t > tNext + 0.16) return;
    const f = font(size, 400, SERIF);
    const L = layout(ctx, w.w, f, 0);
    const k = springU(u, U_(w.t0 - 0.04), SPRING.gentle);
    const out = E.inCubic(prog(t, tNext - 0.06, tNext + 0.14));
    const cur = t < tNext - 0.04;
    ctx.save(); ctx.globalAlpha = (1 - out) * clamp(k * 1.5);
    const s = 0.92 + 0.08 * k + out * 0.06;
    L.glyphs.forEach((gl) => glyph(ctx, gl.ch, W / 2 - L.width / 2 * s + gl.cx * s, y - out * 220 + (1 - k) * 70, f, cur ? C.red : C.paper, s, s));
    ctx.restore();
  });
}
// a pill capsule (outline reveal, optional red fill)
function capsule(ctx, cx, cy, w, h, drawP, fillRed, lw = 7) {
  ctx.save();
  rrect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  if (fillRed) { ctx.fillStyle = C.red; ctx.fill(); }
  const per = 2 * (w - h) + Math.PI * h;
  ctx.setLineDash([per * drawP, per]); ctx.lineWidth = lw; ctx.strokeStyle = C.paper; ctx.stroke();
  ctx.restore();
}
function medicinePill(ctx, cx, cy, size, drawP, alpha = 1, sc = 1, filled = false) {
  const f = font(size, 600, UI), L = layout(ctx, 'MEDICINE', f, 0.04 * size);
  const cw = L.width + size * 0.9, ch = size * 1.45;
  ctx.save(); ctx.globalAlpha = alpha; ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
  capsule(ctx, cx, cy, cw, ch, drawP, filled, Math.max(3, size * 0.045));
  L.glyphs.forEach((gl) => glyph(ctx, gl.ch, cx - L.width / 2 + gl.cx, cy + size * 0.36, f, filled ? C.ink : C.red));
  ctx.restore();
  return cw;
}
// a "medicine" call: the pill stamps, echo pills fly back into the room on the delay (dotted eighths)
function callPill(ctx, u, t, tc, cx, cy, size = 120) {
  if (t < tc - 0.05 || t > tc + 3.2) return;
  for (let e = 4; e >= 1; e--) {
    const te = tc + e * 0.36;
    if (t < te) continue;
    const k = E.outCubic(prog(t, te, te + 0.5));
    const s = 1 - e * 0.15 * k;
    medicinePill(ctx, cx + e * 150 * k, cy - e * 62 * k, size, 1, (0.4 / e) * (1 - prog(t, te + 0.8, te + 2.4)), s);
  }
  const k = springU(u, U_(tc - 0.05), SPRING.snappy);
  medicinePill(ctx, cx, cy, size, E.outCubic(prog(t, tc, tc + 0.5)), 1 - prog(t, tc + 2.4, tc + 3.2), 1.3 - 0.3 * clamp(k));
}

// ================================================================== chapters
const camZoom = (ctx, s, x, y) => M.zoomAbout(ctx, s, x, y);
const kickPulse = (u, a = 0.022) => 1 + a * Math.exp(-(u - Math.floor(u)) * 6);

// 1–2  intro: flatline, credit, "pick it up / pick it all up / and start again" (CPR bumps)
function chIntro(ctx, u, t) {
  const yT = H * 0.68;
  const z = Math.exp(Math.log(1.14) * E.inOutSine(prog(u, 0, 40))) * (1 - 0.14 * springU(u, 61.5, SPRING.gentle) / 1.14);
  ctx.save(); camZoom(ctx, z, HEAD_X, yT);
  monitorGrid(ctx, 0.7);
  trace(ctx, t, yT, { amp: 230 });
  ctx.restore();
  bpmReadout(ctx, t, yT, 1);
  // opening title over the flatline: rises in, lifts out before the first line is sung
  const out = E.inCubic(prog(u, 33, 37));
  if (out < 1) {
    const tf = font(200, 400, SERIF), TL = layout(ctx, 'Medicine', tf, 0);
    const cf = font(34, 600, UI), CL = layout(ctx, 'DAUGHTER — JASON REMIX', cf, 0.24 * 34);
    ctx.save(); ctx.globalAlpha = 1 - out; ctx.translate(0, -out * 160);
    riseGlyphs(ctx, CL.glyphs, W / 2 - CL.width / 2, H * 0.25, cf, 'rgba(242,240,236,0.85)', u, 6, 34, 0.015);
    riseGlyphs(ctx, TL.glyphs, W / 2 - TL.width / 2, H * 0.47, tf, C.paper, u, 8, 200, 0.06);
    ctx.restore();
  }
  const rows = [['pick', 'it', 'up'], ['pick', 'it', 'all', 'up'], ['and', 'start', 'again']];
  ['A1', 'A2', 'A3'].forEach((id, i) => serifRows(ctx, u, t, ln(id, 25), [rows[i]], 140, SAFE.x + 60 + i * 110, H * 0.22 + i * 140 * 1.02, { exitT: 30.2 }));
}

// 3–4  resuscitation: the filtered kick comes through, BPM counts up; the white pleth joins
function chKickIn(ctx, u, t) {
  const yT = H * 0.58;
  const [fx, fy, z] = springKeys(u, [[64, [HEAD_X, yT, 1]], [102, [HEAD_X, yT, 1]], [104, [HEAD_X, yT, 1.75]], [110, [HEAD_X, yT, 1.0]],
    [114, [W * 0.28, yT, 1.4]], [119, [W * 0.55, yT + 110, 1.18]], [124, [W / 2, H / 2, 1]]], SPRING.gentle);
  ctx.save(); camZoom(ctx, z, fx, fy);
  monitorGrid(ctx, 0.75);
  if (u >= 96) trace(ctx, t, yT + 220, { amp: 120, fn: plethFn, white: true, width: 3, alpha: 0.85 * prog(u, 96, 100) });
  trace(ctx, t, yT, { amp: 240 });
  ctx.restore();
  // the first heartbeat blooms from the write head (not a full-frame flash)
  if (t >= 30.72 && t < 32) {
    const a = Math.exp(-(t - 30.72) * 3.5), r = 900 * (0.4 + 0.6 * E.outCubic(prog(t, 30.72, 31.4)));
    const hy = yT;
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const rg = ctx.createRadialGradient(HEAD_X, hy, 0, HEAD_X, hy, r);
    rg.addColorStop(0, `rgba(255,90,100,${0.55 * a})`); rg.addColorStop(1, 'rgba(255,45,58,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
  bpmReadout(ctx, t - 0, yT, 1);
  serifRows(ctx, u, t, ln('B1', 37.7), [['you’ve', 'got', 'a', 'second', 'chance,'], ['you', 'could', 'go', 'home']], 128, SAFE.x + 40, H * 0.25, { indent: 150, exitT: 42.2 });
  serifRows(ctx, u, t, ln('B2', 42.3), [['escape', 'it', 'all,'], ['it’s', 'just', 'irrelevant']], 128, SAFE.x + 40, H * 0.25, { indent: 150, exitT: 47.6 });
}

// 5–8  verse: two-row serif, karaoke caps, the capsule motif, the canon of three traces
function chVerse(ctx, u, t) {
  const yT = H * 0.56;
  const [px, py, z] = springKeys(u, [[128, [0, 0, 1]], [160, [-50, 18, 1.05]], [192, [30, -10, 1.02]], [224, [-20, 0, 1.06]], [244, [0, 0, 1]]], SPRING.gentle);
  const flash = u >= 160 ? clapFlash(t) : 0;
  // verse downbeat: cut to a close-up of both curves, then pull out (log zoom) over two bars
  const open = Math.exp(Math.log(1.7) * (1 - E.inOutCubic(prog(u, 128, 136))));
  ctx.save(); camZoom(ctx, open, W * 0.62, yT + 120); camZoom(ctx, z * (u >= 244 ? kickPulse(u) : 1), W / 2, H / 2); ctx.translate(px, py);
  monitorGrid(ctx, 0.7 + 1.4 * flash);
  if (u < 244) {
    trace(ctx, t, yT + 230, { amp: 120, fn: plethFn, white: true, width: 3, alpha: 0.85 });
    trace(ctx, t, yT, { amp: 220 });
  } else {
    const sep = E.inOutCubic(prog(u, 244, 246));
    trace(ctx, t, yT - 230 * sep, { amp: 150, alpha: 0.5 + 0.2 * sep, width: 3.4, shift: 0.16, head: sep > 0.5 });
    trace(ctx, t, yT + 230 * sep, { amp: 150, alpha: 0.5 + 0.2 * sep, width: 3.4, shift: 0.32, head: sep > 0.5, fn: sep < 0.5 ? plethFn : null, white: sep < 0.5 });
    trace(ctx, t, yT, { amp: 220 });
  }
  ctx.restore();
  bpmReadout(ctx, t, yT, 1);

  serifRows(ctx, u, t, ln('C1', 69.1), [['you', 'could', 'still', 'be'], ['what', 'you', 'want', 'to']], 136, SAFE.x + 40, H * 0.25, { indent: 170, exitT: 73.3 });
  serifRows(ctx, u, t, ln('C2', 73.4), [['what', 'you', 'said', 'you', 'were'], ['when', 'I', 'met', 'you']], 136, SAFE.x + 40, H * 0.25, { indent: 170, exitT: 80.0 });
  if (u > 172 && u < 200) {
    const d1 = ln('D1', 83.8), d2 = ln('D2', 86.5), d3 = ln('D3', 88.7);
    karaoke(ctx, u, t, d1, ['YOU’VE GOT A WARM HEART,'], 'HEART', W / 2, H * 0.24, U_(d1.t0) - 0.6, U_(d2.t0) - 0.2, 110, SAFE.w * 0.8);
    karaoke(ctx, u, t, d2, ['YOU’VE GOT A BEAUTIFUL BRAIN'], 'BRAIN', W / 2, H * 0.24, U_(d2.t0) - 0.2, U_(d3.t0) - 0.2, 110, SAFE.w * 0.8);
    // "but it's disintegrating": the last word frays for a moment (a hint of the breakdown)
    if (t > d3.t0 - 0.3 && t < 92.2) {
      const f = font(110, 600, UI), str = 'BUT IT’S DISINTEGRATING', L = layout(ctx, str, f, 2.2);
      const kIn = springU(u, U_(d3.t0) - 0.2, SPRING.gentle), out = E.inCubic(prog(t, 91.2, 92.2));
      const x0 = W / 2 - L.width / 2;
      L.glyphs.forEach((gl, j) => {
        const wi = j < 4 ? 0 : j < 9 ? 1 : 2;
        if (!on(t, d3.words[wi].t0)) return;
        const fray = wi === 2 ? 22 * E.inQuad(prog(t, 89.2, 90.4)) * (1 - prog(t, 90.4, 91.2)) : 0;
        ctx.save(); ctx.globalAlpha = clamp(kIn) * (1 - out);
        glyph(ctx, gl.ch, x0 + gl.cx + fray * noise1(t * 30 + j, 3), H * 0.24 + (1 - kIn) * 140 + fray * noise1(t * 27 + j, 9) - out * 200, f, wi === 2 ? C.red : C.paper);
        ctx.restore();
      });
    }
  }
  // three times "from all the medicine": the capsules arrive one by one and stay
  const slots = [W * 0.24, W * 0.5, W * 0.76];
  [96.5, 103.2, 111.1].forEach((tn, i) => {
    const l = ln('E', tn);
    if (t < l.t0 - 0.3 || u > 250) return;
    const wm = l.words[3];
    ['from', 'all', 'the'].forEach((w, j) => {
      if (!on(t, l.words[j].t0) || t > l.t1 + 0.6) return;
      const k = springU(u, U_(l.words[j].t0 - 0.04), SPRING.snappy);
      const cur = current(l.words, j, t, l.t1);
      ctx.save(); ctx.globalAlpha = clamp(k) * (1 - prog(t, l.t1, l.t1 + 0.6));
      ctx.font = font(118, 400, SERIF); ctx.textAlign = 'left'; ctx.fillStyle = cur ? C.red : C.paper;
      ctx.fillText(w, SAFE.x + 40 + j * 250, H * 0.2); ctx.restore();
    });
    if (!on(t, wm.t0)) return;
    const k = springU(u, U_(wm.t0 - 0.05), SPRING.snappy);
    const roll = E.inCubic(prog(u, 244 + i * 0.4, 248 + i * 0.4));
    const bounce = 14 * Math.max(0, wobble((u % 4) * BEAT, 2.4, 6));
    const dim = i < 2 && t > [103.2, 111.1][i] ? 0.5 : 1;
    ctx.save(); ctx.translate(roll * W * 0.9, 0); ctx.rotate(roll * 0.4);
    medicinePill(ctx, slots[i], H * 0.38 - bounce, 82, E.outCubic(prog(t, wm.t0, wm.t0 + 0.6)), dim, 1.3 - 0.3 * clamp(k), i === 2 && t > wm.t0 + 0.6);
    ctx.restore();
  });
}

// 9  peak: four "medicine" calls with echo pills
function chPeak(ctx, u, t) {
  const yT = H * 0.66;
  const tilt = 0.05 * springU(u, 256, SPRING.gentle);
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-tilt); camZoom(ctx, 1.06 * kickPulse(u, 0.03), 0, 0); ctx.translate(-W / 2, -H / 2);
  monitorGrid(ctx, 0.7 + 1.2 * clapFlash(t));
  trace(ctx, t, yT + 210, { amp: 110, fn: plethFn, white: true, width: 3, alpha: 0.8 });
  trace(ctx, t, yT, { amp: 220 });
  ctx.restore();
  bpmReadout(ctx, t, yT, 1);
  [123.97, 127.81, 131.65, 135.49].forEach((tc, i) => callPill(ctx, u, t, tc, W * (0.36 + 0.1 * (i % 2)), H * 0.33, 120));
}

// 10–11  breakdown I: one line in the dark, huge single words, the choir as a breathing glow
function chBreak1(ctx, u, t) {
  const yT = H * 0.66;
  const z = Math.exp(Math.log(1.16) * (1 - E.inOutSine(prog(u, 288, 352))));
  // impact on beat 288: the room drops away
  ctx.save(); camZoom(ctx, z, HEAD_X - 200, yT);
  monitorGrid(ctx, 0.45 * prog(u, 288, 300));
  const choir = prog(u, 322, 332) * (0.6 + 0.4 * Math.sin(TAU * t / (2 * BAR)));
  if (choir > 0) {
    const rg = ctx.createRadialGradient(W * 0.5, yT - 160, 0, W * 0.5, yT - 160, 700);
    rg.addColorStop(0, `rgba(242,240,236,${0.06 * choir})`); rg.addColorStop(1, 'rgba(242,240,236,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  }
  trace(ctx, t, yT, { amp: 230 });
  ctx.restore();
  bpmReadout(ctx, t, yT, 0.85);
  for (const id of ['G1', 'G2', 'H1', 'H2', 'H3']) bigWords(ctx, u, t, ln(id, 155), H * 0.42, 220);
}

// 12–13  the TikTok section, recomposed for 16:9 (preview time tp = t - PV, preview beats up = u - 352)
const SLOTS = [[0.20, 0.30, 170, -0.05], [0.44, 0.40, 200, 0.04], [0.68, 0.28, 220, -0.03], [0.32, 0.62, 250, 0.05], [0.62, 0.66, 280, -0.02]];
function youWord(ctx, x, base, size, rot, color, alpha, outline = false) {
  const f = font(size, 400, SERIF), L = layout(ctx, 'you', f, 0);
  ctx.save(); ctx.translate(x, base); ctx.rotate(rot); ctx.globalAlpha = alpha; ctx.font = f; ctx.textAlign = 'left';
  if (outline) { ctx.lineWidth = 3; ctx.strokeStyle = color; ctx.strokeText('you', -L.width / 2, 0); }
  else { ctx.fillStyle = color; ctx.fillText('you', -L.width / 2, 0); }
  ctx.restore();
}
function pvBreakdown(ctx, u, t, up, tp) {
  const yT = H * 0.66;
  const cam = Math.exp(Math.log(1.08) * E.inOutSine(prog(up, 10, 17)));
  ctx.save(); camZoom(ctx, cam, HEAD_X - 160, yT);
  monitorGrid(ctx, 0.6);
  trace(ctx, t, yT, { amp: 230 });
  ctx.restore();
  bpmReadout(ctx, t, yT, 0.85);
  if (tp < 1.6) {                                   // the "you" still sounding (same huge word as before)
    const f = font(220, 400, SERIF), L = layout(ctx, 'you', f, 0), lift = E.inCubic(prog(tp, 0.95, 1.5));
    ctx.save(); ctx.globalAlpha = 1 - lift * 0.7;
    L.glyphs.forEach((gl) => glyph(ctx, gl.ch, W / 2 - L.width / 2 + gl.cx, H * 0.42 - lift * 300, f, C.red));
    ctx.restore();
  }
}
function pvLyricsA(ctx, u, t, up, tp) {
  const h4 = ln('H4', 170.4), h5 = ln('H5', 173.9);
  serifRows(ctx, u, t, h4, [['when', 'you'], ['met', 'me']], 170, SAFE.x + 60, H * 0.27, { indent: 130, exitT: h5.t0 - 0.1, exitDy: -460 });
  // line 2 keeps "you" for the hand-over to the stamps
  if (!h5) return;
  const R = rowLayout(ctx, [['when', 'I'], ['met', 'you']], 170, SAFE.x + 60, H * 0.27, 130, 1.0);
  h5.words.forEach((w, i) => {
    if (!on(t, w.t0)) return;
    if (i === 3 && tp >= 8.3) return;
    const out = E.inCubic(prog(tp, 8.3, 9.0));
    if (i < 3 && out >= 1) return;
    const red = current(h5.words, i, t, h5.t1), P = R.words[i];
    ctx.save(); ctx.globalAlpha = i < 3 ? 1 - out : 1;
    if (i === 1) {
      const s = 1 + 0.18 * E.inOutSine(prog(tp, 5.5, 6.7)), gl = P.glyphs[0], k = springU(u, U_(w.t0 - 0.04), SPRING.gentle);
      glyph(ctx, gl.ch, P.x0 + gl.cx, P.base + (1 - k) * 170 - out * 260, R.f, red ? C.red : C.paper, s, s);
    } else riseGlyphs(ctx, P.glyphs, P.x0, P.base - (i < 3 ? out * 260 : 0), R.f, red ? C.red : C.paper, u, U_(w.t0 - 0.04), 170);
    ctx.restore();
  });
}
function pvYou(ctx, u, t, up, tp) {
  const yT = H * 0.62;
  const push = Math.exp(Math.log(1.2) * E.inOutSine(prog(up, 36, 46)));
  ctx.save(); camZoom(ctx, push, HEAD_X - 80, yT);
  monitorGrid(ctx, 0.7);
  if (up >= 36) {
    const p = prog(up, 36, 45.6), cyc = 2 * (34 / 2) ** p, A = 18 + 120 * E.inQuad(p) * (1 - E.inExpo(prog(up, 45, 46)));
    ctx.save(); ctx.beginPath();
    for (let x = 0; x <= HEAD_X; x += 2) {
      const y = yT - 260 * (1 - E.inOutSine(prog(up, 44, 46))) + A * Math.sin(TAU * cyc * x / W - tp * 9);
      x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.strokeStyle = `rgba(242,240,236,${0.65 * prog(up, 36, 38)})`; ctx.lineWidth = 2.2; ctx.stroke(); ctx.restore();
  }
  trace(ctx, t, yT, { amp: 230 });
  ctx.restore();
  bpmReadout(ctx, t, yT, prog(up, 38, 40));
  const words = ln('I', 179.4).words, drift = E.inCubic(prog(up, 37, 42)) * H * 0.95;
  if (t < words[0].t0 + 0.5) {
    const R = rowLayout(ctx, [['when', 'I'], ['met', 'you']], 170, SAFE.x + 60, H * 0.27, 130, 1.0), P = R.words[3];
    const k = springU(u, U_(PV + 8.3), SPRING.gentle);
    const gx = P.x0 + (P.glyphs[0].x + P.glyphs[2].x + P.glyphs[2].adv) / 2;
    youWord(ctx, lerp(gx, W * SLOTS[0][0], k), lerp(P.base, H * SLOTS[0][1], k), lerp(170, SLOTS[0][2], k), SLOTS[0][3] * k, C.paper, lerp(1, 0.5, k));
  }
  words.forEach((w, i) => {
    if (!on(t, w.t0)) return;
    const [sx, sy, size, rot] = SLOTS[i];
    const k = springU(u, U_(w.t0 - 0.04), SPRING.snappy), sc = 1.3 - 0.3 * clamp(k);
    const age = words.filter((v) => on(t, v.t0)).length - 1 - i;
    const cur = current(words, i, t, PV + 17.9);
    const alpha = cur ? 1 : [1, 0.55, 0.38, 0.28, 0.22][Math.min(age, 4)];
    const x = W * sx, base = H * sy - drift;
    for (let e = 1; e <= 2; e++) {
      const te = w.t0 + e * 0.36;
      if (t < te) continue;
      const ke = E.outCubic(prog(t, te, te + 0.5));
      youWord(ctx, x + e * 26 * ke, base + e * 18 * ke, size * sc, rot, C.paper, (0.32 / e) * (1 - prog(t, te + 1.2, te + 3.2)), true);
    }
    youWord(ctx, x, base, size * sc, rot, cur ? C.red : C.paper, alpha);
  });
}
const SHARDS = [];
function buildShards(ctx) {
  const word = 'disintegrating', size = 200, f = font(size, 400, SERIF), L = layout(ctx, word, f, 0);
  const r = mulberry32(4242);
  const snares = EV.snare.map(([ts]) => ts).filter((ts) => ts > PV + 28.95 && ts < PV + 29.76);
  L.glyphs.forEach((gl, gi) => {
    const w = Math.max(gl.adv, size * 0.25) * 1.7, top = -size * 0.98, bot = size * 0.36, xc = gl.cx + gl.adv * 0.08;
    const px = (i, j) => [xc - w / 2 + (i / 2) * w + (i % 2 ? (r() - 0.5) * w * 0.3 : 0), top + (j / 3) * (bot - top) + (j % 3 ? (r() - 0.5) * size * 0.12 : 0)];
    const grid = [];
    for (let i = 0; i <= 2; i++) { grid.push([]); for (let j = 0; j <= 3; j++) grid[i].push(px(i, j)); }
    for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) {
      const a = grid[i][j], b = grid[i + 1][j], c = grid[i + 1][j + 1], d = grid[i][j + 1];
      for (const tri of (r() < 0.5 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]])) {
        const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3;
        const pick = Math.min(snares.length - 1, Math.floor((0.25 + 0.75 * r() ** 0.7) * snares.length * (0.55 + 0.45 * gi / L.glyphs.length)));
        SHARDS.push({ tri, cx, cy, ch: gl.ch, gx: gl.cx, rel: r() < 0.35 ? 1e9 : snares[pick], vx: (r() - 0.5) * 220, vy: -40 - r() * 150, spin: (r() - 0.5) * 1.8, red: r() < 0.18 });
      }
    }
  });
  SHARDS.meta = { size, f, width: L.width };
}
function pvBuildDrop(ctx, u, t, up, tp) {
  const yT = up < 64 ? H * 0.68 : H * 0.6;
  const jit = tp > 28.4 && tp < 29.76 ? 10 * E.inQuad(prog(tp, 28.4, 29.76)) : 0;
  ctx.save(); ctx.translate(jit * noise1(tp * 31, 2), jit * noise1(tp * 29, 5));
  if (up >= 64) camZoom(ctx, kickPulse(u, 0.028), W / 2, H / 2);
  monitorGrid(ctx, up >= 62 && up < 64 ? 0.25 : 0.75);
  if (up < 64) trace(ctx, t, yT, { amp: up < 62 ? 230 : 0, alpha: up < 62 ? 1 : 0.85 });
  else {
    const sep = 1 - E.inCubic(prog(up, 70, 72)), out = E.inCubic(prog(up, 70, 72)) * H * 0.4;
    trace(ctx, t, yT - 200 * sep - out, { amp: 140, alpha: 0.45, width: 3.2, shift: 0.12, head: false });
    trace(ctx, t, yT + 200 * sep + out, { amp: 140, alpha: 0.45, width: 3.2, shift: 0.24, head: false });
    trace(ctx, t, yT, { amp: 230 });
  }
  ctx.restore();
  bpmReadout(ctx, t, yT, 1 - prog(up, 70, 72));
  if (up < 57.5) {
    const d1 = ln('D1', 191.3), d2 = ln('D2', 194.1);
    if (up < 54) karaoke(ctx, u, t, d1, ['YOU’VE GOT A WARM HEART,'], 'HEART', W / 2, H * 0.26, U_(d1.t0) - 0.6, U_(d2.t0) - 0.2, 120, SAFE.w * 0.84);
    if (up > 51) karaoke(ctx, u, t, d2, ['YOU’VE GOT A BEAUTIFUL BRAIN'], 'BRAIN', W / 2, H * 0.26, U_(d2.t0) - 0.2, U_(PV + 27.3) - 0.3, 120, SAFE.w * 0.84);
  }
  const d3 = ln('D3', 196.3);
  if (tp >= 27.0 && tp < 31.92) {
    const inK = springU(u, U_(d3.t0 - 0.3), SPRING.gentle), outA = 1 - prog(tp, 29.56, 29.86);
    ctx.save(); ctx.globalAlpha = clamp(inK) * outA; ctx.letterSpacing = '9px';
    ['BUT', 'IT’S'].forEach((w, i) => {
      if (!on(t, d3.words[i].t0)) return;
      ctx.font = font(72, 600, UI); ctx.fillStyle = C.paper; ctx.textAlign = 'left';
      ctx.fillText(w, W / 2 - SHARDS.meta.width / 2 + i * 215, H * 0.22);
    });
    ctx.letterSpacing = '0px'; ctx.restore();
    const w0 = d3.words[2].t0;
    if (on(t, w0)) {
      const { size, f, width } = SHARDS.meta;
      const x0 = W / 2 - width / 2, base = H * 0.44;
      const k = springU(u, U_(w0 - 0.04), SPRING.gentle);
      const te = Math.min(t, PV + 29.76), blow = E.outExpo(prog(tp, 30.72, 31.32));
      const cxw = x0 + width / 2, cyw = base - size * 0.3;
      for (const s of SHARDS) {
        const dt = Math.max(0, te - s.rel);
        const dx = s.vx * (1 - Math.exp(-dt * 2.2)) / 2.2 + (x0 + s.cx - cxw) * blow * 2.4 + s.vx * blow * 4;
        const dy = s.vy * (1 - Math.exp(-dt * 2.2)) / 2.2 + 40 * dt * dt + (base + s.cy - cyw) * blow * 5 + s.vy * blow * 2.5 - (1 - k) * size;
        const rot = s.spin * (1 - Math.exp(-dt * 2));
        ctx.save();
        ctx.translate(x0 + s.cx + dx, base + s.cy + dy); ctx.rotate(rot); ctx.translate(-(x0 + s.cx), -(base + s.cy));
        ctx.beginPath(); s.tri.forEach(([px, py], i) => (i ? ctx.lineTo(x0 + px, base + py) : ctx.moveTo(x0 + px, base + py))); ctx.closePath(); ctx.clip();
        glyph(ctx, s.ch, x0 + s.gx, base, f, s.red && dt > 0 ? C.red : C.paper);
        ctx.restore();
      }
    }
  }
  if (tp >= 30.72 && tp < 31.02) {           // the drop: the video's one full-frame flash
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(255,45,58,${0.6 * Math.exp(-(tp - 30.72) * 14)})`; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
}
function pvStamp(ctx, u, t, up, tp) {
  const yT = H * 0.72;
  ctx.save(); camZoom(ctx, kickPulse(u), W / 2, H / 2);
  monitorGrid(ctx, 0.6);
  trace(ctx, t, yT, { amp: 190 });
  ctx.restore();
  const l = ln('E', 204.1), out = E.inCubic(prog(up, 82.5, 84));
  ['from', 'all', 'the'].forEach((w, i) => {
    if (!on(t, l.words[i].t0)) return;
    const k = springU(u, U_(l.words[i].t0 - 0.04), SPRING.snappy), sc = 1.25 - 0.25 * clamp(k), cur = current(l.words, i, t, l.t1);
    ctx.save(); ctx.globalAlpha = 1 - out; ctx.translate(SAFE.x + 60, H * (0.22 + i * 0.13) - out * 400); ctx.scale(sc, sc);
    ctx.font = font(118, 400, SERIF); ctx.textAlign = 'left'; ctx.fillStyle = cur ? C.red : C.paper; ctx.fillText(w, 0, 0); ctx.restore();
  });
  const wm = l.words[3];
  if (!on(t, wm.t0)) return;
  const size = 150, f = font(size, 600, UI), L = layout(ctx, 'MEDICINE', f, 0.04 * size);
  const cx = W * 0.62, cy = H * 0.42, cw = L.width + size * 0.9, ch = size * 1.45;
  const k = springU(u, U_(wm.t0 - 0.04), SPRING.snappy), sc = 1.35 - 0.35 * clamp(k);
  const split = springU(u, 432, SPRING.gentle), fly = E.inExpo(prog(up, 82.6, 84));
  for (const hs of [-1, 1]) {
    const gap = split * 80 + fly * W * 0.7;
    ctx.save();
    ctx.translate(cx + hs * gap, cy + hs * split * 26); ctx.rotate(split * 0.1 * hs); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    ctx.beginPath(); ctx.rect(hs < 0 ? 0 : cx, 0, hs < 0 ? cx : W - cx, H); ctx.clip();
    capsule(ctx, cx, cy, cw, ch, E.outCubic(prog(t, wm.t0, wm.t0 + 0.7)), hs < 0 && split > 0.02);
    L.glyphs.forEach((gl) => glyph(ctx, gl.ch, cx - L.width / 2 + gl.cx, cy + size * 0.36, f, hs < 0 && split > 0.02 ? C.ink : C.red));
    ctx.restore();
  }
}
function pvRide(ctx, u, t, up, tp) {
  const yT = H * 0.66;
  const tilt = 0.08 * (springU(u, 436, SPRING.gentle) - springU(u, 450.6, SPRING.gentle));
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(-tilt); ctx.scale(1.08, 1.08); ctx.translate(-W / 2, -H / 2);
  monitorGrid(ctx, 0.7);
  trace(ctx, t, yT, { amp: 220 });
  const l = ln('E', 210.8), pNow = paper(t);
  l.words.forEach((w, i) => {
    if (!on(t, w.t0)) return;
    const big = i === 3, size = big ? 190 : 150, f = font(size, 400, SERIF), L = layout(ctx, w.w, f, 0);
    const x = HEAD_X - 20 - (pNow - paper(w.t0)) - L.width / 2;
    const k = springU(u, U_(w.t0 - 0.04), SPRING.bouncy);
    const base = yT - 280 - (big ? 120 : 0) + (1 - clamp(k)) * 150;
    const cur = current(l.words, i, t, l.t1 + 1.2);
    ctx.save(); ctx.globalAlpha = clamp(k * 1.4);
    L.glyphs.forEach((gl) => glyph(ctx, gl.ch, x + gl.cx - L.width / 2, base, f, cur ? C.red : C.paper, k, k));
    ctx.restore();
  });
  ctx.restore();
}
const COLX = 0.66;
function colCell(i) { const top = SAFE.y + 30, h = (SAFE.h - 40) / 8; return [W * COLX, top + h * (i + 0.84), h]; }
function pvColumn(ctx, u, t, up, tp) {
  const yT = H * 0.56;
  // up 100–112: the column builds; up 112–128: the letters tip into one horizontal word, then fall into the trace
  ctx.save(); camZoom(ctx, kickPulse(u, 0.02), W / 2, H / 2);
  monitorGrid(ctx, 0.5);
  trace(ctx, t, up < 124 ? yT : yT + 120 * E.inOutSine(prog(up, 124, 128)), { amp: 200, alpha: up < 112 ? 0.55 : 0.75 });
  ctx.restore();
  const l = ln('E', 218.7), sung = on(t, l.words[3].t0), pulse = kickPulse(u, 0.05);
  const hf = font(190, 600, UI), HL = layout(ctx, 'MEDICINE', hf, 0.05 * 190), hx0 = W / 2 - HL.width / 2, hy = H * 0.42;
  [...'MEDICINE'].forEach((ch, i) => {
    const uu = 452 + i * 1.3;
    if (u < uu - 0.05) return;
    const [x, y, h] = colCell(i);
    const k = springU(u, uu - 0.05, SPRING.snappy);
    const tip = springU(u, 464 + i * 0.06, SPRING.gentle);
    const fall = E.inCubic(prog(up, 125 + i * 0.12, 127.6 + i * 0.12));
    const gx = lerp(x, hx0 + HL.glyphs[i].cx, tip), gy = lerp(y, hy, tip) + fall * (yT + 120 - hy);
    const size = lerp(h * 0.86, 190, tip);
    const sc = (1.4 - 0.4 * clamp(k)) * pulse;
    ctx.save(); ctx.globalAlpha = 1 - fall;
    glyph(ctx, ch, gx, gy, font(size, 600, UI), sung ? C.red : C.paper, sc, sc);
    ctx.restore();
  });
  ['from', 'all', 'the'].forEach((w, i) => {
    if (!on(t, l.words[i].t0)) return;
    const k = springU(u, U_(l.words[i].t0 - 0.04), SPRING.gentle), cur = current(l.words, i, t, l.words[3].t0);
    const out = E.inCubic(prog(up, 110.8 + i * 0.12, 111.9 + i * 0.12));
    ctx.save(); ctx.globalAlpha = clamp(k) * (1 - out); ctx.font = font(122, 400, SERIF); ctx.fillStyle = cur ? C.red : C.paper; ctx.textAlign = 'left';
    ctx.fillText(w, SAFE.x + 60 - (1 - clamp(k)) * 120 - out * 500, H * (0.26 + i * 0.13)); ctx.restore();
  });
}
function chPreview(ctx, u, t) {
  const up = u - 352, tp = t - PV;
  if (up < 17) pvBreakdown(ctx, u, t, up, tp);
  else if (up < 46) pvYou(ctx, u, t, up, tp);
  else if (up < 72) pvBuildDrop(ctx, u, t, up, tp);
  else if (up < 84) pvStamp(ctx, u, t, up, tp);
  else if (up < 100) pvRide(ctx, u, t, up, tp);
  else pvColumn(ctx, u, t, up, tp);
  if (up < 19) pvLyricsA(ctx, u, t, up, tp);
}

// 14–15  drop 1, second half: the lead melody becomes visible; three calls
function chDrop1b(ctx, u, t) {
  const yT = H * 0.7, yM = H * 0.46;
  const pan = 60 * Math.sin(TAU * (u - 480) / 64);
  ctx.save(); ctx.translate(pan, 0); camZoom(ctx, kickPulse(u, 0.024), W / 2, H / 2);
  monitorGrid(ctx, 0.65 + clapFlash(t));
  trace(ctx, t, yM, { amp: 230, fn: melFn, white: true, width: 4, alpha: 0.9 * prog(u, 480, 484) * (1 - prog(u, 520, 524)) });
  if (u >= 520) {
    const sep = E.inOutCubic(prog(u, 520, 522));
    trace(ctx, t, yT - 200 * sep, { amp: 130, alpha: 0.45, width: 3.2, shift: 0.12, head: false });
  }
  trace(ctx, t, yT, { amp: 200 });
  ctx.restore();
  bpmReadout(ctx, t, yT, 1);
  serifRows(ctx, u, t, ln('C1', 238), [['you', 'could', 'still', 'be'], ['what', 'you', 'want', 'to']], 120, SAFE.x + 40, H * 0.17, { indent: 160, exitT: 242.3 });
  serifRows(ctx, u, t, ln('C2', 242.4), [['what', 'you', 'said', 'you', 'were'], ['when', 'I', 'met', 'you']], 120, SAFE.x + 40, H * 0.17, { indent: 160, exitT: 249.6 });
  [250.69, 254.53, 258.37].forEach((tc, i) => callPill(ctx, u, t, tc, W * (0.34 + 0.12 * i), H * 0.32, 116));
}

// 16–17  break 2: slow heart, huge words; the stutter build multiplies the pills; the breath
function chBreak2(ctx, u, t) {
  const yT = H * 0.66;
  ctx.save(); camZoom(ctx, Math.exp(Math.log(1.1) * E.inOutSine(prog(u, 544, 592))), HEAD_X - 200, yT);
  monitorGrid(ctx, inR(t, GAPS) ? 0.25 : 0.5);
  trace(ctx, t, yT, { amp: 230 });
  ctx.restore();
  bpmReadout(ctx, t, yT, 0.9);
  for (const id of ['G1', 'G2']) bigWords(ctx, u, t, ln(id, 270), H * 0.42, 220);
  // every call / "me" stamps pills; the count doubles with the roll
  const stamps = LYR.lines.filter((l) => (l.id === 'CALL' || l.id === 'ME') && l.t0 > 278 && l.t0 < 291);
  const rnd = mulberry32(99);
  const cells = [];
  for (let i = 0; i < 64; i++) cells.push([0.12 + 0.76 * rnd(), 0.14 + 0.5 * rnd(), (rnd() - 0.5) * 0.5]);
  let n = 0;
  stamps.forEach((s, si) => {
    if (s.t0 > 290.85) return;                     // the last call sits alone in the breath (drawn below)
    const count = s.id === 'ME' ? 4 : 2 ** Math.min(si, 3);
    for (let c = 0; c < count && n < 64; c++, n++) {
      if (t < s.t0 - 0.03) continue;
      const [fx, fy, rot] = cells[n];
      const k = springU(u, U_(s.t0 - 0.03), SPRING.snappy);
      const frozen = t >= 290.88;
      const a = frozen ? 0.12 : 1 - 0.5 * prog(t, s.t0 + 0.3, s.t0 + 1.2);
      ctx.save(); ctx.translate(W * fx, H * fy); ctx.rotate(rot); ctx.translate(-W * fx, -H * fy);
      medicinePill(ctx, W * fx, H * fy, s.id === 'ME' ? 34 : 44, 1, a, 1.3 - 0.3 * clamp(k), c % 3 === 0);
      ctx.restore();
    }
  });
  const last = LYR.lines.find((l) => l.id === 'CALL' && l.t0 > 290.85);
  if (last && t >= last.t0 - 0.04) {
    const f = font(200, 400, SERIF), L = layout(ctx, 'medicine', f, 0), k = springU(u, U_(last.t0 - 0.04), SPRING.gentle);
    riseGlyphs(ctx, L.glyphs, W / 2 - L.width / 2, H * 0.44, f, C.red, u, U_(last.t0 - 0.04), 200, 0.02);
  }
}

// 18–20  drop 2: the wall of nine monitors, lyrics over it; on the octave-up lead they merge into one
function wallRect(i, m) {
  const gx = 18, cw = (W - 4 * gx) / 3, ch = (H - 4 * gx) / 3;
  const r = [gx + (i % 3) * (cw + gx), gx + Math.floor(i / 3) * (ch + gx), cw, ch];
  return [lerp(r[0], 0, m), lerp(r[1], 0, m), lerp(r[2], W, m), lerp(r[3], H, m)];
}
function chWall(ctx, u, t) {
  const merge = E.inOutCubic(prog(u, 672, 682));
  const youL = ln('I', 317.6), youCells = [0, 4, 8, 2, 6];
  for (let i = 0; i < 9; i++) {
    if (i !== 4 && merge >= 1) continue;
    const [x, y, w, h] = wallRect(i, i === 4 ? merge : merge * 0.0);
    const a = i === 4 ? 1 : 1 - merge;
    const pulse = 1 + 0.03 * Math.exp(-(((u - (i % 3) * 0.08) % 1 + 1) % 1) * 6);
    const lit = youL.words.findIndex((w2, wi) => youCells[wi] === i && t >= w2.t0 - 0.04 && t < w2.t0 + 1.2);
    ctx.save(); ctx.globalAlpha = a;
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.translate(x + w / 2, y + h / 2); ctx.scale(pulse, pulse); ctx.translate(-(x + w / 2), -(y + h / 2));
    monitorGrid(ctx, 0.6, x, y, w, h, 54 * (w / W) * 1.6);
    const sc = w / W;
    trace(ctx, t, y + h * 0.6, { amp: 220 * Math.max(sc, 0.36) * 1.2, x0: x, hx: x + w * 0.86, scale: Math.max(sc, 0.34), shift: (i - 4) * 0.035 * (1 - merge), step: 2.2, width: lerp(3.2, 5, merge) });
    ctx.restore();
    if (lit >= 0 && i !== 4) { ctx.save(); ctx.strokeStyle = C.red; ctx.lineWidth = 4; ctx.globalAlpha = a * (1 - prog(t, youL.words[lit].t0 + 0.3, youL.words[lit].t0 + 1.2)); ctx.strokeRect(x + 2, y + 2, w - 4, h - 4); ctx.restore(); }
    if (lit >= 0) {
      const w2 = youL.words[lit], k = springU(u, U_(w2.t0 - 0.04), SPRING.snappy);
      ctx.save(); ctx.globalAlpha = a * (1 - prog(t, w2.t0 + 0.6, w2.t0 + 1.2)); ctx.font = font(150 * (1.3 - 0.3 * clamp(k)), 400, SERIF);
      ctx.textAlign = 'center'; ctx.fillStyle = C.red; ctx.lineWidth = 10; ctx.strokeStyle = C.ink;
      ctx.strokeText('you', x + w / 2, y + h * 0.5); ctx.fillText('you', x + w / 2, y + h * 0.5); ctx.restore();
    }
  }
  if (merge > 0) bpmReadout(ctx, t, H * 0.6, merge);
  if (merge > 0.5) trace(ctx, t, H * 0.40, { amp: 230, fn: (tau) => { const m = melody(tau); return m == null ? 0 : (m - 84) / 12; }, white: true, width: 4, alpha: 0.9 * prog(u, 678, 682) });
  // H lines across the wall: centred serif rows on an ink band
  for (const id of ['H1', 'H2', 'H3', 'H4', 'H5']) {
    const l = ln(id, 305);
    if (!l || t < l.t0 - 0.25 || t > l.t1 + 0.7) continue;
    const ws = l.words.map((w) => w.w), half = ws.length > 4 ? Math.ceil(ws.length / 2) : ws.length;
    const rows = half < ws.length ? [ws.slice(0, half), ws.slice(half)] : [ws];
    const size = 150, f = font(size, 400, SERIF);
    const band = clamp((t - l.t0 + 0.25) / 0.25) * (1 - prog(t, l.t1 + 0.2, l.t1 + 0.7));
    const by = H * 0.5 - (rows.length === 2 ? size * 0.55 : 0);
    ctx.save(); ctx.fillStyle = `rgba(10,10,10,${0.78 * band})`; ctx.fillRect(0, by - size * 0.95, W, rows.length * size * 1.05 + size * 0.5); ctx.restore();
    const out = E.inCubic(prog(t, l.t1, l.t1 + 0.6));
    let wi = 0;
    rows.forEach((r, ri) => {
      const L = layout(ctx, r.join(' '), f, 0), base = by + ri * size * 1.05;
      let c = 0;
      r.forEach((wstr) => {
        const n = [...wstr].length, w = l.words[wi], i = wi;
        if (on(t, w.t0)) {
          const red = current(l.words, i, t, l.t1);
          ctx.save(); ctx.globalAlpha = 1 - out;
          riseGlyphs(ctx, L.glyphs.slice(c, c + n), W / 2 - L.width / 2, base - out * 80, f, red ? C.red : C.paper, u, U_(w.t0 - 0.04), size);
          ctx.restore();
        }
        c += n + 1; wi++;
      });
    });
  }
}

// 21–23  outro: "pick it up … start again" (alive this time), karaoke, the heart slows, last words
function chOutro(ctx, u, t) {
  const yT = H * 0.64;
  const z = Math.exp(Math.log(1.1) * (1 - E.inOutSine(prog(u, 704, 788))));
  ctx.save(); camZoom(ctx, z * (u < 768 ? kickPulse(u, 0.018) : 1), W / 2, yT);
  monitorGrid(ctx, lerp(0.7, 0.35, prog(u, 744, 788)));
  if (u < 770) trace(ctx, t, yT + 220, { amp: 110, fn: plethFn, white: true, width: 3, alpha: 0.8 });
  trace(ctx, t, yT, { amp: 230 });
  ctx.restore();
  bpmReadout(ctx, t, yT, 1 - prog(u, 786, 788));
  const rows = [['pick', 'it', 'up'], ['pick', 'it', 'all', 'up'], ['and', 'start', 'again']];
  ['A1', 'A2', 'A3'].forEach((id, i) => serifRows(ctx, u, t, ln(id, 348), [rows[i]], 140, SAFE.x + 60 + i * 110, H * 0.20 + i * 140 * 1.02, { exitT: 353.4 }));
  const d1 = ln('D1', 360.3), d2 = ln('D2', 363), d3 = ln('D3', 365.2);
  if (u > 748 && u < 772) {
    karaoke(ctx, u, t, d1, ['YOU’VE GOT A WARM HEART,'], 'HEART', W / 2, H * 0.24, U_(d1.t0) - 0.6, U_(d2.t0) - 0.2, 110, SAFE.w * 0.8);
    karaoke(ctx, u, t, d2, ['YOU’VE GOT A BEAUTIFUL BRAIN'], 'BRAIN', W / 2, H * 0.24, U_(d2.t0) - 0.2, U_(d3.t0) - 0.2, 110, SAFE.w * 0.8);
    // "disintegrating" falls apart slowly, letter by letter
    if (t > d3.t0 - 0.3) {
      const f = font(110, 600, UI), str = 'BUT IT’S DISINTEGRATING', L = layout(ctx, str, f, 2.2), x0 = W / 2 - L.width / 2;
      const kIn = springU(u, U_(d3.t0) - 0.2, SPRING.gentle);
      L.glyphs.forEach((gl, j) => {
        const wi = j < 4 ? 0 : j < 9 ? 1 : 2;
        if (!on(t, d3.words[wi].t0)) return;
        const td = d3.words[2].t0 + 0.6 + (j - 9) * 0.12 * (hash01(j, 4) + 0.5);
        const dropT = Math.max(0, t - (wi === 2 ? td : 367.4 + j * 0.04));
        const dy = 120 * dropT * dropT, rot = (hash01(j, 8) - 0.5) * dropT * 1.2;
        const a = clamp(kIn) * (1 - clamp(dropT / 1.6));
        if (a <= 0) return;
        ctx.save(); ctx.globalAlpha = a;
        glyph(ctx, gl.ch, x0 + gl.cx, H * 0.24 + (1 - kIn) * 140 + dy, f, wi === 2 ? C.red : C.paper, 1, 1, rot);
        ctx.restore();
      });
    }
  }
  const e = ln('E', 373);
  if (e && t > e.t0 - 0.2) {
    const R = rowLayout(ctx, [['from', 'all', 'the', 'medicine']], 150, 0, 0, 0, 1);
    const wTot = R.words[3].glyphs[R.words[3].glyphs.length - 1].x + R.words[3].glyphs[R.words[3].glyphs.length - 1].adv;
    serifRows(ctx, u, t, e, [['from', 'all', 'the', 'medicine']], 150, W / 2 - wTot / 2, H * 0.40, { exitT: 380.4, keyRed: 'medicine' });
  }
}

// 24  end card: the title over the flatline; one last weak beat on the final chord
function chEnd(ctx, u, t) {
  const yT = H * 0.66;
  monitorGrid(ctx, 0.3);
  trace(ctx, t, yT, { amp: 230, alpha: 0.9 });
  const tf = font(210, 400, SERIF), TL = layout(ctx, 'Medicine', tf, 0);
  riseGlyphs(ctx, TL.glyphs, W / 2 - TL.width / 2, H * 0.46, tf, C.paper, u, 789, 210, 0.05);
  const cf = font(40, 600, UI), CL = layout(ctx, 'DAUGHTER — JASON REMIX', cf, 0.22 * 40);
  riseGlyphs(ctx, CL.glyphs, W / 2 - CL.width / 2, H * 0.24, cf, C.paper, u, 791, 40, 0.02);
  const sf = font(34, 600, UI), SL = layout(ctx, 'MELODIC TECHNO · 125 BPM', sf, 0.22 * 34);
  riseGlyphs(ctx, SL.glyphs, W / 2 - SL.width / 2, H * 0.84, sf, 'rgba(242,240,236,0.8)', u, 796, 34, 0.02);
  // fade to black with the master
  const fade = prog(t, 389.5, 394);
  if (fade > 0) { ctx.fillStyle = `rgba(10,10,10,${E.inQuad(fade)})`; ctx.fillRect(0, 0, W, H); }
}

// ================================================================== film
function vignette(ctx, a) {
  const gr = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, Math.hypot(W, H) * 0.58);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, `rgba(0,0,0,${a})`);
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
}

M.film({
  fonts: [font(100, 400, SERIF), font(40, 600, UI), font(40, 500, UI)],
  hits: HITS,
  samples: (t) => ((t > 199.5 && t < 200.6) || (t > 291.7 && t < 292.6) || (t > 30.6 && t < 31.4)) ? 10 : (t < 23 || (t > 378 && t < 394) ? 3 : 6),
  async init(ctx) {
    [LYR, EV] = await Promise.all([fetch('lyrics.json').then((r) => r.json()), fetch('assets/music_events.json').then((r) => r.json())]);
    buildPaper(); buildEvents(); buildLead();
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
    if (u < 64) chIntro(ctx, u, t);
    else if (u < 128) chKickIn(ctx, u, t);
    else if (u < 256) chVerse(ctx, u, t);
    else if (u < 288) chPeak(ctx, u, t);
    else if (u < 352) chBreak1(ctx, u, t);
    else if (u < 480) chPreview(ctx, u, t);
    else if (u < 544) chDrop1b(ctx, u, t);
    else if (u < 608) chBreak2(ctx, u, t);
    else if (u < 704) chWall(ctx, u, t);
    else if (u < 788) chOutro(ctx, u, t);
    else chEnd(ctx, u, t);
    vignette(ctx, 0.5);
  },
  post(ctx, u, t) {
    const fi = Math.floor(t * 24);
    const pat = ctx.createPattern(GRAIN[fi % GRAIN.length], 'repeat');
    const ox = Math.floor(hash01(fi, 3) * 256), oy = Math.floor(hash01(fi, 5) * 256);
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.12;
    ctx.translate(-ox, -oy); ctx.fillStyle = pat; ctx.fillRect(0, 0, W + 256, H + 256); ctx.restore();
  },
});
