// SZENE 1 – DER ANFANG (0–8 s) and SZENE 2 – ZWEI MENSCHEN (8–20 s).
import {
  W, H, P, pick, C, F, IN, SCALE, E, clamp, lerp, sm, win, logz, noise1, hash01, mulberry32,
  plate, toScreen, black, tint, glow, streak, dust, card, txt, phone, setT, handheld,
} from './common.js';

// ------------------------------------------------------------------ S1: city at blue hour
// cam for the mid layer; the other layers follow with less/more travel (parallax).
function cityCam(t, push) {
  const p = clamp(push);
  const z = logz(1.0, 1.075, p);
  const x = pick({ '16x9': lerp(2560, 2700, p), '9x16': lerp(2900, 2990, p) });
  const y = pick({ '16x9': lerp(1640, 1600, p), '9x16': 1560 });
  return { x, y, z };
}
function layerCam(c, d) { // d: 0 sky .. 1 mid .. 1.6 near
  return { x: 2600 + (c.x - 2600) * d, y: 1462 + (c.y - 1462) * Math.min(1, d), z: 1 + (c.z - 1) * d };
}
export function city(ctx, t, IMG, META, { push, alpha = 1, golden = 0 }) {
  const c = cityCam(t, push);
  const sky = layerCam(c, 0.25), far = layerCam(c, 0.6), mid = c, near = layerCam(c, 1.6);
  plate(ctx, IMG.city_sky, sky);
  // slow cloud drift: a second, offset pass of the sky, very faint
  plate(ctx, IMG.city_sky, { ...sky, x: sky.x - t * 6 }, 0.25, 'screen');
  plate(ctx, IMG.city_far, far);
  // haze between far and mid
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  const [, hy] = toScreen(IMG.city_mid, mid, 0, META.city.waterline);
  const hg = ctx.createLinearGradient(0, hy - 260, 0, hy + 20);
  hg.addColorStop(0, 'rgba(60,72,98,0)'); hg.addColorStop(1, 'rgba(70,74,96,0.32)');
  ctx.fillStyle = hg; ctx.fillRect(0, hy - 260, W, 280); ctx.restore();
  plate(ctx, IMG.city_mid, mid);
  // twinkling windows (a few switch on and off) and red aviation lights
  ctx.save();
  const tw = META.city.twinkle.mid;
  tw.forEach(([x, y, w, h], i) => {
    const ph = Math.floor(t * 0.7 + hash01(i, 3) * 5);
    const on = hash01(ph * 31 + i, 9) < 0.5;
    if (on) return;
    const [sx, sy, s] = toScreen(IMG.city_mid, mid, x, y);
    ctx.fillStyle = 'rgba(10,14,22,0.9)'; ctx.fillRect(sx, sy, w * s, h * s);
  });
  META.city.reds.mid.concat(META.city.reds.far).forEach(([x, y], i) => {
    const lay = i < META.city.reds.mid.length ? mid : far;
    const [sx, sy] = toScreen(IMG.city_mid, lay, x, y);
    const k = Math.max(0, Math.sin((t * 1.1 + i * 0.37) * Math.PI * 2)) ** 6;
    glow(ctx, sx, sy, 10 + 10 * k, '#ff3a2a', 0.25 + 0.75 * k, 'lighter');
  });
  // traffic along the far bank: tiny moving lights + their reflections
  const [, wy, ws] = toScreen(IMG.city_mid, mid, 0, META.city.waterline - 12);
  for (let i = 0; i < 26; i++) {
    const r = mulberry32(400 + i);
    const dir = r() < 0.5 ? 1 : -1, sp = 20 + 40 * r();
    const x = ((r() * W * 1.4 + dir * t * sp) % (W * 1.4) + W * 1.4) % (W * 1.4) - W * 0.2;
    const col = dir > 0 ? '#ffe8c0' : '#ff5a3a';
    glow(ctx, x, wy, 4 + 3 * r(), col, 0.8, 'lighter');
    glow(ctx, x, wy + 30 * ws * 3, 3, col, 0.18, 'lighter', 6);
  }
  ctx.restore();
  plate(ctx, IMG.city_near, near);
  if (golden > 0) tint(ctx, '#c8743a', golden * 0.5, 'soft-light');
  tint(ctx, '#0e1a2a', 0.18, 'soft-light');
  if (alpha < 1) black(ctx, 1 - alpha);
}

export function scene1(ctx, t, IMG, META) {
  black(ctx);
  if (t > 4.2) city(ctx, t, IMG, META, { push: (t - 4.2) / 7.6, alpha: sm(4.3, 6.6, t) });
  // the first words, white on black, before the picture comes up
  card(ctx, 'MANCHES BEGINNT GANZ NORMAL.', t, 0.7, 4.95, { fi: 1.2, fo: 0.8, lines: P ? ['MANCHES BEGINNT', 'GANZ NORMAL.'] : null });
}

