// Julia ruf mich an! (Jason Remix, Hardstyle) – TikTok cut: a pure function of time. window.seek(t) paints frame t.
// Timing in beats (u) on the remix's own 150 bpm grid (beats.json, u 0 = remix bar 82 = 0.18 s).
// docs/shotlist.md is the plan. The only picture is the release cover (assets/cover/plate.jpg, 2880 px).
import * as M from './lib/motion.js';

const { W, H, FORMAT, E, prog, lerp, clamp, springU, springKeys, SPRING, kf, font, layout, fitSize, text, fill, hash01, noise1, ring, mulberry32 } = M;

const C = { white: '#FFFFFF', ink: '#20150F', accent: '#E0392B' };
const DISPLAY = 'Display', UI = 'UI';
let P = 0.4, OFF = 0.18;                     // seconds per beat + grid offset, set from beats.json in init
const COVER = 720;                           // camera works in the 720 px units of the original square

// ---------------------------------------------------------------- shots (cover units: cx, cy, view height)
const S = {
  wideHi: [345, 345, 700], wide: [345, 360, 720], med: [335, 290, 470], face: [332, 195, 380],
  nokia: [520, 282, 330], rotary: [178, 500, 440], glass: [612, 560, 320], title: [150, 262, 520],
  card: [360, 360, 1280],
};
const L = ([x, y, vh]) => [x, y, Math.log(vh)];          // zooms run in log space
const NOKIA_AT = [522, 280];                              // the Nokia doodle's centre on the cover
const HANDSET_AT = [236, 548];                            // the rotary phone's handset

// beat cuts in the post section: [u, shot]
const POST = [[56, 'wide'], [58, 'face'], [60, 'glass'], [60.75, 'nokia'], [62, 'rotary']];

// keyed springs with a spring per key; key values may change with u (pushes), the chain stays continuous
function chain(u, keys) {
  let v = keys[0][1].slice();
  for (let i = 1; i < keys.length; i++) {
    const k = springU(u, keys[i][0], keys[i][2]);
    if (k === 0) break;
    v = v.map((x, j) => x + (keys[i][1][j] - keys[i - 1][1][j]) * k);
  }
  return v;
}

function camera(u) {
  let v;
  if (u < 8) {                                         // 1 hook: push in, accelerating through the roll
    v = springKeys(u, [[-0.6, L(S.wideHi)], [1, L([338, 300, 560])], [4, L([334, 250, 450])],
      [6, L([332, 205, 350])], [7.2, L([332, 185, 285])]], SPRING.gentle);
  } else if (u < 37) {                                 // 2-5 one continuous camera: drift, whips, tilt
    const d = prog(u, 8, 16);
    const drift = L([345 + 6 * d, 360, 720 - 40 * d]);
    const nok = L(S.nokia); nok[2] += Math.log(kf(u, [[16.4, 1], [22.4, 0.9]], E.linear));
    const med = L(S.med); med[2] += Math.log(kf(u, [[22.6, 1], [33.3, 0.9]], E.linear));
    v = chain(u, [[8, drift], [15.75, nok, SPRING.snappy], [22.2, med, SPRING.snappy], [33.3, L(S.rotary), SPRING.gentle]]);
  } else if (u < 50) {                                 // 6 hard cuts, one whip
    const cuts = [[37, 'face'], [39, 'wide'], [41, 'nokia'], [44, 'med'], [46, 'face'], [49, 'nokia']];
    let i = cuts.length - 1;
    while (cuts[i][0] > u) i--;
    const [u0, name] = cuts[i];
    v = L(S[name]); v[2] += Math.log(1 - 0.07 * E.outCubic(prog(u, u0, u0 + 2.5)));
    if (name === 'med') v = springKeys(u, [[0, L(S.nokia)], [44, L(S.med)]], SPRING.snappy);
  } else if (u < 56) {                                 // 7 zoom out to the whole cover
    const n = L(S.nokia); n[2] += Math.log(0.93);
    const c = L(S.card); c[2] += Math.log(kf(u, [[52, 1], [56, 0.9]], E.linear));
    const p = E.inOutCubic(prog(u, 50, 51.6));
    v = n.map((x, j) => lerp(x, c[j], p));
  } else if (u < 63.5) {                               // 8 post: beat cuts
    let i = POST.length - 1;
    while (POST[i][0] > u) i--;
    const [u0, name] = POST[i];
    const d = (i % 2 ? 1 : -1) * 8;
    v = L(S[name]); v[0] += d * prog(u, u0, u0 + 2); v[2] += Math.log(1 - 0.06 * E.outCubic(prog(u, u0, u0 + 2)));
  } else if (u < 70) {                                 // 9 hook again (mirrors shot 1 for the loop)
    v = springKeys(u, [[63.5, L(S.wideHi)], [65, L([338, 300, 560])], [67.5, L([334, 262, 470])],
      [69, L([332, 235, 400])]], SPRING.gentle);
  } else if (u < 72) {                                 // RUF MICH MAL AN on the face, then the stop
    v = L(S.face); v[2] += Math.log(1 - 0.06 * E.outCubic(prog(u, 70, 72)));
  } else {                                             // 10 the cover card
    v = L(S.card);
  }
  return [v[0], v[1], Math.exp(v[2])];
}

