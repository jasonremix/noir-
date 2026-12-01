// Es schneit – Kinder-Hardstyle (ZAEVEN Remix), TikTok preview 9:16. A pure function of time:
// window.seek(t) paints frame t (lib/motion.js). Timing in beats u on the remix grid (150 bpm):
// u = 0 is the first sung "schneit", the kick runs on every integer u from 12 to 59.
// docs/shotlist.md is the plan; docs/style_guide.md the look. Everything is drawn here.
import * as M from './lib/motion.js';

const { W, H, FORMAT, E, prog, lerp, clamp, springU, SPRING, wobble, font, layout, fitSize, hash01, noise1, mix, TAU, bump } = M;

const C = { night: '#0E1A3D', dusk: '#1F336E', deep: '#091230', ice: '#BFD6FF', snow: '#F7FAFF', carrot: '#FF6A13' };
const DISPLAY = 'Display', UI = 'UI';
const S = FORMAT.safe;                       // 9x16: x 72..930, y 250..1490

// Visual accents on the grid. No SFX: the score already carries every accent (kick, chops, impacts).
const HITS = [
  [0, 'SCHNEIT 1 (tag)'], [2, 'SCHNEIT 2 (tag)'], [4, 'SCHNEIT 3 (tag)'], [5, 'lines yanked up, build'],
  [12, 'DROP: snowman DJ'], [14, 'SCHNEIT swap'], [16, 'door 1 / houses'], [17, 'door 2'], [18, 'door 3'],
  [20, 'zoom out: planet'], [24, 'powder step'], [28, 'flakes bloom + SCHNEIT column'], [30, 'second bloom'],
  [32, 'flake turn'], [36, 'sled ride'], [43, 'ramp launch'], [44, 'hook: DJ in the sky'],
  [48, 'KINDER HARDSTYLE REMIX'], [52, 'ZAEVEN REMIX'], [56, 'push in'], [60, 'end: SCHNEIT!'],
];

// Lead hook notes (score.py HOOK bars 1-4) as [u, beats, midi], u relative to 44.
const HOOK = [[0, 2, 84], [2, 1, 81], [3, 2, 84], [5, 1, 81], [6, 2, 89], [8, 1, 88], [9, 1, 86], [10, 2, 84],
  [12, 1, 79], [13, 1, 84], [14, 2, 88], [16, 2, 86], [18, 1, 83], [19, 2, 86], [21, 1, 83], [22, 2, 91],
  [24, 1, 88], [25, 1, 86], [26, 2, 84], [28, 1, 83], [29, 1, 84], [30, 2, 88]].map(([e, l, m]) => [e / 2, l / 2, m]);

// ---------------------------------------------------------------- shared helpers
const frac = (x) => x - Math.floor(x);
// kick envelope: 1 on each kick, decaying within the beat
function kick(u) {
  if (u >= 12 && u < 60) return Math.exp(-frac(u) * 6);
  if (u >= -4 && u < 7) return 0.45 * Math.exp(-frac(u) * 7);   // filtered intro kick
  return 0;
}
const kickN = (u) => (u >= 12 && u < 60 ? Math.floor(u) - 12 : 0);   // kicks so far (for stepped motion)

function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, TAU); }

