"""Build the festival uptempo remix of "We Are The People".

Usage:  python build.py <stems_dir> <samples_dir> <work_dir> <out_dir>

The original runs at 122.98 BPM. The remix runs at 210 BPM with the vocal in half-time
(105 BPM): every original bar becomes exactly two remix bars, the singer keeps the original
pitch and is only slowed by 14.6 %, so every word stays intelligible over the kicks.
"""
import json, os, sys
import numpy as np
from dsp import *  # noqa
from instruments import *  # noqa
import config as C

STEMS, SAMPLES, WORK, OUT = sys.argv[1:5]
os.makedirs(WORK, exist_ok=True)
os.makedirs(OUT, exist_ok=True)

BPM = C.BPM
BEAT = 60 / BPM
BAR = 4 * BEAT
F = (BPM / 2) / C.ORIG_BPM            # rubberband tempo factor for the half-time stems
T0 = C.ORIG_DOWNBEAT                  # an original downbeat (seconds)
OBAR = 4 * 60 / C.ORIG_BPM            # original bar length
N_BARS = C.N_BARS
N = int(N_BARS * BAR * SR) + 4 * SR


def bar(b):
    return b * BAR


def at(b):
    return int(round(bar(b) * SR))


# ---------------------------------------------------------------- stems (stretched, cached)
def stretched(name, mode):
    p = os.path.join(WORK, f'{name}_hz.wav')
    if not os.path.exists(p):
        print('stretching', name)
        y = load(os.path.join(STEMS, f'{name}.wav'))
        save(p, stretch(y, tempo=F, mode=mode))
    return load(p)


VOC = stretched('vocals', 'voice')
OTH = stretched('other', 'music')
BAS = stretched('bass', 'music')


def obar_to_sample(ob):
    """Original bar number (bar 0 = T0) -> sample index in the stretched stems."""
    return int(round(((T0 + ob * OBAR) / F - C.STRETCH_EARLY_S) * SR))


def take(stem, ob0, ob1, pre=0.0):
    """Cut original bars [ob0, ob1) from a stretched stem; `pre` remix-beats of pickup before."""
    a = obar_to_sample(ob0) - int(pre * BEAT * SR)
    b = obar_to_sample(ob1)
    a = max(a, 0)
    return stem[a:b].copy()


# ---------------------------------------------------------------- buses
bus = {k: np.zeros((N, 2)) for k in ('kick', 'perc', 'music', 'bass', 'pad', 'lead', 'vox', 'fx', 'sub')}
kick_times = []                       # for sidechain


def put(name, x, b, gain=1.0, pre_beats=0.0):
    i = at(b) - int(round(pre_beats * BEAT * SR))
    if i < 0:
        x = x[-i:]
        i = 0
    k = min(len(x), N - i)
    if k > 0:
        bus[name][i:i + k] += x[:k] * gain


# ---------------------------------------------------------------- kicks
def prep_kicks():
    K = {}
    root = C.KICK_ROOT_HZ
    s = lambda f: load(os.path.join(SAMPLES, f))
    loop = s('hard-uptempo-kick_217bpm.wav')
    hit = kick_from_loop(loop, 217, 4)
    K['main'] = tune_kick(hit, C.KICK_F0['hard-uptempo'], root)
    K['raw'] = tune_kick(s('xtra-raw-zaag-kick_160bpm.wav'), C.KICK_F0['zaag'], root)
    K['feedback'] = tune_kick(s('distorted-feedback-kick-one-shot.wav'), C.KICK_F0['feedback'], C.KICK_FIFTH_HZ)
    K['peep'] = tune_kick(s('piercing-peep-kick.wav'), C.KICK_F0['peep'], root)
    K['horns'] = tune_kick(s('horns-distorted-feedback-hardstyle-kick_C_minor.wav'), C.KICK_F0['horns'], C.KICK_FIFTH_HZ)
    drop = s('uptempo-drop_210bpm_C_major.wav')
    K['droploop'] = resample(drop, 1.0 if C.DROP_LOOP_SEMI == 0 else 2 ** (C.DROP_LOOP_SEMI / 12))
    K['raw'] = tame_whistle(K['raw'], 8)
    K['feedback'] = tame_whistle(K['feedback'], 8)
    K['peep'] = tame_whistle(K['peep'], 5)
    K['short'] = K['main'].copy()
    for k in ('main', 'raw', 'feedback', 'peep'):
        K[k] = clean_low(gate_kick(K[k], BEAT))
    K['short'] = clean_low(gate_kick(K['short'], BEAT / 2, fade_out=0.02))   # reverse-bass pattern
    K['horns'] = clean_low(fade(fit(K['horns'], int(2 * BEAT * SR)), 0, 0.02))
    for k in K:
        K[k] /= np.abs(K[k]).max()
    return K


