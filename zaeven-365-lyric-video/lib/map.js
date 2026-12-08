// map.js: a night-mode city map in the iOS Maps idiom, drawn from real OpenStreetMap geometry
// (assets/map/city.json, tools/osm_extract.py). Pure functions of the camera: no state between frames
// beyond caches of derived geometry (Path2D, spatial grid), which are identical on every page.
//
//   const CITY = await loadCity('assets/map/city.json');
//   drawMap(ctx, CITY, cam, vp, opts)        cam {x, y, zoom px/m at target, bearing rad, pitch rad}
//   project(cam, vp, X, Y, Z) -> [sx, sy, zc] (zc <= 0: behind the camera)
//
// World units: metres, x east, y south, origin near the Oberbaumbrücke.

export const MAPC = {
  land: '#202328', land3d: '#1E2126', sky0: '#0B0E13', sky1: '#171B21',
  water: '#13263A', green: '#1B2B23', plaza: '#262A30', rail: '#3A3E45',
  bldg: '#2B2F35', bldgEdge: '#33373E', roof: '#3A3F47', wallLit: '#2E3238', wallDark: '#24272C',
  road: ['#62666E', '#575B63', '#50545C', '#494D55', '#3A3E45', '#31353B', '#2B2E34'],
  route: '#0A84FF', routeEdge: '#0B4FA8', labelDistrict: '#8D9198', labelWater: '#5F86B3',
  labelPark: '#6E9A7F', labelStreet: '#B7BBC2', halo: 'rgba(20,22,26,0.85)',
};
const ROAD_W = [22, 16, 13, 10, 7, 4.5, 2.2];        // metres per class
const ROAD_MIN = [2.2, 1.8, 1.5, 1.2, 0.9, 0.6, 0.4]; // px floor so the net survives zooming out
const CELL = 250;

