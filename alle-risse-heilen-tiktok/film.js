// Olson – Alle Risse heilen (ZAEVEN Remix) · TikTok preview (60 s, 9:16). window.seek(t) paints frame t.
// A sad lyric edit on a night lock screen: the glass cracks on the drop and heals into gold seams on
// "Alle Risse heil'n mit der Zeit". docs/shotlist.md is the plan, docs/style_guide.md the look.
// Two clocks: shots on the beat grid (u, beats.json, 150 BPM, beat 0 = 0.0 s), words on their sung
// times (t, lyrics.json). Lyrics and spectrum are loaded at init; nothing here carries state between frames.
import * as M from './lib/motion.js';
import { genCracks, drawCracks } from './lib/cracks.js';
import { P, F, GOLD, rr, statusBar, homeIndicator, glass, glyphs, playPause, scrubber, mmss, island } from './lib/ios.js';

const { W, H, E, prog, lerp, clamp, spring, springU, springKeys, SPRING, kf, mulberry32, noise1, font } = M;

const C = { bg0: '#05070D', bg1: '#0B1222', white: '#FFFFFF', gold: GOLD, cool: '#CFE0FF', amber: '#FFB46A' };
const DISPLAY = 'Display';
const BEAT = 0.4;
const CX = 515, MAXW = 820;                   // text column, clear of TikTok's right rail
const START_S = 51.7, REMIX_LEN = 169.7;      // where the preview starts in the remix, and its length

// shout and chop word times in the preview (s), measured from the samples and the vocal alignment
const SHOUT = [{ t: 8.12, e: 8.90 }, { t: 36.92, e: 37.70 }];
const CHOPS = {
  build1: { words: ['Alle', 'Risse', 'heil’n'], t: [6.34, 6.70, 7.09] },
  lead1: { words: ['Alle', 'Risse', 'heil’n'], t: [31.14, 31.50, 31.89] },
  lead2: { words: ['mit', 'der', 'Zeit'], t: [33.77, 33.87, 34.03] },
  build2: { words: ['Alle', 'Risse', 'heil’n'], t: [35.14, 35.50, 35.89] },
};
const STUTTER = [[18, 0], [18.5, 0], [19, 0], [19.5, 0], [20, 1], [20.125, 1], [20.25, 1], [20.375, 1]];

// visual accents on the grid (labels only: the track already carries every sound)
const HITS = [
  [16, 'build 1: chop in the island'], [20.3, 'shout: island expands'], [24, 'DROP 1: the glass cracks'],
  [56, 'post 1: gold starts to heal'], [72, 'lead drop: full-screen player'], [86, 'tape stop = pause'],
  [88, 'build 2: slam'], [92.3, 'shout: HARDSTYLE ENERGY'], [96, 'FINAL: second crack'], [128, 'post 2: type-on'],
  [144, 'end card: last hit, gold wave'],
];

let LY = [], SPEC = null, KICKS = [], BOKEH, DROPS, VIG, ART, ARTBG, GRAIN = [], BG, BGX, CRA, CRB;

// ------------------------------------------------------------------ data helpers
function specAt(t) {
  const f = clamp(t * SPEC.fps, 0, SPEC.frames.length - 1.001), i = Math.floor(f), k = f - i;
  const a = SPEC.frames[i], b = SPEC.frames[i + 1];
  return a.map((v, j) => lerp(v, b[j], k));
}
function kickAt(t, tau = 0.09) {
  let lo = 0, hi = KICKS.length - 1, k = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (KICKS[m] <= t + 0.004) { k = m; lo = m + 1; } else hi = m - 1; }
  return k < 0 ? 0 : Math.exp(-(t - KICKS[k]) / tau);
}
const lines = (...secs) => LY.filter((l) => secs.includes(l.section));
const LEAD = 0.015;                           // a word shows just before it is sung (align.py runs ~33 ms early)
function currentWord(L, t) {
  let c = -1;
  L.words.forEach((w, j) => { if (t >= w.t0 - LEAD) c = j; });
  if (c < 0) return -1;
  const w = L.words[c], nx = L.words[c + 1];
  return (nx ? t < nx.t0 - LEAD : t < w.t1 + 0.18) ? c : -1;
}
// the line on screen now (last started), the one before it and how far its exit is
function activeLine(ls, t, hold = 1.0) {
  let k = -1;
  ls.forEach((l, i) => { if (t >= l.t0 - 0.08) k = i; });
  if (k < 0) return null;
  const cur = ls[k], next = ls[k + 1];
  const end = next ? next.t0 - 0.08 : cur.t1 + hold;
  return { cur, k, prev: ls[k - 1], prevOut: prog(t, cur.t0 - 0.1, cur.t0 + 0.02), out: next ? 0 : prog(t, end, end + 0.25) };
}

// a sung line longer than ~22 characters becomes two display lines (two shots), split where the
// halves are closest in length, so no line needs a third row or drops under 80 px
function splitLines(ls) {
  const out = [];
  for (const l of ls) {
    const len = (ws) => ws.map((w) => w.w).join(' ').length;
    if (len(l.words) <= 22 || l.words.length < 2) { out.push(l); continue; }
    let best = 1, bd = 1e9;
    for (let k = 1; k < l.words.length; k++) { const d = Math.abs(len(l.words.slice(0, k)) - len(l.words.slice(k))); if (d < bd) { bd = d; best = k; } }
    for (const ws of [l.words.slice(0, best), l.words.slice(best)]) out.push({ ...l, text: ws.map((w) => w.w).join(' '), words: ws, t0: ws[0].t0, t1: ws[ws.length - 1].t1 });
  }
  return out.map((l, i) => ({ ...l, i }));
}

