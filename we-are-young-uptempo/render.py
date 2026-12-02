"""We Are Young (ZAEVEN Remix) - Uptempo Festival Version - full render.

Usage: python3 render.py [BPM]   (needs work/w{BPM}_*.wav from warp.py)

Every original beat (92 BPM) is two remix beats, so one original bar = two remix bars (2 x 1.2 s at 200 BPM).
Arrangement (remix bars):
   0-15  intro      chorus-1 chords (music stem only, second half first), low-pass opening, far-away hook
                    over its own chord at 8, kick tease from 8
  16-23  verse      verse 2 (vocals + music), uptempo kick on the bass roots
  24-31  build 1    rest of verse 2: snare roll, risers, kick roll, gap before the hook pickup
  32-63  DROP 1     chorus 2 with the horns kick, peep accents and screeches in the second half
  64-79  break      bridge (gang vocals), no kick, power-chord pad; kick tease from 72
  80-95  build 2    rest of the bridge: kick, snare roll, risers, kick roll, gap
  96-111 DROP 2     breakdown vocals over the chorus-1 chords, horns kick
 112-127 DROP 2b    final chorus with the raw zaag kick, 1/16 hats, screeches
 128-131 outro      the song's last lines, filter down, tape stop
 132     end        last horns kick with its full tail
"""
import sys
import json
import numpy as np
import soundfile as sf
import pedalboard as pb
from fxlib import *

BPM = float(sys.argv[1]) if len(sys.argv) > 1 else 200.0
TAG = f"{int(BPM)}"
BEAT = 60.0 / BPM
BAR = 4 * BEAT
RB = 2 * BEAT                       # remix seconds per original beat

J = json.load(open("beats.json"))
OBT = np.array(J["beats"])
FIRST = J["first_pinned_beat"]
LEAD = 1.0 / ((OBT[FIRST + 1] - OBT[FIRST]) / RB)


def T(bar, beat=0.0):
    """Remix timeline position (s)."""
    return bar * BAR + beat * BEAT


def W(ob):
    """Position of original beat `ob` (float index) inside the warped stems (s)."""
    return LEAD + (ob - FIRST) * RB


def OB(n):
    """First beat of original 92-BPM bar n (bar 0 = first downbeat of chorus 1)."""
    return 72 + 4 * n


END_BAR = 132
N = int((T(END_BAR) + 7.0) * SR)
stems = {n: to_stereo(sf.read(f"work/w{TAG}_{n}.wav")[0]) for n in ["vocals", "other", "bass"]}

# ----------------------------------------------------------------------------- arrangement
# (name, remix bar from, remix bar to, original beat at "from")
SECTIONS = [
    ("intro", 0, 8, OB(4)),
    ("intro2", 8, 16, OB(0)),
    ("verse", 16, 24, OB(16)),
    ("build1", 24, 32, OB(20)),
    ("drop1a", 32, 48, OB(24)),
    ("drop1b", 48, 64, OB(32)),
    ("break", 64, 80, OB(40)),
    ("build2", 80, 96, OB(48)),
    ("drop2a", 96, 112, OB(56)),
    ("drop2b", 112, 128, OB(64)),
    ("outro", 128, 132, OB(72)),
    ("end", 132, 140, OB(74)),
]


def section_of(bar):
    for s in SECTIONS:
        if s[1] <= bar < s[2]:
            return s
    return SECTIONS[-1]


def orig_beat(bar, beat=0.0):
    s = section_of(int(np.floor(bar + beat / 4.0)))
    return s[3] + (bar + beat / 4.0 - s[1]) * 2.0


