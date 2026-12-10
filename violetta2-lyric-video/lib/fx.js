// fx.js: light, haze and type sprites for Violetta 2. Everything here is built ONCE in init() from
// seeded noise (never Math.random), then drawn per frame with drawImage, which is cheap in software
// Chromium. A film frame stays a pure function of time: sprites are constants, not state.
import { mulberry32, clamp } from './motion.js';

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const rgba = (h, a) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})`; };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ value noise (seeded)
function makeNoise(seed) {
  const R = mulberry32(seed), P = new Float32Array(256 * 256);
  for (let i = 0; i < P.length; i++) P[i] = R();
  const at = (x, y) => P[((y & 255) << 8) | (x & 255)];
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}
function fbm(n, x, y, oct = 5) {
  let s = 0, a = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) { s += a * n(x * f + o * 17.3, y * f - o * 9.1); norm += a; a *= 0.5; f *= 2.03; }
  return s / norm;
}

// A soft cloud: fBm thresholded, faded to nothing at the edges so it never shows a border.
export function cloud(size, seed, { scale = 3.2, lo = 0.38, hi = 0.82, gamma = 1.5, color = '#B9A0F2', color2 = null, edge = 0.5, oct = 5 } = {}) {
  const c = cv(size, size), x = c.getContext('2d'), img = x.createImageData(size, size), d = img.data;
  const n = makeNoise(seed), n2 = makeNoise(seed + 101);
  const A = rgb(color), B = color2 ? rgb(color2) : A;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size, v = j / size;
    // domain warp: smoke curls instead of blobs
    const wx = fbm(n2, u * 2.1, v * 2.1, 3) - 0.5, wy = fbm(n2, u * 2.1 + 5.2, v * 2.1 + 1.3, 3) - 0.5;
    const f = fbm(n, u * scale + wx * 1.6, v * scale + wy * 1.6, oct);
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    const a = smooth(lo, hi, f) ** gamma * (1 - smooth(edge, 1, r));
    const m = clamp(fbm(n2, u * 1.7 + 3, v * 1.7, 2) * 1.6 - 0.3);
    const k = (j * size + i) * 4;
    d[k] = A[0] + (B[0] - A[0]) * m; d[k + 1] = A[1] + (B[1] - A[1]) * m; d[k + 2] = A[2] + (B[2] - A[2]) * m;
    d[k + 3] = a * 255;
  }
  x.putImageData(img, 0, 0);
  return c;
}

// Radial glow: a gaussian-ish falloff with a bright core.
export function glow(r, color = '#F8F5FF', core = 0.18) {
  const c = cv(r * 2, r * 2), x = c.getContext('2d');
  const g = x.createRadialGradient(r, r, 0, r, r, r);
  g.addColorStop(0, rgba(color, 1));
  g.addColorStop(core, rgba(color, 0.55));
  g.addColorStop(0.45, rgba(color, 0.14));
  g.addColorStop(0.75, rgba(color, 0.035));
  g.addColorStop(1, rgba(color, 0));
  x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
  return c;
}

// Bokeh disc (an out-of-focus light): flat body, slightly brighter rim, soft edge.
export function bokeh(r, color = '#DCCCFF') {
  const c = cv(r * 2 + 4, r * 2 + 4), x = c.getContext('2d'), m = r + 2;
  const g = x.createRadialGradient(m, m, 0, m, m, r);
  g.addColorStop(0, rgba(color, 0.32)); g.addColorStop(0.78, rgba(color, 0.4));
  g.addColorStop(0.92, rgba(color, 0.55)); g.addColorStop(1, rgba(color, 0));
  x.fillStyle = g; x.beginPath(); x.arc(m, m, r, 0, Math.PI * 2); x.fill();
  return c;
}

// Light streak: bright head at the right end, long tail to the left; thin core + wide glow.
export function streak(len = 1024, h = 64, color = '#DCCCFF') {
  const c = cv(len, h), x = c.getContext('2d'), img = x.createImageData(len, h), d = img.data;
  const [r, g, b] = rgb(color), cy = (h - 1) / 2;
  for (let i = 0; i < len; i++) {
    const p = i / (len - 1);
    const along = p ** 2.2 * (1 - smooth(0.965, 1, p));
    for (let j = 0; j < h; j++) {
      const dy = j - cy;
      const core = Math.exp(-(dy * dy) / (2 * 1.1 * 1.1)), wide = Math.exp(-(dy * dy) / (2 * (h / 7) ** 2));
      const a = clamp(along * (core + 0.28 * wide));
      const white = core * along;
      const k = (j * len + i) * 4;
      d[k] = r + (255 - r) * white; d[k + 1] = g + (255 - g) * white; d[k + 2] = b + (255 - b) * white; d[k + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

// Anamorphic flare: a long horizontal line of light (the lens look of a car's headlight at night).
export function flare(w = 1600, h = 90, color = '#B9A0F2') {
  const c = cv(w, h), x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
  const [r, g, b] = rgb(color), cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (let i = 0; i < w; i++) {
    const dx = Math.abs(i - cx) / cx, along = (1 - dx) ** 2.4;
    for (let j = 0; j < h; j++) {
      const dy = (j - cy) / cy, a = clamp(along * (Math.exp(-dy * dy * 90) + 0.25 * Math.exp(-dy * dy * 9)));
      const k = (j * w + i) * 4;
      d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = a * 255;
    }
  }
  x.putImageData(img, 0, 0);
  return c;
}

// Film grain tiles (seeded), added with 'lighter' at low level: dithers 8-bit violet gradients.
export function grainTiles(n = 4, size = 256, amp = 7, seed = 77) {
  const out = [];
  for (let t = 0; t < n; t++) {
    const R = mulberry32(seed + t * 31), c = cv(size, size), x = c.getContext('2d'), img = x.createImageData(size, size), d = img.data;
    for (let k = 0; k < d.length; k += 4) {
      const v = Math.round((R() + R() + R()) / 3 * amp);
      d[k] = v; d[k + 1] = v; d[k + 2] = Math.round(v * 1.1); d[k + 3] = 255;
    }
    x.putImageData(img, 0, 0); out.push(c);
  }
  return out;
}

export function vignette(W, H, color = '#06030B', strength = 0.72) {
  const c = cv(W, H), x = c.getContext('2d');
  const g = x.createRadialGradient(W / 2, H * 0.52, H * 0.32, W / 2, H * 0.52, Math.hypot(W, H) * 0.58);
  g.addColorStop(0, rgba(color, 0)); g.addColorStop(0.6, rgba(color, strength * 0.35)); g.addColorStop(1, rgba(color, strength));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  return c;
}

// ------------------------------------------------------------------ type sprites
// A word rendered once (dark underlay for contrast, coloured glow, crisp face), cached by its look.
const SPR = new Map();
export function wordSprite(str, f, { fill = '#F8F5FF', glow = null, glowBlur = 22, track = 0, blur = 0, shade = 0.55, grad = null } = {}) {
  const key = [str, f, fill, glow, glowBlur, track, blur, shade, grad && grad.join()].join('|');
  if (SPR.has(key)) return SPR.get(key);
  const probe = cv(8, 8).getContext('2d');
  probe.font = f; probe.letterSpacing = `${track}px`;
  const m = probe.measureText(str);
  const pad = Math.ceil(glowBlur * 1.6 + blur * 3 + 10);
  const left = Math.max(0, m.actualBoundingBoxLeft), right = Math.max(m.width, m.actualBoundingBoxRight);
  const asc = m.actualBoundingBoxAscent, desc = m.actualBoundingBoxDescent;
  const c = cv(left + right + pad * 2, asc + desc + pad * 2), x = c.getContext('2d');
  const ox = pad + left, oy = pad + asc;
  x.font = f; x.letterSpacing = `${track}px`; x.textBaseline = 'alphabetic';
  if (blur) x.filter = `blur(${blur}px)`;
  const paint = () => {
    if (!grad) return fill;
    const g = x.createLinearGradient(0, oy - asc, 0, oy + desc);
    grad.forEach((col, i) => g.addColorStop(i / (grad.length - 1), col));
    return g;
  };
  // dark underlay: an opaque ground-coloured pass whose shadow darkens what is behind the word
  // (the face passes below cover the pass itself)
  if (shade > 0) { x.shadowColor = `rgba(6,3,11,${shade})`; x.shadowBlur = glowBlur * 1.3; x.fillStyle = '#06030B'; x.fillText(str, ox, oy); }
  if (glow) { x.shadowColor = glow; x.shadowBlur = glowBlur; x.fillStyle = paint(); x.fillText(str, ox, oy); }
  x.shadowBlur = 0; x.shadowColor = 'transparent'; x.fillStyle = paint(); x.fillText(str, ox, oy);
  const s = { c, ox, oy, adv: m.width - track, asc, desc };
  SPR.set(key, s);
  return s;
}
// Draw a sprite with its baseline-left at (x, y), scaled about (x + adv/2, y - asc/2).
export function drawSprite(ctx, s, x, y, { alpha = 1, scale = 1, sx = 1, sy = 1, rot = 0 } = {}) {
  if (alpha <= 0.002) return;
  const kx = scale * sx, ky = scale * sy;
  if (Math.abs(kx) < 1e-3 || Math.abs(ky) < 1e-3) return;
  const px = x + s.adv / 2, py = y - s.asc / 2;
  ctx.save();
  ctx.globalAlpha = alpha * ctx.globalAlpha;
  ctx.translate(px, py); if (rot) ctx.rotate(rot); ctx.scale(kx, ky); ctx.translate(-px, -py);
  ctx.drawImage(s.c, x - s.ox, y - s.oy);
  ctx.restore();
}