export async function loadCity(url) {
  const d = await fetch(url).then((r) => r.json());
  const q = 0.25;
  const conv = (f) => { const a = new Float32Array(f.length); for (let i = 0; i < f.length; i++) a[i] = f[i] * q; return a; };
  const C = { names: d.names, A: [d.A[0] * q, d.A[1] * q], B: [d.B[0] * q, d.B[1] * q] };
  const bounds = d.bounds.map((v) => v * q);
  C.bounds = { x0: Math.min(bounds[0], bounds[2]), y0: Math.min(bounds[1], bounds[3]), x1: Math.max(bounds[0], bounds[2]), y1: Math.max(bounds[1], bounds[3]) };
  const bbox = (r) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); } return [x0, y0, x1, y1]; };
  const polys = (list) => list.map((rings) => { const rr = rings.map(conv); return { rings: rr, bb: bbox(rr[0]) }; });
  C.water = polys(d.water); C.green = polys(d.green); C.plaza = polys(d.plaza);
  // buildings: CCW-normalised footprints (x east, y south: positive shoelace = clockwise on screen)
  C.bld = d.buildings.map(([h, f]) => {
    let r = conv(f);
    let A = 0; for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n; A += r[i] * r[j + 1] - r[j] * r[i + 1]; }
    if (A < 0) { const rv = new Float32Array(r.length); for (let i = 0; i < r.length; i += 2) { rv[i] = r[r.length - 2 - i]; rv[i + 1] = r[r.length - 1 - i]; } r = rv; }
    let cx = 0, cy = 0; for (let i = 0; i < r.length; i += 2) { cx += r[i]; cy += r[i + 1]; }
    const n = r.length / 2;
    return { r, h: Math.min(90, h / 10), cx: cx / n, cy: cy / n, area: Math.abs(A) / 2 };
  });
  // roads: split into <= 45 m pieces for depth-correct widths in perspective
  C.roads = [];
  for (const [cls, f, ni, bridge, tunnel] of d.roads) {
    if (tunnel) continue;
    const p = conv(f);
    let piece = [p[0], p[1]], len = 0;
    for (let i = 2; i < p.length; i += 2) {
      const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      piece.push(p[i], p[i + 1]); len += l;
      if (len > 45 || i === p.length - 2) {
        const a = new Float32Array(piece);
        const bb = bbox(a);
        C.roads.push({ cls, p: a, name: ni, bridge, mx: (bb[0] + bb[2]) / 2, my: (bb[1] + bb[3]) / 2 });
        piece = [p[i], p[i + 1]]; len = 0;
      }
    }
  }
  C.rail = d.rail.map(conv);
  C.labels = d.labels.map(([k, t, x, y]) => ({ k, t: t.replace(/ /g, ' '), x: x * q, y: y * q }));
  // route
  const rp = conv(d.route);
  const cum = new Float32Array(rp.length / 2);
  for (let i = 1; i < cum.length; i++) cum[i] = cum[i - 1] + Math.hypot(rp[2 * i] - rp[2 * i - 2], rp[2 * i + 1] - rp[2 * i - 1]);
  C.route = { p: rp, cum, len: cum[cum.length - 1] };
  // street label anchors: the longest straight run of each named major road
  const runs = new Map();
  for (const [cls, f, ni, , tunnel] of d.roads) {
    if (ni < 0 || cls > 3 || tunnel) continue;
    const p = conv(f);
    for (let i = 2; i < p.length; i += 2) {
      const l = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
      if (l < 60) continue;
      const cur = runs.get(ni) || [];
      cur.push({ x: (p[i] + p[i - 2]) / 2, y: (p[i + 1] + p[i - 1]) / 2, ax: p[i - 2], ay: p[i - 1], bx: p[i], by: p[i + 1], l, cls });
      runs.set(ni, cur);
    }
  }
  C.streets = [];
  for (const [ni, list] of runs) {
    list.sort((a, b) => b.l - a.l);
    const keep = [];
    for (const s of list) { if (keep.every((k) => Math.hypot(k.x - s.x, k.y - s.y) > 700)) keep.push(s); if (keep.length >= 3) break; }
    for (const s of keep) C.streets.push({ ...s, t: d.names[ni] });
  }
  // top-down Path2D caches (world metres)
  const p2 = (list) => { const P = new Path2D(); for (const { rings } of list) for (const r of rings) { P.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) P.lineTo(r[i], r[i + 1]); P.closePath(); } return P; };
  C.P = { water: p2(C.water), green: p2(C.green), plaza: p2(C.plaza), bld: new Path2D(), roads: [], rail: new Path2D() };
  for (const b of C.bld) { const r = b.r; C.P.bld.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) C.P.bld.lineTo(r[i], r[i + 1]); C.P.bld.closePath(); }
  for (let k = 0; k < 7; k++) C.P.roads.push(new Path2D());
  for (const rd of C.roads) { const P = C.P.roads[rd.cls], p = rd.p; P.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) P.lineTo(p[i], p[i + 1]); }
  for (const r of C.rail) { C.P.rail.moveTo(r[0], r[1]); for (let i = 2; i < r.length; i += 2) C.P.rail.lineTo(r[i], r[i + 1]); }
  // spatial grid for perspective culling
  const gx = (x) => Math.floor((x - C.bounds.x0) / CELL), gy = (y) => Math.floor((y - C.bounds.y0) / CELL);
  C.gw = gx(C.bounds.x1) + 2; C.gh = gy(C.bounds.y1) + 2;
  C.gx = gx; C.gy = gy;
  const mk = () => Array.from({ length: C.gw * C.gh }, () => []);
  C.G = { bld: mk(), road: mk(), green: mk(), water: mk(), plaza: mk() };
  const put = (G, x, y, i) => { const a = gx(x), b = gy(y); if (a >= 0 && b >= 0 && a < C.gw && b < C.gh) G[b * C.gw + a].push(i); };
  C.bld.forEach((b, i) => put(C.G.bld, b.cx, b.cy, i));
  C.roads.forEach((r, i) => put(C.G.road, r.mx, r.my, i));
  for (const key of ['green', 'water', 'plaza']) C[key].forEach((p, i) => {
    for (let a = Math.max(0, gx(p.bb[0])); a <= Math.min(C.gw - 1, gx(p.bb[2])); a++)
      for (let b = Math.max(0, gy(p.bb[1])); b <= Math.min(C.gh - 1, gy(p.bb[3])); b++) C.G[key][b * C.gw + a].push(i);
  });
  C.stamp = { green: new Uint32Array(C.green.length), water: new Uint32Array(C.water.length), plaza: new Uint32Array(C.plaza.length) };
  C.frame = 1;
  return C;
}