# ----------------------------------------------------------------------------- harmony
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
# per original bar: kick roots for the two halves. Measured bass roots where the bass plays,
# chord roots where it does not (breakdown, outro); bar 47's bass runs a passing line -> chord root.
ROOTS = {
    **{n: r for n, r in [(0, "FF"), (1, "FE"), (2, "DD"), (3, "DD"), (4, "BB"), (5, "BB"), (6, "CC"), (7, "CC")]},
    **{n: r for n, r in [(16, "FF"), (17, "FE"), (18, "DD"), (19, "DD"), (20, "GG"), (21, "GG"), (22, "BB"), (23, "CC")]},
    **{24 + 8 * k + i: r for k in range(2) for i, r in enumerate(["FF", "FE", "DD", "DD", "BB", "BB", "CC", "CC"])},
    **{40 + 4 * k + i: r for k in range(4) for i, r in enumerate(["FG", "BC", "AA", "CA"])},
    **{56 + i: r for i, r in enumerate(["FF", "FF", "DD", "DD", "BB", "BB", "CC", "CC"])},
    **{64 + i: r for i, r in enumerate(["FF", "FE", "DD", "DD", "BB", "BB", "CC", "CC"])},
    72: "GA", 73: "CB", 74: "FF",
}
LETTER = {"F": "F", "E": "E", "D": "D", "G": "G", "B": "A#", "C": "C", "A": "A"}
ROOTS[47] = "CC"


def root_at(bar, beat=0.0, src_ob=None):
    ob = orig_beat(bar, beat) if src_ob is None else src_ob
    n = int(np.floor((ob - 72) / 4.0 + 1e-6))
    h = int(((ob - 72) / 2.0 + 1e-6) % 2)
    return LETTER[ROOTS.get(n, "FF")[h]]


def kick_midi(name):
    return 28 + ((NAMES.index(name) - 4) % 12)          # E1 .. D#2 window: F1 G1 A1 Bb1 C2 D2


# ----------------------------------------------------------------------------- kick samples
def load(fn):
    x = to_stereo(sf.read(fn)[0])
    i = int(np.argmax(np.abs(x).max(1) > 0.02))
    return x[max(0, i - 20):]


loop = to_stereo(sf.read("in/uptempo_loop.wav")[0])
P217 = 60 / 217.0
ku_raw = loop[int((0.022 + 4 * P217) * SR):int((0.022 + 5 * P217) * SR)]
# the loop cuts every kick after 276 ms: extend it with a crossfaded sustain loop of its own tail
_a, _b, _xf = int(0.150 * SR), int(0.268 * SR), int(0.012 * SR)
_seg = ku_raw[_a:_b]
_ext = ku_raw[:_b].copy()
for _ in range(2):
    _w = np.linspace(0, 1, _xf)[:, None]
    _ext[-_xf:] = _ext[-_xf:] * (1 - _w) + _seg[:_xf] * _w
    _ext = np.vstack([_ext, _seg[_xf:]])
ku_raw = fade(_ext, 0, 0.03)
kh_raw = load("in/horns_kick.wav")
fb_raw = load("in/feedback_kick.wav")
zg_raw = load("in/zaag_kick.wav")
pp_raw = load("in/peep_kick.wav")

KLEN = BEAT - 0.004


def kick_pitch(y):
    """Perceived body pitch (MIDI) inside the window a kick actually plays (harmonic salience)."""
    seg = y[int(0.06 * SR):int((BEAT - 0.02) * SR)].mean(1)
    Nf = 1 << 17
    Sp = np.abs(np.fft.rfft(seg * np.hanning(len(seg)), n=Nf))
    fq = np.fft.rfftfreq(Nf, 1 / SR)
    cands = np.arange(30, 110, 0.1)
    sc = [sum(np.interp(c * h, fq, Sp) / h ** 0.5 for h in range(1, 7)) for c in cands]
    return 69 + 12 * np.log2(cands[int(np.argmax(sc))] / 440)


USED = ["F", "E", "D", "G", "A#", "C", "A"]


def build_variants(raw, native_midi, label):
    out = {}
    for name in USED:
        target = kick_midi(name)
        nominal = target - native_midi
        y = resample_pitch(raw, nominal)
        if abs(target - kick_pitch(y)) > 0.15:   # wobbly bodies: search the shift whose playback window hits the root
            grid = np.arange(nominal - 1.3, nominal + 1.31, 0.1)
            err = np.array([abs(target - kick_pitch(resample_pitch(raw, s))) for s in grid])
            robust = np.maximum(err, np.maximum(np.roll(err, 1), np.roll(err, -1)))[1:-1]
            y = resample_pitch(raw, grid[1:-1][int(np.argmin(robust))])
        err = target - kick_pitch(y)
        y = fade(y, 0.0004, 0.0)
        r = np.sqrt(np.mean(y[:int(0.2 * SR)] ** 2))
        out[name] = (y, r, err)
    print(f"{label}: tuning error (semitones) " + " ".join(f"{k}:{v[2]:+.2f}" for k, v in out.items()))
    ref = np.median([v[1] for v in out.values()])
    return {k: v[0] * (ref / v[1]) for k, v in out.items()}


