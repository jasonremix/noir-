// SZENE 3 – DAS GEHEIMNIS (20–34 s): attic + box, the lid, the diary, dark corridors, the message.
import {
  W, H, P, pick, C, F, IN, SCALE, E, clamp, lerp, sm, win, logz, noise1, hash01, mulberry32,
  plate, toScreen, black, tint, glow, dust, beam, pointInPoly, card, handwrite, handheld, glitch,
} from './common.js';

// ------------------------------------------------------------------ attic: light falls on an old box
export function attic(ctx, t, IMG, META, lt, { dur = 3.6, flicker = 0 } = {}) {
  const m = META.attic;
  const [wx, wy, ww, wh] = m.window;
  const bt = m.box_top;
  const bcx = (bt[0][0] + bt[1][0] + bt[2][0] + bt[3][0]) / 4, bcy = (bt[0][1] + bt[2][1]) / 2;
  const p = clamp(lt / dur);
  let cam;
  if (P) {   // portrait: tilt from the window down the beam to the box
    const q = E.inOutCubic(sm(0.2, dur - 0.4, lt));
    cam = { x: lerp(wx + ww / 2 + 300, bcx, q), y: lerp(wy + wh / 2 + 200, bcy, q), z: logz(1.0, 1.08, p) };
  } else {
    cam = { x: lerp(2700, bcx - 250, E.inOutSine(p)), y: lerp(1450, bcy - 120, E.inOutSine(p)), z: logz(1.0, 1.16, p) };
  }
  const h = handheld(t, 0.5, 51);
  cam.ax = W / 2 + h.dx; cam.ay = H / 2 + h.dy;
  plate(ctx, IMG.attic, cam);
  const [x0, y0, s] = toScreen(IMG.attic, cam, wx, wy);
  const [x1, y1] = toScreen(IMG.attic, cam, wx + ww, wy + wh);
  const [px, py] = toScreen(IMG.attic, cam, bcx + 40, bcy + 40);
  const clouds = 0.82 + 0.18 * noise1(t * 0.6, 77) - flicker * (hash01(Math.floor(t * 12), 5) < 0.3 ? 0.5 : 0);
  glow(ctx, (x0 + x1) / 2, (y0 + y1) / 2, ww * s * 1.4, '#dfe9ff', 0.55 * clouds);
  beam(ctx, t, { from: [x0 + (x1 - x0) * 0.1, y0 + (y1 - y0) * 0.15, x1, y1], to: [px, py, 640 * s, 220 * s], color: '#cfe0ff', a: 0.95 * clouds, seed: 3 });
  const poly = [[x0, y0], [x1, y0], [x1, y1], [px + 640 * s, py], [px, py + 220 * s], [px - 640 * s, py]];
  dust(ctx, t, { n: 260, seed: 52, size: [1.0, 3.2], alpha: 0.9 * clouds, box: [Math.min(x0, px - 700 * s), y0, px + 700 * s, py + 240 * s],
    inside: (x, y) => (pointInPoly(x, y, poly) ? 1 : 0.06), speed: 0.5, bokeh: 0.04 });
  glow(ctx, px, py - 60 * s, 520 * s, '#bcd0ff', 0.22 * clouds, 'screen', 0.45);
  tint(ctx, '#0e1a2a', 0.25, 'soft-light');
}

