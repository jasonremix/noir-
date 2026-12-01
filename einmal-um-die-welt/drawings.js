// drawings.js: the chalk doodles, as polylines (arrays of [x, y]) in local coordinates.
// Each builder returns an array of strokes; chalkSet() draws them in order (the write-on order).
import { ellipsePts, linePts, polyPts, rrectPts, transformPts } from './chalk.js';

const D2R = Math.PI / 180;

// ------------------------------------------------------------------ globe
// Very rough continent outlines, [lon, lat] degrees: a chalk sketch, not a map.
const LAND = [
  // North America
  [[-168, 66], [-162, 70], [-140, 70], [-128, 70], [-115, 68], [-95, 72], [-80, 73], [-65, 62], [-60, 55], [-55, 50], [-66, 44], [-70, 41], [-76, 35], [-81, 31], [-80, 25], [-82, 27], [-85, 30], [-90, 29], [-97, 26], [-97, 21], [-95, 18], [-90, 21], [-87, 21], [-88, 16], [-83, 10], [-79, 8], [-82, 8], [-86, 12], [-92, 14], [-100, 17], [-105, 20], [-110, 24], [-112, 30], [-117, 32], [-120, 35], [-124, 40], [-124, 46], [-128, 51], [-135, 58], [-145, 60], [-153, 58], [-160, 56], [-165, 60], [-168, 66]],
  // Greenland
  [[-45, 60], [-40, 65], [-22, 70], [-20, 78], [-35, 83], [-60, 82], [-70, 77], [-55, 68], [-45, 60]],
  // South America
  [[-80, 8], [-75, 11], [-62, 11], [-52, 5], [-35, -5], [-38, -13], [-40, -22], [-48, -27], [-53, -33], [-58, -38], [-63, -41], [-65, -47], [-68, -52], [-70, -55], [-74, -50], [-74, -42], [-72, -30], [-70, -18], [-76, -14], [-81, -5], [-80, 0], [-78, 4], [-80, 8]],
  // Europe
  [[-10, 36], [-9, 43], [-2, 44], [-5, 48], [0, 49], [2, 51], [5, 53], [8, 54], [8, 57], [10, 59], [5, 62], [14, 68], [20, 70], [28, 71], [40, 67], [45, 68], [60, 69], [60, 55], [50, 45], [40, 42], [28, 41], [26, 38], [22, 40], [19, 42], [13, 45], [16, 38], [10, 44], [3, 43], [-1, 37], [-6, 36], [-10, 36]],
  // Africa
  [[-17, 21], [-17, 15], [-12, 8], [-8, 4], [0, 5], [8, 4], [9, 0], [13, -5], [12, -17], [15, -27], [18, -34], [26, -34], [33, -27], [35, -20], [40, -15], [40, -5], [43, 0], [51, 11], [43, 12], [38, 18], [33, 28], [32, 31], [25, 32], [20, 31], [10, 34], [10, 37], [0, 36], [-6, 35], [-10, 30], [-17, 21]],
  // Asia
  [[40, 42], [50, 45], [60, 55], [60, 69], [80, 73], [100, 77], [120, 73], [140, 72], [160, 70], [180, 68], [178, 62], [165, 60], [160, 52], [142, 54], [140, 48], [130, 42], [122, 40], [122, 30], [120, 24], [110, 20], [108, 12], [104, 10], [100, 14], [98, 8], [100, 3], [98, 16], [92, 22], [88, 22], [80, 15], [77, 8], [73, 20], [67, 25], [57, 25], [56, 27], [50, 30], [48, 29], [52, 24], [56, 22], [59, 22], [55, 17], [44, 12], [42, 16], [35, 28], [35, 36], [28, 37], [28, 41], [40, 42]],
  // Australia
  [[114, -22], [114, -34], [118, -35], [124, -34], [132, -31], [138, -35], [141, -38], [147, -39], [150, -37], [153, -30], [153, -25], [146, -19], [142, -11], [136, -12], [131, -12], [126, -14], [122, -18], [114, -22]],
  // UK, Japan, Indonesia, Madagascar
  [[-5, 50], [1, 51], [2, 53], [-2, 56], [-3, 58], [-6, 58], [-5, 55], [-3, 54], [-5, 52], [-5, 50]],
  [[130, 31], [135, 34], [140, 36], [141, 41], [140, 38], [136, 36], [132, 34], [130, 31]],
  [[95, 5], [105, -6], [115, -8], [120, -9], [125, -8], [118, -4], [110, 1], [105, 2], [95, 5]],
  [[44, -25], [47, -25], [50, -15], [48, -13], [44, -17], [44, -25]],
];
function densifyLL(poly, step = 2.5) {
  const out = [];
  for (let i = 0; i < poly.length - 1; i++) {
    const [a, b] = [poly[i], poly[i + 1]];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  out.push(poly[poly.length - 1]);
  return out;
}
const LAND_D = LAND.map((p) => densifyLL(p));
const GRID_LL = [];
for (const lat of [-60, -30, 0, 30, 60]) { const p = []; for (let lon = -180; lon <= 180; lon += 4) p.push([lon, lat]); GRID_LL.push(p); }
for (let lon = -180; lon < 180; lon += 30) { const p = []; for (let lat = -88; lat <= 88; lat += 4) p.push([lon, lat]); GRID_LL.push(p); }

// orthographic projection; splits polylines where they go round the back
export function projectLL(polys, cx, cy, R, lon0, lat0) {
  const out = [];
  const s0 = Math.sin(lat0 * D2R), c0 = Math.cos(lat0 * D2R);
  for (const poly of polys) {
    let cur = null;
    for (const [lon, lat] of poly) {
      const l = (lon - lon0) * D2R, f = lat * D2R;
      const cosc = s0 * Math.sin(f) + c0 * Math.cos(f) * Math.cos(l);
      if (cosc <= 0.02) { if (cur && cur.length > 1) out.push(cur); cur = null; continue; }
      const x = cx + R * Math.cos(f) * Math.sin(l);
      const y = cy - R * (c0 * Math.sin(f) - s0 * Math.cos(f) * Math.cos(l));
      if (!cur) cur = [];
      cur.push([x, y]);
    }
    if (cur && cur.length > 1) out.push(cur);
  }
  return out;
}
export function project1(lon, lat, cx, cy, R, lon0, lat0) {
  const s0 = Math.sin(lat0 * D2R), c0 = Math.cos(lat0 * D2R);
  const l = (lon - lon0) * D2R, f = lat * D2R;
  const cosc = s0 * Math.sin(f) + c0 * Math.cos(f) * Math.cos(l);
  return [cx + R * Math.cos(f) * Math.sin(l), cy - R * (c0 * Math.sin(f) - s0 * Math.cos(f) * Math.cos(l)), cosc];
}
// globe parts: outline (start at the top, clockwise), land, grid
export function globe(cx, cy, R, lon0 = 10, lat0 = 18) {
  return {
    outline: [ellipsePts(cx, cy, R, R, -Math.PI / 2, Math.PI * 1.5, 120)],
    land: projectLL(LAND_D, cx, cy, R * 0.985, lon0, lat0),
    grid: projectLL(GRID_LL, cx, cy, R * 0.99, lon0, lat0),
  };
}

// ------------------------------------------------------------------ plane (top view, nose to +x), unit ~100
const PLANE = [
  [[-48, -6], [30, -7], [44, -4], [52, 0], [44, 4], [30, 7], [-48, 6], [-53, 0], [-48, -6]],
  [[6, -7], [-10, -52], [-21, -52], [-12, -7]],
  [[6, 7], [-10, 52], [-21, 52], [-12, 7]],
  [[-36, -6], [-46, -21], [-53, -21], [-48, -6]],
  [[-36, 6], [-46, 21], [-53, 21], [-48, 6]],
];
export function plane(x, y, size = 1, rot = 0) {
  return PLANE.map((s) => transformPts(polyPts(s, false, 3), { x, y, s: size, r: rot }));
}

// ------------------------------------------------------------------ banknote (w wide), centred at 0,0
export function bill(w) {
  const h = w * 0.5;
  return [
    rrectPts(-w / 2, -h / 2, w, h, w * 0.04),
    rrectPts(-w / 2 + w * 0.06, -h / 2 + h * 0.12, w * 0.88, h * 0.76, w * 0.02),
    ellipsePts(0, 0, h * 0.3, h * 0.3, 0, Math.PI * 2, 40),
  ];
}

// ------------------------------------------------------------------ suitcase (w wide), base-centre at 0,0
export function suitcase(w, open = 0) {
  const h = w * 0.68;
  const lid = open * 0.9;   // lid angle (rad), hinged at the back top edge
  const body = rrectPts(-w / 2, -h, w, h, w * 0.07);
  const handle = polyPts([[-w * 0.15, -h], [-w * 0.15, -h - w * 0.12], [w * 0.15, -h - w * 0.12], [w * 0.15, -h]], false, 3);
  const straps = [linePts(-w * 0.28, -h, -w * 0.28, 0, 6), linePts(w * 0.28, -h, w * 0.28, 0, 6)];
  const out = [body, ...straps, handle];
  if (lid > 0) {
    // open lid drawn as a rotated rectangle above the body
    const lidR = rrectPts(-w / 2, -h * 0.35, w, h * 0.35, w * 0.05);
    out.push(transformPts(lidR, { x: 0, y: -h, r: -lid, sx: 1, sy: 1 }).map(([x, y]) => [x, y]));
  }
  return out;
}

// ------------------------------------------------------------------ toothbrush (length L), centred
export function toothbrush(L) {
  const hw = L * 0.035;
  const handle = rrectPts(-L / 2, -hw, L * 0.78, hw * 2, hw);
  const head = rrectPts(L * 0.3, -hw * 1.1, L * 0.2, hw * 2.2, hw * 0.8);
  const bristles = [];
  for (let i = 0; i < 7; i++) {
    const x = L * 0.32 + i * L * 0.026;
    bristles.push(linePts(x, -hw * 1.1, x, -hw * 1.1 - L * 0.08, 3));
  }
  return [handle, head, ...bristles];
}

// ------------------------------------------------------------------ dotted route (returns dash strokes along a path)
export function dashes(pts, dash = 18, gap = 16) {
  const out = []; let cur = [], acc = 0, on = true;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    let segL = Math.hypot(b[0] - a[0], b[1] - a[1]), t = 0;
    while (segL - t > 1e-6) {
      const lim = on ? dash : gap, take = Math.min(lim - acc, segL - t);
      const p0 = [a[0] + (b[0] - a[0]) * (t / segL), a[1] + (b[1] - a[1]) * (t / segL)];
      t += take; acc += take;
      const p1 = [a[0] + (b[0] - a[0]) * (t / segL), a[1] + (b[1] - a[1]) * (t / segL)];
      if (on) { if (!cur.length) cur.push(p0); cur.push(p1); }
      if (acc >= lim - 1e-6) { if (on && cur.length > 1) out.push(cur); cur = []; acc = 0; on = !on; }
    }
  }
  if (on && cur.length > 1) out.push(cur);
  return out;
}