// ------------------------------------------------------------------ type
const LAY = new Map();
function measureWords(ctx, words, weight, track) {
  ctx.font = font(100, weight, DISPLAY); ctx.letterSpacing = `${track * 100}px`;
  const ws = words.map((w) => ctx.measureText(w).width), sp = ctx.measureText(' ').width;
  ctx.letterSpacing = '0px';
  return { ws, sp };
}
// centred, at most two rows, the split that allows the largest size (one row wins a tie)
function layoutCentred(ctx, L, weight, maxSize, maxW = MAXW, track = -0.025) {
  const key = `c|${L.i}|${weight}|${maxSize}|${maxW}`;
  if (LAY.has(key)) return LAY.get(key);
  const words = L.words.map((w) => w.w);
  const { ws, sp } = measureWords(ctx, words, weight, track);
  const rowW = (a, b) => ws.slice(a, b).reduce((s, x) => s + x, 0) + sp * (b - a - 1);
  const cands = [[words.length]];
  for (let s = 1; s < words.length; s++) cands.push([s, words.length]);
  let best = null;
  for (const c of cands) {
    let a = 0, mw = 0;
    for (const b of c) { mw = Math.max(mw, rowW(a, b)); a = b; }
    const size = Math.min(maxSize, Math.floor((100 * maxW) / mw));
    const score = size * (c.length === 1 ? 1 : 0.97) - mw * 1e-4;   // ties: the more balanced split
    if (!best || score > best.score) best = { c, size, score };
  }
  const k = best.size / 100, out = { size: best.size, lh: best.size * 1.1, rows: [], track };
  let a = 0;
  for (const b of best.c) {
    const row = { words: [], width: rowW(a, b) * k };
    let x = 0;
    for (let j = a; j < b; j++) { row.words.push({ j, x, w: ws[j] * k }); x += (ws[j] + sp) * k; }
    out.rows.push(row); a = b;
  }
  LAY.set(key, out);
  return out;
}
// left-aligned stack, one word per row, each row as big as it fits (up to size0)
function layoutBlock(ctx, L, weight, size0, maxW = 850, track = -0.035) {
  const key = `b|${L.i}|${weight}|${size0}`;
  if (LAY.has(key)) return LAY.get(key);
  const { ws } = measureWords(ctx, L.words.map((w) => w.w), weight, track);
  let y = 0;
  const rows = ws.map((w, j) => {
    const size = Math.min(size0, Math.floor((100 * maxW) / w));
    const r = { words: [{ j, x: 0, w: (w * size) / 100 }], size, y: y + size * 0.74 };
    y += size * 0.9;
    return r;
  });
  const out = { rows, track, height: y };
  LAY.set(key, out);
  return out;
}
// one word: x = left edge, y = baseline; s scales about the word's centre
function word(ctx, str, x, y, size, weight, color, { alpha = 1, s = 1, dx = 0, dy = 0, w = 0, track = -0.025, shadow = 0.6, stroke = null } = {}) {
  if (alpha <= 0.004 || s <= 0.002) return;
  ctx.save();
  ctx.globalAlpha *= clamp(alpha);
  ctx.font = font(size, weight, DISPLAY); ctx.letterSpacing = `${track * size}px`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const cx = x + w / 2 + dx, cy = y - size * 0.36 + dy;
  ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-w / 2, size * 0.36);
  if (shadow) { ctx.shadowColor = `rgba(0,0,0,${shadow})`; ctx.shadowBlur = size * 0.25; ctx.shadowOffsetY = size * 0.05; }
  if (stroke) { ctx.lineWidth = stroke[1]; ctx.strokeStyle = stroke[0]; ctx.lineJoin = 'round'; ctx.strokeText(str, 0, 0); }
  else { ctx.fillStyle = color; ctx.fillText(str, 0, 0); }
  ctx.restore();
}
function eachWord(Lay, cx, cy, fn) {
  const n = Lay.rows.length;
  Lay.rows.forEach((row, r) => {
    const by = cy - ((n - 1) * Lay.lh) / 2 + r * Lay.lh + Lay.size * 0.36;
    const x0 = cx - row.width / 2;
    row.words.forEach((wd) => fn(wd, x0 + wd.x, by));
  });
}

