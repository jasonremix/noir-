// Lasst uns froh und munter sein – Kinder Hardtekk: TikTok teaser. Pure function of time:
// window.seek(t) paints frame t (see lib/motion.js). Timing is in film beats u on the 176 BPM grid
// (u = remix beat - 88); docs/shotlist.md is the plan this file follows.
import * as M from './lib/motion.js';

const { W, H, FORMAT, E, TAU, prog, lerp, clamp, springU, SPRING, wobble, hash01, noise1, font, layout, fill } = M;

// One accent (Nikolaus red); window gold and moon gold are light in the world, not type colours.
const C = {
  ink: '#0B1030', sky0: '#060A22', sky1: '#1C2B6E', snow: '#F4F7FF', far: '#7F92D4', farTop: '#A9B8EC',
  near: '#DCE4FF', nearShade: '#B4C2EE', house: '#141B47', roof: '#0E1438', win: '#FFC94A',
  red: '#FF2D3F', redDark: '#C0142C', redDeep: '#7E0C1F', gold: '#FFD54A', moon: '#FFE7A0',
  brown: '#9A5A2B', brownDark: '#6B3A17', orange: '#FF9A1F', leaf: '#3FAE5A', cheek: '#FF8FA6',
};
const DISPLAY = 'Display', UI = 'UI';
const DROP = 16, END = 56;
const S = FORMAT.safe;
const CX = S.x + S.w / 2;          // type centres on the safe area, clear of the right-hand icons

// ------------------------------------------------------------------ timing (film beats)
// Sung syllables, from the remix grid: build chops at remix 88.., drop verse w -> u = 16 + w.
const CHOPS = [0, 2, 4, 6].flatMap((b) => [b + 0.03, b + 1.03]);
const TRALA = [8.03, 8.78, 9.28, 9.78, 10.28];
const STUT = []; for (let b = 12; b < 13.75; b += 0.5) STUT.push(b); for (let b = 13.75; b < 15.5; b += 0.25) STUT.push(b);
// pushed syllables sit at x.8: the kids land ~40 ms after the 16th (measured on the vocal stem)
const VERSE_W = [0, 1, 1.8, 2.5, 3, 3.5, 4, 8, 9, 9.8, 10.5, 11, 11.5, 12, 15.8, 16.8, 17.8, 18.8, 19.8, 20.5, 21,
  21.5, 22, 23.8, 25, 26, 26.5, 27, 27.5, 28, 29, 31.8, 33, 34, 34.5, 35, 35.5, 36, 37];
const SYL = [...CHOPS, ...TRALA, ...STUT, ...VERSE_W.map((w) => DROP + w)];
const TREAT_T = [32, 33, 34, 35, 36, 36.5, 37, 37.5, 38];   // treats land on the kicks / 8ths
const TREAT_KIND = ['star', 'cane', 'orange', 'heart', 'nut', 'star', 'cane', 'orange', 'heart'];
const BLINKS = [3.4, 9.6, 21.3, 29.6, 44.2, 51.1];

// Every visual accent: [beat, label, sfx, opts]. The track already carries every sound, so the hits
// are silent and serve the sync check (render.mjs --hits / sync.py).
const HITS = [
  ...CHOPS.map((u, i) => [u, i % 2 ? 'TIG! stamp' : 'LUS- stamp']),
  ...TRALA.map((u, i) => [u, i ? 'LA pop' : 'TRA pop']),
  [12, 'stutter + push in'], [DROP, 'drop: flash + wide + beams'],
  ...VERSE_W.filter((w) => w < 31).map((w) => [DROP + w, 'word']),
  [DROP + 11, 'heart'], ...TREAT_T.map((u) => [u, 'treat lands']),
  [DROP + 26, 'NIKOLAUS'], [48, 'end card'], [END, 'end hit: CTA'],
];

// ------------------------------------------------------------------ helpers
const hop = (x, len = 0.55) => (x < 0 || x > len ? 0 : Math.sin((Math.PI * x) / len));
const lastBefore = (arr, u) => { let r = -1e9; for (const a of arr) if (a <= u) r = a; return r; };
const pulse = (u) => Math.exp(-(u - Math.floor(u)) / 0.13);       // per-kick decay in the drop

// Sticker type: navy outline + hard navy drop shadow, white or red fill. Transform about baseline centre.
function sticker(ctx, str, x, y, size, color, o = {}) {
  const { sx = 1, sy = 1, rot = 0, skew = 0, align = 'center' } = o;
  if (Math.abs(sx) < 0.01 || Math.abs(sy) < 0.01) return;
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  if (skew) ctx.transform(1, 0, -skew, 1, 0, 0);
  ctx.scale(sx, sy);
  ctx.font = font(size, 400, DISPLAY); ctx.textAlign = align; ctx.lineJoin = 'round';
  ctx.fillStyle = C.ink; ctx.strokeStyle = C.ink; ctx.lineWidth = size * 0.17;
  const d = size * 0.075;
  ctx.strokeText(str, d * 0.55, d); ctx.fillText(str, d * 0.55, d);
  ctx.strokeText(str, 0, 0);
  ctx.fillStyle = color; ctx.fillText(str, 0, 0);
  ctx.restore();
}
const widthOf = (ctx, str, size) => layout(ctx, str, font(size, 400, DISPLAY)).width;