KU = build_variants(ku_raw, 31.6, "uptempo")
KH = build_variants(kh_raw, 32, "horns")
ZG = build_variants(zg_raw, 30, "zaag")
PP = build_variants(pp_raw, 29, "peep")
for d in (KU, KH, ZG, PP):
    pk = max(np.abs(v).max() for v in d.values())
    for k in d:
        d[k] = d[k] / pk
for k in KU:
    KU[k] = KU[k] * db(-4.5)              # vocal parts lighter than the drops (the uptempo kick has more sustain)
for k in PP:
    PP[k] = PP[k] * db(-1.0)
# feedback whistle F#6 -> F6 (root of F, third of Dm, fifth of Bb)
SCREECH = resample_pitch(fb_raw, -1.0)
SCREECH = fade(SCREECH[:int(2 * BEAT * SR)], 0.0004, 0.08)
SCREECH /= np.abs(SCREECH).max()
FINAL_KICK = fade(KH["F"][:int(1.6 * SR)], 0, 0.5)

# ----------------------------------------------------------------------------- buses
KICK = zeros(N)
KICK_TEASE = zeros(N)
MUS = zeros(N)
MUS2 = zeros(N)        # chorus-1 chords under the breakdown vocals (drop 2a)
BASS = zeros(N)
VOX = zeros(N)
CHOP = zeros(N)
PERC = zeros(N)
FX = zeros(N)
REV_SEND = zeros(N)
DLY_SEND = zeros(N)
kick_hits = []


def kick_pattern(bar):
    if bar % 16 == 15:
        return [0, 1, 2, 2.5, 3, 3.25, 3.5, 3.75]
    if bar % 8 == 7:
        return [0, 1, 2, 3, 3.5]
    return [0, 1, 2, 3]


KICK_PLAN = {}
for b in range(8, 16):
    KICK_PLAN[b] = ("KU", kick_pattern(b) if b < 15 else [0, 1, 2, 3], "tease")
for b in range(16, 28):
    KICK_PLAN[b] = ("KU", kick_pattern(b) if b != 23 else [0, 1, 2, 3, 3.5], None)
KICK_PLAN[28] = ("KU", [0, 1, 2, 3], "build")
KICK_PLAN[29] = ("KU", [0, 1, 2, 3], "build")
KICK_PLAN[30] = ("KU", [i * 0.5 for i in range(8)], "build")
KICK_PLAN[31] = ("KU", [i * 0.25 for i in range(10)], "build")          # roll stops at beat 2.5: hook pickup
for b in range(32, 64):
    KICK_PLAN[b] = ("KH", kick_pattern(b), None)
for b in range(72, 80):
    KICK_PLAN[b] = ("KU", [0, 1, 2, 3], "tease")
for b in range(80, 92):
    KICK_PLAN[b] = ("KU", kick_pattern(b) if b != 87 else [0, 1, 2, 3, 3.5], None)
KICK_PLAN[92] = ("KU", [0, 1, 2, 3], "build")
KICK_PLAN[93] = ("KU", [i * 0.5 for i in range(8)], "build")
KICK_PLAN[94] = ("KU", [i * 0.25 for i in range(16)], "build")
KICK_PLAN[95] = ("KU", [i * 0.25 for i in range(8)], "build")           # gap from beat 2
for b in range(96, 112):
    KICK_PLAN[b] = ("KH", kick_pattern(b), None)
for b in range(112, 128):
    KICK_PLAN[b] = ("ZG", kick_pattern(b), None)
KICK_PLAN[127] = ("ZG", [0, 1, 2, 2.5, 3], None)
for b in range(128, 131):
    KICK_PLAN[b] = ("KU", [0, 1, 2, 3], None)

