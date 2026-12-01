// Es schneit – Kinder-Hardstyle (ZAEVEN Remix), the full music video for YouTube, 16:9. A pure
// function of time: window.seek(t) paints frame t (lib/motion.js). Timing in beats u on the remix
// grid (150 bpm, 0.4 s): u = 0 is the first sung "schneit" (remix beat 20). docs/shotlist.md is the
// plan. The cast and primitives come from the TikTok preview (lib/cast.js); scenes are composed
// for the wide frame here.
import * as M from './lib/motion.js';
import { C, DISPLAY, UI, THEME, frac, circle, sglyph, word, crystal, snow, sky, stars, moon, moonBody, sun, snowman, kid, house, pine, desk } from './lib/cast.js';

const { W, H, FORMAT, E, prog, lerp, clamp, springU, SPRING, wobble, font, fitSize, hash01, mix, TAU, bump } = M;
const S = FORMAT.safe;                        // 16x9: x 96..1824, y 60..1020

// ---------------------------------------------------------------- the grid
// kicks (remix arrangement in score.py, shifted by 20 beats)
const FULL = [[12, 60], [108, 172], [204, 236], [300, 337], [340, 372]];
const FILLS = [139.5, 171.5, 235.5, 371.5];
function kickG(u) {
  for (const [a, b] of FULL) if (u >= a && u < b) return Math.exp(-frac(u) * 6);
  for (const f of FILLS) if (u >= f && u < f + 0.5) return Math.exp(-(u - f) * 6);
  if (u >= 388 && u < 392) return Math.exp(-(u - 388) * 3);
  if (u >= -4 && u < 7) return 0.45 * Math.exp(-frac(u) * 7);
  if ((u >= 60 && u < 72) || (u >= 188 && u < 200)) return Math.floor(u) % 2 === 0 ? 0.5 * Math.exp(-frac(u) * 6) : 0;
  if (u >= 284 && u < 298) return 0.4 * Math.exp(-frac(u) * 7);
  return 0;
}
// the reused refrain scenes run on the preview's local clock (12..44) where every beat is a kick
function kickL(u) {
  if (u >= 12 && u < 60) return Math.exp(-frac(u) * 6);
  if (u >= -4 && u < 7) return 0.45 * Math.exp(-frac(u) * 7);
  return 0;
}
const kickN = (u) => (u >= 12 && u < 60 ? Math.floor(u) - 12 : 0);
let VAR = 0;   // 0 refrain 1, 1 refrain 3 (+ the new snowman friend), 2 final refrain (day)

// Lead hook (score.py HOOK), [eighth, length, midi], and where it plays / where the music box plays it.
const HOOK8 = [[0, 2, 84], [2, 1, 81], [3, 2, 84], [5, 1, 81], [6, 2, 89], [8, 1, 88], [9, 1, 86], [10, 2, 84], [12, 1, 79], [13, 1, 84], [14, 2, 88],
  [16, 2, 86], [18, 1, 83], [19, 2, 86], [21, 1, 83], [22, 2, 91], [24, 1, 88], [25, 1, 86], [26, 2, 84], [28, 1, 83], [29, 1, 84], [30, 2, 88],
  [32, 2, 84], [34, 1, 81], [35, 2, 84], [37, 1, 81], [38, 2, 89], [40, 1, 91], [41, 1, 89], [42, 2, 88], [44, 1, 86], [45, 1, 84], [46, 2, 88],
  [48, 1, 86], [49, 1, 88], [50, 1, 89], [51, 1, 88], [52, 2, 86], [54, 1, 83], [55, 1, 79], [56, 6, 84], [62, 1, 79], [63, 1, 83]];
const PLAYS = [[-20, 0, 4], [44, 0, 4], [108, 0, 8], [140, 0, 8], [172, 4, 8], [340, 0, 8], [372, 4, 8]];   // [u at bar0, bar0, bar1]
const NOTES = PLAYS.flatMap(([u0, b0, b1]) => HOOK8.filter(([e]) => e >= b0 * 8 && e < b1 * 8).map(([e, l, m]) => [u0 + (e - b0 * 8) / 2, l / 2, m, (e / 2) % 16]));

// sung "schneit" (stamps) and every visual accent, for render.mjs --hits / sync.py (no SFX: the score has them)
const HITS = [
  [-16, 'ZAEVEN REMIX credit'], [0, 'SCHNEIT (tag)'], [2, 'SCHNEIT (tag)'], [4, 'SCHNEIT (tag)'], [12, 'DROP refrain 1'], [14, 'SCHNEIT'],
  [16, 'houses'], [20, 'planet'], [28, 'flakes'], [36, 'sled'], [44, 'hook + title'], [52, 'close-up'], [60, 'verse 1: snowball fight'],
  [76, 'snow globe'], [78, 'SCHNEIT'], [92, 'SCHNEIT'], [94, 'SCHNEIT'], [108, 'DROP 1 party'], [124, 'chop + conga'], [140, 'chop + kaleidoscope'],
  [156, 'chop + sky sled'], [172, 'breather'], [188, 'verse 2: build a snowman'], [200, 'face'], [203, 'alive'], [204, 'refrain 3'],
  [236, 'bridge'], [248, 'grey -> white'], [258, 'blanket'], [268, 'sunrise'], [276, 'wake up'], [288, 'flake on the nose'],
  [300, 'final refrain (day)'], [332, 'SCHNEIT (tag 2)'], [334, 'SCHNEIT'], [336, 'SCHNEIT'], [340, 'DROP 2'], [348, 'conga'], [356, 'chop'],
  [364, 'sky sled'], [372, 'end: SCHNEIT!'], [388, 'end hit'],
];

// ---------------------------------------------------------------- shared bits
function ground(ctx, y, color = C.snow, amp = 26, seed = 1, shift = 0) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(-10, H + 10);
  for (let x = -10; x <= W + 10; x += 30) ctx.lineTo(x, y + Math.sin((x + shift) / 260 + seed) * amp + Math.sin((x + shift) / 97 + seed * 3) * amp * 0.25);
  ctx.lineTo(W + 10, H + 10); ctx.closePath(); ctx.fill();
}
const VILLAGE = [[230, 150, 3], [560, 175, 4], [960, 200, 5], [1360, 175, 6], [1690, 150, 7]];
function village(ctx, y, open = () => 0) {
  ctx.fillStyle = mix(C.ice, C.dusk, 0.25);
  ctx.beginPath(); ctx.moveTo(0, y - 40); ctx.bezierCurveTo(500, y - 120, 1300, y - 10, W, y - 90); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  for (const x of [80, 400, 760, 1160, 1530, 1850]) pine(ctx, x, y - 30 + (x % 3) * 8, 120);
  VILLAGE.forEach(([x, w, s], i) => house(ctx, x, y + (i % 2) * 14, w, open(i), s));
  ground(ctx, y + 40, C.snow, 18, 2);
}
// melody flakes: every lead / music-box note pops a crystal at its pitch; region [x0, x1] x [yHi, yLo]
function noteFlakes(ctx, u, { x0 = 140, x1 = W - 140, yHi = 160, yLo = 520, drift = 24, avoid = null } = {}) {
  for (const [u0, len, m, pos] of NOTES) {
    if (u < u0 - 0.05 || u > u0 + 3.4) continue;
    const kj = springU(u, u0 - 0.05, SPRING.bouncy);
    const age = u - u0;
    let x = x0 + ((pos % 8) / 8) * (x1 - x0) + 30;
    if (avoid && Math.abs(x - avoid[0]) < avoid[1]) x += x < avoid[0] ? -avoid[1] * 0.7 : avoid[1] * 0.7;
    const y = yLo - ((m - 79) / 12) * (yLo - yHi) - age * drift;
    const s = kj * (1 - E.inCubic(prog(age, 2.0, 3.4)));
    crystal(ctx, x, y, (26 + len * 14) * s, age * 0.8 + pos, 7, m >= 88 ? C.carrot : C.snow, 1);
  }
}
// a big SCHNEIT! slam (vocal chops, end)
function slam(ctx, u, u0, x, y, size, { dur = 2.2, rot = -0.06, color = C.snow } = {}) {
  if (u < u0 - 0.4 || u > u0 + dur + 0.5) return;
  const out = E.inBack(prog(u, u0 + dur, u0 + dur + 0.45), 1.5);
  word(ctx, 'SCHNEIT!', x, y - out * 900, size, (j) => {
    const kj = springU(u, u0 - 0.36 + j * 0.02, SPRING.snappy);
    if (kj <= 0) return null;
    const sq = 0.15 * wobble(u - (u0 + j * 0.02), 2.4, 5);
    return { s: lerp(1.9, 1, kj), sx: 1 + sq, sy: 1 - sq, rot: rot * kj, color: j === 7 ? (color === C.snow ? C.carrot : C.snow) : color };
  });
}