// ---------------------------------------------------------------- plate
let BLUR = null;
function plate(ctx, u, IMG) {
  const [cx0, cy0, vh] = camera(u);
  const vw = vh * W / H;
  let cx = cx0, cy = cy0;
  if (vh <= COVER) { cx = clamp(cx, vw / 2, COVER - vw / 2); cy = clamp(cy, vh / 2, COVER - vh / 2); }
  else { cx = COVER / 2; cy = COVER / 2; }
  // kick punch on every beat of the drop, a bigger one on the stop
  let punch = 0;
  if (u >= 8 && u < 72) punch = 0.022 * Math.exp(-((u - Math.floor(u)) * P) / 0.07);
  if (u >= 72) punch = 0.05 * Math.exp(-((u - 72) * P) / 0.12);
  const s = (H / vh) * (1 + punch);
  const x0 = W / 2 - cx * s, y0 = H / 2 - cy * s;
  if (vh > COVER * 0.999) {                           // outside the cover: its own blurred, darkened self
    ctx.drawImage(BLUR, -W * 0.4, 0, H, H);
    ctx.fillStyle = 'rgba(20,14,10,0.45)'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 18;
    ctx.fillStyle = '#000'; ctx.fillRect(x0, y0, COVER * s, COVER * s); ctx.restore();
  }
  ctx.drawImage(IMG.plate, x0, y0, COVER * s, COVER * s);
  return { s, x0, y0, map: (x, y) => [x0 + x * s, y0 + y * s] };
}

// ---------------------------------------------------------------- lyrics
let WORDS = [];                                       // from lyrics.json: {w, t}, t in seconds
const U = (t) => (t - OFF) / P;
// [first u, last u, lines of word indices, baselines, sizes, accent word indices]
const PHRASES = [
  { id: 'hook1', to: 7.95, lines: [[0], [1, 2], [3, 4]], y: [1090, 1275, 1455], size: [215, 168, 186], accent: [4], loop: 0 },
  { id: 'drop', to: 15.85, lines: [[5, 6], [7, 8], [9]], y: [760, 930, 1150], size: [150, 150, 215], accent: [9], exit: 'left', sparks: 9 },
  { id: 'zeit', to: 33.45, lines: [[10, 11], [12, 13], [14]], y: [1060, 1235, 1440], size: [138, 150, 0], accent: [14], exit: 'up', wave: 14 },
  { id: 'tel', to: 37, lines: [[15], [16]], y: [520, 720], size: [0, 0], accent: [16], cord: 15 },
  { id: 'ruf1', to: 45.85, lines: [[17, 18], [19, 20], [21]], y: [1010, 1190, 1450], size: [175, 175, 230], accent: [21], arrow: 21 },
  { id: 'ruf2', to: 50, lines: [[22, 23], [24, 25], [26]], y: [1010, 1190, 1450], size: [175, 175, 230], accent: [26], arrow: 26 },
  { id: 'ruf3', to: 63.4, lines: [[27, 28], [29, 30], [31]], y: [1010, 1190, 1450], size: [175, 175, 230], accent: [31], arrow: 31 },
  { id: 'hook2', to: 70, lines: [[32], [33, 34], [35, 36]], y: [1090, 1275, 1455], size: [215, 168, 186], accent: [36], loop: 32 },
  { id: 'ruf5', to: 72, lines: [[37, 38], [39, 40]], y: [1120, 1320], size: [190, 190], accent: [] },
];
const X0 = 84;                                        // left edge of the type (safe area 72)
const MAXW = W - 72 - 150 - 24;