SCREECH_BARS = {55, 63, 103, 119, 127}
PEEP_BARS = {b for b in range(48, 64) if b % 4 == 3}        # peep kicks answer on beats 3/3.5 of every 4th bar


def bank_of(kind):
    return {"KU": KU, "KH": KH, "ZG": ZG, "PP": PP}[kind]


for bar, (kind, beats, tag) in sorted(KICK_PLAN.items()):
    if bar in SCREECH_BARS:
        beats = [b for b in beats if b < 2]
        add(FX, SCREECH, T(bar, 2), db(-3))
        kick_hits.append((T(bar, 2), 1.0))
    hits = [T(bar, b) for b in beats]
    nxt = hits[1:] + [T(bar + 1)]
    for b, t, tn in zip(beats, hits, nxt):
        k_kind = "PP" if (bar in PEEP_BARS and b >= 3) else kind
        smp = bank_of(k_kind)[root_at(bar, b)]
        L = min(KLEN, tn - t - 0.003)
        k = fade(smp[:int(L * SR)], 0, 0.005 if L > 0.1 else 0.003)
        g = 1.0 if (b % 1 == 0) else 0.85
        add(KICK_TEASE if tag == "tease" else KICK, k, t, g)
        kick_hits.append((t, 1.0 if tag != "tease" else 0.4))

add(KICK, FINAL_KICK, T(132), 1.0)
kick_hits.append((T(132), 1.0))


# ----------------------------------------------------------------------------- music + vocals
def seg(stem, ob_from, ob_to):
    return stems[stem][int(round(W(ob_from) * SR)):int(round(W(ob_to) * SR))]


def place(dst, stem, ob_from, ob_to, at, gain=1.0, fin=0.01, fout=0.02):
    add(dst, fade(seg(stem, ob_from, ob_to), fin, fout), at, gain)


# intro: chorus-1 chords; verse 2 .. outro run contiguously in the original (orig beats 136 .. 368)
place(MUS, "other", OB(4), OB(8), T(0), 1.0, 0.004, 0.02)
place(MUS, "other", OB(0) - 0.05, OB(4), T(8) - 0.05 * RB, 1.0, 0.02, 0.02)
place(MUS, "other", OB(16), OB(74), T(16), 1.0, 0.004, 0.3)
place(MUS2, "other", OB(0), OB(8), T(96), 1.0, 0.004, 0.02)     # harmony under the breakdown vocals
# bass: only where no kick runs (intro before the tease, the first half of the break)
place(BASS, "bass", OB(4), OB(8), T(0), 0.9, 0.01, 0.01)
place(BASS, "bass", OB(40), OB(44), T(64), 1.0, 0.01, 0.05)

# vocals: verse 2 -> outro contiguous, gaps cut by a gain lane below
place(VOX, "vocals", OB(16) - 0.25, OB(74), T(16) - 0.25 * RB, 1.0, 0.02, 0.05)
add(REV_SEND, VOX, 0, 0.12)

def smooth(v, ms=3.0):
    k = max(1, int(ms * 1e-3 * SR))
    return np.convolve(v, np.ones(k) / k, "same")


vox_lane = Auto(N, 1.0)
vox_lane.set(T(31, 1.5), T(31, 2.9), 0.0)          # breath before the hook pickup of drop 1
vox_lane.set(T(95, 2.0), T(95, 2.95), 0.0)         # gap before the breakdown pickup of drop 2
vox_lane.v = smooth(vox_lane.v, 8.0)


# ----------------------------------------------------------------------------- vocal chops
def chop(ob_from, ob_to, fin=0.006, fout=0.03):
    return fade(seg("vocals", ob_from, ob_to), fin, fout)


HOOK = chop(71.5, 76.8)            # the hook's first line, chorus 1 (pickup half a beat before the downbeat)
HOOK_LEAD = W(72) - W(71.5)        # seconds before its downbeat
HOOK_A = chop(71.5, 73.0)          # first words
HOOK_S = chop(71.5, 71.75)         # first syllable