// ---------------------------------------------------------------- 1. intro, tag, build   (u -20..12)
const TAG = ['ES SCHNEIT,', 'ES SCHNEIT,', 'ES SCHNEIT!'];
function fallIntro(u, d) {   // exact integral of the fall speed (steady, build ramp, freeze)
  const v = 34;
  if (u < 5) return d * v * (u + 20);
  const p = clamp((Math.min(u, 11.5) - 5) / 6.5);
  return d * v * (25 + 6.5 * p + 58.5 * p ** 4);
}
const speedIntro = (u) => (u < 5 || u >= 11.5 ? 34 : 34 * (1 + 36 * ((u - 5) / 6.5) ** 3));

function tagLines(ctx, u, u0, yTop = 300, exitAt = 5) {
  const size = Math.min(165, fitSize(ctx, 'ES SCHNEIT!', 400, DISPLAY, 1150, 400, 0));
  TAG.forEach((line, i) => {
    const uEs = u0 + 2 * i - 0.6, uS = u0 + 2 * i - 0.36;
    if (u < uEs) return;
    const sz = i === 2 ? size * 1.12 : size;
    const exit = E.inBack(prog(u, u0 + exitAt + i * 0.12, u0 + exitAt + 0.9 + i * 0.12), 1.6);
    if (exit >= 1) return;
    word(ctx, line, W / 2, yTop + i * 175 - exit * 1100, sz, (j) => {
      if (j <= 1) { const k = springU(u, uEs + j * 0.04, SPRING.snappy); return { dx: -(1 - k) * 700, rot: (1 - k) * -0.3 }; }
      if (j === 2) return null;
      const k = springU(u, uS + (j - 3) * 0.022, SPRING.snappy);
      if (k <= 0) return null;
      const sq = 0.16 * wobble(u - (uS + 0.36 + (j - 3) * 0.022), 2.4, 5);
      return { s: lerp(1.9, 1, k), sx: 1 + sq, sy: 1 - sq, rot: (1 - k) * 0.25 * (j % 2 ? 1 : -1), color: line[j] === '!' ? C.carrot : C.snow };
    });
  });
}

function sceneIntro(ctx, u) {
  const descent = 1 - E.inOutCubic(prog(u, -20, -9));      // camera sinks from the stars to the village
  const tilt = E.inOutCubic(prog(u, 5, 9));                 // and flies back up for the build
  const freeze = u >= 11.5 && u < 12;
  sky(ctx, C.night, mix(C.dusk, C.night, Math.max(tilt, descent * 0.7)));
  stars(ctx, u, (tilt + descent) * 300, 110, 3);
  moon(ctx, W * 0.82, 190 + (tilt + descent) * 650, 80);
  const jolt = [0, 2, 4].reduce((s, k) => s + 12 * wobble(u - k, 3, 7), 0);
  const k = kickG(u);
  ctx.save(); ctx.translate(0, (descent + tilt) * H * 0.95 + jolt);
  M.zoomAbout(ctx, 1 + 0.008 * k, W / 2, 900);
  village(ctx, 900);
  ctx.restore();
  const push = (x, y, d) => {
    let px = 0, py = 0;
    for (let i = 0; i < 3; i++) {
      const kk = Math.max(0, springU(u, 2 * i, SPRING.wobbly) * Math.exp(-Math.max(0, u - 2 * i) * 1.2));
      if (kk <= 0.001) continue;
      const cy = 200 + i * 175, dx = x - W / 2, dy = y - cy, dist = Math.hypot(dx * 0.4, dy) + 1;
      const f = 150 * kk * Math.exp(-dist / 240) * d;
      px += (dx / dist) * f; py += (dy / dist) * f;
    }
    return [px, py];
  };
  snow(ctx, u, { n: 230, seed: 11, off: (d) => fallIntro(u, d), streak: freeze ? 0 : speedIntro(u) * 0.16, push });
  // music-box notes sparkle in the sky
  if (u < -2) noteFlakes(ctx, u, { yHi: 140, yLo: 470, drift: 18 });
  // credit
  if (u >= -16.3 && u < -5) {
    const out = E.inBack(prog(u, -6.6, -5.4), 1.4);
    word(ctx, 'ZAEVEN REMIX', W / 2, 470 - out * 700, 88, (j) => {
      const kj = springU(u, -16.3 + j * 0.06, SPRING.bouncy);
      if (kj <= 0) return null;
      return { s: kj, color: j < 6 ? C.carrot : C.snow };
    }, 88 * 0.22, UI, 1000, 15);
    word(ctx, 'KINDER HARDSTYLE', W / 2, 560 - out * 700, 42, (j) => {
      const kj = springU(u, -14.2 + j * 0.04, SPRING.snappy);
      return kj <= 0 ? null : { sy: kj, color: C.ice };
    }, 42 * 0.4, UI, 900, 8);
  }
  // build crystal + "KINDER HARDSTYLE" on the roll
  if (u >= 5.4) {
    const p = prog(u, 5.4, 11.5);
    const r = 100 * (3.6 ** E.inOutCubic(p));
    const squeeze = freeze ? 1 - 0.07 * E.outCubic(prog(u, 11.5, 11.9)) : 1;
    crystal(ctx, W / 2, 470, r * squeeze, 0.25 * (u - 5.4) + 13.2 * p ** 3, 8 + 9 * p, C.snow, E.outCubic(prog(u, 5.4, 7.6)), C.dusk);
  }
  if (u >= 7.8 && u < 12) {
    word(ctx, 'KINDER HARDSTYLE', W / 2, 990, 66, (j) => {
      const kj = springU(u, 7.8 + j * 0.23, SPRING.bouncy);
      return kj <= 0 ? null : { s: kj, dy: (1 - kj) * 40, color: j < 6 ? C.snow : C.carrot };
    }, 66 * 0.14, UI, 900, 12);
  }
  tagLines(ctx, u, 0, 260, 5);
}