// ------------------------------------------------------------------ projection
export function makeProj(cam, vp) {
  const fov = cam.fov || (32 * Math.PI) / 180;
  const f = vp.h / 2 / Math.tan(fov / 2);
  const D = f / cam.zoom;
  return { f, D, c: Math.cos(cam.bearing), s: Math.sin(cam.bearing), cp: Math.cos(cam.pitch), sp: Math.sin(cam.pitch),
    tx: cam.x, ty: cam.y, cx: vp.cx, cy: vp.cy, near: D * 0.04, pitch: cam.pitch, zoom: cam.zoom };
}
export function project(cam, vp, X, Y, Z = 0) {
  const P = cam.f ? cam : makeProj(cam, vp);
  const dx = X - P.tx, dy = Y - P.ty;
  const a = dx * P.c + dy * P.s, b = dx * P.s - dy * P.c;
  const yc = b * P.cp + Z * P.sp, zc = b * P.sp - Z * P.cp + P.D;
  if (zc <= P.near) return [0, 0, -1];
  return [P.cx + (P.f * a) / zc, P.cy - (P.f * yc) / zc, zc];
}
// px per metre on the ground at a world point (perspective scale)
export function scaleAt(P, X, Y) { const pr = project(P, null, X, Y, 0); return pr[2] > 0 ? P.f / pr[2] : 0; }

// ground point under a screen pixel (null above the horizon)
function unproject(P, sx, sy) {
  const xc = (sx - P.cx) / P.f, yc = -(sy - P.cy) / P.f;
  const du = yc * P.sp - P.cp;
  if (du >= -1e-4) return null;
  const lam = (-P.D * P.cp) / du;
  const a = lam * xc, b = -P.D * P.sp + lam * (yc * P.cp + P.sp);
  return [P.tx + a * P.c + b * P.s, P.ty + a * P.s - b * P.c];
}

// ------------------------------------------------------------------ route helpers
export function routeAt(C, s) {
  const R = C.route; s = Math.max(0, Math.min(R.len, s));
  let lo = 0, hi = R.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.cum[m] <= s) lo = m; else hi = m; }
  const t = (s - R.cum[lo]) / Math.max(1e-6, R.cum[hi] - R.cum[lo]);
  const x = R.p[2 * lo] + (R.p[2 * hi] - R.p[2 * lo]) * t, y = R.p[2 * lo + 1] + (R.p[2 * hi + 1] - R.p[2 * lo + 1]) * t;
  // heading smoothed over +-25 m so the car turns through corners instead of snapping
  const pa = routePoint(C, s - 25), pb = routePoint(C, s + 25);
  return { x, y, heading: Math.atan2(pb[0] - pa[0], -(pb[1] - pa[1])) };
}
function routePoint(C, s) {
  const R = C.route; s = Math.max(0, Math.min(R.len, s));
  let lo = 0, hi = R.cum.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (R.cum[m] <= s) lo = m; else hi = m; }
  const t = (s - R.cum[lo]) / Math.max(1e-6, R.cum[hi] - R.cum[lo]);
  return [R.p[2 * lo] + (R.p[2 * hi] - R.p[2 * lo]) * t, R.p[2 * lo + 1] + (R.p[2 * hi + 1] - R.p[2 * lo + 1]) * t];
}
function routeSlice(C, s0, s1) {
  const R = C.route, out = [];
  const a = routePoint(C, s0); out.push(a[0], a[1]);
  for (let i = 0; i < R.cum.length; i++) if (R.cum[i] > s0 && R.cum[i] < s1) out.push(R.p[2 * i], R.p[2 * i + 1]);
  const b = routePoint(C, s1); out.push(b[0], b[1]);
  return out;
}

// ------------------------------------------------------------------ drawing
// vp: {x, y, w, h, cx, cy}. opts: { route: [s0, s1] | null, buildings: 0..1 (3-D extrusion), labels: 0..1,
//   streets: 0..1, routeW: px, dim: 0..1, kick: 0..1 (route glow pulse) }
export function drawMap(ctx, C, cam, vp, opts = {}) {
  const P = makeProj(cam, vp);
  ctx.save();
  ctx.beginPath(); ctx.rect(vp.x, vp.y, vp.w, vp.h); ctx.clip();
  if (cam.pitch < 0.012) drawFlat(ctx, C, P, vp, opts);
  else drawPersp(ctx, C, P, vp, opts);
  if (opts.route) drawRoute(ctx, C, P, opts.route[0], opts.route[1], opts.routeW || 18, opts.kick || 0);
  if ((opts.labels ?? 1) > 0) drawLabels(ctx, C, P, vp, opts);
  if (opts.dim) { ctx.fillStyle = `rgba(0,0,0,${opts.dim})`; ctx.fillRect(vp.x, vp.y, vp.w, vp.h); }
  ctx.restore();
  return P;
}

