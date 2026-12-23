// box.js: the fan box in 3-D, drawn with canvas 2-D only. The faces are the website's own paper; the look
// follows the drawing on zaeven.eu/fanbox (white cut-out edge, ink lines, lavender ribbon).
// Everything here is a pure function of the poses passed in: no state between calls.
//
// World units: the box stands on y = 0, front is +z, right is +x. Screen y grows downwards.
import * as M from './lib/motion.js';

const { clamp, lerp, hash01, font, layout } = M;
export const D = { a: 1.6, b: 1.15, h: 2.15, o: 0.1, lh: 0.58, up: 0.06, band: [0.2, 0.64] };
const PX = 400;                       // texture pixels per unit
const INK = '#1d1320', LIGHT = '#f4eeea', LAV = '#cfb0e2', PURPLE = '#7a2f8e', NIGHT = '18,9,20';
export const TEX = {};                // built once in initBox

// ------------------------------------------------------------------ camera
// Orbits `at`. scale = pixels per unit at the target, dist = distance in units (perspective strength).
export function camera({ yaw = 0.5, pitch = 0.25, scale = 200, cx = M.W / 2, cy = 1100, at = [0, 1, 0], dist = 9, roll = 0 }) {
  const cw = Math.cos(yaw), sw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const f = [-sw * cp, -sp, -cw * cp], r = [cw, 0, -sw], up = [-sw * sp, cp, -cw * sp];
  const pos = [at[0] - f[0] * dist, at[1] - f[1] * dist, at[2] - f[2] * dist];
  const F = scale * dist, cr = Math.cos(roll), sr = Math.sin(roll);
  const project = (p) => {
    const d = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]];
    const z = Math.max(0.35, d[0] * f[0] + d[1] * f[1] + d[2] * f[2]);
    const x = (F * (d[0] * r[0] + d[1] * r[1] + d[2] * r[2])) / z;
    const y = (-F * (d[0] * up[0] + d[1] * up[1] + d[2] * up[2])) / z;
    return [cx + x * cr - y * sr, cy + x * sr + y * cr, z];
  };
  // light from the upper left, fixed to the camera, so a turning box changes its shading
  const L = [0, 1, 2].map((i) => -0.42 * r[i] + 0.62 * up[i] - 0.66 * f[i]);
  return { project, light: L, scale };
}

// ------------------------------------------------------------------ poses
const rot = (p, q, t) => { const c = Math.cos(t), s = Math.sin(t); return [p * c - q * s, p * s + q * c]; };
// Body: squash about the base, rock on it, spin, move. Never sinks into the ground.
export function bodyXf({ x = 0, y = 0, z = 0, yaw = 0, tilt = 0, nod = 0, sx = 1, sy = 1 } = {}) {
  const lift = Math.abs(Math.sin(tilt)) * D.a + Math.abs(Math.sin(nod)) * D.b;
  return (p) => {
    let X = p[0] * sx, Y = p[1] * sy, Z = p[2] * sx;
    [X, Y] = rot(X, Y, tilt); [Y, Z] = rot(Y, Z, nod); [Z, X] = rot(Z, X, yaw);
    return [X + x, Y + y + lift, Z + z];
  };
}
// Lid: turned about a pivot (in the body's frame), then moved; rides on the body.
export function lidXf(body, { px = 0, py = D.h, pz = 0, rx = 0, ry = 0, rz = 0, x = 0, y = 0, z = 0 } = {}) {
  return (p) => {
    let X = p[0] - px, Y = p[1] - py, Z = p[2] - pz;
    [X, Y] = rot(X, Y, rz); [Y, Z] = rot(Y, Z, rx); [Z, X] = rot(Z, X, ry);
    return body([X + px + x, Y + py + y, Z + pz + z]);
  };
}
// hinged on the left or right end: phi > 0 opens the other end
export const hinge = (side, phi) => ({ px: side * (D.a + D.o), py: D.h + D.up - D.lh, rz: -side * phi });