// ---------------------------------------------------------------- 2. refrain scenes (local clock L = 12..44)
function djStage(ctx, u, { cx = W / 2, base = 990, r = 130, rings = true, kickFn = kickL, deskW = 560 } = {}) {
  const k = kickFn(u);
  if (rings) {
    for (let n = 0; n < 3; n++) {
      const age = frac(u) + n;
      if (k === 0 && n === 0 && frac(u) > 0.9) continue;
      const rr = 200 + age * 460;
      ctx.strokeStyle = C.ice; ctx.globalAlpha = 0.3 * Math.max(0, 1 - age / 3) * (kickFn(u - n) > 0 || k > 0 ? 1 : 0);
      ctx.lineWidth = 14 * (1 - age / 3) + 2;
      circle(ctx, cx, base - r * 2.7, rr); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const up = Math.floor(u) % 2 === 1;
  snowman(ctx, cx, base + 60, r, {
    squash: 0.09 * k, tilt: 0.08 * Math.sin(u * Math.PI), eyes: k > 0.55 ? 'happy' : 'open', mouth: frac(u / 2) < 0.25 ? 'open' : 'smile',
    armL: up ? 1.15 + 0.2 * k : -0.25, armR: up ? 0.2 : 1.2 + 0.2 * k, swing: Math.sin(u * Math.PI) * 0.6,
  });
  desk(ctx, u, cx, base + 20, deskW);
}
function friend(ctx, u, x, base, r, k) {
  const up = Math.floor(u) % 2 === 0;
  snowman(ctx, x, base, r, { squash: 0.1 * k, phones: false, hat: true, eyes: k > 0.5 ? 'happy' : 'open', mouth: 'open',
    armL: up ? 1.3 : 0.1, armR: up ? 0.1 : 1.3, tilt: -0.1 * Math.sin(u * Math.PI), swing: -Math.sin(u * Math.PI) * 0.6 });
}

function sceneDrop(ctx, L) {
  const k = kickL(L);
  sky(ctx, C.dusk, C.night);
  ctx.save();
  M.zoomAbout(ctx, 1 + 0.018 * k, W / 2, 620);
  stars(ctx, L, 0, 80, 9);
  snow(ctx, L, { n: 160, seed: 21, off: (d) => d * 60 * L });
  djStage(ctx, L, { cx: W * 0.66, base: 860 });
  if (VAR >= 1) friend(ctx, L, W * 0.89, 1000, 92, k);
  ctx.restore();
  const size = Math.min(230, fitSize(ctx, 'SCHNEIT!', 400, DISPLAY, 920));
  for (const [u0, rot, col] of [[11.64, -0.08, C.snow], [13.64, 0.06, C.carrot]]) {
    if (L < u0) continue;
    const out = u0 < 13 ? E.inBack(prog(L, 13.62, 14.05), 1.4) : 0;
    if (out >= 1) continue;
    word(ctx, 'SCHNEIT!', W * 0.3 - out * 400, 600 + out * 1200, size, (j) => {
      const kj = springU(L, u0 + j * 0.02, SPRING.snappy);
      if (kj <= 0) return null;
      const sq = 0.15 * wobble(L - (u0 + 0.36 + j * 0.02), 2.4, 5);
      return { sx: 1 + sq, sy: 1 - sq, s: lerp(1.9, 1, kj) * (1 + 0.04 * k), color: j === 7 ? (col === C.snow ? C.carrot : C.snow) : col, rot: rot * kj };
    });
  }
}

const PL = { x: W / 2, y: 760, R: 300 };
const HOUSES = [[-0.42, 1], [0, 2], [0.42, 3]];
function planetWorld(ctx, L) {
  const { x, y, R } = PL;
  const turn = L < 20 ? 0 : -0.035 * (kickN(L) - 8 + E.outBack(clamp(frac(L) * 3), 2)) * (VAR === 1 ? -1 : 1);
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.translate(-x, -y);
  ctx.fillStyle = C.dusk; circle(ctx, x, y, R); ctx.fill();
  ctx.fillStyle = C.night;
  for (const [a, b, c] of [[-0.35, 0.3, 0.28], [0.4, 0.45, 0.2], [0.1, 0.75, 0.16], [-0.6, -0.1, 0.12]]) { circle(ctx, x + a * R, y + b * R, c * R); ctx.fill(); }
  ctx.restore();
  const steps = L < 20 ? 0 : Math.min(8, kickN(L) - 8 + E.outCubic(clamp(frac(L) * 2.5)));
  const capY = y - R * 0.55 + R * 1.6 * (steps / 8) * (L >= 27 ? 1 : 0.96);
  ctx.save(); circle(ctx, x, y, R); ctx.clip();
  ctx.fillStyle = C.snow; ctx.beginPath(); ctx.moveTo(x - R, y - R - 10);
  for (let i = 0; i <= 48; i++) { const t = i / 48; ctx.lineTo(x - R + t * 2 * R, capY + Math.sin(t * 9 + L) * 12 + Math.sin(t * 23) * 5); }
  ctx.lineTo(x + R, y - R - 10); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = C.deep; ctx.lineWidth = 8; circle(ctx, x, y, R); ctx.stroke();
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn);
  HOUSES.forEach(([a, seed], i) => {
    ctx.save(); ctx.rotate(a); ctx.translate(0, -R + 6);
    house(ctx, 0, 0, 92, clamp(springU(L, 16 + i, SPRING.bouncy) * 1.05), seed);
    const out = springU(L, 16.15 + i, SPRING.bouncy);
    if (out > 0) {
      const hop = 30 * Math.sin(Math.PI * clamp((L - 16.15 - i) * 2.2)) * (L < 16.6 + i ? 1 : 0);
      const bounce = L >= 19 ? 12 * Math.abs(Math.sin(Math.PI * frac(L))) : 0;
      kid(ctx, -92 * 0.23 + out * 34, -hop - bounce, 15, { squash: 0.15 * kickL(L), mouth: L >= 19 ? 'open' : 'smile', look: 0.6 });
    }
    ctx.restore();
  });
  for (const a of [-0.2, 0.21, 0.62, -0.63]) { ctx.save(); ctx.rotate(a); ctx.translate(0, -R + 4); pine(ctx, 0, 0, 70); ctx.restore(); }
  ctx.restore();
}
function scenePlanet(ctx, L) {
  const k = kickL(L);
  sky(ctx, C.night, C.dusk);
  const zA = 3.2, zB = 1.12;
  let z, fy;
  if (L < 20) { z = zA; fy = PL.y - PL.R - 30; }
  else { const p = E.inOutCubic(prog(L, 20, 21.6)); z = zA * (zB / zA) ** p; fy = lerp(PL.y - PL.R - 30, PL.y - 60, p); }
  if (L >= 27.2) { const p = E.inCubic(prog(L, 27.2, 28)); z *= 18 ** p; fy = lerp(fy, PL.y - PL.R * 0.2, p); }
  stars(ctx, L, 0, 90, 5);
  snow(ctx, L, { n: 150, seed: 31, off: (d) => d * 55 * L });
  ctx.save();
  ctx.translate(W / 2, H * 0.56); ctx.scale(z * (1 + 0.015 * k), z * (1 + 0.015 * k)); ctx.translate(-PL.x, -fy);
  planetWorld(ctx, L);
  if (L >= 19.6) {
    ctx.fillStyle = C.snow;
    for (let i = 0; i < 90; i++) {
      const sx = PL.x + (hash01(i, 41) - 0.5) * PL.R * 2.2, sp = 90 + 60 * hash01(i, 42);
      const yy = ((hash01(i, 43) * 700 + (L - 19.6) * sp) % 700) + PL.y - PL.R - 760;
      if (yy > PL.y - PL.R + 40) continue;
      circle(ctx, sx + Math.sin(L + i) * 8, yy, 3 + 3 * hash01(i, 44)); ctx.fill();
    }
  }
  ctx.restore();
}

function sceneFlakes(ctx, L, dark = false) {
  const k = kickL(L);
  M.fill(ctx, dark ? C.night : C.snow);
  const dive = E.inCubic(prog(L, 35, 36));
  const cx = W / 2, cy = H / 2;
  ctx.save();
  M.zoomAbout(ctx, (1 + 0.02 * k) * 40 ** dive, cx, cy);
  const turn = E.outBack(prog(L, 32, 33), 1.2) * (TAU / 6) + E.outBack(prog(L, 34, 35), 1.2) * (TAU / 6);
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8 + 0.4;
    const x = cx + Math.cos(a) * 690, y = cy + Math.sin(a) * 330;
    const g = E.outCubic(prog(L, 27.45 + i * 0.05, 28.6 + i * 0.05));
    const col = dark ? (i % 2 ? C.dusk : C.ice) : (i % 2 ? C.dusk : C.ice);
    crystal(ctx, x, y, 135 * (1 + 0.06 * k), 0.4 * L * (i % 2 ? 1 : -1) + turn, 12, col, g);
  }
  crystal(ctx, cx, cy, 300 * (1 + 0.05 * k), -0.25 * L + turn, 22, dark ? C.dusk : C.ice, E.outCubic(prog(L, 29.7, 31.0)), C.night);
  ctx.restore();
  if (dive < 0.5) {
    const size = 190, f = font(size, 400, DISPLAY);
    [...'SCHNEIT!'].forEach((ch, j) => {
      const kj = springU(L, 27.92 + j * 0.25, SPRING.bouncy);
      if (kj <= 0) return;
      const orange = L >= 29.9 + j * 0.25 || ch === '!';
      const col = orange ? C.carrot : (dark ? C.snow : C.deep);
      const x = cx + (j - 3.5) * 168, y = cy + (j % 2 ? 46 : -46) + size * 0.36 - (1 - kj) * 80;
      sglyph(ctx, ch, x, y, f, col, 18, kj, kj, (j % 2 ? 0.08 : -0.08) * (1 + 0.5 * k), C.deep);
    });
  }
}

