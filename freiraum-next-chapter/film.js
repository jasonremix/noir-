// FREIRAUM – Das nächste Kapitel. A pure function of time: window.seek(t) paints frame t.
// docs/shotlist.md is the plan; vo.json (written by audio/score.py) holds every spoken word's film time.
// Times below are seconds (the grid is a designed 120 BPM, so beat u = 2 t).
import * as M from './lib/motion.js';

const { W, H, E, prog, lerp, clamp, spring, SPRING, font, mulberry32, hash01, TAU } = M;

const C = { bg: '#050308', violet: '#530AC6', text: '#FFFFFF', soft: '#E6DCFF' };
const DISPLAY = 'Display', UI = 'UI';
const CX = W / 2, CY = H / 2;

// ------------------------------------------------------------------ small helpers
const sp = (t, t0, cfg = SPRING.gentle) => spring(t - t0, cfg);
const sstep = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const logz = (a, b, p) => a * (b / a) ** p;
const decay = (t, t0, tau) => (t < t0 ? 0 : Math.exp(-(t - t0) / tau));
// spring chasing a list of [time, value] keys (values superpose, so retargeting mid-move is smooth)
function keysSpring(t, keys, cfg) {
  const arr = Array.isArray(keys[0][1]);
  let v = arr ? keys[0][1].slice() : keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const k = sp(t, keys[i][0], cfg);
    if (k === 0) break;
    if (arr) v = v.map((x, j) => x + (keys[i][1][j] - keys[i - 1][1][j]) * k);
    else v += (keys[i][1] - keys[i - 1][1]) * k;
  }
  return v;
}

// ------------------------------------------------------------------ light sprites
const SPR = {};
function glowSprite(rgb, size = 256, core = 0.1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), r = size / 2;
  const gr = g.createRadialGradient(r, r, 0, r, r, r);
  gr.addColorStop(0, `rgba(${rgb},1)`);
  gr.addColorStop(core, `rgba(${rgb},0.6)`);
  gr.addColorStop(0.35, `rgba(${rgb},0.14)`);
  gr.addColorStop(0.7, `rgba(${rgb},0.03)`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
}
function spr(ctx, s, x, y, r, a, ry = r) {
  if (a <= 0.003 || r <= 0.2) return;
  ctx.globalAlpha = Math.min(1, a);
  ctx.drawImage(s, x - r, y - ry, 2 * r, 2 * ry);
}

// ------------------------------------------------------------------ 3-D camera
function P(cam, x, y, z) {
  let dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  if (cam.yaw) { const c = Math.cos(cam.yaw), s = Math.sin(cam.yaw); const nx = dx * c - dz * s; dz = dx * s + dz * c; dx = nx; }
  if (cam.pitch) { const c = Math.cos(cam.pitch), s = Math.sin(cam.pitch); const ny = dy * c - dz * s; dz = dy * s + dz * c; dy = ny; }
  if (dz < 8) return null;
  const k = cam.f / dz;
  let sx = dx * k, sy = dy * k;
  if (cam.roll) { const c = Math.cos(cam.roll), s = Math.sin(cam.roll); const nx = sx * c - sy * s; sy = sx * s + sy * c; sx = nx; }
  return { x: (cam.cx ?? CX) + sx, y: (cam.cy ?? CY) + sy, k, z: dz };
}

