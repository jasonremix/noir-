// 365 (ZAEVEN Slap House Remix) – Lyric Video. Pure function of time: window.seek(t) paints frame t.
// The look is iOS dark mode, Maps + Messages (docs/style_guide.md); the plan is docs/shotlist.md.
// Clocks: shots and accents on the 126 BPM grid (beat = 60/126 s, bar 1 at 0.000 s), every lyric word
// on its sung time from lyrics.json (tools/align_de.py against the separated vocal).
import * as M from './lib/motion.js';
import { loadCity, drawMap, makeProj, project, routeAt } from './lib/map.js';
import {
  PW, IOS, F, wrapWords, rr, bubblePath, blueFill, icon, statusBar, homeIndicator, glass, messagesHeader,
  HEADER_H, keyboard, typingBubble, inkFill, grabber, mapButtons, puck, contactPin, carTop,
} from './lib/ios.js';

const { W, H, FORMAT, E, clamp, lerp, prog, spring, hash01 } = M;
const BEAT = 60 / 126;
const T = (u) => u * BEAT;

// ------------------------------------------------------------------ geometry
// The iOS screen is 393 pt wide and PH pt tall (the 9:16 frame at 2.748 px/pt). In 16:9 the same
// screen floats as a pane left of centre and the map runs edge to edge behind it.
const PORT = FORMAT.portrait;
const PH = 698.7;
const SCR = PORT ? { x: 0, y: 0, s: W / PW } : { x: 205, y: 40, s: 1000 / PH };
SCR.w = PW * SCR.s; SCR.h = PH * SCR.s;
const MS = PORT ? SCR.s : 1.6;                       // px per pt for things drawn on the map
const MAPCX = PORT ? W / 2 : SCR.x + SCR.w + (W - SCR.x - SCR.w) / 2;
const mapVP = (cyFrac = 0.5) => ({ x: 0, y: 0, w: W, h: H, cx: MAPCX, cy: PORT ? H * cyFrac : H * 0.5 });

// springs (seconds)
const SP = { stiffness: 260, damping: 26 };          // iOS default: ~0.35 s, a hair of overshoot
const SHEET = { stiffness: 200, damping: 24 };
const POP = { stiffness: 420, damping: 19 };          // things that land (tapback, pin)
const SOFT = { stiffness: 90, damping: 19 };          // critically damped camera-ish
const sp = (t, t0, cfg = SP) => spring(t - t0, cfg);
const smooth = (t, a, b) => E.inOutCubic(prog(t, a, b));
const logLerp = (a, b, p) => a * (b / a) ** p;

// ------------------------------------------------------------------ data
let CITY, LY, ENV, SB = 0;
const env = (t) => (ENV ? ENV.v[Math.max(0, Math.min(ENV.v.length - 1, Math.round(t * 100)))] : 0);
const clock = (t) => { const m = 41 + Math.floor((t + 18) / 60); return `23:${String(m).padStart(2, '0')}`; };

// display form of a sung word: the 25-letter number reads as the title does
const disp = (w) => w.replace(/^Dreihundertfünfundsechzig/, '365');
// words of a lyric line for display: [{text, t0, t1, ink}]
const wordCache = new Map();
function words(i) {
  if (wordCache.has(i)) return wordCache.get(i);
  const L = LY[i];
  let ws = L.words.map((w) => ({ text: disp(w.w), t0: w.t0, t1: w.t1, ink: false }));
  if (i === 22) { ws[2].ink = true; ws[3].ink = true; }            // [undeutlich] in the transcript
  if (i === 16) {                                                    // [undeutlich] after "Kopf,"
    const k = ws.findIndex((w) => w.text.startsWith('Kopf'));
    ws.splice(k + 1, 0, { text: 'xxxxx', t0: ws[k].t1, t1: ws[k + 1].t0, ink: true });
  }
  wordCache.set(i, ws);
  return ws;
}
// sub-ranges of line 17 as two messages
const PART = { '17a': [17, 0, 3], '17b': [17, 3, 6] };
function partWords(id) {
  if (typeof id === 'number') return words(id);
  const [i, a, b] = PART[id];
  return words(i).slice(a, b).map((w, k, arr) => ({ ...w, text: w.text.replace(/^„/, '').replace(/“$/, '') }));
}

// ------------------------------------------------------------------ bubbles
const BFS = 28.5, BLH = 35, BPX = 15, BPY = 9.5, BMAX = 0.8 * PW - 2 * BPX, BR = 22;
const bfont = F(BFS, 400);
function bubbleLayout(ctx, id) {
  const ws = partWords(id);
  const lines = wrapWords(ctx, ws.map((w) => w.text), bfont, BMAX);
  const iw = Math.max(...lines.map((l) => l.width));
  return { ws, lines, w: iw + 2 * BPX, h: lines.length * BLH + 2 * BPY };
}
// draw a lyric bubble whose top-left is (x, y) in pt; karaoke = dim words not yet sung
function drawBubble(ctx, t, id, x, y, { side = 'me', tail = true, karaoke = true, alpha = 1, shadow = false, L = null } = {}) {
  L = L || bubbleLayout(ctx, id);
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4; }
  bubblePath(ctx, x, y, L.w, L.h, BR, side, tail);
  ctx.fillStyle = side === 'me' ? blueFill(ctx, y, L.h) : IOS.gray;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.font = bfont; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  L.lines.forEach((ln, li) => {
    for (const wd of ln.words) {
      const w = L.ws[wd.i];
      const sung = !karaoke || t >= w.t0 - 0.04;
      const bx = x + BPX + wd.x, by = y + BPY + BLH * li + BLH * 0.74;
      if (w.ink) { inkFill(ctx, bx, by - BFS * 0.78, wd.ww, BFS * 0.95, t, 11 + wd.i); continue; }
      const k = karaoke ? clamp((t - (w.t0 - 0.04)) / 0.09) : 1;
      ctx.fillStyle = `rgba(255,255,255,${sung ? 0.42 + 0.58 * k : 0.42})`;
      ctx.fillText(wd.w, bx, by);
    }
  });
  ctx.restore();
  return L;
}

// ------------------------------------------------------------------ transcript (one conversation, the whole film)
// kind: me (lyric id), num (365 bubble), meMap/youMap (location), typing, stamp
const TX = [
  { kind: 'stamp', text: 'Heute 23:41', t: 10.63 },
  { kind: 'me', id: 0, t: 10.63, from: 'field' },
  { kind: 'me', id: 1, t: 14.55, from: 'field' },
  { kind: 'me', id: 2, t: 18.54, from: 'field' },
  { kind: 'me', id: 3, t: 22.3, from: 'field' },
  { kind: 'typing', t: 24.29, out: 25.42 },
  { kind: 'num', t: 25.78 },
  { kind: 'me', id: 8, t: 37.93, fx: 'slam', land: T(80) },
  { kind: 'me', id: 9, t: 40.93, fx: 'echo' },
  { kind: 'me', id: 10, t: 44.93, fx: 'lasers' },
  { kind: 'me', id: 11, t: 48.86, fx: 'loud' },
  { kind: 'meMap', t: T(112) },
  { kind: 'youMap', t: 68.3 },
  { kind: 'youMap2', t: 76.95 },
  { kind: 'me', id: 13, t: 70.78, from: 'field' },
  { kind: 'me', id: 14, t: 74.6, from: 'field' },
  { kind: 'me', id: 15, t: 78.25, from: 'field' },
  { kind: 'me', id: '17a', t: 82.3 },
  { kind: 'me', id: '17b', t: 83.26 },
  { kind: 'me', id: 25, t: 106.22, heart: T(224) },
  { kind: 'me', id: 26, t: 109.6 },
  { kind: 'me', id: 27, t: 113.66 },
  { kind: 'me', id: 28, t: 117.52 },
  { kind: 'typing', t: 143.85, out: 146.15 },
  { kind: 'typing', t: 155.2, out: 157.85 },
];
TX.sort((a, b) => a.t - b.t);                      // one conversation, in time order
// read receipts under the newest sent message
const READ = [[23.81, 'Gelesen 23:41'], [147.2, 'Gelesen 23:44']];

// field typing: which line is in the input field at time t, and in which mode
const FIELD = [
  { id: 0, a: 7.0, send: 10.63, mode: 'type' }, { id: 1, a: 10.64, send: 14.55, mode: 'type' },
  { id: 2, a: 14.56, send: 18.54, mode: 'type' }, { id: 3, a: 18.55, send: 22.3, mode: 'type' },
  { id: 13, a: 69.0, send: 70.78, mode: 'dictate' }, { id: 14, a: 70.79, send: 74.6, mode: 'dictate' },
  { id: 15, a: 74.61, send: 78.25, mode: 'dictate' },
];
const FFS = 27, FLH = 33;
const ffont = F(FFS, 400);
// characters of a typed line visible at t, plus the key being pressed
function typedState(id, t, mode) {
  const ws = words(id);
  const out = [];
  let press = null, pressK = 0;
  for (const w of ws) {
    const a = w.t0 - 0.04, dur = Math.max(0.1, w.t1 - w.t0);
    if (t < a) break;
    const text = w.ink ? '' : w.text;
    if (mode === 'dictate') { out.push({ text, k: clamp((t - a) / 0.16) }); continue; }
    const n = text.length;
    const shown = Math.min(n, Math.floor(((t - a) / dur) * n) + 1);
    out.push({ text: text.slice(0, shown), k: 1 });
    if (shown <= n) {
      const ci = Math.min(n - 1, shown - 1), tc = a + (ci / n) * dur;
      press = text[ci]; pressK = clamp(1 - (t - tc) / 0.11);
    }
  }
  return { parts: out, press, pressK };
}
function fieldLines(ctx, parts) {
  const ws = parts.map((p) => p.text).filter((s) => s.length);
  if (!ws.length) return [];
  const L = wrapWords(ctx, ws, ffont, 245);
  return L.map((ln) => ({ width: ln.width, words: ln.words.map((w) => ({ text: w.w, x: w.x, k: parts.filter((p) => p.text.length)[w.i].k })) }));
}