// ------------------------------------------------------------------ geometry
const box8 = (x, y0, y1, z) => ({
  ftl: [-x, y1, z], ftr: [x, y1, z], fbr: [x, y0, z], fbl: [-x, y0, z],
  btl: [-x, y1, -z], btr: [x, y1, -z], bbr: [x, y0, -z], bbl: [-x, y0, -z],
});
// faces as TL, TR, BR, BL seen from outside
const FACES = {
  front: ['ftl', 'ftr', 'fbr', 'fbl'], right: ['ftr', 'btr', 'bbr', 'fbr'],
  back: ['btr', 'btl', 'bbl', 'bbr'], left: ['btl', 'ftl', 'fbl', 'bbl'],
  top: ['btl', 'btr', 'ftr', 'ftl'], floor: ['bbl', 'bbr', 'fbr', 'fbl'],
};
const area = (q) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; s += a[0] * b[1] - b[0] * a[1]; } return s; };
const mid3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function hull(pts) {
  const p = pts.map((q, i) => [q[0], q[1], i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (arr) => { const h = []; for (const q of arr) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return half(p).concat(half(p.reverse()));
}
export function poly(ctx, pts) { ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); }
// The white edge of a cut-out: the silhouette, a finger wider, cut by hand (seeded jitter per edge).
export function cutout(ctx, pts, d, color = LIGHT, seed = 1) {
  const h = hull(pts), n = h.length;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const A = h[i], B = h[(i + 1) % n], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1;
    const nx = dy / L, ny = -dx / L, K = Math.max(2, Math.min(14, Math.round(L / 80)));
    for (let k = 0; k <= K; k++) {
      const j = (hash01(A[2] * 97 + B[2] * 13 + k, seed) - 0.5) * 0.7, t = k / K;
      const x = A[0] + dx * t + nx * d * (1 + j), y = A[1] + dy * t + ny * d * (1 + j);
      if (!i && !k) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}

// ------------------------------------------------------------------ textured quads
// A flat quad in space, perspective-correct by subdivision: n x n cells, two affine triangles each.
export function quad(ctx, tex, P, project, n = 6, grow = 0.7) {
  const w = tex.width, h = tex.height, pat = tex.pat || (tex.pat = ctx.createPattern(tex, 'no-repeat'));
  const S = [];
  for (let j = 0; j <= n; j++) {
    const l = mid3(P[0], P[3], j / n), r = mid3(P[1], P[2], j / n), row = [];
    for (let i = 0; i <= n; i++) row.push(project(mid3(l, r, i / n)));
    S.push(row);
  }
  const du = w / n, dv = h / n;
  ctx.fillStyle = pat;
  const tri = (a, b, c, ax, ay, bx, by, ox, oy, u0, v0) => {
    pat.setTransform(new DOMMatrix([ax, ay, bx, by, ox - ax * u0 - bx * v0, oy - ay * u0 - by * v0]));
    ctx.fillStyle = pat;
    const mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3;
    ctx.beginPath();
    for (const [i, q] of [a, b, c].entries()) {
      const dx = q[0] - mx, dy = q[1] - my, L = Math.hypot(dx, dy) || 1, x = q[0] + (dx / L) * grow, y = q[1] + (dy / L) * grow;
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.fill();
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = S[j][i], b = S[j][i + 1], c = S[j + 1][i + 1], d = S[j + 1][i], u0 = i * du, v0 = j * dv;
    tri(a, b, c, (b[0] - a[0]) / du, (b[1] - a[1]) / du, (c[0] - b[0]) / dv, (c[1] - b[1]) / dv, a[0], a[1], u0, v0);
    tri(a, c, d, (c[0] - d[0]) / du, (c[1] - d[1]) / du, (d[0] - a[0]) / dv, (d[1] - a[1]) / dv, a[0], a[1], u0, v0);
  }
}
function shade(ctx, q, P, light, extra = 0) {
  const e1 = [0, 1, 2].map((i) => P[1][i] - P[0][i]), e2 = [0, 1, 2].map((i) => P[3][i] - P[0][i]);
  const nrm = [e2[1] * e1[2] - e2[2] * e1[1], e2[2] * e1[0] - e2[0] * e1[2], e2[0] * e1[1] - e2[1] * e1[0]];
  const l = Math.hypot(...nrm) || 1, k = clamp((nrm[0] * light[0] + nrm[1] * light[1] + nrm[2] * light[2]) / l, -1, 1);
  const s = 0.44 * (0.72 - k) + extra;               // > 0 darkens, < 0 lightens
  poly(ctx, q);
  ctx.fillStyle = s > 0 ? `rgba(${NIGHT},${clamp(s, 0, 0.75)})` : `rgba(255,255,255,${clamp(-s, 0, 0.3)})`;
  ctx.fill();
}
const ink = (ctx, q, w) => { poly(ctx, q); ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.stroke(); };
function grad(ctx, a, b, stops) { const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }
const mid2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

// ------------------------------------------------------------------ the box
// o: front (texture), band {front,right,back,left}, glow 0..1 (light inside), leak 0..1 (light under the lid's edge),
//    sticker {tex, y, w, h, r, k} on the front, cut (px of white edge), shadow (alpha), inside(ctx) drawn between the
//    inner walls and the front, lidOver (the lid is above the open box, so its white edge covers the box), lidOnly
export function drawBox(ctx, cam, body, lid, o = {}) {
  const { project, light, scale } = cam, k = scale / 200;
  const { front = TEX.name, band = {}, glow = 0, leak = 0, sticker, cut = 11 * k, shadow = 0.24, inside, lidOver = false, lidOnly = false, line = 3.6 * k, dark = 0 } = o;
  const V = box8(D.a, 0, D.h, D.b), W3 = {}, S = {};
  for (const id in V) { W3[id] = body(V[id]); S[id] = project(W3[id]); }
  const f3 = (n) => FACES[n].map((i) => W3[i]), f2 = (n) => FACES[n].map((i) => S[i]);

  let LV, L3, LS;
  if (lid) {
    LV = box8(D.a + D.o, D.h + D.up - D.lh, D.h + D.up, D.b + D.o); L3 = {}; LS = {};
    for (const id in LV) { L3[id] = lid(LV[id]); LS[id] = project(L3[id]); }
  }
  // the shadow on the ground, cast to the right like on the website
  if (shadow > 0 && !lidOnly) {
    const pts = [];
    for (const src of [W3, L3 || {}]) for (const id in src) { const p = src[id]; if (p[1] < 5) pts.push(project([p[0] + p[1] * 0.34, 0, p[2] + p[1] * 0.1])); }
    ctx.fillStyle = `rgba(30,8,42,${shadow})`; poly(ctx, hull(pts)); ctx.fill();
  }
  if (lidOnly) { drawLid(); return { S, LS, W3 }; }
  if (cut > 0) { cutout(ctx, Object.values(S), cut, LIGHT, 3); if (lid && !lidOver) cutout(ctx, Object.values(LS), cut, LIGHT, 5); }

  // inside: the walls that face away from us, seen from within, and the floor
  const open = area(f2('top')) > 0;                    // we look down into it (or through the gap)
  for (const n of ['back', 'left', 'right', 'front']) {
    const q = f2(n);
    if (area(q) >= 0) continue;
    quad(ctx, TEX.inner, f3(n).reverse(), project, 4);
    poly(ctx, q); ctx.fillStyle = grad(ctx, mid2(q[0], q[1]), mid2(q[2], q[3]), [[0, `rgba(${NIGHT},.18)`], [1, `rgba(${NIGHT},.72)`]]); ctx.fill();
    if (glow > 0) { poly(ctx, q); ctx.fillStyle = grad(ctx, mid2(q[0], q[1]), mid2(q[2], q[3]), [[0, `rgba(214,178,236,${0.92 * glow})`], [0.55, `rgba(255,255,255,${glow})`]]); ctx.fill(); }
    ink(ctx, q, line * 0.8);
  }
  if (open) {
    const q = f2('floor');
    quad(ctx, TEX.inner, f3('floor'), project, 4);
    const c = project(body([0, 0, 0])), rr = 2.1 * scale;
    poly(ctx, q); ctx.fillStyle = `rgba(${NIGHT},.62)`; ctx.fill();
    const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], rr);
    g.addColorStop(0, `rgba(207,176,226,${0.42 + 0.5 * glow})`); g.addColorStop(1, `rgba(207,176,226,${0.9 * glow})`);
    poly(ctx, q); ctx.fillStyle = g; ctx.fill();
    ink(ctx, q, line * 0.6);
  }
  if (inside) inside(ctx, body);

  // outside
  for (const n of ['back', 'left', 'right', 'front']) {
    const q = f2(n);
    if (area(q) <= 0) continue;
    const tex = n === 'front' ? front : n === 'right' ? TEX.side : n === 'left' ? TEX.left : TEX.back;
    quad(ctx, tex, f3(n), project, 7);
    if (band[n]) {
      const [y0, y1] = D.band, e = 0.012, ids = FACES[n];
      const at = (id, y) => { const v = V[id]; return body([v[0] * (1 + e / D.a), y, v[2] * (1 + e / D.b)]); };
      const P = [at(ids[0], y1), at(ids[1], y1), at(ids[1], y0), at(ids[0], y0)];
      quad(ctx, n === 'front' || n === 'back' ? TEX.bandLong : TEX.bandShort, P, project, 7);
      ink(ctx, P.map(project), line * 0.75);
    }
    shade(ctx, q, f3(n), light, dark);
    ink(ctx, q, line);
    if (n === 'right') plate(ctx, cam, body, TEX.label, 'right', { y: 1.085, w: 0.9, h: 0.85, r: -0.08, dark: 0.1 + dark });
    if (n === 'front' && sticker) plate(ctx, cam, body, sticker.tex, 'front', sticker);
    if (leak > 0 && lid) {                                  // starts at the lid's lower edge, wherever the lid is
      const ids = FACES[n], v = [LV[ids[3]], LV[ids[2]]], up2 = v.map((c) => project(lid([c[0], c[1] + 0.04, c[2]]))), lo = v.map((c) => project(lid([c[0], c[1] - 0.6, c[2]])));
      ctx.save(); poly(ctx, q); ctx.clip(); ctx.globalCompositeOperation = 'screen'; poly(ctx, [up2[0], up2[1], lo[1], lo[0]]);
      ctx.fillStyle = grad(ctx, mid2(up2[0], up2[1]), mid2(lo[0], lo[1]), [[0, `rgba(255,246,255,${leak})`], [0.16, `rgba(214,170,240,${0.62 * leak})`], [1, 'rgba(122,47,142,0)']]);
      ctx.fill(); ctx.restore();
    }
  }

  drawLid();
  return { S, LS, W3 };

  // the lid: its inside first, then its outside
  function drawLid() {
    if (!lid) return;
    if (cut > 0 && lidOver) cutout(ctx, Object.values(LS), cut, LIGHT, 5);
    const l3 = (n) => FACES[n].map((i) => L3[i]), l2 = (n) => FACES[n].map((i) => LS[i]), names = ['top', 'back', 'left', 'right', 'front'];
    for (const n of names) {
      const q = l2(n);
      if (area(q) >= 0) continue;
      poly(ctx, q); ctx.fillStyle = '#d9c7e2'; ctx.fill();
      if (glow > 0) { ctx.fillStyle = `rgba(255,255,255,${0.7 * glow})`; ctx.fill(); }
      shade(ctx, q, l3(n), light.map((v) => -v), 0.04);
      ink(ctx, q, line * 0.7);
    }
    for (const n of names) {
      const q = l2(n);
      if (area(q) <= 0) continue;
      quad(ctx, n === 'top' ? TEX.lidTop : n === 'front' ? TEX.lipCrown : n === 'back' ? TEX.lip : TEX.lipShort, l3(n), project, n === 'top' ? 8 : 6);
      shade(ctx, q, l3(n), light, dark);
      ink(ctx, q, line);
    }
  }
}

// Light from inside: beams that fan out from behind the box (draw them before it). fan: from, to in radians.
export function beams(ctx, cam, body, power, u, { n = 15, len = 1100, seed = 1, fan = [-1.02 * Math.PI, 0.02 * Math.PI] } = {}) {
  if (power <= 0.01) return;
  const c = cam.project(body([0, D.h - 0.35, 0]));
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < n; i++) {
    const a = lerp(fan[0], fan[1], (i + 0.5 + (hash01(i, seed) - 0.5) * 0.8) / n) + 0.04 * M.noise1(u * 1.7 + i * 5, seed), w = 0.02 + 0.05 * hash01(i, seed + 7);
    const R = len * (0.62 + 0.5 * hash01(i, seed + 3)), al = clamp(power * (0.26 + 0.36 * hash01(i, seed + 5)) * (0.86 + 0.14 * M.noise1(u * 9 + i * 3, seed + 2)));
    const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], R);
    g.addColorStop(0, `rgba(240,218,252,${al})`); g.addColorStop(0.3, `rgba(225,190,245,${al * 0.9})`); g.addColorStop(1, 'rgba(150,86,184,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(c[0], c[1]);
    ctx.lineTo(c[0] + Math.cos(a - w) * R, c[1] + Math.sin(a - w) * R); ctx.lineTo(c[0] + Math.cos(a + w) * R, c[1] + Math.sin(a + w) * R);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
// Something stuck on a face: centre (x to the right, y up), size, turn, k = scale (springs in), dark = tint.
function plate(ctx, cam, body, tex, face, { x = 0, y = 1, w = 1, h = 1, r = 0, k = 1, dark = 0 }) {
  if (k <= 0) return;
  const c = Math.cos(-r), n = Math.sin(-r), e = 0.012;
  const P = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]) => {
    const dx = (i * w * k) / 2, dy = (j * h * k) / 2, X = x + dx * c - dy * n, Y = y + dx * n + dy * c;
    return body(face === 'front' ? [X, Y, D.b + e] : [D.a + e, Y, -X]);
  });
  quad(ctx, tex, P, cam.project, 5);
  if (dark > 0) { ctx.save(); poly(ctx, P.map(cam.project)); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = `rgba(${NIGHT},${dark})`; ctx.fill(); ctx.restore(); }
}

