// ZAEVEN – Countdown ins Jahr 2027 (20 s, 9:16). A pure function of time: window.seek(t) paints frame t.
// Timing is in beats (u) on the measured grid (beats.json, 144 BPM); docs/shotlist.md is the plan.
// Everything on the phone, the sheets and the night are the website's own (tools/export_site.cjs).
import * as M from './lib/motion.js';

const { W, H, TAU, E, prog, lerp, clamp, springU, springKeys, SPRING, font, fill, kf, hash01, noise1, shake } = M;
const C = { ink: '#241803', night: '#0b0601', brown: '#1a1003', gold: '#ffc928', sun: '#ffd95e', soft: '#ffdf7c', cream: '#fdeebf', white: '#fffbea', paper: '#fbf7f9', lavender: '#cfb0e2', dusk: '#1d0c26' };
const BR = (s) => font(s, 400, 'Brush'), CO = (s, w = 700) => font(s, w, 'Cond');

const SHEET_AT = 24;                                // 10 stands from beat 24, 1 from beat 33, torn off at 34
const HITS = [
  [0, 'GEH HEUTE', 'impact', { gain: 0.5 }], [1, 'UM 23:50 UHR', 'thud', { pitch: 120, to: 54, gain: 0.7 }],
  [2, 'AUF DIESE', 'thud', { pitch: 140, to: 70, gain: 0.45 }], [3, 'WEBSITE', 'thud', { pitch: 110, to: 52, gain: 0.6 }],
  [4, 'the golden paper rolls over everything', 'impact', { gain: 0.6 }], [4.6, 'the paper passes', 'whoosh', { len: 0.6, from: 400, to: 2600, gain: 0.32 }],
  [8, 'SEIT 0 UHR', 'thud', { pitch: 110, to: 54, gain: 0.6 }], [9, 'IST SIE KOMPLETT', 'click', { gain: 0.5 }], [10, 'GOLD', 'impact', { gain: 0.42 }],
  [8.3, 'swipe to the special', 'whoosh', { len: 0.3, from: 600, to: 2600, gain: 0.2 }], [11, 'swipe to the dates', 'whoosh', { len: 0.3, from: 600, to: 2600, gain: 0.2 }],
  [12.5, 'swipe to the VIP pass', 'whoosh', { len: 0.3, from: 600, to: 2800, gain: 0.2 }], [14.6, 'all the way back up', 'whoosh', { len: 0.5, from: 2600, to: 500, gain: 0.24 }],
  [16, 'the lights go out', 'thud', { pitch: 80, to: 32, gain: 0.8 }], [16.5, 'UM 23:50 UHR', 'thud', { pitch: 100, to: 50, gain: 0.6 }], [17.5, 'WIRD SIE DUNKEL', 'thud', { pitch: 90, to: 44, gain: 0.55 }],
  [20, 'UND ZÄHLT', 'thud', { pitch: 110, to: 52, gain: 0.55 }], [21, 'RUNTER', 'thud', { pitch: 95, to: 46, gain: 0.6 }],
  [23.2, 'into the phone', 'whoosh', { len: 0.8, from: 300, to: 3000, gain: 0.3 }],
  [24, 'ten', 'impact', { gain: 0.6 }],
  ...Array.from({ length: 9 }, (_, i) => [25 + i, `${9 - i}`, 'thud', { pitch: 120 + 6 * i, to: 52, gain: 0.5 + 0.03 * i }]),
  [34, 'the 1 is torn off, nothing follows', 'click', { gain: 0.4 }],
  [35, 'DIE 0', 'thud', { pitch: 90, to: 42, gain: 0.6 }], [36, 'GIBT\'S ERST', 'thud', { pitch: 90, to: 42, gain: 0.55 }], [37, 'UM MITTERNACHT', 'thud', { pitch: 80, to: 38, gain: 0.7 }],
  [40, 'gold', 'impact', { gain: 0.8 }], [41, 'ZAEVEN.EU', 'thud', { pitch: 100, to: 50, gain: 0.45 }],
  [42, '31. Dezember', 'click', { gain: 0.45 }], [43, '23:50 UHR', 'thud', { pitch: 110, to: 52, gain: 0.45 }],
  [44, 'the alarm clock', 'click', { gain: 0.4 }], [46, 'last stab', 'thud', { pitch: 80, to: 40, gain: 0.6 }],
];