function flatTransform(ctx, P) {
  const z = P.zoom, c = P.c, s = P.s;
  ctx.transform(z * c, -z * s, z * s, z * c, P.cx - z * c * P.tx - z * s * P.ty, P.cy + z * s * P.tx - z * c * P.ty);
}

function drawFlat(ctx, C, P, vp, opts) {
  ctx.fillStyle = MAPC.land; ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
  ctx.save();
  flatTransform(ctx, P);
  const z = P.zoom;
  ctx.fillStyle = MAPC.green; ctx.fill(C.P.green, 'evenodd');
  ctx.fillStyle = MAPC.water; ctx.fill(C.P.water, 'evenodd');
  ctx.fillStyle = MAPC.plaza; ctx.fill(C.P.plaza, 'evenodd');
  const bAlpha = Math.max(0, Math.min(1, (z - 0.35) / 0.5));
  if (bAlpha > 0) { ctx.globalAlpha = bAlpha; ctx.fillStyle = MAPC.bldg; ctx.fill(C.P.bld); ctx.globalAlpha = 1; }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = MAPC.rail; ctx.lineWidth = Math.max(1.2 / z, 2.5); ctx.setLineDash([6 / z, 5 / z]); ctx.stroke(C.P.rail); ctx.setLineDash([]);
  for (let k = 6; k >= 0; k--) {
    if (k >= 5 && z < 0.9) continue;
    if (k === 4 && z < 0.22) continue;
    ctx.strokeStyle = MAPC.road[k]; ctx.lineWidth = Math.max(ROAD_MIN[k] / z, ROAD_W[k] * Math.min(1, 0.55 + z * 0.12));
    ctx.stroke(C.P.roads[k]);
  }
  ctx.restore();
}

const _o = [0, 0, 0];
function camXY(P, X, Y, Z) {
  const dx = X - P.tx, dy = Y - P.ty;
  const a = dx * P.c + dy * P.s, b = dx * P.s - dy * P.c;
  _o[0] = a; _o[1] = b * P.cp + Z * P.sp; _o[2] = b * P.sp - Z * P.cp + P.D;
  return _o;
}
// clip a ring against the near plane in camera space and emit it into the current path
function emitRing(ctx, P, r, Z = 0) {
  const n = r.length / 2;
  let first = true, prevIn = false, px = 0, py = 0, pz = 0;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const k = (i % n) * 2;
    const q = camXY(P, r[k], r[k + 1], Z);
    const x = q[0], y = q[1], zc = q[2], inn = zc > P.near;
    if (i > 0 && inn !== prevIn) {
      const t = (P.near - pz) / (zc - pz);
      pts.push(px + (x - px) * t, py + (y - py) * t, P.near);
    }
    if (inn && i < n) pts.push(x, y, zc);
    px = x; py = y; pz = zc; prevIn = inn;
  }
  if (pts.length < 9) return false;
  for (let i = 0; i < pts.length; i += 3) {
    const sx = P.cx + (P.f * pts[i]) / pts[i + 2], sy = P.cy - (P.f * pts[i + 1]) / pts[i + 2];
    if (first) { ctx.moveTo(sx, sy); first = false; } else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  return true;
}

function visibleCells(C, P, vp, far) {
  // ground footprint of the viewport, clamped to `far` metres from the target
  const pts = [];
  const N = 6;
  for (let i = 0; i <= N; i++) for (const [sx, sy] of [[vp.x + (vp.w * i) / N, vp.y], [vp.x + (vp.w * i) / N, vp.y + vp.h], [vp.x, vp.y + (vp.h * i) / N], [vp.x + vp.w, vp.y + (vp.h * i) / N]]) {
    let g = unproject(P, sx, sy);
    if (!g) {
      // above the horizon: walk toward the horizon direction at `far`
      const dirx = P.s, diry = -P.c;
      const xc = (sx - P.cx) / P.f;
      g = [P.tx + dirx * far + P.c * xc * far, P.ty + diry * far + P.s * xc * far];
    }
    const dx = g[0] - P.tx, dy = g[1] - P.ty, d = Math.hypot(dx, dy);
    if (d > far) { g = [P.tx + (dx / d) * far, P.ty + (dy / d) * far]; }
    pts.push(g);
  }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [Math.max(0, C.gx(x0)), Math.max(0, C.gy(y0)), Math.min(C.gw - 1, C.gx(x1)), Math.min(C.gh - 1, C.gy(y1)), x0, y0, x1, y1];
}

