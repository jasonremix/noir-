// We Are Young (ZAEVEN Remix) – Uptempo · TikTok preview, 9:16. Pure function of time: window.seek(t)
// paints frame t. Timing in beats u on the remix grid (200 BPM, 1 u = 0.3 s); u 0 = remix bar 80.
// Plan: docs/shotlist.md · look: docs/style_guide.md. No lyrics on screen, only title and credits.
import * as M from './lib/motion.js';

const { W, H, E, prog, lerp, clamp, springU, SPRING, font, layout, fill, mulberry32, hash01, noise1, mix, fitSize, zoomAbout, TAU } = M;

const C = { bg: '#050505', white: '#F2F2EE', grey: '#2E2E2E', dim: '#9A9A94', accent: '#FF5A1F' };
const DISPLAY = 'Display', UI = 'UI';
const LX = 72, RX = W - 150, CW = RX - LX, SCX = (LX + RX) / 2, CX = W / 2;
const HZ = 1300;                                  // the stage horizon

// ---------------------------------------------------------------- the score, as the picture sees it
// remix bars 80.. -> u = (bar - 80) * 4. Mirrors KICK_PLAN in we-are-young-uptempo/render.py.
const KICKS = [], SCREECH = [94, 158, 190], SNARES = [];
(function buildScore() {
  const pat = (r) => (r % 16 === 15 ? [0, 1, 2, 2.5, 3, 3.25, 3.5, 3.75] : r % 8 === 7 ? [0, 1, 2, 3, 3.5] : [0, 1, 2, 3]);
  const push = (r, beats) => beats.forEach((b) => KICKS.push((r - 80) * 4 + b));
  for (let r = 80; r < 92; r++) push(r, pat(r));
  push(92, [0, 1, 2, 3]);
  push(93, [0, 1, 2, 3, 4, 5, 6, 7].map((i) => i * 0.5));
  push(94, [...Array(16).keys()].map((i) => i * 0.25));
  push(95, [...Array(8).keys()].map((i) => i * 0.25));
  for (let r = 96; r < 128; r++) {
    let b = r === 127 ? [0, 1, 2, 2.5, 3] : pat(r);
    if ([103, 119, 127].includes(r)) b = b.filter((x) => x < 2);
    push(r, b);
  }
  for (let r = 128; r < 131; r++) push(r, [0, 1, 2, 3]);
  push(132, [0]);
  KICKS.sort((a, b) => a - b);
  // the snare roll of build 2 (render.py snare_roll): 104 hits, the counter steps on each
  for (const [r, step] of [[88, 1], [89, 1], [90, 0.5], [91, 0.5], [92, 0.25], [93, 0.25], [94, 0.125], [95, 0.125]]) {
    for (let b = 0; b < 4 - 1e-9; b += step) { const u = (r - 80) * 4 + b; if (u < 62 - 1e-6) SNARES.push(u); }
  }
})();
function lastBefore(arr, u) {           // largest element <= u (binary search), or -Infinity
  let lo = 0, hi = arr.length - 1, res = -Infinity;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m] <= u + 1e-9) { res = arr[m]; lo = m + 1; } else hi = m - 1; }
  return res;
}
const kickAge = (u) => u - lastBefore(KICKS, u);
const kickPulse = (u, k = 7) => Math.exp(-kickAge(u) * k);
function counterAt(u) {
  if (u < SNARES[0]) return 92;
  let i = 0; while (i + 1 < SNARES.length && SNARES[i + 1] <= u + 1e-9) i++;
  return Math.round(92 + (108 * (i + 1)) / SNARES.length);
}

// Every accent, for the sync check and render.mjs --hits. The music already carries every sound
// (it is the remix master), so no SFX are added: sfx = null.
const HITS = [
  [0, 'title WE', null], [2, 'ARE', null], [4, 'YOUNG', null], [8, 'ZAEVEN REMIX lockup', null],
  [16, 'subtitle', null], [32, 'counter 92', null], [62, '200 BPM gap', null], [64, 'DROP flash', null],
  [80, 'cut -> ARE', null], [96, 'cut -> YOUNG', null], [112, 'laser Z', null], [128, 'tunnel', null],
  [158, 'screech cut', null], [160, 'accent lasers x2', null], [190, 'screech cut', null],
  [205, 'tape stop', null], [208, 'end card', null],
];