// stroke + fill one word with a hand-placed tilt; returns its box
function word(ctx, str, x, y, size, color, sc = 1, rot = 0) {
  const f = font(size, 400, DISPLAY);
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sc, sc);
  ctx.font = f; ctx.textAlign = 'left'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  ctx.strokeStyle = C.ink; ctx.lineWidth = size * 0.16; ctx.strokeText(str, 0, 0);
  ctx.fillStyle = color; ctx.fillText(str, 0, 0);
  ctx.restore();
}

function phraseLayout(ctx, ph) {
  // per line: words left to right with a word space; sizes 0 = fit the longest word to the safe width
  const out = [];
  ph.lines.forEach((line, li) => {
    const str = line.map((i) => WORDS[i].w).join(' ');
    const fit = fitSize(ctx, str, 400, DISPLAY, MAXW - (li % 2 ? 26 : 0) - 30);
    const size = Math.min(ph.size[li] || 230, fit);
    const f = font(size, 400, DISPLAY);
    const sp = layout(ctx, ' ', f).width * 0.9;
    let x = X0 + (li % 2 ? 26 : 0);
    line.forEach((i) => {
      const Lw = layout(ctx, WORDS[i].w, f);
      out.push({ i, x, y: ph.y[li], size, w: Lw.width, asc: Lw.asc });
      x += Lw.width + sp;
    });
  });
  return out;
}

function drawPhrases(ctx, u, t, cam) {
  const boil = Math.floor(t * 12);
  let from = -99;
  for (const ph of PHRASES) {
    const first = U(WORDS[ph.lines[0][0]].t) - 0.25;
    if (u < first - 0.1 || u >= ph.to) { from = ph.to; continue; }
    const items = phraseLayout(ctx, ph);
    // exits: the camera move takes the type with it
    let ex = 0, ey = 0;
    if (ph.exit === 'left') ex = -W * 1.3 * E.inCubic(prog(u, ph.to - 0.4, ph.to));
    if (ph.exit === 'up') ey = -H * 0.9 * E.inCubic(prog(u, ph.to - 0.35, ph.to));
    // build tremble (snare roll) on the opening phrase
    let tx = 0, ty = 0;
    if (ph.id === 'hook1' || ph.id === 'drop') {
      const a = u < 8 ? 7 * prog(u, 4, 8) ** 2 : 0;
      tx = a * noise1(u * 40, 3); ty = a * noise1(u * 40, 7);
    }
    for (const it of items) {
      const wu = U(WORDS[it.i].t);
      const k = springU(u, it.i === 0 ? -0.75 : wu - 0.12, SPRING.bouncy);
      if (k <= 0.001) continue;
      const seed = it.i * 13 + 1;
      const rot0 = (hash01(seed, 5) - 0.5) * 0.09;
      const jx = (hash01(boil, seed) - 0.5) * 3, jy = (hash01(boil, seed + 1) - 0.5) * 3;
      const jr = (hash01(boil, seed + 2) - 0.5) * 0.012;
      const sc = 1 + 0.45 * (1 - k);
      const color = ph.accent.includes(it.i) ? C.accent : C.white;
      // scale about the word's centre; it drops in from above
      const cx = it.x + it.w / 2, cy = it.y - it.asc / 2;
      ctx.save();
      ctx.translate(ex + tx + jx, ey + ty + jy - 70 * (1 - k));
      ctx.translate(cx, cy); ctx.rotate(rot0 * (1 + 2.5 * (1 - k)) + jr); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
      word(ctx, WORDS[it.i].w, it.x, it.y, it.size, color);
      ctx.restore();
      if (ph.sparks === it.i) sparks(ctx, u, wu, it, ex + tx, ey + ty, boil);
      if (ph.wave === it.i) wave(ctx, u, wu, it, ex, ey, boil);
      if (ph.loop === it.i) loopAround(ctx, u, wu, it, ex + tx, ey + ty, boil);
      if (ph.arrow === it.i) arrow(ctx, u, wu, it, cam, boil);
    }
    if (ph.cord !== undefined) cord(ctx, u, items[0], cam, boil);
  }
}