function drawPersp(ctx, C, P, vp, opts) {
  const far = opts.far || 2600;
  // sky above the horizon, land below
  const hy = P.cy - P.f * (P.cp / Math.max(1e-3, P.sp));
  ctx.fillStyle = MAPC.land3d; ctx.fillRect(vp.x, vp.y, vp.w, vp.h);
  if (hy > vp.y) {
    const g = ctx.createLinearGradient(0, hy - vp.h * 0.25, 0, hy);
    g.addColorStop(0, MAPC.sky0); g.addColorStop(1, MAPC.sky1);
    ctx.fillStyle = g; ctx.fillRect(vp.x, vp.y, vp.w, hy - vp.y + 1);
  }
  const [ga, gb, gc, gd] = visibleCells(C, P, vp, far);
  C.frame++;
  const fr = C.frame;
  // polygons
  for (const [key, col] of [['green', MAPC.green], ['water', MAPC.water], ['plaza', MAPC.plaza]]) {
    ctx.beginPath();
    const st = C.stamp[key], list = C[key], G = C.G[key];
    for (let b = gb; b <= gd; b++) for (let a = ga; a <= gc; a++) for (const i of G[b * C.gw + a]) {
      if (st[i] === fr) continue; st[i] = fr;
      for (const r of list[i].rings) emitRing(ctx, P, r);
    }
    ctx.fillStyle = col; ctx.fill('evenodd');
  }
  // roads, bucketed by on-screen width (depth-correct)
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const buckets = new Map();
  const z = P.zoom;
  for (let b = gb; b <= gd; b++) for (let a = ga; a <= gc; a++) for (const i of C.G.road[b * C.gw + a]) {
    const rd = C.roads[i];
    if (rd.cls >= 5 && z < 1.2) continue;
    const q = camXY(P, rd.mx, rd.my, 0);
    if (q[2] < P.near * 1.5 || q[2] > far * 1.2 + P.D) continue;
    const wpx = Math.max(ROAD_MIN[rd.cls], (ROAD_W[rd.cls] * P.f) / q[2]);
    const key = rd.cls * 1000 + Math.min(999, Math.round(wpx * 2));
    let arr = buckets.get(key); if (!arr) buckets.set(key, (arr = []));
    arr.push(rd);
  }
  const keys = [...buckets.keys()].sort((x, y) => Math.floor(y / 1000) - Math.floor(x / 1000) || x - y);
  for (const key of keys) {
    const cls = Math.floor(key / 1000), wpx = (key % 1000) / 2;
    ctx.beginPath();
    for (const rd of buckets.get(key)) {
      const p = rd.p;
      let started = false;
      for (let i = 0; i < p.length; i += 2) {
        const q = camXY(P, p[i], p[i + 1], 0);
        if (q[2] <= P.near) { started = false; continue; }
        const sx = P.cx + (P.f * q[0]) / q[2], sy = P.cy - (P.f * q[1]) / q[2];
        if (!started) { ctx.moveTo(sx, sy); started = true; } else ctx.lineTo(sx, sy);
      }
    }
    ctx.strokeStyle = MAPC.road[cls]; ctx.lineWidth = wpx; ctx.stroke();
  }
  // buildings: extruded, far to near
  const ext = opts.buildings ?? 1;
  const list = [];
  for (let b = gb; b <= gd; b++) for (let a = ga; a <= gc; a++) for (const i of C.G.bld[b * C.gw + a]) {
    const B = C.bld[i];
    const q = camXY(P, B.cx, B.cy, 0);
    if (q[2] < P.near * 3 || q[2] > far + P.D) continue;
    if (B.area < 40 && q[2] > P.D * 2.5) continue;
    list.push([q[2], i]);
  }
  list.sort((x, y) => y[0] - x[0]);
  // camera ground position for back-face culling
  const camX = P.tx - P.s * P.D * P.sp, camY = P.ty + P.c * P.D * P.sp, camZ = P.D * P.cp;
  const LX = -0.6, LY = -0.8; // light from the north-west
  const sxA = new Float32Array(64), syA = new Float32Array(64), sxB = new Float32Array(64), syB = new Float32Array(64);
  for (const [, i] of list) {
    const B = C.bld[i], r = B.r, n = r.length / 2;
    if (n > 64) continue;
    const h = B.h * ext;
    let ok = true;
    for (let k = 0; k < n; k++) {
      let q = camXY(P, r[2 * k], r[2 * k + 1], 0);
      if (q[2] <= P.near) { ok = false; break; }
      sxA[k] = P.cx + (P.f * q[0]) / q[2]; syA[k] = P.cy - (P.f * q[1]) / q[2];
      q = camXY(P, r[2 * k], r[2 * k + 1], h);
      if (q[2] <= P.near) { ok = false; break; }
      sxB[k] = P.cx + (P.f * q[0]) / q[2]; syB[k] = P.cy - (P.f * q[1]) / q[2];
    }
    if (!ok) continue;
    if (h > 0.5) {
      const lit = new Path2D(), dark = new Path2D();
      for (let k = 0; k < n; k++) {
        const j = (k + 1) % n;
        const ex = r[2 * j] - r[2 * k], ey = r[2 * j + 1] - r[2 * k + 1];
        // outward normal of a CCW ring in (x east, y south): (ey, -ex)
        const nx = ey, ny = -ex;
        const mx = (r[2 * j] + r[2 * k]) / 2, my = (r[2 * j + 1] + r[2 * k + 1]) / 2;
        if (nx * (camX - mx) + ny * (camY - my) <= 0) continue;
        const L = nx * LX + ny * LY > 0 ? lit : dark;
        L.moveTo(sxA[k], syA[k]); L.lineTo(sxA[j], syA[j]); L.lineTo(sxB[j], syB[j]); L.lineTo(sxB[k], syB[k]); L.closePath();
      }
      ctx.fillStyle = MAPC.wallDark; ctx.fill(dark);
      ctx.fillStyle = MAPC.wallLit; ctx.fill(lit);
    }
    ctx.beginPath();
    ctx.moveTo(sxB[0], syB[0]); for (let k = 1; k < n; k++) ctx.lineTo(sxB[k], syB[k]); ctx.closePath();
    ctx.fillStyle = h > 0.5 ? MAPC.roof : MAPC.bldg; ctx.fill();
    if (h > 0.5) { ctx.strokeStyle = MAPC.bldgEdge; ctx.lineWidth = 0.8; ctx.stroke(); }
  }
  // distance haze toward the horizon
  if (hy > vp.y - vp.h) {
    const g = ctx.createLinearGradient(0, hy, 0, hy + vp.h * 0.42);
    g.addColorStop(0, 'rgba(23,27,33,1)'); g.addColorStop(0.35, 'rgba(23,27,33,0.55)'); g.addColorStop(1, 'rgba(23,27,33,0)');
    ctx.fillStyle = g; ctx.fillRect(vp.x, Math.max(vp.y, hy - 2), vp.w, vp.h * 0.42 + 2);
  }
}