// ------------------------------------------------------------------ dust: the particle space every chapter shares
const DEPTH = 6000, NDUST = 850;
const DUST = Array.from({ length: NDUST }, (_, i) => {
  const r = mulberry32(9001 + i * 131);
  return { x: (r() * 2 - 1) * 2300, y: (r() * 2 - 1) * 3600, z: r() * DEPTH, s: 0.5 + r() * r() * 2.4, c: r(), ph: r() * TAU };
});
function dust(ctx, t, cam, { alpha = 1, focus = 1400, ap = 0.9, sizeK = 1, rise = 0 } = {}) {
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < NDUST; i++) {
    const d = DUST[i];
    const z = (((d.z - cam.z) % DEPTH) + DEPTH) % DEPTH + cam.z;
    const yy = d.y + Math.sin(t * 0.35 + d.ph) * 40 - ((rise * (1 + d.c)) % 7200);
    const y = ((yy + 3600) % 7200 + 7200) % 7200 - 3600;
    const p = P(cam, d.x + Math.cos(t * 0.27 + d.ph) * 30, y, z);
    if (!p) continue;
    const fade = sstep(60, 600, p.z) * (1 - sstep(DEPTH * 0.6, DEPTH * 0.95, p.z));
    if (fade < 0.01) continue;
    const coc = (Math.abs(p.z - focus) / p.z) * ap;
    const r = (d.s * 13 * p.k + coc * 26) * sizeK;
    const tw = 0.65 + 0.35 * Math.sin(t * 2.3 + d.ph * 3);
    spr(ctx, d.c < 0.5 ? SPR.l : d.c < 0.85 ? SPR.v : SPR.w, p.x, p.y, Math.max(r, 2), (alpha * fade * tw) / (1 + coc * 2.2));
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

// ------------------------------------------------------------------ type: every word on its spoken word
let VO = null;
const LAY = [
  { lines: [[3, 'ui', 74], [2, 'ui', 74]], y: 1050, exit: 5.4 },                 // ES WAR EINE / WEILE STILL.
  { lines: [[3, 'ui', 64], [2, 'disp', 88]], y: 960, exit: 12.4 },                // ABER WIR HABEN / NIE AUFGEHÖRT.
  { lines: [[1, 'ui', 84], [1, 'disp', 150]], y: 905, exit: 20.35, disp: ['NEUE', 'IDEEN.'] },
  { lines: [[1, 'ui', 84], [1, 'disp', 150]], y: 905, exit: 24.35, disp: ['NEUE', 'MÖGLICHKEITEN.'] },
  { lines: [[2, 'ui', 84], [1, 'disp', 150]], y: 905, exit: 28.45 },             // EINE STÄRKERE / VISION.
  { lines: [[4, 'ui', 68], [1, 'disp', 124], [1, 'ui', 68]], y: 920, exit: 33.45, key: 1 },
  { lines: [[3, 'ui', 68], [1, 'disp', 124], [1, 'ui', 68]], y: 920, exit: 37.45, key: 1 },
  { lines: [[4, 'ui', 68], [1, 'disp', 124], [1, 'ui', 68]], y: 920, exit: 41.55, key: 1 },
  { lines: [[3, 'ui', 64], [3, 'ui', 64], [1, 'disp', 118]], y: 1175, exit: 47.75 },  // WIR HABEN NIE / AUFGEHÖRT, DARAN ZU / GLAUBEN.
  { lines: [[3, 'ui', 64], [3, 'ui', 64], [1, 'disp', 118]], y: 1175, exit: 52.45 },
  null,                                                                           // „Freiraum." is the logo
  { lines: [[2, 'disp', 86], [1, 'disp', 86]], y: 1020, exit: 999, track: 0.05 },   // DAS NÄCHSTE / KAPITEL.
  { lines: [[4, 'ui', 64], [1, 'disp', 86]], y: 1228, exit: 999, track: 0.1 },      // DAS IST ERST DER / ANFANG.
];
let TXT = [];   // per phrase: { words: [{s, x, y, w, size, face, t0, line}], exit, key }
const faceOf = (face, size) => font(size, face === 'disp' ? 600 : 300, face === 'disp' ? DISPLAY : UI);
const trackOf = (face, size, extra) => size * (extra ?? (face === 'disp' ? 0.02 : 0.09));

function buildText(ctx) {
  let wi = 0;
  TXT = VO.phrases.map((ph, pi) => {
    const L = LAY[pi];
    const n = ph.text.split(' ').length;
    const vwords = VO.words.slice(wi, wi + n);
    wi += n;
    if (!L) return null;
    const shown = L.disp || vwords.map((w) => w.w.toUpperCase());
    const lines = [];
    let k = 0;
    for (const [cnt, face, maxSize] of L.lines) {
      const ws = shown.slice(k, k + cnt);
      const str = ws.join(' ');
      let size = maxSize;
      const tr = (s) => trackOf(face, s, L.track);
      const width = (s) => { ctx.font = faceOf(face, s); ctx.letterSpacing = `${tr(s)}px`; return ctx.measureText(str).width - tr(s); };
      const maxW = face === 'disp' ? 840 : 860;
      while (width(size) > maxW && size > 20) size -= 2;
      lines.push({ ws, face, size, k0: k, str });
      k += cnt;
    }
    // vertical stack, centred on L.y
    const lh = lines.map((l) => l.size * (l.face === 'disp' ? 1.18 : 1.5));
    const total = lh.reduce((a, b) => a + b, 0);
    let y = L.y - total / 2;
    const words = [];
    lines.forEach((l, li) => {
      const base = y + lh[li] * 0.72;
      y += lh[li];
      ctx.font = faceOf(l.face, l.size);
      const tr = trackOf(l.face, l.size, L.track);
      ctx.letterSpacing = `${tr}px`;
      const full = ctx.measureText(l.str).width - tr;
      let x = CX - full / 2;
      l.ws.forEach((s, j) => {
        const w = ctx.measureText(s).width - tr;
        const vw = vwords[l.k0 + j];
        words.push({ s, x, y: base, w, size: l.size, face: l.face, tr, t0: vw.t0, line: li });
        x += ctx.measureText(s + ' ').width;
      });
    });
    ctx.letterSpacing = '0px';
    return { words, exit: L.exit, key: L.key, t0: ph.t0, t1: ph.t1 };
  });
}

function drawPhrase(ctx, t, ph, { glow = 1, keyShine = null } = {}) {
  if (!ph || t < ph.t0 - 0.2 || t > ph.exit + 0.9) return;
  const ex = E.inOutCubic(prog(t, ph.exit, ph.exit + 0.75));
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (const w of ph.words) {
    const ta = w.t0 - 0.06;
    if (t < ta) continue;
    const k = sp(t, ta, { stiffness: 150, damping: 21 });
    const a = clamp(k * 1.5) * (1 - ex);
    if (a <= 0.005) continue;
    const blur = Math.max(0, (1 - clamp(k)) * 9) + ex * 16;
    const dy = (1 - k) * 36 - ex * 70;
    const sc = 1 + ex * 0.07;
    ctx.font = faceOf(w.face, w.size);
    ctx.letterSpacing = `${w.tr}px`;
    ctx.globalAlpha = a;
    ctx.filter = blur > 0.4 ? `blur(${blur.toFixed(1)}px)` : 'none';
    ctx.shadowColor = 'rgba(170,130,255,0.75)';
    ctx.shadowBlur = 26 * glow;
    ctx.fillStyle = w.face === 'disp' ? C.text : C.soft;
    const ox = (w.x + w.w / 2 - CX) * sc + CX - w.w / 2 * sc;
    ctx.save();
    ctx.translate(ox, w.y + dy);
    ctx.scale(sc, sc);
    ctx.fillText(w.s, 0, 0);
    ctx.restore();
    // shine across the key word: a bright band clipped to the glyphs' box
    if (keyShine !== null && w.line === keyShine.line && keyShine.p > 0 && keyShine.p < 1) {
      const bx = w.x - 120 + (w.w + 240) * keyShine.p;
      ctx.save();
      ctx.beginPath(); ctx.rect(bx - 46, w.y - w.size, 92, w.size * 1.3); ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      ctx.shadowBlur = 40; ctx.shadowColor = 'rgba(200,170,255,1)';
      ctx.fillStyle = '#FFFFFF';
      ctx.globalAlpha = a * 0.9;
      ctx.fillText(w.s, w.x, w.y + dy);
      ctx.restore();
    }
  }
  ctx.restore();
  ctx.filter = 'none'; ctx.shadowBlur = 0; ctx.letterSpacing = '0px'; ctx.globalAlpha = 1;
}
// the newest visible word's right edge (the light point leads the words)
function leadPoint(t, ph) {
  let last = null;
  for (const w of ph.words) if (t >= w.t0 - 0.06) last = w;
  return last ? [last.x + last.w + 34, last.y - last.size * 0.34] : null;
}

// ------------------------------------------------------------------ logo (original artwork, white knockout + original violet A)
let LOGO = null;
function buildLogo(IMG, meta) {
  const pad = 90;
  // one glow canvas per letter, so neighbouring glows add up like a single blur (no seams)
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const glows = meta.letters.map((L) => {
    const c = mk(L.w + pad * 2, L.h + pad * 2), g = c.getContext('2d');
    g.filter = 'blur(22px)';
    g.drawImage(IMG.logo, L.x, L.y, L.w, L.h, pad, pad, L.w, L.h);
    g.filter = 'blur(7px)';
    g.globalAlpha = 0.7;
    g.drawImage(IMG.logo, L.x, L.y, L.w, L.h, pad, pad, L.w, L.h);
    return c;
  });
  // the A: a wide violet aura and a tight lavender rim, so the dark brand violet reads on black
  const La = meta.letters.find((L) => L.kind === 'v');
  const aGlow = mk(La.w + pad * 2, La.h + pad * 2);
  { const g = aGlow.getContext('2d'); g.filter = 'blur(30px)'; g.drawImage(IMG.logoA, La.x, La.y, La.w, La.h, pad, pad, La.w, La.h); g.drawImage(IMG.logoA, La.x, La.y, La.w, La.h, pad, pad, La.w, La.h); }
  const aRim = mk(La.w + pad * 2, La.h + pad * 2);
  { const g = aRim.getContext('2d'); g.filter = 'blur(5px)'; g.drawImage(IMG.logoA, La.x, La.y, La.w, La.h, pad, pad, La.w, La.h); g.filter = 'none';
    g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(196,170,255)'; g.fillRect(0, 0, aRim.width, aRim.height); }
  // flat composite for the shine pass
  const shine = mk(meta.w, meta.h);
  LOGO = { img: IMG.logo, meta, glows, aGlow, aRim, pad, shine, sctx: shine.getContext('2d') };
}
// Draw the logo centred at (cx, cy), `width` px wide, turned theta about its vertical axis.
// reveal: screen x up to which it is visible (null = all). shine: 0..1 band position or null.
function drawLogo(ctx, cx, cy, width, { theta = 0, reveal = null, alpha = 1, glow = 0.5, aglow = 0.5, rim = 0.75, shine = null } = {}) {
  const { meta, img, pad } = LOGO;
  const s = width / meta.w;
  const f = 1500;
  const pieces = meta.letters.map((L) => {
    const lx = (L.x + L.w / 2 - meta.w / 2) * s;
    const X = lx * Math.cos(theta), Z = lx * Math.sin(theta);
    const pk = f / (f + Z);
    return { L, sx: cx + X * pk, pk, sw: L.w * s * Math.cos(theta) * pk, sh: L.h * s * pk, sy: cy + (L.y - meta.h / 2) * s * pk };
  });
  ctx.save();
  if (reveal !== null) { ctx.beginPath(); ctx.rect(0, 0, reveal, H); ctx.clip(); }
  // glow under
  ctx.globalCompositeOperation = 'lighter';
  pieces.forEach((p, i) => {
    const gw = p.L.w + pad * 2, gh = p.L.h + pad * 2;
    const kx = p.sw / p.L.w, ky = p.sh / p.L.h;
    const dx = p.sx - p.sw / 2 - pad * kx, dy = p.sy - pad * ky;
    if (p.L.kind === 'v') {
      if (aglow > 0) { ctx.globalAlpha = Math.min(1, alpha * aglow); ctx.drawImage(LOGO.aGlow, dx, dy, gw * kx, gh * ky); }
      ctx.globalAlpha = alpha * rim;
      ctx.drawImage(LOGO.aRim, dx, dy, gw * kx, gh * ky);
    } else {
      ctx.globalAlpha = alpha * glow;
      ctx.drawImage(LOGO.glows[i], dx, dy, gw * kx, gh * ky);
    }
  });
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = alpha;
  for (const p of pieces) ctx.drawImage(img, p.L.x, p.L.y, p.L.w, p.L.h, p.sx - p.sw / 2, p.sy, p.sw, p.sh);
  ctx.restore();
  // shine: a diagonal light band clipped to the logo's own shape (flat logo only)
  if (shine !== null && shine > 0 && shine < 1) {
    const g = LOGO.sctx;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, meta.w, meta.h);
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = 'source-in';
    const bx = -500 + (meta.w + 1000) * shine;
    const gr = g.createLinearGradient(bx - 260, 0, bx + 260, meta.h * 0.4);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.5, 'rgba(255,255,255,0.95)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, meta.w, meta.h);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = alpha * 0.85;
    ctx.drawImage(LOGO.shine, cx - width / 2, cy - (meta.h * s) / 2, width, meta.h * s);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  return pieces;
}
const aCenter = (pieces) => { const p = pieces.find((q) => q.L.kind === 'v'); return [p.sx, p.sy + p.sh * 0.5]; };

// ================================================================== S1 THE SILENCE (0-7)
const EMIT = Array.from({ length: 460 }, (_, i) => {
  const r = mulberry32(5000 + i * 37);
  const th = r() * TAU, ph = Math.acos(2 * r() - 1);
  return { d: [Math.sin(ph) * Math.cos(th), Math.sin(ph) * Math.sin(th) * 1.4, Math.cos(ph)], v: 260 + r() * 1100, tb: 2.2 + r() ** 0.8 * 4.2, s: 0.5 + r() * 1.7, c: r(), ph: r() * TAU };
});
function horizon(ctx, t, y, a) {
  ctx.globalCompositeOperation = 'lighter';
  const br = 1 + 0.06 * Math.sin(t * 1.3);
  spr(ctx, SPR.d, CX, y + 140, 1300 * br, 0.95 * a, 420);
  spr(ctx, SPR.v, CX, y + 120, 900 * br, 0.55 * a, 210);
  spr(ctx, SPR.l, CX, y + 150, 520, 0.28 * a, 90);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}
function s1(ctx, t) {
  // camera: slow log push, then the rush into the light (6.2-7)
  const push = logz(1, 1.18, E.inOutSine(prog(t, 0, 6.2)));
  const rush = E.inExpo(prog(t, 6.15, 7.0));
  const camZ = 1200 - 1200 / push + rush * 1150;
  const cam = { x: 0, y: 0, z: camZ, f: 1100 };
  // horizon glow rises on frame 0 and sinks away as the camera rushes forward
  const hy = lerp(2050, 1540, E.outCubic(prog(t, 0, 1.6))) + rush * 700 - (push - 1) * 220;
  horizon(ctx, t, hy, 1 - rush * 0.6);
  // the light point: leads the words, then settles above centre
  const ph = TXT[0];
  const keys = [[-1, [CX, 880]]];
  for (const w of ph.words) keys.push([w.t0 - 0.06, [w.x + w.w + 34, w.y - w.size * 0.34]]);
  keys.push([ph.t1 + 0.35, [CX, 820]]);
  const [ox, oy0] = keysSpring(t, keys, { stiffness: 110, damping: 17 });
  const oy = oy0;
  // particles stream out of the point (3-D, around the point's world position)
  const wx = ((ox - CX) * 1200) / 1100, wy = ((oy - CY) * 1200) / 1100;
  ctx.globalCompositeOperation = 'lighter';
  for (const e of EMIT) {
    if (t < e.tb) continue;
    const age = t - e.tb;
    const out = e.v * (1 - Math.exp(-age / 1.9)) + age * 40;
    const p = P(cam, wx + e.d[0] * out, wy + e.d[1] * out - age * 18, 1200 + e.d[2] * out);
    if (!p) continue;
    const a = clamp(age / 0.5) * sstep(30, 300, p.z);
    const coc = Math.abs(p.z - 1150) / p.z * 0.8;
    spr(ctx, e.c < 0.55 ? SPR.l : e.c < 0.85 ? SPR.v : SPR.w, p.x, p.y, e.s * 12 * p.k + coc * 22, (a * (0.75 + 0.25 * Math.sin(t * 3 + e.ph))) / (1 + coc * 2));
  }
  // the point itself (grows as the camera closes in; ignites on frame 0)
  const near = 1200 / Math.max(60, 1200 - camZ);
  const ign = 1 + 1.6 * decay(t, 0, 0.35);
  const pulse = 1 + 0.08 * Math.sin(t * 2.4);
  spr(ctx, SPR.d, ox, oy, 330 * near * pulse, 0.85);
  spr(ctx, SPR.v, ox, oy, 120 * near * pulse * ign, 0.9);
  spr(ctx, SPR.l, ox, oy, 46 * near * ign, 1);
  spr(ctx, SPR.w, ox, oy, 18 * near, 1);
  // ignition: a horizontal lens streak and one ring of light, already at full strength on frame 0
  const ig0 = decay(t, 0, 0.55);
  spr(ctx, SPR.l, ox, oy, 980 * (0.7 + 0.3 * ig0), 0.9 * ig0, 7);
  spr(ctx, SPR.w, ox, oy, 520, 0.8 * ig0, 3);
  const rp = E.outCubic(prog(t, 0, 1.4));
  if (rp < 1) {
    ctx.strokeStyle = '#B79CFF'; ctx.lineWidth = 3 + 10 * (1 - rp);
    ctx.globalAlpha = 0.7 * (1 - rp);
    ctx.shadowColor = '#7A3CFF'; ctx.shadowBlur = 30;
    ctx.beginPath(); ctx.ellipse(ox, oy, 24 + rp * 620, (24 + rp * 620) * 0.92, 0, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0;
  }
  // the rush ends inside the light
  if (rush > 0) spr(ctx, SPR.l, CX, oy + (CY - oy) * rush, 1600 * rush, rush * 0.9);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  drawPhrase(ctx, t, TXT[0]);
}

// ================================================================== S2 BEHIND THE SCENES (7-16): the lattice builds itself
const TUN = (() => {
  const nodes = [], edges = [];
  const RINGS = 20, SEG = 10;
  for (let k = 0; k < RINGS; k++) for (let m = 0; m < SEG; m++) {
    const r = mulberry32(777 + k * 97 + m * 13);
    const a = (m / SEG) * TAU + k * 0.21;
    const rad = 760 + (r() - 0.5) * 240;
    nodes.push({ x: Math.cos(a) * rad, y: Math.sin(a) * rad * 1.35, z: 700 + k * 400 + (r() - 0.5) * 110, k, m, tb: 99 });
  }
  const id = (k, m) => k * SEG + (((m % SEG) + SEG) % SEG);
  const addE = (a, b, tb, kind) => { edges.push({ a, b, tb, kind, h: hash01(edges.length, 5) }); nodes[a].tb = Math.min(nodes[a].tb, tb); nodes[b].tb = Math.min(nodes[b].tb, tb + 0.45); };
  for (let k = 0; k < RINGS; k++) for (let m = 0; m < SEG; m++) {
    const h = hash01(k * 31 + m, 9);
    const tb = 6.55 + k * 0.4 + h * 0.75;
    addE(id(k, m), id(k, m + 1), tb, 'ring');
    if (k < RINGS - 1) addE(id(k, m), id(k + 1, m), tb + 0.2, 'long');
    if (k < RINGS - 1 && h < 0.33) addE(id(k, m), id(k + 1, m + 1), tb + 0.4, 'diag');
  }
  return { nodes, edges };
})();
function s2(ctx, t) {
  const rush = E.inCubic(prog(t, 15.2, 16.0));
  const camZ = kfz(t);
  const cam = { x: Math.sin(t * 0.4) * 60, y: Math.cos(t * 0.33) * 50, z: camZ, f: 1050,
    yaw: Math.sin(t * 0.3) * 0.05, roll: 0.06 * Math.sin(t * 0.5) + 0.45 * E.inOutCubic(prog(t, 12.5, 16)) };
  dust(ctx, t, cam, { alpha: 0.75, focus: 1300 });
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  const pts = TUN.nodes.map((n) => P(cam, n.x, n.y, n.z));
  for (const e of TUN.edges) {
    const b = E.outCubic(prog(t, e.tb, e.tb + 0.55));
    if (b <= 0) continue;
    const A = pts[e.a], B = pts[e.b];
    if (!A || !B) continue;
    const z = (A.z + B.z) / 2;
    const fade = sstep(80, 500, z) * (1 - sstep(3800, 5600, z));
    if (fade < 0.02) continue;
    const bx = lerp(A.x, B.x, b), by = lerp(A.y, B.y, b);
    const wv = clamp(1.4 * Math.min(A.k, B.k), 0.5, 4) * (e.kind === 'diag' ? 0.6 : 1);
    const a = fade * (e.kind === 'diag' ? 0.35 : 0.6) * (1 + 1.5 * decay(t, e.tb + 0.55, 0.3));
    // a soft violet halo under every strut, then the bright core
    ctx.globalAlpha = Math.min(1, a * 0.28);
    ctx.strokeStyle = '#6A35E0';
    ctx.lineWidth = wv * 6;
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(bx, by); ctx.stroke();
    ctx.globalAlpha = Math.min(1, a * 1.2);
    ctx.strokeStyle = e.kind === 'ring' ? '#A585FF' : '#D2C0FF';
    ctx.lineWidth = wv * 1.15;
    ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(bx, by); ctx.stroke();
    if (b < 1) spr(ctx, SPR.w, bx, by, 26 * Math.min(2.5, B.k), fade);       // the welding spark at the line's tip
    // data pulses run along the built long beams
    if (b >= 1 && e.kind === 'long') {
      const q = (t * (0.7 + e.h * 0.6) + e.h * 7) % 1;
      spr(ctx, SPR.w, lerp(A.x, B.x, q), lerp(A.y, B.y, q), 18 * clamp(lerp(A.k, B.k, q), 0.3, 3), fade * 0.9);
    }
  }
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], n = TUN.nodes[i];
    if (!p || t < n.tb) continue;
    const fade = sstep(80, 500, p.z) * (1 - sstep(3800, 5600, p.z));
    const ig = 1 + 2 * decay(t, n.tb, 0.35);
    spr(ctx, SPR.l, p.x, p.y, 16 * clamp(p.k, 0.3, 3) * ig, fade * 0.9);
  }
  // left over from the rush into the light
  spr(ctx, SPR.l, CX, CY, 1400, 0.35 * decay(t, 7.0, 0.2));
  if (rush > 0) spr(ctx, SPR.v, CX, CY, 400 + 1400 * rush, rush * 0.7);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  drawPhrase(ctx, t, TXT[1]);
}
function kfz(t) {
  // camera through the lattice: steady, then the rush
  return -1400 + (t - 7) * 480 + 3200 * E.inCubic(prog(t, 14.8, 16.0));
}

// ================================================================== S3 THE DEVELOPMENT (16-29): holographic light terrain
const RIPPLES = [16, 17, 18, 20, 20.75, 22, 24, 24.75, 26, 28];
const ICO = (() => {
  const p = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0], [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p], [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1]];
  const e = [];
  for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) {
    const d = Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]);
    if (Math.abs(d - 2) < 0.01) e.push([i, j]);
  }
  const n = Math.hypot(1, p);
  return { v: v.map((q) => q.map((c) => c / n)), e };
})();
function rot3(x, y, z, ax, ay, az) {
  let c = Math.cos(ax), s = Math.sin(ax);
  [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ay); s = Math.sin(ay);
  [x, z] = [x * c + z * s, -x * s + z * c];
  c = Math.cos(az); s = Math.sin(az);
  [x, y] = [x * c - y * s, x * s + y * c];
  return [x, y, z];
}
function holoP(cx, cy, x, y, z) { const k = 1400 / (1400 + z); return [cx + x * k, cy + y * k, k]; }
function hologram(ctx, t, kind, cx, cy, R, a) {
  if (a <= 0.01) return;
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = '#B89BFF';
  ctx.lineCap = 'round';
  if (kind === 0) {           // gyroscope rings
    for (let i = 0; i < 3; i++) {
      const rr = R * (1 - i * 0.17);
      const ax = 1.1 + i * 0.7 + t * (0.35 + i * 0.12), ay = t * (0.5 - i * 0.2) + i;
      ctx.beginPath();
      for (let j = 0; j <= 96; j++) {
        const th = (j / 96) * TAU;
        const [x, y, z] = rot3(Math.cos(th) * rr, Math.sin(th) * rr, 0, ax, ay, 0);
        const [px, py] = holoP(cx, cy, x, y, z);
        j ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.globalAlpha = a * 0.55; ctx.lineWidth = 2.2; ctx.stroke();
      for (let j = 0; j < 6; j++) {
        const th = (j / 6) * TAU + t * 0.8;
        const [x, y, z] = rot3(Math.cos(th) * rr, Math.sin(th) * rr, 0, ax, ay, 0);
        const [px, py, k] = holoP(cx, cy, x, y, z);
        spr(ctx, SPR.l, px, py, 22 * k, a * 0.9);
      }
    }
  } else if (kind === 1) {    // wireframe icosahedron (and a smaller one counter-rotating)
    for (const [sc, dir, al] of [[1, 1, 0.75], [0.48, -1.6, 0.45]]) {
      const ps = ICO.v.map(([x, y, z]) => { const q = rot3(x * R * sc, y * R * sc, z * R * sc, t * 0.42 * dir + 0.4, t * 0.6 * dir, 0.2); return holoP(cx, cy, q[0], q[1], q[2]); });
      ctx.lineWidth = 2;
      ctx.globalAlpha = a * al * 0.7;
      ctx.beginPath();
      for (const [i, j] of ICO.e) { ctx.moveTo(ps[i][0], ps[i][1]); ctx.lineTo(ps[j][0], ps[j][1]); }
      ctx.stroke();
      for (const q of ps) spr(ctx, SPR.l, q[0], q[1], 26 * q[2] * sc, a * al);
    }
  } else {                    // the "vision" lens: rings, rotating ticks, an iris
    const tilt = 0.35 * Math.sin(t * 0.6);
    const ring = (rr, dash, rotS, lw, al) => {
      ctx.beginPath();
      for (let j = 0; j <= 120; j++) {
        const th = (j / 120) * TAU + t * rotS;
        const [x, y, z] = rot3(Math.cos(th) * rr, Math.sin(th) * rr, 0, tilt, 0.25 * Math.cos(t * 0.5), 0);
        const [px, py] = holoP(cx, cy, x, y, z);
        if (dash && j % 6 >= 4) ctx.moveTo(px, py); else (j ? ctx.lineTo(px, py) : ctx.moveTo(px, py));
      }
      ctx.globalAlpha = a * al; ctx.lineWidth = lw; ctx.stroke();
    };
    const open = 0.75 + 0.25 * Math.sin(t * 1.4);
    ring(R, false, 0, 2.4, 0.6);
    ring(R * 0.86, true, 0.5, 4, 0.5);
    ring(R * 0.55 * open, false, 0, 2, 0.7);
    ring(R * 0.32 * open, true, -1.1, 3, 0.6);
    ctx.globalAlpha = a * 0.55; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let j = 0; j < 48; j++) {
      const th = (j / 48) * TAU - t * 0.35;
      const r0 = R * (j % 4 ? 0.92 : 0.88), r1 = R * 0.98;
      const [x0, y0, z0] = rot3(Math.cos(th) * r0, Math.sin(th) * r0, 0, tilt, 0.25 * Math.cos(t * 0.5), 0);
      const [x1, y1, z1] = rot3(Math.cos(th) * r1, Math.sin(th) * r1, 0, tilt, 0.25 * Math.cos(t * 0.5), 0);
      const A = holoP(cx, cy, x0, y0, z0), B = holoP(cx, cy, x1, y1, z1);
      ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]);
    }
    ctx.stroke();
    spr(ctx, SPR.v, cx, cy, R * 0.5 * open, a * 0.5);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