// ------------------------------------------------------------------ offscreen backdrop for glass
let OFF, OCTX;
function off() { OCTX.setTransform(1, 0, 0, 1, 0, 0); OCTX.globalAlpha = 1; OCTX.filter = 'none'; return OCTX; }

// screen transform for a surface: dx in pt, uniform scale about the screen centre
function surfaceMatrix(tr = {}) {
  const s = SCR.s * (tr.scale ?? 1);
  const cx = SCR.x + SCR.w / 2, cy = SCR.y + SCR.h / 2;
  const x0 = cx - (PW / 2) * s + (tr.dx ?? 0) * SCR.s, y0 = cy - (PH / 2) * s + (tr.dy ?? 0) * SCR.s;
  return { s, x0, y0, rect: { x: x0, y: y0, w: PW * s, h: PH * s } };
}
const applyM = (ctx, m) => { ctx.translate(m.x0, m.y0); ctx.scale(m.s, m.s); };

// ================================================================== MESSAGES
function msgLayoutHeights(ctx, item) {
  if (item._h) return item._h;
  let h = 0;
  if (item.kind === 'stamp') h = 30;
  else if (item.kind === 'me') { const L = bubbleLayout(ctx, item.id); item._L = L; h = L.h; }
  else if (item.kind === 'num') h = 96;
  else if (item.kind === 'meMap' || item.kind === 'youMap' || item.kind === 'youMap2') h = 214;
  else if (item.kind === 'typing') h = 50;
  item._h = h;
  return h;
}

// keyboard height in the conversation (always up once the chat is open)
const KBH = 262;
function kbShown(t) { return sp(t, 6.95, SHEET) - sp(t, 147.3, SHEET); }
// final instrumental: flicking back through the whole conversation, then back down when she types
const FLICKS = [[T(310), 520], [T(314), 640], [T(318), 650], [T(322), 640]];
function scrollAt(t) {
  let y = 0;
  for (const [t0, d] of FLICKS) if (t > t0) y += d * (1 - Math.exp(-(t - t0) / 0.32));
  return y * (1 - sp(t, 154.95, { stiffness: 150, damping: 25 }));
}
let SCROLL = 0;

function drawMessages(ctx, t, tr = {}, { fieldOverride = null } = {}) {
  const m = surfaceMatrix(tr);
  // ---- content into the backdrop canvas
  const o = off();
  o.clearRect(0, 0, W, H);
  o.save();
  o.beginPath(); o.roundRect(m.rect.x, m.rect.y, m.rect.w, m.rect.h, (tr.radius ?? (PORT ? 0 : 55)) * m.s); o.clip();
  applyM(o, m);
  o.fillStyle = '#000'; o.fillRect(0, 0, PW, PH);

  // input field state
  const kb = kbShown(t);
  const kbTop = PH - KBH * kb;
  let fld = null;
  for (const f of FIELD) if (t >= f.a && t < f.send + 0.5) fld = f;
  let flines = [], press = null, pressK = 0, sendK = 0;
  if (fld && t < fld.send) {
    const st = typedState(fld.id, t, fld.mode);
    flines = fieldLines(o, st.parts); press = st.press; pressK = st.pressK;
    sendK = clamp(1 - (fld.send - t) / 0.12);
  }
  // field height eases between line counts
  const nl = Math.max(1, flines.length);
  const fieldH = 22 + nl * FLH;
  const inputBottom = kbTop - 30 * (1 - kb);        // home-indicator inset when the keyboard is down
  const inputTop = inputBottom - fieldH - 16;
  SCROLL = scrollAt(t);

  // ---- transcript, stacked from the bottom
  const items = TX.filter((it) => t >= it.t && !(it.kind === 'typing' && t > it.out + 0.4));
  const bottom = inputTop - 12;
  let y = bottom;
  let lastMe = null;
  // the read-receipt line under the newest sent message
  const read = READ.filter(([rt]) => t >= rt).pop();
  for (let k = items.length - 1; k >= 0; k--) {
    const it = items[k];
    if (it.kind === 'me' || it.kind === 'num' || it.kind === 'meMap') { if (!lastMe) lastMe = it; }
  }
  const newest = items.filter((it) => it.kind !== 'typing').pop();
  const status = lastMe ? (read && read[0] > lastMe.t ? read[1] : 'Zugestellt') : null;
  const statusK = lastMe ? sp(t, lastMe.t + 0.25) * (newest && isYou(newest.kind) ? 1 - sp(t, newest.t) : 1) : 0;
  if (status) y -= 22 * statusK;
  LOC_RECT = {};
  const pos = [];
  for (let k = items.length - 1; k >= 0; k--) {
    const it = items[k];
    const h = msgLayoutHeights(o, it);
    let kIn = sp(t, it.t);
    if (it.kind === 'typing') kIn = sp(t, it.t, POP) * (1 - sp(t, it.out, SP));
    if (it.fx === 'slam') kIn = clamp((t - it.t) / Math.max(0.01, it.land - it.t));
    const nxt = items[k + 1];
    const gap = nxt ? (isYou(nxt.kind) !== isYou(it.kind) ? 12 : 4) : 0;
    y -= (h + gap) * Math.min(1, kIn);
    pos.push({ it, y, h, kIn });
    if (y + SCROLL < -300) break;
  }
  // slam shakes the whole conversation when it lands
  const slam = TX.find((it) => it.fx === 'slam');
  let shake = 0;
  if (t > slam.land) shake = 9 * Math.exp(-(t - slam.land) / 0.11) * Math.sin((t - slam.land) * 70);
  o.translate(0, shake + SCROLL);
  SHAKE_Y = shake + SCROLL; LASER_AT = null;
  for (const p of pos) drawItem(o, t, p, { fieldTop: inputTop, flines });
  if (status && lastMe) {
    o.save(); o.globalAlpha = statusK; o.font = F(13, 500); o.fillStyle = IOS.sec; o.textAlign = 'right'; o.textBaseline = 'alphabetic';
    o.fillText(status, PW - 18, bottom - 4); o.restore();
  }
  o.restore();

  // ---- composite + chrome on the main canvas
  ctx.drawImage(OFF, 0, 0);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(m.rect.x, m.rect.y, m.rect.w, m.rect.h, (tr.radius ?? (PORT ? 0 : 55)) * m.s); ctx.clip();
  applyM(ctx, m);
  messagesHeader(ctx, OFF, 'Du', { time: clock(t) });
  // input bar
  inputBarDraw(ctx, t, inputTop, inputBottom, fieldH, flines, fld, sendK);
  if (kb > 0.001) keyboard(ctx, kbTop, { press: fld && fld.mode === 'type' ? press : null, pressK, upper: false });
  homeIndicator(ctx, PH);
  // screen effects ("Mit Effekt senden") play over the whole screen
  drawEffects(ctx, t);
  if (tr.dim) { ctx.fillStyle = `rgba(0,0,0,${tr.dim})`; ctx.fillRect(0, 0, PW, PH); }
  ctx.restore();
  if (!PORT) paneEdge(ctx, m, tr);
  return m;
}

function paneEdge(ctx, m, tr) {
  ctx.save();
  ctx.beginPath(); ctx.roundRect(m.rect.x, m.rect.y, m.rect.w, m.rect.h, (tr.radius ?? 55) * m.s);
  ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}

function inputBarDraw(ctx, t, top, bottom, fieldH, flines, fld, sendK) {
  glass(ctx, OFF, (c) => { c.beginPath(); c.rect(-1, top, PW + 2, PH - top + 2); }, { edge: false });
  ctx.save();
  ctx.fillStyle = IOS.sep; ctx.fillRect(0, top, PW, 0.6);
  const cy = bottom - 8 - 21;
  ctx.fillStyle = IOS.fill2; ctx.beginPath(); ctx.arc(30, cy, 19, 0, 7); ctx.fill();
  icon.plus(ctx, 30, cy, 22, '#C7C7CC');
  const fx = 56, fw = PW - fx - 12, fy = top + 8;
  rr(ctx, fx, fy, fw, fieldH, 21);
  ctx.strokeStyle = '#3A3A3C'; ctx.lineWidth = 1.2; ctx.stroke();
  const dict = fld && fld.mode === 'dictate' && t < fld.send;
  if (dict) { ctx.save(); rr(ctx, fx, fy, fw, fieldH, 21); ctx.clip(); ctx.fillStyle = 'rgba(10,132,255,0.10)'; ctx.fillRect(fx, fy, fw, fieldH); ctx.restore(); }
  if (flines.length) {
    ctx.font = ffont; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    flines.forEach((ln, i) => {
      for (const wd of ln.words) {
        ctx.fillStyle = dict ? `rgba(255,255,255,${0.25 + 0.75 * wd.k})` : '#fff';
        ctx.fillText(wd.text, fx + 14 + wd.x, fy + 11 + FLH * (i + 1) - 8);
      }
    });
    const last = flines[flines.length - 1];
    if (!dict) {
      const blink = (Math.floor(t * 2.2) % 2 === 0) ? 1 : 0.15;
      const ga = ctx.globalAlpha;
      ctx.fillStyle = IOS.blue; ctx.globalAlpha = ga * blink;
      ctx.fillRect(fx + 14 + last.width + 2, fy + 11 + FLH * (flines.length - 1) + 3, 2.4, FLH - 5);
      ctx.globalAlpha = ga;
    }
    const sx = fx + fw - 20, sy = fy + fieldH - 20;
    if (dict && t < fld.send - 0.22) dictWave(ctx, t, fx + fw - 62, sy);
    else {
      const k = dict ? sp(t, fld.send - 0.22, POP) : 1;
      ctx.fillStyle = IOS.blue; ctx.beginPath(); ctx.arc(sx, sy, 15 * k * (1 - 0.14 * sendK), 0, 7); ctx.fill();
      icon.arrowUp(ctx, sx, sy, 17 * k, '#fff');
    }
  } else {
    ctx.font = F(17, 400); ctx.fillStyle = IOS.ter; ctx.textBaseline = 'middle';
    ctx.fillText('iMessage', fx + 14, fy + fieldH / 2 + 1);
    icon.mic(ctx, fx + fw - 20, fy + fieldH / 2, 20, IOS.ter);
  }
  ctx.restore();
}