function drawRoute(ctx, C, P, s0, s1, wpx, kick) {
  if (s1 <= s0 + 0.5) return;
  const pts = routeSlice(C, s0, s1);
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (P.pitch < 0.012) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const pr = project(P, null, pts[i], pts[i + 1]);
      if (i === 0) ctx.moveTo(pr[0], pr[1]); else ctx.lineTo(pr[0], pr[1]);
    }
    ctx.strokeStyle = MAPC.routeEdge; ctx.lineWidth = wpx + 5; ctx.stroke();
    ctx.strokeStyle = MAPC.route; ctx.lineWidth = wpx; ctx.stroke();
    if (kick > 0) { ctx.strokeStyle = `rgba(160,205,255,${0.45 * kick})`; ctx.lineWidth = wpx * 0.35; ctx.stroke(); }
  } else {
    // world-width ribbon so the line narrows with distance like a painted lane
    const wW = wpx / P.zoom;
    for (const pass of [0, 1, 2]) {
      if (pass === 2 && kick <= 0) break;
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const a = project(P, null, pts[i], pts[i + 1]), b = project(P, null, pts[i + 2], pts[i + 3]);
        if (a[2] <= 0 || b[2] <= 0) continue;
        const zc = (a[2] + b[2]) / 2;
        const w = (wW * P.f) / zc;
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
        if (pass === 0) { ctx.strokeStyle = MAPC.routeEdge; ctx.lineWidth = w + Math.max(2, w * 0.28); }
        else if (pass === 1) { ctx.strokeStyle = MAPC.route; ctx.lineWidth = w; }
        else { ctx.strokeStyle = `rgba(160,205,255,${0.45 * kick})`; ctx.lineWidth = w * 0.35; }
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

function haloText(ctx, str, x, y, font, color, track = 0) {
  ctx.font = font; ctx.letterSpacing = `${track}px`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.strokeStyle = MAPC.halo; ctx.lineWidth = 5; ctx.strokeText(str, x, y);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
  ctx.letterSpacing = '0px';
}

function drawLabels(ctx, C, P, vp, opts) {
  const a = opts.labels ?? 1;
  const k = opts.labelScale || 1;          // px per pt of the UI (labels are UI-sized, not world-sized)
  const boxes = [];
  const free = (x, y, w, h) => {
    if (x - w / 2 < vp.x + 8 || x + w / 2 > vp.x + vp.w - 8 || y - h / 2 < vp.y + 8 || y + h / 2 > vp.y + vp.h - 8) return false;
    for (const b of boxes) if (Math.abs(b[0] - x) < (b[2] + w) / 2 && Math.abs(b[1] - y) < (b[3] + h) / 2) return false;
    boxes.push([x, y, w, h]); return true;
  };
  ctx.save();
  ctx.globalAlpha = a;
  // reserved boxes (UI overlays) supplied by the caller
  for (const b of opts.reserve || []) boxes.push(b);
  const z = P.zoom;
  // districts: show at city zoom, fade out when close
  const dA = Math.max(0, Math.min(1, (1.6 - z) / 0.8));
  for (const L of C.labels) {
    let size, color, track = 0, up = false, alpha = 1;
    if (L.k === 'place:suburb') { size = 13; color = MAPC.labelDistrict; track = 1.6; up = true; alpha = dA; }
    else if (L.k === 'place:quarter') { size = 11; color = MAPC.labelDistrict; track = 1.2; up = true; alpha = dA * Math.max(0, Math.min(1, (z - 0.35) / 0.3)); }
    else if (L.k === 'water') { size = 12; color = MAPC.labelWater; alpha = 1; }
    else if (L.k === 'park') { size = 11; color = MAPC.labelPark; alpha = Math.max(0, Math.min(1, (z - 0.5) / 0.4)); }
    else continue;
    if (alpha <= 0.02) continue;
    const pr = project(P, null, L.x, L.y);
    if (pr[2] <= 0) continue;
    const fog = P.pitch > 0.05 ? Math.max(0, Math.min(1, 1 - (pr[2] - P.D) / 1800)) : 1;
    const str = up ? L.t.toUpperCase() : L.t;
    const fpx = size * k;
    ctx.font = `600 ${fpx}px UI`;
    const w = ctx.measureText(str).width + track * k * str.length;
    if (!free(pr[0], pr[1], w + 10, fpx * 1.4)) continue;
    ctx.globalAlpha = a * alpha * fog;
    haloText(ctx, str, pr[0], pr[1], `600 ${fpx}px UI`, color, track * k);
  }
  // street names along their longest straight run
  const sA = (opts.streets ?? 1) * Math.max(0, Math.min(1, (z - 0.55) / 0.35));
  if (sA > 0.02) {
    for (const S of C.streets) {
      const pa = project(P, null, S.ax, S.ay), pb = project(P, null, S.bx, S.by);
      if (pa[2] <= 0 || pb[2] <= 0) continue;
      const mx = (pa[0] + pb[0]) / 2, my = (pa[1] + pb[1]) / 2;
      let ang = Math.atan2(pb[1] - pa[1], pb[0] - pa[0]);
      if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
      const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]);
      const fpx = 11 * k;
      ctx.font = `500 ${fpx}px UI`;
      const w = ctx.measureText(S.t).width;
      if (w > len * 0.9) continue;
      const bw = Math.abs(Math.cos(ang)) * w + Math.abs(Math.sin(ang)) * fpx, bh = Math.abs(Math.sin(ang)) * w + Math.abs(Math.cos(ang)) * fpx;
      if (!free(mx, my, bw, bh)) continue;
      const fog = P.pitch > 0.05 ? Math.max(0, Math.min(1, 1 - ((pa[2] + pb[2]) / 2 - P.D) / 1400)) : 1;
      ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
      ctx.globalAlpha = a * sA * fog;
      haloText(ctx, S.t, 0, 0, `500 ${fpx}px UI`, MAPC.labelStreet);
      ctx.restore();
    }
  }
  ctx.restore();
}
