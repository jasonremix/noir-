// cast.js – drawing primitives and the cast of the Es schneit films (ZAEVEN Remix), lifted from the
// TikTok preview (es-schneit-hardstyle/film.js) so the YouTube film draws the same world. All pure.
import * as M from './motion.js';

const { W, H, clamp, font, layout, hash01, noise1, mix, TAU } = M;

export const C = { night: '#0E1A3D', dusk: '#1F336E', deep: '#091230', ice: '#BFD6FF', snow: '#F7FAFF', carrot: '#FF6A13' };
export const DISPLAY = 'Display', UI = 'UI';
// THEME.day: 0 = night, 1 = day. The film sets it from u at the start of every frame (still pure).
export const THEME = { day: 0 };
export const DAY = { top: mix(C.dusk, C.ice, 0.5), bottom: mix(C.ice, C.snow, 0.3) };
export const frac = (x) => x - Math.floor(x);

export function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, TAU); }

// A stroked, extruded glyph (sticker look): deep shadow + deep outline + fill.
export function sglyph(ctx, ch, x, y, f, fillC, lw, sx = 1, sy = 1, rot = 0, outline = C.deep) {
  if (Math.abs(sx) < 1e-3 || Math.abs(sy) < 1e-3) return;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot); ctx.scale(sx, sy);
  ctx.font = f; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  ctx.strokeStyle = outline; ctx.fillStyle = outline;
  ctx.lineWidth = lw;
  ctx.save(); ctx.translate(0, lw * 0.55); ctx.strokeText(ch, 0, 0); ctx.fillText(ch, 0, 0); ctx.restore();
  ctx.strokeText(ch, 0, 0);
  ctx.fillStyle = fillC; ctx.fillText(ch, 0, 0);
  ctx.restore();
}

// A whole word, per-glyph animated by fn(j) -> {dx, dy, s, rot, color} (or null to skip a glyph)
export function word(ctx, str, cx, base, size, fn, track = 0, family = DISPLAY, weight = 400, lw = null) {
  const f = font(size, weight, family);
  const L = layout(ctx, str, f, track);
  const x0 = cx - L.width / 2;
  L.glyphs.forEach((g, j) => {
    const a = fn(j, g);
    if (!a) return;
    sglyph(ctx, g.ch, x0 + g.cx + (a.dx || 0), base + (a.dy || 0), f, a.color || C.snow, lw ?? size * 0.11,
      (a.s ?? 1) * (a.sx ?? 1), (a.s ?? 1) * (a.sy ?? 1), a.rot || 0, a.outline || C.deep);
  });
  return L;
}