function terrainY(x, wz, t, camZ, surge) {
  let y = Math.sin(x * 0.0035 + wz * 0.0024 - t * 1.5) * 70 + Math.sin(x * 0.0013 - wz * 0.0042 + t * 0.8) * 55;
  y *= 1 + surge * 1.6;
  for (const tr of RIPPLES) {
    if (t < tr || t > tr + 2.2) continue;
    const z0 = camZ0(tr) + 1700;
    const d = Math.hypot(x, wz - z0);
    const rr = (t - tr) * 1700;
    y -= 110 * Math.exp(-(((d - rr) / 160) ** 2)) * Math.exp(-(t - tr) * 1.3);
  }
  return y;
}
function camZ0(t) { return (t - 16) * 850 + 2600 * E.inCubic(prog(t, 26.8, 29)); }
function s3(ctx, t) {
  const surge = E.inCubic(prog(t, 26.8, 28.9));
  const camZ = camZ0(t);
  const yaw = keysSpring(t, [[16, 0], [20.6, 0.32], [24.6, -0.26], [27.6, 0]], { stiffness: 80, damping: 13 });
  const horizonY = 1190;
  const cam = { x: 0, y: -380, z: camZ, f: 1100, yaw, roll: 0.05 * Math.sin(t * 0.45), cy: horizonY };
  // sky: dust + a violet band on the horizon
  dust(ctx, t, { ...cam, y: 0, cy: CY }, { alpha: 0.55, focus: 1500 });
  ctx.globalCompositeOperation = 'lighter';
  spr(ctx, SPR.d, CX, horizonY, 1300, 0.9, 300);
  spr(ctx, SPR.v, CX, horizonY, 1000, 0.35 + 0.3 * surge, 70);
  ctx.globalAlpha = 1;
  // terrain rows
  const ROWS = 40, DZ = 150;
  ctx.lineJoin = 'round';
  for (let r = ROWS - 1; r >= 0; r--) {
    const z = r * DZ + DZ - (camZ % DZ);
    const wz = z + camZ;
    const depthA = sstep(40, 420, z) * (1 - sstep(ROWS * DZ * 0.55, ROWS * DZ, z));
    if (depthA < 0.02) continue;
    let rip = 0;
    for (const tr of RIPPLES) {
      if (t < tr || t > tr + 2.2) continue;
      const rr = (t - tr) * 1700, z0 = camZ0(tr) + 1700;
      rip = Math.max(rip, Math.exp(-(((Math.abs(wz - z0) - rr) / 260) ** 2)) * Math.exp(-(t - tr) * 1.2));
    }
    ctx.beginPath();
    let started = false;
    for (let x = -2800; x <= 2800; x += 100) {
      const p = P(cam, x, terrainY(x, wz, t, camZ, surge), camZ + z);
      if (!p) { started = false; continue; }
      started ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
      started = true;
    }
    ctx.globalAlpha = Math.min(1, depthA * (0.42 + 0.9 * rip + 0.4 * surge));
    ctx.strokeStyle = rip > 0.3 ? '#E2D6FF' : '#9877FF';
    ctx.lineWidth = clamp(1100 / z * 1.6, 0.6, 3.2);
    ctx.stroke();
  }
  // a few long beams along z (the holographic grid's spine)
  for (let x = -2400; x <= 2400; x += 400) {
    ctx.beginPath();
    let started = false;
    for (let z = 120; z < ROWS * DZ; z += 150) {
      const p = P(cam, x, terrainY(x, z + camZ, t, camZ, surge), camZ + z);
      if (!p) continue;
      started ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y);
      started = true;
    }
    ctx.globalAlpha = 0.22; ctx.strokeStyle = '#8E6BFF'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  // holograms: rings -> icosahedron -> lens
  const hc = [CX, 850];
  const holos = [[0, 16.0, 20.6], [1, 20.6, 24.6], [2, 24.6, 29.2]];
  for (const [kind, a0, a1] of holos) {
    const kin = sp(t, a0 + (kind === 0 ? 0.2 : 0), { stiffness: 90, damping: 14 });
    const kout = E.inCubic(prog(t, a1 - 0.3, a1 + 0.3));
    if (kin <= 0 || kout >= 1) continue;
    const R = 300 * (0.55 + 0.45 * kin) * (1 + kout * 0.9);
    hologram(ctx, t, kind, hc[0], hc[1], R, clamp(kin) * (1 - kout) * (0.8 + 0.2 * Math.sin(t * 9) * Math.sin(t * 3.3)));
  }
  // the terrain folds into one bright line at the bottom: the light wave of chapter 4
  const fold = E.inCubic(prog(t, 28.4, 29.0));
  if (fold > 0) {
    ctx.fillStyle = `rgba(5,3,8,${fold * 0.9})`;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    spr(ctx, SPR.v, CX, lerp(horizonY, H - 120, fold), 1400, fold, 160);
    spr(ctx, SPR.w, CX, lerp(horizonY, H - 120, fold), 1200, fold * 0.7, 18);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  for (let i = 2; i <= 4; i++) drawPhrase(ctx, t, TXT[i]);
}

// ================================================================== S4 OUR MISSION (29-42): the light wave
const BOKEH = Array.from({ length: 80 }, (_, i) => {
  const r = mulberry32(3100 + i * 53);
  return { x: r() * W, off: r(), v: 70 + r() * 160, s: 14 + r() * r() * 70, ph: r() * TAU, c: r() };
});
function wave(ctx, y, a, thick) {
  ctx.globalCompositeOperation = 'lighter';
  spr(ctx, SPR.d, CX, y, 1500, a, 340 * thick);
  spr(ctx, SPR.v, CX, y, 1300, a, 120 * thick);
  spr(ctx, SPR.l, CX, y, 1100, a * 0.9, 34 * thick);
  spr(ctx, SPR.w, CX, y, 900, a * 0.8, 8 * thick);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}
function s4(ctx, t) {
  const w0 = E.outCubic(prog(t, 29.0, 30.8));   // launches on the hit, settles at the top
  const front = lerp(H - 120, -260, w0);
  const conv = E.inOutCubic(prog(t, 39.4, 41.6));
  const breath = sstep(41.55, 41.85, t);
  // the lit world behind the front: violet haze rising from below
  ctx.save();
  ctx.beginPath(); ctx.rect(0, front, W, H - front); ctx.clip();
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0A0418'); g.addColorStop(0.55, '#1A0A3A'); g.addColorStop(1, '#3A1878');
  ctx.globalAlpha = 1 - breath * 0.85;
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
  ctx.globalAlpha = 1;
  // god rays: five soft columns; they converge to one beam before the reveal
  ctx.globalCompositeOperation = 'lighter';
  const rays = [-380, -190, 0, 190, 380];
  rays.forEach((dx, i) => {
    const x = CX + dx * (1 - conv) + Math.sin(t * 0.4 + i * 1.7) * 40 * (1 - conv);
    const a = w0 * (0.22 + 0.06 * Math.sin(t * 0.9 + i)) * (1 + conv * 1.2) * (1 - breath * 0.9);
    spr(ctx, SPR.v, x, H * 0.62, 150 + 40 * Math.sin(i), a, 1500);
  });
  // rising lights (hope): accelerate into the reveal
  const lift = (t - 29) + 3.2 * E.inCubic(prog(t, 38.5, 41.7)) * 2.2;
  for (const b of BOKEH) {
    const y = H + 160 - ((lift * b.v + b.off * (H + 320)) % (H + 320));
    if (y > front + 60) continue;
    const x = b.x + Math.sin(t * 0.5 + b.ph) * 50;
    const tw = 0.7 + 0.3 * Math.sin(t * 1.7 + b.ph);
    spr(ctx, b.c < 0.6 ? SPR.l : SPR.v, x, y, b.s, w0 * 0.42 * tw * (1 - breath * 0.9));
  }
  // the central beam (the A's light, gathering)
  if (conv > 0) {
    spr(ctx, SPR.l, CX, CY, 40 + 140 * conv, conv * 0.9, 1700);
    spr(ctx, SPR.w, CX, CY, 6 + 18 * conv, conv, 1500);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  // the first wave, then a thinner one on every line
  if (w0 < 1) wave(ctx, front, 1, 1.4);
  for (const tw of [30.0, 34.0, 38.0]) {
    const p = E.inOutCubic(prog(t, tw - 0.1, tw + 1.5));
    if (p > 0 && p < 1) wave(ctx, lerp(H + 60, -200, p), 0.55, 0.8);
  }
  const shine = (t0) => ({ line: 1, p: prog(t, t0, t0 + 0.9) });
  drawPhrase(ctx, t, TXT[5], { keyShine: shine(TXT[5].words[4].t0 + 0.45) });
  drawPhrase(ctx, t, TXT[6], { keyShine: shine(TXT[6].words[3].t0 + 0.55) });
  drawPhrase(ctx, t, TXT[7], { keyShine: shine(TXT[7].words[4].t0 + 0.4) });
}

// ================================================================== S5 THE REVEAL (42-53)
const ORBIT = Array.from({ length: 220 }, (_, i) => {
  const r = mulberry32(4200 + i * 71);
  return { a: r() * TAU, w: 0.35 + r() * 0.5, R: 470 + r() * 200, y: (r() - 0.5) * 90, s: 0.5 + r() * 1.5, c: r() };
});
const HITS5 = [42, 44, 46, 48, 50, 52];
function orbit(ctx, t, cx, cy, front) {
  const born = E.outCubic(prog(t, 42.25, 43.4));
  const col = E.inCubic(prog(t, 52.3, 53.0));
  ctx.globalCompositeOperation = 'lighter';
  for (const o of ORBIT) {
    const a = o.a + t * o.w * (1 + col * 4);
    const R = o.R * born * (1 - col * 0.97);
    const x = Math.cos(a) * R, z = Math.sin(a) * R, y = o.y + Math.sin(a) * R * 0.22;
    if ((z >= 0) !== front) continue;
    const k = 1400 / (1400 - z);
    const px = cx + x * k, py = cy + y * k;
    const al = (front ? 0.95 : 0.4) * born;
    spr(ctx, o.c < 0.5 ? SPR.l : o.c < 0.85 ? SPR.v : SPR.w, px, py, o.s * 14 * k, al);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}
function s5(ctx, t) {
  const zoom = logz(1, 1.1, E.inOutSine(prog(t, 42, 53)));
  const cx = CX, cy = 850;
  const width = 860 * zoom;
  const cam = { x: 0, y: 0, z: (t - 42) * 90, f: 1100 };
  dust(ctx, t, cam, { alpha: 0.4, focus: 2000 });
  const hit = HITS5.reduce((m, h) => Math.max(m, decay(t, h, 0.45)), 0);
  ctx.globalCompositeOperation = 'lighter';
  spr(ctx, SPR.d, cx, cy + 60, 1000 * zoom, 0.42 + 0.15 * hit, 560 * zoom);
  spr(ctx, SPR.v, cx, cy + 90, 700 * zoom, 0.1 + 0.16 * hit, 200 * zoom);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  orbit(ctx, t, cx, cy, false);
  const theta = 0.85 * (1 - sp(t, 41.95, { stiffness: 42, damping: 12 }));
  const scan = E.outCubic(prog(t, 41.92, 42.9));
  const x0 = cx - width / 2 - 60, x1 = cx + width / 2 + 60;
  const scanX = lerp(x0, x1, scan);
  // the light crosses the logo as the key word lands (GLAUBEN. 46.32 / BAUEN. 50.22, the spoken onsets)
  const shine = t >= 46.32 && t < 47.22 ? prog(t, 46.32, 47.22) : t >= 50.22 && t < 51.12 ? prog(t, 50.22, 51.12) : null;
  const pieces = drawLogo(ctx, cx, cy, width, { theta, reveal: scan < 1 ? scanX : null, glow: 0.3 + 0.25 * hit + 0.5 * decay(t, 42, 0.5), aglow: 0.45 + 0.7 * hit, rim: 0.7 + 0.3 * hit, shine: theta < 0.02 ? shine : null });
  // the scan bar
  if (scan > 0 && scan < 1) {
    ctx.globalCompositeOperation = 'lighter';
    spr(ctx, SPR.l, scanX, cy, 70, 1, 380);
    spr(ctx, SPR.w, scanX, cy, 12, 1, 300);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  // the A keeps the light point from frame 0
  const [ax, ay] = aCenter(pieces);
  ctx.globalCompositeOperation = 'lighter';
  spr(ctx, SPR.v, ax, ay - 40 * zoom, 160 * zoom, (0.25 + 0.5 * hit) * clamp(scan * 2 - 0.6));
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  // lens streaks on the hits between the shines (44, 48, 52): the light keeps arriving
  ctx.globalCompositeOperation = 'lighter';
  for (const h of [44, 48, 52]) {
    const k = decay(t, h, 0.5);
    if (k < 0.01) continue;
    const grow = E.outCubic(prog(t, h, h + 0.35));
    spr(ctx, SPR.v, ax, ay - 10, 760 * (0.4 + 0.6 * grow), 0.7 * k, 46);
    spr(ctx, SPR.l, ax, ay - 10, 1100 * (0.4 + 0.6 * grow), k, 12);
    spr(ctx, SPR.w, ax, ay - 10, 900 * (0.4 + 0.6 * grow), 0.9 * k, 4);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  orbit(ctx, t, cx, cy, true);
  drawPhrase(ctx, t, TXT[8]);
  drawPhrase(ctx, t, TXT[9]);
  // the reveal flash (1 of 2)
  const fl = 0.78 * decay(t, 42.0, 0.09);
  if (fl > 0.01) { ctx.fillStyle = `rgba(226,212,255,${(0.95 * fl).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  // collapse into the final frame
  const col = E.inCubic(prog(t, 52.55, 53.0));
  if (col > 0) { ctx.globalCompositeOperation = 'lighter'; spr(ctx, SPR.l, ax, ay, 900 * col, col * 0.6); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; }
}

// ================================================================== S6 THE FINAL (53-60)
function s6(ctx, t) {
  const zoom = logz(1, 1.035, E.inOutSine(prog(t, 53, 60)));
  const k53 = sp(t, 53.0, { stiffness: 38, damping: 11 });
  const cx = CX, cy = lerp(850, 795, k53), width = lerp(946, 820, k53) * zoom;
  const pulse = decay(t, 58.6, 0.45);
  const settle = decay(t, 53.0, 0.4);
  ctx.globalCompositeOperation = 'lighter';
  spr(ctx, SPR.d, cx, cy + 60, 900, 0.28 + 0.4 * pulse, 480);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  const shine = t >= 53.9 && t < 54.8 ? prog(t, 53.9, 54.8) : null;
  const pieces = drawLogo(ctx, cx, cy, width, { glow: 0.28 + 0.4 * settle + 0.8 * pulse, aglow: 0.42 + 1.0 * pulse, rim: 0.75 + 0.25 * pulse, shine });
  const [ax, ay] = aCenter(pieces);
  // the final light pulse: a ring from the A, a violet bloom (flash 2 of 2)
  if (t >= 58.6) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#9C6BFF';
    for (const [lag, wmul] of [[0, 1], [0.12, 0.5]]) {
      const pp = E.outCubic(prog(t, 58.6 + lag, 60.0 + lag));
      if (pp <= 0) continue;
      ctx.globalAlpha = (1 - pp) * 0.9;
      ctx.lineWidth = (36 * (1 - pp) + 3) * wmul;
      ctx.shadowColor = '#7A3CFF'; ctx.shadowBlur = 40;
      ctx.beginPath(); ctx.arc(ax, ay, 30 + pp * 2100, 0, TAU); ctx.stroke();
    }
    ctx.shadowBlur = 0;
    spr(ctx, SPR.v, ax, ay, 1800, pulse * 0.75);
    spr(ctx, SPR.l, ax, ay, 420, pulse);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }
  drawPhrase(ctx, t, TXT[11], { glow: 1 + pulse });
  drawPhrase(ctx, t, TXT[12], { glow: 1 + pulse });
  // first frame of the chapter: the collapse's afterglow
  ctx.globalCompositeOperation = 'lighter';
  spr(ctx, SPR.l, ax, ay, 900, 0.6 * settle);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ post: bloom, grain, vignette (once per frame)
let BLOOM = null, BCTX = null, GRAIN = [], VIG = null;
function buildPost() {
  BLOOM = document.createElement('canvas');
  BLOOM.width = W / 4; BLOOM.height = H / 4;
  BCTX = BLOOM.getContext('2d');
  for (let k = 0; k < 4; k++) {
    const c = document.createElement('canvas');
    c.width = W / 2; c.height = H / 2;
    const g = c.getContext('2d');
    const im = g.createImageData(c.width, c.height);
    const r = mulberry32(123 + k * 999);
    for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (r() + r() + r() - 1.5) * 90; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0);
    GRAIN.push(c);
  }
  VIG = document.createElement('canvas');
  VIG.width = W; VIG.height = H;
  const v = VIG.getContext('2d');
  const gr = v.createRadialGradient(CX, CY, H * 0.28, CX, CY, H * 0.62);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.55)');
  v.fillStyle = gr; v.fillRect(0, 0, W, H);
}
function post(ctx, u, t) {
  BCTX.globalCompositeOperation = 'source-over';
  BCTX.filter = 'blur(7px)';
  BCTX.drawImage(ctx.canvas, 0, 0, W, H, 0, 0, W / 4, H / 4);
  BCTX.filter = 'none';
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.55;
  ctx.drawImage(BLOOM, 0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.drawImage(VIG, 0, 0);
  ctx.globalCompositeOperation = 'overlay';
  ctx.globalAlpha = 0.09;
  ctx.drawImage(GRAIN[Math.floor(t * 30) % 4], 0, 0, W, H);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ hits (beats: u = 2 t) and the film
const T = (s) => s * 2;
const HITS = [
  [T(0), 'light point ignites', null],
  [T(1.0), 'VO: Es war eine Weile still', null],
  [T(6.75), 'rush into the light', 'whoosh', { len: 0.9, from: 300, to: 2600, gain: 0.16 }],
  [T(7.0), 'inside: the lattice', null],
  [T(8.0), 'VO: Aber wir haben nie aufgehört', null],
  [T(15.75), 'rush to the terrain', 'whoosh', { len: 0.7, from: 400, to: 3200, gain: 0.15 }],
  [T(16.0), 'holographic terrain', null],
  [T(17.0), 'NEUE IDEEN', null],
  [T(20.75), 'whip: icosahedron', 'whoosh', { len: 0.45, from: 2600, to: 700, pan: 0.3, gain: 0.12 }],
  [T(24.75), 'whip: lens', 'whoosh', { len: 0.45, from: 700, to: 2600, pan: -0.3, gain: 0.12 }],
  [T(29.0), 'light wave', 'whoosh', { len: 1.2, from: 200, to: 1800, gain: 0.12 }],
  [T(30.0), 'NEUANFANG', null],
  [T(34.0), 'UNTERSTÜTZUNG', null],
  [T(38.0), 'CHANCE', null],
  [T(42.0), 'REVEAL', null],
  [T(46.32), 'GLAUBEN: logo shine', null],
  [T(50.22), 'BAUEN: logo shine', null],
  [T(53.0), 'final frame', null],
  [T(53.9), 'VO: Freiraum (shine)', null],
  [T(58.6), 'final pulse', null],
];

M.film({
  fonts: [font(100, 600, DISPLAY), font(60, 300, UI)],
  images: { logo: 'assets/logo/logo_knockout.png', logoA: 'assets/logo/logo_violet_a.png' },
  hits: HITS,
  samples: (t) => ((t > 6.3 && t < 7.2) || (t > 15.2 && t < 16.3) || (t > 28.3 && t < 30.6) || (t > 41.9 && t < 43.2) || (t > 52.4 && t < 53.3) ? 10 : 6),
  async init(ctx, IMG) {
    VO = await fetch('vo.json').then((r) => r.json());
    const meta = await fetch('assets/logo/logo.json').then((r) => r.json());
    SPR.w = glowSprite('245,240,255');
    SPR.l = glowSprite('190,160,255');
    SPR.v = glowSprite('128,64,255');
    SPR.d = glowSprite('83,10,198', 256, 0.05);
    buildText(ctx);
    buildLogo(IMG, meta);
    buildPost();
  },
  post,
  draw(ctx, u, t) {
    ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none'; ctx.shadowBlur = 0;
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);
    if (t < 7) s1(ctx, t);
    else if (t < 16) s2(ctx, t);
    else if (t < 29) s3(ctx, t);
    else if (t < 42) s4(ctx, t);
    else if (t < 53) s5(ctx, t);
    else s6(ctx, t);
  },
});