// A stroked, extruded glyph (sticker look): deep shadow + deep outline + fill.
function sglyph(ctx, ch, x, y, f, fillC, lw, sx = 1, sy = 1, rot = 0, outline = C.deep) {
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
function word(ctx, str, cx, base, size, fn, track = 0, family = DISPLAY, weight = 400, lw = null) {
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
function crystal(ctx, x, y, r, rot, lw, color, grow = 1, core = null) {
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
function snow(ctx, u, { n = 150, seed = 7, off, streak = 0, alpha = 1, color = C.snow, push = null, wind = 0 }) {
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

function sky(ctx, top = C.night, bottom = C.dusk) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

function stars(ctx, u, dy = 0, n = 70, seed = 3) {
  ctx.fillStyle = C.ice;
  for (let i = 0; i < n; i++) {
    const x = hash01(i, seed) * W, y = hash01(i, seed + 1) * H * 0.75 + dy;
    const tw = 0.5 + 0.5 * noise1(u * 0.7 + i * 3.1, seed + i);
    ctx.globalAlpha = 0.25 + 0.6 * tw;
    circle(ctx, x, y, 1.5 + 2.2 * hash01(i, seed + 2)); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function moon(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 2.4);
  g.addColorStop(0, 'rgba(191,214,255,0.22)'); g.addColorStop(1, 'rgba(191,214,255,0)');
  ctx.fillStyle = g; circle(ctx, x, y, r * 2.4); ctx.fill();
  ctx.fillStyle = C.snow; circle(ctx, x, y, r); ctx.fill();
  ctx.fillStyle = C.ice;
  for (const [a, b, c] of [[-0.3, -0.2, 0.18], [0.25, 0.15, 0.24], [-0.1, 0.45, 0.12], [0.4, -0.38, 0.1]]) { circle(ctx, x + a * r, y + b * r, c * r); ctx.fill(); }
}

// ---------------------------------------------------------------- cast
// Snowman. (x, y) = bottom centre; r = head radius. o: squash, tilt, eyes, mouth, armL, armR, phones, scarf swing.
function snowman(ctx, x, y, r, o = {}) {
  const { squash = 0, tilt = 0, eyes = 'open', mouth = 'smile', armL = -0.5, armR = 0.5, phones = true, swing = 0, look = 0 } = o;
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
    if (eyes === 'happy') { ctx.beginPath(); ctx.arc(x + s * ex + look * r * 0.1, ey + r * 0.05, r * 0.12, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    else { circle(ctx, x + s * ex + look * r * 0.1, ey, r * 0.11); ctx.fill(); ctx.fillStyle = C.snow; circle(ctx, x + s * ex + look * r * 0.1 + r * 0.04, ey - r * 0.04, r * 0.035); ctx.fill(); ctx.fillStyle = C.deep; }
  }
  // mouth
  if (mouth === 'open') {
    ctx.fillStyle = C.deep; ctx.beginPath(); ctx.ellipse(x, hy + r * 0.42, r * 0.2, r * 0.17, 0, 0, TAU); ctx.fill();
  } else {
    for (let i = 0; i < 5; i++) { const a = Math.PI * (0.22 + 0.14 * i); circle(ctx, x + Math.cos(a) * r * 0.48, hy + r * 0.06 + Math.sin(a) * r * 0.42, r * 0.055); ctx.fill(); }
  }
  // carrot nose
  ctx.fillStyle = C.carrot; ctx.strokeStyle = C.deep; ctx.lineWidth = lw * 0.8;
  ctx.beginPath(); ctx.moveTo(x - r * 0.02, hy - r * 0.04); ctx.lineTo(x + r * 0.78, hy + r * 0.1); ctx.lineTo(x - r * 0.02, hy + r * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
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
  ctx.fillStyle = C.carrot; ctx.strokeStyle = C.deep; ctx.lineWidth = lw;
  M.rrect(ctx, x - r * 0.95, ny - r * 0.2, r * 1.9, r * 0.38, r * 0.18); ctx.fill(); ctx.stroke();
  ctx.save(); ctx.translate(x + r * 0.45, ny + r * 0.1); ctx.rotate(0.15 + swing * 0.5);
  M.rrect(ctx, -r * 0.16, 0, r * 0.32, r * 0.95, r * 0.12); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
}

// Snow-kid: a snowball with an orange beanie.
function kid(ctx, x, y, r, { squash = 0, look = 0, mouth = 'smile' } = {}) {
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
function house(ctx, x, y, w, open = 0, seed = 1) {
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

function pine(ctx, x, y, h) {
  ctx.fillStyle = C.deep; ctx.strokeStyle = C.deep; ctx.lineWidth = h * 0.02;
  for (let i = 0; i < 3; i++) {
    const w = h * (0.55 - i * 0.12), top = y - h * (0.35 + i * 0.28), base = y - h * (i * 0.25);
    ctx.fillStyle = C.deep; ctx.beginPath(); ctx.moveTo(x - w / 2, base); ctx.lineTo(x, top - h * 0.1); ctx.lineTo(x + w / 2, base); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.snow; ctx.beginPath(); ctx.moveTo(x - w * 0.22, top + h * 0.04); ctx.lineTo(x, top - h * 0.1); ctx.lineTo(x + w * 0.22, top + h * 0.04); ctx.lineTo(x + w * 0.08, top + h * 0.0); ctx.lineTo(x - w * 0.06, top + h * 0.05); ctx.closePath(); ctx.fill();
  }
}

// DJ desk made of ice blocks with two spinning records. (x, y) = top centre, w = width.
function desk(ctx, u, x, y, w) {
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

// ---------------------------------------------------------------- S1+S2: snow night, tag, build  (u -2..12)
const TAG = ['ES SCHNEIT,', 'ES SCHNEIT,', 'ES SCHNEIT!'];
// Fall speed (px/beat at depth 1): steady, then v(1 + 36p³) through the build (p = 0..1 over u 5..11.5),
// frozen for the half beat of air before the drop. fallIntro is its exact integral, so it stays pure.
function fallIntro(u, d) {
  const v = 34;
  if (u < 5) return d * v * (u + 2);
  const p = clamp((Math.min(u, 11.5) - 5) / 6.5);
  return d * v * (7 + 6.5 * p + 58.5 * p ** 4);
}
function speedIntro(u) {
  if (u < 5 || u >= 11.5) return 34;
  const p = (u - 5) / 6.5;
  return 34 * (1 + 36 * p ** 3);
}

function sceneIntro(ctx, u) {
  const tilt = E.inOutCubic(prog(u, 5, 9));           // camera tilts up into the sky
  const freeze = u >= 11.5 && u < 12;
  sky(ctx, C.night, mix(C.dusk, C.night, tilt));
  ctx.save();
  stars(ctx, u, tilt * 380);
  moon(ctx, W * 0.78, 330 + tilt * 900, 92);
  ctx.restore();

  // the world below (hills + houses), jolted by each tag stamp, falls away on the tilt
  const jolt = [0, 2, 4].reduce((s, k) => s + 14 * wobble(u - k, 3, 7), 0);
  const wy = tilt * H * 0.9 + jolt;
  ctx.save(); ctx.translate(0, wy);
  ctx.fillStyle = mix(C.ice, C.dusk, 0.25);
  ctx.beginPath(); ctx.moveTo(0, 1500); ctx.bezierCurveTo(300, 1380, 640, 1480, W, 1400); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  [[200, 1560, 190, 3], [540, 1530, 210, 4], [870, 1570, 180, 5]].forEach(([x, y, w, s]) => house(ctx, x, y, w, 0, s));
  ctx.fillStyle = C.snow;
  ctx.beginPath(); ctx.moveTo(0, 1600); ctx.bezierCurveTo(260, 1540, 700, 1640, W, 1560); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.restore();

  // snow (pushed by the stamps), stretched into streaks as the camera flies up
  const sp = speedIntro(u);
  const fo = (d) => fallIntro(u, d);
  const push = (x, y, d) => {
    let px = 0, py = 0;
    for (let i = 0; i < 3; i++) {
      const k = Math.max(0, springU(u, 2 * i, SPRING.wobbly) * Math.exp(-Math.max(0, u - 2 * i) * 1.2));
      if (k <= 0.001) continue;
      const cy = 660 + i * 230, dx = x - W / 2, dy = y - cy, dist = Math.hypot(dx * 0.5, dy) + 1;
      const f = 140 * k * Math.exp(-dist / 260) * d;
      px += (dx / dist) * f; py += (dy / dist) * f;
    }
    return [px, py];
  };
  snow(ctx, u, { n: 170, seed: 11, off: fo, streak: freeze ? 0 : sp * 0.16, push });

  // the big crystal of the build
  if (u >= 5.4) {
    const p = prog(u, 5.4, 11.5);
    const r = 110 * (3.4 ** E.inOutCubic(p));             // log-space growth
    const ang = 0.25 * (u - 5.4) + 2.2 * p ** 3 * 6;
    const squeeze = freeze ? 1 - 0.07 * E.outCubic(prog(u, 11.5, 11.9)) : 1;
    crystal(ctx, W / 2, 860, r * squeeze, ang, 8 + 10 * p, C.snow, E.outCubic(prog(u, 5.4, 7.6)), C.dusk);
  }
  // "KINDER HARDSTYLE" pops letter by letter on the snare roll
  if (u >= 7.8) {
    const str = 'KINDER HARDSTYLE';
    const size = 84;
    word(ctx, str, W / 2, 1420, size, (j) => {
      const k = springU(u, 7.8 + j * 0.23, SPRING.bouncy);
      if (k <= 0) return null;
      return { s: k, dy: (1 - k) * 40, color: j < 6 ? C.snow : C.carrot };
    }, size * 0.12, UI, 900, 14);
  }

  // tag lines: "ES" slides in on the sung "es", "SCHNEIT" stamps on the sung word
  const size = Math.min(186, fitSize(ctx, 'ES SCHNEIT!', 400, DISPLAY, S.w, 400, 0));
  TAG.forEach((line, i) => {
    const uEs = 2 * i - 0.6, uS = 2 * i - 0.36;
    if (u < uEs) return;
    const sz = i === 2 ? size * 1.12 : size;
    const base = 720 + i * 230;
    const exit = E.inBack(prog(u, 5 + i * 0.12, 5.9 + i * 0.12), 1.6);
    if (exit >= 1) return;
    const dyExit = -exit * 1300;
    word(ctx, line, W / 2, base + dyExit, sz, (j) => {
      if (j <= 1) {                                  // "ES"
        const k = springU(u, uEs + j * 0.04, SPRING.snappy);
        return { dx: -(1 - k) * 500, rot: (1 - k) * -0.3 };
      }
      if (j === 2) return null;
      const k = springU(u, uS + (j - 3) * 0.022, SPRING.snappy);
      if (k <= 0) return null;
      const sq = 0.16 * wobble(u - (uS + 0.36 + (j - 3) * 0.022), 2.4, 5);   // landing squash, no scale undershoot
      return { s: lerp(1.9, 1, k), sx: 1 + sq, sy: 1 - sq, rot: (1 - k) * 0.25 * (j % 2 ? 1 : -1), color: line[j] === '!' ? C.carrot : C.snow };
    });
  });
}

// ---------------------------------------------------------------- S3: DROP, snowman DJ (u 12..16, and the hook)
function djStage(ctx, u, { cx = W / 2, base = 1350, r = 165, rings = true, notes = false, wide = false } = {}) {
  const k = kick(u);
  if (rings) {
    // bass pulse from the speakers: two rings per kick, expanding behind the DJ
    for (let n = 0; n < 3; n++) {
      const age = frac(u) + n;
      if (u - age < 12) continue;
      const rr = 220 + age * 520;
      ctx.strokeStyle = C.ice; ctx.globalAlpha = 0.35 * Math.max(0, 1 - age / 3);
      ctx.lineWidth = 16 * (1 - age / 3) + 2;
      circle(ctx, cx, base - r * 2.6, rr); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  const beat = Math.floor(u);
  const up = beat % 2 === 1;
  snowman(ctx, cx, base + 60, r, {
    squash: 0.09 * k, tilt: 0.08 * Math.sin(u * Math.PI) * (u >= 12 ? 1 : 0.3),
    eyes: k > 0.55 ? 'happy' : 'open', mouth: u >= 12 && frac(u / 2) < 0.25 ? 'open' : 'smile',
    armL: up ? 1.15 + 0.2 * k : -0.25, armR: up ? 0.2 : 1.2 + 0.2 * k, swing: Math.sin(u * Math.PI) * 0.6,
  });
  desk(ctx, u, cx, base + 20, wide ? 620 : 700);
}

function sceneDrop(ctx, u) {
  const k = kick(u);
  sky(ctx, C.dusk, C.night);
  ctx.save();
  M.zoomAbout(ctx, 1 + 0.018 * k, W / 2, 1000);
  stars(ctx, u, 0, 50, 9);
  snow(ctx, u, { n: 120, seed: 21, off: (d) => d * 60 * u, streak: 0 });
  djStage(ctx, u);
  ctx.restore();
  // SCHNEIT! slams: u 12 (white, -6°), u 14 (orange, +6°) knocks the first one out
  const size = Math.min(210, fitSize(ctx, 'SCHNEIT!', 400, DISPLAY, S.w * 0.98));
  for (const [u0, rot, col] of [[11.64, -0.1, C.snow], [13.64, 0.08, C.carrot]]) {
    if (u < u0) continue;
    const out = u0 < 13 ? E.inBack(prog(u, 13.62, 14.05), 1.4) : 0;
    if (out >= 1) continue;
    const kk = springU(u, u0, SPRING.bouncy);
    word(ctx, 'SCHNEIT!', W / 2 - out * 300, 540 + out * 1500, size, (j) => {
      const kj = springU(u, u0 + j * 0.02, SPRING.snappy);
      if (kj <= 0) return null;
      const sq = 0.15 * wobble(u - (u0 + 0.36 + j * 0.02), 2.4, 5);
      return { sx: 1 + sq, sy: 1 - sq, s: lerp(1.9, 1, kj) * (1 + 0.04 * k), color: j === 7 ? (col === C.snow ? C.carrot : C.snow) : col, rot: rot * kk };
    });
  }
}

// ---------------------------------------------------------------- S4+S5: houses on a tiny planet (u 16..28)
const PL = { x: W / 2, y: 1080, R: 300 };
const HOUSES = [[-0.42, 1], [0, 2], [0.42, 3]];   // angle on the planet, seed
function planetWorld(ctx, u) {
  // planet with a snow cap that grows on the kicks ("die Welt sieht wie gepudert aus")
  const { x, y, R } = PL;
  const turn = u < 20 ? 0 : -0.035 * (kickN(u) - 8 + E.outBack(clamp(frac(u) * 3), 2));
  ctx.save();
  ctx.translate(x, y); ctx.rotate(turn); ctx.translate(-x, -y);
  // planet body
  ctx.fillStyle = C.dusk; circle(ctx, x, y, R); ctx.fill();
  ctx.fillStyle = C.night;
  for (const [a, b, c] of [[-0.35, 0.3, 0.28], [0.4, 0.45, 0.2], [0.1, 0.75, 0.16], [-0.6, -0.1, 0.12]]) { circle(ctx, x + a * R, y + b * R, c * R); ctx.fill(); }
  ctx.restore();
  // powder cap in screen space (snow falls from above), stepping down on each kick from u 20
  const steps = u < 20 ? 0 : Math.min(8, kickN(u) - 8 + E.outCubic(clamp(frac(u) * 2.5)));
  const capY = y - R * 0.55 + (R * 1.6) * (steps / 8) * (u >= 27 ? 1 : 0.96);
  ctx.save(); circle(ctx, x, y, R); ctx.clip();
  ctx.fillStyle = C.snow;
  ctx.beginPath(); ctx.moveTo(x - R, y - R - 10);
  for (let i = 0; i <= 48; i++) { const t = i / 48; ctx.lineTo(x - R + t * 2 * R, capY + Math.sin(t * 9 + u) * 12 + Math.sin(t * 23) * 5); }
  ctx.lineTo(x + R, y - R - 10); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = C.deep; ctx.lineWidth = 8; circle(ctx, x, y, R); ctx.stroke();
  // houses + kids on top, rotating with the planet
  ctx.save();
  ctx.translate(x, y); ctx.rotate(turn);
  HOUSES.forEach(([a, seed], i) => {
    ctx.save(); ctx.rotate(a); ctx.translate(0, -R + 6);
    const open = clamp(springU(u, 16 + i, SPRING.bouncy) * 1.05);
    house(ctx, 0, 0, 92, open, seed);
    // the kid hops out of the door and then bounces on the kicks
    const out = springU(u, 16.15 + i, SPRING.bouncy);
    if (out > 0) {
      const hop = 30 * Math.sin(Math.PI * clamp((u - 16.15 - i) * 2.2)) * (u < 16.6 + i ? 1 : 0);
      const bounce = u >= 19 ? 12 * Math.abs(Math.sin(Math.PI * frac(u))) : 0;
      kid(ctx, -92 * 0.23 + out * 34, -hop - bounce, 15, { squash: 0.15 * kick(u), mouth: u >= 19 ? 'open' : 'smile', look: 0.6 });
    }
    ctx.restore();
  });
  // pines between the houses
  for (const a of [-0.2, 0.21, 0.62, -0.63]) { ctx.save(); ctx.rotate(a); ctx.translate(0, -R + 4); pine(ctx, 0, 0, 70); ctx.restore(); }
  ctx.restore();
}

function scenePlanet(ctx, u) {
  const k = kick(u);
  sky(ctx, C.night, C.dusk);
  // camera: close on the houses (zoom 4.2) -> the whole planet (zoom 1) -> into the white cap
  const zA = 4.2, zB = 1.3;
  let z, fy;
  if (u < 20) { z = zA; fy = PL.y - PL.R - 40; }
  else {
    const p = E.inOutCubic(prog(u, 20, 21.6));
    z = zA * (zB / zA) ** p;
    fy = lerp(PL.y - PL.R - 40, PL.y - 70, p);
  }
  if (u >= 27.2) {                                        // dive into the snow cap
    const p = E.inCubic(prog(u, 27.2, 28));
    z *= 18 ** p;
    fy = lerp(fy, PL.y - PL.R * 0.2, p);
  }
  stars(ctx, u, 0, 60, 5);
  snow(ctx, u, { n: 110, seed: 31, off: (d) => d * 55 * u });
  ctx.save();
  ctx.translate(W / 2, 960);
  ctx.scale(z * (1 + 0.015 * k), z * (1 + 0.015 * k));
  ctx.translate(-PL.x, -fy);
  planetWorld(ctx, u);
  // powder sifting down onto the planet from u 20
  if (u >= 19.6) {
    ctx.fillStyle = C.snow;
    for (let i = 0; i < 90; i++) {
      const sx = PL.x + (hash01(i, 41) - 0.5) * PL.R * 2.2;
      const sp = 90 + 60 * hash01(i, 42);
      const yy = ((hash01(i, 43) * 700 + (u - 19.6) * sp) % 700) + PL.y - PL.R - 760;
      if (yy > PL.y - PL.R + 40) continue;
      circle(ctx, sx + Math.sin(u + i) * 8, yy, 3 + 3 * hash01(i, 44)); ctx.fill();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- S6: white, flakes bloom, SCHNEIT column (u 28..36)
function sceneFlakes(ctx, u) {
  const k = kick(u);
  M.fill(ctx, C.snow);
  const dive = E.inCubic(prog(u, 35, 36));
  ctx.save();
  M.zoomAbout(ctx, (1 + 0.02 * k) * 40 ** dive, W / 2, 900);
  const ring = [];
  for (let i = 0; i < 6; i++) ring.push([W / 2 + Math.cos((i * TAU) / 6 + 0.5) * 360, 900 + Math.sin((i * TAU) / 6 + 0.5) * 520]);
  // first bloom on u 28: six around; second on u 30: the big centre one; at u 32 they turn a sixth
  const turn = E.outBack(prog(u, 32, 33), 1.2) * (TAU / 6) + E.outBack(prog(u, 34, 35), 1.2) * (TAU / 6);
  ring.forEach(([x, y], i) => {
    const g = E.outCubic(prog(u, 27.45 + i * 0.06, 28.6 + i * 0.06));
    crystal(ctx, x, y, 150 * (1 + 0.06 * k), 0.4 * u * (i % 2 ? 1 : -1) + turn, 13, i % 2 ? C.dusk : C.ice, g);
  });
  const gC = E.outCubic(prog(u, 29.7, 31.0));
  crystal(ctx, W / 2, 900, 330 * (1 + 0.05 * k), -0.25 * u + turn, 22, C.ice, gC, C.night);
  ctx.restore();
  // SCHNEIT as a column, letters popping on sixteenths; on u 30 they turn orange one by one
  if (dive < 0.5) {
    const str = 'SCHNEIT!';
    const size = 165;
    const f = font(size, 400, DISPLAY);
    [...str].forEach((ch, j) => {
      const kj = springU(u, 27.92 + j * 0.25, SPRING.bouncy);
      if (kj <= 0) return;
      const orange = u >= 29.9 + j * 0.25 || ch === '!';
      const col = orange ? C.carrot : C.deep;
      const x = j % 2 ? W / 2 + 46 : W / 2 - 46;
      const y = 380 + j * 152 - (1 - kj) * 80;
      sglyph(ctx, ch, x, y + size * 0.36, f, col, 16, kj, kj, (j % 2 ? 0.08 : -0.08) * (1 + 0.5 * kick(u)), C.deep);
    });
  }
}

// ---------------------------------------------------------------- S7: sled ride (u 36..44)
const SLOPE = 0.42;   // hill gradient (dy/dx)
function sceneSled(ctx, u) {
  const k = kick(u);
  const t = u - 36;
  const tiltY = u >= 43 ? E.inCubic(prog(u, 43.0, 44)) * 700 : 0;   // camera follows the jump upward
  M.shake(ctx, u, Math.floor(u), 9, 3, 0.07);
  sky(ctx, C.night, C.dusk);
  stars(ctx, u, tiltY * 0.3, 60, 13);
  moon(ctx, W * 0.2, 360 + tiltY * 0.3, 70);
  ctx.save(); ctx.translate(0, tiltY);
  // world scrolls: the camera rides with the sled (the hill moves up-left past it)
  const travel = 420 * t + 60 * t * t;       // px along x, accelerating
  const hillY = (x) => 1270 + (x - W / 2) * SLOPE;
  // far hills (parallax)
  ctx.fillStyle = mix(C.dusk, C.ice, 0.18);
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 40) ctx.lineTo(x, 1000 + Math.sin((x + travel * 0.25) / 180) * 50);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  // background pines (slow) on the far ridge
  for (let i = 0; i < 9; i++) {
    const x = ((i * 170 - travel * 0.3) % (W + 340) + W + 340) % (W + 340) - 170;
    pine(ctx, x, 1010 + Math.sin((x + travel * 0.25) / 180) * 50, 110 + 30 * hash01(i, 5));
  }
  // the slope
  ctx.fillStyle = C.snow;
  ctx.beginPath(); ctx.moveTo(-10, hillY(-10)); ctx.lineTo(W + 10, hillY(W + 10)); ctx.lineTo(W + 10, H); ctx.lineTo(-10, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.ice;
  ctx.beginPath(); ctx.moveTo(-10, hillY(-10) + 90); ctx.lineTo(W + 10, hillY(W + 10) + 90); ctx.lineTo(W + 10, H); ctx.lineTo(-10, H); ctx.closePath(); ctx.fill();
  // the ramp arrives from the right and launches the sled at u 43
  const sledX = W * 0.46;
  const rampX = sledX + (43 - u) * 520;
  if (rampX < W + 300 && u < 44) {
    ctx.fillStyle = C.snow; ctx.strokeStyle = C.ice; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(rampX - 260, hillY(rampX - 260)); ctx.quadraticCurveTo(rampX - 40, hillY(rampX - 40) + 10, rampX, hillY(rampX) - 120); ctx.lineTo(rampX + 30, hillY(rampX + 30)); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // foreground pines whip past (fast) on the kicks
  for (let i = 0; i < 4; i++) {
    const x = ((i * 380 + 200 - travel * 1.35) % (W + 600) + W + 600) % (W + 600) - 300;
    pine(ctx, x, hillY(x) + 160, 300 + 60 * hash01(i, 9));
  }
  ctx.restore();
  // sled + riders; hop on each kick, launch at 43 (screen space = world + camera tilt)
  const hop = 26 * Math.abs(Math.sin(Math.PI * frac(u))) * (u < 43 ? 1 : 0);
  const launch = u >= 43 ? (u - 43) : 0;
  const sx = sledX + launch * 380, sy = hillY(sledX) - hop - launch * 1200 + launch * launch * 200 + tiltY;
  const ang = Math.atan(SLOPE) - launch * 0.7;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang); ctx.scale(1.55, 1.55);
  // spray behind the sled
  ctx.fillStyle = C.snow;
  for (let i = 0; i < 26; i++) {
    const a = frac(u * 2 + hash01(i, 61));
    circle(ctx, -170 - a * 260 + hash01(i, 62) * 40, -10 - a * (60 + 90 * hash01(i, 63)) + a * a * 120, (1 - a) * 12 + 3); ctx.fill();
  }
  // riders
  kid(ctx, -120, -38, 34, { squash: 0.12 * k, mouth: 'open', look: 0.8 });
  snowman(ctx, 0, -30, 52, { squash: 0.08 * k, eyes: 'happy', mouth: 'open', armL: 1.35, armR: 1.1, swing: -0.9, phones: true });
  kid(ctx, 118, -38, 30, { squash: 0.12 * k, mouth: 'open', look: 0.8 });
  // the sled
  ctx.fillStyle = C.carrot; ctx.strokeStyle = C.deep; ctx.lineWidth = 7; ctx.lineJoin = 'round';
  M.rrect(ctx, -190, -44, 360, 36, 12); ctx.fill(); ctx.stroke();
  ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-200, 8); ctx.lineTo(170, 8); ctx.quadraticCurveTo(230, 8, 222, -42); ctx.stroke();
  for (const x of [-140, 0, 120]) { ctx.beginPath(); ctx.moveTo(x, -10); ctx.lineTo(x, 8); ctx.stroke(); }
  ctx.restore();
  // speed lines on the kicks
  ctx.strokeStyle = C.snow; ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const a = frac(u + hash01(i, 71));
    ctx.globalAlpha = 0.5 * (1 - a);
    ctx.lineWidth = 6;
    const y0 = 500 + i * 120, x0 = W + 100 - a * (W + 600);
    ctx.beginPath(); ctx.moveTo(x0, y0 + (x0 - W / 2) * SLOPE * 0.5); ctx.lineTo(x0 + 220, y0 + (x0 + 220 - W / 2) * SLOPE * 0.5); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- S8: hook, DJ in the sky + title (u 44..60), end (u 60..)
function noteFlakes(ctx, u) {
  HOOK.forEach(([b, len, m], i) => {
    const u0 = 44 + b;
    if (u < u0 - 0.05 || u > u0 + 3.6) return;
    const kj = springU(u, u0 - 0.05, SPRING.bouncy);
    const age = u - u0;
    // bars 1+3 on the left of the DJ, bars 2+4 on the right; height = pitch
    const right = Math.floor(b / 4) % 2 === 1;
    const x = (right ? 700 : 120) + ((b % 4) / 4) * 300 + 40;
    const y = 1180 - (m - 79) * 34 - age * 22;
    const s = kj * (1 - E.inCubic(prog(age, 2.2, 3.6))) * (u >= 56 ? 1.25 : 1);
    crystal(ctx, x, y, (34 + len * 18) * s, age * 0.8 + i, 8, m >= 88 ? C.carrot : C.snow, 1);
  });
}

function titleBlock(ctx, u, { y0 = 330, big = false, end = false, main = true } = {}) {
  const k = kick(u);
  const size = Math.min(big ? 200 : 170, fitSize(ctx, 'ES SCHNEIT!', 400, DISPLAY, S.w));
  if (main) word(ctx, 'ES SCHNEIT!', W / 2, y0 + size * 0.75, size, (j) => {
    const kj = springU(u, 43.72 + j * 0.03, SPRING.bouncy);
    if (kj <= 0) return null;
    return { s: kj * (1 + 0.03 * k), dy: (1 - kj) * -120, color: j === 10 ? C.carrot : C.snow };
  });
  const s2 = 56;
  word(ctx, 'KINDER HARDSTYLE REMIX', W / 2, y0 + size + 88, s2, (j) => {
    const kj = springU(u, 47.9 + j * 0.035, SPRING.snappy);
    if (kj <= 0) return null;
    return { s: 1, dy: (1 - kj) * 60, sy: kj, color: C.ice };
  }, s2 * 0.16, UI, 900, 9);
  const s3 = Math.min(82, fitSize(ctx, 'ZAEVEN REMIX', 1000, UI, S.w * 0.92, 400, 0.14));
  word(ctx, 'ZAEVEN REMIX', W / 2, y0 + size + 200, s3, (j) => {
    const kj = springU(u, 51.9 + j * 0.05, SPRING.bouncy);
    if (kj <= 0) return null;
    return { s: kj, color: C.carrot };
  }, s3 * 0.14, UI, 1000, 12);
  if (end) {
    const kc = springU(u, 61, SPRING.gentle);
    if (kc > 0) word(ctx, 'Original: Rolf Zuckowski – Es schneit', W / 2, y0 + size + 268 + (1 - kc) * 40, 34, () => ({ color: C.ice }), 0.5, UI, 800, 6);
  }
}

function sceneHook(ctx, u) {
  const k = kick(u);
  sky(ctx, C.night, C.dusk);
  stars(ctx, u, 0, 80, 23);
  moon(ctx, W * 0.84, 300, 70);
  snow(ctx, u, { n: 120, seed: 51, off: (d) => d * 50 * u });
  const push = E.inOutCubic(prog(u, 56, 59.5));
  const close = springU(u, 51.8, SPRING.gentle);          // u 52: cut in closer on the DJ
  ctx.save();
  M.zoomAbout(ctx, (1 + 0.015 * k) * (1 + 0.22 * close) * (1 + 0.08 * push), W / 2, 1420);
  // the stage rises in from below (it came up with the sled's flight)
  const rise = 1 - E.outCubic(prog(u, 43.75, 44.7));
  ctx.translate(0, rise * 700);
  // a cloud of snow under the desk
  ctx.fillStyle = C.ice;
  for (let i = 0; i < 7; i++) { circle(ctx, W / 2 - 330 + i * 110, 1560 + 20 * Math.sin(i * 2 + u * 0.3), 95 + 20 * hash01(i, 3)); ctx.fill(); }
  djStage(ctx, u, { base: 1380, r: 120, wide: true });
  // u 48: two snow-kids jump up onto the cloud and dance on the kicks
  for (const [sx, d] of [[W / 2 - 360, 0], [W / 2 + 360, 0.12]]) {
    const kk = springU(u, 47.75 + d, SPRING.bouncy);
    if (kk <= 0) continue;
    const bounce = 26 * Math.abs(Math.sin(Math.PI * frac(u)));
    kid(ctx, sx, 1545 + (1 - kk) * 320 - bounce, 58, { squash: 0.14 * k, mouth: frac(u / 2) < 0.5 ? 'open' : 'smile', look: sx < W / 2 ? 0.7 : -0.7 });
  }
  ctx.restore();
  noteFlakes(ctx, u);
  // the sled flies through, up and out (carry-over from the launch)
  if (u < 45) {
    const p = E.inQuad(prog(u, 44, 45));
    const sc = lerp(1.55, 0.5, E.outCubic(prog(u, 44, 45)));
    ctx.save(); ctx.translate(lerp(W * 0.46 + 380, W + 260, p), lerp(970, -260, p)); ctx.rotate(Math.atan(SLOPE) - 0.7 - 0.3 * p); ctx.scale(sc, sc);
    ctx.fillStyle = C.carrot; ctx.strokeStyle = C.deep; ctx.lineWidth = 8; M.rrect(ctx, -190, -44, 360, 36, 12); ctx.fill(); ctx.stroke();
    kid(ctx, -110, -38, 34, { mouth: 'open' }); snowman(ctx, 0, -30, 52, { eyes: 'happy', mouth: 'open', armL: 1.4, armR: 1.4 }); kid(ctx, 110, -38, 30, { mouth: 'open' });
    ctx.restore();
  }
  titleBlock(ctx, u);
}

function sceneEnd(ctx, u) {
  const flash = Math.exp(-(u - 60) * 5);
  sky(ctx, C.night, C.dusk);
  stars(ctx, u, 0, 80, 23);
  moon(ctx, W * 0.84, 300, 70);
  snow(ctx, u, { n: 120, seed: 51, off: (d) => d * 50 * u });
  ctx.save();
  const settle = springU(u, 60, SPRING.wobbly);
  M.zoomAbout(ctx, 1.06 - 0.06 * settle, W / 2, 1300);
  ctx.fillStyle = C.ice;
  for (let i = 0; i < 7; i++) { circle(ctx, W / 2 - 330 + i * 110, 1560 + 20 * Math.sin(i * 2 + u * 0.3), 95 + 20 * hash01(i, 3)); ctx.fill(); }
  // the snowman takes off the headphones-beat and waves
  const wave = Math.sin((u - 60) * Math.PI * 1.2);
  snowman(ctx, W / 2, 1450, 130, { squash: 0.12 * wobble(u - 60, 2, 4), eyes: 'happy', mouth: u < 61 ? 'open' : 'smile', armL: -0.2, armR: 1.5 + 0.35 * wave, swing: wave * 0.4 });
  desk(ctx, u, W / 2, 1400, 620);
  ctx.restore();
  // final SCHNEIT! slam on the chop, then the title block settles
  const size = Math.min(200, fitSize(ctx, 'ES SCHNEIT!', 400, DISPLAY, S.w));
  word(ctx, 'ES SCHNEIT!', W / 2, 330 + size * 0.75, size, (j) => {
    const kj = springU(u, 59.64 + (j > 2 ? (j - 3) * 0.02 : 0), SPRING.snappy);
    const sq = j > 2 ? 0.15 * wobble(u - 60, 2.4, 5) : 0;
    return { sx: 1 + sq, sy: 1 - sq, s: j > 2 ? lerp(1.5, 1, kj) : 1, color: j === 10 ? C.carrot : C.snow, rot: j > 2 ? (1 - kj) * 0.12 : 0 };
  });
  titleBlock(ctx, 70, { main: false, big: true });   // sub-lines, fully settled
  const kc = springU(u, 60.8, SPRING.gentle);
  if (kc > 0) {
    word(ctx, 'Original: Rolf Zuckowski – Es schneit', W / 2, 330 + size + 306 + (1 - kc) * 50, Math.min(50, fitSize(ctx, 'Original: Rolf Zuckowski – Es schneit', 800, UI, S.w)), () => ({ color: C.ice, sy: kc }), 0.4, UI, 800, 9);
  }
  if (flash > 0.01) { ctx.fillStyle = C.snow; ctx.globalAlpha = 0.85 * flash; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
}

// ---------------------------------------------------------------- the film
function draw(ctx, u) {
  if (u < 12) return sceneIntro(ctx, u);
  if (u < 16) {
    // whip down from the DJ into the houses: both shots on screen
    const p = E.inOutCubic(prog(u, 15.55, 16));
    if (p <= 0) return sceneDrop(ctx, u);
    ctx.save(); ctx.translate(0, -p * H); sceneDrop(ctx, u); ctx.restore();
    ctx.save(); ctx.translate(0, (1 - p) * H); scenePlanet(ctx, Math.max(u, 16)); ctx.restore();
    return;
  }
  if (u < 28) return scenePlanet(ctx, u);
  if (u < 36) return sceneFlakes(ctx, u);
  if (u < 44) return sceneSled(ctx, u);
  if (u < 60) return sceneHook(ctx, u);
  return sceneEnd(ctx, u);
}

// film grain + a soft vignette, after the motion-blur accumulation
function post(ctx, u) {
  const g = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.35, W / 2, H * 0.5, H * 0.78);
  g.addColorStop(0, 'rgba(9,18,48,0)'); g.addColorStop(1, 'rgba(9,18,48,0.38)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  const seed = Math.floor(u * 15);
  ctx.globalAlpha = 0.035;
  for (let i = 0; i < 260; i++) ctx.fillRect(hash01(i, seed) * W, hash01(i, seed + 7) * H, 2, 2);
  ctx.globalAlpha = 1;
}

M.film({
  fonts: [font(100, 400, DISPLAY), font(40, 900, UI), font(40, 800, UI), font(40, 1000, UI)],
  hits: HITS,
  samples: (t) => 8,
  draw,
  post,
});