const SLOPE = 0.32;
function sledGroup(ctx, k, { friendOn = false, launchSpin = 0 } = {}) {
  ctx.fillStyle = C.snow;
  kid(ctx, -120, -38, 34, { squash: 0.12 * k, mouth: 'open', look: 0.8 });
  snowman(ctx, 0, -30, 52, { squash: 0.08 * k, eyes: 'happy', mouth: 'open', armL: 1.35, armR: 1.1, swing: -0.9 });
  if (friendOn) snowman(ctx, 125, -30, 40, { squash: 0.08 * k, phones: false, hat: true, eyes: 'happy', mouth: 'open', armL: 1.2, armR: 1.4, swing: -0.9 });
  else kid(ctx, 118, -38, 30, { squash: 0.12 * k, mouth: 'open', look: 0.8 });
  ctx.fillStyle = C.carrot; ctx.strokeStyle = C.deep; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  M.rrect(ctx, -190, -44, 360, 36, 12); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-200, 8); ctx.lineTo(170, 8); ctx.quadraticCurveTo(230, 8, 222, -42); ctx.stroke();
  for (const x of [-140, 0, 120]) { ctx.beginPath(); ctx.moveTo(x, -10); ctx.lineTo(x, 8); ctx.stroke(); }
}
function spray(ctx, u) {
  ctx.fillStyle = C.snow;
  for (let i = 0; i < 26; i++) {
    const a = frac(u * 2 + hash01(i, 61));
    circle(ctx, -170 - a * 260 + hash01(i, 62) * 40, -10 - a * (60 + 90 * hash01(i, 63)) + a * a * 120, (1 - a) * 12 + 3); ctx.fill();
  }
}
function sceneSled(ctx, L) {
  const k = kickL(L), t = L - 36;
  const tiltY = L >= 43 ? E.inCubic(prog(L, 43, 44)) * 520 : 0;
  M.shake(ctx, L, Math.floor(L), 8, 3, 0.07);
  sky(ctx, C.night, C.dusk);
  stars(ctx, L, tiltY * 0.3, 90, 13);
  moon(ctx, W * 0.16, 170 + tiltY * 0.3, 64);
  ctx.save(); ctx.translate(0, tiltY);
  const travel = 520 * t + 70 * t * t;
  const hillY = (x) => 700 + (x - W / 2) * SLOPE;
  ctx.fillStyle = mix(C.dusk, C.ice, 0.18);
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 520 + Math.sin((x + travel * 0.25) / 200) * 46);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 13; i++) {
    const x = ((i * 175 - travel * 0.3) % (W + 350) + W + 350) % (W + 350) - 175;
    pine(ctx, x, 530 + Math.sin((x + travel * 0.25) / 200) * 46, 100 + 30 * hash01(i, 5));
  }
  ctx.fillStyle = C.snow;
  ctx.beginPath(); ctx.moveTo(-10, hillY(-10)); ctx.lineTo(W + 10, hillY(W + 10)); ctx.lineTo(W + 10, H + 600); ctx.lineTo(-10, H + 600); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.ice;
  ctx.beginPath(); ctx.moveTo(-10, hillY(-10) + 80); ctx.lineTo(W + 10, hillY(W + 10) + 80); ctx.lineTo(W + 10, H + 600); ctx.lineTo(-10, H + 600); ctx.closePath(); ctx.fill();
  const sledX = W * 0.42, rampX = sledX + (43 - L) * 640;
  if (rampX < W + 300 && L < 44) {
    ctx.fillStyle = C.snow; ctx.strokeStyle = C.ice; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(rampX - 260, hillY(rampX - 260)); ctx.quadraticCurveTo(rampX - 40, hillY(rampX - 40) + 10, rampX, hillY(rampX) - 110); ctx.lineTo(rampX + 30, hillY(rampX + 30)); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = ((i * 460 + 200 - travel * 1.35) % (W + 700) + W + 700) % (W + 700) - 350;
    pine(ctx, x, hillY(x) + 170, 280 + 60 * hash01(i, 9));
  }
  ctx.restore();
  const hop = 24 * Math.abs(Math.sin(Math.PI * frac(L))) * (L < 43 ? 1 : 0);
  const launch = L >= 43 ? L - 43 : 0;
  const sx = sledX + launch * 420, sy = hillY(sledX) - hop - launch * 900 + launch * launch * 150 + tiltY;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan(SLOPE) - launch * 0.7); ctx.scale(1.55, 1.55);
  spray(ctx, L);
  sledGroup(ctx, k, { friendOn: VAR >= 1 });
  ctx.restore();
  ctx.strokeStyle = C.snow; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = frac(L + hash01(i, 71));
    ctx.globalAlpha = 0.45 * (1 - a); ctx.lineWidth = 6;
    const y0 = 200 + i * 90, x0 = W + 100 - a * (W + 700);
    ctx.beginPath(); ctx.moveTo(x0, y0 + (x0 - W / 2) * SLOPE * 0.5); ctx.lineTo(x0 + 260, y0 + (x0 + 260 - W / 2) * SLOPE * 0.5); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function refrain(ctx, L) {
  if (L < 16) {
    const p = E.inOutCubic(prog(L, 15.55, 16));
    if (p <= 0) return sceneDrop(ctx, L);
    ctx.save(); ctx.translate(0, -p * H); sceneDrop(ctx, L); ctx.restore();
    ctx.save(); ctx.translate(0, (1 - p) * H); scenePlanet(ctx, Math.max(L, 16)); ctx.restore();
    return;
  }
  if (L < 28) return scenePlanet(ctx, L);
  if (L < 36) return sceneFlakes(ctx, L, VAR === 1);
  return sceneSled(ctx, L);
}

// ---------------------------------------------------------------- 3. hook + title   (u 44..60)
function titleBlock(ctx, u, { cx = 560, y0 = 250, t0 = 43.72, sub = 47.9, name = 51.9, credit = null, big = 150, scale = 1 } = {}) {
  const k = kickG(u);
  const size = Math.min(big, fitSize(ctx, 'ES SCHNEIT!', 400, DISPLAY, 860));
  word(ctx, 'ES SCHNEIT!', cx, y0 + size * 0.75, size, (j) => {
    const kj = springU(u, t0 + j * 0.03, SPRING.bouncy);
    return kj <= 0 ? null : { s: kj * (1 + 0.03 * k), dy: (1 - kj) * -120, color: j === 10 ? C.carrot : C.snow };
  });
  word(ctx, 'KINDER HARDSTYLE REMIX', cx, y0 + size + 70 * scale, 46 * scale, (j) => {
    const kj = springU(u, sub + j * 0.035, SPRING.snappy);
    return kj <= 0 ? null : { dy: (1 - kj) * 50, sy: kj, color: C.ice };
  }, 46 * scale * 0.16, UI, 900, 9 * scale);
  word(ctx, 'ZAEVEN REMIX', cx, y0 + size + 160 * scale, 72 * scale, (j) => {
    const kj = springU(u, name + j * 0.05, SPRING.bouncy);
    return kj <= 0 ? null : { s: kj, color: C.carrot };
  }, 72 * scale * 0.14, UI, 1000, 12 * scale);
  if (credit !== null) {
    const kc = springU(u, credit, SPRING.gentle);
    if (kc > 0) word(ctx, 'Original: Rolf Zuckowski – Es schneit', cx, y0 + size + 238 * scale + (1 - kc) * 40, 38 * scale, () => ({ color: C.ice, sy: kc }), 0.4, UI, 800, 7 * scale);
  }
}
function cloudDesk(ctx, u, cx, y) {
  ctx.fillStyle = C.ice;
  for (let i = 0; i < 7; i++) { circle(ctx, cx - 330 + i * 110, y + 18 * Math.sin(i * 2 + u * 0.3), 90 + 20 * hash01(i, 3)); ctx.fill(); }
}
function sceneHook(ctx, u) {
  const k = kickG(u);
  sky(ctx, C.night, C.dusk);
  stars(ctx, u, 0, 110, 23);
  moon(ctx, W * 0.9, 150, 60);
  snow(ctx, u, { n: 170, seed: 51, off: (d) => d * 50 * u });
  const cx = W * 0.7;
  const close = springU(u, 51.8, SPRING.gentle), push = E.inOutCubic(prog(u, 56, 59.5));
  ctx.save();
  M.zoomAbout(ctx, (1 + 0.015 * k) * (1 + 0.2 * close) * (1 + 0.07 * push), cx, 980);
  ctx.translate(0, (1 - E.outCubic(prog(u, 43.75, 44.7))) * 600);
  cloudDesk(ctx, u, cx, 1010);
  djStage(ctx, u, { cx, base: 810, r: 108, kickFn: kickG, deskW: 520 });
  for (const [sx, d] of [[cx - 330, 0], [cx + 330, 0.12]]) {
    const kk = springU(u, 47.75 + d, SPRING.bouncy);
    if (kk <= 0) continue;
    kid(ctx, sx, 960 + (1 - kk) * 300 - 24 * Math.abs(Math.sin(Math.PI * frac(u))), 52, { squash: 0.14 * k, mouth: frac(u / 2) < 0.5 ? 'open' : 'smile', look: sx < cx ? 0.7 : -0.7 });
  }
  ctx.restore();
  noteFlakes(ctx, u, { x0: 1060, x1: 1820, yHi: 90, yLo: 330 });
  if (u < 45) {   // the sled from the jump flies on, up and away
    const p = E.inQuad(prog(u, 44, 45)), sc = lerp(1.55, 0.5, E.outCubic(prog(u, 44, 45)));
    ctx.save(); ctx.translate(lerp(W * 0.42 + 420, W + 260, p), lerp(450, -260, p)); ctx.rotate(Math.atan(SLOPE) - 0.7 - 0.3 * p); ctx.scale(sc, sc);
    sledGroup(ctx, 0, {}); ctx.restore();
  }
  titleBlock(ctx, u);
}