// ---------------------------------------------------------------- hand-drawn marker strokes
function pen(ctx, w = 9) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = w; ctx.strokeStyle = C.white;
  ctx.shadowColor = 'rgba(25,15,10,0.55)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
}
// draw the first p (0..1) of a polyline
function drawOn(ctx, pts, p) {
  if (p <= 0 || pts.length < 2) return;
  const seg = [];
  let tot = 0;
  for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); tot += d; }
  let left = p * tot;
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    if (left >= seg[i - 1]) { ctx.lineTo(pts[i][0], pts[i][1]); left -= seg[i - 1]; continue; }
    const f = left / seg[i - 1];
    ctx.lineTo(lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f));
    break;
  }
  ctx.stroke();
}
const jit = (boil, i, a = 2.2) => (hash01(boil * 97 + i, 11) - 0.5) * a;

function loopAround(ctx, u, wu, it, dx, dy, boil) {
  const p = E.outCubic(prog(u, wu - 0.05, wu + 1.6));
  const cx = it.x + it.w / 2 + dx, cy = it.y - it.asc * 0.45 + dy;
  const rx = it.w / 2 + 46, ry = it.asc * 0.95;
  const pts = [];
  for (let i = 0; i <= 90; i++) {
    const a = -2.4 + (i / 90) * Math.PI * 2.3;
    const r = 1 + 0.05 * Math.sin(i * 0.31) + 0.06 * (i / 90);
    pts.push([cx + Math.cos(a) * rx * r + jit(boil, i), cy + Math.sin(a) * ry * r + jit(boil, i + 300)]);
  }
  ctx.save(); pen(ctx, 9); drawOn(ctx, pts, p); ctx.restore();
}

function sparks(ctx, u, wu, it, dx, dy, boil) {
  // sparks fly off the end of FUNKEN?, re-kicked on every beat
  const cx = it.x + it.w + 24 + dx, cy = it.y - it.asc * 0.55 + dy;
  ctx.save(); pen(ctx, 11);
  const beat = u >= 8 ? Math.exp(-((u - Math.floor(u)) * P) / 0.09) : 0;
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI * 0.85 + (i / 7) * Math.PI * 1.15 + (hash01(i, 21) - 0.5) * 0.18;
    const p = E.outCubic(prog(u, wu + 0.15 + i * 0.06, wu + 0.5 + i * 0.06));
    if (p <= 0) continue;
    const r0 = 34 + 18 * hash01(i, 22) + 16 * beat;
    const len = (55 + 45 * hash01(i, 23)) * (1 + 0.35 * beat);
    const ex = Math.cos(a), ey = Math.sin(a);
    const a0 = [cx + ex * r0, cy + ey * r0], a1 = [cx + ex * (r0 + len), cy + ey * (r0 + len)];
    drawOn(ctx, [[a0[0] + jit(boil, i), a0[1] + jit(boil, i + 50)], [a1[0] + jit(boil, i + 9), a1[1] + jit(boil, i + 59)]], p);
  }
  ctx.restore();
}

