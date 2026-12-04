// DAS TAGEBUCH – Offizieller Trailer. A pure function of time: window.seek(t) paints frame t.
// Time is in seconds (beats.json: offset 0, period 1). docs/shotlist.md is the plan this file follows.
// Edits (?edit=): main (90 s), teaser30, cut15, keyart, thumb. Scenes live in scenes/*.js.
import * as M from './lib/motion.js';
import { W, H, P, SCALE, clamp, black, post, initGrain } from './scenes/common.js';
import { scene1, scene2 } from './scenes/s1_s2.js';
import { scene3, scene3post } from './scenes/s3.js';
import { scene4, scene4post } from './scenes/s4.js';
import { scene5, scene5post } from './scenes/s5.js';
import { scene6, scene7, endcard, initTitle, keyart, thumbnail } from './scenes/s6_s7.js';

const json = (p) => fetch(p).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const [city, facades, sil, attic, box, diary, corridor, desk, door, cast, logoCfg, whisper] = await Promise.all([
  json('graphics/city_lights.json'), json('graphics/facades.json'), json('graphics/silhouettes.json'),
  json('graphics/meta_attic.json'), json('graphics/meta_box.json'), json('graphics/meta_diary.json'),
  json('graphics/meta_corridor.json'), json('graphics/meta_desk.json'), json('graphics/meta_door.json'),
  json('images/cast/cast.json'), json('graphics/logo/logo.json'), json('audio/vo/whisper_words.json'),
]);
const META = { city, facades, sil, attic, box, diary, corridor, desk, door, whisper };   // whisper: word onsets written by audio/score.py
// Real photos of the cast, if supplied (images/cast/cast.json). Without them the trailer uses
// clearly stylised silhouettes, never invented faces.
const CAST = { memories: [], jason: null, laura: null };
const castImages = {};
if (cast) {
  (cast.memories || []).forEach((f, i) => { castImages[`cast_m${i}`] = `images/cast/${f}`; CAST.memories.push(`cast_m${i}`); });
  if (cast.jason) { castImages.cast_jason = `images/cast/${cast.jason}`; CAST.jason = 'cast_jason'; }
  if (cast.laura) { castImages.cast_laura = `images/cast/${cast.laura}`; CAST.laura = 'cast_laura'; }
}

// ------------------------------------------------------------------ edits
// seg: [out start, source start, length, scene override?]
const EDITS = {
  main: { dur: 90, segs: [[0, 0, 90]] },
  teaser30: {
    dur: 30, segs: [
      [0.0, 19.0, 1.0], [1.0, 20.0, 3.0], [4.0, 23.9, 2.0], [6.0, 26.6, 2.2], [8.2, 30.9, 2.0], [10.2, 32.9, 1.5],
      [11.7, 34.4, 1.3], [13.0, 40.4, 1.6], [14.6, 42.5, 1.4], [16.0, 55.0, 6.4], [22.4, 62.2, 1.2], [23.6, 64.6, 3.0],
      [26.6, 68.0, 3.4, 'endcard'],
    ],
  },
  cut15: {
    dur: 15, segs: [
      [0.0, 30.9, 2.0], [2.0, 32.9, 1.5], [3.5, 42.5, 1.2], [4.7, 57.4, 3.4], [8.1, 62.6, 0.8], [8.9, 67.2, 0.5],
      [9.4, 68.0, 5.6, 'endcard'],
    ],
  },
  keyart: { dur: 1, segs: [[0, 0, 1, 'keyart']] },
  thumb: { dur: 1, segs: [[0, 0, 1, 'thumb']] },
};
const EDIT = EDITS[M.EDIT] || EDITS.main;
window.FILM_DURATION = EDIT.dur;
window.EDITS = EDITS;   // score.py / cutdown.py read the same segment lists (docs: project/edits.json)

function resolve(t) {
  for (let i = EDIT.segs.length - 1; i >= 0; i--) {
    const [o, s, l, sc] = EDIT.segs[i];
    if (t >= o - 1e-6) return { src: s + (t - o), scene: sc || null, lt: t - o, len: l, last: i === EDIT.segs.length - 1 };
  }
  return { src: t, scene: null, lt: t };
}