// ------------------------------------------------------------------ box from above: the lid comes off
export function boxTop(ctx, t, IMG, META, lt, { lidStart = 0.3, lidDur = 1.4, dur = 2.6 } = {}) {
  const m = META.box;
  const [bx, by, bw, bh] = m.box, [lx, ly, lw, lh] = m.lid;
  const p = clamp(lt / dur);
  const cam = { x: bx + bw / 2, y: by + bh / 2 + 20, z: pick({ '16x9': logz(1.18, 1.28, p), '9x16': logz(1.05, 1.12, p) }), rot: lerp(-0.012, 0.012, p) };
  const h = handheld(t, 0.4, 61);
  cam.ax = W / 2 + h.dx; cam.ay = H / 2 + h.dy;
  plate(ctx, IMG.box_top, cam);
  // the lid: lifts toward the camera, slides up and right, its shadow grows and softens
  const q = E.inOutCubic(clamp((lt - lidStart) / lidDur));
  const lift = Math.sin(Math.min(1, q * 1.6) * Math.PI / 2);
  const [sx, sy, s] = toScreen(IMG.box_top, cam, lx + lw / 2, ly + lh / 2);
  const dx = q * pick({ '16x9': W * 0.75, '9x16': W * 0.95 }), dy = -q * pick({ '16x9': H * 0.55, '9x16': H * 0.65 });
  const sc = 1 + 0.10 * lift;
  if (q < 1) {
    ctx.save();
    ctx.globalAlpha = 0.65 * (0.5 + 0.5 * (1 - q));
    ctx.filter = `blur(${(6 + 40 * lift) * SCALE}px)`;
    ctx.fillStyle = '#000';
    ctx.translate(sx + dx * 0.85 + 30 * lift, sy + dy * 0.85 + 60 * lift); ctx.rotate(cam.rot + q * 0.25);
    ctx.fillRect(-(lw * s * sc) / 2, -(lh * s * sc) / 2, lw * s * sc, lh * s * sc);
    ctx.restore();
    ctx.save();
    ctx.translate(sx + dx, sy + dy); ctx.rotate(cam.rot + q * 0.25); ctx.scale(sc, sc);
    ctx.drawImage(IMG.box_lid, -(lw * s) / 2, -(lh * s) / 2, lw * s, lh * s);
    // the lid catches more light as it rises
    ctx.globalAlpha = 0.25 * lift; ctx.fillStyle = '#cfe0ff'; ctx.globalCompositeOperation = 'soft-light';
    ctx.fillRect(-(lw * s) / 2, -(lh * s) / 2, lw * s, lh * s);
    ctx.restore();
  }
  // as the lid opens, the cold light finds the velvet and the diary
  const [cx, cy] = toScreen(IMG.box_top, cam, bx + bw / 2, by + bh / 2);
  glow(ctx, cx - 80, cy - 60, bw * s * 0.45, '#cfe0ff', 0.25 * q, 'screen');
  dust(ctx, t, { n: 90, seed: 62, size: [1, 3], alpha: 0.5, box: [0, IN.y0, W, IN.y1], speed: 0.4 });
  tint(ctx, '#0e1a2a', 0.2, 'soft-light');
}

