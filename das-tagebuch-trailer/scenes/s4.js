// SZENE 4 – DIE WAHRHEIT (34–49 s): a message, an old photograph, the diary under the lamp,
// a door that opens, a silhouette, a marked date. Faster cuts, heartbeat underneath.
import {
  W, H, P, pick, C, F, IN, SCALE, E, clamp, lerp, sm, win, logz, noise1, hash01, mulberry32,
  plate, toScreen, black, tint, glow, dust, card, handwrite, handheld, phone, setT, glitch, streak,
} from './common.js';

// cached soft-focus copies of big layers (blurred once at init, not per frame)
const SOFT = {};
export function softCopy(img, key, r) {
  if (SOFT[key]) return SOFT[key];
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.width / 2); cv.height = Math.round(img.height / 2);
  const c = cv.getContext('2d');
  c.filter = `blur(${r}px)`;
  c.drawImage(img, 0, 0, cv.width, cv.height);
  SOFT[key] = cv;
  return cv;
}

// ------------------------------------------------------------------ Jason looks at a message (visualisation)
export function jasonPhone(ctx, t, IMG, META, lt, CAST, { dur = 2.0 } = {}) {
  setT(t);
  const p = clamp(lt / dur);
  // dark room, cold window far behind
  plate(ctx, IMG.desk_lamp, { x: 1100, y: 900, z: 1.6 }, 1);
  black(ctx, 0.55);
  tint(ctx, '#1a2a48', 0.7, 'soft-light');
  const real = CAST.jason && IMG[CAST.jason];
  const h = handheld(t, 0.7, 101);
  if (real) {
    const img = IMG[CAST.jason];
    const s = Math.max(W / img.width, H / img.height) * logz(1.05, 1.12, p);
    ctx.drawImage(img, W / 2 - img.width * s / 2 + h.dx, H / 2 - img.height * s / 2 + h.dy, img.width * s, img.height * s);
    tint(ctx, '#1a2a48', 0.55, 'soft-light');
  } else {
    const sil = META.sil, img = IMG.sil_him_phone;
    const s = pick({ '16x9': 0.62, '9x16': 0.5 }) * logz(1.0, 1.05, p);
    const nx = pick({ '16x9': W * 0.40, '9x16': W * 0.58 }) + h.dx, ny = pick({ '16x9': H * 0.43, '9x16': H * 0.33 }) + h.dy;
    ctx.drawImage(img, nx - sil.him_nose[0] * s, ny - sil.him_nose[1] * s, img.width * s, img.height * s);
    glow(ctx, nx + 40, ny + 120, 380, '#5a86d8', 0.28, 'screen');
  }
  // the phone, foreground, readable
  const pw = pick({ '16x9': 400, '9x16': 400 });
  const k = sm(0.15, 0.4, lt);
  phone(ctx, pick({ '16x9': W * 0.76, '9x16': W * 0.5 }) + h.dx * 1.6, pick({ '16x9': H * 0.74, '9x16': H * 0.80 }) + h.dy * 1.6, pw, pick({ '16x9': 0.16, '9x16': 0.06 }), {
    on: 1, light: 1, time: '02:13', banner: ['Unbekannte Nummer', 'Woher habt ihr das Tagebuch?'], bannerK: k, lines: [],
  });
  tint(ctx, '#0e1a2a', 0.25, 'soft-light');
}