// ------------------------------------------------------------------ helpers
function quad(p0, c, p1, n = 14) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = (1 - t) ** 2, b = 2 * (1 - t) * t, d = t * t;
    out.push([a * p0[0] + b * c[0] + d * p1[0], a * p0[1] + b * c[1] + d * p1[1]]);
  }
  return out;
}
const rect = (x0, y0, x1, y1) => polyPts([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], false, 3);
const circ = (x, y, r, n = 36) => ellipsePts(x, y, r, r, -Math.PI / 2, Math.PI * 1.5, n);

// ------------------------------------------------------------------ hand (pointing +x, thumb up), unit ~ 1 = 1 px at size 1
const HAND = [[-110, -32], [-30, -36], [-8, -66], [12, -82], [28, -76], [24, -60], [10, -40], [40, -40], [98, -40], [110, -32], [100, -22], [46, -21],
  [108, -19], [120, -9], [110, 1], [46, 1], [102, 4], [112, 13], [102, 23], [44, 22], [90, 26], [98, 34], [88, 42], [34, 44], [0, 50], [-110, 42]];
export function hand(x, y, size = 1, mirror = false) {
  return [transformPts(polyPts(HAND, false, 2), { x, y, s: size, sx: mirror ? -1 : 1 })];
}

// ------------------------------------------------------------------ price tag hanging from (x, y) by a string, swinging by rot
export function priceTag(x, y, size, rot) {
  const L = 90 * size, w = 120 * size, h = 70 * size;
  const tag = polyPts([[0, 0], [w * 0.28, -h / 2], [w, -h / 2], [w, h / 2], [w * 0.28, h / 2], [0, 0]], false, 4);
  const local = [linePts(0, 0, 0, L, 4), ...[tag, circ(w * 0.2, 0, 7 * size, 14)].map((s) => transformPts(s, { x: 0, y: L, r: Math.PI / 2 }))];
  return local.map((s) => transformPts(s, { x, y, r: rot }));
}