function wave(ctx, u, wu, it, dx, dy, boil) {
  const p = E.inOutCubic(prog(u, wu + 0.6, wu + 1.8));
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const x = it.x + dx - 6 + (i / 60) * (it.w + 12);
    pts.push([x + jit(boil, i), it.y + dy + 34 + Math.sin(i * 0.62) * 11 + jit(boil, i + 99)]);
  }
  ctx.save(); pen(ctx, 10); drawOn(ctx, pts, p); ctx.restore();
}

// curly phone cord from the rotary handset up to the word
function cord(ctx, u, first, cam, boil) {
  const wu = U(WORDS[first.i].t);
  const p = E.inOutCubic(prog(u, wu - 0.6, wu + 1.6));
  if (p <= 0) return;
  const [ax, ay] = cam.map(...HANDSET_AT);
  const bx = first.x + 30, by = first.y + 40;
  const pts = [];
  const n = 200, loops = 11;
  const dxl = bx - ax, dyl = by - ay, len = Math.hypot(dxl, dyl);
  const ux = dxl / len, uy = dyl / len, nx = -uy, ny = ux;
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const ph = s * loops * Math.PI * 2;
    const amp = 26 * Math.sin(Math.PI * Math.min(1, s * 1.15));
    const along = len * s - Math.cos(ph) * amp * 0.75 + amp * 0.75;
    const side = Math.sin(ph) * amp + Math.sin(s * Math.PI) * 60;
    pts.push([ax + ux * along + nx * side + jit(boil, i, 1.5), ay + uy * along + ny * side + jit(boil, i + 400, 1.5)]);
  }
  ctx.save(); pen(ctx, 7); drawOn(ctx, pts, p); ctx.restore();
}

// arrow from the word NOKIA, round the right of the type, up to the doodle's own NOKIA lettering
function arrow(ctx, u, wu, it, cam, boil) {
  const [tx, ty] = cam.map(568, 238);
  if (tx < 0 || tx > W || ty < 0 || ty > H) return;
  const p = E.outCubic(prog(u, wu + 0.05, wu + 0.75));
  const sx = it.x + it.w + 28, sy = it.y - it.asc * 0.7;
  const ex = Math.min(W - 170, tx + 70), ey = ty + 60;
  const pts = [];
  for (let i = 0; i <= 36; i++) {
    const q = i / 36;
    pts.push([lerp(sx, ex, q) + Math.sin(q * Math.PI) * 120 + jit(boil, i), lerp(sy, ey, q) + jit(boil, i + 70)]);
  }
  ctx.save(); pen(ctx, 10); drawOn(ctx, pts, p);
  if (p > 0.95) {
    const [x1, y1] = pts[pts.length - 1], [x0, y0] = pts[pts.length - 5];
    const a = Math.atan2(y1 - y0, x1 - x0);
    ctx.beginPath();
    ctx.moveTo(x1 + Math.cos(a + 2.55) * 50, y1 + Math.sin(a + 2.55) * 50); ctx.lineTo(x1, y1);
    ctx.lineTo(x1 + Math.cos(a - 2.55) * 50, y1 + Math.sin(a - 2.55) * 50);
    ctx.stroke();
  }
  ctx.restore();
}