// ------------------------------------------------------------------ lyric styles (one per section)
// Pre 1: words rise softly into place
function stylePre(ctx, t, cy) {
  const A = activeLine(lines('pre1'), t, 99);
  if (!A) return;
  const draw = (L, out) => {
    const Lay = layoutCentred(ctx, L, 700, 120);
    const cw = currentWord(L, t);
    eachWord(Lay, CX, cy, (wd, x, y) => {
      const w = L.words[wd.j];
      const a = E.outCubic(prog(t, w.t0 - LEAD - 0.06, w.t0 + 0.32));
      word(ctx, w.w, x, y, Lay.size, 700, wd.j === cw ? C.gold : C.white, { alpha: a * (1 - out), dy: (1 - a) * 36 - out * 50, w: wd.w });
    });
  };
  if (A.prev && A.prevOut < 1) draw(A.prev, E.inCubic(A.prevOut));
  draw(A.cur, 0);
}
// Drop 1: each word stamps down on its syllable
function styleStamp(ctx, t, cy, kick) {
  const A = activeLine(lines('chorus1a', 'chorus1b'), t, 0.05);
  if (!A) return;
  const draw = (L, out) => {
    const Lay = layoutCentred(ctx, L, 800, 150);
    const cw = currentWord(L, t);
    eachWord(Lay, CX, cy, (wd, x, y) => {
      const w = L.words[wd.j], t0 = w.t0 - LEAD;
      if (t < t0) return;
      const k = spring(t - t0, SPRING.snappy);
      word(ctx, w.w, x, y, Lay.size, 800, wd.j === cw ? C.gold : C.white, {
        alpha: clamp((t - t0) / 0.05) * (1 - out), s: lerp(1.28, 1, k) * (1 + 0.02 * kick) * (1 - 0.1 * out),
        dy: (1 - k) * -26 - out * 70, w: wd.w,
      });
    });
  };
  if (A.prev && A.prevOut < 1) draw(A.prev, E.outCubic(A.prevOut));
  draw(A.cur, A.out);
}
// Post 1 + the end ad-lib: the whole line waits dim, a gold wipe runs through the sung word
function styleKaraoke(ctx, t, cy, secs, { weight = 800, maxSize = 128, dimA = 0.34, appear = 0.6, alpha = 1 } = {}) {
  const A = activeLine(lines(...secs), t, 1.2);
  const ls = lines(...secs);
  // the first line already waits before it is sung
  const first = ls[0];
  const pre = !A && first && t > first.t0 - appear ? { cur: first, out: 0, prevOut: 1 } : null;
  const S = A || pre;
  if (!S) return;
  const draw = (L, out, inA) => {
    const Lay = layoutCentred(ctx, L, weight, maxSize);
    eachWord(Lay, CX, cy, (wd, x, y) => {
      const w = L.words[wd.j];
      const base = { alpha: inA * (1 - out) * alpha, dy: -out * 60 + (1 - inA) * 30, w: wd.w };
      word(ctx, w.w, x, y, Lay.size, weight, C.white, { ...base, alpha: base.alpha * dimA, shadow: 0.35 });
      const f = clamp((t - (w.t0 - LEAD)) / Math.max(0.12, w.t1 - w.t0));
      if (f <= 0) return;
      const done = t > w.t1 + 0.1;
      ctx.save();
      ctx.beginPath(); ctx.rect(x - 20, y - Lay.size * 1.2 + base.dy, done ? wd.w + 40 : 20 + wd.w * f, Lay.size * 1.6); ctx.clip();
      word(ctx, w.w, x, y, Lay.size, weight, done ? C.white : C.gold, { ...base, shadow: 0.5 });
      ctx.restore();
    });
  };
  const inA = E.outCubic(prog(t, S.cur.t0 - appear, S.cur.t0 - appear + 0.3));
  if (A && A.prev && A.prevOut < 1) draw(A.prev, E.inCubic(A.prevOut), 1);
  draw(S.cur, S.out, A && A.prev ? E.outCubic(prog(t, S.cur.t0 - 0.08, S.cur.t0 + 0.12)) : inA);
}
// Final: left-aligned blocks that scroll up like a lyric sheet; words slide in from the left
function styleStack(ctx, u, t, kick) {
  const ls = lines('chorus2a', 'chorus2b');
  const top = 470, gap = 90;
  const lays = ls.map((L) => layoutBlock(ctx, L, 900, 235));
  const ys = []; let acc = 0;
  lays.forEach((Lay) => { ys.push(acc); acc += Lay.height + gap; });
  const keys = [[96, 0]];
  ls.forEach((L, i) => { if (i > 0) keys.push([(L.t0 - 0.12) / BEAT, -ys[i]]); });
  const scroll = springKeys(u, keys, { stiffness: 210, damping: 24 });
  const xL = 84;
  ls.forEach((L, i) => {
    const y0 = top + ys[i] + scroll;
    if (y0 > H || y0 + lays[i].height < 120) return;
    const Lay = lays[i], cw = currentWord(L, t);
    const fade = i < ls.length - 1 && t > ls[i + 1].t0 - LEAD ? 0.3 : 1;
    Lay.rows.forEach((row) => {
      const by = y0 + row.y;
      row.words.forEach((wd) => {
        const w = L.words[wd.j], t0 = w.t0 - LEAD;
        if (t < t0) return;
        const k = spring(t - t0, SPRING.snappy);
        const topFade = clamp((by - 300) / 220);
        word(ctx, w.w, xL + wd.x, by, row.size, 900, wd.j === cw ? C.gold : C.white, {
          alpha: clamp((t - t0) / 0.06) * fade * topFade, dx: (1 - k) * -40, s: (1 + 0.12 * (1 - k)) * (1 + 0.02 * kick * (wd.j === cw ? 1 : 0)), w: 0, track: -0.035,
        });
      });
    });
  });
}
// Post 2: typed letter by letter, a gold caret leads
function styleType(ctx, u, t, cy) {
  const A = activeLine(lines('post2'), t, 1.0);
  if (!A) return;
  const draw = (L, out, caret) => {
    const Lay = layoutCentred(ctx, L, 800, 124);
    let cx = null, cyy = null;
    eachWord(Lay, CX, cy, (wd, x, y) => {
      const w = L.words[wd.j], t0 = w.t0 - LEAD;
      if (t < t0) return;
      const n = [...w.w].length;
      const shown = Math.max(1, Math.min(n, Math.ceil(n * clamp((t - t0) / Math.min(0.45, Math.max(0.1, w.t1 - w.t0))))));
      const s = [...w.w].slice(0, shown).join('');
      word(ctx, s, x, y, Lay.size, 800, C.white, { alpha: 1 - out, dy: -out * 60, w: 0 });
      ctx.font = font(Lay.size, 800, DISPLAY); ctx.letterSpacing = `${Lay.track * Lay.size}px`;
      cx = x + ctx.measureText(s).width + Lay.size * 0.04; cyy = y - out * 60;
      ctx.letterSpacing = '0px';
    });
    if (caret && cx !== null && out < 0.5) {
      const done = t > L.t1 + 0.05;
      const blink = done ? (Math.floor(u * 2) % 2 === 0 ? 1 : 0.15) : 1;
      ctx.save(); ctx.globalAlpha *= blink * (1 - out); ctx.fillStyle = C.gold;
      rr(ctx, cx, cyy - Lay.size * 0.78, Lay.size * 0.075, Lay.size * 0.92, 4); ctx.fill(); ctx.restore();
    }
  };
  if (A.prev && A.prevOut < 1) draw(A.prev, E.inCubic(A.prevOut), false);
  draw(A.cur, A.out, true);
}