// ------------------------------------------------------------------ flat world map (equirectangular), centred, w wide
export function flatMap(cx, cy, w) {
  return LAND_D.map((poly) => poly.map(([lon, lat]) => [cx + (lon / 180) * (w / 2), cy - (lat / 90) * (w / 4)]));
}
export const mapXY = (lon, lat, cx, cy, w) => [cx + (lon / 180) * (w / 2), cy - (lat / 90) * (w / 4)];

// ------------------------------------------------------------------ small icons (base-centre at x, y)
export function pin(x, y, s = 1) {
  const r = 22 * s;
  const head = ellipsePts(x, y - 2.1 * r, r, r, Math.PI * 0.82, Math.PI * 2.18, 30);
  return [[[x, y], ...head, [x, y]], circ(x, y - 2.1 * r, r * 0.35, 12)];
}
export function house(x, y, s = 1) {
  const w = 60 * s, h = 46 * s;
  return [polyPts([[x - w / 2, y], [x - w / 2, y - h], [x, y - h - 34 * s], [x + w / 2, y - h], [x + w / 2, y], [x - w / 2, y]], false, 3),
    rect(x - 9 * s, y, x + 9 * s, y - 24 * s)];
}
// stick figure; pose: 'stand' | 'sit'; arm: angle of the free arm; reach: which side the hand-holding arm goes (1 right, -1 left)
export function figure(x, y, s = 1, { pose = 'stand', reach = 1, wave = 0, swing = 0 } = {}) {
  const head = circ(x, y - 165 * s, 26 * s, 26);
  const neck = y - 139 * s, hip = y - 70 * s;
  const body = linePts(x, neck, x, hip, 4);
  const armR = linePts(x, neck + 22 * s, x + reach * 58 * s, neck + 62 * s, 3);
  const armL = linePts(x, neck + 22 * s, x - reach * 46 * s, neck + 50 * s - wave * 70 * s, 3);
  const legs = pose === 'sit'
    ? [polyPts([[x, hip], [x + 52 * s, hip + 4 * s], [x + (58 + 16 * swing) * s, hip + 62 * s]], false, 3), polyPts([[x, hip], [x + 40 * s, hip + 14 * s], [x + (40 - 14 * swing) * s, hip + 70 * s]], false, 3)]
    : [linePts(x, hip, x - 30 * s, y, 3), linePts(x, hip, x + 30 * s, y, 3)];
  return [head, body, armR, armL, ...legs];
}
export function safe(x, y, s = 1, dial = 0) {
  const w = 230 * s, h = 230 * s;
  const out = [rect(x - w / 2, y - h, x + w / 2, y), rect(x - w / 2 + 18 * s, y - h + 18 * s, x + w / 2 - 18 * s, y - 18 * s),
    circ(x - 10 * s, y - h / 2, 42 * s, 30), linePts(x + 62 * s, y - h / 2 - 34 * s, x + 62 * s, y - h / 2 + 34 * s, 3),
    linePts(x - w / 2 + 20 * s, y, x - w / 2 + 20 * s, y + 18 * s, 2), linePts(x + w / 2 - 20 * s, y, x + w / 2 - 20 * s, y + 18 * s, 2)];
  for (let i = 0; i < 8; i++) {
    const a = dial + (i / 8) * Math.PI * 2;
    out.push(linePts(x - 10 * s + Math.cos(a) * 30 * s, y - h / 2 + Math.sin(a) * 30 * s, x - 10 * s + Math.cos(a) * 40 * s, y - h / 2 + Math.sin(a) * 40 * s, 1));
  }
  out.push(linePts(x - 10 * s, y - h / 2, x - 10 * s + Math.cos(dial) * 26 * s, y - h / 2 + Math.sin(dial) * 26 * s, 2));
  return out;
}
export function sun(x, y, r, rays = 12, rot = 0, half = false) {
  const out = [half ? ellipsePts(x, y, r, r, Math.PI, Math.PI * 2, 30) : circ(x, y, r, 36)];
  for (let i = 0; i < rays; i++) {
    const a = rot + (i / rays) * Math.PI * (half ? 1 : 2) + (half ? Math.PI + Math.PI / rays / 2 : 0);
    out.push(linePts(x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25, x + Math.cos(a) * r * 1.65, y + Math.sin(a) * r * 1.65, 2));
  }
  return out;
}
export function heart(x, y, s = 1) {
  const pts = [];
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    pts.push([x + 16 * Math.sin(t) ** 3 * s, y - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * s]);
  }
  return [pts];
}
export function smiley(x, y, r) {
  return [circ(x, y, r, 40), circ(x - r * 0.35, y - r * 0.25, r * 0.1, 10),
    polyPts([[x + r * 0.18, y - r * 0.28], [x + r * 0.35, y - r * 0.18], [x + r * 0.52, y - r * 0.28]], false, 3),
    ellipsePts(x, y + r * 0.05, r * 0.5, r * 0.45, Math.PI * 0.15, Math.PI * 0.85, 20)];
}
export function bow(x, y, s = 1) {
  return [ellipsePts(x - 48 * s, y - 10 * s, 52 * s, 30 * s, 0, Math.PI * 2, 30, 0.45), ellipsePts(x + 48 * s, y - 10 * s, 52 * s, 30 * s, 0, Math.PI * 2, 30, -0.45),
    circ(x, y, 16 * s, 16), polyPts([[x - 8 * s, y + 12 * s], [x - 40 * s, y + 80 * s], [x - 22 * s, y + 74 * s]], false, 3),
    polyPts([[x + 8 * s, y + 12 * s], [x + 44 * s, y + 76 * s], [x + 26 * s, y + 72 * s]], false, 3)];
}
export function cloud(cx, cy, s) {
  const bumps = [[-110, 10, 60], [-50, -40, 75], [30, -55, 85], [105, -10, 65], [60, 40, 55], [-40, 45, 55]];
  const outline = [];
  bumps.forEach(([x, y, r]) => { const a0 = Math.atan2(y, x) - 1.5, a1 = Math.atan2(y, x) + 1.5; outline.push(...ellipsePts(cx + x * s, cy + y * s, r * s, r * s * 0.85, a0, a1, 18)); });
  outline.push(outline[0].slice());
  const rain = [];
  for (let i = 0; i < 6; i++) rain.push(linePts(cx + (-90 + i * 36) * s, cy + 90 * s, cx + (-110 + i * 36) * s, cy + 160 * s, 3));
  return { outline: [outline], rain };
}
// felt board eraser, centred, w long, rotated
export function eraser(x, y, w, rot = 0) {
  const h = w * 0.26;
  const loc = [rrectPts(-w / 2, -h / 2, w, h, h * 0.25), linePts(-w / 2 + 10, h * 0.12, w / 2 - 10, h * 0.12, 8), linePts(-w / 2 + 10, h * 0.3, w / 2 - 10, h * 0.3, 8)];
  return loc.map((s) => transformPts(s, { x, y, r: rot }));
}