// ))) vibration marks around the Nokia, on every beat while it is in shot
function ringing(ctx, u, cam, boil) {
  const nokiaShot = (u >= 16 && u < 22.4) || (u >= 41 && u < 44) || (u >= 49 && u < 50.6) || (u >= 60.75 && u < 62);
  if (!nokiaShot) return;
  const ph = u - Math.floor(u);
  if (ph > 0.62) return;                               // blink: on for the first part of each beat
  const [cx, cy] = cam.map(...NOKIA_AT);
  const s = cam.s;
  ctx.save(); pen(ctx, 10);
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const r = (112 + 24 * k + 10 * ph) * s;
      const a0 = side < 0 ? Math.PI - 0.42 : -0.42, a1 = side < 0 ? Math.PI + 0.42 : 0.42;
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const a = lerp(a0, a1, i / 16);
        const x = cx + Math.cos(a) * r * 0.62 + jit(boil, i + k * 20 + (side + 1) * 100);
        const y = cy + Math.sin(a) * r + jit(boil, i + k * 20 + 500);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function credit(ctx, u) {
  if (u < 64) return;
  const p = E.outQuint(prog(u, 64, 65));
  const end = u >= 72;
  const y = 335;
  const f1 = font(44, 600, UI);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, y - 60, W, 80); ctx.clip();     // rises out of its baseline
  ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 16;
  const str = 'luisa schweig – Julia ruf mich an! (Jason Remix)';
  text(ctx, str, end ? W / 2 : X0, y + (1 - p) * 70, f1, C.white, end ? 'center' : 'left', 0.5);
  ctx.restore();
}

// ---------------------------------------------------------------- hits (visual accents; the track carries the sound)
const HITS = [
  [-0.36, 'JULIA'], [8, 'drop: flash + cut to wide'], [15.75, 'whip to the Nokia'], [22.2, 'whip back'],
  [33.3, 'tilt to the rotary phone'], [37, 'cut'], [39, 'cut'], [41, 'cut: NOKIA'], [44, 'whip'], [46, 'cut'],
  [49, 'cut: NOKIA'], [50, 'zoom out to the cover'], ...POST.map(([u, n]) => [u, `cut: ${n}`]),
  [63.5, 'hook again'], [70, 'cut: face'], [72, 'stop: cover card'],
];

// ---------------------------------------------------------------- film
let GRAIN = [];
M.film({
  fonts: [font(120, 400, DISPLAY), font(40, 600, UI)],
  images: { plate: 'assets/cover/plate.jpg', blur: 'assets/cover/plate_blur.jpg' },
  hits: HITS,
  samples: 10,
  async init(ctx, IMG) {
    WORDS = (await fetch('lyrics.json').then((r) => r.json())).words;
    P = M.GRID.period; OFF = M.GRID.offset;
    BLUR = IMG.blur;
    // seeded grain tiles
    for (let g = 0; g < 4; g++) {
      const cv = document.createElement('canvas'); cv.width = 360; cv.height = 640;
      const c = cv.getContext('2d'); const im = c.createImageData(360, 640); const r = mulberry32(77 + g);
      for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (r() - 0.5) * 120; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
      c.putImageData(im, 0, 0); GRAIN.push(cv);
    }
  },
  draw(ctx, u, t, IMG) {
    fill(ctx, '#1a130e');
    ctx.save();
    // Nokia shots shake with the ring; the stop hit shakes everything
    const nok = (u >= 16 && u < 22.4) || (u >= 41 && u < 44) || (u >= 49 && u < 50.6) || (u >= 60.75 && u < 62);
    if (nok) { const a = 0.006 * ring((u - Math.floor(u)) * P, 14, 18); ctx.translate(W / 2, H / 2); ctx.rotate(a); ctx.translate(-W / 2, -H / 2); }
    if (u >= 72) M.shake(ctx, u, 72, 30, 5, 0.5);
    const cam = plate(ctx, u, IMG);
    ringing(ctx, u, cam, Math.floor(t * 12));
    drawPhrases(ctx, u, t, cam);
    credit(ctx, u);
    ctx.restore();
    // the two flashes: the drop and the stop
    for (const fu of [8, 72]) {
      if (u >= fu && u < fu + 0.6) { ctx.fillStyle = `rgba(255,250,240,${0.85 * Math.exp(-((u - fu) * P) / 0.05)})`; ctx.fillRect(0, 0, W, H); }
    }
  },
  post(ctx, u, t) {
    // vignette + seeded film grain (after motion blur so it isn't averaged away)
    const g = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.32, W / 2, H * 0.5, H * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,6,3,0.42)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.16;
    ctx.drawImage(GRAIN[Math.floor(t * 24) % 4], 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  },
});