// dictation: the field's button turns into a live waveform of the voice (stop control)
function dictWave(ctx, t, x, cy) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,132,255,0.22)'; rr(ctx, x, cy - 15, 58, 30, 15); ctx.fill();
  const n = 9;
  for (let i = 0; i < n; i++) {
    const v = env(t - (n - 1 - i) * 0.045);
    const h = 3.5 + 20 * v * (0.8 + 0.2 * Math.sin(i * 2.3 + t * 11));
    ctx.fillStyle = IOS.blue;
    rr(ctx, x + 9 + i * 4.7, cy - h / 2, 2.6, h, 1.3); ctx.fill();
  }
  ctx.restore();
}

// one transcript row
function drawItem(ctx, t, p, { fieldTop, flines }) {
  const { it, y, h, kIn } = p;
  if (y + SCROLL > PH + 50 || y + SCROLL + h < -60) return;
  if (it.kind === 'stamp') {
    ctx.save(); ctx.globalAlpha = Math.min(1, kIn); ctx.font = F(13, 500); ctx.fillStyle = IOS.sec; ctx.textAlign = 'center';
    ctx.fillText(it.text, PW / 2, y + 20); ctx.restore(); return;
  }
  if (it.kind === 'typing') { typingBubble(ctx, 22, y + h - 2, t, clamp(kIn, 0, 1.2)); return; }
  if (it.kind === 'num') { drawNum(ctx, t, it, y, h); return; }
  if (it.kind === 'meMap' || it.kind === 'youMap' || it.kind === 'youMap2') { drawLocBubble(ctx, t, it, y, h); return; }
  // lyric bubble
  const L = it._L;
  const x = PW - 14 - L.w;
  let bx = x, by = y, sc = 1, al = 1;
  const karaoke = it.from !== 'field';
  if (it.from === 'field') {
    // rises out of the input field: starts where the typed text sat
    const k = sp(t, it.t);
    const fy0 = fieldTop + 8;
    by = lerp(fy0, y, k);
    bx = lerp(56 + 2, x, k);
    sc = lerp(FFS / BFS, 1, k);
  } else if (it.fx === 'slam') {
    const p0 = clamp((t - it.t) / (it.land - it.t));
    sc = t < it.land ? lerp(2.6, 1, E.inQuad(p0)) : 1 + 0.035 * Math.exp(-(t - it.land) / 0.08) * Math.cos((t - it.land) * 60);
    al = clamp(p0 * 2.5);
  } else if (it.fx === 'loud') {
    const dt = t - it.t;
    const big = dt < 0 ? 0 : (dt < 0.22 ? E.outCubic(dt / 0.22) : 1 - E.inOutCubic(clamp((dt - 0.5) / 0.32)));
    sc = 1 + 0.85 * big;
    bx += big * 3.5 * Math.sin(dt * 55);
    by = lerp(fieldTop, y, sp(t, it.t));
  } else {
    by = lerp(fieldTop, y, sp(t, it.t));
    sc = lerp(0.92, 1, sp(t, it.t));
  }
  ctx.save();
  // scale about the bubble's tail corner (bottom-right)
  const ax = bx + L.w, ay = by + L.h;
  ctx.translate(ax, ay); ctx.scale(sc, sc); ctx.translate(-ax, -ay);
  drawBubble(ctx, t, it.id, bx, by, { karaoke, alpha: al, L });
  if (it.heart) drawTapback(ctx, t, it.heart, bx, by);
  ctx.restore();
  if (it.fx === 'lasers') LASER_AT = { bx, by, sc, L, id: it.id, dy: SHAKE_Y };
}
let LASER_AT = null, SHAKE_Y = 0;

function drawTapback(ctx, t, th, bx, by) {
  const k = sp(t, th, POP);
  if (k <= 0) return;
  ctx.save();
  const cx = bx - 6, cy = by - 4;
  ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.fillStyle = IOS.gray; ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, 21, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(14, 16, 5, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(20, 23, 2.4, 0, 7); ctx.fill();
  icon.heart(ctx, 0, 1, 24 * (1 + 0.25 * Math.exp(-(t - th) / 0.12)), IOS.red);
  ctx.restore();
}

// the 365 bubble: an odometer rolls 000 -> 365 while "Dreihundertfünfundsechzig" is sung
function odometer(ctx, x, y, value, size, color, digits = 3, align = 'left') {
  ctx.save();
  ctx.font = F(size, 700, 'Display'); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
  const dw = size * 0.62;
  const x0 = align === 'center' ? x - (digits * dw) / 2 : x;
  ctx.beginPath(); ctx.rect(x0 - 4, y - size * 0.95, digits * dw + 8, size * 1.18); ctx.clip();
  for (let d = 0; d < digits; d++) {
    const pw = 10 ** (digits - 1 - d);
    let pos = Math.floor(value / pw);
    const below = value % pw;
    const roll = pw === 1 ? value - Math.floor(value) : Math.max(0, below - (pw - 1));
    pos = Math.floor(value / pw) % 10 + roll;
    const base = Math.floor(pos), fr = pos - base;
    for (const [dig, off] of [[base % 10, -fr], [(base + 1) % 10, 1 - fr]]) {
      ctx.fillStyle = color;
      ctx.fillText(String(dig), x0 + d * dw + dw / 2, y + off * size * 1.1);
    }
  }
  ctx.restore();
  return digits * dw;
}
function numValue(t, a, b) { const p = clamp((t - a) / (b - a)); return 365 * E.outCubic(p); }
function drawNum(ctx, t, it, y, h) {
  const L4 = words(4);
  const a = L4[0].t0 - 0.05, b = L4[0].t1, tageT = L4[1].t0 - 0.04;
  const w = 238, x = PW - 14 - w;
  const k = sp(t, it.t, { stiffness: 120, damping: 17 });       // "Gentle": grows from small
  ctx.save();
  const ax = x + w, ay = y + h;
  ctx.translate(ax, ay); ctx.scale(lerp(0.5, 1, k), lerp(0.5, 1, k)); ctx.translate(-ax, -ay);
  ctx.globalAlpha = clamp(k * 2);
  bubblePath(ctx, x, y, w, h, 28, 'me', true);
  ctx.fillStyle = blueFill(ctx, y, h); ctx.fill();
  const v = numValue(t, a, b);
  const dw = odometer(ctx, x + 20, y + h - 22, v, 64, '#fff');
  const tk = clamp((t - tageT) / 0.12);
  ctx.globalAlpha *= 0.42 + 0.58 * tk;
  ctx.font = F(BFS, 400); ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
  ctx.fillText('Tage.', x + 20 + dw + 10, y + h - 24);
  ctx.restore();
}

// location bubble with a live mini map
const isYou = (k) => k === 'typing' || k === 'youMap' || k === 'youMap2';
let LOC_RECT = {};
function drawLocBubble(ctx, t, it, y, h) {
  const me = it.kind === 'meMap';
  const w = 268, x = me ? PW - 14 - w : 14;
  const k = sp(t, it.t);
  const mh = h - 52;
  ctx.save();
  if (me) { ctx.translate(0, (1 - k) * 60); ctx.globalAlpha = clamp(k * 2); }
  bubblePath(ctx, x, y, w, h, 20, me ? 'me' : 'you', true);
  ctx.fillStyle = IOS.fill2; ctx.fill();
  ctx.save();
  rr(ctx, x, y, w, mh + 18, 20); ctx.clip();
  ctx.beginPath(); ctx.rect(x, y, w, mh); ctx.clip();
  { const m = ctx.getTransform(); LOC_RECT[it.kind] = { x: m.e + x * m.a, y: m.f + y * m.d, w: w * m.a, h: mh * m.d }; }
  miniMap(ctx, t, x, y, w, mh, me);
  ctx.restore();
  ctx.font = F(16, 600); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(me ? 'Mein Standort' : 'Du · Live-Standort', x + 14, y + mh + 22);
  ctx.font = F(13, 400); ctx.fillStyle = it.kind === 'youMap2' ? IOS.green : IOS.sec;
  ctx.fillText(me ? 'Wrangelkiez, Berlin' : it.kind === 'youMap2' ? 'unterwegs · Ankunft in 7 Min.' : 'Friedrichshain · jetzt', x + 14, y + mh + 40);
  ctx.restore();
}
// a map drawn inside the transcript: the shared element of the zoom transitions
function miniMap(ctx, t, x, y, w, h, me) {
  const m = ctx.getTransform();
  const px = m.a;                                   // px per pt (uniform)
  const X = m.e + x * px, Y = m.f + y * px;
  const vp = { x: X, y: Y, w: w * px, h: h * px, cx: X + (w * px) / 2, cy: Y + (h * px) / 2 };
  const c = me ? CITY.B : CITY.A;
  const cam = { x: c[0], y: c[1] - 40, zoom: THUMBZ * (px / SCR.s), bearing: 0, pitch: 0 };
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const P = drawMap(ctx, CITY, cam, vp, { labels: 1, labelScale: px * 0.85 });
  const [sx, sy] = project(P, null, c[0], c[1]);
  if (me) puck(ctx, sx, sy, 7 * px, t);
  else contactPin(ctx, sx, sy, 12 * px, 1);
  ctx.restore();
}

// ------------------------------------------------------------------ effects (Mit Effekt senden)
function drawEffects(ctx, t) {
  // ECHO: the message repeats itself all over the screen, copies rise and fade
  const echo = TX.find((it) => it.fx === 'echo');
  const de = t - echo.t;
  if (de > 0 && de < 2.4) {
    const L = echo._L;
    for (let i = 0; i < 30; i++) {
      const st = 0.12 + (i / 30) * 0.7 + hash01(i, 20) * 0.08;
      const life = clamp((de - st) / 1.25);
      if (life <= 0 || life >= 1) continue;
      const sc = 0.34 + hash01(i, 22) * 0.42;
      const x = -L.w * sc * 0.3 + hash01(i, 23) * (PW - L.w * sc * 0.4);
      const y0 = 70 + ((i * 0.618) % 1) * (PH - 150);
      const yy = y0 - E.outCubic(life) * 70;
      const pop = spring(de - st, POP);
      ctx.save();
      ctx.translate(x + (L.w * sc) / 2, yy + (L.h * sc) / 2); ctx.scale(sc * pop, sc * pop); ctx.translate(-L.w / 2, -L.h / 2);
      drawBubble(ctx, t, echo.id, 0, 0, { karaoke: false, alpha: clamp((1 - life) * 2.2), L, shadow: true });
      ctx.restore();
    }
  }
  // LASERS: the screen goes dark, beams sweep from below on every kick, the message stays lit
  const las = TX.find((it) => it.fx === 'lasers');
  const dl = t - las.t;
  if (dl > -0.05 && dl < 4.15) {
    const env0 = clamp(dl / 0.18) * clamp((4.15 - dl) / 0.45);
    ctx.save();
    ctx.fillStyle = `rgba(0,0,0,${0.72 * env0})`; ctx.fillRect(0, 0, PW, PH);
    ctx.globalCompositeOperation = 'lighter';
    const ub = t / BEAT;
    const kick = Math.exp(-((ub - Math.floor(ub)) * BEAT) / 0.13);
    const ox0 = [[-20, PH + 10], [PW + 20, PH + 10], [PW / 2, PH + 30]];
    for (let i = 0; i < 9; i++) {
      const [ox, oy] = ox0[i % 3];
      const base = i % 3 === 0 ? -0.95 : i % 3 === 1 ? -2.19 : -Math.PI / 2;
      const ang = base + 0.55 * Math.sin(t * (1.3 + 0.2 * i) + i * 2.1);
      const len = PH * 1.6;
      const ex = ox + Math.cos(ang) * len, ey = oy + Math.sin(ang) * len;
      const col = i % 2 ? '120,190,255' : '10,132,255';
      const a = env0 * (0.45 + 0.55 * kick);
      for (const [lw, al] of [[22, 0.16], [9, 0.32], [2.6, 1]]) {
        const g = ctx.createLinearGradient(ox, oy, ex, ey);
        g.addColorStop(0, `rgba(${lw < 3 ? '235,245,255' : col},${a * al})`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.strokeStyle = g; ctx.lineWidth = lw * (0.8 + 0.4 * kick); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ex, ey); ctx.stroke();
      }
    }
    ctx.restore();
    if (LASER_AT) {
      const { bx, by, sc, L, id, dy } = LASER_AT;
      ctx.save(); ctx.translate(0, dy);
      const ax = bx + L.w, ay = by + L.h;
      ctx.translate(ax, ay); ctx.scale(sc, sc); ctx.translate(-ax, -ay);
      drawBubble(ctx, t, id, bx, by, { L, shadow: true });
      ctx.restore();
    }
  }
}

// ================================================================== MAPS
// camera per time (all shots); returns { cam, cy } where cy is the target's height on screen (0..1)
let S_BRIDGE = 1700, OVER = null;
// the location bubble's map framing, as px per metre (same framing in pt in every format)
const THUMBZ = 1.8 * SCR.s / 2.748;
function carS(t) {
  return kfLin(t, [[78.5, 0], [91.43, 760], [106.67, 1420], [121.9, S_BRIDGE + 120], [137.14, 3180], [141.9, CITY.route.len - 2], [999, CITY.route.len - 2]]);
}
function kfLin(t, keys) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const [a, va] = keys[i - 1], [b, vb] = keys[i];
    // smooth speed changes: blend linear with a smoothstep inside each segment
    const p = (t - a) / (b - a), s = p * 0.7 + E.inOutSine(p) * 0.3;
    return va + (vb - va) * s;
  }
  return keys[keys.length - 1][1];
}
// unwrap headings so camera bearings never spin the long way round
const angLerp = (a, b, p) => { let d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; return a + d * p; };
function smoothHeading(s, span = 120) {
  // average direction over +-span metres: a camera heading that does not jerk at corners
  let x = 0, y = 0;
  for (let k = -4; k <= 4; k++) { const r = routeAt(CITY, s + (k * span) / 4); x += Math.sin(r.heading); y += Math.cos(r.heading); }
  return Math.atan2(x, y);
}