// ------------------------------------------------------------------ landmarks (base-centre at 0,0, ~700 px tall), placed with transformPts
export const LANDMARK = {
  paris() {
    const L = [...quad([-210, 0], [-80, -230], [-26, -560]), [0, -700]];
    const R = [...quad([210, 0], [80, -230], [26, -560]), [0, -700]];
    const out = [L, R, ellipsePts(0, 0, 120, 120, Math.PI, Math.PI * 2, 24)];
    out.push(rect(-118, -205, 118, -232), rect(-62, -400, 62, -420), linePts(-30, -560, 30, -560, 4), linePts(0, -700, 0, -760, 3));
    out.push(linePts(-100, -232, 55, -400, 6), linePts(100, -232, -55, -400, 6), linePts(-55, -420, 28, -555, 5), linePts(55, -420, -28, -555, 5));
    return out;
  },
  london() {
    const out = [rect(-70, 0, 70, -470), rect(-86, -470, 86, -620), circ(0, -545, 58, 36), linePts(0, -545, 0, -585, 2), linePts(0, -545, 30, -545, 2),
      polyPts([[-86, -620], [-56, -680], [56, -680], [86, -620]], false, 3), polyPts([[-56, -680], [0, -830], [56, -680]], false, 4)];
    for (const xx of [-38, 0, 38]) out.push(linePts(xx, -60, xx, -420, 8));
    return out;
  },
  newyork() {
    const out = [rect(-310, 0, -205, -300), rect(-205, 0, -125, -430),
      polyPts([[-125, 0], [-125, -470], [-95, -470], [-95, -540], [-65, -540], [-65, -600], [-38, -600], [-38, -640], [-18, -640], [-18, -760], [-12, -640], [8, -640], [8, -600], [35, -600], [35, -540], [65, -540], [65, -470], [95, -470], [95, 0]], false, 2),
      rect(95, 0, 190, -360), rect(190, 0, 300, -250)];
    for (let r = 0; r < 6; r++) for (let c = 0; c < 3; c++) out.push(linePts(-102 + c * 70, -60 - r * 66, -86 + c * 70, -60 - r * 66, 1));
    return out;
  },
  la() {
    const p1 = quad([-150, 0], [-175, -280], [-60, -520]);
    const p2 = quad([150, 0], [130, -200], [190, -380]);
    const fr = (x, y, s) => [quad([x, y], [x - 120 * s, y - 70 * s], [x - 200 * s, y + 40 * s]), quad([x, y], [x - 60 * s, y - 120 * s], [x - 120 * s, y - 100 * s]),
      quad([x, y], [x + 60 * s, y - 120 * s], [x + 130 * s, y - 90 * s]), quad([x, y], [x + 120 * s, y - 60 * s], [x + 200 * s, y + 50 * s]), quad([x, y], [x + 20 * s, y + 80 * s], [x + 70 * s, y + 140 * s])];
    const waves = []; for (let i = 0; i <= 60; i++) waves.push([-330 + i * 11, 40 + Math.sin(i * 0.6) * 10]);
    return [p1, ...fr(-60, -520, 1), p2, ...fr(190, -380, 0.75), ...sun(150, -640, 62, 12), waves];
  },
  dubai() {
    const out = [];
    const ws = [130, 108, 88, 70, 54, 40, 28, 16];
    let y = 0;
    ws.forEach((w, i) => { const h = 90 - i * 4; out.push(rect(-w / 2, y, w / 2, y - h)); y -= h; });
    out.push(linePts(0, y, 0, y - 140, 4));
    out.push(rect(-300, 0, -200, -240), rect(-200, 0, -110, -170), rect(110, 0, 220, -290), rect(220, 0, 310, -190));
    return out;
  },
  kairo() {
    const out = [polyPts([[-330, 0], [-60, -420], [210, 0]], false, 6), polyPts([[60, 0], [190, -260], [320, 0]], false, 5), polyPts([[-340, 0], [-270, -120], [-200, 0]], false, 4),
      linePts(-60, -420, -20, 0, 6), linePts(190, -260, 210, 0, 4), ...sun(-230, -560, 56, 10)];
    // shading on the sunny face: strokes parallel to the left edge, from the base to the right edge
    for (let xb = -6; xb <= 190; xb += 28) { const v = (210 - xb) / 540; out.push(linePts(xb, 0, xb + 270 * v, -420 * v, 3)); }
    const dune = []; for (let i = 0; i <= 50; i++) dune.push([-360 + i * 14.4, 6 + Math.sin(i * 0.25) * 8]);
    out.push(dune);
    return out;
  },
};
