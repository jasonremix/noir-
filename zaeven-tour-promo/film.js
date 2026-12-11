// ZAEVEN – Tour 2027 Promo (20 s, 9:16). A pure function of time: window.seek(t) paints frame t.
// Timing is in beats (u) on the measured grid (beats.json, 144 BPM); docs/shotlist.md is the plan.
// Every picture is the website's own art: the hero exported layer by layer (tools/export_layers.cjs)
// and the site's photos, scraps and tape. Facts (dates, cities, presale) are the site's tour data.
import * as M from './lib/motion.js';

const { W, H, E, prog, lerp, clamp, springU, SPRING, wobble, font, layout, glyph, text, fill, kf, bump, hash01, shake } = M;

const C = { paper: '#ebe0db', light: '#f4eeea', ink: '#1d1320', purple: '#7a2f8e', night: '#22102a', lavender: '#cfb0e2', pink: '#e0569e', white: '#f6f1f3' };
const COND = 'Cond';

// The tour (zaeven-website/public/assets/js/tour-data.js). Named in the voice-over: the first four.
const BIG = [['06.08.', 'BERLIN'], ['13.08.', 'MÜNCHEN'], ['27.08.', 'HAMBURG'], ['24.09.', 'KÖLN']];
const MORE = [['20.08.', 'LEIPZIG'], ['03.09.', 'KIEL'], ['10.09.', 'GELSENKIRCHEN'], ['17.09.', 'MAGDEBURG'],
  ['01.10.', 'SAARBRÜCKEN'], ['08.10.', 'FRANKFURT AM MAIN'], ['15.10.', 'COTTBUS'], ['22.10.', 'POTSDAM']];

// Hero pieces, in the order they land (beat), as exported from the site.
const PIECES = [
  ['piece-lav', -1.2], ['piece-purple-a', -1.1], ['piece-purple-b', -1.0], ['piece-selfie', -0.9],
  ['piece-mask', 0.25], ['piece-sweater', 0.5], ['piece-rose', 0.75], ['piece-portrait', 1.0],
  ['piece-tape-a', 1.0], ['piece-tape-b', 1.25], ['piece-crownnote', 3.0],
];
const RANSOM = [1, 2, 3, 4, 5, 6].map((i) => [`ransom${i}`, 5 + (i - 1) * 0.5]);

const HITS = [
  [0, 'selfie lands, the score hits', 'thud', { pitch: 70, to: 40 }],
  [0.25, 'mask', 'pop', { pitch: 'F4' }], [0.5, 'sweater', 'pop', { pitch: 'Ab4' }],
  [0.75, 'rose', 'pop', { pitch: 'C5' }], [1, 'portrait + tape', 'pop', { pitch: 'Db5' }],
  [1.25, 'tape', 'tick'],
  [1.5, 'ZAEVEN band slams ("Säwen")', 'whoosh', { len: 0.35, from: 500, to: 3000 }],
  [3, 'crown note', 'tick'],
  [4, 'Tour 2027 stamps', 'thud', { pitch: 90, to: 55 }],
  ...RANSOM.map(([, b], i) => [b, `ransom letter ${i + 1}`, 'click']),
  [7.75, 'crown doodle', 'tick'], [8, 'star doodle', 'tick'],
  [9, 'tape label: Die erste Tournee', 'thud', { pitch: 120, to: 80 }],
  [11.5, 'whip to the cities', 'whoosh', { len: 0.45, from: 2400, to: 400 }],
  ...BIG.map((_, i) => [12 + 2 * i, `${BIG[i][1]} strip slams`, 'thud', { pitch: 80, to: 50 }]),
  ...MORE.map((_, i) => [20 + 0.5 * i, `${MORE[i][1]} ticks on`, 'tick']),
  [23.5, 'dark panel slides up', 'whoosh', { len: 0.45, from: 400, to: 2600 }],
  [26.25, 'date slams', 'thud', { pitch: 85, to: 50 }],
  [29, '10 UHR', 'pop', { pitch: 'C5' }],
  [32, 'end card', 'impact'],
  [33.5, 'zaeven.eu stamps', 'whoosh', { len: 0.3, from: 800, to: 3200 }],
  [38, 'presale line', 'tick'], [40, 'tape on the URL', 'click'],
  [44, 'final hit', 'thud', { pitch: 70, to: 35 }],
];

// ------------------------------------------------------------------ helpers
let LAY = null;          // hero layer positions (assets/layers/layers.json), loaded in init
let PAPER = null;        // paper pattern, made once in init (static, not per-frame state)