// ---------------------------------------------------------------- the logo (traced vector, from zaeven-tour-teaser)
let LOGO = null;
async function loadLogo() {
  const j = await fetch('assets/logo/logo.json').then((r) => r.json());
  const letters = {};
  for (const l of j.letters) {
    const pts = l.parts.flat();
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    letters[l.name] = {
      polys: l.parts,
      paths: l.parts.map((poly) => { const p = new Path2D(); poly.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); return p; }),
      x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys),
    };
  }
  // direction of the Z diagonal (the signature cut runs at exactly this angle)
  const z = letters.Z.polys[0];
  let best = null;
  z.forEach((p, i) => { const q = z[(i + 1) % z.length]; const dx = q[0] - p[0], dy = q[1] - p[1]; if (Math.abs(dy) > 0.3 * Math.abs(dx) && (!best || Math.hypot(dx, dy) > best.len)) best = { dx, dy, len: Math.hypot(dx, dy) }; });
  LOGO = { width: j.width, letters, order: ['Z', 'A', 'E1', 'V', 'E2', 'N'], zang: Math.atan2(best.dy, best.dx) };
}
function logoWord(ctx, x, y, cap, color, reveal = null) {
  ctx.save(); ctx.translate(x, y); ctx.scale(cap, cap);
  LOGO.order.forEach((n, i) => {
    const L = LOGO.letters[n];
    const r = reveal ? reveal(i) : 1;
    if (r <= 0) return;
    ctx.save();
    if (r < 1) { ctx.beginPath(); ctx.rect(L.x0 - 0.1, L.y1 + 0.1 - (L.y1 - L.y0 + 0.2) * r, L.x1 - L.x0 + 0.2, (L.y1 - L.y0 + 0.2) * r); ctx.clip(); }
    ctx.fillStyle = color; for (const p of L.paths) ctx.fill(p);
    ctx.restore();
  });
  ctx.restore();
}