K = prep_kicks()


def kicks(b0, b1, kind='main', gain=1.0, every=1, lp_from=None, lp_to=None, skip_last_beats=0):
    """Four-on-the-floor kicks from bar b0 to b1 (exclusive)."""
    seg = np.zeros((at(b1) - at(b0) + SR, 2))
    nbeats = int((b1 - b0) * 4) - skip_last_beats
    for j in range(0, nbeats, every):
        i = int(round(j * BEAT * SR))
        k = K[kind]
        n = min(len(k), len(seg) - i)
        seg[i:i + n] += k[:n]
        kick_times.append(bar(b0) + j * BEAT)
    seg = seg[:at(b1) - at(b0)]
    if lp_from is not None:
        seg = sweep_lp(seg, lp_from, lp_to, 2)
    put('kick', seg, b0, gain)


# ---------------------------------------------------------------- percussion
CLAP, HAT, OHAT, CRASH, IMPACT = clap(), hat(), hat(open_=True), crash(), impact()


def groove(b0, b1, clap_g=0.5, hat_g=0.18, ohat_g=0.0):
    for j in range(int((b1 - b0) * 4)):
        t = b0 + j / 4
        if j % 2 == 1 and clap_g:
            put('perc', CLAP, t, clap_g)
        if hat_g:
            put('perc', pan(HAT[:, 0], 0.25 * (1 if j % 2 else -1)), t + 1 / 8, hat_g)
        if ohat_g:
            put('perc', OHAT, t + 1 / 8, ohat_g)


def build_up(b0, b1, roll=True, rise=True, g=1.0):
    L = bar(b1) - bar(b0)
    if roll:
        put('fx', snare_roll(L, BPM), b0, 0.45 * g)
    if rise:
        put('fx', riser(L), b0, 0.35 * g)


def drop_hit(b):
    put('fx', CRASH, b, 0.45)
    put('sub', IMPACT, b, 0.6)


# ---------------------------------------------------------------- harmony
CH = C.CHORDS                        # list of chords per original bar: list of midi notes


def chord_at(ob):
    return CH[int(ob) % len(CH)]


def pads(b0, b1, ob0, voice='pad', gain=0.3, octave=0, cutoff=3500):
    """Sustained supersaw chords following the original progression (1 orig bar = 2 remix bars)."""
    notes = []
    for j in range(int((b1 - b0) / 2)):
        ch = chord_at(ob0 + j)
        for m in ch:
            notes.append((j * 2 * BAR, 2 * BAR - 0.05, m + 12 * octave, 1.0))
    x = render_notes(notes, bar(b1) - bar(b0), voice, cutoff=cutoff)
    put('pad', x, b0, gain)


def lead(b0, b1, phrase, voice='supersaw', gain=0.35, octave=0, cutoff=7500, rel=0.1):
    """Play a melody phrase (list of (beat_offset_in_remix_beats, dur_beats, midi)) looped from b0 to b1."""
    plen = C.PHRASE_BEATS
    notes = []
    total_beats = int((b1 - b0) * 4)
    for rep in range(0, total_beats, plen):
        for (st, du, m) in phrase:
            if rep + st >= total_beats:
                continue
            notes.append(((rep + st) * BEAT, du * BEAT, m + 12 * octave, 1.0))
    x = render_notes(notes, bar(b1) - bar(b0), voice, cutoff=cutoff, rel=rel)
    put('lead', x, b0, gain)


def reverse_bass(b0, b1, ob0, gain=0.55):
    """2010 hardstyle off-beat reverse bass following the chord roots."""
    for j in range(int((b1 - b0) * 4)):
        ob = ob0 + j // 8
        root = C.ROOTS[int(ob) % len(C.ROOTS)] + 24      # C1..B1
        if mtof(root) < 38:
            root += 12
        x = reverse_bass_hit(mtof(root), BEAT / 2)
        put('sub', x, b0 + j / 4 + 1 / 8, gain)