function camAt(t) {
  const B = CITY.B, A = CITY.A, R = CITY.route;
  const br = routeAt(CITY, S_BRIDGE);
  if (t < 30) {
    // A: arrive over the night city onto the blue dot
    const p = E.inOutSine(clamp(t / 6.3));
    return { cam: { x: lerp(br.x + 240, B[0] + 40, p), y: lerp(br.y - 160, B[1] - 60, p), zoom: logLerp(1.05, 2.3, p), bearing: lerp(-1.05, -0.32, p), pitch: lerp(1.0, 0.94, p) }, cy: 0.36 };
  }
  if (t < 53) {
    // D: navigation, following the route from her place, accelerating with the build
    const p = clamp((t - 30.0) / 8.1);
    const s = 160 + 1250 * (0.35 * p + 0.65 * p * p);
    const r = routeAt(CITY, s);
    return { cam: { x: r.x, y: r.y, zoom: 3.1 - 0.6 * p, bearing: smoothHeading(s), pitch: 1.08 }, cy: 0.66, s };
  }
  if (t < 68.8) {
    // F: from the thumbnail (top-down on me) into a flight up the route toward her, then overview
    const thumb = { x: B[0], y: B[1] - 40, zoom: THUMBZ, bearing: 0, pitch: 0 };
    const f0 = 55.85, f1 = 64.76;
    const p = E.inOutSine(clamp((t - f0) / (f1 - f0)));
    const s = lerp(R.len - 120, S_BRIDGE - 380, p);
    const r = routeAt(CITY, s);
    const fly = { x: r.x, y: r.y, zoom: lerp(2.25, 1.75, p), bearing: smoothHeading(s, 180) + Math.PI, pitch: 1.02 };
    if (t < f0) {
      const q = E.inOutCubic(clamp((t - T(116)) / (f0 - T(116))));
      return { cam: lerpCam(thumb, fly, q), cy: lerp(0.5, 0.58, q) };
    }
    const over = OVER;
    const q = E.inOutCubic(clamp((t - f1) / (T(140) - f1)));
    return { cam: lerpCam(fly, over, q), cy: lerp(0.58, 0.5, q) };
  }
  if (t < 91.43) {
    // H: following the ride, north up
    const s = carS(t), r = routeAt(CITY, s);
    return { cam: { x: r.x, y: r.y, zoom: PORT ? 1.55 : 1.35, bearing: 0, pitch: 0 }, cy: 0.42, s };
  }
  if (t < 106.67) {
    // I: zoom out in bar steps around the car, then dive into 3-D for the drop
    const s = carS(t), r = routeAt(CITY, s);
    const steps = [[91.43, 1.55], [T(196), 1.15], [T(200), 0.9], [T(204), 0.74], [T(208), PORT ? 0.62 : 0.55]];
    let z = steps[0][1];
    for (let i = 1; i < steps.length; i++) z = z * (steps[i][1] / z) ** spring(t - steps[i][0], SOFT);
    const dive = E.inOutCubic(clamp((t - T(216)) / (T(224) - T(216))));
    const br2 = routeAt(CITY, S_BRIDGE);
    const flat = { x: r.x, y: r.y, zoom: z, bearing: lerp(0, 0.35, clamp((t - 91.43) / 15)), pitch: 0 };
    const deep = { x: br2.x, y: br2.y, zoom: 1.9, bearing: -0.9, pitch: 1.05 };
    return { cam: lerpCam(flat, deep, dive), cy: lerp(0.62, 0.6, dive), s };
  }
  if (t < 121.9) {
    // J: orbit over the Oberbaumbrücke, a push on every bar
    const br2 = routeAt(CITY, S_BRIDGE);
    const dt = t - T(224);
    const bar = (t / BEAT) % 4;
    const push = Math.exp(-(bar * BEAT) / 0.35) * 0.05;
    return { cam: { x: br2.x, y: br2.y, zoom: 1.9 * (1 + push) * (1 + dt * 0.012), bearing: -0.9 + dt * 0.11, pitch: 1.05 }, cy: 0.62 };
  }
  if (t < T(300)) {
    // K: Main Drop II, a new camera every 2 bars (all on the car), then L: rise over the arrival
    const s = carS(t), r = routeAt(CITY, s), hd = smoothHeading(s, 90);
    const shot = t < T(264) ? 0 : t < T(272) ? 1 : t < T(280) ? 2 : t < T(288) ? 3 : 4;
    const dt = t - T([256, 264, 272, 280, 288][shot]);
    if (shot === 0) return { cam: { x: r.x, y: r.y, zoom: 3.6 * (1 + 0.02 * dt), bearing: hd, pitch: 1.15 }, cy: 0.66, s };
    if (shot === 1) return { cam: { x: r.x, y: r.y, zoom: 2.8 * (1 + 0.04 * dt), bearing: hd + 1.35, pitch: 1.1 }, cy: 0.6, s };
    if (shot === 2) return { cam: { x: r.x, y: r.y, zoom: 2.2, bearing: hd + 2.3 + dt * 0.32, pitch: 0.94 }, cy: 0.6, s };
    if (shot === 3) return { cam: { x: r.x, y: r.y, zoom: 3.3 * (1 - 0.03 * dt), bearing: hd + Math.PI, pitch: 1.17 }, cy: 0.56, s };
    const q = E.inOutCubic(clamp(dt / 4.6));
    return { cam: { x: r.x, y: r.y, zoom: logLerp(2.6, 1.35, q), bearing: angLerp(hd, 0, q), pitch: lerp(0.8, 0.0, q) }, cy: 0.5, s };
  }
  // lock screen wallpaper / 16:9 backdrop
  return { cam: { x: B[0] + 200, y: B[1] - 200, zoom: PORT ? 0.8 : 0.7, bearing: 0.2, pitch: 0 }, cy: 0.5 };
}
function lerpCam(a, b, p) {
  return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), zoom: logLerp(a.zoom, b.zoom, p), bearing: angLerp(a.bearing, b.bearing, p), pitch: lerp(a.pitch, b.pitch, p) };
}

