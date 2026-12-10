// cracks.js: a cracked cover glass that heals into gold seams (kintsugi). Geometry is generated once
// from a seed; drawing is a pure function of two numbers: how far the crack has spread from the impact
// (0..1) and how far the gold has followed it (0..1). Both run outward from the impact along each path.
import { mulberry32, lerp } from './motion.js';

const TAU = Math.PI * 2;

function mk(pts, off, w) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, cum, off, len: cum[cum.length - 1], w };
}
function pointAt(p, d) {
  for (let i = 1; i < p.pts.length; i++) {
    if (p.cum[i] >= d) {
      const f = (d - p.cum[i - 1]) / Math.max(1e-6, p.cum[i] - p.cum[i - 1]);
      return [lerp(p.pts[i - 1][0], p.pts[i][0], f), lerp(p.pts[i - 1][1], p.pts[i][1], f)];
    }
  }
  return p.pts[p.pts.length - 1].slice();
}

// cx, cy: impact (px). Main cracks run out to rMin..rMax px, with side branches and a spider web.
export function genCracks(cx, cy, seed, { n = 11, rMin = 520, rMax = 1350, rings = [64, 150, 280, 430] } = {}) {
  const R = mulberry32(seed);
  const paths = [], mains = [];
  const a0 = R() * TAU;
  for (let i = 0; i < n; i++) {
    let a = a0 + (i / n) * TAU + (R() - 0.5) * (TAU / n) * 0.55;
    const L = rMin + R() * (rMax - rMin);
    const pts = [[cx, cy]];
    let x = cx, y = cy, d = 0;
    while (d < L) {
      const st = 20 + R() * 42;
      a += (R() - 0.5) * 0.32;
      x += Math.cos(a) * st; y += Math.sin(a) * st; d += st;
      pts.push([x, y]);
    }
    const p = mk(pts, 0, 2.7 - R() * 0.9);
    paths.push(p); mains.push(p);
    const nb = 1 + Math.floor(R() * 3);
    for (let k = 0; k < nb; k++) {
      const j = 2 + Math.floor(R() * (pts.length - 3));
      let b = Math.atan2(pts[j][1] - pts[j - 1][1], pts[j][0] - pts[j - 1][0]) + (R() < 0.5 ? -1 : 1) * (0.45 + R() * 0.6);
      let sx = pts[j][0], sy = pts[j][1], dd = 0;
      const sp = [[sx, sy]], bl = 90 + R() * 320;
      while (dd < bl) {
        const st = 14 + R() * 30;
        b += (R() - 0.5) * 0.5;
        sx += Math.cos(b) * st; sy += Math.sin(b) * st; dd += st;
        sp.push([sx, sy]);
      }
      paths.push(mk(sp, p.cum[j], 1.5));
    }
  }
  for (const r of rings) {
    for (let i = 0; i < n; i++) {
      if (R() < 0.22) continue;
      const A = pointAt(mains[i], r * (0.85 + R() * 0.3)), B = pointAt(mains[(i + 1) % n], r * (0.85 + R() * 0.3));
      const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2;
      const pull = 0.12 + R() * 0.12;                 // webs sag toward the impact
      const mid = [lerp(mx, cx, pull) + (R() - 0.5) * 14, lerp(my, cy, pull) + (R() - 0.5) * 14];
      paths.push(mk([A, mid, B], r, r < 100 ? 1.7 : 1.25));
    }
  }
  // a few shards right at the impact
  const shards = [];
  for (let i = 0; i < 9; i++) {
    const a = R() * TAU, r1 = 8 + R() * 30, r2 = 30 + R() * 48, da = 0.25 + R() * 0.5;
    shards.push([[cx + Math.cos(a) * r1, cy + Math.sin(a) * r1], [cx + Math.cos(a + da) * r2, cy + Math.sin(a + da) * r2], [cx + Math.cos(a - da * 0.4) * r2 * 1.1, cy + Math.sin(a - da * 0.4) * r2 * 1.1]]);
  }
  const maxD = Math.max(...paths.map((p) => p.off + p.len));
  return { cx, cy, paths, shards, maxD };
}