// The soft light over the open box (the website's glow).
export function bloom(ctx, cam, body, power, r = 1) {
  if (power <= 0) return;
  const c = cam.project(body([0, D.h, 0])), R = 2.2 * cam.scale * r;
  ctx.save(); ctx.translate(c[0], c[1]); ctx.scale(1, 0.5);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
  g.addColorStop(0, `rgba(255,255,255,${0.95 * power})`); g.addColorStop(0.35, `rgba(238,214,250,${0.6 * power})`); g.addColorStop(1, 'rgba(207,176,226,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, M.TAU); ctx.fill(); ctx.restore();
}

// ------------------------------------------------------------------ textures (static, made once)
function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; draw(g, c.width, c.height); return c;
}
const paperBase = (g, im, w, h, fx, fy, zoom, over) => { M.cover(g, im, 0, 0, w, h, { fx, fy, zoom }); if (over) { g.fillStyle = over; g.fillRect(0, 0, w, h); } };
// a glyph run centred on its ink, not on its advance box
export function centred(g, str, x, y, f, color) {
  g.font = f; g.textAlign = 'left'; g.fillStyle = color;
  const m = g.measureText(str), w = m.actualBoundingBoxRight + m.actualBoundingBoxLeft, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  g.fillText(str, x - w / 2 + m.actualBoundingBoxLeft, y + h / 2 - m.actualBoundingBoxDescent);
}
function crown(g, x, y, s, lw) {
  g.save(); g.translate(x, y); g.scale(s, s); g.translate(-59, -36);
  g.strokeStyle = '#fff'; g.lineWidth = lw / s; g.lineJoin = 'round'; g.lineCap = 'round';
  g.stroke(new Path2D('M8 60L14 14L36 40L58 8L78 40L104 12L110 60ZM10 62Q60 56 112 63')); g.restore();
}
const tint = (im, w, h, color) => canvas(w, h, (g) => { g.drawImage(im, 0, 0, w, h); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, w, h); });