// beat pulse in the drops (route glow, puck halo)
function kickAt(t) {
  const inDrop = (t >= T(80) && t < T(144)) || (t >= T(224) && t < T(320));
  if (!inDrop) return 0;
  const ub = t / BEAT;
  return Math.exp(-((ub - Math.floor(ub)) * BEAT) / 0.14);
}

// draw the map for time t into ctx (px space), with overlays; returns the projection
function drawMapScene(ctx, t, vpOverride = null, { zoomMul = 1, uiScale = MS } = {}) {
  const { cam, cy, s } = camAt(t);
  const k0 = kickAt(t);
  const c = { ...cam, zoom: cam.zoom * zoomMul * (1 + 0.022 * k0) };
  const vp = vpOverride || mapVP(cy);
  const routeOn = t >= 30 && t < 158;
  const k = kickAt(t);
  let route = null;
  if (routeOn) {
    if (t < 53) route = [s - 30, CITY.route.len];
    else if (t < 78.5) route = t < 55.3 ? null : [CITY.route.len * (1 - E.inOutCubic(clamp((t - 55.3) / 4.2))), CITY.route.len];
    else route = [carS(t), CITY.route.len];
  }
  const P = drawMap(ctx, CITY, c, vp, { route, routeW: 8 * uiScale, labelScale: uiScale, kick: k, labels: 1, streets: 1, far: 2400 });
  // overlays
  const B = CITY.B, A = CITY.A;
  const [bx, by, bz] = project(P, null, B[0], B[1]);
  const navMode = t >= 30 && t < 38.2;
  if (!navMode && bz > 0) puck(ctx, bx, by, 7.5 * uiScale, t, 1 + k * 0.6);
  if (t >= T(138) && t < 158) {
    const [ax, ay, az] = project(P, null, A[0], A[1]);
    const pk = t >= 78.5 ? 1 : sp(t, T(138), POP);
    if (az > 0 && t < 79) contactPin(ctx, ax, ay, 15 * uiScale, pk);
  }
  if (navMode && s != null) {
    const r = routeAt(CITY, s);
    const [nx, ny, nz] = project(P, null, r.x, r.y);
    if (nz > 0) navPuck(ctx, nx, ny, 13 * uiScale, r.heading - c.bearing);
  }
  if (t >= 76.5 && t < 158) {
    const sc = carS(t), r = routeAt(CITY, sc);
    const [cx2, cy2, cz] = project(P, null, r.x, r.y);
    if (cz > 0) {
      const persp = c.pitch > 0.05 ? (P.f / cz) / c.zoom : 1;
      carTop(ctx, cx2, cy2, (t > 121.8 && t < 142.4 ? 14 : 11) * uiScale * clamp(persp, 0.5, 1.6) * sp(t, 76.5, POP), r.heading - c.bearing);
    }
  }
  return { P, cam: c, vp };
}
function navPuck(ctx, x, y, s, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = s * 0.6;
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, s * 1.15, 0, 7); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.rotate(rot);
  ctx.fillStyle = IOS.blue;
  ctx.beginPath(); ctx.moveTo(0, -s * 0.78); ctx.lineTo(s * 0.62, s * 0.62); ctx.lineTo(0, s * 0.3); ctx.lineTo(-s * 0.62, s * 0.62); ctx.closePath(); ctx.fill();
  ctx.restore();
}

// the Maps surface: map into the backdrop, then the Maps chrome in the screen pane
function drawMaps(ctx, t, tr = {}, ui) {
  const m = surfaceMatrix(tr);
  const o = off();
  if (PORT) o.clearRect(0, 0, W, H); else { o.fillStyle = '#000'; o.fillRect(0, 0, W, H); }
  // in 9:16 the map lives inside the (possibly transformed) screen; in 16:9 it is the full frame
  let vp = null, zm = 1;
  if (PORT) {
    const cyF = camAt(t).cy;
    vp = { x: m.rect.x, y: m.rect.y, w: m.rect.w, h: m.rect.h, cx: m.rect.x + m.rect.w / 2, cy: m.rect.y + m.rect.h * cyF };
    zm = m.s / SCR.s;
  }
  o.save();
  if (PORT) { o.beginPath(); o.roundRect(m.rect.x, m.rect.y, m.rect.w, m.rect.h, (tr.radius ?? 0) * m.s); o.clip(); }
  const MP = drawMapScene(o, t, vp, { zoomMul: zm, uiScale: PORT ? m.s : MS });
  // 16:9 app switches: the full-frame map cross-fades with the city behind the Messages pane
  if (!PORT && tr.bg > 0) { o.save(); o.globalAlpha = tr.bg; backdrop16(o, t); o.restore(); }
  o.restore();
  ctx.drawImage(OFF, 0, 0);
  ctx.save();
  if (PORT) { ctx.beginPath(); ctx.roundRect(m.rect.x, m.rect.y, m.rect.w, m.rect.h, (tr.radius ?? 0) * m.s); ctx.clip(); }
  applyM(ctx, m);
  if (ui) ui(ctx, t, MP, m);
  if (PORT) {
    // status bar sits over the map with a soft scrim
    const g = ctx.createLinearGradient(0, 0, 0, 60);
    g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, PW, 60);
    statusBar(ctx, clock(t));
    homeIndicator(ctx, PH);
  }
  if (tr.dim) { ctx.fillStyle = `rgba(0,0,0,${tr.dim})`; ctx.fillRect(-PW, 0, PW * 3, PH); }
  ctx.restore();
  if (!PORT) {
    // iPad-style status bar across the top of the frame
    ctx.save(); ctx.scale(1.6, 1.6); statusBar(ctx, clock(t), -6, W / 1.6); ctx.restore();
  }
  return MP;
}

// ------------------------------------------------------------------ Maps chrome per shot
const OSM = (ctx) => { ctx.save(); ctx.font = F(10, 500); ctx.fillStyle = 'rgba(235,235,245,0.55)'; ctx.textAlign = 'left'; ctx.fillText('© OpenStreetMap', 14, PH - 22); ctx.restore(); };

// A: place card "365"
function uiPlace(ctx, t, MP, m) {
  mapButtons(ctx, OFF, PW - 60, 62);
  const k = sp(t, T(4), SHEET);
  const top = lerp(PH + 10, 368, k);
  const card = PORT ? (c) => { c.beginPath(); c.roundRect(0, top, PW, PH - top + 40, [14, 14, 0, 0]); } : (c) => { c.beginPath(); c.roundRect(10, top, PW - 20, PH - top - 12, 18); };
  glass(ctx, OFF, card, { tint: 'rgba(28,28,30,0.86)' });
  ctx.save();
  grabber(ctx, PW / 2, top + 7);
  ctx.font = F(36, 700, 'Display'); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = '-0.5px'; ctx.fillText('365', 22, top + 60); ctx.letterSpacing = '0px';
  ctx.font = F(16, 400); ctx.fillStyle = IOS.sec;
  ctx.fillText('Sampagne · ZAEVEN Slap House Remix', 22, top + 86);
  // close button
  ctx.fillStyle = IOS.fill; ctx.beginPath(); ctx.arc(PW - 34, top + 38, 15, 0, 7); ctx.fill();
  ctx.strokeStyle = '#C7C7CC'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(PW - 39, top + 33); ctx.lineTo(PW - 29, top + 43); ctx.moveTo(PW - 29, top + 33); ctx.lineTo(PW - 39, top + 43); ctx.stroke();
  // buttons: route (blue) + message (gray, gets tapped)
  const by = top + 106, bh = 56;
  const tap = clamp((t - 6.25) / 0.12) * (1 - clamp((t - 6.62) / 0.15));
  ctx.fillStyle = IOS.blue; rr(ctx, 18, by, 172, bh, 14); ctx.fill();
  icon.car(ctx, 18 + 34, by + bh / 2, 24, '#fff');
  ctx.font = F(19, 600); ctx.fillStyle = '#fff'; ctx.fillText('365 Tage', 18 + 56, by + bh / 2 + 7);
  ctx.save(); const bx2 = 202, bw2 = PW - 18 - bx2;
  ctx.translate(bx2 + bw2 / 2, by + bh / 2); ctx.scale(1 - 0.05 * tap, 1 - 0.05 * tap); ctx.translate(-(bx2 + bw2 / 2), -(by + bh / 2));
  ctx.fillStyle = tap > 0 ? `rgb(${58 + 30 * tap},${58 + 30 * tap},${60 + 30 * tap})` : IOS.fill; rr(ctx, bx2, by, bw2, bh, 14); ctx.fill();
  icon.bubble(ctx, bx2 + 32, by + bh / 2, 24, IOS.blue);
  ctx.font = F(19, 600); ctx.fillStyle = IOS.blue; ctx.fillText('Nachricht', bx2 + 52, by + bh / 2 + 7);
  ctx.restore();
  ctx.fillStyle = IOS.sep; ctx.fillRect(22, by + bh + 18, PW - 44, 0.6);
  ctx.font = F(14, 500); ctx.fillStyle = IOS.sec; ctx.fillText('Kreuzberg, Berlin · 126 BPM · g-Moll', 22, by + bh + 44);
  ctx.restore();
  OSM(ctx);
}

