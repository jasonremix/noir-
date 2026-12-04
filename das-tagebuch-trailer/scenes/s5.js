// SZENE 5 – DER HÖHEPUNKT (49–68 s): the montage accelerates on the score's pulse (100 bpm,
// 0.6 s a beat), a door slams, total silence, a whisper, the impact.
import { W, H, P, pick, C, F, IN, SCALE, E, clamp, lerp, sm, win, black, tint, glow, txt, glitch, hash01 } from './common.js';
import { golden } from './s1_s2.js';
import { attic, boxTop, diary, corridor, pageNote } from './s3.js';
import { jasonPhone, lauraPhoto, deskLamp, doorShot, datePage } from './s4.js';

export const BEAT = 0.6, B0 = 49.0;
// [start, length, shot, local start]: the cut list (docs/shotlist.md)
export const CUTS = [
  [49.0, 1.2, 'jason', 0.9], [50.2, 1.2, 'diary', 1.3], [51.4, 1.2, 'corridor', 0.2], [52.6, 1.2, 'laura', 0.6],
  [53.8, 1.2, 'door', 1.2], [55.0, 0.6, 'note', 1.8], [55.6, 0.6, 'figure', 0.6], [56.2, 0.6, 'box', 2.0],
  [56.8, 0.6, 'golden', 2.0], [57.4, 0.6, 'jason', 1.4], [58.0, 0.6, 'corridor', 1.0], [58.6, 0.6, 'laura', 1.4],
  [59.2, 0.6, 'date', 1.2], [59.8, 0.3, 'figure', 1.0], [60.1, 0.3, 'diary', 2.0], [60.4, 0.3, 'golden', 3.0],
  [60.7, 0.3, 'note', 1.9], [61.0, 0.3, 'corridor', 1.6], [61.3, 0.3, 'laura', 1.8], [61.6, 0.3, 'jason', 1.8],
  [61.9, 0.3, 'attic', 3.0], [62.2, 1.2, 'slam', 0],
];
export function shot(ctx, t, IMG, META, CAST, name, lt) {
  switch (name) {
    case 'jason': return jasonPhone(ctx, t, IMG, META, lt, CAST);
    case 'laura': return lauraPhoto(ctx, t, IMG, META, lt, CAST);
    case 'diary': return diary(ctx, t, IMG, META, lt, { turnAt: 0.2, turnDur: 0.9 });
    case 'corridor': return corridor(ctx, t, IMG, META, lt, { strength: 1.4, shadowAt: 9 });
    case 'door': return doorShot(ctx, t, IMG, META, lt, { theta0: 0.2, theta1: 1.1, openFrom: 0, openDur: 2.0, push: [1.04, 1.1] });
    case 'note': return pageNote(ctx, t, IMG, META, lt);
    case 'figure': return doorShot(ctx, t, IMG, META, lt, { theta0: 1.2, theta1: 1.2, figure: 1, push: [1.12, 1.22], dur: 1.6, flicker: 1 });
    case 'box': return boxTop(ctx, t, IMG, META, lt);
    case 'golden': return golden(ctx, t, IMG, META, lt, { dur: 4.8, intensity: 1 });
    case 'date': return datePage(ctx, t, IMG, META, lt);
    case 'attic': return attic(ctx, t, IMG, META, lt, { flicker: 1 });
    case 'desk': return deskLamp(ctx, t, IMG, META, lt);
    default: return black(ctx);
  }
}

export function scene5(ctx, t, IMG, META, CAST) {
  if (t < 63.4) {
    const c = CUTS.find(([a, l]) => t >= a && t < a + l) || CUTS[CUTS.length - 1];
    const [a, l, name, ls] = c;
    if (name === 'slam') {   // the door closes, faster and faster, and slams
      const lt = t - a;
      const q = E.inQuad(clamp(lt / 1.1));
      doorShot(ctx, t, IMG, META, 0, { theta0: lerp(1.15, 0, q), theta1: lerp(1.15, 0, q), push: [1.0, 1.0], dur: 1 });
      return;
    }
    shot(ctx, t, IMG, META, CAST, name, ls + (t - a));
    // exposure kick on each cut (not a white flash: a bump of light that decays in 3 frames)
    const k = Math.exp(-(t - a) / 0.05);
    tint(ctx, '#ffffff', 0.35 * k * (t > 55 ? 1 : 0.5), 'screen');
    return;
  }
  black(ctx);
  // the whisper, almost not there
  const words = ['Was,', 'wenn', 'wir', 'niemals', 'hätten', 'suchen', 'sollen?'];
  // each word appears when it is whispered (audio/vo/whisper_words.json, written by audio/score.py)
  const ww = META.whisper && META.whisper.words;
  const times = ww && ww.length === words.length ? ww.map((w) => w.t) : [64.65, 65.05, 65.26, 65.45, 65.89, 66.21, 66.56];
  const size = pick({ '16x9': 40, '9x16': 44 });
  ctx.save();
  ctx.font = `italic 400 ${size}px ${F.displayI}`;
  const gap = size * 0.32;
  const widths = words.map((w) => ctx.measureText(w).width);
  ctx.restore();
  const rows = P ? [[0, 1, 2], [3, 4, 5, 6]] : [[0, 1, 2, 3, 4, 5, 6]];
  rows.forEach((row, ri) => {
    const total = row.reduce((s, i) => s + widths[i], 0) + gap * (row.length - 1);
    let x = W / 2 - total / 2;
    const y = H / 2 + (ri - (rows.length - 1) / 2) * size * 1.6;
    row.forEach((i) => {
      const a = sm(times[i], times[i] + 0.35, t) * (1 - sm(67.0, 67.35, t));
      txt(ctx, words[i], x, y, { size, weight: 400, family: F.displayI, color: '#d9d2c4', align: 'left', alpha: a * 0.85, blur: (1 - sm(times[i], times[i] + 0.5, t)) * 6 });
      x += widths[i] + gap;
    });
  });
  // the impact: the one full flash of the trailer, gold-white, gone in a third of a second
  if (t >= 67.45) {
    const k = Math.exp(-(t - 67.45) / 0.09);
    ctx.save(); ctx.globalAlpha = k; ctx.fillStyle = '#fff3dc'; ctx.fillRect(0, 0, W, H); ctx.restore();
  }
}
export function scene5post(ctx, t) {
  if (t >= 59.8 && t < 62.2) {
    const c = CUTS.find(([a, l]) => t >= a && t < a + l);
    if (c && t - c[0] < 0.09) glitch(ctx, t, 0.8, 8);
  }
  if (t >= 63.32 && t < 63.4) glitch(ctx, t, 1, 9);
}