// A lyric line of tokens [text, beat, joinNext]; lays out once, centred on x = W/2.
function lineLayout(ctx, toks, size) {
  const space = size * 0.28;
  const ws = toks.map(([s]) => widthOf(ctx, s, size));
  let total = 0;
  toks.forEach((tk, i) => { total += ws[i] + (i < toks.length - 1 && !tk[2] ? space : 0); });
  let x = CX - total / 2;
  return toks.map((tk, i) => { const cx = x + ws[i] / 2; x += ws[i] + (!tk[2] ? space : 0); return { s: tk[0], t: tk[1], cx, w: ws[i] }; });
}
// Each row as big as it fits (kinetic-poster look), then the block scaled to its height budget.
function rowSizes(ctx, rows, max, budget) {
  const sz = rows.map((r) => {
    const str = r.map(([s], i) => s + (i < r.length - 1 && !r[i][2] ? ' ' : '')).join('');
    return Math.min(max, Math.floor((100 * (S.w - 30)) / (widthOf(ctx, str, 100) * 1.08)));
  });
  const tot = sz.reduce((a, b) => a + b, 0);
  return tot > budget ? sz.map((v) => Math.floor((v * budget) / tot)) : sz;
}

// ------------------------------------------------------------------ the world
const STARS = Array.from({ length: 150 }, (_, i) => ({
  x: hash01(i, 11) * W, y: hash01(i, 12) * 1250, r: 1 + hash01(i, 13) ** 3 * 3.2, ph: hash01(i, 14) * TAU, sp: 0.5 + hash01(i, 15) * 2,
}));
const HOUSES = (() => {
  const out = []; let x = -40, i = 0;
  while (x < W + 40) {
    const w = 110 + hash01(i, 21) * 70, h = 90 + hash01(i, 22) * 70;
    out.push({ x, w, h, y: 1338 + Math.sin(x / 260) * 22 - 6, wins: 1 + Math.floor(hash01(i, 23) * 3), i });
    x += w + 18 + hash01(i, 24) * 40; i++;
  }
  return out;
})();
const FLAKES = Array.from({ length: 170 }, (_, i) => ({
  x: hash01(i, 31) * W, y: hash01(i, 32) * H, v: 70 + hash01(i, 33) * 120, r: 2 + hash01(i, 34) ** 2 * 6,
  wob: hash01(i, 35) * TAU, a: hash01(i, 36) * TAU, r0: 30 + hash01(i, 37) * 260, q0: hash01(i, 38),
}));

function windowGlow(i, u) {
  if (u < DROP) {
    const on = 0.3 + hash01(i, 7) * 14.8;                    // the village wakes up through the build
    return u > on ? 0.5 + 0.5 * Math.exp(-(u - on) / 0.3) : 0.07;
  }
  if (u < 39.75) { const b = Math.floor(u); return 0.3 + (hash01(i * 31 + b, 5) > 0.45 ? 0.7 * pulse(u) : 0); }
  return 0.78 + 0.22 * pulse(u);
}