// D: navigation banner with the lyric as the instruction
const NAV = [{ id: 5, a: 30.55, icon: 'straight' }, { id: 6, a: 31.75, icon: 'turnR' }, { id: 7, a: 35.62, icon: 'turnL' }];
function navContentH(ctx, id) {
  const ws = words(id);
  const L = wrapWords(ctx, ws.map((w) => w.text), F(27, 600), PW - 20 - 96 - 18);
  return { L, ws, h: 78 + L.length * 33 };
}
function uiNav(ctx, t, MP, m) {
  let cur = -1;
  NAV.forEach((n, i) => { if (t >= n.a) cur = i; });
  const k0 = sp(t, NAV[0].a - 0.25, SHEET);
  const items = NAV.map((n) => navContentH(ctx, n.id));
  let hh = items[0].h;
  for (let i = 1; i < NAV.length; i++) hh += (items[i].h - items[i - 1].h) * sp(t, NAV[i].a);
  const top = lerp(-hh - 20, 56, k0);
  glass(ctx, OFF, (c) => rr(c, 10, top, PW - 20, hh, 20), { tint: 'rgba(18,18,20,0.9)' });
  ctx.save();
  rr(ctx, 10, top, PW - 20, hh, 20); ctx.clip();
  NAV.forEach((n, i) => {
    const kin = i === 0 ? 1 : sp(t, n.a);
    const kout = i + 1 < NAV.length ? sp(t, NAV[i + 1].a) : 0;
    const a = clamp(kin * 1.4) * (1 - clamp(kout * 1.6));
    if (a <= 0.01 || t < n.a - 0.3) return;
    const dy = (1 - kin) * 26 - kout * 26;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(0, dy);
    const ic = n.icon;
    if (ic === 'straight') icon.straight(ctx, 54, top + 52, 46, '#fff');
    else icon.turn(ctx, 54, top + 52, 46, '#fff', ic === 'turnR' ? 1 : -1);
    ctx.font = F(32, 700, 'Display'); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('365 Tage', 96, top + 50);
    const { L, ws } = items[i];
    ctx.font = F(27, 600);
    L.forEach((ln, li) => {
      for (const wd of ln.words) {
        const w = ws[wd.i];
        const kk = clamp((t - (w.t0 - 0.04)) / 0.09);
        ctx.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * kk})`;
        ctx.fillText(wd.w, 96 + wd.x, top + 88 + li * 33);
      }
    });
    ctx.restore();
  });
  ctx.restore();
  // arrival bar
  const kb = sp(t, 30.3, SHEET);
  const by = lerp(PH + 10, PH - 112, kb);
  glass(ctx, OFF, (c) => rr(c, 10, by, PW - 20, 84, 22), { tint: 'rgba(28,28,30,0.86)' });
  ctx.save();
  const cols = [[clock(t + 365 * 0), 'Ankunft'], ['365', 'Tage'], ['3,7', 'km']];
  cols.forEach(([v, l], i) => {
    const cx = 10 + (PW - 20) * (i + 0.5) / 3;
    ctx.textAlign = 'center'; ctx.font = F(26, 700, 'Display'); ctx.fillStyle = '#fff'; ctx.fillText(v, cx, by + 40);
    ctx.font = F(13, 500); ctx.fillStyle = IOS.sec; ctx.fillText(l, cx, by + 62);
  });
  ctx.restore();
  OSM(ctx);
}

// F / L: ETA card with the rolling 365 (the vocal chop)
function uiEta(ctx, t, line, a0) {
  const ws = words(line);
  const a = ws[0].t0 - 0.05, b = ws[0].t1, tageT = ws[1].t0 - 0.04;
  const k = sp(t, a0, SHEET) * (1 - sp(t, b + 1.6, SP));
  if (k <= 0.001) return;
  ctx.save();
  const w = 250, h = 128, x = (PW - w) / 2, y = lerp(-h - 20, 100, k);
  glass(ctx, OFF, (c) => rr(c, x, y, w, h, 24), { tint: 'rgba(28,28,30,0.84)' });
  ctx.font = F(13, 600); ctx.fillStyle = IOS.sec; ctx.textAlign = 'center'; ctx.letterSpacing = '1.2px';
  ctx.fillText('ANKUNFT IN', PW / 2, y + 30); ctx.letterSpacing = '0px';
  const dw = 3 * 64 * 0.62;
  odometer(ctx, PW / 2 - (dw + 80) / 2, y + 96, numValue(t, a, b), 64, '#fff');
  ctx.globalAlpha *= 0.4 + 0.6 * clamp((t - tageT) / 0.12);
  ctx.font = F(28, 600); ctx.fillStyle = IOS.blue; ctx.textAlign = 'left';
  ctx.fillText('Tage', PW / 2 - (dw + 80) / 2 + dw + 10, y + 94);
  ctx.restore();
}
function uiFly(ctx, t, MP, m) {
  mapButtons(ctx, OFF, PW - 60, 62);
  uiEta(ctx, t, 12, 59.6);
  OSM(ctx);
}

// floating bubbles over the map (H: "Bist du wach?", J: the chorus)
function floatColumn(ctx, t, list, baseY, { max = 2 } = {}) {
  const vis = list.filter((it) => t >= it.t);
  let y = baseY;
  for (let i = vis.length - 1; i >= 0; i--) {
    const it = vis[i];
    const L = bubbleLayout(ctx, it.id);
    const k = sp(t, it.t);
    const age = vis.length - 1 - i;
    const fade = age >= max ? 1 - clamp(sp(t, vis[vis.length - max].t) ) : 1;
    y -= (L.h + 10) * Math.min(1, k);
    if (fade <= 0.01) continue;
    const x = PW - 16 - L.w;
    ctx.save();
    const ax = x + L.w, ay = y + L.h;
    const sc = lerp(0.85, 1, k);
    ctx.translate(ax, ay); ctx.scale(sc, sc); ctx.translate(-ax, -ay);
    ctx.globalAlpha = clamp(k * 1.8) * fade * (it.out ? 1 - clamp((t - it.out) / 0.35) : 1);
    drawBubble(ctx, t, it.id, x, y + (1 - k) * 40, { shadow: true, L });
    if (it.heart) drawTapback(ctx, t, it.heart, x, y + (1 - k) * 40);
    ctx.restore();
  }
}

// H: ride sheet; the lyric is the sheet's title
const RIDE = [{ id: 16, a: 78.75 }, { id: 18, a: 84.22 }, { id: 19, a: 87.62 }];
function uiRide(ctx, t, MP, m) {
  mapButtons(ctx, OFF, PW - 60, 62);
  // floating messages "Bist du wach?" / "Bist du drauf?" and her typing indicator
  floatColumn(ctx, t, [{ id: '17a', t: 82.3, out: 88.0 }, { id: '17b', t: 83.26, out: 88.0 }], 300, { max: 2 });
  const tk = sp(t, 84.9, POP) * (1 - sp(t, 86.9, SP));
  if (tk > 0.01) typingBubble(ctx, 22, 340, t, tk);
  // sheet
  const k = sp(t, 78.55, SHEET);
  let cur = 0; RIDE.forEach((r, i) => { if (t >= r.a) cur = i; });
  let top = lerp(PH + 10, 352, k);
  top += (PH + 10 - top) * E.inCubic(clamp((t - 90.93) / 0.5));
  const card = PORT ? (c) => { c.beginPath(); c.roundRect(0, top, PW, PH - top + 40, [14, 14, 0, 0]); } : (c) => { c.beginPath(); c.roundRect(10, top, PW - 20, PH - top - 12, 18); };
  glass(ctx, OFF, card, { tint: 'rgba(28,28,30,0.88)' });
  ctx.save();
  grabber(ctx, PW / 2, top + 7);
  ctx.fillStyle = IOS.fill; ctx.beginPath(); ctx.arc(40, top + 40, 17, 0, 7); ctx.fill();
  icon.car(ctx, 40, top + 40, 20, '#fff');
  ctx.font = F(16, 600); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('Deine Fahrt', 66, top + 36);
  ctx.font = F(13, 400); ctx.fillStyle = IOS.sec; ctx.fillText('Boxhagener Platz → Wrangelkiez', 66, top + 54);
  const mins = Math.max(1, Math.ceil((CITY.route.len - carS(t)) / 520));
  ctx.font = F(20, 700, 'Display'); ctx.fillStyle = IOS.green; ctx.textAlign = 'right'; ctx.fillText(`${mins} Min.`, PW - 20, top + 46);
  ctx.fillStyle = IOS.sep; ctx.fillRect(20, top + 70, PW - 40, 0.6);
  RIDE.forEach((r, i) => {
    const kin = i === 0 ? sp(t, r.a) : sp(t, r.a);
    const kout = i + 1 < RIDE.length ? sp(t, RIDE[i + 1].a) : 0;
    const a = clamp(kin * 1.5) * (1 - clamp(kout * 1.6));
    if (a <= 0.01 || t < r.a - 0.05) return;
    const ws = words(r.id);
    const L = wrapWords(ctx, ws.map((w) => w.text), F(28, 600, 'Display'), PW - 44);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(0, (1 - kin) * 22 - kout * 22);
    ctx.font = F(28, 600, 'Display'); ctx.textAlign = 'left';
    L.forEach((ln, li) => {
      for (const wd of ln.words) {
        const w = ws[wd.i];
        const bx = 22 + wd.x, by = top + 110 + li * 34;
        if (w.ink) { inkFill(ctx, bx, by - 24, wd.ww, 28, t, 5); continue; }
        const kk = clamp((t - (w.t0 - 0.04)) / 0.09);
        ctx.fillStyle = `rgba(255,255,255,${0.38 + 0.62 * kk})`;
        ctx.fillText(wd.w, bx, by);
      }
    });
    ctx.restore();
  });
  ctx.restore();
  OSM(ctx);
}

// I: callouts riding the car
const CALL = [{ id: 20, a: 91.55 }, { id: 21, a: 95.38 }, { id: 22, a: 98.48 }, { id: 23, a: 100.38 }, { id: 24, a: 104.26 }];
function uiCallout(ctx, t, MP, m) {
  const r = routeAt(CITY, carS(t));
  const [cx, cy, cz] = project(MP.P, null, r.x, r.y);
  if (cz <= 0) return;
  // car position in pt
  const px = (cx - m.x0) / m.s, py = (cy - m.y0) / m.s;
  const end = 106.4;
  CALL.forEach((c, i) => {
    const kin = sp(t, c.a, POP);
    const kout = i + 1 < CALL.length ? sp(t, CALL[i + 1].a) : sp(t, end);
    if (t < c.a || kout >= 0.999) return;
    const ws = words(c.id);
    const L = wrapWords(ctx, ws.map((w) => w.text), F(27, 600), 286);
    const iw = Math.max(...L.map((l) => l.width));
    const w = iw + 32, h = L.length * 33 + 26;
    const ax = clamp(px, 20, PW - 20), ay = py - 34;
    const x = clamp(ax - w / 2, 12, PW - 12 - w), y = ay - 14 - h;
    ctx.save();
    const sc = lerp(0.2, 1, kin) * (1 - 0.15 * kout);
    ctx.globalAlpha = clamp(kin * 2) * (1 - kout);
    ctx.translate(ax, ay); ctx.scale(sc, sc); ctx.translate(-ax, -ay - kout * 30);
    const path = (cc) => { cc.beginPath(); cc.roundRect(x, y, w, h, 18); cc.moveTo(ax - 11, y + h - 0.5); cc.lineTo(ax, ay); cc.lineTo(ax + 11, y + h - 0.5); cc.closePath(); };
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 6;
    path(ctx); ctx.fillStyle = 'rgba(28,28,30,0.92)'; ctx.fill();
    ctx.shadowColor = 'transparent';
    path(ctx); ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.font = F(27, 600); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    L.forEach((ln, li) => {
      for (const wd of ln.words) {
        const wv = ws[wd.i];
        const bx = x + 16 + wd.x, by = y + 13 + li * 33 + 25;
        if (wv.ink) { inkFill(ctx, bx, by - 22, wd.ww, 27, t, 9); continue; }
        const kk = clamp((t - (wv.t0 - 0.04)) / 0.09);
        ctx.fillStyle = `rgba(255,255,255,${0.38 + 0.62 * kk})`;
        ctx.fillText(wd.w, bx, by);
      }
    });
    ctx.restore();
  });
  OSM(ctx);
}

// J: the chorus floats over the 3-D city
const CHORUS = [{ id: 25, t: 106.22, heart: T(224) }, { id: 26, t: 109.6 }, { id: 27, t: 113.66 }, { id: 28, t: 117.52, out: 122.2 }];
function uiDrop(ctx, t, MP, m) {
  floatColumn(ctx, t, CHORUS.map((c) => ({ ...c, out: c.out ?? 122.2 })), 430, { max: 2 });
  OSM(ctx);
}
function uiChase(ctx, t, MP, m) {
  uiEta(ctx, t, 29, 135.9);
  OSM(ctx);
}

// ================================================================== lock screen + end
function drawLock(ctx, t) {
  const m = surfaceMatrix({});
  const o = off();
  o.fillStyle = '#000'; o.fillRect(0, 0, W, H);
  const kOn = clamp((t - T(332)) / 0.18);
  const kOff = clamp((t - 162.4) / 1.1);
  // wallpaper: the city, dimmed
  o.save();
  if (PORT) { o.beginPath(); o.rect(m.rect.x, m.rect.y, m.rect.w, m.rect.h); o.clip(); }
  const { cam } = camAt(t);
  drawMap(o, CITY, { ...cam, zoom: cam.zoom * (1 + 0.02 * (t - T(332))) }, PORT ? { x: 0, y: 0, w: W, h: H, cx: W / 2, cy: H / 2 } : mapVP(0.5), { labels: 0, dim: 0.5 });
  o.restore();
  ctx.save();
  ctx.globalAlpha = kOn * (1 - kOff);
  ctx.drawImage(OFF, 0, 0);
  ctx.beginPath(); ctx.rect(m.rect.x, m.rect.y, m.rect.w, m.rect.h); ctx.clip();
  applyM(ctx, m);
  const g = ctx.createLinearGradient(0, 0, 0, PH);
  g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, PW, PH);
  statusBar(ctx, clock(t));
  // lock glyph
  const lk = sp(t, T(332) + 0.1, SP);
  ctx.save(); ctx.globalAlpha *= lk; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(PW / 2, 78, 6.5, Math.PI, 0); ctx.stroke(); rr(ctx, PW / 2 - 9, 78, 18, 14, 3); ctx.fill(); ctx.restore();
  // date line + the big numerals
  const k1 = sp(t, T(332) + 0.15, SHEET), k2 = sp(t, T(332) + 0.3, SHEET);
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha *= 1;
  ctx.save(); ctx.globalAlpha *= k1; ctx.font = F(21, 600); ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText('ZAEVEN · Slap House Remix', PW / 2, 150 + (1 - k1) * 14); ctx.restore();
  ctx.save(); ctx.globalAlpha *= k2; ctx.font = F(124, 700, 'Display'); ctx.fillStyle = '#fff'; ctx.letterSpacing = '-3px';
  ctx.fillText('365', PW / 2, 272 + (1 - k2) * 24); ctx.letterSpacing = '0px'; ctx.restore();
  // a quiet notification: the conversation, still unanswered
  const kn = sp(t, T(334), SHEET);
  if (kn > 0.001) {
    const ny = lerp(PH + 20, 330, kn);
    glass(ctx, OFF, (c) => rr(c, 14, ny, PW - 28, 78, 22), { tint: 'rgba(40,40,44,0.62)' });
    ctx.save();
    ctx.fillStyle = IOS.green; rr(ctx, 28, ny + 17, 44, 44, 11); ctx.fill();
    icon.bubble(ctx, 50, ny + 39, 26, '#fff');
    ctx.textAlign = 'left'; ctx.font = F(16, 600); ctx.fillStyle = '#fff'; ctx.fillText('Du', 84, ny + 34);
    ctx.font = F(15, 400); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText('Mit unsichtbarer Tinte gesendet', 84, ny + 56);
    ctx.font = F(13, 400); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.textAlign = 'right'; ctx.fillText('jetzt', PW - 30, ny + 34);
    ctx.restore();
  }
  homeIndicator(ctx, PH);
  ctx.restore();
  if (!PORT && kOn * (1 - kOff) > 0) paneEdge(ctx, m, { radius: 55 });
}

// ================================================================== director
// app-to-app moves, all with both screens on screen (never a cut to black)
function push(t, t0) {
  const k = sp(t, t0, { stiffness: 230, damping: 30 });
  return { inn: { dx: (1 - k) * PW }, out: { dx: -0.3 * PW * k, dim: 0.25 * k, bg: clamp(k) } };
}
function whip(t, t0, t1) {
  const p = clamp((t - t0) / (t1 - t0));
  const card = Math.min(E.inOutCubic(clamp(p / 0.3)), 1 - E.inOutCubic(clamp((p - 0.7) / 0.3)));
  const slide = E.inOutCubic(clamp((p - 0.12) / 0.76));
  const sc = 1 - 0.1 * card;
  const gap = sc * PW + 16;                         // centre-to-centre: the cards never leave a hole
  const r = PORT ? 40 * card : 55;
  return { slide, card, out: { dx: -slide * gap, scale: sc, radius: r, bg: slide }, inn: { dx: (1 - slide) * gap, scale: sc, radius: r, bg: 1 - slide } };
}

function backdrop16(ctx, t, dim = 0.5) {
  // 16:9: the city keeps turning slowly behind the floating Messages pane (one continuous camera)
  const c = { x: OVER.x, y: OVER.y, zoom: OVER.zoom * 1.25, bearing: -0.55 + t * 0.011, pitch: 0.86 };
  const vp = mapVP(0.5);
  const P = drawMap(ctx, CITY, c, vp, { labels: 1, labelScale: MS, dim, route: t > 30 ? [0, CITY.route.len] : null, routeW: 6 * MS, kick: kickAt(t) * 0.6, far: 3600 });
  ctx.save(); ctx.globalAlpha *= 1 - dim;
  const [bx, by, bz] = project(P, null, CITY.B[0], CITY.B[1]);
  if (bz > 0) puck(ctx, bx, by, 7 * MS, t);
  if (t > 65.7) { const [ax, ay, az] = project(P, null, CITY.A[0], CITY.A[1]); if (az > 0 && t < 78.6) contactPin(ctx, ax, ay, 13 * MS, 1); }
  ctx.restore();
}

function frame(ctx, t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const msgBg = () => { if (!PORT) backdrop16(ctx, t); };
  // A: Maps intro, then push into Messages
  if (t < 6.67) return void drawMaps(ctx, t, {}, uiPlace);
  if (t < 7.4) { const tr = push(t, 6.67); drawMaps(ctx, t, tr.out, uiPlace); if (!PORT) {} return void drawMessages(ctx, t, tr.inn); }
  // B, C: Messages
  if (t < 29.9) { msgBg(); return void drawMessages(ctx, t); }
  // whip to Maps navigation
  if (t < 30.62) { const tr = whip(t, 29.9, 30.62); if (PORT) backdrop16(ctx, t, 0.55); drawMaps(ctx, Math.max(t, 30.0), tr.inn, uiNav); return void drawMessages(ctx, t, tr.out); }
  if (t < 37.55) return void drawMaps(ctx, t, {}, uiNav);
  // whip back to Messages, landing on the drop downbeat
  if (t < T(80)) { const tr = whip(t, 37.55, T(80)); if (PORT) backdrop16(ctx, t, 0.55); drawMaps(ctx, t, tr.out, uiNav); return void drawMessages(ctx, t, tr.inn); }
  // E: drop 1 in Messages; F: location bubble grows into the map
  if (t < T(116)) { msgBg(); return void drawMessages(ctx, t); }
  if (t < 55.9) return void expandFromBubble(ctx, t, T(116), 55.9, 'meMap');
  if (t < 68.3) return void drawMaps(ctx, t, {}, uiFly);
  if (t < 68.9) return void collapseIntoBubble(ctx, t, 68.3, 68.9);
  // G: verse, dictation
  if (t < 78.3) { msgBg(); return void drawMessages(ctx, t); }
  if (t < 78.9) return void expandFromBubble(ctx, t, 78.3, 78.9, 'youMap2');
  // H, I: Maps ride + callouts; J, K, L: 3-D
  if (t < 91.43) return void drawMaps(ctx, t, {}, uiRide);
  if (t < 121.9) return void drawMaps(ctx, t, {}, (c, tt, MP, m) => { if (tt < 106.75) uiCallout(c, tt, MP, m); if (tt >= 106.1) uiDrop(c, tt, MP, m); });
  if (t < 142.35) return void drawMaps(ctx, t, {}, uiChase);
  if (t < T(300)) { const tr = whip(t, 142.35, T(300)); if (PORT) backdrop16(ctx, t, 0.55); drawMaps(ctx, t, tr.out, uiChase); return void drawMessages(ctx, t, tr.inn); }
  // L, M: Messages, then the lock screen
  if (t < T(332)) { msgBg(); return void drawMessages(ctx, t); }
  if (t < T(332) + 0.2) { msgBg(); drawMessages(ctx, t, { dim: clamp((t - T(332)) / 0.18) }); }
  drawLock(ctx, t);
}

// shared-element zoom: the location bubble's map grows to the full screen (and back)
function bubbleRectPx(t, kind) {
  // where the location bubble sits in the transcript at time t (pt -> px)
  const m = surfaceMatrix({});
  const kb = kbShown(t);
  const kbTop = PH - KBH * kb;
  const inputTop = kbTop - (22 + FLH) - 16;
  const it = TX.find((x) => x.kind === kind);
  const h = 214, w = 268;
  // everything after the bubble pushes it up
  let above = 0;
  for (const x of TX) if (x.t > it.t && t >= x.t && x.kind !== 'typing' && x.kind !== 'stamp') above += (msgLayoutHeights(OCTX, x) + 4) * Math.min(1, sp(t, x.t));
  const y = inputTop - 12 - 22 - h - above;
  const x = kind === 'meMap' ? PW - 14 - w : 14;
  return { x: m.x0 + x * m.s, y: m.y0 + y * m.s, w: w * m.s, h: (h - 52) * m.s };
}
function expandFromBubble(ctx, t, t0, t1, kind) {
  const p = E.inOutCubic(clamp((t - t0) / (t1 - t0)));
  if (!PORT) backdrop16(ctx, t);
  const fade = clamp(1 - p * 1.4);
  ctx.save(); ctx.globalAlpha = fade; drawMessages(ctx, t); ctx.restore();
  const R0 = LOC_RECT[kind] || bubbleRectPx(t0, kind);
  const full = PORT ? { x: 0, y: 0, w: W, h: H } : { x: 0, y: 0, w: W, h: H };
  const R = { x: lerp(R0.x, full.x, p), y: lerp(R0.y, full.y, p), w: lerp(R0.w, full.w, p), h: lerp(R0.h, full.h, p) };
  const rad = lerp(20 * SCR.s, 0, p);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(R.x, R.y, R.w, R.h, rad); ctx.clip();
  // the map inside: camera blends from the thumbnail to the shot's camera
  const zoomMul = lerp(R0.w / W, 1, p) ;
  const o = off();
  o.fillStyle = '#000'; o.fillRect(0, 0, W, H);
  const cyF = camAt(t).cy;
  const vp = { x: R.x, y: R.y, w: R.w, h: R.h, cx: R.x + R.w / 2, cy: R.y + R.h * lerp(0.5, cyF, p) };
  o.save(); o.beginPath(); o.rect(R.x, R.y, R.w, R.h); o.clip();
  drawMapScene(o, t, vp, { zoomMul: kind === 'meMap' ? lerp(1, 1, p) : 1, uiScale: lerp(SCR.s * 0.8, MS, p) });
  o.restore();
  ctx.drawImage(OFF, 0, 0);
  ctx.restore();
  if (p > 0.6) {
    ctx.save(); ctx.globalAlpha = clamp((p - 0.6) / 0.4);
    const m = surfaceMatrix({}); applyM(ctx, m);
    if (PORT) statusBar(ctx, clock(t));
    ctx.restore();
  }
}
function collapseIntoBubble(ctx, t, t0, t1) {
  const p = E.inOutCubic(clamp((t - t0) / (t1 - t0)));
  if (!PORT) backdrop16(ctx, t);
  ctx.save(); ctx.globalAlpha = E.inOutSine(clamp((p - 0.08) / 0.5)); drawMessages(ctx, t); ctx.restore();
  const R1 = LOC_RECT.youMap || bubbleRectPx(t1 + 0.4, 'youMap');
  const R = { x: lerp(0, R1.x, p), y: lerp(0, R1.y, p), w: lerp(W, R1.w, p), h: lerp(H, R1.h, p) };
  if (p >= 0.999) return;
  ctx.save();
  ctx.globalAlpha = 1 - clamp((p - 0.85) / 0.15);
  ctx.beginPath(); ctx.roundRect(R.x, R.y, R.w, R.h, lerp(0, 20 * SCR.s, p)); ctx.clip();
  const o = off();
  o.fillStyle = '#000'; o.fillRect(0, 0, W, H);
  const vp = { x: R.x, y: R.y, w: R.w, h: R.h, cx: R.x + R.w / 2, cy: R.y + R.h / 2 };
  o.save(); o.beginPath(); o.rect(R.x, R.y, R.w, R.h); o.clip();
  // end on the thumbnail's framing of her pin
  const { cam } = camAt(t);
  const thumb = { x: CITY.A[0], y: CITY.A[1] - 40, zoom: THUMBZ, bearing: 0, pitch: 0 };
  const c = lerpCam(cam, thumb, p);
  const P = drawMap(o, CITY, c, vp, { labels: 1 - p, labelScale: MS, route: [0, CITY.route.len], routeW: 8 * MS * (1 - p) });
  const [ax, ay] = project(P, null, CITY.A[0], CITY.A[1]);
  contactPin(o, ax, ay, lerp(15 * MS, 12 * SCR.s, p), 1);
  const [bx, by, bz] = project(P, null, CITY.B[0], CITY.B[1]);
  if (bz > 0) puck(o, bx, by, 7.5 * MS, t);
  o.restore();
  ctx.drawImage(OFF, 0, 0);
  ctx.restore();
}

// ------------------------------------------------------------------ hits (visual accents; no SFX: the master is the soundtrack)
const HITS = [
  [4, 'place card rises'], [14, 'tap Nachricht, push to Messages'], [22.33, 'send line 1'], [30.46, 'send line 2'],
  [38.93, 'send line 3'], [46.83, 'send line 4'], [50, 'read receipt'], [54.1, '365 rolls'], [64, 'whip to Maps navigation'],
  [80, 'drop 1: slam'], [86, 'echo'], [94.4, 'lasers'], [102.6, 'loud'], [112, 'location sent'], [116, 'bubble zooms to map'],
  [126.4, 'ETA 365'], [136, 'overview'], [138, 'her pin drops'], [144, 'verse: dictation'], [164.5, 'map from her bubble'],
  [172.9, 'Bist du wach?'], [174.9, 'Bist du drauf?'], [192, 'build 2: zoom steps'], [216, 'dive to 3-D'], [224, 'main drop: heart'],
  [256, 'chase cam'], [272, 'orbit cam'], [286.4, 'ETA 365'], [300, 'whip to Messages'], [332, 'lock screen'],
];

M.film({
  fonts: [F(28, 400), F(28, 600), F(36, 700, 'Display'), F(64, 700, 'Display'), F(124, 700, 'Display')],
  hits: HITS,
  // sub-frames: the 3-D map is the expensive part; UI-only stretches take more blur samples
  samples: (t) => (t >= 30 && t < 37.6) || (t >= 55.9 && t < 68.3) || (t >= T(216) && t < 142.4) ? 3 : 5,
  async init() {
    const [city, ly, ev] = await Promise.all([
      loadCity('assets/map/city.json'),
      fetch('lyrics.json').then((r) => r.json()),
      fetch('assets/vocal_env.json').then((r) => r.json()),
    ]);
    CITY = city; LY = ly.lines; ENV = ev;
    OFF = document.createElement('canvas'); OFF.width = W; OFF.height = H;
    OCTX = OFF.getContext('2d');
    // the route's crossing of the Spree: nearest route point to the Oberbaumbrücke
    let best = 1e9;
    for (let s = 0; s < CITY.route.len; s += 5) { const r = routeAt(CITY, s); const d = Math.hypot(r.x - 165, r.y + 70); if (d < best) { best = d; S_BRIDGE = s; } }
    // overview that frames the whole ride (both people) in the free part of the frame
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const RP = CITY.route.p;
    for (let i = 0; i < RP.length; i += 2) { x0 = Math.min(x0, RP[i]); x1 = Math.max(x1, RP[i]); y0 = Math.min(y0, RP[i + 1]); y1 = Math.max(y1, RP[i + 1]); }
    const aw = PORT ? W * 0.8 : (W - SCR.x - SCR.w) * 0.82, ah = PORT ? H * 0.46 : H * 0.72;
    OVER = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, zoom: Math.min(aw / (x1 - x0), ah / (y1 - y0)), bearing: 0, pitch: 0 };
    // warm the layout caches
    const c = OCTX;
    for (const it of TX) msgLayoutHeights(c, it);
  },
  draw(ctx, u, t) { frame(ctx, t); },
});