// ------------------------------------------------------------------ the open diary: Mila's pages, a page turns
export const PAGES = {
  left: { lines: ['Dieses Tagebuch gehört'], name: 'Mila', small: ['Wer das liest, soll es', 'wieder zurücklegen.'] },
  right1: ['3. Oktober', 'Heute war wieder alles', 'ganz normal. Ich habe', 'gelächelt, wie immer.', 'Niemand hat etwas gemerkt.'],
  right2: ['Ich weiß jetzt, warum sie', 'nicht mehr mit mir spricht.', 'Ich darf es niemandem', 'sagen. Niemandem.'],
};
function pageText(ctx, lines, x, y, s, o = {}) {
  handwrite(ctx, lines, x, y, { size: 74 * s, lh: 84 / 74, ...o });
}
export function diary(ctx, t, IMG, META, lt, { dur = 2.6, turnAt = 1.1, turnDur = 1.0, focus = 'spread' } = {}) {
  const m = META.diary;
  const [Lx, Ly, Lw, Lh] = m.pages.L, [Rx, Ry, Rw, Rh] = m.pages.R;
  const p = clamp(lt / dur);
  const cam = P
    ? { x: Rx + Rw * 0.48, y: Ry + Rh * 0.42, z: logz(1.12, 1.2, p), rot: lerp(0.01, -0.01, p) }
    : { x: 2600 + lerp(-30, 30, p), y: 1300, z: logz(1.32, 1.42, p), rot: lerp(-0.008, 0.006, p) };
  const h = handheld(t, 0.35, 71);
  cam.ax = W / 2 + h.dx; cam.ay = H / 2 + h.dy;
  plate(ctx, IMG.diary_open, cam);
  const [lx, ly, s] = toScreen(IMG.diary_open, cam, Lx, Ly);
  const [rx, ry] = toScreen(IMG.diary_open, cam, Rx, Ry);
  const lineY = (i) => (Ry + Rh * 0.12 + 84 * i - 14);
  // left page: who it belongs to
  const L = PAGES.left;
  const [, ly1] = toScreen(IMG.diary_open, cam, Lx, lineY(3));
  pageText(ctx, L.lines, lx + Lw * 0.16 * s, ly1, s, { rot: cam.rot || 0 });
  const [, ly2] = toScreen(IMG.diary_open, cam, Lx, lineY(5));
  handwrite(ctx, [L.name], lx + Lw * 0.30 * s, ly2, { size: 150 * s, rot: cam.rot || 0 });
  const [, ly3] = toScreen(IMG.diary_open, cam, Lx, lineY(19));
  pageText(ctx, L.small, lx + Lw * 0.16 * s, ly3, s * 0.85, { alpha: 0.8, rot: cam.rot || 0 });
  // right page: the entry underneath (revealed when the page turns)
  const [, ry1] = toScreen(IMG.diary_open, cam, Rx, lineY(2));
  const q = clamp((lt - turnAt) / turnDur);
  if (q > 0) pageText(ctx, PAGES.right2, rx + Rw * 0.10 * s, ry1, s, { rot: cam.rot || 0 });
  // the turning page: front (entry 1) then back (blank, faint show-through), hinged at the gutter
  const [gx] = toScreen(IMG.diary_open, cam, m.gutter_x, 0);
  const ang = E.inOutCubic(q) * Math.PI;
  const cx = Math.cos(ang);
  if (q < 1) {
    const pw = Rw * s, ph = Rh * s;
    ctx.save();
    const [gx2, gy2] = toScreen(IMG.diary_open, cam, m.gutter_x, Ry);
    ctx.translate(gx2, gy2); ctx.rotate(cam.rot || 0);
    ctx.scale(cx, 1);
    const lift = Math.sin(ang);
    ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 40 * lift * SCALE; ctx.shadowOffsetX = 30 * lift * SCALE;
    ctx.drawImage(IMG.diary_page, 0, 0, pw, ph);
    ctx.shadowColor = 'transparent';
    if (cx > 0) {
      handwrite(ctx, PAGES.right1, Rw * 0.10 * s, (lineY(2) - Ry) * s, { size: 74 * s, lh: 84 / 74 });
    }
    // curl shading: darker as the page stands up
    const g = ctx.createLinearGradient(0, 0, pw, 0);
    g.addColorStop(0, `rgba(0,0,0,${0.15 + 0.4 * lift})`); g.addColorStop(0.5, `rgba(0,0,0,${0.1 * lift})`); g.addColorStop(1, `rgba(255,240,210,${0.12 * lift})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, pw, ph);
    if (cx < 0) { ctx.fillStyle = 'rgba(20,14,8,0.18)'; ctx.fillRect(0, 0, pw, ph); }
    ctx.restore();
  }
  // the shadow of a hand turning the page
  if (q > 0 && q < 1) {
    const hx = gx + cx * Rw * s * 0.9 + 60, hy = ry + Rh * s * 0.62;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.28 * Math.sin(q * Math.PI);
    ctx.filter = `blur(${55 * SCALE}px)`;
    ctx.fillStyle = '#1a1008';
    ctx.beginPath(); ctx.ellipse(hx + 220, hy + 120, 230, 120, -0.4, 0, Math.PI * 2); ctx.fill();
    for (let f = 0; f < 4; f++) { ctx.beginPath(); ctx.ellipse(hx + 20 - f * 6, hy - 40 + f * 48, 120, 26, -0.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  glow(ctx, W * 0.65, H * 0.35, W * 0.5, '#ffcf90', 0.12, 'soft-light');
  tint(ctx, '#2a1c10', 0.15, 'soft-light');
}

// ------------------------------------------------------------------ corridor: flickering tubes, someone behind the door
export function corridor(ctx, t, IMG, META, lt, { dur = 2.1, strength = 1, shadowAt = 1.5 } = {}) {
  const m = META.corridor;
  const p = clamp(lt / dur);
  const cam = { x: m.vp[0], y: m.vp[1] + 60, z: logz(pick({ '16x9': 1.02, '9x16': 1.0 }), pick({ '16x9': 1.2, '9x16': 1.16 }), p) };
  const h = handheld(t, 0.9, 81);
  cam.ax = W / 2 + h.dx; cam.ay = H / 2 + h.dy; cam.rot = h.r;
  plate(ctx, IMG.corridor_dark, cam);
  // tube flicker: groups of frames on/off from a seeded table
  const f = Math.floor(t * 24);
  const r = hash01(Math.floor(f / 2), 13);
  const lit = r < 0.45 * strength ? 0 : r < 0.6 ? 0.4 : 1;
  plate(ctx, IMG.corridor_lit, cam, lit * (0.85 + 0.15 * noise1(t * 30, 3)));
  // the light under the end door dips: something passes behind it
  const [ex, ey, ew, eh] = m.end_door;
  const [sx, sy, s] = toScreen(IMG.corridor_dark, cam, ex + ew / 2, ey + eh);
  const pass = Math.exp(-(((lt - shadowAt) / 0.18) ** 2));
  glow(ctx, sx, sy, ew * s * 1.2, '#ffd9a0', 0.55 * (1 - 0.9 * pass), 'screen', 0.25);
  tint(ctx, '#0e2a2a', 0.2, 'soft-light');
}

// ------------------------------------------------------------------ extreme close-up: the line writes itself
export function pageNote(ctx, t, IMG, META, lt, { writeFrom = 0.2, writeDur = 1.35, text = ['Bitte sucht nicht nach mir.'], dur = 2.0, red = false } = {}) {
  const img = IMG.diary_page;
  const p = clamp(lt / dur);
  const z = pick({ '16x9': logz(1.0, 1.06, p), '9x16': logz(1.0, 1.05, p) });
  const sc = Math.max(W / img.width, H / img.height) * pick({ '16x9': 2.1, '9x16': 1.6 }) * z;
  const h = handheld(t, 0.6, 91);
  ctx.save();
  ctx.translate(W / 2 + h.dx, H / 2 + h.dy); ctx.rotate(-0.06 + h.r);
  ctx.drawImage(img, -img.width * sc * 0.42, -img.height * sc * 0.47, img.width * sc, img.height * sc);
  // earlier lines, out of focus above and below
  const fs = pick({ '16x9': 120, '9x16': 96 });
  if (P) {
    handwrite(ctx, ['und dann war sie', 'einfach weg.'], -W * 0.36, -fs * 2.9, { size: fs, alpha: 0.5, blur: 7 });
    handwrite(ctx, ['ich habe es versprochen'], -W * 0.40, fs * 3.5, { size: fs * 0.9, alpha: 0.45, blur: 9 });
  } else {
    handwrite(ctx, ['und dann war sie einfach weg.'], -W * 0.36, -fs * 1.6, { size: fs, alpha: 0.5, blur: 7 });
    handwrite(ctx, ['ich habe es versprochen'], -W * 0.40, fs * 2.3, { size: fs, alpha: 0.45, blur: 9 });
  }
  // the line itself: pen speed with small hesitations between words
  const q = clamp((lt - writeFrom) / writeDur);
  const rv = E.inOutSine(q) + 0.02 * Math.sin(q * 30) * (1 - q);
  const lines = P && text.length === 1 && text[0] === 'Bitte sucht nicht nach mir.' ? ['Bitte sucht nicht', 'nach mir.'] : text;
  handwrite(ctx, lines, -W * pick({ '16x9': 0.38, '9x16': 0.36 }), fs * pick({ '16x9': 0.45, '9x16': -0.2 }), { size: fs, reveal: rv, alpha: 0.95, color: red ? C.red : '#161a33', blur: 0.4 });
  ctx.restore();
  // shallow depth of field + lamp falloff
  ctx.save(); ctx.globalCompositeOperation = 'multiply';
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(20,12,6,0.85)'); g.addColorStop(0.32, 'rgba(255,255,255,1)'); g.addColorStop(0.68, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(20,12,6,0.9)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  tint(ctx, '#3a2410', 0.25, 'soft-light');
  glow(ctx, W * 0.7, H * 0.2, W * 0.6, '#ffcf90', 0.10 * (0.9 + 0.1 * noise1(t * 8, 2)), 'soft-light');
}

export function scene3(ctx, t, IMG, META) {
  if (t < 23.6) { attic(ctx, t, IMG, META, t - 20.0); black(ctx, 1 - sm(20.0, 20.7, t)); return; }
  if (t < 26.2) return boxTop(ctx, t, IMG, META, t - 23.6);
  if (t < 28.8) return diary(ctx, t, IMG, META, t - 26.2);
  if (t < 30.9) return corridor(ctx, t, IMG, META, t - 28.8);
  if (t < 32.9) return pageNote(ctx, t, IMG, META, t - 30.9);
  black(ctx);
  card(ctx, 'BITTE SUCHT NICHT NACH MIR.', t, 32.92, 34.4, { fi: 0.06, fo: 0.45, glowA: 0.45, lines: P ? ['BITTE SUCHT', 'NICHT NACH MIR.'] : null });
}
export function scene3post(ctx, t) {
  if (t >= 32.9 && t < 33.08) glitch(ctx, t, 0.9, 3);
  if (t >= 33.62 && t < 33.72) glitch(ctx, t, 0.6, 4);
}