// ------------------------------------------------------------------ S2a: two facades, two windows light up
function windowLight(t, on) {
  // a lamp switching on: two quick flickers, then steady
  if (t < on) return 0;
  const d = t - on;
  if (d < 0.06) return 0.7;
  if (d < 0.12) return 0.1;
  if (d < 0.2) return 0.9;
  if (d < 0.26) return 0.35;
  return Math.min(1, 0.8 + d);
}
export function facades(ctx, t, IMG, META, lt) {
  const fm = META.facades;
  const [lx, ly, lw, lh] = fm.hero_l, [rx, ry, rw, rh] = fm.hero_r;
  const cx = (lx + lw / 2 + rx + rw / 2) / 2;
  let cam;
  if (P) {   // portrait: pan from the left window to the right one as they light up
    const p = E.inOutCubic(sm(0.9, 2.6, lt));
    cam = { x: lerp(lx + lw / 2, rx + rw / 2, p), y: lerp(ly + lh / 2, ry + rh / 2, p) + 60, z: logz(1.05, 1.12, lt / 3.8) };
  } else {
    cam = { x: cx + lerp(-40, 40, lt / 3.8), y: (ly + ry) / 2 + 260, z: logz(1.22, 1.32, lt / 3.8) };
  }
  const h = handheld(t, 0.6, 21);
  cam.ax = W / 2 + h.dx; cam.ay = H / 2 + h.dy;
  plate(ctx, IMG.facades, cam);
  const kl = windowLight(lt, 0.7), kr = windowLight(lt, P ? 2.3 : 1.55);
  const [bxl, byl, bwl, bhl] = fm.win_l_box, [bxr, byr, bwr, bhr] = fm.win_r_box;
  // the lit window layers are full-res crops placed at their plate offset
  for (const [img, k, bx, by] of [[IMG.win_l, kl, bxl, byl], [IMG.win_r, kr, bxr, byr]]) {
    if (k <= 0) continue;
    const [sx, sy, s] = toScreen(IMG.facades, cam, bx, by);
    ctx.save(); ctx.globalAlpha = k; ctx.drawImage(img, sx, sy, img.width * s, img.height * s); ctx.restore();
  }
  tint(ctx, '#0e1a2a', 0.2, 'soft-light');
  // a soft dark burn behind the words
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.4);
  g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  card(ctx, 'ZWEI MENSCHEN.', lt, 1.1, 3.75, { fi: 0.9, fo: 0.5, y: P ? H * 0.5 : H / 2 });
}

// ------------------------------------------------------------------ S2b: two phones, two rooms (a diptych)
export function phones(ctx, t, IMG, META, lt) {
  setT(t);
  const halves = P ? [[0, 0, W, H / 2], [0, H / 2, W, H / 2]] : [[0, 0, W / 2, H], [W / 2, 0, W / 2, H]];
  const push = logz(1.0, 1.05, lt / 2.6);
  halves.forEach(([x, y, w, h], i) => {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.translate(x + w / 2, y + h / 2); ctx.scale(push, push); ctx.translate(-(x + w / 2), -(y + h / 2));
    plate(ctx, IMG.fabric, { x: i ? 3400 : 1600, y: i ? 1700 : 1200, z: P ? 1.0 : 1.4, ax: x + w / 2, ay: y + h / 2, rot: i ? 0.3 : -0.2 });
    tint(ctx, i ? '#2a2016' : '#0e1a2a', 0.5, 'soft-light');
    const pw = pick({ '16x9': 400, '9x16': 330 });
    const px = x + w / 2 + (i ? -20 : 20), py = y + h / 2 + pick({ '16x9': 150, '9x16': 210 });
    if (i === 0) {
      const on = sm(0.25, 0.45, lt);
      phone(ctx, px, py, pw, -0.10, {
        on, light: on, time: '23:47', banner: ['Neue Nachricht', 'Ich hab dein Video gesehen.'], bannerK: win(lt, 0.35, 1.25, 0.25, 0.3),
        lines: [{ text: 'Ich hab dein Video gesehen.', me: false, k: sm(1.1, 1.4, lt) }],
      });
    } else {
      const on = sm(0.55, 0.75, lt);
      phone(ctx, px, py, pw, 0.08, {
        on, light: on, time: '23:48',
        lines: [{ text: 'Ich hab dein Video gesehen.', me: false, k: on }, { text: 'Und ich deins.', me: true, k: sm(1.55, 1.85, lt) }],
      });
    }
    ctx.restore();
  });
  // the seam between the two rooms
  ctx.fillStyle = '#000';
  if (P) ctx.fillRect(0, H / 2 - 3, W, 6); else ctx.fillRect(W / 2 - 3, 0, 6, H);
}