// ---------------------------------------------------------------- 4. verse 1: snowball fight   (u 60..76)
function fort(ctx, x, y, w, flip) {
  ctx.fillStyle = C.snow; ctx.strokeStyle = C.ice; ctx.lineWidth = 6;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4 - r; c++) {
    M.rrect(ctx, x - w / 2 + c * (w / 4) + r * (w / 8), y - (r + 1) * 52, w / 4 - 6, 50, 14); ctx.fill(); ctx.stroke();
  }
}
function sceneSnowball(ctx, u) {
  const k = kickG(u);
  sky(ctx, C.night, C.dusk);
  stars(ctx, u, 0, 90, 29);
  moon(ctx, W * 0.5, 160, 70);
  snow(ctx, u, { n: 140, seed: 61, off: (d) => d * 45 * u });
  // camera: wide, then onto the left fort, across to the right fort, back wide for the last bar's barrage
  const [cz, cfx] = M.springKeys(u, [[60, [1.08, W / 2]], [63.6, [1.45, 520]], [67.6, [1.45, 1400]], [71.6, [1.12, W / 2]]], SPRING.gentle);
  ctx.save(); ctx.translate(W / 2, 760); ctx.scale(cz * (1 + 0.006 * k), cz * (1 + 0.006 * k)); ctx.translate(-cfx, -760);
  ground(ctx, 860, mix(C.ice, C.dusk, 0.2), 30, 4);
  ground(ctx, 930, C.snow, 16, 5);
  // throws: one per beat, alternating sides; faster (eighths) in the last bar; each lands half a beat later (on 2/4 = the claps)
  const throws = [];
  for (let b = 60; b < 72; b++) throws.push([b, b % 2 ? -1 : 1]);
  for (let b = 72; b < 75.5; b += 0.5) throws.push([b, Math.round(b * 2) % 2 ? -1 : 1]);
  const kidsL = [[240, 0], [400, 0.3]], kidsR = [[1520, 0.15], [1680, 0.45]];
  for (const [x, ph] of kidsL) kid(ctx, x, 860 - 46 * Math.abs(Math.sin(Math.PI * (u + ph))), 70, { squash: 0.1 * k, look: 0.8, mouth: 'open' });
  for (const [x, ph] of kidsR) kid(ctx, x, 860 - 46 * Math.abs(Math.sin(Math.PI * (u + ph))), 70, { squash: 0.1 * k, look: -0.8, mouth: 'open' });
  fort(ctx, 330, 900, 360); fort(ctx, 1590, 900, 360);
  // the snowman in the middle ducks every throw
  const duck = throws.reduce((s, [b]) => s + 0.6 * Math.max(0, Math.sin(Math.PI * clamp((u - b) * 1.6))), 0);
  snowman(ctx, W / 2, 940, 105, { squash: 0.12 * Math.min(1, duck), eyes: duck > 0.3 ? 'happy' : 'open', mouth: 'open', phones: true, armL: 1.2, armR: 1.2, look: Math.sin(u * Math.PI) });
  for (const [b, side] of throws) {
    const p = (u - b) / 0.5;
    if (p < 0 || p > 1.6) continue;
    const x0 = side > 0 ? 420 : 1500, x1 = side > 0 ? 1460 : 460;
    if (p <= 1) {
      const x = lerp(x0, x1, p), y = 760 - Math.sin(Math.PI * p) * 360;
      ctx.fillStyle = C.snow; ctx.strokeStyle = C.deep; ctx.lineWidth = 6; circle(ctx, x, y, 36); ctx.fill(); ctx.stroke();
    } else {
      const a = (p - 1) / 0.6;
      ctx.fillStyle = C.snow;
      for (let i = 0; i < 11; i++) { const ang = (i / 11) * TAU; circle(ctx, x1 + Math.cos(ang) * a * 120, 760 + Math.sin(ang) * a * 70 + a * a * 80, (1 - a) * 24 + 3); ctx.fill(); }
    }
  }
  ctx.restore();
  // the last snowball comes straight at the camera and splats over the lens
  const p = prog(u, 75, 75.95);
  if (p > 0) {
    const r = 30 * (90 ** E.inCubic(p));
    ctx.fillStyle = C.snow; ctx.strokeStyle = C.ice; ctx.lineWidth = 10;
    circle(ctx, lerp(1500, W / 2, p), lerp(700, H / 2, p), r); ctx.fill(); ctx.stroke();
  }
}

// ---------------------------------------------------------------- 5. refrain 2: the snow globe   (u 76..108)
function sceneGlobe(ctx, u) {
  const shakeAmp = 6 * bump(u, 76, 0.6) + 6 * bump(u, 78, 0.6) + 6 * bump(u, 92, 0.6) + 6 * bump(u, 94, 0.6) + 26 * E.inCubic(prog(u, 96, 107.5)) * (u < 107.5 ? 1 : 0);
  const gx = W / 2 + Math.sin(u * 19) * shakeAmp, gy = 520 + Math.cos(u * 23) * shakeAmp * 0.5;
  const dive = E.inCubic(prog(u, 107.5, 108));
  M.fill(ctx, C.deep);
  // a soft lamp glow behind the globe
  const g = ctx.createRadialGradient(W / 2, 520, 120, W / 2, 520, 900);
  g.addColorStop(0, mix(C.dusk, C.night, 0.2)); g.addColorStop(1, C.deep);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save();
  // camera: in close on the little village for "kommt alle aus dem Haus / gepudert", back out for the stamps, then creeping in
  const zc = M.springKeys(u, [[76, 1], [80, 1.5], [91.4, 1], [96, 1.08], [100, 1.2], [104, 1.32]], SPRING.gentle);
  const fyc = M.springKeys(u, [[76, 0], [80, 120], [91.4, 0]], SPRING.gentle);
  M.zoomAbout(ctx, zc * 30 ** dive, gx, gy + fyc);
  const R = 380;
  // pedestal
  ctx.fillStyle = C.night; ctx.strokeStyle = C.deep; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(gx - 300, gy + R * 0.8); ctx.lineTo(gx + 300, gy + R * 0.8); ctx.lineTo(gx + 360, gy + R + 120); ctx.lineTo(gx - 360, gy + R + 120); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.carrot; M.rrect(ctx, gx - 340, gy + R + 40, 680, 26, 13); ctx.fill();
  // inside the globe
  ctx.save(); circle(ctx, gx, gy, R); ctx.clip();
  ctx.fillStyle = C.night; ctx.fillRect(gx - R, gy - R, 2 * R, 2 * R);
  stars(ctx, u, gy - R - 100, 40, 33);
  ctx.save(); ctx.translate(gx - W / 2, gy - 520); ctx.translate(W / 2, 640); ctx.scale(0.62, 0.62); ctx.translate(-W / 2, -640);
  ground(ctx, 700, mix(C.ice, C.dusk, 0.2), 20, 6);
  [[700, 160, 3], [960, 190, 4], [1220, 160, 5]].forEach(([x, w, s], i) => house(ctx, x, 720 + (i % 2) * 10, w, clamp(springU(u, 80 + i * 0.5, SPRING.bouncy) * 1.05), s));
  ground(ctx, 760, C.snow, 12, 7);
  snowman(ctx, 960, 900, 70, { eyes: 'happy', mouth: frac(u / 2) < 0.3 ? 'open' : 'smile', armL: 0.9, armR: 0.9 + 0.3 * Math.sin(u * Math.PI / 2) });
  for (let i = 0; i < 3; i++) {
    const out = springU(u, 80.2 + i * 0.5, SPRING.bouncy);
    if (out > 0) kid(ctx, 700 + i * 260 - 30 + out * 60, 790 - 14 * Math.abs(Math.sin(Math.PI * (u * 0.5 + i))), 26, { mouth: 'open', look: 0.5 });
  }
  // the little sled circling ("rodeln gehen")
  if (u >= 99) {
    const a = (u - 99) * 0.9;
    ctx.save(); ctx.translate(960 + Math.cos(a) * 280, 800 + Math.sin(a) * 40); ctx.scale(0.4 * (Math.cos(a - Math.PI / 2) >= 0 ? 1 : -1), 0.4);
    sledGroup(ctx, 0, {}); ctx.restore();
  }
  ctx.restore();
  // swirling snow inside: calm, a puff on each sung "schneit", a storm through the build
  const storm = E.inCubic(prog(u, 96, 107.5)), powder = 0.5 + 0.5 * prog(u, 84, 92);
  ctx.fillStyle = C.snow;
  for (let i = 0; i < 160; i++) {
    const r0 = R * Math.sqrt(hash01(i, 71)), ph = hash01(i, 72) * TAU;
    const sp = 0.15 + storm * 2.2 + 0.6 * (bump(u, 76.4, 1) + bump(u, 78.4, 1) + bump(u, 92.4, 1) + bump(u, 94.4, 1));
    const ang = ph + u * sp * (0.6 + hash01(i, 73));
    const fall = ((hash01(i, 74) * 2 * R + u * (30 - storm * 25)) % (2 * R)) - R;
    const x = gx + Math.cos(ang) * r0 * (0.3 + storm), y = gy + fall * (1 - storm) + Math.sin(ang) * r0 * storm;
    if (i / 160 > powder) continue;
    circle(ctx, x, y, 3 + 4 * hash01(i, 75)); ctx.fill();
  }
  ctx.restore();
  // glass: rim + highlight
  ctx.strokeStyle = C.ice; ctx.lineWidth = 10; circle(ctx, gx, gy, R); ctx.stroke();
  ctx.strokeStyle = 'rgba(247,250,255,0.55)'; ctx.lineWidth = 18; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(gx, gy, R - 40, Math.PI * 1.1, Math.PI * 1.38); ctx.stroke();
  ctx.restore();
  // "SCHNEIT" on the sung word, around the top of the glass (a new lyric style: letters ride the arc)
  for (const [u0, col] of [[76, C.snow], [78, C.carrot], [92, C.snow], [94, C.carrot]]) {
    if (u < u0 - 0.4 || u > u0 + 1.9 || dive > 0) continue;
    const out = E.inBack(prog(u, u0 + 1.5, u0 + 1.9), 1.5);
    const str = 'SCHNEIT!';
    const f = font(120, 400, DISPLAY);
    [...str].forEach((ch, j) => {
      const kj = springU(u, u0 - 0.36 + j * 0.03, SPRING.snappy);
      if (kj <= 0) return;
      const a = -Math.PI / 2 + (j - 3.5) * 0.19;
      const rr = 470 + out * 400;
      ctx.save(); ctx.translate(gx + Math.cos(a) * rr, gy + Math.sin(a) * rr); ctx.rotate(a + Math.PI / 2);
      sglyph(ctx, ch, 0, 40, f, ch === '!' ? (col === C.snow ? C.carrot : C.snow) : col, 13, lerp(1.8, 1, kj), lerp(1.8, 1, kj));
      ctx.restore();
    });
  }
  // the splat from verse 1 slides off the lens at the start
  const sp = prog(u, 75.85, 76.6);
  if (sp < 1) { ctx.fillStyle = C.snow; ctx.globalAlpha = 1; ctx.fillRect(0, E.outCubic(sp) * H * 1.1, W, H); }
}