// ------------------------------------------------------------------ Laura looks at an old, torn photograph
export function lauraPhoto(ctx, t, IMG, META, lt, CAST, { dur = 2.0 } = {}) {
  const p = clamp(lt / dur);
  plate(ctx, IMG.table_dark, { x: 2600, y: 1400, z: logz(1.05, 1.12, p) });
  const ph = IMG.photo_torn;
  const lift = E.inOutSine(sm(0.2, dur, lt));
  const pw = pick({ '16x9': 760, '9x16': 760 }) * (1 + 0.08 * lift);
  const s = pw / ph.width;
  const h = handheld(t, 0.5, 111);
  const cx = pick({ '16x9': W * 0.57, '9x16': W * 0.52 }) + h.dx, cy = pick({ '16x9': H * 0.53, '9x16': H * 0.56 }) + h.dy;
  ctx.save();
  ctx.translate(cx + 30 + 40 * lift, cy + 40 + 50 * lift);
  ctx.rotate(lerp(-0.14, -0.06, lift));
  ctx.globalAlpha = 0.55; ctx.filter = `blur(${(10 + 25 * lift) * SCALE}px)`;
  ctx.fillStyle = '#000'; ctx.fillRect(-ph.width * s * 0.5, -ph.height * s * 0.5, ph.width * s * 0.58, ph.height * s);
  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(lerp(-0.14, -0.06, lift)); ctx.scale(1, lerp(0.94, 1, lift));
  ctx.drawImage(ph, -ph.width * s * 0.5, -ph.height * s * 0.5, ph.width * s, ph.height * s);
  ctx.restore();
  glow(ctx, cx, cy - 120, 700, '#ffc890', 0.18, 'soft-light');
  // her, out of focus at the left edge, looking down at it (or the real photo, if supplied)
  const real = CAST.laura && IMG[CAST.laura];
  if (real) {
    const img = IMG[CAST.laura];
    const sc = (H * 0.95) / img.height;
    ctx.save(); ctx.globalAlpha = 0.95; ctx.filter = `blur(${10 * SCALE}px)`;
    ctx.drawImage(img, -img.width * sc * 0.35, H * 0.02, img.width * sc, img.height * sc); ctx.restore();
  } else {
    const soft = softCopy(IMG.sil_her_lamp, 'her_lamp', 10);
    const sc = pick({ '16x9': 0.62, '9x16': 0.42 }) * 2;
    ctx.save();
    ctx.translate(pick({ '16x9': W * 0.02, '9x16': -W * 0.08 }), pick({ '16x9': -H * 0.18, '9x16': -H * 0.04 }));
    ctx.scale(-1, 1);
    ctx.drawImage(soft, -soft.width * sc, 0, soft.width * sc, soft.height * sc);
    ctx.restore();
  }
  tint(ctx, '#3a2010', 0.2, 'soft-light');
}

// ------------------------------------------------------------------ the diary under the desk lamp
export function deskLamp(ctx, t, IMG, META, lt, { dur = 1.6 } = {}) {
  const p = clamp(lt / dur);
  const cam = { x: pick({ '16x9': 2950, '9x16': 2600 }), y: pick({ '16x9': 1420, '9x16': 1600 }), z: logz(1.04, 1.12, p) };
  const h = handheld(t, 0.4, 121);
  cam.ax = W / 2 + h.dx; cam.ay = H / 2 + h.dy;
  plate(ctx, IMG.desk_lamp, cam);
  const fl = lt > 0.75 && lt < 1.05 ? (hash01(Math.floor(t * 24), 2) < 0.5 ? 0.55 : 0.1) : 0;
  black(ctx, fl);
  const [lx, ly, s] = toScreen(IMG.desk_lamp, cam, META.desk.lamp[0], META.desk.lamp[1]);
  dust(ctx, t, { n: 80, seed: 122, size: [1, 3], alpha: 0.5 * (1 - fl), box: [lx - 900 * s, ly, lx + 300 * s, ly + 1200 * s], speed: 0.4 });
}

