// ios.js: iOS dark-mode parts for a 1080x1920 frame, drawn in pt and scaled by P = 1080 / 393.
// No Apple artwork or marks: the glyphs are plain vector shapes written here, the face is Inter.
import { clamp, lerp } from './motion.js';

export const PW = 393;
export const P = 1080 / PW;                 // px per pt
export const F = (size, weight = 400, fam = 'UI') => `${weight} ${Math.round(size)}px ${fam}`;
export const GOLD = '#F2C46D';

export function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }

// ------------------------------------------------------------------ status bar + home indicator (pt)
export function statusBar(ctx, time = '02:47', alpha = 1) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.scale(P, P);
  ctx.fillStyle = '#fff'; ctx.font = F(17, 600); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(time, 64, 27.5);
  const w = PW, y = 0;
  const bx = w - 108;
  for (let i = 0; i < 4; i++) { rr(ctx, bx + i * 5.2, y + 33 - (4 + i * 2.6), 3.4, 4 + i * 2.6, 1); ctx.fill(); }
  ctx.lineWidth = 2.2; ctx.strokeStyle = '#fff'; ctx.lineCap = 'round';
  const wx = w - 74, wy = y + 33.5;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(wx, wy, 3 + i * 3.6, -Math.PI * 0.75, -Math.PI * 0.25); ctx.stroke(); }
  ctx.beginPath(); ctx.arc(wx, wy - 0.4, 1.4, 0, 7); ctx.fill();
  const ax = w - 56;
  const ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * 0.4; ctx.lineWidth = 1; rr(ctx, ax, y + 21.5, 25, 12, 3.6); ctx.stroke();
  rr(ctx, ax + 26.2, y + 25.5, 1.6, 4, 0.8); ctx.fill(); ctx.globalAlpha = ga;
  rr(ctx, ax + 2, y + 23.5, 13, 8, 2); ctx.fill();
  ctx.restore();
}
export function homeIndicator(ctx, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= 0.8 * alpha; ctx.fillStyle = '#fff';
  rr(ctx, 540 - 67 * P, 1920 - 9 * P, 134 * P, 5 * P, 2.5 * P); ctx.fill(); ctx.restore();
}

// ------------------------------------------------------------------ glass (px)
// backdrop: a canvas the size of the frame holding what lies behind. pathFn builds the shape.
let _gl = null;
export function glass(ctx, backdrop, pathFn, { tint = 'rgba(22,24,30,0.55)', blur = 6, edge = 0.1 } = {}) {
  ctx.save();
  pathFn(ctx);
  ctx.clip();
  if (backdrop) {
    const q = 6, gw = Math.ceil(backdrop.width / q), gh = Math.ceil(backdrop.height / q);
    if (!_gl) _gl = document.createElement('canvas');
    if (_gl.width !== gw || _gl.height !== gh) { _gl.width = gw; _gl.height = gh; }
    const g = _gl.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, gw, gh);
    g.filter = `blur(${blur}px) saturate(1.4)`; g.drawImage(backdrop, 0, 0, gw, gh); g.filter = 'none';
    const m = ctx.getTransform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(_gl, 0, 0, backdrop.width, backdrop.height);
    ctx.setTransform(m);
  }
  ctx.fillStyle = tint; ctx.fillRect(-4000, -4000, 9000, 9000);
  ctx.restore();
  if (edge > 0) { ctx.save(); pathFn(ctx); ctx.strokeStyle = `rgba(255,255,255,${edge})`; ctx.lineWidth = 2; ctx.stroke(); ctx.restore(); }
}