# ---------------------------------------------------------------- arrangement
exec(open(os.path.join(os.path.dirname(__file__), 'arrangement.py')).read())

# ---------------------------------------------------------------- mix
print('mixing')
kt = np.array(sorted(set(kick_times)))
mixb = {}
mixb['kick'] = soft_clip(bus['kick'] * 1.2, 1.5) * 0.9
mixb['perc'] = reverb(hp(bus['perc'], 300), 0.12, t60=1.2)
mixb['music'] = sidechain(hp(bus['music'], 160), kt, depth=0.65, rel=BEAT * 0.9)
mixb['pad'] = sidechain(reverb(hp(bus['pad'], 200), 0.3, t60=3.0), kt, depth=0.8, rel=BEAT * 0.95)
mixb['lead'] = sidechain(reverb(delay(hp(bus['lead'], 180), BEAT * 0.75, 0.3, 0.18), 0.22, t60=2.4), kt,
                         depth=0.7, rel=BEAT * 0.9)
mixb['sub'] = bus['sub']
mixb['bass'] = lp(bus['bass'], 1800, 2)
mixb['fx'] = hp(bus['fx'], 120)

v = hp(bus['vox'], 110, 2)
v = peq(v, 300, -2.5, 0.9)                    # de-mud
v = peq(v, 3200, 3.0, 0.8)                    # presence = intelligibility
v = shelf(v, 9000, 2.0, 'high')
v = compress(v, -22, 3.5, 0.003, 0.15, 6)
vw = reverb(delay(v, BEAT * 1.5, 0.25, 0.12), 0.18, t60=2.0, hpf=400)
mixb['vox'] = vw

# carve space for the voice: duck the busy buses' 1-5 kHz band while the singer is active
venv = env_follow(np.abs(v).max(axis=1), 0.01, 0.25)
duck = 1 - np.clip(venv / (np.percentile(venv[venv > 1e-4], 90) + 1e-9), 0, 1) * 0.7
for k in ('kick', 'lead', 'music', 'pad', 'perc', 'fx'):
    band = bp(mixb[k], 700, 6000, 2)
    mixb[k] = mixb[k] - band * (1 - duck)[:, None]

G = C.BUS_GAIN
mix = sum(mixb[k] * db(G[k]) for k in mixb)
for k in mixb:
    save(os.path.join(WORK, f'bus_{k}.wav'), mixb[k][:int(N_BARS * BAR * SR)] * db(G[k]))

# ---------------------------------------------------------------- master
print('mastering')
mix = mix[:int(N_BARS * BAR * SR) + int(1.5 * SR)]
mix = fade(mix, 0.0, 1.5, 'cos')
mix = hp(mix, 28, 2)
auto = np.zeros(len(mix))
for (b0, b1, g0, g1) in C.SECTION_DB:
    a, e = at(b0), min(at(b1), len(mix))
    auto[a:e] = np.linspace(g0, g1, e - a)
auto = np.convolve(auto, np.ones(2205) / 2205, mode='same')     # 50 ms smoothing
mix = mix * db(auto)[:, None]


def master_chain(g):
    m = knee_clip(mix * db(g), 0.9)
    return limiter(m, C.CEILING_DB, 0.002, 0.05)


g = C.TARGET_LUFS - lufs(mix)
for _ in range(5):                                            # converge on the target loudness
    out = master_chain(g)
    l = lufs(out)
    if abs(l - C.TARGET_LUFS) < 0.15:
        break
    g += C.TARGET_LUFS - l
mix = out
print('final LUFS %.2f  peak %.2f dBFS' % (lufs(mix), 20 * np.log10(np.abs(mix).max())))
save(os.path.join(OUT, 'master.wav'), mix, subtype='PCM_24')
json.dump({'bpm': BPM, 'bar_s': BAR, 'sections': C.SECTIONS, 'preview': C.PREVIEW},
          open(os.path.join(OUT, 'timeline.json'), 'w'), indent=1)
print('done', len(mix) / SR, 's')