// ---------------------------------------------------------------- light
// A laser: hard core + narrow halation, additive. ang 0 = straight up, positive = to the right.
function beam(ctx, x, y, ang, len, color, alpha = 1, width = 3) {
  if (alpha <= 0.01) return;
  const ex = x + Math.sin(ang) * len, ey = y - Math.cos(ang) * len;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = color; ctx.lineCap = 'round';
  ctx.globalAlpha = 0.10 * alpha; ctx.lineWidth = width * 7;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.globalAlpha = 0.22 * alpha; ctx.lineWidth = width * 2.6; ctx.stroke();
  ctx.globalAlpha = alpha; ctx.lineWidth = width; ctx.stroke();
  ctx.restore();
}
// A soft spotlight cone from the stage.
function cone(ctx, x, y, ang, len, spread, color, alpha) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(x, y); ctx.rotate(ang);
  const g = ctx.createLinearGradient(0, 0, 0, -len);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = alpha; ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-Math.tan(spread) * len, -len); ctx.lineTo(Math.tan(spread) * len, -len); ctx.lineTo(6, 0); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function haze(ctx, strength, warm) {
  const g = ctx.createRadialGradient(CX, HZ, 10, CX, HZ, 1150);
  const a = strength;
  g.addColorStop(0, `rgba(${Math.round(lerp(242, 255, warm))},${Math.round(lerp(242, 120, warm))},${Math.round(lerp(238, 70, warm))},${a})`);
  g.addColorStop(0.45, `rgba(${Math.round(lerp(120, 160, warm))},${Math.round(lerp(120, 50, warm))},${Math.round(lerp(118, 20, warm))},${a * 0.35})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

// ---------------------------------------------------------------- the crowd (seeded silhouettes)
const CROWD = (() => {
  const r = mulberry32(2027), out = [];
  for (let row = 0; row < 3; row++) {
    const n = [15, 12, 9][row], s = [0.62, 0.82, 1.08][row], base = [HZ + 120, HZ + 300, HZ + 520][row];
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.15 + r() * 0.7) / n) * (W + 160) - 80;
      const arms = r() < [0.45, 0.4, 0.35][row] ? (r() < 0.5 ? 1 : 2) : 0;
      out.push({ x, base: base + (r() - 0.5) * 40, s: s * (0.88 + r() * 0.24), arms, a1: -0.25 - r() * 0.45, a2: 0.25 + r() * 0.45,
        lag: r() * 0.18, amp: 0.6 + r() * 0.6, side: r() < 0.5 ? -1 : 1, row });
    }
  }
  return out.sort((a, b) => a.row - b.row);
})();
function crowd(ctx, u, hop, rim = 0) {
  ctx.save();
  for (const p of CROWD) {
    const age = u - p.lag - lastBefore(KICKS, u - p.lag);
    const h = hop * p.amp * Math.sin(Math.PI * clamp(age / 0.85)) * 26 * p.s;
    const y = p.base - h, hr = 30 * p.s;
    ctx.fillStyle = C.bg; ctx.strokeStyle = C.bg;
    // shoulders + body (a rounded block running off the bottom)
    ctx.beginPath(); ctx.roundRect(p.x - 62 * p.s, y + hr * 1.6, 124 * p.s, H, 40 * p.s); ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, y, hr, 0, TAU); ctx.fill();
    ctx.lineCap = 'round'; ctx.lineWidth = 17 * p.s;
    const arm = (side, a) => {
      const sx = p.x + side * 46 * p.s, sy = y + hr * 2.0;
      const sway = 0.12 * noise1(u * 0.5 + p.x, 4) + (hop > 0.5 ? -0.25 * Math.exp(-age * 4) * side : 0);
      const ang = a + sway;
      const ex = sx + Math.sin(ang) * 150 * p.s, ey = sy - Math.cos(ang) * 150 * p.s;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.beginPath(); ctx.arc(ex, ey, 11 * p.s, 0, TAU); ctx.fill();
    };
    if (p.arms >= 1) arm(p.side, p.side < 0 ? p.a1 : p.a2);
    if (p.arms === 2) arm(-p.side, -p.side < 0 ? p.a1 : p.a2);
    if (rim > 0) {                              // back-light rim on the heads
      ctx.save(); ctx.globalAlpha = rim * (0.35 + 0.4 * p.row / 2); ctx.strokeStyle = C.white; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, y, hr + 1, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.restore();
    }
  }
  ctx.restore();
}
function horizon(ctx, alpha = 1, x0 = 0, x1 = W, color = C.white) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fillRect(x0, HZ - 1.5, x1 - x0, 3); ctx.restore();
}

// ---------------------------------------------------------------- type helpers
const TITLE = ['WE', 'ARE', 'YOUNG'];
let SZ = null;                                   // sizes measured once fonts are in
function sizes(ctx) {
  if (SZ) return SZ;
  const t = fitSize(ctx, 'YOUNG', 900, DISPLAY, CW, 330);
  SZ = { title: t, lead: t * 0.86, count: fitSize(ctx, '200', 200, DISPLAY, CW * 0.96, 520), end: fitSize(ctx, 'WE ARE YOUNG', 900, DISPLAY, CW, 220) };
  return SZ;
}
// one line of type rising per glyph from behind its baseline
function riseLine(ctx, str, x, base, size, weight, family, color, u, u0, track = 0, stagger = 0.04, cfg = SPRING.snappy) {
  const f = font(size, weight, family), L = layout(ctx, str, f, track);
  ctx.save(); ctx.beginPath(); ctx.rect(-W, -H, 3 * W, base + size * 0.24 + H); ctx.clip();
  ctx.font = f; ctx.fillStyle = color; ctx.textAlign = 'center';
  L.glyphs.forEach((g, j) => {
    const k = springU(u, u0 + j * stagger, cfg);
    if (k <= 0) return;
    ctx.fillText(g.ch, x + g.cx, base + (1 - k) * size * 1.05);
  });
  ctx.restore();
  return L;
}

// ---------------------------------------------------------------- S1 title + S2 counter (u 0..64)
function sceneBuild(ctx, u) {
  const sz = sizes(ctx);
  fill(ctx, C.bg);
  const zoom = u < 24 ? 1 : 1.045 ** E.inOutSine(prog(u, 24, 34));
  ctx.save();
  zoomAbout(ctx, zoom * (1 + 0.01 * kickPulse(u)), CX, 820);
  // stage light: haze + two swinging cones, then (from u32) more and more beams
  const build = prog(u, 32, 62);
  haze(ctx, 0.16 + 0.2 * build + 0.05 * kickPulse(u), 0.15 * build);
  const sw = 0.28 * Math.sin(u * 0.19);
  cone(ctx, LX + CW * 0.18, HZ, -0.32 + sw, 1500, 0.06, 'rgba(242,242,238,0.55)', 0.22 * (1 - build));
  cone(ctx, LX + CW * 0.82, HZ, 0.32 - sw, 1500, 0.06, 'rgba(242,242,238,0.55)', 0.22 * (1 - build));
  if (u >= 30) {
    const n = Math.round(lerp(2, 12, E.inQuad(build)));
    const strobe = u >= 52 && u < 62 ? (((u * 2) % 1) < 0.5 ? 1 : 0.15) : 1;
    const conv = E.inOutSine(build);
    const fadeIn = prog(u, 30, 33);
    for (let i = 0; i < n; i++) {
      const fx = n === 1 ? 0.5 : i / (n - 1);
      const x = LX + CW * fx;
      const spread = lerp(0.55, 0.08, conv) * (fx - 0.5) * 2;
      const wob = 0.05 * Math.sin(u * 0.9 + i * 1.7) * (1 - conv);
      beam(ctx, x, HZ, spread + wob, 2200, C.white, 0.7 * fadeIn * strobe * (u < 62 ? 1 : 0), 2.4);
    }
  }
  // title (S1), slides up out along its axis at u 30..34
  const titleBase = 250 + sz.title * 0.74;
  const out = E.inCubic(prog(u, 28.5, 30.8));
  if (out < 1) {
    TITLE.forEach((w, i) => {
      const u0 = [-0.45, 2, 4][i] - 0.12;
      const lo = E.inCubic(prog(u, 28.5 + i * 0.25, 30.3 + i * 0.25));
      ctx.save(); ctx.translate(0, -lo * (titleBase + i * sz.lead + 200));
      riseLine(ctx, w, LX - 4, titleBase + i * sz.lead, sz.title, 900, DISPLAY, C.white, u, u0, -0.02 * sz.title, 0.045);
      ctx.restore();
    });
    // ZAEVEN REMIX lockup (u8) and the version line (u16)
    const ly = titleBase + 2 * sz.lead + 120;
    const cap = 44, lw = LOGO.width * cap;
    const kL = springU(u, 8, SPRING.snappy);
    if (kL > 0) {
      ctx.save(); ctx.translate(-out * 1400, 0);
      ctx.beginPath(); ctx.rect(LX - 10, ly - cap - 20, CW + 20, cap + 40); ctx.clip();
      logoWord(ctx, lerp(-lw - 40, LX, kL), ly - cap, cap, C.white);
      const rk = springU(u, 8.5, SPRING.snappy);
      ctx.font = font(40, 500, UI); ctx.letterSpacing = '12px'; ctx.fillStyle = C.white; ctx.textAlign = 'left';
      ctx.fillText('REMIX', LX + lw + 26 + (1 - rk) * 320, ly - 1);
      ctx.letterSpacing = '0px';
      ctx.restore();
    }
    if (u >= 15.5) {
      ctx.save(); ctx.translate(out * 1400, 0);
      riseLine(ctx, 'UPTEMPO FESTIVAL VERSION', LX, ly + 82, 34, 500, UI, C.dim, u, 16, 9, 0.02);
      ctx.restore();
    }
  }
  // S2: the counter 92 -> 200 (u 32..64)
  if (u >= 30.4) {
    const val = counterAt(u);
    const gap = u >= 62;
    const f = font(sz.count, 200, DISPLAY);
    const base = 520 + sz.count * 0.72;
    const zc = u < 52 ? 1 : 1.22 ** E.inQuad(prog(u, 52, 62));
    ctx.save();
    zoomAbout(ctx, zc, SCX, base - sz.count * 0.36);
    const k = springU(u, 30.6, SPRING.snappy);
    ctx.beginPath(); ctx.rect(0, 0, W, base + 20); ctx.clip();
    ctx.font = f; ctx.textAlign = 'center'; ctx.letterSpacing = `${-0.02 * sz.count}px`;
    ctx.fillStyle = gap ? C.accent : C.white;
    // each step kicks the number up a hair (the snare)
    const sAge = u - lastBefore(SNARES, u);
    const bump = u < 62 && u >= SNARES[0] ? 8 * Math.exp(-sAge * 10) : 0;
    ctx.fillText(String(val), SCX, base + (1 - k) * sz.count * 1.05 - bump);
    ctx.letterSpacing = '0px';
    ctx.restore();
    ctx.save();
    zoomAbout(ctx, zc, SCX, base - sz.count * 0.36);
    const kb = springU(u, 31.2, SPRING.snappy);
    ctx.globalAlpha = kb; ctx.font = font(54, 500, UI); ctx.letterSpacing = '20px'; ctx.textAlign = 'center';
    ctx.fillStyle = gap ? C.accent : C.white; ctx.fillText('BPM', SCX + 10, base + 110 + (1 - kb) * 30);
    ctx.letterSpacing = '0px';
    ctx.restore();
  }
  ctx.restore();
  // horizon: a plain line, from u32 a progress line filling with the counter
  const pr = u < 32 ? 0 : (counterAt(u) - 92) / 108;
  const gapDim = u >= 62 ? 0.25 : 1;
  horizon(ctx, (u < 32 ? 0.55 : 0.22) * gapDim);
  if (pr > 0) horizon(ctx, gapDim, 0, W * pr, u >= 62 ? C.accent : C.white);
  crowd(ctx, u, u < 62 ? lerp(0.35, 0.8, build) : 0, 0.5 * gapDim);
}

// ---------------------------------------------------------------- S3 drop 2a: the stage ignites (u 64..128)
const EMIT = [0.04, 0.27, 0.5, 0.73, 0.96].map((f) => LX + CW * f);
// laser looks, one per bar; each returns the angle of beam j (0..nb-1) of emitter i for "step" s (beat count)
const LOOKS = [
  (i, j, nb, s) => ((j / (nb - 1)) - 0.5) * (s % 2 ? 1.05 : 0.6),                                  // fan, breathing per beat
  (i, j, nb, s) => (i < 2 ? 1 : i > 2 ? -1 : 0) * (0.22 + 0.1 * j) * (s % 2 ? 1 : 0.55),            // cross
  (i, j, nb, s) => 0.55 * Math.sin(s * 0.9) + (j - (nb - 1) / 2) * 0.05,                            // parallel sweep
  (i, j, nb, s) => Math.atan2(SCX - EMIT[i], HZ - 260) + (j - (nb - 1) / 2) * (s % 2 ? 0.12 : 0.04), // converge on a point
];
function laserRig(ctx, u, { look, color, alpha = 1, nb = 5, len = 2400, speed = 1 }) {
  const s = Math.floor(u * speed);
  const k = springU(u * speed, s, SPRING.snappy);           // each beat: a snap to the next pose
  for (let i = 0; i < EMIT.length; i++) {
    for (let j = 0; j < nb; j++) {
      const a = lerp(look(i, j, nb, s - 1), look(i, j, nb, s), k);
      beam(ctx, EMIT[i], HZ, a, len, color, alpha * (0.75 + 0.25 * kickPulse(u, 5)), 2.6);
    }
  }
}
const WORDS = [[64, 'WE'], [80, 'ARE'], [96, 'YOUNG']];
function cutWord(ctx, u, word, u0, u1, size) {
  // rises at u0, the Z-angle cut draws across at u1-1, halves slide apart along the cut and out by u1+0.6
  const f = font(size, 900, DISPLAY);
  const L = layout(ctx, word, f, -0.03 * size);
  const base = 760 + size * 0.36;
  const x0 = CX - L.width / 2;
  const cutP = E.outCubic(prog(u, u1 - 1, u1 - 0.7));
  const slide = E.inCubic(prog(u, u1 - 0.5, u1 + 0.6));
  const pulse = 1 + 0.015 * kickPulse(u);
  const ang = LOGO.zang, dx = Math.cos(ang), dy = Math.sin(ang);
  const cy = base - size * 0.36;
  const drawHalf = (side) => {
    ctx.save();
    // half-plane on one side of the line through (CX, cy) with direction (dx, dy)
    const nx = -dy * side, ny = dx * side;
    ctx.beginPath();
    const big = 4000;
    ctx.moveTo(CX - dx * big, cy - dy * big); ctx.lineTo(CX + dx * big, cy + dy * big);
    ctx.lineTo(CX + dx * big + nx * big, cy + dy * big + ny * big); ctx.lineTo(CX - dx * big + nx * big, cy - dy * big + ny * big);
    ctx.closePath(); ctx.clip();
    const d = slide * 1400 * side;
    ctx.translate(dx * d, dy * d);
    zoomAbout(ctx, pulse, CX, cy);
    ctx.beginPath(); ctx.rect(-W, -H, 3 * W, base + size * 0.25 + H); ctx.clip();
    ctx.font = f; ctx.textAlign = 'center'; ctx.lineJoin = 'miter';
    L.glyphs.forEach((g, j) => {
      const k = springU(u, u0 - 0.15 + j * 0.05, SPRING.snappy);
      if (k <= 0) return;
      const y = base + (1 - k) * size * 1.05;
      ctx.fillStyle = C.bg; ctx.fillText(g.ch, x0 + g.cx, y);
      ctx.strokeStyle = C.white; ctx.lineWidth = 7; ctx.strokeText(g.ch, x0 + g.cx, y);
    });
    ctx.restore();
  };
  drawHalf(1); drawHalf(-1);
  if (cutP > 0 && slide < 1) {                 // the cut line itself
    const len = 2600 * cutP;
    ctx.save(); ctx.globalAlpha = 1 - slide;
    beam(ctx, CX - dx * 1300, cy - dy * 1300, Math.atan2(dx, -dy), len, C.accent, 1, 5);
    ctx.restore();
  }
}
function laserZ(ctx, u, u0) {
  // the logo's Z, huge, drawn stroke by stroke as laser outlines; the whole word lands at u0+8
  const Z = LOGO.letters.Z, poly = Z.polys[0];
  const hgt = 620, s = hgt / (Z.y1 - Z.y0);
  const ox = CX - ((Z.x0 + Z.x1) / 2) * s, oy = 760 - ((Z.y0 + Z.y1) / 2) * s;
  const p = E.outCubic(prog(u, u0, u0 + 2));
  const fadeOut = 1 - E.inCubic(prog(u, u0 + 7, u0 + 8));
  const pulse = 1 + 0.02 * kickPulse(u);
  ctx.save();
  zoomAbout(ctx, pulse * (1 + 0.06 * prog(u, u0, u0 + 8)), CX, 760);
  const pts = poly.map(([x, y]) => [ox + x * s, oy + y * s]);
  let total = 0; const segs = [];
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push([a, b, l]); total += l; }
  let left = total * p;
  for (const [a, b, l] of segs) {
    if (left <= 0) break;
    const f = Math.min(1, left / l); left -= l;
    const ex = a[0] + (b[0] - a[0]) * f, ey = a[1] + (b[1] - a[1]) * f;
    beam(ctx, a[0], a[1], Math.atan2(ex - a[0], -(ey - a[1])), Math.hypot(ex - a[0], ey - a[1]), C.accent, fadeOut, 4.5);
  }
  ctx.restore();
  // the full logo lands across the column at u0+8
  const kw = springU(u, u0 + 8, SPRING.gentle);
  if (kw > 0) {
    const cap = CW / LOGO.width;
    ctx.save(); zoomAbout(ctx, 1 + 0.015 * kickPulse(u), CX, 760);
    logoWord(ctx, LX, 760 - cap / 2, cap, C.white, (i) => clamp(springU(u, u0 + 8 + i * 0.25, SPRING.snappy)));
    ctx.restore();
  }
}
function sceneDrop(ctx, u) {
  fill(ctx, C.bg);
  const bar = Math.floor((u - 64) / 4);
  ctx.save();
  if (bar % 4 === 0) M.shake(ctx, u, 64 + bar * 4, 16, 7, 0.18);
  haze(ctx, 0.32 + 0.12 * kickPulse(u), 0.55 + 0.3 * (bar % 2));
  const accentBar = bar % 4 === 3;
  laserRig(ctx, u, { look: LOOKS[bar % 4], color: accentBar ? C.accent : C.white, alpha: 0.9 });
  horizon(ctx, 0.8);
  if (u < 112) {
    for (const [w0, w] of WORDS) {
      const w1 = w0 + 16;
      if (u >= w0 - 0.5 && u < w1 + 0.8) {
        const size = Math.min(fitSize(ctx, w, 900, DISPLAY, W * (w.length > 3 ? 1.14 : 1.05), 760), 760);   // YOUNG bleeds off both edges
        cutWord(ctx, u, w, w0, w1, size);
      }
    }
  } else laserZ(ctx, u, 112);
  crowd(ctx, u, 1.0, 0.9);
  ctx.restore();
  // the one full flash: the drop
  const fl = Math.exp(-(u - 64) * 3.2);
  if (u < 66 && fl > 0.01) { ctx.save(); ctx.globalAlpha = 0.85 * fl; fill(ctx, C.white); ctx.restore(); }
}

// ---------------------------------------------------------------- S4 drop 2b: raw tunnel (u 128..192) + S5 power-down
function tunnelTime(u) {
  // the tape stop (u 205..208): picture time slows to a standstill with the music
  if (u <= 205) return u;
  const x = clamp((u - 205) / 3);
  return 205 + 3 * (x - x * x * x / 3) * 0.9;       // integral of (1 - x^2), scaled
}
function tunnel(ctx, u, ut) {
  const fast = ut >= 160 && ut < 192;
  const accent = fast;
  const vpShift = ut < 136 ? 0 : ut < 144 ? -1 : ut < 168 ? 0 : ut < 176 ? 1 : 0;
  const vx = CX + springU(ut, 136, SPRING.gentle) * 0 + 180 * (vpShift === -1 ? -springU(ut, 136, SPRING.gentle) + springU(ut, 144, SPRING.gentle) : vpShift === 1 ? springU(ut, 168, SPRING.gentle) - springU(ut, 176, SPRING.gentle) : 0);
  const vy = 820 + 30 * noise1(ut * 0.3, 11);
  const diamond = (ut >= 144 && ut < 152) || (ut >= 176 && ut < 184);
  const rot = diamond ? Math.PI / 4 * E.outCubic(prog(ut, ut >= 176 ? 176 : 144, (ut >= 176 ? 176 : 144) + 1)) : 0;
  // spawn a frame on every kick (every half beat from u160: the 1/16 hats)
  const spawns = [];
  for (let k = Math.floor(ut) - 6; k <= Math.floor(ut); k++) {
    if (k < 126) continue;
    spawns.push(k);
    if (k >= 160 && k < 192) spawns.push(k + 0.5);
  }
  const dark = 1 - prog(u, 200, 208) * 0.85;
  ctx.save();
  ctx.lineJoin = 'miter';
  for (const k0 of spawns) {
    const a = ut - k0;
    if (a < 0) continue;
    const s = 0.06 * 2.05 ** (a * (fast ? 1.35 : 1));
    if (s > 1.9) continue;
    const al = clamp(a / 0.4) * (1 - prog(s, 1.2, 1.9)) * dark;
    const w = W * s * 0.9, h = H * s * 0.9;
    ctx.save();
    ctx.translate(lerp(vx, CX, prog(s, 0, 1.4)), lerp(vy, H / 2, prog(s, 0, 1.4)));
    ctx.rotate(rot + (diamond ? 0 : 0.03 * Math.sin(k0 * 1.3)));
    ctx.globalCompositeOperation = 'lighter';
    const col = accent && Math.round(k0 * 2) % 2 === 0 ? C.accent : C.white;
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.12 * al; ctx.lineWidth = 3 + 26 * s; ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.globalAlpha = al; ctx.lineWidth = 2.5 + 9 * s; ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  // corner lasers into the vanishing point (they sag during the tape stop)
  const sag = E.inQuad(prog(u, 205, 208));
  for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
    const ang = Math.atan2(vx - cx, -(vy - cy)) + sag * (cy === 0 ? 0.9 : -0.6) * (cx === 0 ? 1 : -1);
    beam(ctx, cx, cy, ang, Math.hypot(vx - cx, vy - cy) * (1 - 0.4 * sag), accent ? C.accent : C.white, 0.8 * dark * (0.6 + 0.4 * kickPulse(u)), 2.6);
  }
  // the logo flies out of the vanishing point toward the camera (u152, u184), over two beats
  for (const f0 of [152, 184]) {
    const a = ut - f0;
    if (a < 0 || a > 2.4) continue;
    const cap = 14 * 3.2 ** (a * 1.6);
    const al = clamp(a / 0.25) * (1 - prog(a, 1.6, 2.4)) * dark;
    const wl = LOGO.width * cap;
    ctx.save(); ctx.globalAlpha = al;
    logoWord(ctx, lerp(vx, CX, prog(a, 0, 2)) - wl / 2, vy - cap / 2, cap, C.white);
    ctx.restore();
  }
  // radial lasers out of the vanishing point, turning a step per kick
  const st = Math.floor(ut), kk = springU(ut, st, SPRING.snappy);
  const nRay = fast ? 14 : 10;
  for (let i = 0; i < nRay; i++) {
    const a0 = (i / nRay) * TAU + 0.18 * (st - 1 + kk) * (i % 2 ? 1 : -1);
    beam(ctx, vx, vy, a0, 1500, accent && i % 2 ? C.accent : C.white, 0.32 * dark * (0.5 + 0.5 * kickPulse(u, 5)), 2);
  }
  ctx.restore();
}
function sceneRaw(ctx, u) {
  fill(ctx, C.bg);
  const ut = tunnelTime(u);
  const dark = 1 - prog(u, 200, 208) * 0.85;
  haze(ctx, (0.3 + 0.12 * kickPulse(u)) * dark, ut >= 160 && ut < 192 ? 0.85 : 0.5);
  // the screech cuts: the frame splits along the Z angle and slides apart
  let sc = null;
  for (const s of SCREECH) if (u >= s - 0.2 && u < s + 2) sc = s;
  const ang = LOGO.zang, dx = Math.cos(ang), dy = Math.sin(ang);
  const pulse = 1 + 0.015 * kickPulse(u);
  if (sc === null) {
    ctx.save(); zoomAbout(ctx, pulse, CX, 820); tunnel(ctx, u, ut); ctx.restore();
  } else {
    const open = E.outCubic(prog(u, sc, sc + 0.5)) * (1 - E.inOutCubic(prog(u, sc + 1.2, sc + 2)));
    for (const side of [1, -1]) {
      ctx.save();
      const nx = -dy * side, ny = dx * side, big = 4000;
      ctx.beginPath();
      ctx.moveTo(CX - dx * big, 820 - dy * big); ctx.lineTo(CX + dx * big, 820 + dy * big);
      ctx.lineTo(CX + dx * big + nx * big, 820 + dy * big + ny * big); ctx.lineTo(CX - dx * big + nx * big, 820 - dy * big + ny * big);
      ctx.closePath(); ctx.clip();
      ctx.translate(nx * 70 * open + dx * 120 * open * side, ny * 70 * open + dy * 120 * open * side);
      zoomAbout(ctx, pulse, CX, 820); tunnel(ctx, u, ut);
      ctx.restore();
    }
    const cp = E.outCubic(prog(u, sc - 0.2, sc + 0.1));
    ctx.save(); ctx.globalAlpha = 1 - prog(u, sc + 1, sc + 2);
    beam(ctx, CX - dx * 1400, 820 - dy * 1400, Math.atan2(dx, -dy), 2800 * cp, C.accent, 1, 5);
    ctx.restore();
  }
  crowd(ctx, u, u < 205 ? 1.0 * (1 - prog(u, 200, 205) * 0.7) : 0, 0.8 * dark);
  // credit line, top of the safe area (the crowd owns the bottom)
  const k = springU(u, 129, SPRING.snappy);
  if (k > 0 && u < 208) {
    ctx.save(); ctx.globalAlpha = dark;
    riseLine(ctx, 'ZAEVEN REMIX  ·  200 BPM', LX, 330, 36, 500, UI, C.white, u, 129, 10, 0.02);
    ctx.restore();
  }
}

// ---------------------------------------------------------------- S6 end card (u 208..)
function sceneEnd(ctx, u) {
  const sz = sizes(ctx);
  fill(ctx, C.bg);
  haze(ctx, 0.2 * (0.6 + 0.4 * Math.exp(-(u - 208) * 1.5)), 0.5);
  ctx.save();
  zoomAbout(ctx, 1 + 0.02 * Math.exp(-(u - 208) * 5), CX, 700);
  const cap = CW / LOGO.width;
  const top = 430;
  logoWord(ctx, LX, top, cap, C.white, (i) => clamp(0.35 + 0.65 * E.outCubic(prog(u, 208 + i * 0.12, 208.5 + i * 0.12))));
  const b1 = top + cap + 70 + sz.end * 0.73;
  riseLine(ctx, 'WE ARE YOUNG', LX - 2, b1, sz.end, 900, DISPLAY, C.white, u, 209.5, -0.02 * sz.end, 0.035);
  riseLine(ctx, 'ZAEVEN REMIX', LX, b1 + 92, 44, 500, UI, C.white, u, 211, 13, 0.025);
  // the version line, one accent word
  const f = font(34, 500, UI);
  const kv = springU(u, 212, SPRING.snappy);
  if (kv > 0) {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, b1 + 170); ctx.clip();
    ctx.font = f; ctx.letterSpacing = '10px'; ctx.textAlign = 'left';
    const y = b1 + 160 + (1 - kv) * 40;
    ctx.fillStyle = C.accent; ctx.fillText('UPTEMPO', LX, y);
    const w0 = ctx.measureText('UPTEMPO ').width;
    ctx.fillStyle = C.dim; ctx.fillText('FESTIVAL VERSION', LX + w0 + 6, y);
    ctx.letterSpacing = '0px'; ctx.restore();
  }
  ctx.restore();
  // the horizon draws through, the crowd stays lit
  const hp = E.outCubic(prog(u, 212.5, 214.5));
  horizon(ctx, 0.7, 0, W * hp);
  crowd(ctx, u, 0.25, 0.5);
}

// ---------------------------------------------------------------- post: grain + vignette
let GRAIN = null, VIG = null;
function initPost() {
  GRAIN = [...Array(6).keys()].map((n) => {
    const c = document.createElement('canvas'); c.width = 360; c.height = 640;
    const x = c.getContext('2d'); const img = x.createImageData(c.width, c.height); const r = mulberry32(900 + n);
    for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (r() - 0.5) * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
    x.putImageData(img, 0, 0); return c;
  });
  VIG = document.createElement('canvas'); VIG.width = W; VIG.height = H;
  const v = VIG.getContext('2d');
  const g = v.createRadialGradient(CX, H * 0.45, H * 0.28, CX, H * 0.5, H * 0.78);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
  v.fillStyle = g; v.fillRect(0, 0, W, H);
}

M.film({
  fonts: [font(100, 900, DISPLAY), font(100, 200, DISPLAY), font(100, 300, DISPLAY), font(40, 500, UI)],
  hits: HITS,
  samples: (t) => (t > 19.2 && t < 62.4 ? 5 : 3),
  async init() { await loadLogo(); initPost(); },
  draw(ctx, u) {
    if (u < 64) sceneBuild(ctx, u);
    else if (u < 128) sceneDrop(ctx, u);
    else if (u < 208) sceneRaw(ctx, u);
    else sceneEnd(ctx, u);
  },
  post(ctx, u, t) {
    ctx.drawImage(VIG, 0, 0);
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.07;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(GRAIN[Math.floor(t * 60) % 6], 0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  },
});