def hook_at(bar, kind="dry", gain=1.0, dly=0.3, rev=0.25, x=None, lead=None):
    x = HOOK if x is None else x
    lead = HOOK_LEAD if lead is None else lead
    if kind == "radio":
        x = svf(svf(x, 500, "hp"), 3800, "lp") * 1.4
    if kind == "far":
        x = svf(svf(x, 300, "hp"), 4500, "lp")
    if kind == "crush":
        x = pbproc(x, pb.Pedalboard([pb.Bitcrush(bit_depth=7), pb.Distortion(drive_db=8)])) * 0.6
    t = T(bar) - lead
    add(CHOP, x, t, gain)
    add(DLY_SEND, x, t, dly * gain)
    add(REV_SEND, x, t, rev * gain)


def stutter(bar, beat_from, beat_to, step_beats, semis_from=0, semis_to=4, gain=0.9):
    beats = np.arange(beat_from, beat_to, step_beats)
    for i, b in enumerate(beats):
        st = semis_from + (semis_to - semis_from) * i / max(1, len(beats) - 1)
        piece = resample_pitch(HOOK_S, st)[:int(step_beats * BEAT * SR * 0.9)]
        add(CHOP, fade(piece, 0.002, 0.012), T(bar, b), gain)


hook_at(8, "far", 0.6, 0.5, 0.9)
hook_at(12, "radio", 0.8, 0.5, 0.35, x=HOOK_A)
add(FX, reverse_reverb(HOOK_A, tail=1.5), T(32) - HOOK_LEAD - 1.5 - len(HOOK_A) / SR, 0.35)
stutter(63, 2, 3.5, 0.25, 0, 5, 0.55)
add(FX, reverse_reverb(HOOK_A, tail=1.5), T(96) - HOOK_LEAD - 1.5 - len(HOOK_A) / SR, 0.45)
stutter(111, 2, 3.5, 0.25, 0, 5, 0.6)
hook_at(132, "dry", 0.9, 0.6, 0.6, x=HOOK_A)

# ----------------------------------------------------------------------------- percussion
OH, CHH, CR, SN = open_hat(), closed_hat(), crash(), snare()
for bar, (kind, beats, tag) in KICK_PLAN.items():
    if tag is not None:
        continue
    for b in range(4):
        add(PERC, OH, T(bar, b + 0.5), db(-17 if kind == "KU" else -15))
    if 120 <= bar < 128:
        for s in range(16):
            if s % 4:
                add(PERC, CHH, T(bar, s * 0.25), db(-25 if s % 2 else -22))

for bar, g in [(8, -12), (16, -10), (24, -12), (32, -7), (40, -11), (48, -9), (56, -11), (64, -8),
               (72, -12), (80, -10), (88, -12), (96, -7), (104, -11), (112, -8), (120, -10), (128, -10), (132, -6)]:
    add(PERC, CR, T(bar), db(g))
for bar in [8, 16, 32, 64, 80, 96, 112, 128]:
    rc = reverse_fx(crash(BAR * (1 if bar not in (32, 96) else 0.75), 0.6))
    add(FX, rc, T(bar) - len(rc) / SR, db(-13))
for bar, g in [(32, -3), (64, -4), (96, -3), (112, -7), (132, -2)]:
    add(FX, impact(), T(bar), db(g))
add(FX, downlifter(2 * BAR), T(64), db(-4))
add(FX, downlifter(BAR), T(128), db(-10))
add(FX, downlifter(3 * BAR, g0=-6), T(132), db(-2))

add(FX, noise_riser(T(8) - T(4), g0=-36, g1=-14), T(4))
add(FX, noise_riser(T(16) - T(12), g0=-36, g1=-12), T(12))
add(FX, fade(noise_riser(T(32) - T(24), g0=-34, g1=-6), 0, 0.02), T(24))
add(FX, fade(saw_riser(T(31, 2.5) - T(28), 53, 77, g0=-34, g1=-12), 0, 0.02), T(28))
add(FX, noise_riser(T(80) - T(72), g0=-36, g1=-14), T(72))
add(FX, fade(noise_riser(T(96) - T(88), g0=-34, g1=-6), 0, 0.02), T(88))
add(FX, fade(saw_riser(T(95, 2) - T(92), 53, 77, g0=-32, g1=-11), 0, 0.02), T(92))
add(FX, noise_riser(T(112) - T(110), g0=-34, g1=-14), T(110))
add(FX, noise_riser(T(128) - T(124), g0=-36, g1=-16), T(124))