// ------------------------------------------------------------------ transport glyphs (px, centred)
export const glyphs = {
  play(ctx, x, y, s, c) {
    ctx.save(); ctx.fillStyle = c; ctx.beginPath();
    ctx.moveTo(x - s * 0.32, y - s * 0.42); ctx.lineTo(x + s * 0.46, y); ctx.lineTo(x - s * 0.32, y + s * 0.42); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = s * 0.12; ctx.strokeStyle = c; ctx.stroke(); ctx.fill(); ctx.restore();
  },
  pause(ctx, x, y, s, c) {
    ctx.save(); ctx.fillStyle = c;
    rr(ctx, x - s * 0.36, y - s * 0.44, s * 0.24, s * 0.88, s * 0.06); ctx.fill();
    rr(ctx, x + s * 0.12, y - s * 0.44, s * 0.24, s * 0.88, s * 0.06); ctx.fill(); ctx.restore();
  },
  skip(ctx, x, y, s, c, dir = 1) {          // two triangles, dir 1 = forward
    ctx.save(); ctx.fillStyle = c; ctx.translate(x, y); ctx.scale(dir, 1);
    for (const o of [-0.42, 0.02]) {
      ctx.beginPath(); ctx.moveTo(o * s, -s * 0.3); ctx.lineTo((o + 0.44) * s, 0); ctx.lineTo(o * s, s * 0.3); ctx.closePath();
      ctx.lineJoin = 'round'; ctx.lineWidth = s * 0.08; ctx.strokeStyle = c; ctx.stroke(); ctx.fill();
    }
    ctx.restore();
  },
};
// play/pause cross-morph: k 0 = pause (playing), 1 = play (stopped)
export function playPause(ctx, x, y, s, c, k) {
  if (k < 1) { ctx.save(); ctx.globalAlpha *= 1 - k; glyphs.pause(ctx, x, y, s * (1 - 0.3 * k), c); ctx.restore(); }
  if (k > 0) { ctx.save(); ctx.globalAlpha *= k; glyphs.play(ctx, x, y, s * (0.7 + 0.3 * k), c); ctx.restore(); }
}

// ------------------------------------------------------------------ scrubber (px)
export function scrubber(ctx, x, y, w, frac, left, right, { h = 10, alpha = 1, font = F(26, 500) } = {}) {
  ctx.save(); ctx.globalAlpha *= alpha;
  rr(ctx, x, y - h / 2, w, h, h / 2); ctx.fillStyle = 'rgba(255,255,255,0.28)'; ctx.fill();
  rr(ctx, x, y - h / 2, Math.max(h, w * clamp(frac)), h, h / 2); ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fill();
  ctx.font = font; ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.textBaseline = 'top';
  ctx.textAlign = 'left'; ctx.fillText(left, x, y + h + 10);
  ctx.textAlign = 'right'; ctx.fillText(right, x + w, y + h + 10);
  ctx.restore();
}
export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ------------------------------------------------------------------ Dynamic Island (px)
// e: 0 = idle pill, c: 0..1 compact live activity (art left, bars right), x: 0..1 expanded activity.
// The expanded rect drops down into the safe area so TikTok's header never covers its text.
export function island(ctx, { c = 0, x = 0, art = null, bars = null, draw = null, ca = null } = {}) {
  const idle = [540 - 63 * P, 11 * P, 126 * P, 37 * P];
  const comp = [540 - 118 * P, 11 * P, 236 * P, 37 * P];
  const exp = [34, 24, 1012, 420];
  let r = idle.map((v, i) => lerp(v, comp[i], c));
  r = r.map((v, i) => lerp(v, exp[i], x));
  const rad = lerp(18.5 * P, 96, x);
  ctx.save();
  rr(ctx, r[0], r[1], r[2], r[3], rad);
  ctx.fillStyle = '#000'; ctx.fill();
  ctx.clip();
  // compact contents
  const cA = c * (1 - clamp(x * 3));
  if (cA > 0.02) {
    ctx.globalAlpha = cA;
    const h = r[3];
    if (art) { ctx.save(); rr(ctx, r[0] + 0.22 * h, r[1] + 0.2 * h, 0.6 * h, 0.6 * h, 0.14 * h); ctx.clip(); ctx.drawImage(art, r[0] + 0.22 * h, r[1] + 0.2 * h, 0.6 * h, 0.6 * h); ctx.restore(); }
    if (bars) {
      const n = 5, bw = 0.075 * h, gap = 0.06 * h, bx = r[0] + r[2] - 0.28 * h - n * (bw + gap);
      ctx.fillStyle = GOLD;
      for (let i = 0; i < n; i++) { const bh = h * (0.12 + 0.42 * clamp(bars[i])); rr(ctx, bx + i * (bw + gap), r[1] + h / 2 - bh / 2, bw, bh, bw / 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }
  const da = ca ?? clamp((x - 0.35) / 0.4);
  if (x > 0.02 && draw && da > 0.01) { ctx.globalAlpha = da; draw(ctx, r); }
  ctx.restore();
}