function partial(ctx, p, D) {
  const lim = D - p.off;
  if (lim <= 0) return;
  ctx.moveTo(p.pts[0][0], p.pts[0][1]);
  for (let i = 1; i < p.pts.length; i++) {
    if (p.cum[i] <= lim) ctx.lineTo(p.pts[i][0], p.pts[i][1]);
    else {
      const f = (lim - p.cum[i - 1]) / Math.max(1e-6, p.cum[i] - p.cum[i - 1]);
      ctx.lineTo(lerp(p.pts[i - 1][0], p.pts[i][0], f), lerp(p.pts[i - 1][1], p.pts[i][1], f));
      return;
    }
  }
}
function strokeAll(ctx, C, D, wMul, wAdd, style, dx = 0, dy = 0) {
  ctx.strokeStyle = style;
  // group paths by width so a set is a handful of strokes, not one per path
  const groups = new Map();
  for (const p of C.paths) {
    if (D - p.off <= 0) continue;
    const w = Math.round((p.w * wMul + wAdd) * 4) / 4;
    if (!groups.has(w)) groups.set(w, []);
    groups.get(w).push(p);
  }
  ctx.save();
  ctx.translate(dx, dy);
  for (const [w, ps] of groups) {
    ctx.lineWidth = w;
    ctx.beginPath();
    for (const p of ps) partial(ctx, p, D);
    ctx.stroke();
  }
  ctx.restore();
}

// spread, gold: 0..1. glint: 0..1 brightness of the gold (pulses), wave: optional distance (px) of a
// bright band travelling out along the seams (the final hit).
export function drawCracks(ctx, C, spread, gold, { alpha = 1, glint = 0, wave = -1 } = {}) {
  if (spread <= 0 || alpha <= 0) return;
  const D = spread * C.maxD, G = Math.min(D, gold * C.maxD);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (spread > 0.02) {
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
    for (const s of C.shards) { ctx.beginPath(); ctx.moveTo(...s[0]); ctx.lineTo(...s[1]); ctx.lineTo(...s[2]); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  }
  // glass crack: a dark refraction edge, then the bright fracture line
  strokeAll(ctx, C, D, 1, 1.6, 'rgba(0,0,0,0.5)', 1.6, 1.8);
  strokeAll(ctx, C, D, 1, 0.7, `rgba(235,242,255,${0.85 + 0.15 * glint})`);
  if (glint > 0.6 && G < D) strokeAll(ctx, C, D, 2.6, 3, `rgba(220,235,255,${0.12 * (glint - 0.5)})`);
  if (G > 0) {
    const g = 0.75 + 0.25 * glint;
    strokeAll(ctx, C, G, 3.2, 7, `rgba(242,196,109,${0.16 * g})`);
    strokeAll(ctx, C, G, 1.25, 1.3, `rgba(242,196,109,${0.95 * g})`);
    strokeAll(ctx, C, G, 0.45, 0.4, `rgba(255,241,207,${0.9 * g})`);
    if (wave > 0) {
      // a bright band at distance `wave` from the impact, 90 px wide
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of C.paths) {
        const a = wave - 45 - p.off, b = wave + 45 - p.off;
        if (b <= 0 || a >= p.len) continue;
        ctx.beginPath();
        const s = pointAt(p, Math.max(0, a));
        ctx.moveTo(s[0], s[1]);
        for (let i = 1; i < p.pts.length; i++) if (p.cum[i] > Math.max(0, a) && p.cum[i] < b) ctx.lineTo(p.pts[i][0], p.pts[i][1]);
        const e = pointAt(p, Math.min(p.len, b));
        ctx.lineTo(e[0], e[1]);
        ctx.strokeStyle = 'rgba(255,220,150,0.8)'; ctx.lineWidth = p.w * 3 + 4; ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}