// ------------------------------------------------------------------ chop words + builds
function chopWords(ctx, t, ch, x, y, size, { stacked = false, end = 99, cx = null } = {}) {
  const out = prog(t, end, end + 0.2);
  if (out >= 1 || t < ch.t[0] - LEAD) return;
  ctx.font = font(size, 900, DISPLAY); ctx.letterSpacing = `${-0.03 * size}px`;
  const ws = ch.words.map((w) => ctx.measureText(w).width), sp = size * 0.26;
  ctx.letterSpacing = '0px';
  const total = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1);
  let xx = cx !== null ? cx - total / 2 : x;
  ch.words.forEach((w, j) => {
    const t0 = ch.t[j] - LEAD;
    const px = stacked ? x : xx, py = stacked ? y + j * size * 1.0 : y;
    xx += ws[j] + sp;
    if (t < t0) return;
    const k = spring(t - t0, SPRING.bouncy);
    const cur = t < (ch.t[j + 1] ?? ch.t[j] + 0.5) - LEAD;
    word(ctx, w, px, py, size, 900, cur ? C.gold : C.white, { alpha: clamp((t - t0) / 0.05) * (1 - out), s: lerp(stacked ? 1.3 : 1.5, 1, k), w: stacked ? 0 : ws[j], track: -0.03, dy: -out * 50 });
  });
}
function stutter(ctx, u, base, cy, { size = 250, alt = false } = {}) {
  const hits = STUTTER.map(([b, f]) => [b - 16 + base, f]);
  ctx.font = font(size, 900, DISPLAY); ctx.letterSpacing = `${-0.03 * size}px`;
  const AW = ctx.measureText('ALLE').width; ctx.letterSpacing = '0px';
  let last = -1;
  hits.forEach(([b], i) => { if (u >= b) last = i; });
  if (last < 0) return;
  const lb = hits[last][0];
  const k = spring((u - lb) * BEAT, SPRING.bouncy);
  const fast = hits[last][1];
  // ghosts of the previous hits climb away
  for (let g = Math.max(0, last - 3); g < last; g++) {
    const d = last - g;
    const sc = 1 - d * 0.08;
    const gx = alt ? (g % 2 ? 930 - AW * sc : 96) : CX - (AW * sc) / 2;
    const gy = cy - d * size * 0.62 * (fast ? 0.7 : 1);
    word(ctx, 'ALLE', gx, gy, size * sc, 900, C.white, { alpha: 0.42 / d, stroke: ['rgba(255,255,255,0.9)', 3], shadow: 0, w: AW * sc, track: -0.03 });
  }
  const s = fast ? lerp(0.85, 1.25, (last - 4) / 3) : 1;
  const px = alt && !fast ? (last % 2 ? 930 - AW : 96) : CX - (AW * s) / 2;
  word(ctx, 'ALLE', px, cy, size * s, 900, C.gold, { s: lerp(1.35, 1, k), w: AW * s, track: -0.03 });
}

