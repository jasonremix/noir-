// ZAEVEN – Fanbox 2027 promo (18.33 s, 9:16). A pure function of time: window.seek(t) paints frame t.
// Timing is in beats (u) on the measured grid (beats.json, 144 BPM); docs/shotlist.md is the plan.
// The box is box.js; paper, brush, scraps and tape are the website's own; dates are the site's tour data.
import * as M from './lib/motion.js';
import * as B from './box.js';

const { W, H, TAU, E, prog, lerp, clamp, springU, SPRING, font, layout, fill, kf, hash01, noise1, shake } = M;
const { D, TEX } = B;
const C = { paper: '#ebe0db', light: '#f4eeea', ink: '#1d1320', purple: '#7a2f8e', deep: '#4c1a59', night: '#22102a', lavender: '#cfb0e2', white: '#fbf7f9' };
const BR = (s) => font(s, 400, 'Brush'), CO = (s, w = 700) => font(s, w, 'Cond');

// zaeven-website/public/assets/js/tour-data.js
const SHOWS = [['06.08.', 'BERLIN'], ['13.08.', 'MÜNCHEN'], ['20.08.', 'LEIPZIG'], ['27.08.', 'HAMBURG'], ['03.09.', 'KIEL'], ['10.09.', 'GELSENKIRCHEN'],
  ['17.09.', 'MAGDEBURG'], ['24.09.', 'KÖLN'], ['01.10.', 'SAARBRÜCKEN'], ['08.10.', 'FRANKFURT AM MAIN'], ['15.10.', 'COTTBUS'], ['22.10.', 'POTSDAM']];
const LETTERS = ['F', 'A', 'N', 'B', 'O', 'X'].map((ch, i) => [ch, 10 + i * 0.25]);
// beats of the notes that drop in: the plucks in audio/score.py
const NOTES = [29, 30, 31, 32, 32.5, 33, 33.5, 34, 34.25, 34.5, 34.75, 35, 35.25, 35.5];

const HITS = [
  [0, 'knock, the lid pops, light falls out', 'thud', { pitch: 95, to: 48 }],
  [0.5, 'knock, DA DRIN?', 'thud', { pitch: 85, to: 45, gain: 0.32 }],
  [3, 'knock', 'thud', { pitch: 95, to: 48 }], [3.5, 'knock', 'thud', { pitch: 85, to: 45, gain: 0.32 }],
  [4, 'cut to the gap', 'thud', { pitch: 130, to: 58, gain: 0.5 }],
  [4.5, 'VIELLEICHT', 'click', { gain: 0.45 }], [5.32, 'SCHON', 'click', { gain: 0.55 }],
  [6, 'cut, BALD', 'thud', { pitch: 120, to: 60 }],
  [7.5, 'the lid shuts, silence', 'click'],
  [8, 'drop: the lid flies off', 'impact'],
  [8.75, 'the band flies in', 'whoosh', { len: 0.3, from: 500, to: 3000, gain: 0.2 }], [9, 'ZAEVEN slams', 'thud', { pitch: 120, to: 54, gain: 0.8 }],
  ...LETTERS.map(([ch, b]) => [b, `letter ${ch}`, 'click', { gain: 0.5 }]),
  [12, '2027 stamps', 'thud', { pitch: 100, to: 50, gain: 0.65 }],
  [13.75, 'tape on the box: vielleicht bald', 'click'],
  [15, 'the lid falls back on', 'thud', { pitch: 110, to: 60 }],
  [16, 'whip to the tour wall', 'whoosh', { len: 0.5, from: 2600, to: 400 }],
  [17, 'LIMITIERT', 'thud', { pitch: 95, to: 50, gain: 0.6 }], [18.5, 'AUF DER TOUR', 'thud', { pitch: 105, to: 52, gain: 0.65 }],
  ...SHOWS.map(([, c], i) => [18 + i * 0.5, `date ${i + 1}: ${c}`, 'tick']),
  [24, 'the lid comes off', 'pop', { gain: 0.45 }], [24.35, 'the lid flies past', 'whoosh', { len: 0.4, from: 500, to: 2600, gain: 0.22 }],
  [24.5, 'WAS DRIN IST?', 'click'], [26.5, 'NOCH OFFEN.', 'thud', { pitch: 90, to: 48 }],
  ...NOTES.map((b, i) => [b, `note ${i + 1} lands`, 'click', { gain: 0.22 }]),
  [32, 'tape: schreib\'s in die Kommentare', 'thud', { pitch: 130, to: 80, gain: 0.3 }],
  [36, 'the lid slams shut', 'impact'],
  [36.6, 'title is painted on', 'whoosh', { len: 0.4, from: 900, to: 3000, gain: 0.2 }],
  [38.5, 'ZAEVEN.EU', 'thud', { pitch: 95, to: 52 }], [40, '/FANBOX', 'thud', { pitch: 120, to: 60, gain: 0.55 }], [42, 'tour line, last stab', 'thud', { pitch: 80, to: 40 }],
  [43, 'knock', 'thud', { pitch: 95, to: 48 }], [43.5, 'knock', 'thud', { pitch: 85, to: 45, gain: 0.32 }],
];