def snare_roll(plan, stop):
    events = []
    for bar, step in plan:
        b = 0.0
        while b < 4 - 1e-9:
            t = T(bar, b)
            if t < stop - 1e-6:
                events.append(t)
            b += step
    n = len(events)
    for i, t in enumerate(events):
        p = i / max(1, n - 1)
        s = snare(body_hz=180 * 2 ** (p * 9 / 12))
        s = svf(s, 150 + 900 * p, "hp", poles=2)
        add(PERC, s, t, db(-26 + 18 * p))


snare_roll([(24, 1), (25, 1), (26, 0.5), (27, 0.5), (28, 0.25), (29, 0.25), (30, 0.125), (31, 0.125)], T(31, 2.5))
snare_roll([(88, 1), (89, 1), (90, 0.5), (91, 0.5), (92, 0.25), (93, 0.25), (94, 0.125), (95, 0.125)], T(95, 2))
snare_roll([(126, 0.5), (127, 0.25)], T(128))


# ----------------------------------------------------------------------------- power-chord pad (break + build 2)
def supersaw_chord(midis, length, voices=5, detune=0.14):
    n = int(length * SR)
    t = np.arange(n) / SR
    out = zeros(n)
    for m in midis:
        f = 440 * 2 ** ((m - 69) / 12)
        for v in range(voices):
            d = (v - (voices - 1) / 2) / ((voices - 1) / 2) * detune
            ph = (t * f * 2 ** (d / 12) + RNG.uniform()) % 1.0
            sgl = 2 * ph - 1
            pan = v / (voices - 1)
            out[:, 0] += sgl * (1 - 0.6 * pan)
            out[:, 1] += sgl * (0.4 + 0.6 * pan)
    return out / (len(midis) * voices)


PAD = zeros(N)
for bar in range(64, 96):
    for h in range(2):
        rt = root_at(bar, 2 * h)
        m = 48 + NAMES.index(rt)
        if m > 54:
            m -= 12
        add(PAD, fade(supersaw_chord([m, m + 7, m + 12, m + 19], 2 * BEAT), 0.01, 0.02), T(bar, 2 * h))
pad_env = Auto(N, 0.0)
pad_env.set(T(64), T(72), 0.0, 1.0, "lin")
pad_env.set(T(72), T(95, 2), 1.0)
pad_env.set(T(95, 2), T(96), 1.0, 0.001)
PAD = svf(svf(PAD, 220, "hp", poles=2), 2600, "lp", q=0.8) * pad_env.v[:, None]
PAD = pbproc(PAD, pb.Pedalboard([pb.Chorus(rate_hz=0.3, depth=0.3, centre_delay_ms=8, mix=0.5)]))
PAD = PAD / (np.abs(PAD).max() + 1e-9) * db(-15)
add(REV_SEND, PAD, 0, 0.3)

# ----------------------------------------------------------------------------- automation
mus_hp = Auto(N, 30.0)
mus_lp = Auto(N, 20000.0)
mus_gain = Auto(N, 1.0)
mus_hp.set(T(8), T(16), 120)
mus_hp.set(T(16), T(26), 260)
mus_hp.set(T(26), T(31, 2.5), 260, 1400, "ease")
mus_hp.set(T(31, 2.5), T(32), 1400)
mus_hp.set(T(32), T(64), 190)
mus_hp.set(T(64), T(72), 30)
mus_hp.set(T(72), T(80), 120)
mus_hp.set(T(80), T(90), 170)
mus_hp.set(T(90), T(95, 2), 170, 1500, "ease")
mus_hp.set(T(95, 2), T(96), 1500)
mus_hp.set(T(96), T(130), 190)
mus_hp.set(T(130), T(133), 190, 600)
mus_lp.set(0, T(8), 350, 4000, "ease")
mus_lp.set(T(8), T(16), 2500, 17000, "ease")
mus_lp.set(T(64), T(66), 20000, 6000, "exp")
mus_lp.set(T(66), T(72), 6000)
mus_lp.set(T(72), T(80), 6000, 20000, "ease")
mus_lp.set(T(129), T(132), 16000, 900, "exp")
mus_gain.set(0, T(16), 0.9)
mus_gain.set(T(16), T(31, 2.5), 0.7)
mus_gain.set(T(31, 2.5), T(32), 0.0)
mus_gain.set(T(32), T(64), 0.95)
mus_gain.set(T(64), T(80), 1.0)
mus_gain.set(T(80), T(95, 2), 0.9)
mus_gain.set(T(95, 2), T(96), 0.0)
mus_gain.set(T(96), T(112), 1.0)
mus_gain.set(T(112), T(133), 0.95)