export function initBox(IMG) {
  const fw = 2 * D.a * PX, sw = 2 * D.b * PX, h = D.h * PX, P = IMG.purple, BR = (s) => font(s, 400, 'Brush'), CO = (s) => font(s, 700, 'Cond');
  const hid = (D.lh - D.up) * PX, vis = (hid + h) / 2;          // hidden under the lid; middle of what shows
  TEX.logo = tint(IMG.logo, 1000, 80, '#fff');
  // before the drop: only a question mark. After it: the name.
  TEX.mystery = canvas(fw, h, (g, w, H) => { paperBase(g, P, w, H, 0.2, 0.4, 1.05, `rgba(${NIGHT},.66)`); centred(g, '?', w / 2, vis + 6, BR(640), LAV); });
  TEX.name = canvas(fw, h, (g, w, H) => {
    paperBase(g, P, w, H, 0.2, 0.4, 1.05, `rgba(${NIGHT},.74)`);
    g.drawImage(TEX.logo, w / 2 - 500, hid + 44);
    let s = 260; g.font = BR(s); while (g.measureText('FANBOX 2027').width > w - 150) g.font = BR(--s);
    centred(g, 'FANBOX 2027', w / 2, hid + 250, BR(s), LAV);
  });
  TEX.side = canvas(sw, h, (g, w, H) => paperBase(g, P, w, H, 0.8, 0.3, 1.3, `rgba(${NIGHT},.74)`));
  TEX.label = canvas(360, 340, (g) => {
    g.translate(180, 170);
    g.fillStyle = LIGHT; g.beginPath(); g.moveTo(-172, -158); g.lineTo(166, -164); g.lineTo(174, 156); g.lineTo(-166, 162); g.closePath(); g.fill();
    g.strokeStyle = INK; g.lineWidth = 6; g.lineJoin = 'round'; g.stroke();
    centred(g, 'INHALT', 0, -108, CO(80), '#4b3d50'); centred(g, '?', 0, 40, BR(280), PURPLE);
  });
  TEX.maybe = canvas(1080, 200, (g, w, H) => { g.drawImage(IMG.tape, 0, 0, w, H); centred(g, 'VIELLEICHT BALD', w / 2, H / 2 + 2, CO(158), INK); });
  TEX.left = canvas(sw, h, (g, w, H) => { paperBase(g, P, w, H, 0.5, 0.8, 1.3, `rgba(${NIGHT},.74)`); centred(g, 'TOUR', w / 2, hid + 140, BR(230), '#fff'); centred(g, '2027', w / 2, hid + 330, BR(230), LAV); });
  TEX.back = canvas(fw, h, (g, w, H) => { paperBase(g, P, w, H, 0.9, 0.9, 1.05, `rgba(${NIGHT},.74)`); g.drawImage(TEX.logo, w / 2 - 500, hid + 180); });
  TEX.inner = canvas(900, 620, (g, w, H) => paperBase(g, P, w, H, 0.4, 0.6, 1, 'rgba(60,20,74,.28)'));
  const lw = 2 * (D.a + D.o) * PX, ld = 2 * (D.b + D.o) * PX, lh = D.lh * PX;
  TEX.lidTop = canvas(lw, ld, (g, w, H) => { paperBase(g, P, w, H, 0.3, 0.2, 1.05, 'rgba(255,255,255,.08)'); crown(g, w / 2, H / 2 + 10, 3.5, 24); });
  TEX.lipCrown = canvas(lw, lh, (g, w, H) => { paperBase(g, P, w, H, 0.1, 0.7, 1.05); crown(g, w / 2, H / 2 + 6, 1.65, 15); });
  TEX.lip = canvas(lw, lh, (g, w, H) => paperBase(g, P, w, H, 0.6, 0.1, 1.05));
  TEX.lipShort = canvas(ld, lh, (g, w, H) => paperBase(g, P, w, H, 0.7, 0.9, 1.05));
  // the ribbon: lavender paper with the website's line on it
  const bh = (D.band[1] - D.band[0]) * PX;
  const ribbon = (w, str) => canvas(w, bh, (g, W2, H2) => {
    g.drawImage(IMG.lavender, 120, 70, 480, 230, 0, 0, W2, H2); g.fillStyle = 'rgba(207,176,226,.72)'; g.fillRect(0, 0, W2, H2);
    let s = 150; g.font = CO(s); while (g.measureText(str).width > W2 - 84) g.font = CO(--s);
    centred(g, str, W2 / 2, H2 / 2 + 2, CO(s), INK);
  });
  TEX.bandLong = ribbon(fw, 'LIMITIERT AUF DER TOUR'); TEX.bandShort = ribbon(sw, 'TOUR 2027');
  TEX.ribbon = canvas(1200, bh, (g, W2, H2) => { g.drawImage(IMG.lavender, 60, 60, 600, 260, 0, 0, W2, H2); g.fillStyle = 'rgba(207,176,226,.72)'; g.fillRect(0, 0, W2, H2); });
  // the notes that drop in: scraps with a question mark, some with "deine Idee?"
  TEX.notes = [['scrapWhite', PURPLE], ['scrapLav', INK], ['scrapKraft', INK], ['scrapWhite', INK], ['scrapBeige', PURPLE]].map(([im, col], i) => canvas(330, 366, (g, w, H) => {
    g.drawImage(IMG[im], 0, 0, w, H);
    if (i === 3) { centred(g, 'DEINE', w / 2, H / 2 - 52, CO(112), col); centred(g, 'IDEE?', w / 2, H / 2 + 54, CO(112), PURPLE); } else centred(g, '?', w / 2, H / 2, BR(300), col);
  }));
}
// A note in space: centre, size, turns. Seen from behind it is just paper.
export function note(ctx, cam, tex, c, { rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
  const w = 0.5 * s, h = 0.555 * s;
  const P = [[-w, 0, -h], [w, 0, -h], [w, 0, h], [-w, 0, h]].map(([x, y, z]) => {
    [z, x] = rot(z, x, ry); [y, z] = rot(y, z, rx); [x, y] = rot(x, y, rz);
    return [x + c[0], y + c[1], z + c[2]];
  });
  const q = P.map(cam.project);
  if (area(q) < 0) quad(ctx, tex, [P[1], P[0], P[3], P[2]], cam.project, 2); else quad(ctx, tex, P, cam.project, 2);
  return q;
}