function paper(ctx) {
  fill(ctx, C.paper);
  ctx.save(); ctx.globalAlpha = 0.9; ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H); ctx.restore();
}
// A hero layer at its place in the hero: hero px -> film px via k (scale) and (ox, oy) (offset).
// s scales about the layer's centre, (dx, dy) nudges, rot rotates.
function lay(ctx, IMG, name, k, ox, oy, { s = 1, dx = 0, dy = 0, rot = 0, alpha = 1 } = {}) {
  const L = LAY.layers[name], im = IMG[name];
  if (!L || !im || s <= 0.001 || alpha <= 0) return;
  const w = L.w * k, h = L.h * k, cx = ox + (L.x + L.w / 2) * k + dx, cy = oy + (L.y + L.h / 2) * k + dy;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(s, s);
  ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
}
// A slam: drops from above-and-big onto its place, overshoots a touch, settles. 0 before u0.
function slam(u, u0, cfg = SPRING.bouncy) {
  const k = springU(u, u0, cfg);
  return { k, s: lerp(1.35, 1, k), on: k > 0 };
}
function img(ctx, im, x, y, w, h, rot = 0) {
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rot); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
}
function shadowed(ctx, fn, blur = 16, y = 8, a = 0.32) {
  ctx.save(); ctx.shadowColor = `rgba(30,10,40,${a})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = y; fn(); ctx.restore();
}
// kick pulse inside the groove sections (one per beat, 1.2 %)
const pulse = (u, on) => (on ? 0.012 * Math.exp(-((u % 1 + 1) % 1) * 7) : 0);

// ------------------------------------------------------------------ S1 the poster builds itself (u < 12)
// Hero layout: the hero (1060 px wide) at k = 0.92, centred; ON TOUR at y ~290, the tape at ~1370.
const K1 = 0.92, OX1 = (W - 1060 * K1) / 2, OY1 = 320 - 88 * K1;
function poster(ctx, u, IMG, k = K1, ox = OX1, oy = OY1, built = false) {
  const at = (b) => (built ? 99 : u - b);    // built: everything already landed
  // pieces
  for (const [name, b] of PIECES) {
    const t = at(b);
    if (t < 0) continue;
    const sp = built ? 1 : springU(u, b, SPRING.bouncy);
    const s = lerp(1.45, 1, sp), dy = (1 - sp) * -40;
    lay(ctx, IMG, name, k, ox, oy, { s, dy, rot: (1 - sp) * (hash01(b * 10, 4) - 0.5) * 0.3 });
  }
  // brush band: slides in from the left on b1.5 (the band), the word stamps on the same beat
  if (built || u >= 1.0) {
    const w = built ? 1 : E.outExpo(prog(u, 1.0, 1.5));
    lay(ctx, IMG, 'band', k, ox, oy, { dx: (1 - w) * -1300, rot: (1 - w) * -0.05 });
    const sp = built ? 1 : springU(u, 1.5, SPRING.bouncy);
    if (sp > 0) lay(ctx, IMG, 'brushword', k, ox, oy, { s: lerp(1.6, 1, sp), rot: (1 - sp) * 0.08 });
  }
  // ON TOUR: ransom letters on the 8ths after "Tour 2027"; doodles after them
  for (const [name, b] of RANSOM) {
    const sp = built ? 1 : springU(u, b - 0.12, SPRING.bouncy);
    if (sp > 0) lay(ctx, IMG, name, k, ox, oy, { s: lerp(1.8, 1, sp), rot: (1 - sp) * (b % 1 ? 0.25 : -0.25) });
  }
  for (const [name, b] of [['crown', 7.75], ['star', 8]]) {
    const sp = built ? 1 : springU(u, b - 0.1, SPRING.bouncy);
    if (sp > 0) lay(ctx, IMG, name, k, ox, oy, { s: sp, rot: (1 - sp) * 0.6 });
  }
  // "Tour 2027" stamps on b4, the tape label on b9
  for (const [name, b] of [['tourline', 4], ['tapeLabel', 9]]) {
    const sp = built ? 1 : springU(u, b - 0.12, SPRING.bouncy);
    if (sp > 0) lay(ctx, IMG, name, k, ox, oy, { s: lerp(1.7, 1, sp), rot: (1 - sp) * -0.12 });
  }
}
function scene1(ctx, u, IMG) {
  // camera: frame 0 is a close-up of the mirror selfie; it pulls back (log-space zoom) while the
  // other pieces land, and holds the whole poster from b5 (when ON TOUR comes in)
  const p = E.inOutCubic(prog(u, 0.2, 5));
  const z = 2.0 * (1 / 2.0) ** p;
  const fx = lerp(470, W / 2, p), fy = lerp(700, H * 0.45, p);
  ctx.save();
  ctx.translate(W / 2, H * 0.45); ctx.scale(z, z); ctx.translate(-fx, -fy);
  M.zoomAbout(ctx, 1 + pulse(u, u >= 4 && u < 12) * 0.6, W / 2, H * 0.45);
  shake(ctx, u, 1.5, 14, 3, 0.18); shake(ctx, u, 4, 9, 5); shake(ctx, u, 9, 7, 7);
  poster(ctx, u, IMG);
  ctx.restore();
}

// ------------------------------------------------------------------ S2 the cities (u 12..24)
function strip(ctx, IMG, i, x, y, w, h, rot, date, city, k) {
  const scrap = [IMG.scrapWhite, IMG.scrapLav, IMG.scrapBeige, IMG.scrapPink][i % 4];
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(rot); ctx.translate(-w / 2, -h / 2);
  shadowed(ctx, () => ctx.drawImage(scrap, -10, -8, w + 20, h + 16), 18, 8, 0.3);
  const fs = 112;
  text(ctx, date, 34, h / 2 + fs * 0.36, font(fs * 0.62, 700, COND), C.purple);
  const L = layout(ctx, city, font(fs, 700, COND), 1);
  const x0 = 230;
  L.glyphs.forEach((g, j) => {
    const p = E.outBack(prog(k, 0.15 + j * 0.035, 0.45 + j * 0.035), 1.6);
    if (p > 0) glyph(ctx, g.ch, x0 + g.cx, h / 2 + fs * 0.36, font(fs, 700, COND), C.ink, 1, p);
  });
  ctx.restore();
}
function scene2(ctx, u, IMG) {
  paper(ctx);
  ctx.save();
  M.zoomAbout(ctx, 1 + pulse(u, true), W / 2, H / 2);
  ctx.translate(0, kf(u, [[12, 20], [24, -20]], E.linear));
  // the artist stays on screen: the portrait cut-out on a purple patch, right edge
  const pk = springU(u, 11.7, SPRING.gentle);
  shadowed(ctx, () => img(ctx, IMG.purpleTall, 690 + (1 - pk) * 300, 300, 330, 690, 0.06), 14, 6);
  shadowed(ctx, () => img(ctx, IMG.portrait, 720 + (1 - pk) * 380, 330, 340, 615, -0.04), 14, 6);
  // header
  const hp = E.outQuint(prog(u, 11.8, 12.3));
  text(ctx, '12 STÄDTE · 06.08. – 22.10.2027', 90, 330 - (1 - hp) * 40, font(44, 700, COND), C.purple, 'left', 4);
  // four named cities, one per two beats, sliding in from alternating sides
  BIG.forEach(([d, c], i) => {
    const b = 12 + 2 * i;
    const sp = springU(u, b - 0.2, SPRING.snappy);
    if (sp <= 0) return;
    const side = i % 2 ? 1 : -1;
    const x = 80 + side * (1 - sp) * 1100, y = 380 + i * 160;
    strip(ctx, IMG, i, x, y, 760, 140, (i % 2 ? 1.6 : -1.4) * Math.PI / 180, d, c, u - b + 0.2 + 0.2);
  });
  // "+ 8 weitere Städte" and the other eight, on the half beats
  const lp = springU(u, 19.8, SPRING.snappy);
  if (lp > 0) {
    ctx.save(); ctx.translate(90, 1062); ctx.rotate(-0.02);
    ctx.globalAlpha = 1; const sx = lerp(0.6, 1, lp);
    ctx.scale(sx, sx);
    shadowed(ctx, () => ctx.drawImage(IMG.tape, -24, -58, 560, 92), 8, 3, 0.2);
    text(ctx, '+ 8 WEITERE STÄDTE', 6, 0, font(52, 700, COND), C.ink, 'left', 3);
    ctx.restore();
  }
  // two columns between x 88 and 930 (TikTok's buttons sit right of 930); size from the longest entry
  const colX = [88, 488], dateW = (fs) => fs * 2.55;
  const fs = Math.min(46, ...[0, 1].map((col) => {
    const widest = Math.max(...MORE.filter((_, i) => i % 2 === col).map(([, c]) => layout(ctx, c, font(100, 700, COND), 0.5).width / 100));
    const room = (col ? 930 - colX[1] : colX[1] - 24 - colX[0]);
    return (room / (widest + 2.55));
  }));
  MORE.forEach(([d, c], i) => {
    const b = 20 + 0.5 * i, p = E.outBack(prog(u, b - 0.1, b + 0.25), 1.8);
    if (p <= 0) return;
    const col = i % 2, row = Math.floor(i / 2);
    const x = colX[col], y = 1160 + row * fs * 1.5;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, p);
    text(ctx, d, 0, 0, font(fs, 700, COND), C.purple);
    text(ctx, c, dateW(fs), 0, font(fs, 700, COND), C.ink, 'left', 0.5);
    ctx.restore();
  });
  ctx.restore();
}

// ------------------------------------------------------------------ S3 the presale (u 24..32)
function scene3(ctx, u, IMG) {
  fill(ctx, C.night);
  ctx.save();
  M.zoomAbout(ctx, 1 + pulse(u, u < 31) * 0.8 + 0.06 * E.inCubic(prog(u, 30.5, 32)), W / 2, H * 0.45);
  // the rose-mask photo, big, drifting up (the opening already showed the selfie)
  const sk = springU(u, 23.6, SPRING.gentle);
  const sw = 840, sh = sw * 582 / 718;
  shadowed(ctx, () => img(ctx, IMG.mask, (W - sw) / 2 - 20, 300 + (1 - sk) * 160 - (u - 24) * 6, sw, sh, -0.03), 30, 14, 0.5);
  // a dark fade under the text so it reads over the photo
  const g = ctx.createLinearGradient(0, 900, 0, 1200);
  g.addColorStop(0, 'rgba(34,16,42,0)'); g.addColorStop(1, 'rgba(34,16,42,1)');
  ctx.fillStyle = g; ctx.fillRect(0, 900, W, 1020);
  const cx = 510;
  const kp = E.outQuint(prog(u, 24, 24.6));
  text(ctx, 'VORVERKAUF AB', cx, 1170 - (1 - kp) * 50, font(60, 600, COND), C.lavender, 'center', 9);
  // the date slams on "ersten Februar"
  const L = layout(ctx, '01.02.2027', font(178, 700, COND), 2);
  L.glyphs.forEach((gph, j) => {
    const p = springU(u, 26.0 + j * 0.06, SPRING.bouncy);
    if (p > 0) glyph(ctx, gph.ch, cx - L.width / 2 + gph.cx, 1340 + (1 - p) * 40, font(178, 700, COND), C.white, lerp(1.3, 1, p), lerp(1.3, 1, p));
  });
  const tp = springU(u, 28.85, SPRING.bouncy);
  if (tp > 0) {
    ctx.save(); ctx.translate(cx, 1440); ctx.scale(lerp(1.5, 1, tp), lerp(1.5, 1, tp));
    const a = layout(ctx, 'MONTAG · ', font(76, 700, COND), 3), b = layout(ctx, '10 UHR', font(76, 700, COND), 3);
    const x0 = -(a.width + b.width) / 2;
    text(ctx, 'MONTAG · ', x0, 0, font(76, 700, COND), C.white, 'left', 3);
    text(ctx, '10 UHR', x0 + a.width + 3, 0, font(76, 700, COND), C.pink, 'left', 3);
    ctx.restore();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ S4 the end card (u >= 32)
function scene4(ctx, u, IMG) {
  paper(ctx);
  ctx.save();
  const z = 1.0 * (1.05) ** E.inOutSine(prog(u, 32, 48));
  M.zoomAbout(ctx, z + pulse(u, u >= 33 && u < 44) * 0.5, W / 2, 760);
  shake(ctx, u, 32, 16, 11, 0.2); shake(ctx, u, 44, 9, 13, 0.2);
  // the finished poster, smaller, at the top
  const k = 0.7, ox = (W - 1060 * k) / 2 - 20, oy = 255 - 88 * k;
  const pin = springU(u, 31.9, SPRING.snappy);
  ctx.save(); M.zoomAbout(ctx, lerp(1.25, 1, pin), W / 2, 600);
  poster(ctx, u, IMG, k, ox, oy, true);
  ctx.restore();
  // TICKETS AUF
  const cx = 515;
  const tk = E.outQuint(prog(u, 32, 32.5));
  text(ctx, 'TICKETS AUF', cx, 1140 - (1 - tk) * 40, font(58, 700, COND), C.ink, 'center', 10);
  // the URL on a torn purple strip, letter by letter with the voice ("Säwen" b33.6, "Punkt E-U" b35)
  const bw = 900, bh = 215, by = 1160;
  const bp = E.outExpo(prog(u, 32.9, 33.45));
  if (bp > 0) shadowed(ctx, () => img(ctx, IMG.strip, (W - bw) / 2 - 20 + (1 - bp) * 1200, by, bw, bh, -0.025), 16, 8);
  const L = layout(ctx, 'ZAEVEN.EU', font(160, 700, COND), 6);
  L.glyphs.forEach((g, j) => {
    const b = j < 6 ? 33.45 + j * 0.09 : 35.0 + (j - 6) * 0.45;
    const p = springU(u, b, SPRING.bouncy);
    if (p <= 0) return;
    glyph(ctx, g.ch, cx - L.width / 2 + g.cx, by + bh / 2 + 58, font(160, 700, COND), C.white, lerp(1.8, 1, p), lerp(1.8, 1, p), -0.025);
  });
  // a strip of tape slapped on the URL's corner (b40)
  const tp = springU(u, 39.9, SPRING.bouncy);
  if (tp > 0) {
    ctx.save(); ctx.translate(150, by + 18); ctx.rotate(-0.5 + (1 - tp) * 0.4); const ts = lerp(1.6, 1, tp); ctx.scale(ts, ts);
    shadowed(ctx, () => ctx.drawImage(IMG.tape, -90, -26, 180, 52), 6, 3, 0.25);
    ctx.restore();
  }
  // the presale line rises from behind a baseline mask
  const pp = E.outQuint(prog(u, 38, 38.6));
  if (pp > 0) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 1400, W, 70); ctx.clip();
    text(ctx, 'VORVERKAUF AB 01.02.2027 · 10 UHR', cx, 1452 + (1 - pp) * 60, font(50, 700, COND), C.purple, 'center', 3);
    ctx.restore();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ the film
const images = {
  paper: 'assets/img/paper.jpg', strip: 'assets/img/purple-strip.webp', purpleTall: 'assets/img/purple-tall.webp',
  tape: 'assets/img/tape-1.webp', selfie: 'assets/img/photo-selfie.webp', mask: 'assets/img/photo-mask.webp', portrait: 'assets/img/photo-portrait.webp',
  scrapWhite: 'assets/img/scrap-white.webp', scrapLav: 'assets/img/scrap-lavender.webp',
  scrapBeige: 'assets/img/scrap-beige.webp', scrapPink: 'assets/img/scrap-pink.webp',
};
for (const n of ['band', 'brushword', 'tourline', 'tape', 'crown', 'star', ...PIECES.map((p) => p[0]), ...RANSOM.map((r) => r[0])]) {
  images[n] = `assets/layers/${n}.png`;
}
// 'tape' is both the site's tape image and the hero's tape label: keep the label under its own key
images.tapeLabel = images.tape; images.tape = 'assets/img/tape-1.webp';

M.film({
  fonts: [font(100, 700, COND), font(100, 600, COND)],
  images,
  hits: HITS,
  async init(ctx, IMG) {
    LAY = await fetch('assets/layers/layers.json').then((r) => r.json());
    LAY.layers.tapeLabel = LAY.layers.tape;
    PAPER = ctx.createPattern(IMG.paper, 'repeat');
  },
  draw(ctx, u, t, IMG) {
    if (u < 11.45) { paper(ctx); scene1(ctx, u, IMG); return; }
    if (u < 12.0) {           // whip: the poster pans up out of frame as the cities come up from below
      const w = E.inOutCubic(prog(u, 11.45, 12.0));
      paper(ctx);
      ctx.save(); ctx.translate(0, -w * H); scene1(ctx, u, IMG); ctx.restore();
      ctx.save(); ctx.translate(0, (1 - w) * H); scene2(ctx, u, IMG); ctx.restore();
      return;
    }
    if (u < 23.5) { scene2(ctx, u, IMG); return; }
    if (u < 24.0) {           // the dark presale panel slides up over the list
      const w = E.inOutCubic(prog(u, 23.5, 24.0));
      ctx.save(); ctx.translate(0, -w * 380); scene2(ctx, u, IMG); ctx.restore();
      ctx.save(); ctx.translate(0, (1 - w) * H); scene3(ctx, u, IMG); ctx.restore();
      return;
    }
    if (u < 32) { scene3(ctx, u, IMG); return; }
    scene4(ctx, u, IMG);
  },
});