mus_gain.v = smooth(mus_gain.v)
MUS = svf(MUS, mus_hp.v, "hp", poles=2)
MUS = svf(MUS, mus_lp.v, "lp", q=0.9, poles=4)
MUS2 = svf(MUS2, 190, "hp", poles=2) * 0.8
MUS = MUS + MUS2
drop_mask = Auto(N, 0.0)
for a, b in [(32, 64), (96, 128)]:
    drop_mask.set(T(a), T(b), 1.0)
driven = pbproc(MUS, pb.Pedalboard([pb.Distortion(drive_db=9), pb.Gain(-7)]))
phased = pbproc(MUS, pb.Pedalboard([pb.Phaser(rate_hz=0.35, depth=0.6, centre_frequency_hz=1300, feedback=0.3, mix=0.5)]))
ph_mask = Auto(N, 0.0)
ph_mask.set(T(120), T(128), 1.0)
MUS = MUS * (1 - 0.4 * drop_mask.v[:, None]) + driven * 0.4 * drop_mask.v[:, None]
MUS = MUS * (1 - ph_mask.v[:, None]) + phased * ph_mask.v[:, None]
br = Auto(N, 0.0)
br.set(T(64), T(80), 1.0)
br.set(0, T(8), 0.7)
wide = pbproc(MUS, pb.Pedalboard([pb.Chorus(rate_hz=0.4, depth=0.25, centre_delay_ms=9, feedback=0.0, mix=0.4)]))
MUS = MUS * (1 - br.v[:, None]) + wide * br.v[:, None]
add(REV_SEND, MUS * (0.08 + 0.3 * br.v[:, None]), 0)
MUS *= mus_gain.v[:, None]

# tape stop into the break (kicks + music + perc), final tape stop on the music
for bus in ("MUS", "KICK", "PERC"):
    globals()[bus] = tape_stop(globals()[bus], T(63, 2), T(64), 1.6)
MUS = tape_stop(MUS, T(131, 1), T(132), 1.8)
VOX = tape_stop(VOX, T(131, 1), T(132), 1.8)
_end = Auto(N, 1.0)
_end.set(T(131, 3.4), T(132), 1.0, 0.0, "lin")
_end.hold(T(132), 0.0)
MUS *= _end.v[:, None]
VOX *= _end.v[:, None]

tease_lp = Auto(N, 160.0)
tease_lp.set(T(8), T(16), 160, 1400, "ease")
tease_lp.set(T(72), T(80), 160, 1600, "ease")
KICK_TEASE = svf(KICK_TEASE, tease_lp.v, "lp", poles=4) * 0.45
k_lp = Auto(N, 20000.0)
k_lp.set(T(28), T(31, 2.5), 250, 12000, "ease")
k_lp.set(T(92), T(95, 2), 250, 12000, "ease")
k_lp.set(T(128), T(131), 12000, 300, "exp")
KICK = svf(KICK, k_lp.v, "lp", poles=2)

# sidechain
sc_music = sidechain(N, [(t, d) for t, d in kick_hits if t >= T(8)], depth=0.62, tau=0.085)
sc_vox = sidechain(N, kick_hits, depth=0.16, tau=0.06)
sc_fx = sidechain(N, kick_hits, depth=0.45, tau=0.08)
MUS *= sc_music[:, None]
BASS *= sc_music[:, None]
PAD *= sc_music[:, None]
CHOP *= sc_vox[:, None]