// ------------------------------------------------------------------ backgrounds (made once)
function makeBokeh() {
  const c = document.createElement('canvas'); c.width = 1350; c.height = 2400;
  const g = c.getContext('2d');
  const lin = g.createLinearGradient(0, 0, 0, c.height);
  lin.addColorStop(0, '#04060C'); lin.addColorStop(0.45, '#0A1020'); lin.addColorStop(0.8, '#121B33'); lin.addColorStop(1, '#1A1A26');
  g.fillStyle = lin; g.fillRect(0, 0, c.width, c.height);
  // warm city glow low in the frame
  const glow = g.createRadialGradient(700, 2150, 50, 700, 2150, 1100);
  glow.addColorStop(0, 'rgba(255,170,90,0.20)'); glow.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = glow; g.fillRect(0, 0, c.width, c.height);
  const R = mulberry32(77);
  for (let i = 0; i < 130; i++) {
    const y = Math.pow(R(), 0.7) * c.height, x = R() * c.width;
    const r = 10 + Math.pow(R(), 2.4) * 95 * (0.6 + y / c.height);
    const pick = R();
    const col = pick < 0.58 ? [207, 224, 255] : pick < 0.93 ? [255, 180, 106] : [255, 96, 96];
    const a = (0.05 + R() * 0.24) * (r < 30 ? 1.6 : 1);
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(${col},${a * 0.55})`); rg.addColorStop(0.82, `rgba(${col},${a * 0.75})`); rg.addColorStop(0.95, `rgba(${col},${a})`); rg.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  const s = document.createElement('canvas'); s.width = c.width; s.height = c.height;
  const sg = s.getContext('2d'); sg.filter = 'blur(7px)'; sg.drawImage(c, 0, 0);
  return s;
}
function makeDrops() {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const R = mulberry32(19);
  for (let i = 0; i < 320; i++) {
    const y = Math.pow(R(), 0.8) * H, x = R() * W;
    const r = 2 + Math.pow(R(), 3) * 12;
    const e = 1 + R() * 0.35;
    g.save(); g.translate(x, y); g.scale(1, e);
    const rg = g.createRadialGradient(0, r * 0.2, 0, 0, 0, r);
    rg.addColorStop(0, 'rgba(0,0,0,0.18)'); rg.addColorStop(0.7, 'rgba(10,14,24,0.12)'); rg.addColorStop(1, 'rgba(220,230,255,0.16)');
    g.fillStyle = rg; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.arc(-r * 0.35, -r * 0.4, Math.max(0.6, r * 0.2), 0, 7); g.fill();
    g.restore();
  }
  return c;
}
function makeVignette() {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(W / 2, H * 0.47, H * 0.22, W / 2, H * 0.5, H * 0.72);
  rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(1, 'rgba(0,0,0,0.62)');
  g.fillStyle = rg; g.fillRect(0, 0, W, H);
  const top = g.createLinearGradient(0, 0, 0, 260); top.addColorStop(0, 'rgba(0,0,0,0.45)'); top.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = top; g.fillRect(0, 0, W, 260);
  return c;
}
function makeArt() {
  const c = document.createElement('canvas'); c.width = 800; c.height = 800;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(330, 300, 40, 400, 400, 640);
  rg.addColorStop(0, '#1C2440'); rg.addColorStop(1, '#05070D');
  g.fillStyle = rg; g.fillRect(0, 0, 800, 800);
  const cr = genCracks(360, 330, 5, { n: 9, rMin: 300, rMax: 620, rings: [40, 100, 180] });
  g.save(); g.scale(1, 1); drawCracks(g, cr, 1, 1, { glint: 0.6 }); g.restore();
  g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 600, 800, 200);
  g.font = font(40, 600, 'UI'); g.letterSpacing = '6px'; g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillText('ALLE RISSE HEILEN', 52, 92);
  g.letterSpacing = '-3px'; g.font = font(96, 900, DISPLAY); g.fillStyle = '#fff';
  g.fillText('ZAEVEN', 48, 700); g.font = font(52, 800, DISPLAY); g.letterSpacing = '2px'; g.fillStyle = GOLD;
  g.fillText('REMIX', 52, 758);
  g.letterSpacing = '0px';
  return c;
}
function makeArtBg() {
  const c = document.createElement('canvas'); c.width = 270; c.height = 480;
  const g = c.getContext('2d');
  g.filter = 'blur(26px) saturate(1.3)'; g.drawImage(ART, -260, -40, 800, 800);
  g.filter = 'none'; g.fillStyle = 'rgba(5,7,13,0.45)'; g.fillRect(0, 0, 270, 480);
  return c;
}
function makeGrain(seed) {
  const c = document.createElement('canvas'); c.width = 540; c.height = 960;
  const g = c.getContext('2d'); const im = g.createImageData(540, 960); const R = mulberry32(seed);
  for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (R() - 0.5) * 110; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  return c;
}

// ------------------------------------------------------------------ scene state as functions of u
function zoomAt(u) {
  const Z = [[0, 16, 1.0, 1.06, E.linear], [16, 24, 1.06, 1.26, E.inQuad], [24, 56, 1.02, 1.1, E.linear], [56, 72, 1.1, 1.03, E.inOutSine],
    [72, 88, 1.03, 1.06, E.linear], [88, 96, 1.04, 1.3, E.inQuad], [96, 128, 1.02, 1.12, E.linear], [128, 144, 1.12, 1.02, E.inOutSine], [144, 151, 1.02, 1.05, E.outCubic]];
  for (const [a, b, z0, z1, e] of Z) if (u < b) return z0 * (z1 / z0) ** e(prog(u, a, b));
  return 1.05;
}
const lockA = (u) => kf(u, [[0, 1], [15.2, 1], [16.6, 0], [56, 0], [57.2, 0.8], [70.8, 0.8], [71.6, 0], [128, 0], [129.2, 0.8], [143.4, 0.8], [144, 1], [151, 1]], E.inOutCubic);
// widget offset: 0 = in place, 1 = gone below
const widgetOff = (u) => {
  if (u < 16) return 0;
  if (u < 56) return E.inCubic(prog(u, 15.6, 16.8));
  if (u < 72) return 1 - spring((u - 56) * BEAT, SPRING.gentle);
  if (u < 128) return 1;
  return 1 - spring((u - 128) * BEAT, SPRING.gentle);
};
const playerE = (u) => (u < 71.2 || u >= 88 ? 0 : spring((u - 71.2) * BEAT, { stiffness: 210, damping: 26 }));
const spreadA = (u) => (u < 20.3 ? 0 : u < 24 ? 0.015 + 0.05 * E.inQuad(prog(u, 20.3, 24)) : 0.065 + 0.935 * E.outExpo(prog(u, 24, 24.8)));
const spreadB = (u) => (u < 96 ? 0 : 0.03 + 0.97 * E.outExpo(prog(u, 96, 96.8)));
function goldFrom(u, t, sec, startU, endU, from, to) {
  // the gold follows the sung "heil'n": it grows while each one is held
  const ls = lines(sec);
  const keys = [[startU, from]];
  const hs = [];
  ls.forEach((L) => L.words.forEach((w) => { if (/^heil/.test(w.w)) hs.push(w); }));
  const step = (to - from) / Math.max(1, hs.length);
  let v = from;
  hs.forEach((w) => { keys.push([w.t0 / BEAT, v]); v += step; keys.push([(w.t1 + 0.2) / BEAT, v]); });
  keys.push([endU, to]);
  return kf(u, keys, E.inOutSine);
}

// ------------------------------------------------------------------ the iOS frame
function lockScreen(ctx, u, a) {
  if (a <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = a;
  const s = lerp(0.92, 1, a);
  ctx.translate(540, 470); ctx.scale(s, s); ctx.translate(-540, -470 - (1 - a) * 60);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,0.86)'; ctx.font = F(46, 600);
  ctx.fillText('Donnerstag, 10. Dezember', 540, 340);
  ctx.font = font(262, 700, DISPLAY); ctx.letterSpacing = '-6px';
  ctx.fillStyle = 'rgba(255,255,255,0.93)';
  ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 40;
  ctx.fillText('02:47', 540, 590);
  ctx.letterSpacing = '0px';
  ctx.restore();
}
function widget(ctx, u, t, off, paused = 0) {
  if (off >= 1) return;
  const x = 72, w = 858, h = 400, y = 1090 + off * 800;
  ctx.save();
  ctx.globalAlpha *= 1 - off * 0.6;
  glass(ctx, BG, (c) => rr(c, x, y, w, h, 64), { tint: 'rgba(16,18,26,0.5)' });
  ctx.save(); rr(ctx, x + 36, y + 36, 150, 150, 26); ctx.clip(); ctx.drawImage(ART, x + 36, y + 36, 150, 150); ctx.restore();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#fff'; ctx.font = F(44, 600); ctx.fillText('Alle Risse heilen', x + 216, y + 100);
  ctx.fillStyle = 'rgba(255,255,255,0.62)'; ctx.font = F(38, 400); ctx.fillText('Olson · ZAEVEN Remix', x + 216, y + 152);
  const el = START_S + t;
  scrubber(ctx, x + 36, y + 238, w - 72, el / REMIX_LEN, mmss(el), '−' + mmss(REMIX_LEN - el), { h: 10, font: F(26, 500) });
  const cy = y + 336;
  glyphs.skip(ctx, x + w / 2 - 190, cy, 58, '#fff', -1);
  playPause(ctx, x + w / 2, cy, 66, '#fff', paused);
  glyphs.skip(ctx, x + w / 2 + 190, cy, 58, '#fff', 1);
  ctx.restore();
}
function player(ctx, u, t, e, kick) {
  if (e <= 0.001) return;
  // grows out of the lock-screen card
  const r0 = [72, 1090, 858, 400, 64], r1 = [0, 0, W, H, 0];
  const r = r0.map((v, i) => lerp(v, r1[i], clamp(e)));
  const ts = E.inOutCubic(prog(u, 86, 87.6));                  // tape stop = pause
  ctx.save();
  rr(ctx, r[0], r[1], r[2], r[3], r[4]); ctx.clip();
  ctx.drawImage(ARTBG, r[0], r[1], r[2], r[3]);
  ctx.fillStyle = 'rgba(5,7,13,0.35)'; ctx.fillRect(r[0], r[1], r[2], r[3]);
  const ca = clamp((e - 0.45) / 0.45);
  if (ca > 0) {
    ctx.globalAlpha = ca;
    ctx.translate(0, ts * 40);
    // artwork: pumps with the kick, shrinks on pause
    const as = 780 * (1 + 0.025 * kick * (1 - ts)) * lerp(1, 0.8, ts);
    const ax = 540 - as / 2 - 25, ay = 290 + (780 - as) / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 20;
    rr(ctx, ax, ay, as, as, 34); ctx.fillStyle = '#000'; ctx.fill();
    ctx.restore();
    ctx.save(); rr(ctx, ax, ay, as, as, 34); ctx.clip(); ctx.drawImage(ART, ax, ay, as, as);
    // live visualizer across the artwork's foot, from the real spectrum
    const sp = specAt(t), n = 16, bw = as / n;
    ctx.fillStyle = 'rgba(242,196,109,0.85)';
    for (let i = 0; i < n; i++) {
      const v = Math.pow(sp[i], 1.6) * (1 - ts);
      const bh = 8 + v * as * 0.16;
      rr(ctx, ax + i * bw + bw * 0.22, ay + as * 0.68 - bh, bw * 0.56, bh, bw * 0.2); ctx.fill();
    }
    ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#fff'; ctx.font = font(66, 800, DISPLAY); ctx.letterSpacing = '-1.5px';
    ctx.fillText('Alle Risse heilen', 125, 1185); ctx.letterSpacing = '0px';
    ctx.fillStyle = 'rgba(255,255,255,0.62)'; ctx.font = F(44, 500); ctx.fillText('Olson · ZAEVEN Remix', 125, 1245);
    const el = START_S + t;
    scrubber(ctx, 125, 1320, 780, el / REMIX_LEN, mmss(el), '−' + mmss(REMIX_LEN - el), { h: 12, font: F(28, 500) });
    glyphs.skip(ctx, 300, 1460, 80, '#fff', -1);
    playPause(ctx, 515, 1460, 96, '#fff', ts);
    glyphs.skip(ctx, 730, 1460, 80, '#fff', 1);
    // the chops answer the lead: big words over the artwork
    chopWords(ctx, t, CHOPS.lead1, 0, 590, 118, { cx: 515, end: 32.9 });
    chopWords(ctx, t, CHOPS.lead2, 0, 590, 118, { cx: 515, end: 35.3 });
    if (ts > 0) { ctx.fillStyle = `rgba(0,0,0,${0.55 * ts})`; ctx.fillRect(-10, -100, W + 20, H + 200); }
  }
  ctx.restore();
}
function islandAt(ctx, u, t) {
  const c = kf(u, [[0, 0], [16, 0], [16.8, 1], [56, 1], [56.8, 0], [88, 0], [88.4, 1], [128, 1], [128.8, 0]], E.inOutCubic);
  const x = springKeys(u, [[0, 0], [15.9, 0.5], [18.1, 0], [20.15, 1], [23.55, 0]], { stiffness: 300, damping: 22 });
  const sp = specAt(t), bars = [sp[3], sp[6], sp[8], sp[10], sp[12]];
  island(ctx, {
    c: Math.max(c, clamp(x * 2)), x: clamp(x, 0, 1.08), art: ART, bars, ca: u < 19 ? clamp((x - 0.3) / 0.15) : clamp((x - 0.6) / 0.3),
    draw: (g, r) => {
      if (u < 19) {
        // the chop comes in like a call
        g.drawImage(ART, r[0] + 30, r[1] + r[3] / 2 - 60, 120, 120);
        g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = F(32, 500); g.fillText('Olson · ZAEVEN Remix', r[0] + 176, r[1] + r[3] / 2 - 34);
        const k = t > 6.3 ? 1 : 0;
        g.fillStyle = '#fff'; g.font = font(54, 800, DISPLAY); g.globalAlpha *= k;
        g.fillText('„Alle Risse heil’n“', r[0] + 176, r[1] + r[3] / 2 + 26);
      } else {
        // the shout: a live activity with the voice's own level
        const sh = SHOUT[0];
        g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = F(30, 600); g.fillText('ZAEVEN · LIVE', r[0] + 60, r[1] + 126);
        const n = 22, bw = 14, bx = r[0] + r[2] - 60 - n * (bw + 8);
        for (let i = 0; i < n; i++) {
          const v = sp[4 + (i % 8)] * (0.5 + 0.5 * Math.abs(noise1(u * 6 + i * 0.7, 5)));
          const bh = 10 + v * 80;
          g.fillStyle = i / n < prog(t, sh.t, sh.t + 1.3) ? GOLD : 'rgba(255,255,255,0.35)';
          rr(g, bx + i * (bw + 8), r[1] + 126 - bh / 2, bw, bh, 7); g.fill();
        }
        g.font = font(100, 900, DISPLAY); g.letterSpacing = '-3px';
        const size = Math.min(112, Math.floor((100 * (r[2] - 110)) / g.measureText('HARDSTYLE ENERGY').width));
        g.font = font(size, 900, DISPLAY); g.letterSpacing = `${-0.03 * size}px`;
        const w1 = g.measureText('HARDSTYLE ').width, w2 = g.measureText('ENERGY').width;
        const x0 = r[0] + r[2] / 2 - (w1 + w2) / 2, by = r[1] + r[3] - 104;
        const k1 = t >= sh.t - LEAD ? spring(t - sh.t + LEAD, SPRING.bouncy) : 0, k2 = t >= sh.e - LEAD ? spring(t - sh.e + LEAD, SPRING.bouncy) : 0;
        g.textBaseline = 'alphabetic';
        if (k1 > 0) { g.save(); g.translate(x0 + w1 / 2, by - 40); g.scale(lerp(1.4, 1, k1), lerp(1.4, 1, k1)); g.fillStyle = t < sh.e - LEAD ? GOLD : '#fff'; g.fillText('HARDSTYLE', -w1 / 2, 40); g.restore(); }
        if (k2 > 0) { g.save(); g.translate(x0 + w1 + w2 / 2, by - 40); g.scale(lerp(1.4, 1, k2), lerp(1.4, 1, k2)); g.fillStyle = GOLD; g.fillText('ENERGY', -w2 / 2, 40); g.restore(); }
        g.letterSpacing = '0px';
      }
    },
  });
}

// ------------------------------------------------------------------ sections
function build2(ctx, u, t) {
  // the title words slam in a stack, ALLE stutters left/right, then HARDSTYLE / ENERGY fill the frame
  chopWords(ctx, t, CHOPS.build2, 96, 640, 200, { stacked: true, end: 35.85 });
  if (u >= 90 && u < 92.3) stutter(ctx, u, 88, 980, { size: 250, alt: true });
  const sh = SHOUT[1];
  if (t >= sh.t - LEAD) {
    const push = E.inExpo(prog(u, 95.2, 96));
    ctx.save();
    ctx.translate(CX, 960); ctx.scale(1 + push * 0.9, 1 + push * 0.9); ctx.translate(-CX, -960);
    ctx.globalAlpha *= 1 - push;
    for (const [str, t0, y, wmax] of [['HARDSTYLE', sh.t, 900, 840], ['ENERGY', sh.e, 1140, 840]]) {
      if (t < t0 - LEAD) continue;
      ctx.font = font(100, 900, DISPLAY); ctx.letterSpacing = '-3px';
      const size = Math.floor((100 * wmax) / ctx.measureText(str).width);
      ctx.font = font(size, 900, DISPLAY); ctx.letterSpacing = `${-0.03 * size}px`;
      const w = ctx.measureText(str).width; ctx.letterSpacing = '0px';
      const k = spring(t - t0 + LEAD, SPRING.bouncy);
      const cur = str === 'ENERGY' || t < sh.e - LEAD;
      word(ctx, str, CX - w / 2, y, size, 900, cur ? C.gold : C.white, { s: lerp(1.6, 1, k), w, track: -0.03 });
    }
    ctx.restore();
  }
}
function endCard(ctx, u, t) {
  const halo = ctx.createRadialGradient(CX, 860, 40, CX, 860, 520);
  halo.addColorStop(0, `rgba(5,7,13,${0.7 * clamp((u - 143.6) / 0.4)})`); halo.addColorStop(1, 'rgba(5,7,13,0)');
  ctx.fillStyle = halo; ctx.fillRect(0, 300, W, 1100);
  const k1 = spring((u - 144) * BEAT, SPRING.bouncy), k2 = spring((u - 144.6) * BEAT, SPRING.gentle);
  ctx.font = font(100, 900, DISPLAY); ctx.letterSpacing = '-3px';
  const size = Math.min(136, Math.floor((100 * 800) / ctx.measureText('Alle Risse heilen').width));
  ctx.font = font(size, 900, DISPLAY); ctx.letterSpacing = `${-0.03 * size}px`;
  const w = ctx.measureText('Alle Risse heilen').width; ctx.letterSpacing = '0px';
  const end = lines('end')[0];
  ctx.font = font(size, 900, DISPLAY); ctx.letterSpacing = `${-0.03 * size}px`;
  const sp = ctx.measureText(' ').width; ctx.letterSpacing = '0px';
  ctx.save();
  ctx.translate(CX, 820 - size * 0.36); ctx.scale(lerp(1.3, 1, k1), lerp(1.3, 1, k1)); ctx.translate(-CX, -(820 - size * 0.36));
  let x = CX - w / 2;
  ['Alle', 'Risse', 'heilen'].forEach((str, j) => {
    ctx.font = font(size, 900, DISPLAY); ctx.letterSpacing = `${-0.03 * size}px`;
    const ww = ctx.measureText(str).width; ctx.letterSpacing = '0px';
    const ew = end && end.words[j];
    const lit = ew && t >= ew.t0 - LEAD && t < (end.words[j + 1] ? end.words[j + 1].t0 - LEAD : ew.t1 + 0.3);
    word(ctx, str, x, 820, size, 900, lit ? C.gold : C.white, { alpha: clamp((u - 144) / 0.15), w: ww, track: -0.03 });
    x += ww + sp;
  });
  ctx.restore();
  ctx.save(); ctx.globalAlpha *= clamp(k2); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.font = F(52, 600); ctx.fillStyle = 'rgba(255,255,255,0.75)';
  const a = 'Olson  ·  ', b = 'ZAEVEN Remix';
  const wa = ctx.measureText(a).width, wb = ctx.measureText(b).width;
  ctx.textAlign = 'left';
  ctx.fillText(a, CX - (wa + wb) / 2, 920 + (1 - k2) * 30);
  ctx.fillStyle = C.gold; ctx.fillText(b, CX - (wa + wb) / 2 + wa, 920 + (1 - k2) * 30);
  ctx.restore();
}

// ------------------------------------------------------------------ frame
function background(g, u, t, kick) {
  g.fillStyle = C.bg0; g.fillRect(0, 0, W, H);
  const z = zoomAt(u) * (1 + 0.012 * kick);
  const fx = u >= 16 && u < 24 ? lerp(540, CRA.cx, prog(u, 16, 22)) : 540, fy = u >= 16 && u < 24 ? lerp(900, CRA.cy, prog(u, 16, 22)) : 900;
  g.save();
  g.translate(fx, fy); g.scale(z, z); g.translate(-fx, -fy);
  const dx = 26 * noise1(t * 0.13, 4), dy = 34 * noise1(t * 0.11, 7);
  g.drawImage(BOKEH, -135 + dx, -240 + dy);
  if (kick > 0.02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.3 * kick; g.drawImage(BOKEH, -135 + dx, -240 + dy); }
  g.restore();
  // rain on the glass, a few drops running down
  const pz = 1 + (z - 1) * 0.3;
  g.save(); g.translate(540, 960); g.scale(pz, pz); g.translate(-540, -960); g.drawImage(DROPS, 0, 0); g.restore();
  for (let i = 0; i < 11; i++) {
    const R = mulberry32(900 + i);
    const x = 40 + R() * 1000, sp = 70 + R() * 160, y0 = R() * 2400, r = 4 + R() * 5;
    const yy = ((y0 + sp * t + 50 * noise1(t * 0.7, i)) % 2400) - 240;
    const tr = g.createLinearGradient(x, yy - 220, x, yy);
    tr.addColorStop(0, 'rgba(255,255,255,0)'); tr.addColorStop(1, 'rgba(220,230,255,0.13)');
    g.strokeStyle = tr; g.lineWidth = r * 0.7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x + 3 * noise1(i, 3), yy - 220); g.lineTo(x, yy - r); g.stroke();
    g.fillStyle = 'rgba(10,14,24,0.35)'; g.beginPath(); g.ellipse(x, yy, r, r * 1.3, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(x - r * 0.35, yy - r * 0.45, r * 0.28, 0, 7); g.fill();
  }
  g.drawImage(VIG, 0, 0);
}

M.film({
  fonts: [font(100, 900, DISPLAY), font(100, 700, DISPLAY), font(40, 600, 'UI'), font(40, 400, 'UI')],
  hits: HITS,
  samples: 6,
  async init() {
    const [ly, sp, ks] = await Promise.all(['lyrics.json', 'assets/spectrum.json', 'assets/kicks.json'].map((p) => fetch(p).then((r) => r.json())));
    LY = splitLines(ly.lines.map((l) => ({ ...l, words: l.words.map((w) => ({ ...w, w: w.w.replace(/'/g, '’') })) })));
    SPEC = sp; KICKS = ks.t;
    BOKEH = makeBokeh(); DROPS = makeDrops(); VIG = makeVignette(); ART = makeArt(); ARTBG = makeArtBg();
    GRAIN = [11, 12, 13].map(makeGrain);
    BG = document.createElement('canvas'); BG.width = W; BG.height = H; BGX = BG.getContext('2d');
    CRA = genCracks(600, 900, 3, { n: 9, rMin: 480, rMax: 1150 });
    CRB = genCracks(330, 1180, 8, { n: 9, rMin: 480, rMax: 1150 });
  },
  draw(ctx, u, t) {
    const kick = kickAt(t);
    background(BGX, u, t, kick);
    ctx.save();
    // impacts shake the whole phone
    M.shake(ctx, u, 24, 30, 3, 0.2); M.shake(ctx, u, 96, 30, 5, 0.2); M.shake(ctx, u, 144, 14, 9, 0.2);
    if ((u >= 16 && u < 24) || (u >= 88 && u < 96)) ctx.translate(kick * 5 * noise1(u * 40, 2), kick * 5 * noise1(u * 40, 8));
    // iOS wake on the first frames: the screen comes up from 55 % and settles from 104 %
    const wake = spring(t, { stiffness: 140, damping: 20 });
    if (t < 1.2) { ctx.translate(540, 900); ctx.scale(lerp(1.04, 1, wake), lerp(1.04, 1, wake)); ctx.translate(-540, -900); }
    ctx.drawImage(BG, 0, 0);
    lockScreen(ctx, u, lockA(u));
    const off = widgetOff(u), pe = playerE(u);
    if (pe < 0.98) widget(ctx, u, t, off, u >= 149 ? 1 : 0);
    player(ctx, u, t, pe, kick);
    // the glass: A cracks at the first drop and heals in post 1, B at the final and heals in post 2
    const gA = u < 56 ? 0 : u < 72 ? goldFrom(u, t, 'post1', 56, 72, 0.04, 0.72) : kf(u, [[72, 0.72], [96, 1]], E.inOutSine);
    const gB = u < 128 ? 0 : goldFrom(u, t, 'post2', 128, 144, 0.04, 1);
    const glint = 0.5 + 0.5 * kick;
    const wave = u >= 144 ? (t - 57.6) * 1700 : -1;
    const ca = 1 - 0.45 * clamp(pe);
    drawCracks(ctx, CRA, spreadA(u), gA, { glint, wave, alpha: ca });
    drawCracks(ctx, CRB, spreadB(u), gB, { glint, wave, alpha: ca });
    // words
    if (u < 16.6) { ctx.save(); ctx.globalAlpha *= 1 - E.inCubic(prog(u, 15.8, 16.5)); stylePre(ctx, t, 860); ctx.restore(); }
    if (u >= 15.8 && u < 20.6) { ctx.save(); ctx.globalAlpha *= 1 - prog(u, 20.3, 20.6); stutter(ctx, u, 16, 1000); ctx.restore(); }
    if (u >= 24 && u < 56.4) styleStamp(ctx, t, 940, kick);
    if (u >= 55.6 && u < 72) styleKaraoke(ctx, t, 860, ['post1'], { appear: 0.55, alpha: 1 - E.inQuad(prog(u, 70.8, 71.3)) });
    if (u >= 88 && u < 96) build2(ctx, u, t);
    if (u >= 96 && u < 128.4) styleStack(ctx, u, t, kick);
    if (u >= 128 && u < 144) styleType(ctx, u, t, 860);
    if (u >= 144) endCard(ctx, u, t);
    ctx.restore();
    // chrome on top: island, status bar, home indicator
    islandAt(ctx, u, t);
    statusBar(ctx, '02:47');
    homeIndicator(ctx);
    if (t < 0.6) { ctx.fillStyle = `rgba(0,0,0,${0.45 * (1 - E.outCubic(t / 0.6))})`; ctx.fillRect(0, 0, W, H); }
    // the two structural flashes
    for (const f of [24, 96]) if (u >= f && u < f + 1.5) { ctx.fillStyle = `rgba(255,248,235,${0.8 * Math.exp(-(u - f) / 0.2)})`; ctx.fillRect(0, 0, W, H); }
    // last 0.4 s settle down
    if (t > 59.6) { ctx.fillStyle = `rgba(0,0,0,${0.5 * prog(t, 59.6, 60)})`; ctx.fillRect(0, 0, W, H); }
  },
  post(ctx, u, t) {
    const g = GRAIN[Math.floor(t * 24) % 3];
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.09;
    const ox = Math.floor(M.hash01(Math.floor(t * 24), 4) * 200), oy = Math.floor(M.hash01(Math.floor(t * 24), 6) * 300);
    ctx.drawImage(g, -ox, -oy, W + 400, H + 600);
    ctx.restore();
  },
});