// ------------------------------------------------------------------ helpers
const BG = {};                                     // full-frame papers, painted once in init
const frac = (u) => ((u % 1) + 1) % 1;
const sheet = (draw) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; draw(g); return c; };
const at = (ctx, x, y, rot, s, fn) => { ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (s !== 1) ctx.scale(s, s); fn(); ctx.restore(); };
const pic = (ctx, im, w, h) => ctx.drawImage(im, -w / 2, -h / 2, w, h);
function soft(ctx, blur, y, a, fn) { ctx.save(); ctx.shadowColor = `rgba(30,10,40,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; fn(); ctx.restore(); }
// size at which str is w pixels wide
const sizes = new Map();
function fit(ctx, str, f, w, max = 900) {
  const key = `${str}|${f(100)}|${w}|${max}`;
  if (!sizes.has(key)) { ctx.font = f(100); const m = ctx.measureText(str); sizes.set(key, Math.min(max, (100 * w) / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft))); }
  return sizes.get(key);
}
// words side by side: their centres, with the same gap between the ink of one and the next
const rows = new Map();
function row(ctx, words, cx, f, gap) {
  const key = `${words}|${cx}|${f}|${gap}`;
  if (!rows.has(key)) {
    ctx.font = f; const w = words.map((str) => { const m = ctx.measureText(str); return m.actualBoundingBoxRight + m.actualBoundingBoxLeft; });
    let x = cx - (w.reduce((a, b) => a + b, 0) + gap * (w.length - 1)) / 2; rows.set(key, w.map((v) => { const c = x + v / 2; x += v + gap; return c; }));
  }
  return rows.get(key);
}
// a word that is stamped on at beat b: comes from close to the lens, overshoots a touch, sits
function stamp(ctx, str, x, y, f, color, u, b, { rot = 0, under = null, from = 1.7, cfg = SPRING.bouncy } = {}) {
  const k = b === null ? 1 : springU(u, b - 0.1, cfg);
  if (k <= 0) return;
  at(ctx, x, y, rot + (1 - k) * 0.09, lerp(from, 1, k), () => {
    if (under) B.centred(ctx, str, 7, 9, f, under);
    B.centred(ctx, str, 0, 0, f, color);
  });
}
// the website's headline: white brush letters on a purple brush stroke that is painted on from the left
function stroke(ctx, IMG, x, y, w, h, rot, p) {
  if (p <= 0) return;
  at(ctx, x, y, rot, 1, () => { ctx.beginPath(); ctx.rect(-w / 2, -h, w * p, 2 * h); ctx.clip(); pic(ctx, IMG.brush, w, h); ctx.scale(-1, -1); pic(ctx, IMG.brush, w * 0.97, h * 0.86); });
}
// one knock from inside, t beats ago: up in a thirtieth of a second, falls back, rattles once
function pop(t, T = 0.42) {
  if (t < 0) return 0;
  if (t < 0.07) return E.outQuad(t / 0.07);
  const x = (t - 0.07) / T;
  if (x < 1) return 1 - x * x;
  const y = (t - 0.07 - T) / (T * 0.55);
  return y < 1 ? 0.2 * 4 * y * (1 - y) : 0;
}
// knocks: [beat, hinge side, angle]; returns the pose of box and lid
function knocks(u, list, rest = 0) {
  let k = null;
  for (const n of list) if (u >= n[0]) k = n;
  if (!k) return { phi: rest, side: -1, y: 0, tilt: 0, open: rest / 0.3 };
  const t = u - k[0], p = pop(t);
  return { side: k[1], phi: Math.max(rest * E.outCubic(prog(t, 0.5, 1)), k[2] * p), y: 0.17 * pop(t, 0.3) * (k[2] / 0.3), tilt: k[1] * 0.05 * Math.exp(-t * 5) * Math.sin(t * 16), open: p };
}
// dancing on the beat: lands (and squashes) on every beat, in the air between
function dance(u, amp = 1) {
  const f = frac(u), hop = 4 * f * (1 - f), sq = Math.exp(-f * 9);
  return { y: 0.2 * hop * amp, tilt: 0.045 * hop * amp * (Math.floor(u) % 2 ? 1 : -1), sy: 1 - 0.075 * sq * amp, sx: 1 + 0.035 * sq * amp };
}
// the website's rays: every 15 degrees a wedge of 5
function rays(ctx, cx, cy, turn, grow, power) {
  if (grow <= 0) return;
  const R = 1750 * grow, g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 1500);
  g.addColorStop(0, `rgba(122,47,142,${power})`); g.addColorStop(1, `rgba(122,47,142,${power * 0.32})`);
  ctx.fillStyle = g; ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = turn + (i * TAU) / 24, w = 0.047, r = R * (0.86 + 0.14 * hash01(i, 21));
    ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - w) * r, cy + Math.sin(a - w) * r); ctx.lineTo(cx + Math.cos(a + w) * r, cy + Math.sin(a + w) * r); ctx.closePath();
  }
  ctx.fill();
}
// paper bits like the ones on the website when you tap the box: thrown up, slowed by the air, sinking
const BITS = ['#7a2f8e', '#cfb0e2', '#f4eeea', '#4c1a59', '#cfb0e2'];
// Words without a backing, and the name on the box, stay free: a bit whose path would cross one of these boxes while
// the words stand there is thrown differently.  seed: [x0, y0, x1, y1, from beat, to beat, only the bits in front]
const TITLE = [[205, 690, 875, 960, 12.6, 16], [165, 1070, 765, 1485, 8.6, 16, true]];
const FREE = { 5: TITLE, 9: TITLE, 12: [[355, 1155, 670, 1245, 37.4, 44], [100, 1415, 925, 1500, 41.6, 44], [185, 795, 795, 1140, 36.6, 44, true]] };
const THROW = new Map();
function bits(ctx, u, b, cx, cy, n, seed, front, power = 1, ring = 90) {
  const now = M.TS(u) - M.TS(b), kd = 2.6;
  if (now < 0 || now > 3.2) return;
  const rnd = (i, k) => (j) => hash01(i * 7 + j + 1009 * k, seed);
  const where = (i, r, t) => {
    const a = -Math.PI / 2 + (r(1) - 0.5) * 2.1, d = ((1500 + 1900 * r(2)) * power * (1 - Math.exp(-kd * t))) / kd + ring;
    return [cx + Math.cos(a) * d + 40 * Math.sin(t * 3 + i), cy + Math.sin(a) * d + 330 * t * t * (0.7 + 0.6 * r(3))];
  };
  const crosses = (i, r) => {
    for (let t = 0; t <= 3.2; t += 1 / 60) {
      const at = b + t / (M.TS(1) - M.TS(0)), [x, y] = where(i, r, t);
      if (FREE[seed].some(([x0, y0, x1, y1, from, to, f]) => (front || !f) && at >= from && at <= to && x > x0 - 40 && x < x1 + 40 && y > y0 - 40 && y < y1 + 40)) return true;
    }
    return false;
  };
  for (let i = 0; i < n; i++) {
    if ((i % 3 === 0) !== front) continue;
    const key = `${seed}/${i}`;
    if (!THROW.has(key)) { let k = 0; while (k < 60 && crosses(i, rnd(i, k))) k++; THROW.set(key, k); }
    if (THROW.get(key) === 60) continue;
    const r = rnd(i, THROW.get(key)), [x, y] = where(i, r, now);
    if (y > H + 40) continue;
    const s = (front ? 34 : 24) * (0.7 + 0.7 * r(4));
    ctx.save(); ctx.translate(x, y); ctx.rotate(r(5) * 6 + now * (r(6) - 0.5) * 9); ctx.scale(1, Math.cos(now * (5 + 7 * r(7)) + i));
    ctx.fillStyle = BITS[i % 5]; ctx.beginPath(); ctx.moveTo(-s, -s * 0.6); ctx.lineTo(s * 0.9, -s * 0.7); ctx.lineTo(s, s * 0.55); ctx.lineTo(-s * 0.85, s * 0.7); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}
// a strip of tape with a line on it, slapped on at beat b
function tape(ctx, IMG, str, x, y, w, h, rot, size, u, b) {
  const k = springU(u, b - 0.1, SPRING.bouncy);
  if (k <= 0) return;
  at(ctx, x, y, rot + (1 - k) * 0.25, lerp(1.6, 1, k), () => { soft(ctx, 10, 5, 0.28, () => pic(ctx, IMG.tape, w, h)); B.centred(ctx, str, 0, 1, CO(size), C.ink); });
}

// ------------------------------------------------------------------ 1  the dark: what is in there? (0-8)
const KNOCK1 = [[-0.05, -1, 0.36], [0.45, 1, 0.24], [2.95, -1, 0.38], [3.45, 1, 0.27]];
function dark(ctx, light, cx, cy) {
  ctx.drawImage(BG.dark, 0, 0);
  if (light > 0) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 1050);
    g.addColorStop(0, `rgba(186,118,214,${0.6 * light})`); g.addColorStop(0.5, `rgba(122,47,142,${0.32 * light})`); g.addColorStop(1, 'rgba(122,47,142,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
}
function hook(ctx, u, IMG) {
  const k = knocks(u, KNOCK1, 0.045 + 0.012 * noise1(u * 6, 4)), light = clamp(0.3 + 0.75 * k.open);
  dark(ctx, light, 600, 960);
  ctx.save(); shake(ctx, u, -0.02, 14, 3, 0.16); shake(ctx, u, 0.5, 8, 5, 0.12); shake(ctx, u, 3, 14, 7, 0.14); shake(ctx, u, 3.5, 10, 9, 0.12);
  const z = 1 + 0.07 * E.inOutSine(prog(u, 0, 4));
  const cam = B.camera({ yaw: 0.5, pitch: 0.2, scale: 212 * z, cx: 536, cy: 1172 }), body = B.bodyXf({ y: k.y, tilt: k.tilt });
  B.beams(ctx, cam, body, 0.42 + 0.3 * k.open, u, { n: 13, len: 1000 });
  B.beams(ctx, cam, body, 1.25 * k.open, u, { n: 9, len: 1500, seed: 6, fan: k.side < 0 ? [-1.25, 0.12] : [-Math.PI - 0.12, -Math.PI + 1.25] });
  B.drawBox(ctx, cam, body, B.lidXf(body, B.hinge(k.side, k.phi)), { front: TEX.mystery, glow: clamp(0.6 + 0.6 * k.open), leak: 0.85 * (1 - k.open) * (0.9 + 0.1 * noise1(u * 8, 2)), shadow: 0.5 });
  ctx.restore();
  // the question: there from the first frame, the second half with the second knock; each word nods as it is spoken
  const nod = (b) => 1 + 0.055 * Math.exp(-Math.max(0, u - b) * 5) * (u >= b ? 1 : 0), f = BR(228), r1 = row(ctx, ['WAS', 'IST'], 540, f, 62), r2 = row(ctx, ['DA', 'DRIN?'], 540, f, 54);
  const word = (str, x, y, b, say, rot) => at(ctx, x, y, 0, nod(say), () => stamp(ctx, str, 0, 0, f, C.white, u, b, { rot, under: C.deep, from: 1.45 }));
  word('WAS', r1[0], 384, null, 1.0, -0.04); word('IST', r1[1], 384, null, 1.41, 0.015);
  stroke(ctx, IMG, 540, 640, 1020, 280, -0.02, E.outCubic(prog(u, 0.3, 0.75)));
  word('DA', r2[0], 640, 0.5, 1.94, -0.035); word('DRIN?', r2[1], 640, 0.5, 2.42, 0.01);
}
function gap(ctx, u, IMG) {                                    // close-up of the corner, light through the gap
  const p = prog(u, 4, 6), tr = noise1(u * 13, 8);
  dark(ctx, 0.75 + 0.15 * tr, 760, 980);
  const cam = B.camera({ yaw: 0.74, pitch: 0.12, scale: 372 + 46 * p, at: [D.a * 0.55, D.h - 0.35, D.b * 0.4], cx: 520, cy: 1196, dist: 8, roll: -0.05 });
  const body = B.bodyXf({ tilt: 0.008 * tr }), lid = B.lidXf(body, B.hinge(-1, 0.07 + 0.05 * p + 0.028 * Math.abs(tr)));
  B.beams(ctx, cam, body, 1.0 + 0.25 * tr, u, { n: 17, len: 1700, seed: 4 });
  B.drawBox(ctx, cam, body, lid, { front: TEX.mystery, glow: 1, leak: 0.95 + 0.05 * tr, shadow: 0, cut: 20 });
  stamp(ctx, 'VIELLEICHT', 540, 380, BR(fit(ctx, 'VIELLEICHT', BR, 930)), C.white, u, 4.5, { rot: -0.03, under: C.deep });
  stamp(ctx, 'SCHON', 540, 604, BR(236), C.lavender, u, 5.32, { rot: 0.02, under: C.deep, from: 1.4 });
}
function tremble(ctx, u, IMG) {                                // the whole box is about to burst; then silence
  const p = prog(u, 6, 7.5), hush = u >= 7.5, a = hush ? 0 : 0.35 + 0.65 * p, n = (k) => a * noise1(u * 17, k);
  dark(ctx, hush ? 0 : 0.45 + 0.5 * p, 540, 1080);
  const cam = B.camera({ yaw: 0.46, pitch: 0.22, scale: hush ? 205 : 186 + 19 * p, cx: 540 + 16 * n(1), cy: 1190 + 12 * n(2) });
  const body = B.bodyXf({ y: 0.12 * Math.abs(n(3)), tilt: 0.075 * n(4), yaw: 0.05 * n(5) });
  const lid = B.lidXf(body, B.hinge(n(6) > 0 ? -1 : 1, hush ? 0 : 0.03 + 0.13 * Math.abs(n(6))));
  if (!hush) B.beams(ctx, cam, body, 0.55 + 0.85 * p, u, { n: 21, len: 1000 + 700 * p, seed: 9 });
  B.drawBox(ctx, cam, body, lid, { front: TEX.mystery, glow: hush ? 0 : 1, leak: hush ? 0 : 0.6 + 0.4 * p, shadow: 0.5, dark: hush ? 0.26 : 0 });
  if (!hush) {
    stamp(ctx, 'BALD', 540 + 10 * n(7), 500 + 8 * n(8), BR(fit(ctx, 'BALD', BR, 900)), C.white, u, 6, { rot: -0.03, under: C.purple, from: 1.22, cfg: SPRING.snappy });
  }
}

// ------------------------------------------------------------------ 2  the drop: ZAEVEN FANBOX 2027 (8-16)
function drop(ctx, u, IMG) {
  ctx.drawImage(BG.paper, 0, 0);
  const cx = 540, oy = 1035;
  rays(ctx, cx, oy, 0.06 * (u - 8), E.outExpo(prog(u, 8, 8.6)), lerp(0.62, 0.26, E.outCubic(prog(u, 8.2, 10.5))));
  ctx.save();
  shake(ctx, u, 8, 26, 11, 0.22); shake(ctx, u, 9, 12, 13, 0.15); shake(ctx, u, 12, 14, 15, 0.16); shake(ctx, u, 15, 10, 17, 0.12);
  M.zoomAbout(ctx, lerp(1.16, 1, springU(u, 7.98, SPRING.snappy)) * (1 + 0.025 * E.inOutSine(prog(u, 9, 16))), cx, 1000);
  bits(ctx, u, 8, cx, oy, 84, 5, false); bits(ctx, u, 12, cx, oy, 40, 9, false, 0.75);
  const d = dance(u, u < 14.95 ? 1 : 0.4), cam = B.camera({ yaw: 0.46, pitch: 0.3, scale: 186, cx, cy: 1222 });
  const body = B.bodyXf({ y: d.y, tilt: d.tilt, sx: d.sx, sy: d.sy * (1 - 0.12 * Math.exp(-(u - 8) * 5)) });
  const t = u - 8, back = clamp((u - 14.45) / 0.55);
  let lid = null;
  if (t < 1.2) lid = B.lidXf(body, { y: 9.5 * t, x: 1.1 * t, rz: -2.3 * t, rx: 1.4 * t });
  else if (u > 14.45) { const r = 1 - back * back; lid = B.lidXf(body, { y: 6.2 * r, rz: 0.5 * r, ...(u > 15 ? B.hinge(-1, 0.12 * pop(u - 15, 0.3)) : {}) }); }
  const shut = u > 14.95 ? 1 : 0;
  // the letters leave the box one after the other and land in a row
  const letter = (i, inBox) => {
    const [ch, b] = LETTERS[i], p = prog(u, b - 0.62, b);
    if (p <= 0 || (p < 0.32) !== inBox) return;
    const x1 = 160 + 152 * i, y1 = 612 + (i % 2 ? 9 : -7), q = E.outCubic(p), hit = u >= b ? Math.exp(-(u - b) * 7) : 0;
    const x = lerp(cx + (i - 2.5) * 30, x1, q), y = lerp(oy + 60, y1, q) - 170 * Math.sin(Math.PI * p) * (1 - p), s = lerp(0.45, 1, E.outBack(p, 1.4)) * (1 + 0.16 * hit);
    const turn = (1 - q) * (i % 2 ? 2.4 : -2.4) + [-0.07, 0.05, -0.035, 0.07, -0.05, 0.04][i], im = IMG[`l${i}`], h = 205;
    at(ctx, x, y, turn, s, () => pic(ctx, im, (h * im.width) / im.height, h));
  };
  const maybe = springU(u, 13.65, SPRING.bouncy);
  B.drawBox(ctx, cam, body, lid, { glow: shut ? 0.4 : 1, lidOver: true, sticker: maybe > 0 ? { tex: TEX.maybe, y: 0.37, w: 2.7, h: 0.5, r: -0.035, k: lerp(1.7, 1, maybe) } : null, inside: (c) => { for (let i = 0; i < 6; i++) letter(i, true); } });
  if (!shut) B.bloom(ctx, cam, body, 0.75 + 0.2 * Math.exp(-frac(u) * 5));
  bits(ctx, u, 8, cx, oy, 84, 5, true); bits(ctx, u, 12, cx, oy, 40, 9, true, 0.75);
  // the poster's band with the name, slapped across
  const w = E.outExpo(prog(u, 8.55, 9)), k = 0.93, kw = k * 0.9;
  if (w > 0) {
    at(ctx, cx - (1 - w) * 1300, 382, -0.012 - (1 - w) * 0.06, 1, () => pic(ctx, IMG.band, 1108 * k, 280 * k));
    const s = springU(u, 8.9, SPRING.bouncy);
    if (s > 0) at(ctx, cx, 385 + 10 * kw, (1 - s) * 0.08, lerp(1.6, 1, s), () => pic(ctx, IMG.word, 1116.7 * kw, 296.9 * kw));
  }
  for (let i = 0; i < 6; i++) letter(i, false);
  stamp(ctx, '2027', cx, 832, BR(244), C.purple, u, 12, { rot: -0.035, under: null, from: 2 });
  ctx.restore();
}

// ------------------------------------------------------------------ 3  limited, on the tour (16-24)
const ROLL = SHOWS.map((_, i) => 18 + i * 0.5);                // every eighth note the next date (audio/score.py)
function wall(ctx, u) {                                        // an endless roll of the 12 dates; one stands in the gap over the box
  let p = 0; for (let i = 1; i < 12; i++) p += E.outExpo(prog(u, ROLL[i] - 0.09, ROLL[i] + 0.3));
  for (let j = Math.floor(p) - 5; j <= Math.floor(p) + 8; j++) {
    const i = ((j % 12) + 12) % 12, side = j % 2 ? 1 : -1, q = E.outExpo(prog(u, 15.75 + (j + 5) * 0.035, 16.8 + (j + 5) * 0.035)), y = 780 + (j - p) * 160;
    if (y < -90 || y > H + 90) continue;
    const near = clamp(1.25 - Math.abs(j - p) * 1.9) * prog(u, 16.6, 17.2), hot = j === i && u >= ROLL[i] ? Math.exp(-(u - ROLL[i]) * 6) : 0, x = 44 + side * (1 - q) * 1250;
    const [d, c] = SHOWS[i], size = Math.min(172, fit(ctx, c, CO, 760));
    ctx.textAlign = 'left'; ctx.font = CO(86); ctx.fillStyle = `rgba(207,176,226,${lerp(0.17, 1, near)})`; ctx.fillText(d, x, y + 58);
    ctx.font = CO(size); ctx.fillStyle = `rgba(255,255,255,${lerp(0.12, 1, near)})`; ctx.fillText(c, x + 218 + 26 * hot, y + 58);
  }
}
const spin = (u) => TAU * (1 - E.outCubic(prog(u, 15.9, 18.05)));
function tourBox(ctx, u, cam, lidPose, opts = {}) {
  const th = spin(u), d = dance(u, u < 18 ? 0.35 : 0.8), body = B.bodyXf({ yaw: th + (u > 18 ? 0.07 * Math.sin((u - 18) * Math.PI * 0.5) : 0), y: d.y, tilt: d.tilt * 0.6, sx: d.sx, sy: d.sy });
  const band = { back: true, left: true, right: th < TAU - 0.25, front: th < 4 };
  B.drawBox(ctx, cam, body, lidPose === null ? null : B.lidXf(body, lidPose || {}), { band, ...opts });
  // the ribbon runs in from the right and winds on while the box turns; at the end its tail snaps to the edge
  if (th > 0.02 || u < 18.15) {
    let e = null;
    for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
      const q = D.band.map((y) => cam.project(body([x * D.a, y, z * D.b])));
      if (!e || q[0][0] > e[0][0]) e = q;
    }
    const r = lerp(W + 80, e[0][0], E.inCubic(prog(u, 17.8, 18.12)));
    if (r > e[0][0] + 2) {
      const w = 16 * Math.sin(u * 9), q = [[e[1][0], e[1][1]], [r, e[1][1] - 46 + w], [r, e[0][1] - 46 + w], [e[0][0], e[0][1]]];
      B.poly(ctx, q); ctx.fillStyle = C.lavender; ctx.fill(); ctx.strokeStyle = C.ink; ctx.lineWidth = 3.4; ctx.lineJoin = 'round'; ctx.stroke();
    }
  }
}
function headline(ctx, u, IMG, dy = 0) {
  const strip = (im, str, x, y, w, h, rot, size, b, side) => {
    const k = springU(u, b - 0.44, SPRING.snappy);
    if (k <= 0) return;
    at(ctx, x + side * (1 - k) * 1250, y + dy, rot + side * (1 - k) * 0.12, 1, () => { soft(ctx, 20, 10, 0.45, () => pic(ctx, im, w, h)); B.centred(ctx, str, 0, 2, CO(size), C.ink); });
  };
  strip(IMG.scrapWhite, 'LIMITIERT', 500, 392, 800, 216, -0.03, fit(ctx, 'LIMITIERT', CO, 690), 17, -1);
  strip(IMG.scrapLav, 'AUF DER TOUR', 580, 592, 820, 180, 0.018, fit(ctx, 'AUF DER TOUR', CO, 700), 18.5, 1);
}
function tour(ctx, u, IMG) {
  ctx.drawImage(BG.purple, 0, 0);
  ctx.save();
  shake(ctx, u, 17, 11, 21, 0.14); shake(ctx, u, 18.5, 11, 23, 0.14);
  wall(ctx, u);
  const o = E.inOutCubic(prog(u, 21, 24));
  tourBox(ctx, u, B.camera({ yaw: lerp(0.34, 0.86, o), pitch: 0.2, scale: lerp(206, 218, o), cx: 540, cy: lerp(1216, 1200, o) }), {}, { shadow: 0.42 });
  headline(ctx, u, IMG);
  ctx.restore();
}

// ------------------------------------------------------------------ 4  what is inside? still open (24-36)
const NOTE = NOTES.map((b, i) => ({ b, x: (hash01(i, 31) - 0.5) * 2.1, z: (hash01(i, 32) - 0.5) * 1.15, y: 0.06 + i * 0.045, ry: (hash01(i, 33) - 0.5) * 2.2, rx: 3.6 * (hash01(i, 34) - 0.5), rz: 3.2 * (hash01(i, 35) - 0.5), tex: [0, 1, 3, 2, 4][i % 5] }));
function notes(ctx, cam, u, inside) {                          // thrown in from both sides, over the rim, landing on the beat
  for (const [i, n] of NOTE.entries()) {
    const q = clamp((u - n.b + 1.1) / 1.1), f = 1 - q, side = i % 2 ? 1 : -1;
    if (q <= 0) continue;
    const x = lerp(side * 3.4, n.x, q), y = lerp(1.7, n.y, q) + 8.8 * q * f, isIn = y < D.h - 0.1 && Math.abs(x) < D.a;
    if (isIn !== inside) continue;
    B.note(ctx, cam, TEX.notes[n.tex], [x, y, n.z - 0.3 * f], { ry: n.ry + 2.2 * f * side, rx: n.rx * f * 1.2, rz: side * 1.1 * f, s: 1.02 });
  }
}
// the camera rises to look into the box (b24), then goes nearly overhead for the question (b29)
const openPose = (u) => {
  const p = E.inOutCubic(prog(u, 23.95, 25.5)), q = E.inOutCubic(prog(u, 28.2, 30.2)), r = E.inOutSine(prog(u, 25.5, 36));
  return { yaw: lerp(0.86, 0.26, p) - 0.14 * q - 0.04 * r, pitch: lerp(0.2, 0.98, p) + 0.24 * q, scale: lerp(218, 236, p) + 10 * r, cy: lerp(1200, 1080, p) - 8 * q, aty: lerp(1, 1.25, p) };
};
const poseCam = (c) => B.camera({ yaw: c.yaw, pitch: c.pitch, scale: c.scale, cx: 540, cy: c.cy, at: [0, c.aty, 0] });
const openCam = (u) => poseCam(openPose(u));
function open(ctx, u, IMG) {
  const p = E.inOutCubic(prog(u, 23.95, 24.95)), edge = lerp(H + 90, -90, p);
  if (p < 1) { ctx.save(); ctx.translate(0, -p * 900); ctx.drawImage(BG.purple, 0, 0); ctx.drawImage(BG.purple, 0, H); wall(ctx, u); ctx.restore(); headline(ctx, u, IMG, -p * 900); }
  // the light sheet of paper slides up from below, torn along its upper edge
  ctx.save(); soft(ctx, 30, -8, 0.5, () => { ctx.fillStyle = C.light; torn(ctx, edge, 12); ctx.fill(); });
  torn(ctx, edge + 14, 13); ctx.clip(); ctx.drawImage(BG.paper, 0, 0); ctx.restore();
  ctx.save();
  shake(ctx, u, 26.5, 13, 31, 0.15); shake(ctx, u, 32, 8, 33, 0.12);
  // a torn piece of lavender paper lies under the box
  const lay = E.outCubic(prog(u, 24.15, 25.1));
  if (lay > 0) at(ctx, 548, 1130 + (1 - lay) * 900, -0.075 + (1 - lay) * 0.2, 1 + 0.02 * (u - 25), () => soft(ctx, 16, 8, 0.22, () => pic(ctx, IMG.lavender, 1190, 830)));
  const cam = openCam(u), t = u - 24;
  let bump = 0; for (const b of NOTES) if (u >= b) bump = Math.exp(-(u - b) * 9);
  const body = B.bodyXf({ sy: 1 - 0.035 * bump, sx: 1 + 0.018 * bump, tilt: u > 28.9 ? 0.012 * bump * (Math.floor(u * 2) % 2 ? 1 : -1) : 0, yaw: 0.03 * Math.sin(u * 0.9) });
  const lid = t < 1.4 ? B.lidXf(body, { y: t > 0 ? 6.2 * t + 1.5 * t * t : 0, x: -1.5 * Math.max(0, t), rz: 0.9 * Math.max(0, t), rx: -0.7 * Math.max(0, t) }) : null;
  const band = { front: true, right: true, back: true, left: true };
  B.drawBox(ctx, cam, body, lid, { band, glow: 0.1 * (1 - prog(u, 24, 25)), shadow: 0.26, lidOver: true, inside: () => notes(ctx, cam, u, true) });
  notes(ctx, cam, u, false);
  ctx.restore();
  // words: the answer to the first question of the film, then the question to the fans
  const out = E.inCubic(prog(u, 28.45, 28.95));
  if (out < 1) {
    ctx.save(); ctx.translate(-out * 1200, out * 60); ctx.rotate(-out * 0.12);
    stamp(ctx, 'WAS DRIN IST?', 540, 344, BR(fit(ctx, 'WAS DRIN IST?', BR, 880)), C.ink, u, 24.5, { rot: -0.02 });
    stroke(ctx, IMG, 540, 566, 1000, 270, -0.02, E.outCubic(prog(u, 26.32, 26.6)));
    stamp(ctx, 'NOCH OFFEN.', 540, 566, BR(fit(ctx, 'NOCH OFFEN.', BR, 850)), C.white, u, 26.5, { rot: -0.02, from: 1.9 });
    ctx.restore();
  }
  const f = BR(158), r = row(ctx, ['WAS', 'WÜRDEST'], 540, f, 46);
  stamp(ctx, 'WAS', r[0], 338, f, C.ink, u, 29, { rot: -0.04, from: 1.35 });
  stamp(ctx, 'WÜRDEST', r[1], 332, f, C.ink, u, 29.36, { rot: 0.01, from: 1.35 });
  stroke(ctx, IMG, 540, 540, 1040, 238, -0.02, E.outCubic(prog(u, 29.9, 30.5)));
  stamp(ctx, 'DU REINPACKEN?', 540, 540, BR(fit(ctx, 'DU REINPACKEN?', BR, 900)), C.white, u, 30.2, { rot: -0.02 });
  tape(ctx, IMG, 'SCHREIB’S IN DIE KOMMENTARE', 520, 1424, 850, 122, 0.03, 68, u, 32);
  bubble(ctx, u, 32.5);
}
function torn(ctx, y, seed) {
  ctx.beginPath(); ctx.moveTo(-60, H + 200); ctx.lineTo(-60, y);
  for (let i = 0; i <= 30; i++) ctx.lineTo(-60 + i * 40, y + (hash01(i, seed) - 0.5) * 34);
  ctx.lineTo(W + 60, H + 200); ctx.closePath();
}
function bubble(ctx, u, b) {                                   // the website's chat bubble: that's where the answer goes
  const k = springU(u, b - 0.1, SPRING.bouncy);
  if (k <= 0) return;
  at(ctx, 896, 1262, 0.06 + 0.03 * Math.sin(u * Math.PI), k * 1.12, () => {
    const p = new Path2D('M-88 -58L84 -66L92 40L8 46L-26 92L-34 48L-92 44Z');
    soft(ctx, 12, 6, 0.3, () => { ctx.strokeStyle = C.light; ctx.lineWidth = 18; ctx.lineJoin = 'round'; ctx.stroke(p); });
    ctx.fillStyle = C.purple; ctx.fill(p);
    for (let i = 0; i < 3; i++) { const y = -9 - 9 * Math.max(0, Math.sin((u * 1 - i * 0.18) * TAU)); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-42 + i * 42, y, 12, 0, TAU); ctx.fill(); }
  });
}

// ------------------------------------------------------------------ 5  the lid slams; the end card (35.3-44)
const KNOCK2 = [[42.95, -1, 0.34], [43.45, 1, 0.26]];
const fall = (u) => { const s = clamp((u - 35.3) / 0.7); return 7.3 * (1 - s * s); };
function slam(ctx, u) {                                        // seen from above: the lid comes past the camera
  const cam = openCam(u), body = B.bodyXf({}), y = fall(u);
  if (u < 35.3) return;
  B.drawBox(ctx, cam, body, B.lidXf(body, { y, z: -0.5 * (y / 7.3), rx: -0.1 * (y / 7.3) }), { lidOver: true, lidOnly: true });
}
function end(ctx, u, IMG) {
  ctx.drawImage(BG.paper, 0, 0);
  const cx = 540, p = springU(u, 36.12, SPRING.gentle), k = knocks(u, KNOCK2);
  rays(ctx, cx, 905, 0.05 * (u - 36), E.outExpo(prog(u, 36, 36.7)), lerp(0.5, 0.24, prog(u, 36, 38)));
  ctx.save();
  shake(ctx, u, 36, 24, 41, 0.2); shake(ctx, u, 38.5, 9, 43, 0.12); shake(ctx, u, 42, 12, 45, 0.15); shake(ctx, u, 43, 12, 47, 0.12); shake(ctx, u, 43.5, 9, 49, 0.12);
  bits(ctx, u, 36, cx, 960, 60, 12, false, 0.8, 330);
  const c0 = openPose(36), c1 = { yaw: 0.48, pitch: 0.27, scale: 162, cy: 884, aty: 1 }, m = (key) => lerp(c0[key], c1[key], p);
  const cam = poseCam({ yaw: m('yaw'), pitch: m('pitch'), scale: m('scale'), cy: m('cy'), aty: m('aty') });
  const hit = Math.exp(-(u - 36) * 4.5), d = u > 37 && u < 42.9 ? dance(u, 0.7) : { y: 0, tilt: 0, sx: 1, sy: 1 };
  const body = B.bodyXf({ y: d.y + k.y, tilt: d.tilt + k.tilt, sx: d.sx * (1 + 0.06 * hit), sy: d.sy * (1 - 0.13 * hit) });
  B.drawBox(ctx, cam, body, B.lidXf(body, B.hinge(k.side, k.phi)), { band: { front: true, right: true, left: true, back: true }, glow: clamp(k.open * 1.4) });
  if (k.open > 0.02) B.bloom(ctx, cam, body, 0.8 * k.open, 0.8);
  bits(ctx, u, 36, cx, 960, 60, 12, true, 0.8, 330);
  // the headline of the page
  stroke(ctx, IMG, cx, 338, 780, 206, -0.026, E.outCubic(prog(u, 36.4, 36.8)));
  stroke(ctx, IMG, cx, 512, 1024, 224, -0.026, E.outCubic(prog(u, 36.6, 37.05)));
  stamp(ctx, 'ZAEVEN', cx, 338, BR(fit(ctx, 'ZAEVEN', BR, 610)), C.white, u, 36.75, { rot: -0.026 });
  stamp(ctx, 'FANBOX 2027', cx, 512, BR(fit(ctx, 'FANBOX 2027', BR, 870)), C.white, u, 37, { rot: -0.026 });
  // where to go
  const x = 512;
  stamp(ctx, 'MEHR AUF', x, 1204, CO(72), C.ink, u, 37.5, { from: 1.3 });
  const s = E.outExpo(prog(u, 37.8, 38.4));
  if (s > 0) at(ctx, x + (1 - s) * 1200, 1322, -0.018, 1, () => soft(ctx, 16, 8, 0.32, () => pic(ctx, IMG.strip, 890, 198)));
  const f = CO(fit(ctx, 'ZAEVEN.EU/FANBOX', CO, 776)); ctx.font = f;
  const w1 = ctx.measureText('ZAEVEN.EU').width, w2 = ctx.measureText('/FANBOX').width, wd = w1 + w2;
  const part = (str, dx, col, b) => { const q = springU(u, b - 0.1, SPRING.bouncy); if (q > 0) at(ctx, x, 1322, -0.018, 1, () => at(ctx, dx, 0, 0, lerp(1.7, 1, q), () => B.centred(ctx, str, 0, 0, f, col))); };
  part('ZAEVEN.EU', -wd / 2 + w1 / 2, C.white, 38.5); part('/FANBOX', wd / 2 - w2 / 2, C.lavender, 40);
  stamp(ctx, 'TOUR 2027 · 12 STÄDTE · 06.08. – 22.10.', x, 1458, CO(56), C.purple, u, 42, { from: 1.35 });
  ctx.restore();
}

// ------------------------------------------------------------------ the film
const letters = Object.fromEntries(['1F', '2A', '3N', '4B', '5O', '6X'].map((n, i) => [`l${i}`, `assets/letters/${n}.png`]));
M.film({
  fonts: [BR(100), CO(100), CO(100, 600)],
  images: {
    paper: 'assets/img/paper.jpg', purple: 'assets/img/purple-bg.jpg', lavender: 'assets/img/lavender-patch.webp', brush: 'assets/img/brush-wide.webp',
    strip: 'assets/img/purple-strip.webp', tape: 'assets/img/tape-1.webp', band: 'assets/img/band.png', word: 'assets/img/brushword.png', logo: 'assets/img/logo.svg',
    scrapWhite: 'assets/img/scrap-white.webp', scrapLav: 'assets/img/scrap-lavender.webp', scrapKraft: 'assets/img/scrap-kraft.webp', scrapBeige: 'assets/img/scrap-beige.webp', ...letters,
  },
  hits: HITS,
  samples: 12,
  init(ctx, IMG) {
    B.initBox(IMG);
    BG.paper = sheet((g) => { fill(g, C.paper); g.globalAlpha = 0.95; g.fillStyle = g.createPattern(IMG.paper, 'repeat'); g.scale(1.7, 1.7); g.fillRect(0, 0, W, H); });
    BG.purple = sheet((g) => { M.cover(g, IMG.purple, 0, 0, W, H, { fx: 0.35, zoom: 1.02 }); g.fillStyle = 'rgba(34,10,46,.42)'; g.fillRect(0, 0, W, H); });
    BG.dark = sheet((g) => {
      M.cover(g, IMG.purple, 0, 0, W, H, { fx: 0.7, zoom: 1.05 }); g.fillStyle = 'rgba(16,6,22,.8)'; g.fillRect(0, 0, W, H);
      torn(g, 1352, 19); g.fillStyle = 'rgba(8,2,12,.5)'; g.fill();                  // the table it stands on
      const v = g.createRadialGradient(540, 960, 420, 540, 960, 1250); v.addColorStop(0, 'rgba(8,2,12,0)'); v.addColorStop(1, 'rgba(8,2,12,.72)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
    });
  },
  draw(ctx, u, t, IMG) {
    ctx.imageSmoothingQuality = 'high';
    if (u < 4) return hook(ctx, u, IMG);
    if (u < 6) return gap(ctx, u, IMG);
    if (u < 8) return tremble(ctx, u, IMG);
    if (u < 15.62) return drop(ctx, u, IMG);
    if (u < 16.12) {                                         // whip: the drop leaves to the left, the wall follows
      const w = E.inOutCubic(prog(u, 15.62, 16.12)); fill(ctx, C.night);
      ctx.save(); ctx.translate(-w * W, 0); drop(ctx, u, IMG); ctx.restore();
      ctx.save(); ctx.translate((1 - w) * W, 0); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); tour(ctx, u, IMG); ctx.restore();
      return undefined;
    }
    if (u < 23.95) return tour(ctx, u, IMG);
    if (u < 36) { open(ctx, u, IMG); return slam(ctx, u); }
    return end(ctx, u, IMG);
  },
});