vchain = pb.Pedalboard([
    pb.HighpassFilter(110),
    pb.Compressor(threshold_db=-20, ratio=3.0, attack_ms=4, release_ms=90),
    pb.PeakFilter(cutoff_frequency_hz=3200, gain_db=2.5, q=0.8),
    pb.HighShelfFilter(cutoff_frequency_hz=9000, gain_db=2.0),
    pb.Distortion(drive_db=2),
    pb.Gain(1.5),
])
VOX_DRY = VOX * vox_lane.v[:, None]
VOX = pbproc(VOX_DRY, vchain) * sc_vox[:, None]
vox_gain = Auto(N, 1.0)
vox_gain.set(T(64), T(80), 0.95)
vox_gain.set(T(96), T(112), db(1.0))
VOX *= vox_gain.v[:, None]

# delay throws on the ends of phrases before the big moments
for tb in [31.0, 63.0, 95.0, 127.0]:
    a, b = int(T(tb) * SR), int(T(tb + 0.5) * SR)
    w = np.linspace(0, 1, b - a)[:, None] ** 0.5
    DLY_SEND[a:b] += VOX_DRY[a:b] * 0.7 * w
    REV_SEND[a:b] += VOX_DRY[a:b] * 0.4 * w


def _dly(t):
    return pb.Pedalboard([pb.HighpassFilter(350), pb.LowpassFilter(7000),
                          pb.Delay(delay_seconds=t, feedback=0.42, mix=1.0)])


DLY = zeros(N)
DLY[:, 0] = pbproc(DLY_SEND, _dly(0.75 * BEAT))[:, 0]
DLY[:, 1] = pbproc(DLY_SEND, _dly(0.50 * BEAT))[:, 1]
rv = pb.Pedalboard([pb.HighpassFilter(280), pb.Reverb(room_size=0.88, damping=0.45, wet_level=1.0, dry_level=0.0, width=1.0),
                    pb.LowpassFilter(9000)])
REV = pbproc(REV_SEND + 0.25 * DLY, rv)
REV *= sc_fx[:, None] * 0.5 + 0.5
DLY *= sc_fx[:, None]

KICK = pbproc(KICK, pb.Pedalboard([pb.HighpassFilter(28), pb.Distortion(drive_db=3), pb.Gain(-3)]))
kick_lane = Auto(N, 1.0)
for a, b in [(32, 64), (96, 128)]:
    kick_lane.set(T(a), T(b), db(1.0))       # the drops hit a touch harder than the vocal parts
KICK *= smooth(kick_lane.v, 5.0)[:, None]
KICK += pbproc(KICK_TEASE, pb.Pedalboard([pb.HighpassFilter(28)]))
FX *= sc_fx[:, None] * 0.4 + 0.6
PERC = svf(PERC, 300, "hp", poles=2)

# ----------------------------------------------------------------------------- mix
mix = (KICK * db(-2.5)
       + MUS * db(-1.0)
       + PAD * db(0.0)
       + BASS * db(-2.0)
       + VOX * db(2.0)
       + CHOP * db(1.0)
       + DLY * db(-7)
       + REV * db(-5)
       + PERC * db(0)
       + FX * db(-1))

np.save(f"work/mix_{TAG}.npy", mix.astype(np.float32))
stems_out = dict(kick=KICK * db(-2.5), music=MUS * db(-1) + BASS * db(-2) + PAD, vocals=VOX * db(2.0) + CHOP * db(1.0),
                 fx=PERC + FX * db(-1) + DLY * db(-7) + REV * db(-5))
for k, v in stems_out.items():
    sf.write(f"work/bus_{TAG}_{k}.wav", v.astype(np.float32), SR, subtype="FLOAT")
json.dump({"bpm": BPM, "bar_s": BAR, "sections": [[s[0], s[1], s[2]] for s in SECTIONS],
           "kick_hits": [round(t, 4) for t, d in kick_hits if d >= 1.0]}, open(f"work/arrangement_{TAG}.json", "w"))
print("rendered premaster", mix.shape, "peak", np.abs(mix).max())