// Every visual accent the score and SFX are built on (seconds, main edit). audio/score.py has the same list.
const HITS = [
  [4.6, 'city fades up: low piano note', 'piano'], [8.0, 'cut: facades', 'cut'], [8.7, 'window L on', 'switch'],
  [9.55, 'window R on', 'switch'], [11.8, 'cut: phones', 'cut'], [12.15, 'message in', 'blip'], [13.35, 'reply', 'blip'],
  [14.4, 'golden hour', 'swell'], [19.25, 'the light dies', 'flicker'], [20.0, 'attic', 'drone'], [23.9, 'lid lifts', 'creak'],
  [26.2, 'diary', 'cut'], [27.3, 'page turns', 'page'], [28.8, 'corridor', 'buzz'], [30.9, 'pen', 'pen'],
  [32.9, 'BITTE SUCHT NICHT NACH MIR. (music stops)', 'stop'], [34.2, 'heartbeat', 'heart'], [40.1, 'door creaks', 'creak'],
  [42.65, 'blackout / figure', 'hit'], [44.3, 'red circle', 'pen'], [46.0, 'card', 'whisper'], [49.0, 'climax', 'braam'],
  [63.3, 'door slams', 'slam'], [63.4, 'silence', 'stop'], [64.65, 'whisper', 'vo'], [67.45, 'impact', 'impact'],
  [68.0, 'title emerges', 'rise'], [72.6, 'tagline: low piano note', 'piano'], [80.3, 'SUMMER RECORDS', 'tick'],
  [86.3, 'end card', 'boom'], [88.6, 'last sound', 'mystery'],
];

function draw(ctx, u, t, IMG) {
  black(ctx);   // every frame starts from black: nothing survives from a previous seek
  const r = resolve(t);
  const s = r.src;
  if (r.scene === 'keyart') return keyart(ctx, IMG, META);
  if (r.scene === 'thumb') return thumbnail(ctx, IMG, META);
  if (r.scene === 'endcard') { black(ctx); endcard(ctx, s, IMG, r.lt, { holdOut: 1 - M.clamp((r.lt - (r.len - 0.45)) / 0.42), compact: false }); return; }
  if (s < 8.0) scene1(ctx, s, IMG, META);
  else if (s < 20.0) scene2(ctx, s, IMG, META, CAST);
  else if (s < 34.0) scene3(ctx, s, IMG, META);
  else if (s < 49.0) scene4(ctx, s, IMG, META, CAST);
  else if (s < 68.0) scene5(ctx, s, IMG, META, CAST);
  else if (s < 80.0) scene6(ctx, s);
  else scene7(ctx, s, IMG);
  // teaser / cut: a short dip at the very first frame of the edit, nothing else
  if (M.EDIT !== 'main' && t < 0.25 && r.src > 0.5) black(ctx, 1 - t / 0.25);
}

function postFx(ctx, u, t) {
  const r = resolve(t);
  const s = r.src;
  if (!r.scene) {
    scene3post(ctx, s); scene4post(ctx, s); scene5post(ctx, s);
  }
  const still = r.scene === 'keyart' || r.scene === 'thumb';
  const card = r.scene === 'endcard' || s >= 63.4 || (s >= 32.9 && s < 34.4) || (s >= 45.8 && s < 49.0) || s < 4.4;
  post(ctx, t, { grain: still ? 0.06 : card ? 0.07 : 0.11, vig: card ? 0.3 : 0.55, bars: !still && !(r.scene === 'endcard') });
}

const G = 'graphics/';
M.film({
  fonts: ['600 40px Display', 'italic 400 40px DisplayI', '300 40px Credit', '400 40px Hand', '500 40px UIsans', '700 40px UIsans'],
  images: {
    city_sky: G + 'city_sky.jpg', city_far: G + 'city_far.webp', city_mid: G + 'city_mid.webp', city_near: G + 'city_near.webp',
    facades: G + 'facades.jpg', win_l: G + 'facade_win_l.webp', win_r: G + 'facade_win_r.webp', fabric: G + 'fabric.jpg',
    golden_bg: G + 'golden_bg.jpg', sil_him_gold: G + 'sil_him_gold.webp', sil_her_gold: G + 'sil_her_gold.webp',
    sil_him_phone: G + 'sil_him_phone.webp', sil_her_lamp: G + 'sil_her_lamp.webp',
    attic: G + 'attic.jpg', box_top: G + 'box_top.jpg', box_lid: G + 'box_lid.jpg', diary_open: G + 'diary_open.jpg', diary_page: G + 'diary_page.jpg',
    corridor_dark: G + 'corridor_dark.jpg', corridor_lit: G + 'corridor_lit.jpg', desk_lamp: G + 'desk_lamp.jpg',
    door_room: G + 'door_room.webp', door_beyond: G + 'door_beyond.jpg', door_leaf: G + 'door_leaf.jpg', figure: G + 'figure.webp',
    photo_torn: G + 'photo_torn.webp', table_dark: G + 'table_dark.jpg',
    ...(logoCfg && logoCfg.file ? { logo: G + 'logo/' + logoCfg.file } : {}),
    ...castImages,
  },
  init: async () => { initGrain(); initTitle(); },
  draw, post: postFx, hits: HITS, samples: 1,
});