// ---------------------------------------------------------------- 6. drop scenes   (u 108..172, 340..372)
function spot(ctx, x, angle, color = 'rgba(191,214,255,0.13)') {
  ctx.save(); ctx.translate(x, -40); ctx.rotate(angle);
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.lineTo(260, 1300); ctx.lineTo(-260, 1300); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function sceneParty(ctx, u, u0) {
  const k = kickG(u), b = u - u0;
  sky(ctx, C.night, C.dusk);
  stars(ctx, u, 0, 110, 41);
  moon(ctx, W * 0.12, 140, 56);
  snow(ctx, u, { n: 160, seed: 81, off: (d) => d * 70 * u });
  spot(ctx, W * 0.2, -0.5 + 0.25 * Math.sin(u * Math.PI / 2)); spot(ctx, W * 0.8, 0.5 - 0.25 * Math.sin(u * Math.PI / 2));
  ctx.save(); M.zoomAbout(ctx, (1 + 0.018 * k) * (1 + 0.05 * E.inOutCubic(prog(b, 0, 16))), W / 2, 900);
  cloudDesk(ctx, u, W / 2, 1030);
  djStage(ctx, u, { cx: W / 2, base: 840, r: 112, kickFn: kickG, deskW: 540 });
  for (let i = 0; i < 4; i++) {
    const x = [W / 2 - 520, W / 2 - 380, W / 2 + 380, W / 2 + 520][i];
    kid(ctx, x, 985 - 30 * Math.abs(Math.sin(Math.PI * (u + i * 0.25))), 54, { squash: 0.14 * k, mouth: frac(u / 2 + i * 0.25) < 0.5 ? 'open' : 'smile', look: x < W / 2 ? 0.6 : -0.6 });
  }
  if (u >= 200) friend(ctx, u, W / 2 + 720, 1010, 84, k);
  ctx.restore();
  noteFlakes(ctx, u, { x0: 120, x1: W - 120, yHi: 90, yLo: 380, avoid: [W / 2, 260] });
}
function sceneConga(ctx, u, u0) {
  const k = kickG(u), b = u - u0;
  sky(ctx, C.night, C.dusk);
  stars(ctx, u, 0, 90, 43);
  spot(ctx, W * 0.3, -0.35 + 0.3 * Math.sin(u * Math.PI / 2), 'rgba(255,106,19,0.10)'); spot(ctx, W * 0.7, 0.35 - 0.3 * Math.sin(u * Math.PI / 2));
  // ice rink
  ctx.save(); M.zoomAbout(ctx, 1 + 0.015 * k + 0.06 * E.inOutCubic(prog(b, 0, 16)), W / 2, 820);
  ctx.fillStyle = mix(C.ice, C.dusk, 0.15); ctx.beginPath(); ctx.ellipse(W / 2, 1010, 1250, 360, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = C.snow; ctx.lineWidth = 6; ctx.globalAlpha = 0.6;
  for (let i = 0; i < 5; i++) { const x = ((i * 420 - b * 140) % 2100 + 2100) % 2100 - 90; ctx.beginPath(); ctx.moveTo(x, 860); ctx.lineTo(x + 200, 1000); ctx.stroke(); }
  ctx.globalAlpha = 1;
  // the conga line slides across, every rider hops one after another (a wave along the line)
  const n = 7, slide = ((b * 90) % 300);
  for (let i = 0; i < n; i++) {
    const x = 120 + i * 300 + slide - 150;
    const hop = 46 * Math.max(0, Math.sin(Math.PI * frac(u - i * 0.125)));
    const isMan = i === 3 || (u >= 200 && i === 5);
    if (isMan) snowman(ctx, x, 940 - hop * 0.6, 88, { squash: 0.1 * k, eyes: 'happy', mouth: 'open', phones: i === 3, hat: i !== 3, armL: 1.3, armR: 1.3 });
    else kid(ctx, x, 940 - hop, 80, { squash: 0.15 * k, mouth: frac(u - i * 0.125) < 0.4 ? 'open' : 'smile', look: 0.8 });
  }
  ctx.restore();
  noteFlakes(ctx, u, { x0: 120, x1: W - 120, yHi: 120, yLo: 520 });
}
function sceneKaleido(ctx, u, u0, light = false) {
  const k = kickG(u), b = u - u0;
  M.fill(ctx, light ? C.snow : C.night);
  ctx.save(); M.zoomAbout(ctx, 1 + 0.03 * k, W / 2, H / 2);
  for (let ring = 0; ring < 3; ring++) {
    const n = 6 + ring * 4, rr = 170 + ring * 260;
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n + b * 0.12 * (ring % 2 ? 1 : -1) + ring * 0.3;
      const g = E.outCubic(prog(b, 0.1 * ring + i * 0.03 - 0.4, 0.8 + 0.1 * ring + i * 0.03));
      crystal(ctx, W / 2 + Math.cos(a) * rr * 1.5, H / 2 + Math.sin(a) * rr * 0.8, (60 + ring * 22) * (1 + 0.15 * k * (i % 2)), -a * 2 + b * 0.5, 9,
        light ? (i % 2 ? C.dusk : C.ice) : (i % 2 ? C.ice : C.dusk), g);
    }
  }
  crystal(ctx, W / 2, H / 2, 210 * (1 + 0.06 * k), b * 0.4, 18, light ? C.dusk : C.snow, E.outCubic(prog(b, -0.3, 1.2)), C.carrot);
  ctx.restore();
  noteFlakes(ctx, u, { x0: 160, x1: W - 160, yHi: 140, yLo: 940, drift: 10 });
}
function sceneSkySled(ctx, u, u0) {
  const k = kickG(u), b = u - u0;
  sky(ctx, C.night, C.dusk);
  // stars stream past (the camera flies with the sled)
  ctx.fillStyle = C.ice;
  for (let i = 0; i < 130; i++) {
    const d = 0.3 + 0.7 * hash01(i, 91);
    const x = ((hash01(i, 92) * (W + 200) - b * 260 * d) % (W + 200) + W + 200) % (W + 200) - 100, y = hash01(i, 93) * H;
    ctx.globalAlpha = (0.3 + 0.6 * d) * (1 - THEME.day * 0.7);
    ctx.fillRect(x, y, 6 + 40 * d, 3 + 2 * d);
  }
  ctx.globalAlpha = 1;
  moon(ctx, W * 0.75 - b * 30, 260, 110);
  // the tiny planet from the refrain drifts by
  ctx.save(); ctx.translate(W * 0.25 - b * 50, 820); ctx.scale(0.5, 0.5); ctx.translate(-PL.x, -PL.y); planetWorld(ctx, 30); ctx.restore();
  const sx = W * 0.45 + Math.sin(b * 0.5) * 120, sy = 520 + Math.sin(b * Math.PI / 2) * 50 - 24 * Math.abs(Math.sin(Math.PI * frac(u)));
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(-0.12 + 0.06 * Math.sin(b)); ctx.scale(1.35, 1.35);
  // a trail of snow behind
  ctx.fillStyle = C.snow;
  for (let i = 0; i < 40; i++) { const a = frac(u * 1.5 + hash01(i, 95)); circle(ctx, -200 - a * 700, 10 + Math.sin(a * 9 + i) * 30 * a, (1 - a) * 10 + 2); ctx.fill(); }
  sledGroup(ctx, k, { friendOn: u >= 200 });
  ctx.restore();
  noteFlakes(ctx, u, { x0: 980, x1: W - 140, yHi: 120, yLo: 420 });
}
function drop(ctx, u, u0, chops) {
  const b = u - u0;
  if (b < 16) sceneParty(ctx, u, u0);
  else if (b < 32) sceneConga(ctx, u, u0 + 16);
  else if (b < 48) sceneKaleido(ctx, u, u0 + 32, THEME.day > 0.5);
  else sceneSkySled(ctx, u, u0 + 48);
  for (const c of chops) slam(ctx, u, c, W / 2, 330, 210, { rot: c % 32 ? 0.05 : -0.05 });
}
function drop2(ctx, u) {   // 8 bars: two of each, day
  const b = u - 340;
  if (b < 8) sceneParty(ctx, u, 340);
  else if (b < 16) sceneConga(ctx, u, 348);
  else if (b < 24) sceneKaleido(ctx, u, 356, true);
  else sceneSkySled(ctx, u, 364);
  slam(ctx, u, 356, W / 2, 330, 210, { rot: -0.05 });
}

// ---------------------------------------------------------------- 7. breather + verse 2 (building a snowman)   (u 172..204)
function sceneBreather(ctx, u) {
  sky(ctx, C.night, C.dusk);
  stars(ctx, u, 0, 140, 47);
  moon(ctx, W * 0.72, 250, 120);
  snow(ctx, u, { n: 120, seed: 97, off: (d) => d * 30 * u });
  ctx.save(); M.zoomAbout(ctx, 1 + 0.06 * E.inOutCubic(prog(u, 172, 188)), W * 0.4, 800);
  ctx.fillStyle = C.snow; ctx.beginPath(); ctx.moveTo(-10, H); ctx.quadraticCurveTo(W * 0.4, 560, W + 10, 900); ctx.lineTo(W + 10, H); ctx.closePath(); ctx.fill();
  pine(ctx, 1500, 830, 220); pine(ctx, 1660, 860, 170);
  snowman(ctx, W * 0.4, 740, 95, { eyes: 'happy', mouth: 'smile', armL: -0.3, armR: 0.2 + 0.2 * Math.sin(u * Math.PI / 4), tilt: 0.06 * Math.sin(u * Math.PI / 4), look: 0.6 });
  kid(ctx, W * 0.4 - 190, 760, 42, { look: 0.8 }); kid(ctx, W * 0.4 + 190, 770, 38, { look: -0.4 });
  ctx.restore();
  noteFlakes(ctx, u, { x0: 1000, x1: W - 160, yHi: 380, yLo: 620, drift: 30 });
}
function ball(ctx, x, y, r) {
  ctx.fillStyle = C.snow; circle(ctx, x, y, r); ctx.fill();
  ctx.save(); circle(ctx, x, y, r); ctx.clip(); ctx.fillStyle = C.ice; circle(ctx, x - r * 0.28, y - r * 0.3, r * 1.12); ctx.rect(x - r * 3, y - r * 3, r * 6, r * 6); ctx.fill('evenodd'); ctx.restore();
  ctx.strokeStyle = C.deep; ctx.lineWidth = Math.max(3, r * 0.05); circle(ctx, x, y, r); ctx.stroke();
}
function sceneBuild(ctx, u) {
  const k = kickG(u);
  sky(ctx, C.night, C.dusk);
  stars(ctx, u, 0, 90, 53);
  moon(ctx, W * 0.15, 170, 64);
  snow(ctx, u, { n: 130, seed: 99, off: (d) => d * 40 * u });
  ctx.save(); M.zoomAbout(ctx, 1 + 0.006 * k, W / 2, 900);
  village(ctx, 700);
  ground(ctx, 900, C.snow, 10, 8);
  const X = W / 2, G = 960, r = 100, rb = r * 1.45;
  // the body ball rolls in from the left (188), the head from the right (192) and is lifted on (195.5);
  // from u 196 it is a (faceless) snowman the kids decorate: eyes 200, nose 201, scarf 202, hat 202.5, alive 203
  const rollers = [[188, 191.5, -1, rb, G - rb], [192, 195.5, 1, r, G - 2 * rb - r * 0.72]];
  if (u < 196) rollers.forEach(([a, b, side, R, sy], i) => {
    if (u < a) return;
    const p = E.outCubic(prog(u, a, b));
    const rr = R * (0.3 + 0.7 * p);
    let x = X + side * (1 - p) * 820, y = G - rr;
    if (i === 1) { const lift = E.outBack(prog(u, b, b + 0.5), 1.4); x = lerp(x, X, lift); y = lerp(y, sy, lift); }
    if (u < b + 0.2) kid(ctx, x + side * (rr + 52), G + 4 - 16 * Math.abs(Math.sin(Math.PI * u)), 44, { squash: 0.1 * k, look: -side * 0.9, mouth: 'open' });
    ball(ctx, x, y, rr);
  });
  // u 199.75: the stack becomes a snowman: eyes (200), nose (201), scarf (202), hat (202.5), he comes alive (203)
  if (u >= 196) {
    const alive = u >= 203;
    snowman(ctx, X, G, r, { phones: false, face: u >= 200 ? 1 : 0, nose: clamp((u - 201) / 0.35), scarf: u >= 202, hat: u >= 202.5,
      eyes: alive && frac(u) < 0.15 ? 'closed' : 'open', mouth: alive ? 'open' : 'smile', armL: alive ? 1.3 : (u >= 197 ? -0.6 : -1.4), armR: alive ? 1.0 + 0.4 * Math.sin(u * TAU) : (u >= 198 ? -0.6 : -1.4),
      squash: 0.12 * wobble(u - 203, 2, 4) });
    kid(ctx, X - 300, G + 4 - 30 * Math.abs(Math.sin(Math.PI * u)), 44, { look: 0.9, mouth: 'open' });
    kid(ctx, X + 300, G + 4 - 30 * Math.abs(Math.sin(Math.PI * (u + 0.5))), 44, { look: -0.9, mouth: 'open' });
  }
  ctx.restore();
}

// ---------------------------------------------------------------- 8. bridge: grey -> white, quiet, blanket, sunrise, a flake on the nose   (u 236..300)
function sceneBridge(ctx, u) {
  const k = kickG(u);
  // camera: wide village (236-280), tilt up to the falling flake (282-287), close-up on the nose (287-300)
  const up = E.inOutCubic(prog(u, 281.5, 285.5)) * (1 - E.inOutCubic(prog(u, 286, 287.6)));
  const close = E.inOutCubic(prog(u, 286, 287.6));
  const pushIn = E.inCubic(prog(u, 294, 299.5));
  sky(ctx, C.night, C.dusk);
  stars(ctx, u, up * 500, 120, 61);
  const sunY = lerp(1150, 380, E.outCubic(prog(u, 268, 282)));
  if (THEME.day > 0) sun(ctx, W * 0.2, sunY + up * 500, 90, 1);
  if (THEME.day < 1) { ctx.save(); ctx.globalAlpha = 1 - THEME.day; moonBody(ctx, W * 0.8, lerp(200, 700, prog(u, 256, 276)) + up * 500, 80); ctx.restore(); }
  const quiet = 1 - 0.75 * E.inOutCubic(prog(u, 250, 258)) + 0.75 * E.inOutCubic(prog(u, 268, 278));
  snow(ctx, u, { n: 180, seed: 63, off: (d) => d * (24 * u + 900), alpha: 0.9 });
  ctx.save();
  ctx.translate(0, up * 600);
  // story camera: push in through the fog, onto the windows while the lights go out, wide for the blanket + sunrise
  const [bz, bfx, bfy] = M.springKeys(u, [[236, [1.0, W / 2, 700]], [240, [1.12, W / 2, 700]], [250.6, [1.85, 420, 740]], [257, [1.0, W / 2, 700]], [270, [1.06, W * 0.4, 650]], [279, [1.0, W / 2, 700]]], SPRING.gentle);
  ctx.translate(W / 2, 700); ctx.scale(bz, bz); ctx.translate(-bfx, -bfy);
  // close-up: zoom onto the snowman's nose (log space)
  const NX = W / 2 + 94, NY = 586;   // the carrot tip of the snowman below
  M.zoomAbout(ctx, (1 + 0.004 * k) * 3.4 ** close * 6 ** pushIn, NX - 40, NY);
  // windows off one by one on "aus Laut wird leis", on again with the sun
  const lightsOff = (i) => (u >= 251 + i * 0.8 && u < 276 + i * 0.3 ? 1 : 0);
  village(ctx, 860);
  VILLAGE.forEach(([x, w], i) => {
    if (!lightsOff(i)) return;
    const h = w * 0.78;
    ctx.fillStyle = C.deep; ctx.fillRect(x + w * 0.12, 860 + (i % 2) * 14 - h * 0.72, w * 0.26, w * 0.24);
  });
  // the blanket of snow ("die Welt wird zugedeckt") rises over the lower village
  const bl = E.inOutCubic(prog(u, 258, 266));
  if (bl > 0) ground(ctx, lerp(H + 160, 800, bl), C.snow, 26, 9, u * 20);
  // the snowman in front: asleep after "leis", wakes with the sun (276), cross-eyed at the flake on his nose (288)
  const sleep = u >= 254 && u < 276;
  const crossEye = u >= 288.2;
  snowman(ctx, W / 2, 1010, 120, { phones: true, eyes: sleep ? 'closed' : crossEye ? 'cross' : 'open', mouth: crossEye ? 'open' : 'smile',
    armL: u >= 276 && u < 279 ? 1.5 : -0.3, armR: u >= 276 && u < 279 ? 1.5 : 0.3, squash: 0.08 * wobble(u - 276, 2, 4) + 0.05 * k, tilt: sleep ? 0.12 : 0 });
  kid(ctx, W / 2 - 330, 1020, 46, { look: u >= 284 ? -0.2 : 0.5, mouth: u >= 284.5 ? 'open' : 'smile' });
  kid(ctx, W / 2 + 330, 1025, 42, { look: u >= 284 ? 0.2 : -0.5, mouth: u >= 288.5 ? 'open' : 'smile' });
  // the one big flake: drifts down from the sky (u 282) and lands on the carrot tip at u 288
  if (u >= 281) {
    const p = E.inOutSine(prog(u, 281, 288.2));   // still high in the sky while the camera looks up
    const fx = lerp(W / 2 - 200, NX, p) + Math.sin(u * 2) * 40 * (1 - p), fy = lerp(-800, NY - 14, p);
    const glow = E.inCubic(prog(u, 292, 299.5));
    crystal(ctx, fx, fy, 22 + 70 * (1 - p) + 10 * glow, u * (1 - p) * 1.5, 4 + 6 * (1 - p), glow > 0.3 ? C.carrot : C.snow, 1);
  }
  ctx.restore();
  // grey fog first ("aus Grau ..."), wiped away top-down by fresh snow on "... wird weiß" (u 248)
  const fog = 1 - E.inOutCubic(prog(u, 247.5, 251));
  if (fog > 0) {
    const edge = (1 - fog) * (H + 200) - 100;
    ctx.fillStyle = 'rgba(120,128,146,0.62)';
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, edge);
    for (let x = 0; x <= W; x += 40) ctx.lineTo(x, edge + Math.sin(x / 90 + u) * 18);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  }
  // freeze-frame air before the drop: the whole frame tightens
  if (u >= 299.5) { ctx.fillStyle = C.snow; ctx.globalAlpha = 0.25 * prog(u, 299.5, 300); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}

// ---------------------------------------------------------------- 9. tag 2 + end   (u 332..340, 372..)
function sceneTag2(ctx, u) {
  const k = kickG(u);
  if (u >= 337) M.shake(ctx, u, 337, 10, 5, 2);
  sky(ctx, C.night, C.dusk);
  sun(ctx, W * 0.82, 200, 80, 1);
  snow(ctx, u, { n: 200, seed: 67, off: (d) => d * (60 * u) });
  ctx.save(); M.zoomAbout(ctx, 1 + 0.015 * k, W / 2, 900);
  village(ctx, 900, () => 1);
  for (let i = 0; i < 5; i++) kid(ctx, 330 + i * 315, 1010 - 30 * Math.abs(Math.sin(Math.PI * (u + i * 0.2))), 40, { squash: 0.12 * k, mouth: 'open', look: 0 });
  ctx.restore();
  tagLines(ctx, u, 332, 240, 5.4);
}
function sceneEnd(ctx, u) {
  const k = kickG(u);
  sky(ctx, C.night, C.dusk);
  sun(ctx, W * 0.9, 150, 70, THEME.day);
  snow(ctx, u, { n: 170, seed: 51, off: (d) => d * 40 * u });
  const cx = W * 0.72;
  ctx.save(); M.zoomAbout(ctx, 1.04 - 0.04 * springU(u, 372, SPRING.wobbly) + 0.02 * k, cx, 980);
  cloudDesk(ctx, u, cx, 1010);
  const wave = Math.sin((u - 372) * Math.PI * 1.2);
  snowman(ctx, cx, 880, 108, { eyes: 'happy', mouth: u < 373 ? 'open' : 'smile', armL: -0.2, armR: 1.5 + 0.35 * wave, swing: wave * 0.4, squash: 0.1 * k });
  desk(ctx, u, cx, 840, 520);
  friend(ctx, u * 0.5, cx + 330, 990, 80, k);
  kid(ctx, cx - 330, 975 - 20 * Math.abs(Math.sin(Math.PI * u * 0.5)), 50, { look: 0.6, mouth: 'open' });
  ctx.restore();
  noteFlakes(ctx, u, { x0: 1000, x1: W - 140, yHi: 120, yLo: 380 });
  titleBlock(ctx, u, { cx: 620, y0: 200, t0: 371.66, sub: 372.6, name: 373.4, credit: 374.4, big: 200, scale: 1.25 });
  if (u >= 388) { ctx.fillStyle = C.snow; ctx.globalAlpha = 0.6 * Math.exp(-(u - 388) * 4); ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}

// ---------------------------------------------------------------- the film
function draw(ctx, u) {
  THEME.day = clamp((u - 268) / 12);
  VAR = 0;
  if (u < 12) return sceneIntro(ctx, u);
  if (u < 44) return refrain(ctx, u);
  if (u < 60) return sceneHook(ctx, u);
  if (u < 76) return sceneSnowball(ctx, u);
  if (u < 108) return sceneGlobe(ctx, u);
  if (u < 172) return drop(ctx, u, 108, [124, 140, 156]);
  if (u < 188) return sceneBreather(ctx, u);
  if (u < 204) return sceneBuild(ctx, u);
  if (u < 236) { VAR = 1; return refrain(ctx, u - 192); }
  if (u < 300) return sceneBridge(ctx, u);
  if (u < 332) { VAR = 2; return refrain(ctx, u - 288); }
  if (u < 340) return sceneTag2(ctx, u);
  if (u < 372) return drop2(ctx, u);
  return sceneEnd(ctx, u);
}

function post(ctx, u) {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62);
  g.addColorStop(0, 'rgba(9,18,48,0)'); g.addColorStop(1, 'rgba(9,18,48,0.34)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  const seed = Math.floor(u * 15);
  ctx.globalAlpha = 0.03;
  for (let i = 0; i < 300; i++) ctx.fillRect(hash01(i, seed) * W, hash01(i, seed + 7) * H, 2, 2);
  ctx.globalAlpha = 1;
}

M.film({
  fonts: [font(100, 400, DISPLAY), font(40, 900, UI), font(40, 800, UI), font(40, 1000, UI)],
  hits: HITS,
  samples: 8,
  draw,
  post,
});
