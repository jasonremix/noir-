// 365 (ZAEVEN Slap House Remix) — TikTok preview. Pure function of time: window.seek(t) paints frame t.
// Timing in beats (u) on the 126 BPM grid; every accent comes from data.json, exported by the production
// engine itself (exact kick / clap / hat / snare / bass-note times + per-frame band envelopes + spectrum).
// docs/shotlist.md is the plan. No text, no logo, no end card: nothing written ever appears.
import * as M from './lib/motion.js';

const { W, H, TAU, clamp, lerp, prog, E, mulberry32, hash01, noise1 } = M;

const C = {
  bg: '#030205',
  violet: [138, 77, 255],
  deep: [42, 14, 92],
  lav: [205, 184, 255],
  white: [255, 255, 255],
};
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${clamp(a, 0, 1).toFixed(4)})`;
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

let D = null;          // data.json
const SPR = {};        // pre-rendered sprites
const N_TICKS = 365;
const DROP = 16, END = 48;

// ------------------------------------------------------------------ data lookups (pure)
function since(list, t) {          // seconds since the last event at or before t (Infinity if none)
  let lo = 0, hi = list.length - 1, best = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; const v = Array.isArray(list[m]) ? list[m][0] : list[m]; if (v <= t + 1e-6) { best = m; lo = m + 1; } else hi = m - 1; }
  if (best < 0) return [Infinity, -1];
  const v = Array.isArray(list[best]) ? list[best][0] : list[best];
  return [t - v, best];
}
function feat(name, t) {
  const a = D.feat[name]; const f = t * D.fps; const i = Math.floor(f);
  if (i < 0) return a[0]; if (i >= a.length - 1) return a[a.length - 1];
  return lerp(a[i], a[i + 1], f - i);
}
function spec(t) {
  const i = clamp(Math.round(t * D.fps), 0, D.spec.length - 1);
  return D.spec[i];
}
function specAt(row, x) {          // x in 0..1 across the 40 bands, smooth
  const f = clamp(x, 0, 1) * (row.length - 1); const i = Math.floor(f);
  const a = row[i], b = row[Math.min(row.length - 1, i + 1)];
  return lerp(a, b, f - i) / 99;
}
const pulse = (dt, tau) => (dt < 0 || !isFinite(dt) ? 0 : Math.exp(-dt / tau));

// bass deformation of the ring: sum over recent bass notes (pitch decides ripple count, dives pull in)
function bassWarp(t, theta) {
  let w = 0;
  const [, idx] = since(D.bass, t);
  for (let k = idx; k >= 0 && k > idx - 4; k--) {
    const [t0, dur, midi, bend] = D.bass[k];
    const dt = t - t0; if (dt < 0 || dt > 0.6) continue;
    const env = Math.exp(-dt / 0.11) * (1 - Math.exp(-dt / 0.006));
    const lobes = midi >= 51 ? 9 : midi >= 46 ? 6 : 4;
    const spin = (midi % 12) * 0.52 + dt * 2.0;
    w += env * (0.6 + 0.4 * Math.cos(lobes * theta + spin));
    if (bend < 0 && dt < dur) w -= 0.8 * (dt / dur) ** 1.5;
  }
  return w;
}

// ------------------------------------------------------------------ camera
// world units: ring radius ~ 1. Shots define centre, zoom, roll, tilt (rad around X), yaw.
function camera(u) {
  if (u < 15) {
    const p = u / 15;
    const settle = 1 + 0.22 * Math.exp(-u * 2.2) * Math.cos(u * 3.0);   // first-beat arrival
    return { cx: 0.5, cy: 0.43, z: 0.84 * (1.10 / 0.84) ** E.inOutSine(p) * settle, roll: lerp(-0.05, 0.03, p), tilt: 0, yaw: 0 };
  }
  if (u < 16) return { cx: 0.5, cy: 0.43, z: 1.10, roll: 0.03, tilt: 0, yaw: 0 };
  if (u < 24) {
    const p = (u - 16) / 8;
    return { cx: 0.5, cy: 0.43, z: 1.0 * (1.06) ** p, roll: lerp(0.0, -0.06, p), tilt: 0, yaw: 0 };
  }
  if (u < 32) {
    const p = (u - 24) / 8;
    return { cx: 0.5, cy: 0.40, z: 1.05, roll: lerp(-0.12, 0.06, E.inOutSine(p)), tilt: 1.12, yaw: lerp(-0.35, 0.45, E.inOutSine(p)) };
  }
  if (u < 40) {
    const p = (u - 32) / 8;
    return { cx: 0.5, cy: 0.46, z: 2.7 * (1.12) ** p, roll: lerp(0.22, 0.12, p), tilt: 0, yaw: 0, macro: true, fx: -0.92 };
  }
  if (u < END) {
    const p = (u - 40) / 8;
    const push = E.inCubic(prog(u, 47, 48)) * 0.08;
    return { cx: 0.5, cy: 0.43, z: 0.74 * (0.80 / 0.74) ** E.outCubic(p) * (1 + push), roll: lerp(0.08, -0.04, p), tilt: 0.35 * Math.sin(p * Math.PI), yaw: 0.25 * Math.sin(p * Math.PI) };
  }
  const p = prog(u, END, END + 3);
  return { cx: 0.5, cy: 0.43, z: 0.92 * (1.22 / 0.92) ** E.outCubic(p), roll: -0.04 + 0.05 * p, tilt: 0, yaw: 0 };
}

function project(cam, x, y, z) {    // world (ring plane z=0) -> screen
  // yaw (around Y) then tilt (around X)
  const cyw = Math.cos(cam.yaw), syw = Math.sin(cam.yaw);
  let x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
  const ct = Math.cos(cam.tilt), st = Math.sin(cam.tilt);
  const y1 = y * ct - z1 * st; z1 = y * st + z1 * ct;
  const f = 3.2; const s = f / (f + z1);
  return [x1 * s, y1 * s, s];
}

// ------------------------------------------------------------------ sprites (init only; deterministic)
function glowSprite(size, col, inner = 0.0) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); const r = size / 2;
  const gr = g.createRadialGradient(r, r, r * inner, r, r, r);
  gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(0.25, rgba(col, 0.45)); gr.addColorStop(0.6, rgba(col, 0.1)); gr.addColorStop(1, rgba(col, 0));
  g.fillStyle = gr; g.fillRect(0, 0, size, size); return c;
}
function grainTile(seed) {
  const c = document.createElement('canvas'); c.width = c.height = 384;
  const g = c.getContext('2d'); const img = g.createImageData(384, 384); const rnd = mulberry32(seed);
  for (let i = 0; i < img.data.length; i += 4) { const v = 128 + (rnd() - 0.5) * 90; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0); return c;
}
function beamSprite() {              // a soft light shaft, drawn rotated
  const c = document.createElement('canvas'); c.width = 256; c.height = 2048;
  const g = c.getContext('2d');
  const lg = g.createLinearGradient(0, 2048, 0, 0);
  lg.addColorStop(0, 'rgba(255,255,255,0.0)'); lg.addColorStop(0.08, 'rgba(255,255,255,0.9)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.25)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = lg;
  g.beginPath(); g.moveTo(118, 2048); g.lineTo(138, 2048); g.lineTo(256, 0); g.lineTo(0, 0); g.closePath(); g.fill();
  const c2 = document.createElement('canvas'); c2.width = 256; c2.height = 2048;
  const g2 = c2.getContext('2d'); g2.filter = 'blur(18px)'; g2.drawImage(c, 0, 0); return c2;
}

function tint(src, col) {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height;
  const g = c.getContext('2d'); g.drawImage(src, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = rgba(col, 1); g.fillRect(0, 0, c.width, c.height);
  return c;
}

// particles: fixed seeded field in a 3-D box
const PARTS = [];
{
  const rnd = mulberry32(365);
  for (let i = 0; i < 240; i++) PARTS.push({ x: rnd() * 2 - 1, y: rnd() * 2 - 1, z: rnd(), s: 0.4 + rnd() * 1.6, ph: rnd() * TAU, w: rnd() });
}

// ------------------------------------------------------------------ layers
// stage light shafts from above the frame (screen space), sweeping slowly; kicks lift them
function drawBeams(ctx, u, t, amt) {
  if (amt <= 0.002) return;
  const kick = pulse(since(D.kick, t)[0], 0.16);
  const SRC = [[0.12, 0.0], [0.38, 1.3], [0.64, 2.1], [0.9, 3.4]];
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  SRC.forEach(([sx, ph], i) => {
    const a = Math.PI + Math.sin(u * 0.09 + ph) * 0.42 + (sx - 0.5) * -0.55;
    const len = H * 1.25, wdt = W * (0.34 + 0.08 * Math.sin(ph + u * 0.05));
    ctx.save(); ctx.translate(W * sx, -H * 0.04); ctx.rotate(a);
    ctx.globalAlpha = clamp(amt * (i % 2 ? 0.075 : 0.11) * (1 + 1.1 * kick), 0, 0.5);
    ctx.drawImage(i === 1 ? SPR.beamW : SPR.beamV, -wdt / 2, -len, wdt, len);
    ctx.restore();
  });
  ctx.restore();
}

function drawParticles(ctx, u, t, X, Y, R, speed, amt, bokeh = false) {
  if (amt <= 0) return;
  const hatDt = Math.min(since(D.hat, t)[0], since(D.openhat, t)[0]);
  const spark = pulse(hatDt, 0.05);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < PARTS.length; i++) {
    const p = PARTS[i];
    const z = (p.z + u * 0.012 * speed) % 1;          // drifting toward camera
    const s = 0.35 + z * 1.6;
    const x = X + (p.x * W * 0.75 + Math.sin(u * 0.2 + p.ph) * 20) * s;
    const y = Y + (p.y * H * 0.55 - u * 6 * speed * p.w) * s;
    const yy = ((y % (H * 1.2)) + H * 1.2) % (H * 1.2) - H * 0.1;
    const fadeZ = Math.sin(z * Math.PI);
    const tw = 0.5 + 0.5 * Math.sin(u * 2.3 + p.ph * 3);
    let a = amt * fadeZ * (0.25 + 0.5 * tw) * (1 + (i % 5 === 0 ? 2.5 * spark : 0));
    let r = p.s * s * 2.2;
    if (bokeh && z > 0.75) { r *= 9; a *= 0.18; }
    ctx.globalAlpha = clamp(a, 0, 1);
    const spr = i % 4 === 0 ? SPR.glowW : SPR.glowV;
    ctx.drawImage(spr, x - r * 4, yy - r * 4, r * 8, r * 8);
  }
  ctx.restore();
}

// the day ring: 365 ticks, filled count, spectrum lengths, bass warp, kick light
function drawRing(ctx, u, t, cam, X, Y, R, o) {
  const row = spec(t);
  const kickDt = since(D.kick, t)[0];
  const kick = pulse(kickDt, 0.12);
  const bass = feat('bass', t), sub = feat('sub', t);
  const lit = o.lit ?? N_TICKS;
  const tickLen = o.tickLen ?? 0.11;
  const specAmt = o.specAmt ?? 0;
  const warpAmt = o.warp ?? 0;
  const bright = o.bright ?? 1;
  const rScale = 1 + (o.breathe ?? 0) * (0.035 * sub + 0.03 * kick);
  const segHi = o.segment;   // [from, to] tick indices lit extra (snare sector)
  const col = o.col || C.violet;
  // two passes: wide soft glow, then crisp line
  for (let pass = 0; pass < 2; pass++) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineWidth = pass === 0 ? 4.2 * (o.lw || 1) : 1.6 * (o.lw || 1);
    for (let i = 0; i < N_TICKS; i++) {
      const th = (i / N_TICKS) * TAU - Math.PI / 2;
      const on = i < lit ? 1 : 0.07;
      const sx = Math.abs(((i / N_TICKS) * 2 + 1) % 2 - 1);       // mirrored spectrum position (bass at top)
      const sv = specAmt > 0 ? specAt(row, sx * 0.95) : 0;
      let len = tickLen * (1 + specAmt * 2.3 * sv * sv);
      const w = warpAmt * bassWarp(t, th);
      const r0 = (1 + 0.06 * w) * rScale;
      let r1 = r0 + len * (1 + 0.5 * w);
      let hi = 0;
      if (segHi && i >= segHi[0] && i < segHi[1]) hi = segHi[2];
      const a = (pass === 0 ? 0.06 : 0.8) * bright * on * (0.5 + 0.5 * sv + 0.5 * kick + hi);
      if (a < 0.004) continue;
      const c = hi > 0.3 || (i % 73 === 0 && on > 0.5) ? mixc(col, C.white, 0.75) : sv > 0.82 ? mixc(col, C.white, 0.6 * (sv - 0.82) / 0.18 + 0.2) : col;
      const ct = Math.cos(th), st = Math.sin(th);
      const p0 = project(cam, ct * r0, st * r0, o.z || 0), p1 = project(cam, ct * r1, st * r1, o.z || 0);
      ctx.strokeStyle = rgba(c, a);
      ctx.beginPath(); ctx.moveTo(X + p0[0] * R, Y + p0[1] * R); ctx.lineTo(X + p1[0] * R, Y + p1[1] * R); ctx.stroke();
    }
    ctx.restore();
  }
  // inner circle: kick light impulse
  const ri = 0.86 * rScale;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = (1.4 + 5 * kick * (o.kickLight ?? 1)) * (o.lw || 1);
  ctx.strokeStyle = rgba(mixc(col, C.white, 0.4 + 0.6 * kick), (0.18 + 0.75 * kick * (o.kickLight ?? 1)) * bright);
  ctx.beginPath();
  for (let k = 0; k <= 180; k++) {
    const th = (k / 180) * TAU; const w = warpAmt * bassWarp(t, th) * 0.5;
    const p = project(cam, Math.cos(th) * ri * (1 + 0.05 * w), Math.sin(th) * ri * (1 + 0.05 * w), o.z || 0);
    k === 0 ? ctx.moveTo(X + p[0] * R, Y + p[1] * R) : ctx.lineTo(X + p[0] * R, Y + p[1] * R);
  }
  ctx.stroke(); ctx.restore();
}

function drawWave(ctx, u, t, y, amp, alpha) {
  if (alpha <= 0.003) return;
  const row = spec(t);
  const bass = feat('bass', t), sub = feat('sub', t), voc = feat('vocal', t), hi = feat('high', t);
  const lows = (specAt(row, 0.05) + specAt(row, 0.15)) / 2, mids = (specAt(row, 0.45) + specAt(row, 0.6)) / 2;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const lines = [[0, 1.0, 1.8, 0.0], [1, 0.55, 1.2, 1.9], [2, 0.32, 0.9, 3.7]];
  for (const [k, aMul, wMul, ph] of lines) {
    for (let pass = 0; pass < 2; pass++) {
      ctx.lineWidth = pass ? 1.6 * wMul : 7 * wMul;
      ctx.strokeStyle = rgba(k === 0 && pass ? mixc(C.violet, C.white, 0.5) : C.violet, alpha * aMul * (pass ? 0.85 : 0.12));
      ctx.beginPath();
      const n = 140;
      for (let i = 0; i <= n; i++) {
        const x = i / n;
        const env = Math.sin(Math.PI * x) ** 2;
        const v = (0.55 * sub + 0.35 * lows) * Math.sin(TAU * (1.0 + 0.5 * k) * x + u * 0.9 + ph)
                + (0.35 * bass + 0.25 * mids) * Math.sin(TAU * (3.0 + k) * x - u * 1.7 + ph * 2)
                + (0.12 * voc + 0.1 * hi) * Math.sin(TAU * (7.0 + 2 * k) * x + u * 3.1);
        const px = W * 0.08 + x * W * 0.84, py = y + v * amp * env * (1 - 0.18 * k);
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

// clap shards: thin white lines bursting outward from the ring edge, seeded per clap
function drawShards(ctx, t, cam, X, Y, R, amt = 1) {
  const [dt, idx] = since(D.clap, t);
  if (idx < 0 || dt > 0.32) return;
  const p = dt / 0.32;
  const rnd = mulberry32(idx * 97 + 13);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const n = 14;
  for (let i = 0; i < n; i++) {
    const th = rnd() * TAU, len = 0.12 + rnd() * 0.22, sp = 0.25 + rnd() * 0.5;
    const r0 = 1.18 + E.outCubic(p) * sp, r1 = r0 + len * (1 - p);
    const a = (1 - p) ** 1.6 * amt;
    const p0 = project(cam, Math.cos(th) * r0, Math.sin(th) * r0, 0), p1 = project(cam, Math.cos(th) * r1, Math.sin(th) * r1, 0);
    ctx.lineWidth = 2.2; ctx.strokeStyle = rgba(C.white, a * 0.9);
    ctx.beginPath(); ctx.moveTo(X + p0[0] * R, Y + p0[1] * R); ctx.lineTo(X + p1[0] * R, Y + p1[1] * R); ctx.stroke();
  }
  ctx.restore();
}

function drawPoly(ctx, cam, X, Y, R, sides, rad, rot, z, col, a, lw = 1.6) {
  if (a <= 0.003) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = rgba(col, a); ctx.lineWidth = lw; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let k = 0; k <= sides; k++) {
    const th = rot + (k / sides) * TAU;
    const p = project(cam, Math.cos(th) * rad, Math.sin(th) * rad, z);
    k === 0 ? ctx.moveTo(X + p[0] * R, Y + p[1] * R) : ctx.lineTo(X + p[0] * R, Y + p[1] * R);
  }
  ctx.stroke(); ctx.restore();
}

function shockwave(ctx, cam, X, Y, R, dt, strength) {
  if (dt < 0 || dt > 0.9) return;
  const p = dt / 0.9;
  const r = 1.0 + E.outQuint(p) * 2.6;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let pass = 0; pass < 2; pass++) {
    ctx.lineWidth = (pass ? 3 : 22) * (1 - p);
    ctx.strokeStyle = rgba(pass ? C.white : C.violet, (pass ? 0.9 : 0.25) * (1 - p) ** 1.5 * strength);
    ctx.beginPath();
    for (let k = 0; k <= 120; k++) {
      const th = (k / 120) * TAU; const pp = project(cam, Math.cos(th) * r, Math.sin(th) * r, 0);
      k === 0 ? ctx.moveTo(X + pp[0] * R, Y + pp[1] * R) : ctx.lineTo(X + pp[0] * R, Y + pp[1] * R);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function centreGlow(ctx, X, Y, R, a, col = C.violet) {
  if (a <= 0.003) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(a, 0, 1);
  const s = R * 3.6;
  ctx.drawImage(col === C.white ? SPR.glowW : SPR.glowV, X - s / 2, Y - s / 2, s, s);
  ctx.restore();
}

// ------------------------------------------------------------------ the film
function draw(ctx, u, t) {
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  if (!D) return;
  const cam = camera(u);
  const kickDt = since(D.kick, t)[0];
  const kick = pulse(kickDt, 0.13);
  const riser = E.inQuad(prog(u, 0, 15));
  // camera: punch-zoom on kicks in the drop, shake on the drop impact
  const inDrop = u >= DROP && u < END;
  const punch = inDrop ? 0.022 * kick : 0.008 * kick * riser;
  const imp = Math.min(since(D.impact, t)[0], 99);
  const shakeAmp = 14 * pulse(imp, 0.25) + (inDrop ? 3.5 * kick : 0);
  const sx = shakeAmp * noise1(u * 9.0, 4), sy = shakeAmp * noise1(u * 9.0, 8);
  const R0 = W * 0.33;
  // light shafts first (they live in the venue, not on the camera)
  let beamAmt = 0;
  if (u < 15) beamAmt = 0.35 + 1.0 * riser;
  else if (u < DROP) beamAmt = 0.08;
  else if (u < END) beamAmt = u >= 32 && u < 40 ? 1.5 : 1.25;
  else beamAmt = 1.3 * (1 - E.inOutCubic(prog(u, END + 0.6, END + 2.6)));
  drawBeams(ctx, u, t, beamAmt);
  ctx.save();
  ctx.translate(W * cam.cx + sx, H * cam.cy + sy);
  ctx.rotate(cam.roll);
  const z = cam.z * (1 + punch);
  let X = 0, Y = 0, R = R0 * z;
  if (cam.macro) X = -cam.fx * R;          // macro: shift so the ring's edge crosses the frame

  // ---- S0 build-up
  if (u < 15) {
    const lit = Math.floor(N_TICKS * (0.14 + 0.86 * E.inOutSine(prog(u, 0.0, 14.75)) ** 1.15));
    // snare-roll sector: each hit steps the highlight around the ring
    const [sdt, sidx] = since(D.snare, t);
    let seg = null;
    if (sidx >= 0 && sdt < 0.25) {
      const span = 18; const at = (sidx * 23) % N_TICKS;
      seg = [at, at + span, 1.4 * Math.exp(-sdt / 0.07)];
    }
    centreGlow(ctx, X, Y, R, 0.05 + 0.12 * riser + 0.15 * kick * riser);
    drawParticles(ctx, u, t, X, Y, R, 0.6 + riser, 0.35 + 0.35 * riser);
    drawRing(ctx, u, t, cam, X, Y, R, { lit, tickLen: 0.09 + 0.05 * riser, specAmt: 0.25 * riser, warp: 0, bright: 0.75 + 0.5 * riser, segment: seg, breathe: 0.6, kickLight: 0.7 });
  }
  // ---- S1 the breath
  else if (u < DROP) {
    const p = prog(u, 15, 16);
    drawRing(ctx, u, t, cam, X, Y, R, { lit: N_TICKS, tickLen: 0.14, specAmt: 0, warp: 0, bright: 0.18 * (1 - 0.5 * p), breathe: 0 });
    centreGlow(ctx, X, Y, R, 0.06);
    // the horizon line opens across the frame
    const half = W * 0.5 * E.outCubic(prog(u, 15.0, 15.85));
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const yl = R * 1.55;
    ctx.fillStyle = rgba(C.violet, 0.9); ctx.fillRect(-half, yl - 1, half * 2, 2);
    ctx.fillStyle = rgba(C.violet, 0.15); ctx.fillRect(-half, yl - 7, half * 2, 14);
    ctx.restore();
  }
  // ---- S2..S5 the drop
  else if (u < END) {
    const shot = u < 24 ? 2 : u < 32 ? 3 : u < 40 ? 4 : 5;
    const bass = feat('bass', t), sub = feat('sub', t);
    const hue = Math.floor((u - DROP) / 8) % 2 === 0 ? C.violet : mixc(C.violet, C.lav, 0.35);
    centreGlow(ctx, X, Y, R, 0.05 + 0.16 * sub + 0.18 * kick);
    drawParticles(ctx, u, t, X, Y, R, 1.6 + 2.0 * bass, 0.75, shot === 4);
    if (shot === 3) {
      // depth echoes: the same ring at three depths
      for (const [zz, a] of [[0.9, 0.25], [1.8, 0.12], [-0.9, 0.18]]) {
        drawRing(ctx, u, t, cam, X, Y, R, { tickLen: 0.08, specAmt: 0.5, warp: 0.6, bright: a, z: zz, col: hue, breathe: 1, kickLight: 0.3, lw: 0.8 });
      }
      const rot = u * 0.25;
      for (let k = 0; k < 3; k++) drawPoly(ctx, cam, X, Y, R, 3, 1.55 + 0.1 * k, rot * (k % 2 ? -1 : 1) + k, 0.3 * (k - 1), C.lav, 0.22 + 0.25 * bass, 1.4);
    }
    if (shot === 5) {
      drawRing(ctx, u, t, cam, X, Y, R, { tickLen: 0.05, specAmt: 0.6, warp: 0.4, bright: 0.35, z: 0, col: C.lav, breathe: 0.5, kickLight: 0.2, lw: 0.7, scale: 1 });
      ctx.save(); ctx.scale(1.42, 1.42);
      drawRing(ctx, u, t, cam, X / 1.42, Y / 1.42, R, { tickLen: 0.04, specAmt: 0.8, warp: 0.3, bright: 0.28, col: hue, breathe: 0.4, kickLight: 0.15, lw: 0.6 });
      ctx.restore();
      drawPoly(ctx, cam, X, Y, R, 6, 2.05, Math.PI / 6 + u * 0.04, 0, C.white, 0.18 + 0.4 * kick, 1.6);
      drawPoly(ctx, cam, X, Y, R, 6, 2.22, Math.PI / 6 - u * 0.03, 0, C.violet, 0.25, 1.2);
    }
    drawRing(ctx, u, t, cam, X, Y, R, { tickLen: 0.10, specAmt: 1, warp: 1, bright: 1.15, col: hue, breathe: 1, kickLight: 1, lw: shot === 4 ? 2.2 : 1 });
    drawShards(ctx, t, cam, X, Y, R, shot === 4 ? 0.6 : 1);
    if (u < 17) shockwave(ctx, cam, X, Y, R, t - D.drop, 1.0);
  }
  // ---- S6 ending: the last downbeat, then the ring collapses into a point of light
  else {
    const dt = t - D.ending;
    const col = mixc(C.violet, C.lav, 0.2);
    const collapse = E.inOutCubic(prog(u, END + 0.6, END + 2.6));
    const rr = (1 - collapse) ** 1.2;
    if (rr > 0.004) {
      centreGlow(ctx, X, Y, R * (0.4 + 0.6 * rr), 0.25 + 0.6 * kick);
      drawParticles(ctx, u, t, X, Y, R, 1.0, 0.7 * (1 - collapse));
      ctx.save(); ctx.scale(rr, rr);
      drawRing(ctx, u, t, cam, X / rr, Y / rr, R, { tickLen: 0.12 * (0.3 + 0.7 * rr), specAmt: 0.6, warp: 0.6, bright: 1.2 + 0.8 * kick, col, breathe: 1, kickLight: 1 });
      ctx.restore();
      shockwave(ctx, cam, X, Y, R, dt, 1.0);
    }
    // the point of light, then black
    const pt = bumpIn(u, END + 1.8, END + 2.6) * (1 - E.inQuad(prog(u, END + 2.7, END + 3.6)));
    if (pt > 0.002) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = pt; const s = R * 0.55;
      ctx.drawImage(SPR.glowW, X - s / 2, Y - s / 2, s, s);
      ctx.globalAlpha = pt * 0.5; const s2 = R * 1.8;
      ctx.drawImage(SPR.glowV, X - s2 / 2, Y - s2 / 2, s2, s2);
      ctx.restore();
    }
  }
  ctx.restore();

  // ---- frequency wave, screen space, lower third (above the social UI safe zone)
  let wa = 0, wamp = 0;
  if (u < 15) { wa = 0.15 + 0.55 * riser; wamp = 30 + 120 * riser; }
  else if (u < DROP) { wa = 0.12; wamp = 10; }
  else if (u < END) { const shot = u < 24 ? 2 : u < 32 ? 3 : u < 40 ? 4 : 5; wa = shot === 4 ? 0.35 : 0.85; wamp = 210; }
  else { wa = 0.85 * (1 - E.inOutCubic(prog(u, END + 0.4, END + 2.2))); wamp = 210; }
  drawWave(ctx, u, t, H * 0.745, wamp, wa);

  // ---- the one structural flash: the drop downbeat (and a softer one on the final hit)
  const fl = Math.max(pulse(t - D.drop, 0.09) * (t >= D.drop ? 1 : 0), 0.55 * pulse(t - D.ending, 0.08) * (t >= D.ending ? 1 : 0));
  if (fl > 0.003) { ctx.fillStyle = rgba(C.white, fl * 0.62); ctx.fillRect(0, 0, W, H); }
}

const bumpIn = (u, a, b) => E.outCubic(prog(u, a, b));

M.film({
  samples: (t) => (t < 7.1 ? 3 : 4),
  shutter: 0.5,
  hits: [],
  async init() {
    D = await fetch('data.json').then((r) => r.json());
    SPR.glowV = glowSprite(256, C.violet);
    SPR.glowW = glowSprite(256, C.white);
    SPR.beamW = beamSprite();
    SPR.beamV = tint(SPR.beamW, C.violet);
    SPR.grain = [grainTile(11), grainTile(12), grainTile(13)];
  },
  draw,
  post(ctx, u, t) {
    if (!D) return;
    // vignette
    const g = ctx.createRadialGradient(W / 2, H * 0.45, H * 0.25, W / 2, H * 0.48, H * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // seeded film grain (per frame offset), very light
    const fi = Math.round(t * 60);
    const tile = SPR.grain[fi % 3];
    const ox = Math.floor(hash01(fi, 5) * 384), oy = Math.floor(hash01(fi, 9) * 384);
    ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.10;
    for (let y = -oy; y < H; y += 384) for (let x = -ox; x < W; x += 384) ctx.drawImage(tile, x, y);
    ctx.restore();
    // the film ends on true black (#000): no grain, no lifted floor, nothing written
    const outK = prog(t, 24.42, 24.70);
    if (outK > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, outK).toFixed(4)})`; ctx.fillRect(0, 0, W, H); }
  },
});