// Six-armed snow crystal. grow 0..1 draws the arms on.
export function crystal(ctx, x, y, r, rot, lw, color, grow = 1, core = null) {
  if (r < 1 || grow <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let a = 0; a < 6; a++) {
    const g = clamp(grow * 1.15 - a * 0.025);
    if (g <= 0) continue;
    ctx.save(); ctx.rotate((a * TAU) / 6);
    const L = r * g;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -L);
    for (const [p, b] of [[0.42, 0.3], [0.68, 0.22], [0.88, 0.12]]) {
      if (g < p) continue;
      const bl = r * b * clamp((g - p) / 0.2);
      ctx.moveTo(0, -r * p); ctx.lineTo(-bl * 0.87, -r * p - bl * 0.5);
      ctx.moveTo(0, -r * p); ctx.lineTo(bl * 0.87, -r * p - bl * 0.5);
    }
    ctx.stroke();
    ctx.restore();
  }
  if (core) {
    ctx.beginPath();
    for (let a = 0; a < 6; a++) { const t = (a * TAU) / 6; ctx.lineTo(Math.sin(t) * r * 0.2 * grow, -Math.cos(t) * r * 0.2 * grow); }
    ctx.closePath(); ctx.fillStyle = core; ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// Falling snow, 3 depths. off(depth) = vertical offset in px (pure function of u, given by caller).
export function snow(ctx, u, { n = 150, seed = 7, off, streak = 0, alpha = 1, color = C.snow, push = null, wind = 0 }) {
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const d = 0.35 + 0.65 * hash01(i, seed);                 // depth 0.35..1 (1 = near)
    const r = 2 + 6.5 * d * d;
    const span = H + 240;
    let y = ((hash01(i, seed + 1) * span + off(d)) % span + span) % span - 120;
    let x = hash01(i, seed + 2) * (W + 120) - 60 + Math.sin(u * 0.45 + i) * 22 * d + wind * d;
    if (push) { const p = push(x, y, d); x += p[0]; y += p[1]; }
    ctx.globalAlpha = alpha * (0.45 + 0.55 * d);
    if (streak * d > r * 1.5) {
      ctx.lineWidth = r * 1.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - streak * d); ctx.stroke();
    } else { circle(ctx, x, y, r); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
}

export function sky(ctx, top = C.night, bottom = C.dusk) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, THEME.day ? mix(top, DAY.top, THEME.day) : top);
  g.addColorStop(1, THEME.day ? mix(bottom, DAY.bottom, THEME.day) : bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

export function stars(ctx, u, dy = 0, n = 70, seed = 3) {
  ctx.fillStyle = C.ice;
  for (let i = 0; i < n; i++) {
    const x = hash01(i, seed) * W, y = hash01(i, seed + 1) * H * 0.75 + dy;
    const tw = 0.5 + 0.5 * noise1(u * 0.7 + i * 3.1, seed + i);
    ctx.globalAlpha = (0.25 + 0.6 * tw) * (1 - THEME.day);
    circle(ctx, x, y, 1.5 + 2.2 * hash01(i, seed + 2)); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Moon at night; the sun (the carrot accent) once THEME.day rises. Both drawn while it changes.
export function moon(ctx, x, y, r) {
  if (THEME.day > 0) sun(ctx, x, y, r * 1.05, THEME.day);
  if (THEME.day >= 1) return;
  ctx.save(); ctx.globalAlpha = 1 - THEME.day;
  moonBody(ctx, x, y, r);
  ctx.restore();
}
export function sun(ctx, x, y, r, a = 1) {
  ctx.save(); ctx.globalAlpha = a;
  const g = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 3);
  g.addColorStop(0, 'rgba(255,106,19,0.35)'); g.addColorStop(1, 'rgba(255,106,19,0)');
  ctx.fillStyle = g; circle(ctx, x, y, r * 3); ctx.fill();
  ctx.fillStyle = C.carrot; circle(ctx, x, y, r); ctx.fill();
  ctx.strokeStyle = C.deep; ctx.lineWidth = r * 0.06; ctx.stroke();
  ctx.restore();
}
export function moonBody(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.4);
  g.addColorStop(0, 'rgba(191,214,255,0.22)'); g.addColorStop(1, 'rgba(191,214,255,0)');
  ctx.fillStyle = g; circle(ctx, x, y, r * 2.4); ctx.fill();
  ctx.fillStyle = C.snow; circle(ctx, x, y, r); ctx.fill();
  ctx.fillStyle = C.ice;
  for (const [a, b, c] of [[-0.3, -0.2, 0.18], [0.25, 0.15, 0.24], [-0.1, 0.45, 0.12], [0.4, -0.38, 0.1]]) { circle(ctx, x + a * r, y + b * r, c * r); ctx.fill(); }
}

// ---------------------------------------------------------------- cast
// Snowman. (x, y) = bottom centre; r = head radius. o: squash, tilt, eyes, mouth, armL, armR, phones, scarf swing.
export function snowman(ctx, x, y, r, o = {}) {
  const { squash = 0, tilt = 0, eyes = 'open', mouth = 'smile', armL = -0.5, armR = 0.5, phones = true, swing = 0, look = 0, hat = false, nose = true, scarf = true, face = 1 } = o;
  const rb = r * 1.45, lw = r * 0.075;
  ctx.save();
  ctx.translate(x, y); ctx.scale(1 + squash * 0.7, 1 - squash); ctx.translate(-x, -y);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const by = y - rb, hy = y - 2 * rb - r * 0.72;
  // arms (behind body)
  const arm = (side, ang) => {
    const sx = x + side * rb * 0.82, sy = by - rb * 0.35;
    const a = -Math.PI / 2 + side * (Math.PI / 2 - ang);
    const ex = sx + Math.cos(a) * r * 1.35, ey = sy + Math.sin(a) * r * 1.35;
    ctx.strokeStyle = C.deep; ctx.lineWidth = r * 0.12;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey);
    const fx = sx + Math.cos(a) * r * 0.95, fy = sy + Math.sin(a) * r * 0.95;
    ctx.moveTo(fx, fy); ctx.lineTo(fx + Math.cos(a - side * 0.7) * r * 0.42, fy + Math.sin(a - side * 0.7) * r * 0.42);
    ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(a + side * 0.5) * r * 0.3, ey + Math.sin(a + side * 0.5) * r * 0.3);
    ctx.stroke();
  };
  arm(-1, armL); arm(1, armR);
  // body
  const ball = (cx, cy, rr) => {
    ctx.fillStyle = C.snow; circle(ctx, cx, cy, rr); ctx.fill();
    ctx.save(); circle(ctx, cx, cy, rr); ctx.clip();
    ctx.fillStyle = C.ice; circle(ctx, cx - rr * 0.28, cy - rr * 0.3, rr * 1.12); ctx.rect(cx - rr * 3, cy - rr * 3, rr * 6, rr * 6); ctx.fill('evenodd');
    ctx.restore();
    ctx.strokeStyle = C.deep; ctx.lineWidth = lw; circle(ctx, cx, cy, rr); ctx.stroke();
  };
  ball(x, by, rb);
  ctx.fillStyle = C.deep;
  for (const k of [-0.25, 0.2]) { circle(ctx, x, by + k * rb, r * 0.1); ctx.fill(); }
  // head
  ctx.save();
  ctx.translate(x, hy + r * 0.7); ctx.rotate(tilt); ctx.translate(-x, -(hy + r * 0.7));
  ball(x, hy, r);
  // eyes
  const ex = r * 0.34, ey = hy - r * 0.16;
  ctx.fillStyle = C.deep; ctx.strokeStyle = C.deep; ctx.lineWidth = r * 0.1;
  for (const s of [-1, 1]) {
    if (face <= 0) break;
    if (eyes === 'closed') { ctx.beginPath(); ctx.arc(x + s * ex, ey - r * 0.02, r * 0.11, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke(); continue; }
    if (eyes === 'cross') { circle(ctx, x + s * ex, ey, r * 0.13); ctx.fillStyle = C.snow; ctx.fill(); ctx.lineWidth = r * 0.04; ctx.stroke(); ctx.lineWidth = r * 0.1; ctx.fillStyle = C.deep; circle(ctx, x + s * ex + (s < 0 ? 0.07 : -0.05) * r + 0.05 * r, ey + r * 0.06, r * 0.065); ctx.fill(); continue; }
    if (eyes === 'happy') { ctx.beginPath(); ctx.arc(x + s * ex + look * r * 0.1, ey + r * 0.05, r * 0.12, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else { circle(ctx, x + s * ex + look * r * 0.1, ey, r * 0.11); ctx.fill(); ctx.fillStyle = C.snow; circle(ctx, x + s * ex + look * r * 0.1 + r * 0.04, ey - r * 0.04, r * 0.035); ctx.fill(); ctx.fillStyle = C.deep; }
  }
  // mouth
  if (face <= 0) { /* a blank snowball: no face yet */ }
  else if (mouth === 'open') {
    ctx.fillStyle = C.deep; ctx.beginPath(); ctx.ellipse(x, hy + r * 0.42, r * 0.2, r * 0.17, 0, 0, TAU); ctx.fill();
  } else {
    for (let i = 0; i < 5; i++) { const a = Math.PI * (0.22 + 0.14 * i); circle(ctx, x + Math.cos(a) * r * 0.48, hy + r * 0.06 + Math.sin(a) * r * 0.42, r * 0.055); ctx.fill(); }
  }
  // carrot nose (nose: true, or 0..1 to pop it in)
  const nz = nose === true ? 1 : +nose;
  if (nz > 0) {
    ctx.fillStyle = C.carrot; ctx.strokeStyle = C.deep; ctx.lineWidth = lw * 0.8;
    ctx.beginPath(); ctx.moveTo(x - r * 0.02, hy - r * 0.04); ctx.lineTo(x - r * 0.02 + r * 0.8 * nz, hy + r * 0.1); ctx.lineTo(x - r * 0.02, hy + r * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // beanie (the new friend wears one instead of headphones)
  if (hat) {
    ctx.fillStyle = C.carrot; ctx.strokeStyle = C.deep; ctx.lineWidth = lw;
    ctx.beginPath(); ctx.arc(x, hy - r * 0.42, r * 0.82, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    M.rrect(ctx, x - r * 0.92, hy - r * 0.52, r * 1.84, r * 0.26, r * 0.12); ctx.fill(); ctx.stroke();
    circle(ctx, x, hy - r * 1.3, r * 0.2); ctx.fill(); ctx.stroke();
  }
  // headphones
  if (phones) {
    ctx.strokeStyle = C.deep; ctx.lineWidth = r * 0.16;
    ctx.beginPath(); ctx.arc(x, hy - r * 0.05, r * 1.06, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.fillStyle = C.deep; M.rrect(ctx, x + s * r * 1.02 - r * 0.2, hy - r * 0.32, r * 0.4, r * 0.62, r * 0.16); ctx.fill();
      ctx.fillStyle = C.ice; M.rrect(ctx, x + s * r * 1.02 - r * 0.07 + s * r * 0.06, hy - r * 0.2, r * 0.1, r * 0.36, r * 0.05); ctx.fill();
    }
  }
  ctx.restore();
  // scarf (over the neck) + swinging tail
  const ny = y - 2 * rb + r * 0.02;
  if (!scarf) { ctx.restore(); return; }
  ctx.fillStyle = C.carrot; ctx.strokeStyle = C.deep; ctx.lineWidth = lw;
  M.rrect(ctx, x - r * 0.95, ny - r * 0.2, r * 1.9, r * 0.38, r * 0.18); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.translate(x + r * 0.45, ny + r * 0.1); ctx.rotate(0.15 + swing * 0.5);
  M.rrect(ctx, -r * 0.16, 0, r * 0.32, r * 0.95, r * 0.12); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// Snow-kid: a snowball with an orange beanie.
export function kid(ctx, x, y, r, { squash = 0, look = 0, mouth = 'smile' } = {}) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(1 + squash * 0.6, 1 - squash); ctx.translate(-x, -y);
  const cy = y - r;
  ctx.fillStyle = C.snow; circle(ctx, x, cy, r); ctx.fill();
  ctx.save(); circle(ctx, x, cy, r); ctx.clip(); ctx.fillStyle = C.ice; circle(ctx, x - r * 0.3, cy - r * 0.3, r * 1.1); ctx.rect(x - r * 3, cy - r * 3, r * 6, r * 6); ctx.fill('evenodd'); ctx.restore();
  ctx.strokeStyle = C.deep; ctx.lineWidth = r * 0.09; circle(ctx, x, cy, r); ctx.stroke();
  // beanie
  ctx.fillStyle = C.carrot;
  ctx.beginPath(); ctx.arc(x, cy - r * 0.35, r * 0.78, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  circle(ctx, x, cy - r * 1.18, r * 0.2); ctx.fill(); ctx.stroke();
  // face
  ctx.fillStyle = C.deep;
  for (const s of [-1, 1]) { circle(ctx, x + s * r * 0.3 + look * r * 0.12, cy + r * 0.05, r * 0.1); ctx.fill(); }
  ctx.strokeStyle = C.deep; ctx.lineWidth = r * 0.09;
  if (mouth === 'open') { ctx.beginPath(); ctx.ellipse(x + look * r * 0.1, cy + r * 0.45, r * 0.15, r * 0.13, 0, 0, TAU); ctx.fill(); }
  else { ctx.beginPath(); ctx.arc(x + look * r * 0.1, cy + r * 0.3, r * 0.22, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); }
  ctx.restore();
}

// House: bottom-centre (x, y), width w. open 0..1 swings the door (hinge left).
export function house(ctx, x, y, w, open = 0, seed = 1) {
  const h = w * 0.78, lw = w * 0.03;
  ctx.lineJoin = 'round'; ctx.strokeStyle = C.deep; ctx.lineWidth = lw;
  // walls
  ctx.fillStyle = C.dusk; ctx.fillRect(x - w / 2, y - h, w, h); ctx.strokeRect(x - w / 2, y - h, w, h);
  // window (warm)
  const wx = x + w * 0.12, wy = y - h * 0.72, ww = w * 0.26, wh = w * 0.24;
  ctx.fillStyle = C.carrot; ctx.fillRect(wx, wy, ww, wh); ctx.strokeRect(wx, wy, ww, wh);
  ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2); ctx.stroke();
  // door opening (warm light), then the door panel swinging on its left hinge
  const dw = w * 0.26, dh = h * 0.56, dx = x - w * 0.36;
  ctx.fillStyle = C.carrot; ctx.fillRect(dx, y - dh, dw, dh);
  ctx.strokeRect(dx, y - dh, dw, dh);
  const k = Math.cos(open * Math.PI * 0.5);
  if (k > 0.02) {
    ctx.fillStyle = C.deep; ctx.fillRect(dx, y - dh, dw * k, dh);
    ctx.fillStyle = C.carrot; circle(ctx, dx + dw * k * 0.8, y - dh * 0.45, lw * 0.9); ctx.fill();
  }
  // roof + snow cap
  ctx.fillStyle = C.deep;
  ctx.beginPath(); ctx.moveTo(x - w * 0.62, y - h); ctx.lineTo(x, y - h - w * 0.5); ctx.lineTo(x + w * 0.62, y - h); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = C.snow;
  ctx.beginPath(); ctx.moveTo(x - w * 0.66, y - h + lw);
  ctx.lineTo(x, y - h - w * 0.53); ctx.lineTo(x + w * 0.66, y - h + lw);
  for (let i = 0; i <= 8; i++) { const t = i / 8; ctx.lineTo(x + w * 0.66 - t * w * 1.32, y - h + lw + (i % 2 ? w * 0.07 : w * 0.02) * (0.6 + 0.4 * hash01(i, seed))); }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  // chimney
  ctx.fillStyle = C.dusk; ctx.fillRect(x + w * 0.22, y - h - w * 0.42, w * 0.13, w * 0.22); ctx.strokeRect(x + w * 0.22, y - h - w * 0.42, w * 0.13, w * 0.22);
  ctx.fillStyle = C.snow; M.rrect(ctx, x + w * 0.2, y - h - w * 0.46, w * 0.17, w * 0.06, w * 0.03); ctx.fill(); ctx.stroke();
}

export function pine(ctx, x, y, h) {
  ctx.fillStyle = C.deep; ctx.strokeStyle = C.deep; ctx.lineWidth = h * 0.02;
  for (let i = 0; i < 3; i++) {
    const w = h * (0.55 - i * 0.12), top = y - h * (0.35 + i * 0.28), base = y - h * (i * 0.25);
    ctx.fillStyle = C.deep; ctx.beginPath(); ctx.moveTo(x - w / 2, base); ctx.lineTo(x, top - h * 0.1); ctx.lineTo(x + w / 2, base); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.snow; ctx.beginPath(); ctx.moveTo(x - w * 0.22, top + h * 0.04); ctx.lineTo(x, top - h * 0.1); ctx.lineTo(x + w * 0.22, top + h * 0.04); ctx.lineTo(x + w * 0.08, top + h * 0.0); ctx.lineTo(x - w * 0.06, top + h * 0.05); ctx.closePath(); ctx.fill();
  }
}

// DJ desk made of ice blocks with two spinning records. (x, y) = top centre, w = width.
export function desk(ctx, u, x, y, w) {
  const h = w * 0.36, lw = w * 0.012;
  ctx.lineJoin = 'round'; ctx.strokeStyle = C.deep; ctx.lineWidth = lw;
  for (let i = 0; i < 3; i++) {
    const bx = x - w / 2 + (i * w) / 3, by = y + (i % 2 ? w * 0.02 : 0);
    ctx.fillStyle = C.ice; M.rrect(ctx, bx + lw, by, w / 3 - lw * 2, h, w * 0.03); ctx.fill(); ctx.stroke();
    ctx.fillStyle = C.snow; M.rrect(ctx, bx + w * 0.03, by + w * 0.025, w / 3 - w * 0.12, w * 0.03, w * 0.015); ctx.fill();
  }
  ctx.fillStyle = C.snow; M.rrect(ctx, x - w / 2 - w * 0.02, y - w * 0.035, w * 1.04, w * 0.06, w * 0.03); ctx.fill(); ctx.stroke();
  for (const s of [-1, 1]) {
    const rx = x + s * w * 0.27, ry = y - w * 0.01, rr = w * 0.15;
    ctx.save(); ctx.translate(rx, ry); ctx.scale(1, 0.32);
    ctx.fillStyle = C.deep; circle(ctx, 0, 0, rr); ctx.fill();
    ctx.strokeStyle = C.dusk; ctx.lineWidth = lw * 0.8;
    for (let g = 0.45; g < 1; g += 0.18) { circle(ctx, 0, 0, rr * g); ctx.stroke(); }
    ctx.rotate(u * 2.2 * s);
    ctx.fillStyle = C.carrot; circle(ctx, 0, 0, rr * 0.3); ctx.fill();
    ctx.fillStyle = C.snow; ctx.fillRect(-rr * 0.03, -rr * 0.3, rr * 0.06, rr * 0.3);
    ctx.restore();
  }
}