// ------------------------------------------------------------------ S2c: golden hour, two silhouettes drawing closer
export function golden(ctx, t, IMG, META, lt, { dur = 4.8, intensity = 0, dyingFrom = 99 } = {}) {
  const sil = META.sil;
  const p = clamp(lt / dur);
  const sunY = pick({ '16x9': H * 0.47, '9x16': H * 0.42 });
  // the light pulls the camera in (push into the gap between the faces)
  const into = E.inCubic(sm(dur - 1.6, dur, lt));
  const zoom = logz(1.0, 1.35, into) * logz(1.0, 1.04, p);
  ctx.save();
  ctx.translate(W / 2, sunY); ctx.scale(zoom, zoom); ctx.translate(-W / 2, -sunY);
  plate(ctx, IMG.golden_bg, { x: 2600 + lt * 12, y: 1755, z: 1.05, ax: W / 2, ay: sunY });
  const s = pick({ '16x9': 1260 / 2400, '9x16': 0.47 });
  const gap = pick({ '16x9': lerp(0.085, 0.032, E.outCubic(p)) * W, '9x16': lerp(0.07, 0.03, E.outCubic(p)) * W });
  const hd = handheld(t, 0.5, 31);
  const drawSil = (img, nose, side, breath) => {
    const nx = W / 2 + (side < 0 ? -gap / 2 : gap / 2) + hd.dx * 0.3;
    const ny = sunY + 10 + breath;
    const x0 = nx - nose[0] * s, y0 = ny - nose[1] * s;
    ctx.drawImage(img, x0, y0, img.width * s, img.height * s);
  };
  drawSil(IMG.sil_him_gold, sil.him_nose, -1, Math.sin(t * 1.3) * 2);
  drawSil(IMG.sil_her_gold, sil.her_nose, 1, Math.sin(t * 1.1 + 1) * 2);
  // light wrap: the sun bleeds over the edges, flare across, warm dust in the air
  const pulse = 0.9 + 0.1 * Math.sin(t * 2.1);
  glow(ctx, W / 2, sunY, pick({ '16x9': 320, '9x16': 260 }) * (1 + into * 0.8), '#fff0c8', (0.55 + 0.35 * into) * pulse);
  glow(ctx, W / 2, sunY, 900, '#ffb060', 0.22);
  streak(ctx, W / 2, sunY, W * 0.6, 5 + 14 * into, '#ffd9a0', 0.30 + 0.4 * into);
  streak(ctx, W / 2, sunY, W * 0.35, 3, '#ffffff', 0.5);
  ctx.restore();
  dust(ctx, t, { n: 70, seed: 41, size: [1.2, 3.5], alpha: 0.5, box: [0, IN.y0, W, IN.y1], speed: 0.6 });
  tint(ctx, '#c8743a', 0.18, 'soft-light');
  if (intensity) tint(ctx, '#ffffff', intensity * 0.15, 'screen');
  // the light dies: a failing bulb, then dark
  if (lt > dyingFrom) {
    const d = lt - dyingFrom;
    const seq = [1, 0.15, 0.85, 0.05, 0.5, 0.0, 0.25, 0, 0];
    const k = seq[Math.min(seq.length - 1, Math.floor(d / 0.09))];
    black(ctx, 1 - k);
  }
}

// ------------------------------------------------------------------ optional: real photos (images/cast/)
export function memories(ctx, t, IMG, list, lt, dur) {
  const n = list.length, seg = dur / n;
  const i = Math.min(n - 1, Math.floor(lt / seg));
  const img = IMG[list[i]];
  if (!img) return;
  const k = (lt - i * seg) / seg;
  const z = logz(1.04, 1.12, k);
  const s = Math.max(W / img.width, IN.h / img.height) * z;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, IN.y0, W, IN.h); ctx.clip();
  ctx.drawImage(img, W / 2 - (img.width * s) / 2 + lerp(-20, 20, k), H / 2 - (img.height * s) / 2, img.width * s, img.height * s);
  ctx.restore();
  tint(ctx, '#c8743a', 0.35, 'soft-light');
  glow(ctx, W * 0.85, IN.y0 + 80, 700, '#ffb060', 0.35 * (0.6 + 0.4 * Math.sin(t * 3)));
}

export function scene2(ctx, t, IMG, META, CAST) {
  if (t < 11.8) return facades(ctx, t, IMG, META, t - 8.0);
  if (t < 14.4) return phones(ctx, t, IMG, META, t - 11.8);
  const mem = CAST.memories || [];
  if (mem.length && t < 16.8) return memories(ctx, t, IMG, mem, t - 14.4, 2.4);
  const g0 = mem.length ? 16.8 : 14.4;
  golden(ctx, t, IMG, META, t - g0, { dur: 19.25 - g0, dyingFrom: 19.25 - g0 });
  card(ctx, 'EINE GESCHICHTE.', t, mem.length ? 17.0 : 15.4, 18.7, { fi: 0.9, fo: 0.5, y: pick({ '16x9': IN.y1 - 80, '9x16': H * 0.78 }) });
}