// ------------------------------------------------------------------ a door opens (and a figure stands in the light)
function leafStrips(ctx, IMG, cam, theta, { light = 1 } = {}) {
  const m = META_DOOR;
  const [dx, dy, dw, dh] = m.door, fy = m.floor_y;
  const vx = dx + dw * 0.3, vy = 1300, f = 3200;
  const leaf = IMG.door_leaf;
  const N = 48;
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N;
    const proj = (u) => {
      const X = dx + u * dw * Math.cos(theta), Z = u * dw * Math.sin(theta), k = f / (f + Z);
      return [vx + (X - vx) * k, vy + (dy - vy) * k, vy + (fy - vy) * k];
    };
    const [xa, ta, ba] = proj(u0), [xb] = proj(u1);
    const [sx0, sy0, s] = toScreen(IMG.door_room, cam, xa, ta);
    const [sx1] = toScreen(IMG.door_room, cam, xb, ta);
    const [, sy1] = toScreen(IMG.door_room, cam, xa, ba);
    const w = Math.max(0.6, sx1 - sx0 + 0.6);
    ctx.drawImage(leaf, u0 * leaf.width, 0, leaf.width / N + 0.5, leaf.height, sx0, sy0, w, sy1 - sy0);
  }
  // the turning leaf falls into shadow; its far edge catches the light behind it
  const [ex] = toScreen(IMG.door_room, cam, vx + (dx + dw * Math.cos(theta) - vx) * f / (f + dw * Math.sin(theta)), 0);
  return ex;
}
let META_DOOR = null;
export function doorShot(ctx, t, IMG, META, lt, { theta0 = 0, theta1 = 1.2, openFrom = 0.1, openDur = 2.2, figure = 0, push = [1.0, 1.04], dur = 2.4, flicker = 0 } = {}) {
  META_DOOR = META.door;
  const [dx, dy, dw, dh] = META.door.door, fy = META.door.floor_y;
  const p = clamp(lt / dur);
  const cam = { x: dx + dw * 0.45, y: pick({ '16x9': 1500, '9x16': 1450 }), z: logz(push[0], push[1], p) };
  const h = handheld(t, 0.5, 131);
  cam.ax = W / 2 + h.dx; cam.ay = H / 2 + h.dy;
  const q = E.inOutSine(clamp((lt - openFrom) / openDur));
  const theta = lerp(theta0, theta1, q);
  const open = Math.sin(theta);
  let lightK = 1;
  if (flicker) { const r = hash01(Math.floor(t * 24 / 2), 17); lightK = r < 0.25 ? 0.08 : r < 0.4 ? 0.5 : 1; }
  plate(ctx, IMG.door_beyond, cam, lightK);
  if (figure > 0) {   // someone stands in the hallway, backlit, still
    const fig = IMG.figure;
    const [fx, fyy, s] = toScreen(IMG.door_room, cam, dx + dw * 0.52, fy - 40);
    const fh = 1700 * s, fw = fh * fig.width / fig.height;
    ctx.save(); ctx.globalAlpha = figure; ctx.drawImage(fig, fx - fw / 2, fyy - fh, fw, fh); ctx.restore();
  }
  const ex = leafStrips(ctx, IMG, cam, theta);
  plate(ctx, IMG.door_room, cam);
  // light through the gap: on the floor toward us and in the air of the dark room
  const [sx0, sy0, s] = toScreen(IMG.door_room, cam, dx, fy);
  const [sx1] = toScreen(IMG.door_room, cam, dx + dw, fy);
  const gapL = Math.max(ex, sx0), gapR = sx1;
  const A = open * lightK;
  if (A > 0.01) {
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    const g = ctx.createLinearGradient(0, sy0, 0, H);
    g.addColorStop(0, `rgba(255,224,170,${0.55 * A})`); g.addColorStop(1, 'rgba(255,224,170,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(gapL, sy0); ctx.lineTo(gapR, sy0); ctx.lineTo(gapR + (gapR - W / 2) * 1.2 + 300, H + 40); ctx.lineTo(gapL + (gapL - W / 2) * 1.2 - 200, H + 40); ctx.closePath(); ctx.fill();
    const [, ty] = toScreen(IMG.door_room, cam, 0, dy);
    glow(ctx, (gapL + gapR) / 2, (ty + sy0) / 2, (sy0 - ty) * 0.9, '#ffe2b0', 0.30 * A, 'screen', 1.2);
    streak(ctx, gapL, (ty + sy0) / 2, (sy0 - ty) * 0.55, 6, '#fff1d8', 0.5 * A);
    ctx.restore();
  }
  tint(ctx, '#0e1a2a', 0.25, 'soft-light');
}

// ------------------------------------------------------------------ a page with a date, circled in red
export function datePage(ctx, t, IMG, META, lt, { dur = 1.8, circleFrom = 0.3, circleDur = 0.9 } = {}) {
  const img = IMG.diary_page;
  const p = clamp(lt / dur);
  const sc = Math.max(W / img.width, H / img.height) * pick({ '16x9': 1.8, '9x16': 1.5 }) * logz(1.0, 1.06, p);
  const h = handheld(t, 0.5, 141);
  ctx.save();
  ctx.translate(W / 2 + h.dx, H / 2 + h.dy); ctx.rotate(0.05 + lerp(0, 0.02, p) + h.r);
  ctx.drawImage(img, -img.width * sc * 0.5, -img.height * sc * 0.45, img.width * sc, img.height * sc);
  const fs = pick({ '16x9': 110, '9x16': 90 });
  handwrite(ctx, ['Freitag, 12. März'], -fs * 4.1, -fs * 0.1, { size: fs, alpha: 0.92 });
  if (P) handwrite(ctx, ['Wenn ich bis dahin', 'nichts sage, dann', 'ist es zu spät.'], -fs * 4.6, fs * 1.5, { size: fs * 0.8, alpha: 0.5, blur: 4 });
  else {
    handwrite(ctx, ['Wenn ich bis dahin nichts sage,'], -fs * 4.6, fs * 1.5, { size: fs * 0.8, alpha: 0.5, blur: 4 });
    handwrite(ctx, ['dann ist es zu spät.'], -fs * 4.6, fs * 2.7, { size: fs * 0.8, alpha: 0.4, blur: 6 });
  }
  // the red circle: one pen stroke, a little more than a full turn, uneven
  const q = E.inOutSine(clamp((lt - circleFrom) / circleDur));
  if (q > 0) {
    ctx.save();
    ctx.strokeStyle = C.red; ctx.lineWidth = fs * 0.07; ctx.lineCap = 'round'; ctx.globalAlpha = 0.9;
    ctx.beginPath();
    const n = 90, turns = 1.12 * q;
    for (let i = 0; i <= n; i++) {
      const a = -2.6 + (i / n) * turns * Math.PI * 2;
      const rr = 1 + 0.04 * Math.sin(a * 3 + 1) + (i / n) * 0.06;
      const x = Math.cos(a) * fs * 4.9 * rr, y = -fs * 0.35 + Math.sin(a) * fs * 1.05 * rr;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(20,12,6,0.85)'); g.addColorStop(0.3, '#fff'); g.addColorStop(0.7, '#fff'); g.addColorStop(1, 'rgba(20,12,6,0.9)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  tint(ctx, '#3a2410', 0.25, 'soft-light');
}

export function scene4(ctx, t, IMG, META, CAST) {
  if (t < 34.4) { black(ctx); return; }
  if (t < 36.4) return jasonPhone(ctx, t, IMG, META, t - 34.4, CAST);
  if (t < 38.4) return lauraPhoto(ctx, t, IMG, META, t - 36.4, CAST);
  if (t < 40.0) return deskLamp(ctx, t, IMG, META, t - 38.4);
  if (t < 42.4) return doorShot(ctx, t, IMG, META, t - 40.0);
  if (t < 44.0) {
    const lt = t - 42.4;
    const blackout = lt > 0.25 && lt < 0.42;
    doorShot(ctx, t, IMG, META, lt, { theta0: 1.2, theta1: 1.2, figure: lt > 0.42 ? 1 : 0, push: [1.04, 1.16], dur: 1.6 });
    if (blackout) black(ctx, 0.92);
    return;
  }
  if (t < 45.8) return datePage(ctx, t, IMG, META, t - 44.0);
  black(ctx);
  card(ctx, '', t, 46.0, 48.85, { lines: ['NICHT JEDE GESCHICHTE', 'WILL ERZÄHLT WERDEN.'], fi: 0.8, fo: 0.5 });
}
export function scene4post(ctx, t) {
  if (t >= 47.2 && t < 47.3) glitch(ctx, t, 0.5, 6);
}