function sky(ctx, u) {
  const g = ctx.createLinearGradient(0, 0, 0, 1400);
  g.addColorStop(0, C.sky0); g.addColorStop(1, C.sky1);
  ctx.fillStyle = g; ctx.fillRect(-W, -H, W * 3, H * 3);
  for (const s of STARS) {
    const tw = 0.55 + 0.45 * Math.sin(s.ph + u * s.sp);
    ctx.globalAlpha = tw; ctx.fillStyle = s.r > 3 ? C.gold : C.snow;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function moon(ctx, u) {
  const k = springU(u, 39.75, SPRING.gentle);
  if (k <= 0) return;
  const x = 875, y = lerp(1420, 1060, k), r = 105;
  const g = ctx.createRadialGradient(x, y, r * 0.9, x, y, r * 2.6);
  g.addColorStop(0, 'rgba(255,231,160,0.35)'); g.addColorStop(1, 'rgba(255,231,160,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, TAU); ctx.fill();
  ctx.fillStyle = C.moon; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(214,180,96,0.45)';
  for (const [dx, dy, rr] of [[-40, -30, 22], [35, 10, 30], [-10, 50, 16], [50, -55, 12]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, rr, 0, TAU); ctx.fill(); }
}

function beams(ctx, u) {
  if (u < DROP) return;
  const on = Math.min(1, (u - DROP) * 4) * (u >= END ? Math.max(0.35, 1 - (u - END) * 0.2) : 1);
  const warm = springU(u, 39.75, SPRING.gentle);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const P = pulse(u);
  [130, 360, 720, 950].forEach((x0, i) => {
    const y0 = 1330;
    const ang = -Math.PI / 2 + (i < 2 ? -1 : 1) * 0.18 + 0.42 * Math.sin(u * 0.55 + i * 1.7) * (u < 47.75 ? 1 : 0.4);
    const len = 2200, half = 0.075;
    const red = i % 2 === 0 && warm < 0.5;
    const col = red ? '255,45,63' : warm > 0.5 ? '255,226,150' : '235,240,255';
    const a = on * (0.22 + 0.4 * P);
    const g = ctx.createLinearGradient(x0, y0, x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len);
    g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x0, y0);
    ctx.lineTo(x0 + Math.cos(ang - half) * len, y0 + Math.sin(ang - half) * len);
    ctx.lineTo(x0 + Math.cos(ang + half) * len, y0 + Math.sin(ang + half) * len);
    ctx.closePath(); ctx.fill();
  });
  ctx.restore();
}

function farHill(ctx, u) {
  ctx.fillStyle = C.far;
  ctx.beginPath(); ctx.moveTo(-W, 1360);
  for (let x = -W; x <= W * 2; x += 40) ctx.lineTo(x, 1352 + Math.sin(x / 260) * 22);
  ctx.lineTo(W * 2, H * 2); ctx.lineTo(-W, H * 2); ctx.closePath(); ctx.fill();
  let wi = 0;
  for (const h of HOUSES) {
    const { x, w, y } = h, hh = h.h;
    ctx.fillStyle = C.house; ctx.fillRect(x, y - hh, w, hh + 30);
    ctx.fillStyle = C.roof; ctx.beginPath(); ctx.moveTo(x - 12, y - hh); ctx.lineTo(x + w / 2, y - hh - w * 0.5); ctx.lineTo(x + w + 12, y - hh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = C.snow; ctx.beginPath(); ctx.moveTo(x - 14, y - hh + 2); ctx.lineTo(x + w / 2, y - hh - w * 0.5 - 4); ctx.lineTo(x + w + 14, y - hh + 2);
    ctx.lineTo(x + w + 4, y - hh + 10); ctx.lineTo(x + w / 2, y - hh - w * 0.5 + 12); ctx.lineTo(x - 4, y - hh + 10); ctx.closePath(); ctx.fill();
    for (let k = 0; k < h.wins; k++) {
      const g = windowGlow(wi++, u);
      const wx = x + (w / (h.wins + 1)) * (k + 1) - 13, wy = y - hh * 0.62;
      if (g > 0.5) {
        const hg = ctx.createRadialGradient(wx + 13, wy + 16, 4, wx + 13, wy + 16, 70);
        hg.addColorStop(0, `rgba(255,201,74,${0.45 * (g - 0.5) * 2})`); hg.addColorStop(1, 'rgba(255,201,74,0)');
        ctx.fillStyle = hg; ctx.fillRect(wx - 60, wy - 55, 146, 140);
      }
      ctx.fillStyle = M.mix('#1D2660', C.win, g); ctx.fillRect(wx, wy, 26, 32);
    }
  }
}

function nearHill(ctx) {
  ctx.fillStyle = C.near;
  ctx.beginPath(); ctx.moveTo(-W, 1500);
  for (let x = -W; x <= W * 2; x += 30) ctx.lineTo(x, 1452 + ((x - W / 2) / 900) ** 2 * 120);
  ctx.lineTo(W * 2, H * 2); ctx.lineTo(-W, H * 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.nearShade;
  ctx.beginPath(); ctx.moveTo(-W, 1640);
  for (let x = -W; x <= W * 2; x += 30) ctx.lineTo(x, 1600 + Math.sin(x / 190) * 18 + ((x - W / 2) / 900) ** 2 * 80);
  ctx.lineTo(W * 2, H * 2); ctx.lineTo(-W, H * 2); ctx.closePath(); ctx.fill();
}

function snow(ctx, u, t) {
  const k = u < DROP ? E.inQuad(prog(u, 12, 15)) : 0;     // warp in the build
  ctx.fillStyle = C.snow; ctx.strokeStyle = C.snow;
  for (const f of FLAKES) {
    if (k < 1) {
      const y = (f.y + f.v * t) % (H + 40) - 20, x = f.x + Math.sin(f.wob + t * 1.3) * 18;
      ctx.globalAlpha = (1 - k) * 0.85; ctx.beginPath(); ctx.arc(x, y, f.r, 0, TAU); ctx.fill();
    }
    if (k > 0) {
      const q = (f.q0 + (u - 12) * (0.35 + 1.4 * k)) % 1, r = f.r0 * Math.exp(3.4 * q), r2 = r * (0.78 - 0.1 * k);
      const cx = W / 2, cy = 1120;
      ctx.globalAlpha = k * Math.min(1, q * 3); ctx.lineWidth = f.r * (0.6 + q);
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(f.a) * r2, cy + Math.sin(f.a) * r2); ctx.lineTo(cx + Math.cos(f.a) * r, cy + Math.sin(f.a) * r); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ treats
function treat(ctx, kind, x, y, s, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  ctx.lineJoin = 'round'; ctx.lineWidth = 7; ctx.strokeStyle = C.ink;
  if (kind === 'star') {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 26 : 58; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fillStyle = C.gold; ctx.fill(); ctx.stroke();
  } else if (kind === 'cane') {
    const path = () => { ctx.beginPath(); ctx.moveTo(0, 70); ctx.lineTo(0, -30); ctx.arc(-26, -30, 26, 0, Math.PI, true); };
    ctx.lineCap = 'round';
    path(); ctx.lineWidth = 30; ctx.strokeStyle = C.ink; ctx.stroke();
    path(); ctx.lineWidth = 18; ctx.strokeStyle = C.snow; ctx.stroke();
    path(); ctx.setLineDash([12, 12]); ctx.strokeStyle = C.red; ctx.stroke(); ctx.setLineDash([]);
  } else if (kind === 'orange') {
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, TAU); ctx.fillStyle = C.orange; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(14, -50, 18, 9, -0.5, 0, TAU); ctx.fillStyle = C.leaf; ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(-16, -16, 10, 0, TAU); ctx.fill();
  } else if (kind === 'nut') {
    ctx.beginPath(); ctx.ellipse(0, 0, 36, 44, 0, 0, TAU); ctx.fillStyle = C.brown; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = C.brownDark; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, -40); ctx.bezierCurveTo(-12, -10, 12, 10, 0, 40); ctx.stroke();
  } else if (kind === 'heart') {
    const hp = (r) => { ctx.beginPath(); ctx.moveTo(0, r * 0.95); ctx.bezierCurveTo(-r * 1.5, r * 0.1, -r * 0.9, -r * 1.15, 0, -r * 0.45); ctx.bezierCurveTo(r * 0.9, -r * 1.15, r * 1.5, r * 0.1, 0, r * 0.95); ctx.closePath(); };
    hp(60); ctx.fillStyle = C.brown; ctx.fill(); ctx.stroke();
    hp(46); ctx.setLineDash([10, 9]); ctx.lineWidth = 5; ctx.strokeStyle = C.snow; ctx.stroke(); ctx.setLineDash([]);
  }
  ctx.restore();
}
const PILE = [[-70, -12, -0.4], [45, -26, 0.5], [-15, -52, 0.1], [85, -8, 0.9], [-105, -30, -0.8], [15, -88, -0.3], [-60, -84, 0.6], [70, -66, -0.6], [-5, -122, 0.2]];

// ------------------------------------------------------------------ the boot
const BOOT = { x: W / 2 - 50, y: 1478, s: 0.86 };
function bootState(u) {
  let dy = 0, sx = 1, sy = 1, rot = 0;
  if (u < 8) {                                   // hops on each chop
    const t0 = lastBefore(CHOPS, u); const x = (u - t0);
    dy = -70 * hop(x, 0.6); const land = x - 0.6; sy = 1 - 0.1 * wobble(land, 2.5, 6) * (land > 0); sx = 2 - sy;
    rot = 0.06 * Math.sin(Math.PI * Math.round(t0)) * hop(x, 0.6);
  } else if (u < 12) { rot = 0.08 * Math.sin((u - 8) * Math.PI); dy = -20 * Math.abs(Math.sin((u - 8) * Math.PI)); }
  else if (u < DROP) { rot = 0.025 * noise1(u * 14, 4); }
  else {
    const f = u - Math.floor(u);
    dy = -(u < END ? 46 : 30) * Math.sin(Math.PI * Math.min(1, f / 0.9)) ** 0.9;
    sy = 1 - 0.09 * Math.exp(-f / 0.09); sx = 1 + 0.07 * Math.exp(-f / 0.09);
    rot = 0.05 * Math.sin(Math.PI * Math.floor(u)) * Math.sin(Math.PI * f);
    const lt = lastBefore(TREAT_T, u); if (u - lt < 0.6) { sy *= 1 - 0.08 * wobble(u - lt, 2.4, 5); sx = 2 - sy; }
    if (u >= END) { const e = springU(u, END, SPRING.bouncy); dy -= 120 * hop(u - END, 0.7); sx *= 1 + 0.03 * (1 - e); }
  }
  // mouth: opens on every sung syllable, closes over the held note
  let mouth = 0;
  for (const s of SYL) { const x = u - s; if (x > -0.06 && x < 1.2) mouth = Math.max(mouth, x < 0.06 ? (x + 0.06) / 0.12 : Math.exp(-(x - 0.06) / 0.4)); }
  let blink = 0; for (const b of BLINKS) blink = Math.max(blink, M.bump(u, b + 0.12, 0.12));
  const wide = u >= 12 && u < DROP ? E.outQuad(prog(u, 12, 14)) : 0;
  const look = u >= 31 && u < 39.75 ? -1 : 0;
  return { dy, sx, sy, rot, mouth: clamp(mouth), blink, wide, look };
}

function bootPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-128, -445); ctx.lineTo(84, -445); ctx.lineTo(88, -178);
  ctx.quadraticCurveTo(98, -140, 145, -136);
  ctx.bezierCurveTo(222, -128, 258, -70, 246, -30);
  ctx.quadraticCurveTo(238, 0, 192, 0);
  ctx.lineTo(-112, 0); ctx.quadraticCurveTo(-138, 0, -138, -28);
  ctx.closePath();
}
function cuff(ctx) {
  ctx.fillStyle = C.snow; ctx.strokeStyle = C.ink; ctx.lineWidth = 9;
  const bumps = []; for (let x = -150; x <= 108; x += 32) bumps.push(x);
  ctx.beginPath();
  bumps.forEach((x, i) => ctx.arc(x, -507 + (i % 2) * 4, 30, 0, TAU));
  bumps.forEach((x, i) => ctx.arc(x, -440 - (i % 2) * 4, 30, 0, TAU));
  ctx.rect(-150, -507, 258, 67);
  ctx.save(); ctx.stroke(); ctx.restore(); ctx.fill();
  ctx.fillStyle = 'rgba(160,176,230,0.45)';
  bumps.forEach((x, i) => { ctx.beginPath(); ctx.arc(x + 6, -432 - (i % 2) * 4, 16, 0, TAU); ctx.fill(); });
}

function boot(ctx, u) {
  const st = bootState(u);
  const { x, y, s } = BOOT;
  ctx.save();
  ctx.translate(x, y + st.dy); ctx.rotate(st.rot); ctx.scale(s * st.sx, s * st.sy);
  // shadow on the snow (stays on the ground)
  ctx.save(); ctx.scale(1, 1); ctx.fillStyle = 'rgba(30,40,100,0.22)';
  ctx.beginPath(); ctx.ellipse(50, -st.dy / (s * st.sy) + 6, 220 * (1 + st.dy / 600), 26, 0, 0, TAU); ctx.fill(); ctx.restore();
  // opening + the treats already inside (behind the cuff front)
  ctx.fillStyle = '#3A0710'; ctx.beginPath(); ctx.ellipse(-22, -510, 128, 26, 0, 0, TAU); ctx.fill();
  TREAT_T.forEach((tt, i) => {
    if (u < tt) return;
    const [px, py, pr] = PILE[i];
    const b = wobble(u - tt, 2.2, 5);
    treat(ctx, TREAT_KIND[i], -22 + px * 1.15, -505 + py * 1.3 - 14 * b, 1.3 * (1 + 0.15 * b), pr);
  });
  // body
  bootPath(ctx);
  ctx.fillStyle = C.red; ctx.fill();
  ctx.save(); bootPath(ctx); ctx.clip();
  ctx.fillStyle = C.redDark; ctx.fillRect(-140, -450, 52, 460);                        // shade side
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(170, -95, 46, 22, -0.4, 0, TAU); ctx.fill();
  ctx.fillStyle = C.redDeep; ctx.fillRect(-150, -24, 420, 30);                        // sole
  ctx.restore();
  bootPath(ctx); ctx.lineWidth = 10; ctx.strokeStyle = C.ink; ctx.lineJoin = 'round'; ctx.stroke();
  // face
  const ey = -330, er = 30 * (1 + 0.25 * st.wide);
  for (const ex of [-74, 8]) {
    ctx.fillStyle = C.snow; ctx.strokeStyle = C.ink; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.ellipse(ex, ey, er * 0.85, er * Math.max(0.08, 1 - st.blink), 0, 0, TAU); ctx.fill(); ctx.stroke();
    if (st.blink < 0.7) {
      ctx.fillStyle = C.ink; ctx.beginPath(); ctx.arc(ex + 4, ey + 4 + st.look * 14, 13 * (1 - 0.2 * st.wide), 0, TAU); ctx.fill();
      ctx.fillStyle = C.snow; ctx.beginPath(); ctx.arc(ex + 9, ey - 3 + st.look * 14, 4.5, 0, TAU); ctx.fill();
    }
  }
  ctx.fillStyle = C.cheek; ctx.globalAlpha = 0.75;
  for (const cx of [-108, 44]) { ctx.beginPath(); ctx.arc(cx, -272, 17, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  const mo = st.mouth;
  ctx.fillStyle = '#4A0614'; ctx.strokeStyle = C.ink; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.ellipse(-33, -262 + mo * 6, 26 + 6 * mo, 6 + 26 * mo, 0, 0, Math.PI); ctx.fill(); ctx.stroke();
  if (mo > 0.25) { ctx.fillStyle = C.cheek; ctx.beginPath(); ctx.ellipse(-33, -248 + mo * 16, 12, 6 * mo, 0, 0, TAU); ctx.fill(); }
  cuff(ctx);
  ctx.restore();
}

function flyingTreats(ctx, u) {
  TREAT_T.forEach((tt, i) => {
    const p = prog(u, tt - 1, tt);
    if (p <= 0 || p >= 1) return;
    const left = i % 2 === 0;
    const st = bootState(tt);
    const x1 = BOOT.x + (-22 + PILE[i][0] * 1.15) * BOOT.s, y1 = BOOT.y + st.dy + (-505 + PILE[i][1] * 1.3) * BOOT.s;
    const x0 = left ? -120 : W + 120, y0 = 700 + hash01(i, 41) * 300;
    const x = lerp(x0, x1, p), y = lerp(y0, y1, p) - 520 * 4 * p * (1 - p);
    treat(ctx, TREAT_KIND[i], x, y, 1.3 * BOOT.s * (1.3 - 0.3 * p), (left ? 1 : -1) * p * 5);
  });
}

// ------------------------------------------------------------------ camera
function camera(u) {
  let z = 1, fy = 1150, rot = 0, ty = 0;
  if (u < 12) z = 1 + 0.035 * (u / 12);
  else if (u < DROP) z = 1.035 * (2.3 / 1.035) ** E.inQuad(clamp((u - 12) / 3.5));
  else {
    z = lerp(1.2, 1, springU(u, DROP, SPRING.snappy));
    rot = -0.05 * (springU(u, 24, SPRING.gentle) - springU(u, 31.75, SPRING.gentle));
    const push = springU(u, 31.75, SPRING.gentle) - springU(u, 39.75, SPRING.gentle);
    z *= 1 + 0.16 * push; fy = lerp(1150, 1000, push);
    ty = 110 * (springU(u, 39.75, SPRING.gentle) - springU(u, 47.75, SPRING.gentle));
    const endk = springU(u, 47.75, SPRING.gentle);
    z *= 1 - 0.16 * endk; fy = lerp(fy, 1500, endk);
  }
  const punch = u >= DROP && u < END ? 1 + 0.032 * pulse(u) : u >= END ? 1 + 0.07 * Math.exp(-(u - END) / 0.25) : 1;
  return { z: z * punch, fx: W / 2, fy, rot, ty, punch };
}
function withCam(ctx, cam, depth, fn) {
  ctx.save();
  const z = 1 + (cam.z - 1) * depth;
  ctx.translate(cam.fx, cam.fy + cam.ty * depth); ctx.rotate(cam.rot * depth); ctx.scale(z, z); ctx.translate(-cam.fx, -cam.fy);
  fn(); ctx.restore();
}

// ------------------------------------------------------------------ type scenes
function label(ctx, str, cx, y, size, k, color = C.red, txt = C.snow) {
  if (k <= 0) return;
  ctx.save();
  ctx.font = font(size, 600, UI); ctx.letterSpacing = `${size * 0.16}px`;
  const w = ctx.measureText(str).width - size * 0.16, ph = size * 0.62, pw = w / 2 + size * 0.7;
  ctx.translate(cx, y); ctx.scale(k, k);
  ctx.fillStyle = C.ink; M.rrect(ctx, -pw + 5, -ph + 7, pw * 2, ph * 2, ph); ctx.fill();
  ctx.fillStyle = color; M.rrect(ctx, -pw, -ph, pw * 2, ph * 2, ph); ctx.fill();
  ctx.fillStyle = txt; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(str, size * 0.08, size * 0.04);
  ctx.restore();
}

function hook(ctx, u) {
  // label rides with the hook, knocked off with the last pair
  const lk = springU(u, 0.3, SPRING.snappy), lout = E.inBack(prog(u, 7.9, 8.4), 1.6);
  ctx.save(); ctx.translate(0, -lout * 900); label(ctx, 'KINDER HARDTEKK REMIX', CX, 330, 46, lk); ctx.restore();
  for (let i = 0; i < 4; i++) {
    const b = 2 * i;
    if (u < b - 0.2 || u > b + 2.6) continue;
    const size = 205 + i * 12, dir = i % 2 ? -1 : 1;
    const out = E.inQuad(prog(u, b + 1.9, b + 2.4));
    ctx.save();
    ctx.translate(dir * out * 260, -out * 1300); ctx.rotate(dir * out * 0.6);
    if (i === 3) M.shake(ctx, u, 6, 22, 5, 0.25);
    const k1 = springU(u, b - 0.06, SPRING.bouncy), k2 = springU(u, b + 1 - 0.06, SPRING.bouncy);
    if (k1 > 0) sticker(ctx, 'LUS-', CX - 30 * dir, 620, size, C.snow, { sx: 1 + 0.6 * (1 - k1), sy: 1 + 0.6 * (1 - k1), rot: -0.1 * dir + 0.25 * (1 - k1) * dir });
    if (k2 > 0) sticker(ctx, 'TIG!', CX + 40 * dir, 620 + size * 0.98, size, C.red, { sx: 1 + 0.6 * (1 - k2), sy: 1 + 0.6 * (1 - k2), rot: 0.08 * dir - 0.25 * (1 - k2) * dir });
    ctx.restore();
  }
}

function trala(ctx, u) {
  if (u < 7.9 || u > 13) return;
  const rows = [[['TRA-', TRALA[0], 1], ['LA-', TRALA[1], 1], ['LA-', TRALA[2], 1]], [['LA-', TRALA[3], 1], ['LA!', TRALA[4], 1]]];
  const lift = [0, 46, 0, 46, 0];       // F G F G F
  const size = 190;
  const fly = prog(u, 11.8, 12.6), z = 1 * (7 / 1) ** E.inQuad(fly);
  if (fly >= 1) return;
  ctx.save(); M.zoomAbout(ctx, z, W / 2, 760);
  let n = 0;
  rows.forEach((r, ri) => {
    const L = lineLayout(ctx, r, size);
    L.forEach((g) => {
      const idx = n++;
      const k = springU(u, g.t - 0.06, SPRING.bouncy);
      if (k <= 0) return;
      const bounce = 30 * Math.abs(Math.sin(Math.PI * clamp((u - g.t) * 1.7)));
      const cur = u >= g.t && (idx === 4 || u < TRALA[idx + 1]);
      sticker(ctx, g.s, g.cx, 690 + ri * size * 1.0 - lift[idx] - bounce * (cur ? 1 : 0.3), size, cur ? C.red : C.snow,
        { sx: 0.3 + 0.7 * k, sy: 0.3 + 0.7 * k, rot: (idx % 2 ? 0.08 : -0.08) * (1 - k) });
    });
  });
  ctx.restore();
}

function stutter(ctx, u) {
  if (u < 12 || u >= DROP) return;
  const shown = STUT.filter((s) => s - 0.04 <= u);
  shown.slice(-7).forEach((s, j, arr) => {
    const i = STUT.indexOf(s), age = arr.length - 1 - j;
    const k = springU(u, s - 0.04, SPRING.bouncy);
    const a = i * 2.1, r = 210 * Math.exp(-i * 0.09);
    const size = 250 * Math.exp(-i * 0.055) * (1 - 0.1 * age);
    sticker(ctx, 'LA', W / 2 + Math.cos(a) * r, 760 + Math.sin(a) * r * 0.8, size, i % 2 ? C.red : C.snow,
      { sx: 0.4 + 0.6 * k, sy: 0.4 + 0.6 * k, rot: Math.sin(a) * 0.25 });
  });
}

// Lyric blocks of the drop: rows of [text, beat, joinNext]
const BLOCKS = [
  { from: DROP, to: 24, style: 'stamp', rows: [[['LASST', 16], ['UNS', 17]], [['FROH', 17.8], ['UND', 18.5]], [['MUNTER', 19]], [['SEIN!', 20]]] },
  { from: 24, to: 31.75, style: 'slide', rows: [[['UND', 24], ['UNS', 25]], [['RECHT', 25.8], ['VON', 26.5]], [['HERZEN', 27]], [['FREUN!', 28]]] },
  { from: 31.75, to: 39.75, style: 'karaoke', rows: [[['LUS', 31.8, 1], ['TIG,', 32.8]], [['LUS', 33.8, 1], ['TIG,', 34.8]], [['TRA', 35.8, 1], ['LA', 36.5, 1], ['LA', 37, 1], ['LA', 37.5, 1], ['LA!', 38, 1]]] },
  { from: 39.75, to: 47.75, style: 'stamp', rows: [[['BALD', 39.8], ['IST', 41]], [['NI', 42, 1], ['KO', 42.5, 1], ['LAUS-', 43]], [['ABEND', 44], ['DA!', 45]]] },
];

function lyricBlock(ctx, u, B) {
  if (u < B.from - 0.3 || u > B.to + 0.4) return;
  const sizes = rowSizes(ctx, B.rows, 250, 650);
  const all = B.rows.flat().map((t) => t[1]);
  const out = E.inBack(prog(u, B.to - 0.3, B.to + 0.2), 1.4);
  ctx.save(); ctx.translate(0, -out * 1500);
  let acc = 330;
  B.rows.forEach((r, ri) => {
    const size = sizes[ri];
    const L = lineLayout(ctx, r, size);
    const y = acc + size * 0.8; acc += size * 1.0;
    L.forEach((g) => {
      const next = all.find((t) => t > g.t) ?? B.to;
      const cur = u >= g.t - 0.04 && u < next - 0.04;
      if (B.style === 'karaoke') {
        const sung = u >= g.t - 0.04;
        const pop = sung ? 1 + 0.18 * Math.exp(-(u - g.t) / 0.25) : 1;
        const kin = springU(u, B.from - 0.2 + ri * 0.15, SPRING.snappy);
        if (kin <= 0) return;
        sticker(ctx, g.s, g.cx, y + (1 - kin) * 300, size, sung ? C.red : C.snow, { sx: pop, sy: pop });
        return;
      }
      if (B.style === 'slide') {
        const k = springU(u, g.t - 0.1, SPRING.snappy);
        if (k <= 0) return;
        if (g.s === 'HERZEN') {             // the gingerbread heart pops up behind the word
          const hk = springU(u, g.t + 0.1, SPRING.bouncy);
          if (hk > 0) treat(ctx, 'heart', g.cx + g.w * 0.5 + 62, y - size * 0.42, 1.55 * hk, 0.32 + 0.12 * Math.sin(u * 3));
        }
        sticker(ctx, g.s, g.cx - (1 - k) * 900, y, size, cur ? C.red : C.snow, { skew: 0.45 * (1 - k) });
        return;
      }
      const k = springU(u, Math.max(B.from, g.t - 0.1), SPRING.bouncy);   // nothing lands before the drop frame
      if (k <= 0) return;
      const sc = 1 + 0.45 * (1 - k);
      sticker(ctx, g.s, g.cx, y, size, cur ? C.red : C.snow, { sx: sc, sy: sc, rot: 0.16 * (1 - k) * (ri % 2 ? -1 : 1) });
    });
  });
  ctx.restore();
}

function endCard(ctx, u) {
  if (u < 47.5) return;
  const rows = [[['LASST', 0], ['UNS', 0]], [['FROH', 0], ['UND', 0]], [['MUNTER', 0], ['SEIN!', 0]]];
  const sizes = rowSizes(ctx, rows, 175, 470);
  label(ctx, 'KINDER HARDTEKK REMIX', CX, 335, 46, springU(u, 49.25, SPRING.bouncy));
  let acc = 405;
  rows.forEach((r, i) => {
    const size = sizes[i], y = acc + size * 0.8; acc += size * 1.0;
    const k = springU(u, 48 + i * 0.5 - 0.06, SPRING.bouncy);
    if (k <= 0) return;
    const sc = 1 + 0.6 * (1 - k);
    const str = r.map((t) => t[0]).join(' ');
    sticker(ctx, str, CX, y, size, i === 1 ? C.red : C.snow, { sx: sc, sy: sc, rot: (i - 1) * 0.035 + (1 - k) * 0.18 });
  });
  const ck = springU(u, 49.75, SPRING.snappy);
  if (ck > 0) {
    const y = acc + 70 + (1 - ck) * 60;
    ctx.save();
    ctx.font = font(50, 600, UI); ctx.letterSpacing = '15px'; ctx.textAlign = 'center';
    ctx.fillStyle = C.ink; ctx.fillText('JASON REMIX', CX + 3 + 7, y + 4);
    ctx.fillStyle = C.snow; ctx.fillText('JASON REMIX', CX + 7, y);
    ctx.restore();
  }
  // the end hit: a red ribbon across the boot's foot, face stays clear
  const rk = springU(u, END - 0.04, SPRING.bouncy);
  if (rk > 0) {
    const sc = 0.4 + 0.6 * rk;
    ctx.save(); ctx.translate(CX, 1398); ctx.rotate(-0.06); ctx.scale(sc, sc);
    ctx.fillStyle = C.ink; ctx.fillRect(-500 + 8, -80 + 10, 1000, 160);
    ctx.fillStyle = C.red; ctx.fillRect(-500, -80, 1000, 160);
    ctx.restore();
    ctx.save(); ctx.translate(CX, 1398); ctx.rotate(-0.06);
    sticker(ctx, 'VOLLE VERSION BALD!', 0, 33 * sc, 90, C.snow, { sx: sc, sy: sc });
    ctx.restore();
  }
}

// ------------------------------------------------------------------ post: vignette + grain
const GRAIN = [];
function initGrain() {
  for (let k = 0; k < 6; k++) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const g = c.getContext('2d'); const im = g.createImageData(256, 256); const rnd = M.mulberry32(900 + k);
    for (let i = 0; i < im.data.length; i += 4) { const v = rnd() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); GRAIN.push(c);
  }
}

M.film({
  fonts: [font(100, 400, DISPLAY), font(40, 600, UI)],
  hits: HITS,
  samples: 10,
  init() { initGrain(); },
  draw(ctx, u, t) {
    const cam = camera(u);
    withCam(ctx, cam, 0.25, () => { sky(ctx, u); moon(ctx, u); });
    withCam(ctx, cam, 0.6, () => { beams(ctx, u); farHill(ctx, u); });
    withCam(ctx, cam, 1, () => { nearHill(ctx); boot(ctx, u); flyingTreats(ctx, u); });
    snow(ctx, u, t);
    // build: the frame closes in on the boot's eyes before the drop (the track's half-beat of silence)
    if (u >= 14 && u < DROP) {
      const k = E.inQuad(prog(u, 14, 15.6));
      const g = ctx.createRadialGradient(W / 2, 1000, lerp(1400, 260, k), W / 2, 1000, lerp(1900, 480, k));
      g.addColorStop(0, 'rgba(4,6,20,0)'); g.addColorStop(1, `rgba(4,6,20,${0.96 * k})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    // type rides the kick punch + roll, not the parallax
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.rotate(cam.rot * 0.5); ctx.scale(cam.punch, cam.punch); ctx.translate(-W / 2, -H / 2);
    if (u < 8.6) hook(ctx, u);
    trala(ctx, u);
    stutter(ctx, u);
    for (const B of BLOCKS) lyricBlock(ctx, u, B);
    endCard(ctx, u);
    ctx.restore();
    // two structural flashes: the drop and the end hit
    const fl = Math.max(u >= DROP ? 0.55 * Math.exp(-(u - DROP) / 0.16) : 0, u >= END ? 0.55 * Math.exp(-(u - END) / 0.16) : 0);
    if (fl > 0.01) { ctx.fillStyle = `rgba(255,255,255,${fl})`; ctx.fillRect(0, 0, W, H); }
  },
  post(ctx, u, t) {
    const v = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.35, W / 2, H * 0.48, H * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(2,4,18,0.38)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    const g = GRAIN[Math.floor(t * 24) % GRAIN.length];
    if (g) { ctx.globalAlpha = 0.05; ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = ctx.createPattern(g, 'repeat'); ctx.fillRect(0, 0, W, H); }
  },
});