// ------------------------------------------------------------------ helpers
const BG = {};
const frac = (u) => ((u % 1) + 1) % 1;
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; draw(g); return c; };
const at = (ctx, x, y, rot, s, fn) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (s !== 1) ctx.scale(s, s); fn(); ctx.restore(); };
const pic = (ctx, im, w, h) => ctx.drawImage(im, -w / 2, -h / 2, w, h);
function soft(ctx, blur, y, a, fn) { ctx.save(); ctx.shadowColor = `rgba(20,10,0,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; fn(); ctx.restore(); }
function centred(g, str, x, y, f, color) {
  g.font = f; g.textAlign = 'left'; g.fillStyle = color;
  const m = g.measureText(str), w = m.actualBoundingBoxRight + m.actualBoundingBoxLeft, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  g.fillText(str, x - w / 2 + m.actualBoundingBoxLeft, y + h / 2 - m.actualBoundingBoxDescent);
}
// size at which str is w pixels wide
const sizes = new Map();
function fit(ctx, str, f, w, max = 900) {
  const key = `${str}|${f(100)}|${w}|${max}`;
  if (!sizes.has(key)) { ctx.font = f(100); const m = ctx.measureText(str); sizes.set(key, Math.min(max, (100 * w) / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft))); }
  return sizes.get(key);
}
// a line that is stamped on at beat b (from close to the lens, overshoots, sits) and thrown off the top at beat out
function line(ctx, u, str, x, y, w, f, color, b, { out = 1e9, rot = 0, under = null, from = 1.75, back = null } = {}) {
  const k = springU(u, b - 0.1, SPRING.bouncy);
  if (k <= 0 || u > out + 0.6) return;
  const go = E.inCubic(prog(u, out, out + 0.5)), dir = hash01(b * 8, 5) - 0.5;
  at(ctx, x + go * dir * 500, y - go * 900, rot + (1 - k) * 0.09 + go * dir, lerp(from, 1, k), () => {
    if (back) back(k);
    const s = f(fit(ctx, str, f, w));
    if (under) centred(ctx, str, 6, 8, s, under);
    centred(ctx, str, 0, 0, s, color);
  });
}
// the website's brush stroke, painted twice so that no gap runs through the letters
function brush(ctx, im, w, h) { pic(ctx, im, w, h); ctx.save(); ctx.scale(-1, -1); pic(ctx, im, w * 0.97, h * 0.88); ctx.restore(); }

// ------------------------------------------------------------------ the phone
// Drawn in the page's own pixels: 390 wide. The page starts under the status bar and the address.
const VW = 390, VH = 844, BAR = 92;
function phone(ctx, x, y, s, rot, paint) {           // x, y: middle of the screen's upper edge
  at(ctx, x, y, rot, s, () => {
    ctx.translate(-VW / 2, 0);
    ctx.save(); ctx.shadowColor = 'rgba(10,3,0,.55)'; ctx.shadowBlur = 46 * s; ctx.shadowOffsetY = 26 * s;
    ctx.fillStyle = '#0c0a09'; ctx.beginPath(); ctx.roundRect(-13, -13, VW + 26, VH + 26, 62); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#6d645a'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.roundRect(-12, -12, VW + 24, VH + 24, 61); ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.roundRect(0, 0, VW, VH, 49); ctx.clip(); paint(); ctx.restore();
  });
}
function status(ctx, time, back, ink, field) {
  ctx.fillStyle = back; ctx.fillRect(0, 0, VW, BAR + 1);
  centred(ctx, time, 58, 25, CO(21), ink);
  ctx.strokeStyle = ink; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.roundRect(318, 18.5, 25, 13, 4); ctx.stroke();
  ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(320.4, 20.9, 17, 8.2, 2); ctx.fill(); ctx.fillRect(344.4, 23, 2, 4);
  ctx.fillStyle = field; ctx.beginPath(); ctx.roundRect(22, 44, VW - 44, 42, 13); ctx.fill();
  const lock = 134;                                                       // a small padlock, then the address
  ctx.fillStyle = ink; ctx.beginPath(); ctx.roundRect(lock - 7, 62, 14, 11.5, 2.4); ctx.fill();
  ctx.strokeStyle = ink; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(lock, 61.5, 4.4, Math.PI, 0); ctx.stroke();
  ctx.font = CO(29, 600); ctx.textAlign = 'left'; ctx.fillStyle = ink; ctx.fillText('zaeven.eu', lock + 16, 74.5);
}
const SCROLL = [[0, 0], [8.25, 1151], [11, 2535], [12.5, 4060], [14.5, 0]];
const MINUTES = [[8.2, 0], [9.3, 720], [14.3, 720], [15.8, 1429]];
function clockTime(u) {
  let m = 0;
  for (let i = 1; i < MINUTES.length; i++) m = lerp(m, MINUTES[i][1], E.inOutSine(prog(u, MINUTES[i - 1][0], MINUTES[i][0])));
  m = Math.floor(m); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
function page(ctx, u, IMG, gold) {
  if (gold) {
    const y = springKeys(u, SCROLL, { stiffness: 150, damping: 24 });
    ctx.drawImage(IMG.goldPage, 0, Math.max(0, y) * 2, 780, (VH - BAR) * 2, 0, BAR, VW, VH - BAR);
    ctx.drawImage(IMG.goldHead, 0, BAR, VW, 66);
  } else ctx.drawImage(IMG.purpleTop, 0, BAR, VW, VH);
  status(ctx, gold ? clockTime(u) : '23:59', gold ? '#efc65f' : '#ddd3d3', gold ? C.ink : '#1d1320', gold ? '#fbe5a6' : '#f7f2f1');
}

// ------------------------------------------------------------------ 1  the hook, and the paper that turns everything gold (0-8)
const POSE = { x: 540, y: 742, s: 1.62, rot: -0.035 };
function pose(u) {                                    // it lands at beat 0 and nods to the beat
  const k = springU(u, -0.35, { stiffness: 190, damping: 15 }), nod = Math.exp(-frac(u) * 7);
  return { x: POSE.x, y: POSE.y + (1 - k) * 520 + 9 * nod, s: POSE.s * (1 + 0.006 * nod), rot: POSE.rot + (1 - k) * 0.22 + 0.008 * Math.sin(u * 0.8) };
}
function hookWords(ctx, u, IMG, gold) {
  const ink = gold ? C.ink : C.paper, under = gold ? 'rgba(255,248,220,.55)' : 'rgba(20,4,28,.55)', out = 7.1;
  line(ctx, u, 'GEH HEUTE', 520, 288, 560, BR, ink, 0, { out, rot: -0.03, under });
  line(ctx, u, 'UM 23:50 UHR', 540, 458, 850, BR, gold ? C.soft : '#2a0f36', 1, { out: out + 0.1, rot: -0.02, back: () => brush(ctx, gold ? IMG.brushGold : BG.brushLight, 1060, 232) });
  line(ctx, u, 'AUF DIESE', 330, 622, 420, BR, ink, 2, { out: out + 0.2, rot: -0.015, under });
  line(ctx, u, 'WEBSITE.', 770, 616, 400, BR, ink, 3, { out: out + 0.25, rot: -0.015, under });
}
function scene1(ctx, u, IMG, gold) {
  ctx.drawImage(gold ? BG.gold : BG.purple, 0, 0);
  const p = pose(u);
  phone(ctx, p.x, p.y, p.s, p.rot, () => page(ctx, u, IMG, gold));
  if (u < 8.3) hookWords(ctx, u, IMG, gold);
  if (gold && u > 7.8) goldWords(ctx, u, IMG);
}
// a torn edge across the frame at height y; d shifts it (for the white fibre)
function edge(ctx, y, seed, amp, up) {
  ctx.beginPath(); ctx.moveTo(-60, up ? -400 : H + 400); ctx.lineTo(-60, y);
  for (let i = 0; i <= 34; i++) ctx.lineTo(-60 + i * 36, y - i * 1.6 + (hash01(i, seed) - 0.5) * amp + 16 * Math.sin(i * 0.7 + seed));
  ctx.lineTo(W + 60, up ? -400 : H + 400); ctx.closePath();
}
function wave(ctx, u, IMG) {
  const front = lerp(-120, H + 260, E.inOutSine(prog(u, 3.92, 5.05))), tail = lerp(-160, H + 260, E.inOutSine(prog(u, 4.45, 5.75)));
  if (front < H + 200) scene1(ctx, u, IMG, false);
  if (tail > -100) { ctx.save(); edge(ctx, tail, 11, 44, true); ctx.clip(); scene1(ctx, u, IMG, true); ctx.restore(); }
  // the roll itself: foil between the two edges, white fibre on both, a shadow in front of it
  ctx.save();
  ctx.shadowColor = 'rgba(20,6,0,.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 26;
  const strip = new Path2D();
  const pts = (y, seed, amp, d) => Array.from({ length: 35 }, (_, i) => [-60 + i * 36, y - i * 1.6 + (hash01(i, seed) - 0.5) * amp + 16 * Math.sin(i * 0.7 + seed) + d * (0.5 + hash01(i, seed + 40))]);
  const band = (d) => { const p = new Path2D(), a = pts(tail, 11, 44, -d), b = pts(front, 23, 52, d); p.moveTo(...a[0]); a.forEach((q) => p.lineTo(...q)); b.reverse().forEach((q) => p.lineTo(...q)); p.closePath(); return p; };
  strip.addPath(band(26)); ctx.fillStyle = C.white; ctx.fill(strip); ctx.restore();
  ctx.save(); ctx.clip(band(0)); ctx.drawImage(BG.foil, 0, front - 2400, W, 2600);
  const g = ctx.createLinearGradient(0, tail, 0, front); g.addColorStop(0, 'rgba(60,30,0,.4)'); g.addColorStop(0.25, 'rgba(60,30,0,0)'); g.addColorStop(0.8, 'rgba(255,240,190,.18)'); g.addColorStop(1, 'rgba(60,30,0,.35)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
}

// ------------------------------------------------------------------ 2  the golden page (8-16)
function goldWords(ctx, u, IMG) {
  const out = 15.4, under = 'rgba(255,248,220,.55)';
  line(ctx, u, 'SEIT 0 UHR', 530, 276, 600, BR, C.ink, 8, { out, rot: -0.03, under });
  line(ctx, u, 'IST SIE KOMPLETT', 540, 408, 780, BR, C.ink, 9, { out: out + 0.1, rot: -0.015, under });
  line(ctx, u, 'GOLD.', 540, 584, 560, BR, C.sun, 10, { out: out + 0.2, rot: -0.02, from: 2.4, back: () => brush(ctx, IMG.brushGold, 900, 262) });
  if (u > 10 && u < out + 0.3) glints(ctx, u, 10, 540, 584, 380, 90);
}
// light that runs over the word
function glints(ctx, u, b, x, y, w, h) {
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 9; i++) {
    const life = frac((u - b) * 0.55 + hash01(i, 71)), n = Math.floor((u - b) * 0.55 + hash01(i, 71));
    const s = Math.sin(life * Math.PI) ** 3 * (18 + 34 * hash01(i + n * 13, 72));
    star(ctx, x + (hash01(i + n * 13, 73) - 0.5) * 2 * w, y + (hash01(i + n * 13, 74) - 0.5) * 2 * h, s, 'rgba(255,250,220,.95)');
  }
  ctx.restore();
}
function star(ctx, x, y, s, color) {
  if (s < 1) return;
  ctx.fillStyle = color; ctx.beginPath();
  for (let k = 0; k < 8; k++) { const a = (k * TAU) / 8, r = k % 2 ? s * 0.13 : s; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  ctx.closePath(); ctx.fill();
}

// ------------------------------------------------------------------ 3  the lights go out, and into the phone (16-24)
const PAD = { x: 540, y: 905, w: 700, h: 812 };       // the sheet in the film; on the phone's picture it is 218.39 wide, its middle at 195/396.3
const PHONE_PAD = { x: 0, y: 396.3 + BAR, w: 218.39 };
const TITLE = { y: 222, w: 962 };                     // where the phone's own headline is when the push ends
function push(u) {                                    // the phone comes closer until its sheet is the film's sheet
  const p = E.bezier(0.6, 0, 0.35, 1)(prog(u, 21.3, 23.85)), n = pose(u), s1 = PAD.w / PHONE_PAD.w, s = n.s * (s1 / n.s) ** p, rot = lerp(n.rot, 0, p);
  const off = (sc, r) => [-Math.sin(r) * PHONE_PAD.y * sc, Math.cos(r) * PHONE_PAD.y * sc];
  const [ax, ay] = off(n.s, n.rot), q = (s - n.s) / (s1 - n.s), px = lerp(n.x + ax, PAD.x, q), py = lerp(n.y + ay, PAD.y, q), [bx, by] = off(s, rot);
  return { x: px - bx, y: py - by, s, rot };
}
function scene3(ctx, u, IMG) {
  const fall = lerp(-140, H + 200, E.inQuad(prog(u, 15.86, 16.75)));
  if (fall < H + 100) scene1(ctx, u, IMG, true);
  ctx.save(); edge(ctx, fall, 31, 20, true); ctx.clip();
  ctx.drawImage(BG.dark, 0, 0);
  const p = push(u), glow = 0.55 + 0.1 * noise1(u * 5, 8);
  const g = ctx.createRadialGradient(p.x, p.y + 440 * p.s, 0, p.x, p.y + 440 * p.s, 1150); g.addColorStop(0, `rgba(214,142,22,${glow})`); g.addColorStop(1, 'rgba(214,142,22,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  phone(ctx, p.x, p.y, p.s, p.rot, () => {
    ctx.fillStyle = C.night; ctx.fillRect(0, 0, VW, VH); ctx.drawImage(IMG.phoneNight, 0, BAR, VW, VH);
    status(ctx, '23:50', C.night, C.soft, '#2a1c08');
    sparkler(ctx, u, VW / 2, PHONE_PAD.y, 147, { part: 0.02 + 0.05 * prog(u, 16, 24), k: 1 });
  });
  const off = prog(u, 21.9, 22.9), lift = -E.inCubic(off) * 900;
  if (u < 23) {
    ctx.save(); ctx.translate(0, lift);
    line(ctx, u, 'UM 23:50 UHR', 540, 330, 840, BR, C.brown, 16.5, { out: 19.45, rot: -0.02, back: () => brush(ctx, BG.brushSun, 1050, 236) });
    line(ctx, u, 'WIRD SIE DUNKEL.', 540, 552, 820, BR, C.soft, 17.5, { out: 19.55, rot: -0.02, under: 'rgba(0,0,0,.6)' });
    line(ctx, u, 'UND ZÄHLT', 520, 330, 640, BR, C.soft, 20, { rot: -0.03, under: 'rgba(0,0,0,.6)' });
    line(ctx, u, 'RUNTER.', 540, 540, 720, BR, C.brown, 21, { rot: -0.02, back: () => brush(ctx, BG.brushSun, 940, 268) });
    ctx.restore();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ the sparkler (the website's, without chance)
const LIGHTS = ['#fff8e2', '#ffe9ad', '#ffd95e', '#ffb52e'];
// part: where the head is and how far the light behind it reaches (0-1 of the circle); quick: laps, with a fading tail
function sparkler(ctx, u, x, y, r, { part, quick = false, k = 1, on = 1 }) {
  if (on <= 0) return;
  const f = Math.floor(M.TS(u) * 30), rnd = (i, s) => hash01(i + f * 977, s), a = part * TAU - TAU / 4, tail = quick ? TAU * 0.86 : clamp(part) * TAU;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const steps = quick ? 34 : Math.max(2, Math.ceil(part * 60));
  for (let i = 0; i < steps; i++) {
    const k0 = i / steps, k1 = (i + 1) / steps, far = quick ? k1 ** 2.2 : 0.5 + 0.5 * k1 ** 6;
    for (const [wide, ink, alpha] of [[15, '#ff9d14', 0.13], [5.5, '#ffc928', 0.4], [1.9, '#fff6d8', 0.95]]) {
      ctx.globalAlpha = alpha * far * on * (0.82 + 0.18 * rnd(i, 3)); ctx.strokeStyle = ink; ctx.lineWidth = wide * k;
      ctx.beginPath(); ctx.arc(x, y, r, a - tail * (1 - k0), a - tail * (1 - k1) + 0.004); ctx.stroke();
    }
  }
  const glitter = Math.round((quick ? 60 : 70) * clamp(tail / TAU, 0.05, 1));
  for (let i = 0; i < glitter; i++) {
    const q = Math.sqrt(rnd(i, 4)), w = a - tail * (1 - q), r0 = r + (rnd(i, 5) - 0.5) * 16 * k, len = (1.5 + 6 * rnd(i, 6)) * k, lean = w + (rnd(i, 7) - 0.5) * 1.8;
    ctx.globalAlpha = q * q * (0.3 + 0.7 * rnd(i, 8)) * on; ctx.strokeStyle = LIGHTS[i % 4]; ctx.lineWidth = (0.7 + rnd(i, 9)) * k;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(w) * r0, y + Math.sin(w) * r0); ctx.lineTo(x + Math.cos(w) * r0 + Math.cos(lean) * len, y + Math.sin(w) * r0 + Math.sin(lean) * len); ctx.stroke();
  }
  const hx = x + Math.cos(a) * r, hy = y + Math.sin(a) * r, size = (92 + 18 * rnd(1, 10)) * k;
  ctx.globalAlpha = on; ctx.drawImage(BG.glow, hx - size / 2, hy - size / 2, size, size);
  for (let i = 0; i < 18; i++) {
    const d = rnd(i, 11) * TAU, len = (9 + 31 * rnd(i, 12)) * (rnd(i, 13) < 0.2 ? 1.6 : 1) * k;
    ctx.globalAlpha = (0.5 + 0.5 * rnd(i, 14)) * on; ctx.strokeStyle = LIGHTS[i % 4]; ctx.lineWidth = (0.8 + rnd(i, 15)) * k;
    ctx.beginPath(); ctx.moveTo(hx + Math.cos(d) * 3 * k, hy + Math.sin(d) * 3 * k); ctx.lineTo(hx + Math.cos(d) * len, hy + Math.sin(d) * len); ctx.stroke();
  }
  // sparks that left the head a moment ago and fall
  const now = M.TS(u);
  for (let i = 0; i < 46; i++) {
    const life = 0.35 + 0.5 * hash01(i, 21), t = (now + hash01(i, 22) * life) % life, n = Math.floor((now + hash01(i, 22) * life) / life);
    const back = quick ? a - TAU * (t / (M.TS(1) - M.TS(0))) : a, d = hash01(i + n * 131, 23) * TAU, v = (60 + 260 * hash01(i + n * 131, 24)) * k;
    const px = x + Math.cos(back) * r + Math.cos(d) * v * t, py = y + Math.sin(back) * r + Math.sin(d) * v * t + 420 * k * t * t, q = 1 - t / life;
    ctx.globalAlpha = q * on; ctx.strokeStyle = LIGHTS[i % 4]; ctx.lineWidth = 2 * q * k + 0.4;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - Math.cos(d) * v * 0.022, py - (Math.sin(d) * v + 840 * k * t) * 0.022); ctx.stroke();
  }
  ctx.restore();
}
// a shower of sparks, thrown from a line of points at beat b
function shower(ctx, u, b, n, seed, from, power = 1) {
  const t = M.TS(u) - M.TS(b);
  if (t < 0 || t > 1.3) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const life = 0.45 + 0.8 * hash01(i, seed), q = 1 - t / life;
    if (q <= 0) continue;
    const [x, y, a] = from(hash01(i, seed + 1), hash01(i, seed + 2)), v = (300 + 1300 * hash01(i, seed + 3) ** 2) * power, d = (1 - Math.exp(-2.6 * t)) / 2.6, vx = Math.cos(a) * v, vy = Math.sin(a) * v, e = Math.exp(-2.6 * t);
    const px = x + vx * d, py = y + vy * d + 520 * t * t;
    ctx.globalAlpha = Math.min(1, q * 1.6); ctx.strokeStyle = LIGHTS[i % 4]; ctx.lineWidth = 2 + 4 * q;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - vx * e * 0.03, py - (vy * e + 1040 * t) * 0.03); ctx.stroke();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ the calendar
// the line along which a sheet tears, in parts of its width and height
const LINES = new Map();
function tearLine(seed) {
  if (!LINES.has(seed)) {
    const x0 = 0.38 + 0.24 * hash01(1, seed), x1 = 0.38 + 0.24 * hash01(2, seed);
    LINES.set(seed, Array.from({ length: 23 }, (_, i) => { const y = i / 22; return [lerp(x0, x1, y) + (hash01(i, seed + 7) - 0.5) * 0.05 + 0.045 * Math.sin(y * 8 + seed) + 0.012 * Math.sin(y * 31 + seed * 3), y * 1.02 - 0.01, hash01(i, seed + 9)]; }));
  }
  return LINES.get(seed);
}
const face = (ctx, im, w, h) => ctx.drawImage(im, -w / 2, -h / 2, w, h);
function half(ctx, im, w, h, seed, side) {           // side -1 left, 1 right: the white fibre first, then the paper
  const L = tearLine(seed), far = side * 0.6;
  for (const rim of [1, 0]) {
    ctx.save(); ctx.beginPath(); ctx.moveTo(far * w, -0.52 * h);
    for (const [x, y, r] of L) ctx.lineTo((x - 0.5 - side * rim * (0.006 + 0.022 * r)) * w, (y - 0.5) * h);
    ctx.lineTo(far * w, 0.52 * h); ctx.closePath(); ctx.clip();
    if (rim) { fillBox(ctx, w, h, C.white); } else face(ctx, im, w, h);
    ctx.restore();
  }
}
const fillBox = (ctx, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(-w / 2, -h / 2, w, h); };
function gap(ctx, w, h, seed, p, dark = C.night) {   // it opens at the top and ends in a point
  if (p <= 0.01) return;
  const L = tearLine(seed), open = [];
  for (const [i, [x, y]] of L.entries()) {
    if (y <= p) { open.push([x, y]); continue; }
    const [x0, y0] = L[i - 1] ?? L[i], q = y === y0 ? 0 : (p - y0) / (y - y0); open.push([x0 + (x - x0) * q, p]); break;
  }
  const wide = (y) => 0.001 + (1 - y / Math.max(p, 0.01)) * (0.012 + p * 0.085);
  ctx.beginPath();
  open.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo']((x - wide(y) - 0.5) * w, (y - 0.5) * h));
  open.reverse().forEach(([x, y]) => ctx.lineTo((x + wide(y) - 0.5) * w, (y - 0.5) * h));
  ctx.closePath(); ctx.fillStyle = dark; ctx.fill(); ctx.strokeStyle = C.white; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
}
function crack(ctx, w, h, seed, p, power) {          // the same tear with something bright behind it
  if (p <= 0.01) return;
  ctx.save(); ctx.shadowColor = '#ff9d14'; ctx.shadowBlur = 90 * power; gap(ctx, w, h, seed, p, '#fffdf0'); ctx.shadowBlur = 40; gap(ctx, w, h, seed, p, '#fffdf0'); ctx.restore();
  const L = tearLine(seed);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [x, y] of L) if (y <= p) { const r = (150 + 260 * power) * (1 - 0.6 * (y / p)); ctx.globalAlpha = 0.34 * power; ctx.drawImage(BG.glow, (x - 0.5) * w - r, (y - 0.5) * h - r, 2 * r, 2 * r); }
  ctx.restore();
}
function flight(ctx, im, w, h, seed, t, T = 0.8) {    // the two halves, t seconds after the rip
  const k = t / T;
  if (k < 0 || k > 1.25) return;
  for (const side of [-1, 1]) {
    const far = 0.8 + 0.75 * hash01(side + 3, seed), up = 0.3 + 0.35 * hash01(side + 5, seed), spin = 0.7 + 0.9 * hash01(side + 7, seed);
    ctx.save(); ctx.translate(side * far * k * w, (-up * k + (up + 1.9) * k * k) * h); ctx.rotate(side * spin * k); const s = 1 + 0.35 * k; ctx.scale(s, s);
    ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 40; half(ctx, im, w, h, seed, side); ctx.restore();
  }
}
// the pad: two sheets below, the binding with its pin; inside(w, h) paints what lies on top
function pad(ctx, IMG, { x, y, w, h, rot = 0, s = 1 }, inside, bind = IMG.bind, torn = null) {
  at(ctx, x, y, rot, s, () => {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
    ctx.save(); ctx.rotate(-0.019); ctx.fillStyle = '#a8770f'; ctx.fillRect(-w / 2, -h * 0.48, w, h * 1.006); ctx.restore(); ctx.restore();
    ctx.save(); ctx.rotate(0.021); ctx.fillStyle = '#d9b45c'; ctx.fillRect(-w / 2, -h * 0.48, w, h * 0.996); ctx.restore();
    inside(w, h);
    if (torn) torn(w, h);
    if (bind) {
      ctx.drawImage(bind, -w * 0.525, -h * 0.55, w * 1.05, h * 0.16);
      const g = ctx.createRadialGradient(-w * 0.012, -h * 0.575, 1, 0, -h * 0.565, w * 0.036); g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#c9a24a'); g.addColorStop(1, '#5c3d00');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -h * 0.565, w * 0.035, 0, TAU); ctx.fill();
    }
  });
}
const sheetImg = (IMG, n) => (n > 0 ? IMG[`s${n}`] : IMG.blank);

// ------------------------------------------------------------------ 4  ten sheets, one per beat (24-34)
function nightSky(ctx, heat) {
  ctx.globalAlpha = 1; ctx.drawImage(BG.night0, 0, 0);
  if (heat > 0) { ctx.globalAlpha = heat; ctx.drawImage(BG.night1, 0, 0); ctx.globalAlpha = 1; }
}
function scene4(ctx, u, IMG) {
  const i = Math.min(9, Math.floor(u - SHEET_AT)), n = 10 - i, f = u - SHEET_AT - i, heat = prog(u, 24, 34);
  nightSky(ctx, clamp(heat * 0.85 + 0.3 * Math.exp(-f * 5)));
  ctx.save();
  shake(ctx, u, SHEET_AT + i, 9 + 2.4 * i, 40 + i, 0.16);
  M.zoomAbout(ctx, 1 + 0.10 * E.inQuad(heat) + (0.03 + 0.004 * i) * Math.exp(-f * 7), PAD.x, PAD.y);
  if (u < 34) {
    const title = 'Countdown ins Jahr 2027', k = springU(u, 24, SPRING.snappy);
    ctx.globalAlpha = 1 - E.inQuad(prog(u, 31, 32.5)); at(ctx, 540, lerp(TITLE.y, 322, k), 0, lerp(TITLE.w / 860, 1, k), () => centred(ctx, title, 0, 0, BR(fit(ctx, title, BR, 860)), C.soft)); ctx.globalAlpha = 1;
  }
  sparkler(ctx, u, PAD.x, PAD.y, 486, { part: u - 24, quick: true, k: 2.1 });
  const settle = i ? springU(u, SHEET_AT + i - 0.02, SPRING.wobbly) : 1;
  pad(ctx, IMG, { ...PAD, rot: (1 - settle) * (i % 2 ? 0.05 : -0.05), s: 1 }, (w, h) => {
    face(ctx, sheetImg(IMG, n), w, h);
    gap(ctx, w, h, 100 + n, 0.55 * E.inQuad(prog(f, 0.3, 1)));
  }, IMG.bind, (w, h) => {                                // the last two sheets are still in the air
    for (let j = Math.max(1, i - 1); j <= i; j++) flight(ctx, sheetImg(IMG, 11 - j), w, h, 111 - j, M.TS(u) - M.TS(SHEET_AT + j));
  });
  for (let j = Math.max(1, i - 1); j <= i; j++) shower(ctx, u, SHEET_AT + j, 46 + 5 * j, 300 + j * 10, (a, b) => { const L = tearLine(111 - j), q = L[Math.floor(b * 22)]; return [PAD.x + (q[0] - 0.5) * PAD.w, PAD.y + (q[1] - 0.5) * PAD.h, a * TAU]; }, 0.7 + 0.05 * j);
  ctx.restore();
}

// ------------------------------------------------------------------ 5  where the 0 should be (34-40)
const NOTE = { ...PAD, y: 868, w: 860, h: 998 };
function scene5(ctx, u, IMG) {
  nightSky(ctx, 0.85 * Math.exp(-(u - 34) * 3.5) + 0.5 * E.inQuad(prog(u, 38.5, 40)));
  ctx.save();
  shake(ctx, u, 34, 26, 61, 0.2);
  const grow = E.outCubic(prog(u, 34, 35)), last = prog(u, 38.4, 40), jit = E.inQuad(last);
  ctx.translate(jit * 9 * noise1(u * 40, 5), jit * 9 * noise1(u * 40, 6));
  M.zoomAbout(ctx, 1 + 0.05 * E.inOutSine(prog(u, 34, 40)), 540, NOTE.y);
  const box = { x: 540, y: lerp(PAD.y, NOTE.y, grow), w: lerp(PAD.w, NOTE.w, grow), h: lerp(PAD.h, NOTE.h, grow), rot: 0.012 * Math.sin((u - 34) * 1.3) };
  sparkler(ctx, u, 540, box.y, lerp(486, 560, grow), { part: 0.55 + (u - 34) * 0.075, k: 2.1 });
  pad(ctx, IMG, box, (w, h) => {
    face(ctx, IMG.blank, w, h);
    line(ctx, u, 'DIE', -150, -205, 330, BR, C.ink, 35, { rot: -0.03 });
    line(ctx, u, '0', 185, -200, 172, CO, BG.foilText, 35.25, { rot: 0.03, from: 2.2, under: C.ink });
    line(ctx, u, "GIBT’S ERST", 0, 72, 690, BR, C.ink, 36, { rot: -0.02 });
    line(ctx, u, 'UM MITTERNACHT.', 0, 304, 770, BR, C.sun, 37, { rot: -0.015, back: () => brush(ctx, IMG.brushGold, 880, 196) });
    crack(ctx, w, h, 100, 0.92 * E.inQuad(last), last);
  }, BG.bind, () => { if (u < 36) flight(ctx, IMG.s1, PAD.w, PAD.h, 101, M.TS(u) - M.TS(34), 1.0); });
  ctx.restore();
}

// ------------------------------------------------------------------ 6  the address (40-48)
function rays(ctx, cx, cy, turn, grow) {
  if (grow <= 0) return;
  const R = 1900 * grow; ctx.fillStyle = 'rgba(176,112,6,.34)'; ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = turn + (i * TAU) / 24, w = 0.05, r = R * (0.86 + 0.14 * hash01(i, 21));
    ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - w) * r, cy + Math.sin(a - w) * r); ctx.lineTo(cx + Math.cos(a + w) * r, cy + Math.sin(a + w) * r); ctx.closePath();
  }
  ctx.fill();
}
function clock(ctx, u, x, y, s) {                     // rings on 44 and 45
  const on = (u >= 44 && u < 44.9) || (u >= 45 && u < 45.9), sh = on ? Math.sin(M.TS(u) * TAU * 27) : 0;
  at(ctx, x + sh * 5, y, sh * 0.12, s, () => {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = C.ink; ctx.fillStyle = C.ink;
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * 31, -40, 17, d < 0 ? 2.5 : -2.2, d < 0 ? 5.35 : 0.65); ctx.fill(); ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(d * 27, 38); ctx.lineTo(d * 38, 52); ctx.stroke(); }
    ctx.fillStyle = C.sun; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(0, 0, 45, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-10, -26); ctx.lineTo(0, 0); ctx.lineTo(-25, -12); ctx.stroke();
    if (on) for (const d of [-1]) for (const r of [68, 84]) { ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, -8, r, d < 0 ? Math.PI - 0.35 : -0.35, d < 0 ? Math.PI + 0.35 : 0.35); ctx.stroke(); }
  });
}
function scene6(ctx, u, IMG) {
  ctx.drawImage(BG.gold, 0, 0);
  const beat = Math.exp(-frac(u) * 6), k = E.outExpo(prog(u, 40, 41));
  ctx.save();
  shake(ctx, u, 40, 34, 81, 0.24); shake(ctx, u, 43, 10, 83, 0.12); shake(ctx, u, 46, 16, 85, 0.16);
  rays(ctx, 540, 820, u * 0.035, k);
  shower(ctx, u, 40, 170, 700, (a, b) => [540 + (b - 0.5) * 500, 850, a * TAU], 1.6);
  const z = lerp(1.5, 1, E.outExpo(prog(u, 39.95, 41))) * (1 + 0.008 * beat);
  M.zoomAbout(ctx, z, 540, 860);
  // HEUTE and the sheet of today
  const day = springU(u, 41.9, SPRING.bouncy);
  if (day > 0) at(ctx, 246, 446, -0.08 + (1 - day) * -0.5, lerp(1.7, 1, day), () => pad(ctx, IMG, { x: 0, y: 0, w: 312, h: 362 }, (w, h) => face(ctx, IMG.s31, w, h), false));
  line(ctx, u, 'HEUTE,', 706, 350, 470, BR, C.ink, 42.5, { rot: -0.03, under: 'rgba(255,248,220,.6)' });
  line(ctx, u, '23:50 UHR', 716, 528, 530, CO, C.ink, 43, { rot: -0.02, under: 'rgba(255,248,220,.6)' });
  // the address on the band of the poster
  const b = springU(u, 40.0, SPRING.snappy);
  at(ctx, 540, 850, -0.035, lerp(1.25, 1, b), () => {
    soft(ctx, 40, 18, 0.5, () => pic(ctx, IMG.strip, 1130, 372));
    centred(ctx, 'ZAEVEN.EU', 7, 13, BR(fit(ctx, 'ZAEVEN.EU', BR, 860)), 'rgba(255,244,200,.75)');
    centred(ctx, 'ZAEVEN.EU', 0, 4, BR(fit(ctx, 'ZAEVEN.EU', BR, 860)), C.ink);
  });
  line(ctx, u, 'COUNTDOWN INS JAHR 2027', 540, 1104, 760, BR, C.ink, 41.2, { rot: -0.02, from: 1.4, under: 'rgba(255,248,220,.6)' });
  const sign = E.outExpo(prog(u, 41.6, 42.8));
  if (sign > 0) { ctx.save(); ctx.beginPath(); ctx.rect(540 - 290 * sign, 1415, 580 * sign, 80); ctx.clip(); at(ctx, 540, 1456, 0, 1, () => pic(ctx, BG.logo, 560, 45)); ctx.restore(); }
  // set the alarm
  const tp = springU(u, 43.9, SPRING.bouncy);
  if (tp > 0) at(ctx, 500, 1292, 0.018 + (1 - tp) * 0.25, lerp(1.6, 1, tp), () => {
    soft(ctx, 14, 7, 0.35, () => { ctx.fillStyle = C.white; pic(ctx, IMG.tape, 830, 168); });
    centred(ctx, 'STELL DIR DEN WECKER!', 62, 2, CO(fit(ctx, 'STELL DIR DEN WECKER!', CO, 590)), C.ink);
    clock(ctx, u, -318, 6, 1.02);
  });
  ctx.restore();
}

M.film({
  fonts: ["400 100px 'Brush'", "600 100px 'Cond'", "700 100px 'Cond'"],
  images: {
    purpleTop: 'assets/img/purple-top.jpg', goldPage: 'assets/img/gold-page.jpg', goldHead: 'assets/img/gold-head.jpg', phoneNight: 'assets/img/phone-night.jpg',
    night0: 'assets/img/night-0.jpg', night1: 'assets/img/night-1.jpg', purple: 'assets/img/purple-bg.jpg', foil: 'assets/img/gold-bg.jpg', leaf: 'assets/img/gold-paper.jpg',
    brushPurple: 'assets/img/brush-wide.webp', brushGold: 'assets/img/gold-brush-wide.webp', strip: 'assets/img/gold-strip.webp', tape: 'assets/img/tape-1.webp', bind: 'assets/img/bind.png', logo: 'assets/img/logo.svg',
    blank: 'assets/img/sheet-blank.jpg', s31: 'assets/img/sheet-31.jpg', ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`s${i + 1}`, `assets/img/sheet-${i + 1}.jpg`])),
  },
  hits: HITS,
  samples: (t) => { const u = M.U(t); return u < 6 || (u > 7.3 && u < 11.8) || (u > 12.3 && u < 13.4) || (u > 14.3 && u < 18) || (u > 19.3 && u < 41.5) ? 10 : 5; },
  init(ctx, IMG) {
    const vignette = (g, color, a) => { const v = g.createRadialGradient(540, 860, 520, 540, 960, 1300); v.addColorStop(0, `rgba(${color},0)`); v.addColorStop(1, `rgba(${color},${a})`); g.fillStyle = v; g.fillRect(0, 0, W, H); };
    BG.purple = canvas(W, H, (g) => { M.cover(g, IMG.purple, 0, 0, W, H, { fx: 0.35, zoom: 1.02 }); g.fillStyle = 'rgba(26,8,36,.45)'; g.fillRect(0, 0, W, H); vignette(g, '12,2,18', 0.7); });
    BG.foil = canvas(1080, 2600, (g) => { M.cover(g, IMG.foil, 0, 0, 1080, 2600, { fx: 0.4 }); });
    BG.gold = canvas(W, H, (g) => { M.cover(g, IMG.leaf, 0, 0, W, H, { zoom: 1 }); g.globalAlpha = 0.35; M.cover(g, IMG.foil, 0, 0, W, H, { fx: 0.7 }); g.globalAlpha = 1; vignette(g, '120,66,0', 0.5); });
    BG.dark = canvas(W, H, (g) => { fill(g, C.night); g.globalAlpha = 0.16; M.cover(g, IMG.foil, 0, 0, W, H, { fx: 0.2 }); });
    BG.night0 = canvas(W, H, (g) => g.drawImage(IMG.night0, 0, 0, W, H)); BG.night1 = canvas(W, H, (g) => g.drawImage(IMG.night1, 0, 0, W, H));
    const tint = (im, color, a) => canvas(im.width, im.height, (g) => { g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = a; g.fillStyle = color; g.fillRect(0, 0, im.width, im.height); });
    BG.brushLight = tint(IMG.brushPurple, '#e2c8f1', 0.93); BG.brushSun = tint(IMG.brushGold, '#ffd04a', 0.94);
    BG.bind = canvas(IMG.bind.width, IMG.bind.height, (g) => { const { width: w, height: h } = IMG.bind; g.drawImage(IMG.bind, 0, 0); g.drawImage(IMG.bind, w * 0.06, 0, w * 0.3, h, w * 0.35, 0, w * 0.3, h); });
    BG.logo = canvas(1245, 100, (g) => { g.drawImage(IMG.logo, 0, 0, 1245, 100); g.globalCompositeOperation = 'source-in'; g.fillStyle = C.ink; g.fillRect(0, 0, 1245, 100); });
    BG.glow = canvas(128, 128, (g) => { const l = g.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [q, c] of [[0, '#fffdf3'], [0.08, '#ffeeb5'], [0.25, '#ffc92888'], [0.6, '#ff9d1420'], [1, '#ff9d1400']]) l.addColorStop(q, c); g.fillStyle = l; g.fillRect(0, 0, 128, 128); });
    BG.foilText = ctx.createPattern(canvas(900, 900, (g) => M.cover(g, IMG.foil, 0, 0, 900, 900, { fx: 0.6 })), 'repeat');
  },
  draw(ctx, u, t, IMG) {
    ctx.imageSmoothingQuality = 'high';
    if (u < 3.92) return scene1(ctx, u, IMG, false);
    if (u < 5.8) return wave(ctx, u, IMG);
    if (u < 15.86) return scene1(ctx, u, IMG, true);
    if (u < 24) return scene3(ctx, u, IMG);
    if (u < 34) return scene4(ctx, u, IMG);
    if (u < 40) return scene5(ctx, u, IMG);
    return scene6(ctx, u, IMG);
  },
});
