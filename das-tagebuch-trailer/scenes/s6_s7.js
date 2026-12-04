// SZENE 6 – DER FILMTITEL (68–80 s), SZENE 7 – KINOANKÜNDIGUNG (80–90 s), the end card used by the
// teaser / 15 s cut, and the two stills (Titelbild, YouTube-Vorschaubild).
import { W, H, P, pick, C, F, IN, SCALE, E, clamp, lerp, sm, win, logz, black, tint, glow, txt, measure, dust, streak, handwrite } from './common.js';

// ------------------------------------------------------------------ the title, pre-rendered once in gold
// Bodoni Moda (Didone: hairline serifs, heavy stems) at optical size 96, wide tracking, metallic gold.
const T = {};
function layoutTitle(ctx) {
  if (P) {
    const s2 = 150, s1 = 64;
    return [
      { str: 'DAS', size: s1, track: 0.62, y: -s2 * 0.78, weight: 600 },
      { str: 'TAGEBUCH', size: s2, track: 0.07, y: s2 * 0.32, weight: 600 },
    ];
  }
  return [{ str: 'DAS TAGEBUCH', size: 136, track: 0.15, y: 0, weight: 600 }];
}
function goldFill(c, top, bot) {
  const g = c.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, '#6b4a1c'); g.addColorStop(0.18, '#d9b46a'); g.addColorStop(0.38, '#f6e3b0');
  g.addColorStop(0.52, '#c9a45c'); g.addColorStop(0.64, '#7a5626'); g.addColorStop(0.82, '#d6b06a'); g.addColorStop(1, '#8a6a32');
  return g;
}
export function initTitle() {
  const lines = layoutTitle();
  const cw = Math.round(W * SCALE), ch = Math.round(H * 0.6 * SCALE);
  const mk = () => { const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; return cv; };
  const gold = mk(), soft = mk(), mask = mk();
  for (const [cv, mode] of [[gold, 'gold'], [mask, 'mask']]) {
    const c = cv.getContext('2d');
    c.scale(SCALE, SCALE);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    lines.forEach((L) => {
      c.font = `${L.weight} ${L.size}px ${F.display}`;
      c.letterSpacing = `${L.track * L.size}px`;
      const x = W / 2 + (L.track * L.size) / 2, y = (H * 0.3) + L.y + L.size * 0.36;
      if (mode === 'mask') { c.fillStyle = '#fff'; c.fillText(L.str, x, y); return; }
      // emboss: a dark lip below, the gold face, a hairline highlight on the upper edge
      c.fillStyle = 'rgba(20,10,2,0.9)'; c.fillText(L.str, x, y + 2.2);
      c.fillStyle = goldFill(c, y - L.size * 0.72, y + 2); c.fillText(L.str, x, y);
      c.save(); c.globalCompositeOperation = 'source-atop';
      c.strokeStyle = 'rgba(255,246,220,0.55)'; c.lineWidth = 0.9; c.strokeText(L.str, x, y - 0.6);
      c.restore();
    });
  }
  const sc = soft.getContext('2d');
  sc.filter = `blur(${16 * SCALE}px)`; sc.drawImage(gold, 0, 0);
  T.gold = gold; T.soft = soft; T.mask = mask; T.tmp = mk(); T.lines = lines;
  T.y0 = H * 0.3;  // the canvases are drawn so that their y0 sits at the title centre line
}
// Draw the title centred at (W/2, cy). reveal: 0..1 light-sweep reveal; sweep: 0..1 specular pass.
export function title(ctx, t, { cy = H * 0.46, reveal = 1, sweep = -1, alpha = 1, scale = 1, blur = 0, glowA = 0.35 } = {}) {
  if (alpha <= 0 || !T.gold) return;
  const tc = T.tmp.getContext('2d');
  tc.setTransform(1, 0, 0, 1, 0, 0);
  tc.globalCompositeOperation = 'source-over'; tc.globalAlpha = 1;
  tc.clearRect(0, 0, T.tmp.width, T.tmp.height);
  tc.drawImage(T.gold, 0, 0);
  const cw = T.tmp.width;
  if (sweep >= 0 && sweep <= 1) {   // a specular band crossing the letters, as if a light passed over metal
    tc.globalCompositeOperation = 'source-atop';
    const x = lerp(-0.3, 1.3, sweep) * cw;
    const g = tc.createLinearGradient(x - cw * 0.12, 0, x + cw * 0.12, T.tmp.height * 0.4);
    g.addColorStop(0, 'rgba(255,250,235,0)'); g.addColorStop(0.5, 'rgba(255,250,235,0.85)'); g.addColorStop(1, 'rgba(255,250,235,0)');
    tc.fillStyle = g; tc.fillRect(0, 0, cw, T.tmp.height);
  }
  if (reveal < 1) {   // the light finds the title from left to right; the rest stays in the dark
    tc.globalCompositeOperation = 'destination-in';
    const e = lerp(-0.25, 1.25, reveal) * cw;
    const g = tc.createLinearGradient(e - cw * 0.25, 0, e + cw * 0.05, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    tc.fillStyle = g; tc.fillRect(0, 0, cw, T.tmp.height);
  }
  ctx.save();
  ctx.translate(W / 2, cy); ctx.scale(scale, scale); ctx.translate(-W / 2, -T.y0);
  const dw = W, dh = T.gold.height / SCALE;
  ctx.globalAlpha = alpha * glowA * clamp(reveal * 1.2);
  ctx.globalCompositeOperation = 'screen';
  ctx.drawImage(T.soft, 0, 0, dw, dh);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha;
  if (blur > 0.05) ctx.filter = `blur(${blur * SCALE}px)`;
  ctx.drawImage(T.tmp, 0, 0, dw, dh);
  ctx.restore();
}

// ------------------------------------------------------------------ S6
export function scene6(ctx, t) {
  black(ctx);
  const lt = t - 68.0;
  const out = 1 - sm(78.8, 79.8, t);
  // a warm light somewhere behind the title, barely there; gold dust in the air
  glow(ctx, W / 2, H * 0.46, W * 0.45, '#c9a45c', 0.07 * sm(0, 2, lt) * out);
  dust(ctx, t, { n: 60, seed: 161, size: [0.8, 2.4], alpha: 0.35 * sm(0.5, 3, lt) * out, box: [0, H * 0.15, W, H * 0.85], speed: 0.3, bokeh: 0.05 });
  const reveal = E.inOutSine(clamp((lt - 0.15) / 2.6));
  const cy = pick({ '16x9': H * 0.455, '9x16': H * 0.44 });
  title(ctx, t, { cy, reveal, sweep: clamp((lt - 5.6) / 1.8, -1, 2), alpha: out, scale: logz(0.965, 1.0, clamp(lt / 11)), blur: (1 - sm(0, 1.6, lt)) * 8 });
  streak(ctx, W / 2, cy, W * 0.42, 2.5, '#f3dca6', 0.30 * Math.exp(-(((lt - 2.6) / 0.7) ** 2)) * out);
  // the tagline
  const ta = sm(4.6, 5.8, lt) * out;
  const tsize = pick({ '16x9': 24, '9x16': 27 });
  const ty = pick({ '16x9': H * 0.61, '9x16': H * 0.58 });
  if (P) {
    txt(ctx, 'MANCHE WAHRHEITEN', W / 2, ty, { size: tsize, weight: 500, track: 0.42, color: C.paper, alpha: ta * 0.9, blur: (1 - sm(4.6, 5.8, lt)) * 5 });
    txt(ctx, 'BLEIBEN VERBORGEN.', W / 2, ty + tsize * 1.9, { size: tsize, weight: 500, track: 0.42, color: C.paper, alpha: ta * 0.9, blur: (1 - sm(4.6, 5.8, lt)) * 5 });
  } else {
    txt(ctx, 'MANCHE WAHRHEITEN BLEIBEN VERBORGEN.', W / 2, ty, { size: tsize, weight: 500, track: 0.42, color: C.paper, alpha: ta * 0.9, blur: (1 - sm(4.6, 5.8, lt)) * 5 });
  }
}

// ------------------------------------------------------------------ S7
function rule(ctx, y, w, a) {
  ctx.save(); ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(W / 2 - w / 2, 0, W / 2 + w / 2, 0);
  g.addColorStop(0, 'rgba(201,164,92,0)'); g.addColorStop(0.5, 'rgba(201,164,92,0.9)'); g.addColorStop(1, 'rgba(201,164,92,0)');
  ctx.fillStyle = g; ctx.fillRect(W / 2 - w / 2, y, w, 1.4); ctx.restore();
}
function inOut(t, a, b, fi = 0.7, fo = 0.6) { return win(t, a, b, fi, fo); }
export function wordmark(ctx, IMG, cx, cy, size, a) {
  // "SUMMER RECORDS": typeset credit. The official logo is NOT in the project: drop it into
  // graphics/logo/summer_records_logo.png and it replaces this line automatically.
  if (IMG.logo) {
    const h = size * 2.2, w = h * IMG.logo.width / IMG.logo.height;
    ctx.save(); ctx.globalAlpha = a; ctx.drawImage(IMG.logo, cx - w / 2, cy - h / 2, w, h); ctx.restore();
    return;
  }
  txt(ctx, 'SUMMER RECORDS', cx, cy, { size, weight: 600, family: F.display, track: 0.42, color: C.paper, alpha: a });
}
export function billing(ctx, cx, y, size, a, maxW) {
  const rows = [
    'SUMMER RECORDS PRÄSENTIERT   EINE SUMMER RECORDS PRODUKTION   EIN FILM VON JASON BÜRGER',
    'MIT JASON BÜRGER   LAURA-SOPHIE RANNECK   DREHBUCH JASON BÜRGER   REGIE JASON BÜRGER',
  ];
  const lines = P ? [
    'SUMMER RECORDS PRÄSENTIERT', 'EINE SUMMER RECORDS PRODUKTION', 'EIN FILM VON JASON BÜRGER',
    'MIT JASON BÜRGER   LAURA-SOPHIE RANNECK', 'DREHBUCH JASON BÜRGER   REGIE JASON BÜRGER'] : rows;
  lines.forEach((r, i) => txt(ctx, r, cx, y + i * size * 1.7, { size, weight: 300, family: F.credit, track: 0.12, color: '#bdb6a8', alpha: a }));
}
export function scene7(ctx, t, IMG) {
  black(ctx);
  // 1: SUMMER RECORDS präsentiert
  const a1 = inOut(t, 80.3, 82.9);
  if (a1 > 0) {
    wordmark(ctx, IMG, W / 2, H * 0.47, pick({ '16x9': 40, '9x16': 38 }), a1);
    txt(ctx, 'PRÄSENTIERT', W / 2, H * 0.47 + pick({ '16x9': 62, '9x16': 64 }), { size: 21, weight: 300, family: F.credit, track: 0.6, color: '#bdb6a8', alpha: a1 });
  }
  // 2: Ein Film mit Jason Bürger und Laura-Sophie Ranneck
  const a2 = inOut(t, 83.1, 86.1);
  if (a2 > 0) {
    const ns = pick({ '16x9': 44, '9x16': 44 });
    txt(ctx, 'EIN FILM MIT', W / 2, H * 0.36, { size: 21, weight: 300, family: F.credit, track: 0.6, color: '#bdb6a8', alpha: a2 });
    txt(ctx, 'JASON BÜRGER', W / 2, H * 0.36 + ns * 1.9, { size: ns, weight: 500, track: 0.26, color: C.paper, alpha: a2, blur: (1 - sm(83.1, 83.8, t)) * 5 });
    txt(ctx, 'UND', W / 2, H * 0.36 + ns * 3.15, { size: 19, weight: 300, family: F.credit, track: 0.6, color: '#bdb6a8', alpha: a2 * sm(83.5, 84.1, t) });
    txt(ctx, 'LAURA-SOPHIE RANNECK', W / 2, H * 0.36 + ns * 4.4, { size: ns, weight: 500, track: 0.26, color: C.paper, alpha: a2 * sm(83.6, 84.3, t), blur: (1 - sm(83.6, 84.3, t)) * 5 });
  }
  // 3: the end card
  if (t >= 86.2) endcard(ctx, t, IMG, t - 86.3, { holdOut: 1 - sm(89.35, 89.98, t) });
  // the last mysterious sound has a picture too: one breath of light across the title
}
export function endcard(ctx, t, IMG, lt, { holdOut = 1, compact = false } = {}) {
  const a = sm(0, 0.8, lt) * holdOut;
  if (a <= 0) return;
  const cy = pick({ '16x9': H * 0.30, '9x16': H * 0.30 });
  title(ctx, t, { cy, reveal: clamp(E.outCubic(lt / 1.2)), sweep: clamp((lt - 1.2) / 1.4, -1, 2), alpha: a, scale: pick({ '16x9': 0.62, '9x16': 0.66 }), glowA: 0.25 });
  const ds = pick({ '16x9': 60, '9x16': 58 });
  const dy = pick({ '16x9': H * 0.53, '9x16': H * 0.50 });
  const b = sm(0.5, 1.3, lt) * holdOut;
  txt(ctx, 'AB DEZEMBER 2029', W / 2, dy, { size: ds, weight: 400, family: F.credit, track: 0.30, color: C.goldL, alpha: b });
  rule(ctx, dy + ds * 0.78, pick({ '16x9': 520, '9x16': 560 }), b);
  txt(ctx, 'NUR IM KINO', W / 2, dy + ds * 1.45, { size: pick({ '16x9': 30, '9x16': 32 }), weight: 500, track: 0.55, color: C.paper, alpha: b });
  const c = sm(0.9, 1.7, lt) * holdOut;
  if (!compact) billing(ctx, W / 2, pick({ '16x9': H * 0.745, '9x16': H * 0.69 }), pick({ '16x9': 15, '9x16': 17 }), c * 0.9);
  wordmark(ctx, IMG, W / 2, pick({ '16x9': H * (compact ? 0.80 : 0.86), '9x16': H * (compact ? 0.78 : 0.86) }), pick({ '16x9': 24, '9x16': 26 }), c);
}

// ------------------------------------------------------------------ Titelbild (key art) + YouTube thumbnail
export function keyart(ctx, IMG, META) {
  black(ctx);
  // the open diary in lamp light, the message on the page, title above
  const m = META.diary;
  ctx.save(); ctx.globalAlpha = 0.85;
  const img = IMG.diary_open;
  const s = Math.max(W / img.width, H / img.height) * pick({ '16x9': 1.05, '9x16': 1.3 });
  const cx = pick({ '16x9': 2600, '9x16': 3350 }), cy = pick({ '16x9': 1650, '9x16': 1500 });
  ctx.drawImage(img, W / 2 - cx * s, H * 0.62 - cy * s, img.width * s, img.height * s);
  ctx.restore();
  const [Rx, Ry, Rw, Rh] = m.pages.R;
  const rx = W / 2 + (Rx - cx) * s, ry = H * 0.62 + (Ry - cy) * s;
  if (P) handwrite(ctx, ['Bitte sucht', 'nicht nach mir.'], W * 0.11, ry + Rh * s * 0.40, { size: 128 * s, lh: 1.25, alpha: 0.92, rot: -0.03 });
  else handwrite(ctx, ['Bitte sucht nicht', 'nach mir.'], rx + Rw * s * 0.12, ry + Rh * s * 0.42, { size: 150 * s, lh: 1.25, alpha: 0.92, rot: -0.03 });
  const [Lx, Ly, Lw, Lh] = m.pages.L;
  const lx = W / 2 + (Lx - cx) * s, ly = H * 0.62 + (Ly - cy) * s;
  if (!P) handwrite(ctx, ['Mila'], lx + Lw * s * 0.32, ly + Lh * s * 0.40, { size: 170 * s, alpha: 0.8 });
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.45, 'rgba(10,6,3,0.9)'); g.addColorStop(0.62, 'rgba(255,255,255,1)'); g.addColorStop(0.88, 'rgba(60,40,20,1)'); g.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  glow(ctx, W * 0.6, H * 0.6, W * 0.5, '#ffc890', 0.10, 'soft-light');
  txt(ctx, 'JASON BÜRGER     LAURA-SOPHIE RANNECK', W / 2, pick({ '16x9': H * 0.085, '9x16': H * 0.08 }), { size: pick({ '16x9': 20, '9x16': 22 }), weight: 400, family: F.credit, track: 0.45, color: '#d8d0c0' });
  title(ctx, 0, { cy: pick({ '16x9': H * 0.24, '9x16': H * 0.22 }), sweep: 0.42, scale: pick({ '16x9': 0.92, '9x16': 0.92 }), glowA: 0.4 });
  txt(ctx, 'MANCHE WAHRHEITEN BLEIBEN VERBORGEN.', W / 2, pick({ '16x9': H * 0.36, '9x16': H * 0.33 }), { size: pick({ '16x9': 20, '9x16': 20 }), weight: 500, track: 0.42, color: C.paper, alpha: 0.9 });
  txt(ctx, 'AB DEZEMBER 2029  ·  NUR IM KINO', W / 2, pick({ '16x9': H * 0.905, '9x16': H * 0.9 }), { size: pick({ '16x9': 26, '9x16': 26 }), weight: 400, family: F.credit, track: 0.32, color: C.goldL });
  txt(ctx, 'EIN FILM VON JASON BÜRGER   ·   SUMMER RECORDS', W / 2, pick({ '16x9': H * 0.955, '9x16': H * 0.94 }), { size: 13, weight: 300, family: F.credit, track: 0.2, color: '#a8a296' });
}
export function thumbnail(ctx, IMG, META) {
  black(ctx);
  // the door, open, the figure in the light (right) – the message, written (left) – the title, big
  const img = IMG.diary_page;
  const s = (H * 1.6) / img.height;
  ctx.save(); ctx.translate(W * 0.30, H * 0.5); ctx.rotate(-0.08);
  ctx.drawImage(img, -img.width * s * 0.5, -img.height * s * 0.5, img.width * s, img.height * s);
  handwrite(ctx, ['Bitte sucht', 'nicht nach mir.'], -img.width * s * 0.36, -H * 0.12, { size: 108, lh: 1.15, alpha: 0.95, color: '#141830' });
  ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  const g = ctx.createRadialGradient(W * 0.3, H * 0.42, 0, W * 0.3, H * 0.45, W * 0.55);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, 'rgba(60,40,24,1)'); g.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  // the doorway with the figure on the right
  const bw = W * 0.25, bh = H * 0.62, bx = W * 0.685, by = H * 0.05;
  const gg = ctx.createLinearGradient(0, by, 0, by + bh);
  gg.addColorStop(0, '#f6e8cc'); gg.addColorStop(1, '#c8a878');
  ctx.fillStyle = gg; ctx.fillRect(bx, by, bw, bh);
  glow(ctx, bx + bw / 2, by + bh / 2, bw * 1.3, '#ffe2b0', 0.5);
  const fig = IMG.figure, fh = bh * 0.92, fw = fh * fig.width / fig.height;
  ctx.drawImage(fig, bx + bw / 2 - fw / 2, by + bh - fh, fw, fh);
  ctx.fillStyle = '#050506'; ctx.fillRect(bx - 18, by - 18, bw + 36, 18); ctx.fillRect(bx - 18, by, 18, bh); ctx.fillRect(bx + bw, by, 18, bh);
  // light spilling onto the floor, then a dark band so the title reads on black
  ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#d8b884';
  ctx.beginPath(); ctx.moveTo(bx, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw * 1.5, H); ctx.lineTo(bx - bw * 0.3, H); ctx.closePath(); ctx.fill(); ctx.restore();
  ctx.save(); const gb = ctx.createLinearGradient(0, H * 0.64, 0, H); gb.addColorStop(0, 'rgba(4,4,5,0)'); gb.addColorStop(0.3, 'rgba(4,4,5,0.85)'); gb.addColorStop(1, 'rgba(4,4,5,0.95)');
  ctx.fillStyle = gb; ctx.fillRect(0, H * 0.64, W, H * 0.36); ctx.restore();
  title(ctx, 0, { cy: H * 0.80, sweep: 0.35, scale: 1.18, glowA: 0.55 });
  ctx.save(); ctx.fillStyle = C.bord; ctx.fillRect(W * 0.045, H * 0.07, 330, 64); ctx.restore();
  txt(ctx, 'TRAILER', W * 0.045 + 165, H * 0.07 + 34, { size: 40, weight: 500, family: F.credit, track: 0.3, color: '#f4ece0' });
  txt(ctx, 'AB DEZEMBER 2029 IM KINO', W / 2, H * 0.935, { size: 34, weight: 400, family: F.credit, track: 0.25, color: C.goldL });
}
