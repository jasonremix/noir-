"""Geister (ZAEVEN Remix) - Emotional Uptempo - full render.

Usage: python3 render.py [BPM]   (needs work/w{BPM}_*.wav from warp.py)

The original is in 6/8 (pulse 149 BPM). warp.py puts every dotted quarter (three pulses) onto one 4/4 remix
bar in a 3-3-2 rhythm, so one original bar = two remix bars (2 x 1.2 s at 200 BPM) and the voice keeps its
own pace. Chords per remix bar in the chorus: D#m A#m B C# (Eb minor: i v VI VII).

Arrangement (remix bars):
   0-7    intro      chorus chords (music stem) opening from a low-pass, soft pad, far "Jetzt tanz ich mit Geistern"
   8-15   verse 1a   voice + piano + pad, no kick: the voice alone carries it
  16-23   verse 1b   uptempo kick enters (filter opens), offbeat hats
  24-29   pre 1      "Ich wunsch mir diese Zeit wieder": kick roll, snare roll, risers, high-pass sweep
  30-31   stop 1     "Jetzt tanze ich mit ..." almost a cappella, pad swell, reverse reverb into the drop
  32-47   CHORUS 1   vocal drop: horns kick on the roots, supersaw chords, voice on top
  48-63   LEAD DROP  supersaw lead plays the "Geistern" melody, chops, peep accents, screeches, zaag kick 56-63
  64-79   break      verse 2, no kick: piano, strings pad, bass, the voice in a big room
  80-85   pre 2      build 2: kick roll, snare roll, risers
  86-87   stop 2     "Jetzt tanz ich mit ..." a cappella, gap
  88-119  FINAL      chorus 2 (twice as long): horns kick, full supersaw, lead doubling, 1/16 hats from 104
 120-123  outro      chorus chords closing down, hook echo, tape stop
 124      end        last horns kick with its full tail, impact, "mit Geistern" in the reverb

The voice is the lead instrument everywhere: it is compressed, de-essed and brightened, and the music, the
saws and even the kick are carved in the 1-5 kHz band whenever it sings (vocal-keyed dynamic EQ).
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
LEAD = 1.0                          # warp.py: original bar 0 starts at LEAD in the warped stems


def T(bar, beat=0.0):
    """Remix timeline position (s)."""
    return bar * BAR + beat * BEAT


def W(k):
    """Position of original bar k (float, 6/8 bars) inside the warped stems (s)."""
    return LEAD + 2.0 * k * BAR


END_BAR = 124
N = int((T(END_BAR) + 8.0) * SR)
stems = {n: to_stereo(sf.read(f"work/w{TAG}_{n}.wav")[0]) for n in ["vocals", "other", "bass"]}

# ----------------------------------------------------------------------------- arrangement
# (name, remix bar from, remix bar to, original bar at "from")
SECTIONS = [
    ("intro", 0, 8, 12),
    ("verse1a", 8, 16, 0),
    ("verse1b", 16, 24, 4),
    ("pre1", 24, 30, 8),
    ("stop1", 30, 32, 11),
    ("chorus1", 32, 48, 12),
    ("leaddrop", 48, 64, 12),
    ("break", 64, 80, 20),
    ("pre2", 80, 86, 28),
    ("stop2", 86, 88, 31),
    ("final", 88, 120, 32),
    ("outro", 120, 124, 12),
    ("end", 124, 132, 14),
]


def section_of(bar):
    for s in SECTIONS:
        if s[1] <= bar < s[2]:
            return s
    return SECTIONS[-1]


def orig_bar(bar, beat=0.0):
    pos = bar + beat / 4.0
    s = section_of(int(np.floor(pos + 1e-9)))
    return s[3] + (pos - s[1]) / 2.0


# ----------------------------------------------------------------------------- harmony
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
VERSE = ["D#m D#m", "A#m A#m", "D#m D#m", "A#m G#m", "D#m D#m", "A#m A#m", "D#m D#m", "A#m G#m"]
PRE = ["D#m A#m", "B C#", "D#m A#m", "C# C#"]
CHO = ["D#m A#m", "B C#"]
CH = {}
for i, c in enumerate(VERSE):
    CH[i] = CH[20 + i] = c
for i, c in enumerate(PRE):
    CH[8 + i] = CH[28 + i] = c
for i in range(8):
    CH[12 + i] = CHO[i % 2]
for i in range(16):
    CH[32 + i] = CHO[i % 2]
CH[48] = "D#m D#m"


def chord_at(bar, beat=0.0):
    k = orig_bar(bar, beat)
    kb = int(np.floor(k + 1e-6))
    h = min(1, int((k - kb) * 2 + 1e-6))
    return CH.get(kb, "D#m D#m").split()[h]


def root_at(bar, beat=0.0):
    return chord_at(bar, beat).rstrip("m")


def kick_midi(name):
    return 28 + ((NAMES.index(name) - 4) % 12)          # E1 .. D#2 window: G#1 A#1 B1 C#2 D#2


VOICING = {"D#m": [58, 63, 66, 70], "A#m": [58, 61, 65, 70], "B": [59, 63, 66, 71],
           "C#": [56, 61, 65, 68], "G#m": [56, 59, 63, 68]}
ROOT3 = {"D#": 51, "A#": 46, "B": 47, "C#": 49, "G#": 44}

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


USED = ["D#", "A#", "B", "C#", "G#"]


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
    KU[k] = KU[k] * db(-4.0)              # verse/build kick lighter than the drops
for k in PP:
    PP[k] = PP[k] * db(-1.0)
# feedback whistle: native F#6 = minor third of D#m / fifth of B; one semitone down (F6) over A#m / C#
SCR = {0: fade(fb_raw[:int(2 * BEAT * SR)], 0.0004, 0.08), -1: fade(resample_pitch(fb_raw, -1.0)[:int(2 * BEAT * SR)], 0.0004, 0.08)}
for k in SCR:
    SCR[k] = SCR[k] / np.abs(SCR[k]).max()
FINAL_KICK = fade(KH["D#"][:int(1.6 * SR)], 0, 0.5)

# ----------------------------------------------------------------------------- buses
KICK = zeros(N)
KICK_TEASE = zeros(N)
MUS = zeros(N)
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
for b in range(4, 8):
    KICK_PLAN[b] = ("KU", [0, 1, 2, 3], "tease")
for b in range(16, 26):
    KICK_PLAN[b] = ("KU", kick_pattern(b), None)
KICK_PLAN[26] = ("KU", [0, 1, 2, 3], "build")
KICK_PLAN[27] = ("KU", [i * 0.5 for i in range(8)], "build")
KICK_PLAN[28] = ("KU", [i * 0.5 for i in range(8)], "build")
KICK_PLAN[29] = ("KU", [i * 0.25 for i in range(16)], "build")
for b in range(32, 64):
    KICK_PLAN[b] = ("KH" if b < 56 else "ZG", kick_pattern(b), None)
KICK_PLAN[47] = ("KH", [0, 1, 2], None)                                   # stutter into the lead drop
for b in range(76, 80):
    KICK_PLAN[b] = ("KU", [0, 1, 2, 3], "tease")
for b in range(80, 83):
    KICK_PLAN[b] = ("KU", [0, 1, 2, 3], "build")
KICK_PLAN[83] = ("KU", [i * 0.5 for i in range(8)], "build")
KICK_PLAN[84] = ("KU", [i * 0.5 for i in range(8)], "build")
KICK_PLAN[85] = ("KU", [i * 0.25 for i in range(16)], "build")
for b in range(88, 120):
    KICK_PLAN[b] = ("KH", kick_pattern(b), None)
KICK_PLAN[119] = ("KH", [0, 1, 2, 2.5, 3, 3.5], None)
for b in range(120, 123):
    KICK_PLAN[b] = ("KU", [0, 1, 2, 3], None)
KICK_PLAN[123] = ("KU", [0, 1], None)

# screeches only where the voice rests: the lead drop and the very end of the final chorus
SCREECH_BARS = {51, 55, 59, 63}
PEEP_BARS = {b for b in range(48, 64) if b % 4 == 2} | {b for b in range(104, 120) if b % 8 == 6}


def bank_of(kind):
    return {"KU": KU, "KH": KH, "ZG": ZG, "PP": PP}[kind]


for bar, (kind, beats, tag) in sorted(KICK_PLAN.items()):
    if bar in SCREECH_BARS:
        beats = [b for b in beats if b < 2]
        ch = chord_at(bar, 2)
        add(FX, SCR[0 if ch in ("D#m", "B") else -1], T(bar, 2), db(-4))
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
        kick_hits.append((t, 1.0 if tag != "tease" else 0.35))

add(KICK, FINAL_KICK, T(124), 1.0)
kick_hits.append((T(124), 1.0))


# ----------------------------------------------------------------------------- music + vocals
def seg(stem, k_from, k_to):
    return stems[stem][int(round(W(k_from) * SR)):int(round(W(k_to) * SR))]


def place(dst, stem, k_from, k_to, at, gain=1.0, fin=0.01, fout=0.02):
    add(dst, fade(seg(stem, k_from, k_to), fin, fout), at, gain)


# music: intro = chorus chords; verse 1 .. chorus 1 contiguous; lead drop = chorus 1 again;
# break .. final chorus contiguous; outro = first chorus bar pair again
place(MUS, "other", 12, 16, T(0), 1.0, 0.004, 0.02)
place(MUS, "other", -0.1, 20, T(8) - 0.2 * BAR, 1.0, 0.05, 0.01)
place(MUS, "other", 12, 20, T(48), 1.0, 0.004, 0.01)
place(MUS, "other", 20, 48, T(64), 1.0, 0.004, 0.01)
place(MUS, "other", 12, 14, T(120), 1.0, 0.004, 0.5)
# bass stem only where no kick plays
place(BASS, "bass", 14, 16, T(4), 0.8, 0.3, 0.02)
place(BASS, "bass", 24, 28, T(72), 1.0, 0.2, 0.25)

# vocals: verse 1 -> chorus 1 and verse 2 -> final chorus, each one contiguous take
place(VOX, "vocals", -0.1, 20.05, T(8) - 0.2 * BAR, 1.0, 0.02, 0.15)
place(VOX, "vocals", 20, 48.3, T(64), 1.0, 0.02, 0.4)


def smooth(v, ms=3.0):
    k = max(1, int(ms * 1e-3 * SR))
    return np.convolve(v, np.ones(k) / k, "same")


vox_lane = Auto(N, 1.0)
vox_lane.set(T(87, 3.6), T(88) - 0.03, 0.0)          # a breath of silence before "Geistern" of the final chorus
vox_lane.v = smooth(vox_lane.v, 8.0)


# ----------------------------------------------------------------------------- vocal chops
def chop(k_from, k_to, fin=0.006, fout=0.04):
    return fade(seg("vocals", k_from, k_to), fin, fout)


LINE = chop(11.0, 13.0)             # "Jetzt tanze ich mit Geistern" (chorus 1 pickup + hook)
GEIST = chop(12.0, 12.95)           # "Geistern" (F#4 -> F4, two remix bars)
MITG = chop(13.0, 13.95)            # "mit Geistern"
SYL = chop(12.0, 12.06)             # "Gei-"


def chop_at(x, t, kind="dry", gain=1.0, dly=0.3, rev=0.25):
    if kind == "radio":
        x = svf(svf(x, 500, "hp"), 3800, "lp") * 1.4
    if kind == "far":
        x = svf(svf(x, 300, "hp"), 4500, "lp")
    if kind == "crush":
        x = pbproc(x, pb.Pedalboard([pb.Bitcrush(bit_depth=8), pb.Distortion(drive_db=6)])) * 0.6
    add(CHOP, x, t, gain)
    add(DLY_SEND, x, t, dly * gain)
    add(REV_SEND, x, t, rev * gain)


def stutter(bar, beat_from, beat_to, step_beats, semis_from=0, semis_to=4, gain=0.9):
    beats = np.arange(beat_from, beat_to, step_beats)
    for i, b in enumerate(beats):
        st = semis_from + (semis_to - semis_from) * i / max(1, len(beats) - 1)
        piece = resample_pitch(SYL, st)[:int(step_beats * BEAT * SR * 0.9)]
        add(CHOP, fade(piece, 0.002, 0.012), T(bar, b), gain)


chop_at(LINE, T(2), "far", 0.55, 0.45, 1.0)                # intro: the hook from far away
chop_at(MITG, T(6), "radio", 0.45, 0.6, 0.6)
add(FX, reverse_reverb(GEIST[:int(0.6 * SR)], tail=1.8), T(32) - 1.8 - 0.6, 0.30)
stutter(47, 3, 4, 0.125, 0, 3, 0.5)
chop_at(GEIST, T(52), "radio", 0.65, 0.4, 0.3)             # lead drop: the hook answers the lead
chop_at(MITG, T(58), "crush", 0.55, 0.3, 0.2)
chop_at(GEIST, T(60), "dry", 0.6, 0.45, 0.35)
stutter(63, 2, 3.5, 0.25, 0, 5, 0.5)
add(FX, reverse_reverb(GEIST[:int(0.6 * SR)], tail=1.8), T(88) - 1.8 - 0.6, 0.38)
chop_at(MITG, T(121), "dry", 0.6, 0.7, 0.6)                 # outro echo
chop_at(GEIST, T(124), "dry", 0.75, 0.6, 0.9)

# ----------------------------------------------------------------------------- percussion
OH, CHH, CR, SN = open_hat(), closed_hat(), crash(), snare()
for bar, (kind, beats, tag) in KICK_PLAN.items():
    if tag is not None:
        continue
    for b in range(4):
        add(PERC, OH, T(bar, b + 0.5), db(-18 if kind == "KU" else -16))
    if 104 <= bar < 120 or 56 <= bar < 64:
        for s in range(16):
            if s % 4:
                add(PERC, CHH, T(bar, s * 0.25), db(-26 if s % 2 else -23))

for bar, g in [(8, -14), (16, -11), (32, -7), (40, -11), (48, -7), (56, -9), (64, -8), (72, -14),
               (88, -6), (96, -11), (104, -8), (112, -11), (120, -10), (124, -6)]:
    add(PERC, CR, T(bar), db(g))
for bar in [8, 16, 32, 48, 64, 88, 124]:
    rc = reverse_fx(crash(BAR * (1 if bar not in (32, 88) else 0.75), 0.6))
    add(FX, rc, T(bar) - len(rc) / SR, db(-14))
for bar, g in [(32, -3), (48, -5), (64, -4), (88, -2), (124, -2)]:
    add(FX, impact(), T(bar), db(g))
add(FX, downlifter(2 * BAR), T(64), db(-5))
add(FX, downlifter(BAR), T(123), db(-10))
add(FX, downlifter(3 * BAR, g0=-6), T(124), db(-3))

add(FX, noise_riser(T(8) - T(4), g0=-38, g1=-16), T(4))
add(FX, noise_riser(T(16) - T(14), g0=-38, g1=-18), T(14))
add(FX, fade(noise_riser(T(32) - T(24), g0=-36, g1=-13), 0, 0.02), T(24))
add(FX, fade(saw_riser(T(31, 3) - T(27), 51, 75, g0=-38, g1=-18), 0, 0.03), T(27))
add(FX, noise_riser(T(80) - T(74), g0=-38, g1=-16), T(74))
add(FX, fade(noise_riser(T(88) - T(80), g0=-36, g1=-12), 0, 0.02), T(80))
add(FX, fade(saw_riser(T(87, 3.5) - T(83), 51, 75, g0=-36, g1=-16), 0, 0.02), T(83))
add(FX, noise_riser(T(104) - T(102), g0=-36, g1=-16), T(102))
add(FX, noise_riser(T(48) - T(46), g0=-36, g1=-14), T(46))


def snare_roll(plan, stop, g0=-28, g1=-10):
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
        add(PERC, s, t, db(g0 + (g1 - g0) * p))


snare_roll([(24, 1), (25, 1), (26, 0.5), (27, 0.5), (28, 0.25), (29, 0.125)], T(30))
snare_roll([(30, 0.5), (31, 0.25)], T(31, 3.5), -32, -20)            # quiet under the a cappella line
snare_roll([(80, 1), (81, 0.5), (82, 0.5), (83, 0.25), (84, 0.25), (85, 0.125)], T(86))
snare_roll([(86, 0.25), (87, 0.125)], T(87, 3.5), -30, -17)
snare_roll([(46, 0.5), (47, 0.25)], T(47, 3), -26, -14)


# ----------------------------------------------------------------------------- synths
def supersaw(freq, n, voices=7, detune=0.16, seed=0):
    """Supersaw from a per-sample frequency curve (Hz); stereo spread."""
    rng = np.random.default_rng(seed)
    out = zeros(n)
    for v in range(voices):
        d = (v - (voices - 1) / 2) / ((voices - 1) / 2) * detune
        ph = (np.cumsum(freq * 2 ** (d / 12) / SR) + rng.uniform()) % 1.0
        s = 2 * ph - 1
        pan = v / (voices - 1)
        out[:, 0] += s * (1 - 0.7 * pan)
        out[:, 1] += s * (0.3 + 0.7 * pan)
    return out / voices


def chord_layer(bars, attack=0.01, release=0.05, voices=7, detune=0.16, octave=0, root=False):
    """One sustained supersaw chord per remix bar (chord of the source material at that bar)."""
    out = zeros(N)
    for bar in bars:
        ch = chord_at(bar)
        notes = [m + 12 * octave for m in VOICING[ch]]
        if root:
            notes = [ROOT3[ch.rstrip("m")]] + notes
        n = int(BAR * SR)
        x = zeros(n)
        for j, m in enumerate(notes):
            x += supersaw(np.full(n, 440 * 2 ** ((m - 69) / 12)), n, voices, detune, seed=bar * 7 + j)
        x = fade(x / len(notes), attack, release)
        add(out, x, T(bar))
    return out


# soft pad (intro, verse 1a, break, stops): slow, dark, wide
PAD = chord_layer(list(range(0, 16)) + list(range(28, 32)) + list(range(64, 88)), attack=0.25, release=0.3,
                  voices=5, detune=0.12, root=True)
pad_env = Auto(N, 0.0)
pad_env.set(0, T(8), 0.3, 1.0, "lin")
pad_env.set(T(8), T(16), 1.0, 0.5, "lin")
pad_env.set(T(28), T(32), 0.2, 1.0, "lin")
pad_env.set(T(64), T(80), 0.6, 1.0, "lin")
pad_env.set(T(80), T(88), 1.0, 0.0, "lin")
PAD = svf(svf(PAD, 180, "hp", poles=2), 1800, "lp", q=0.7) * smooth(pad_env.v, 20)[:, None]
PAD = pbproc(PAD, pb.Pedalboard([pb.Chorus(rate_hz=0.25, depth=0.35, centre_delay_ms=9, mix=0.5)]))
PAD = PAD / (np.abs(PAD).max() + 1e-9) * db(-14)

# strings: saw with vibrato, an octave up, break only (the emotional bed under verse 2)
def strings(bars):
    out = zeros(N)
    for bar in bars:
        ch = chord_at(bar)
        n = int(BAR * SR)
        t = np.arange(n) / SR
        x = zeros(n)
        for j, m in enumerate(VOICING[ch][1:]):
            f = 440 * 2 ** ((m + 12 - 69) / 12) * (1 + 0.004 * np.sin(2 * np.pi * 5.2 * t + j))
            x += supersaw(f, n, 3, 0.08, seed=500 + bar * 5 + j)
        add(out, fade(x, 0.3, 0.3), T(bar))
    return out


STR = strings(range(64, 86))
str_env = Auto(N, 0.0)
str_env.set(T(64), T(72), 0.0, 0.8, "lin")
str_env.set(T(72), T(86), 0.8, 1.0, "lin")
STR = svf(svf(STR, 400, "hp", poles=2), 4500, "lp", q=0.7) * smooth(str_env.v, 20)[:, None]
STR = STR / (np.abs(STR).max() + 1e-9) * db(-19)

# euphoric supersaw chords for the drops (sidechained hard by the kick)
SAW = chord_layer(list(range(32, 64)) + list(range(88, 124)), attack=0.004, release=0.02, voices=7, detune=0.18)
SAW = SAW + 0.5 * chord_layer(list(range(48, 64)) + list(range(104, 120)), attack=0.004, release=0.02,
                              voices=5, detune=0.22, octave=1)
saw_lp = Auto(N, 9000.0)
saw_lp.set(T(32), T(48), 5000)                 # under the voice: darker
saw_lp.set(T(48), T(64), 11000)
saw_lp.set(T(88), T(104), 5500)
saw_lp.set(T(104), T(120), 8000)
saw_lp.set(T(120), T(124), 8000, 600, "exp")
SAW = svf(svf(SAW, 200, "hp", poles=2), saw_lp.v, "lp", q=0.8, poles=2)
SAW = pbproc(SAW, pb.Pedalboard([pb.Distortion(drive_db=4), pb.Chorus(rate_hz=0.6, depth=0.2, mix=0.3)]))
SAW = SAW / (np.abs(SAW).max() + 1e-9) * db(-12)
saw_gain = Auto(N, 0.0)
saw_gain.set(T(32), T(48), db(-4))
saw_gain.set(T(48), T(63, 2), 1.0)
saw_gain.set(T(88), T(104), db(-3))
saw_gain.set(T(104), T(120), db(-1))
saw_gain.set(T(120), T(124), db(-3))
SAW *= smooth(saw_gain.v, 5)[:, None]

# lead: the "Geistern" melody (from the voice, pyin, cleaned to the Eb-minor scale), 4-bar cycle on D#m
MELODY = [(0, 0, 2, 65), (0, 2, 10, 66), (0, 12, 4, 65),
          (1, 0, 14, 65), (1, 14, 2, 58),
          (2, 0, 8, 59), (2, 8, 8, 61),
          (3, 0, 2, 63), (3, 2, 2, 61), (3, 4, 2, 59), (3, 6, 2, 58), (3, 8, 8, 59)]


def lead_line(start_bars, glide=0.035):
    S16 = BEAT / 4
    out = zeros(N)
    for sb in start_bars:
        n = int(4 * BAR * SR)
        midi = np.full(n, np.nan)
        amp = np.zeros(n)
        for bar, st, ln, m in MELODY:
            a = int((bar * BAR + st * S16) * SR)
            e = int((bar * BAR + (st + ln) * S16) * SR)
            midi[a:e] = m
            L = e - a
            env = np.ones(L)
            atk, rel = int(0.006 * SR), min(int(0.05 * SR), L // 3)
            env[:atk] = np.linspace(0, 1, atk)
            env[L - rel:] = np.linspace(1, 0.0, rel)
            amp[a:e] = np.maximum(amp[a:e], env)
        idx = np.arange(n)
        ok = ~np.isnan(midi)
        midi = np.interp(idx, idx[ok], midi[ok])
        k = int(glide * SR)
        midi = np.convolve(np.pad(midi, (k, k), mode="edge"), np.ones(k) / k, "same")[k:-k]   # portamento
        f = 440 * 2 ** ((midi - 69) / 12)
        x = supersaw(f, n, 7, 0.14, seed=sb) + 0.45 * supersaw(2 * f, n, 5, 0.12, seed=sb + 1)
        add(out, x * amp[:, None], T(sb))
    return out


LEADS = lead_line([48, 52, 56, 60]) + 0.4 * lead_line([104, 108, 112, 116])
LEADS = svf(svf(LEADS, 250, "hp", poles=2), 7500, "lp", q=0.9, poles=2)
LEADS = pbproc(LEADS, pb.Pedalboard([pb.Distortion(drive_db=6), pb.Gain(-6)]))
LEADS = LEADS / (np.abs(LEADS).max() + 1e-9) * db(-10)
add(DLY_SEND, LEADS, 0, 0.25)
add(REV_SEND, LEADS, 0, 0.25)

# ----------------------------------------------------------------------------- music automation
mus_hp = Auto(N, 30.0)
mus_lp = Auto(N, 20000.0)
mus_gain = Auto(N, 1.0)
mus_lp.set(0, T(8), 300, 5000, "ease")
mus_lp.set(T(8) - 0.3, T(8), 5000, 20000)
mus_hp.set(T(16), T(24), 140)
mus_hp.set(T(24), T(30), 140, 1200, "ease")
mus_hp.set(T(30), T(32), 1200)
mus_hp.set(T(32), T(64), 180)
mus_hp.set(T(64), T(80), 30)
mus_hp.set(T(76), T(80), 30, 160)
mus_hp.set(T(80), T(86), 160, 1300, "ease")
mus_hp.set(T(86), T(88), 1300)
mus_hp.set(T(88), T(124), 180)
mus_lp.set(T(64), T(66), 20000, 7000, "exp")
mus_lp.set(T(66), T(76), 7000)
mus_lp.set(T(76), T(80), 7000, 20000, "ease")
mus_lp.set(T(121), T(124), 16000, 700, "exp")
mus_gain.set(0, T(8), 0.9)
mus_gain.set(T(8), T(16), 1.0)
mus_gain.set(T(16), T(30), 0.8)
mus_gain.set(T(30), T(32), 0.0)
mus_gain.set(T(32), T(48), 0.8)
mus_gain.set(T(48), T(64), 0.9)
mus_gain.set(T(64), T(80), 1.0)
mus_gain.set(T(80), T(86), 0.85)
mus_gain.set(T(86), T(88), 0.0)
mus_gain.set(T(88), T(124), 0.8)
mus_gain.v = smooth(mus_gain.v, 4)
MUS = svf(MUS, mus_hp.v, "hp", poles=2)
MUS = svf(MUS, mus_lp.v, "lp", q=0.9, poles=4)
drop_mask = Auto(N, 0.0)
for a, b in [(32, 64), (88, 120)]:
    drop_mask.set(T(a), T(b), 1.0)
driven = pbproc(MUS, pb.Pedalboard([pb.Distortion(drive_db=8), pb.Gain(-7)]))
MUS = MUS * (1 - 0.35 * drop_mask.v[:, None]) + driven * 0.35 * drop_mask.v[:, None]
br = Auto(N, 0.0)
br.set(0, T(8), 0.8)
br.set(T(64), T(80), 1.0)
wide = pbproc(MUS, pb.Pedalboard([pb.Chorus(rate_hz=0.4, depth=0.25, centre_delay_ms=9, feedback=0.0, mix=0.4)]))
MUS = MUS * (1 - br.v[:, None]) + wide * br.v[:, None]
add(REV_SEND, MUS * (0.06 + 0.3 * br.v[:, None]), 0)
MUS *= mus_gain.v[:, None]

# tape stop into the break; final tape stop on everything tonal
for bus in ("MUS", "KICK", "PERC", "SAW", "LEADS"):
    globals()[bus] = tape_stop(globals()[bus], T(63, 2), T(64), 1.6)
for bus in ("MUS", "SAW", "VOX"):
    globals()[bus] = tape_stop(globals()[bus], T(123, 1), T(124), 1.8)
_end = Auto(N, 1.0)
_end.set(T(123, 3.4), T(124), 1.0, 0.0, "lin")
_end.hold(T(124), 0.0)
for bus in ("MUS", "SAW", "VOX"):
    globals()[bus] *= _end.v[:, None]

tease_lp = Auto(N, 160.0)
tease_lp.set(T(4), T(8), 140, 700, "ease")
tease_lp.set(T(76), T(80), 140, 900, "ease")
KICK_TEASE = svf(KICK_TEASE, tease_lp.v, "lp", poles=4) * 0.35
k_lp = Auto(N, 20000.0)
k_lp.set(T(16), T(20), 300, 20000, "ease")
k_lp.set(T(26), T(30), 600, 14000, "ease")
k_lp.set(T(80), T(86), 300, 14000, "ease")
k_lp.set(T(120), T(124), 12000, 300, "exp")
KICK = svf(KICK, k_lp.v, "lp", poles=2)

# ----------------------------------------------------------------------------- voice: chain + keyed EQ
def envelope(x, att=0.008, rel=0.18):
    """Peak-ish envelope of an (N,2) signal: fast attack, slow release (one-pole, vectorised in blocks)."""
    a = np.abs(x).max(1)
    blk = int(0.005 * SR)
    m = a[:len(a) // blk * blk].reshape(-1, blk).max(1)
    out = np.empty_like(m)
    ga, gr = np.exp(-blk / SR / att), np.exp(-blk / SR / rel)
    s = 0.0
    for i, v in enumerate(m):
        s = ga * s + (1 - ga) * v if v > s else gr * s + (1 - gr) * v
        out[i] = s
    e = np.repeat(out, blk)
    return np.pad(e, (0, len(a) - len(e)), mode="edge")


def deess(x, fc=7000, thresh_pct=80, ratio_max=0.6):
    s = svf(x, fc, "bp", q=1.0, poles=2)
    e = envelope(s, 0.002, 0.04)
    act = e[e > 1e-4]
    thr = np.percentile(act, thresh_pct) if len(act) else 1.0
    red = np.clip(1 - thr / np.maximum(e, 1e-9), 0, ratio_max)
    return x - red[:, None] * s


def duck_band(x, key, depth, fc=2400, q=0.55):
    """Peaking cut keyed by the voice: x - depth*key*bandpass(x)."""
    bp = svf(x, fc, "bp", q=q, poles=2)
    return x - (depth * key)[:, None] * bp


VOX_DRY = VOX * vox_lane.v[:, None]
VOX_DRY = deess(svf(VOX_DRY, 90, "hp", poles=2))
vchain = pb.Pedalboard([
    pb.Compressor(threshold_db=-24, ratio=3.5, attack_ms=3, release_ms=80),
    pb.PeakFilter(cutoff_frequency_hz=320, gain_db=-2.0, q=0.9),
    pb.PeakFilter(cutoff_frequency_hz=3000, gain_db=3.0, q=0.7),
    pb.HighShelfFilter(cutoff_frequency_hz=10000, gain_db=2.0),
    pb.Compressor(threshold_db=-14, ratio=2.0, attack_ms=10, release_ms=120),
    pb.Gain(4.0),
])
VOXP = pbproc(VOX_DRY, vchain)
VOXP = VOXP + 0.25 * pbproc(VOXP, pb.Pedalboard([pb.HighpassFilter(600), pb.Distortion(drive_db=12), pb.Gain(-12)]))
vox_gain = Auto(N, 1.0)
vox_gain.set(T(64), T(80), db(-0.5))
vox_gain.set(T(88), T(120), db(0.5))
VOXP *= smooth(vox_gain.v, 10)[:, None]

key = envelope(VOXP, 0.01, 0.2)
key = np.clip(key / (np.percentile(key[key > 1e-3], 90) + 1e-9), 0, 1)
vrev = Auto(N, 0.12)
for a, b in [(0, 16), (30, 32), (64, 88)]:
    vrev.set(T(a), T(b), 0.32)
REV_SEND += VOXP * smooth(vrev.v, 50)[:, None]

# delay throws on phrase ends before the big moments
for tb in [29.0, 31.5, 47.0, 85.0, 87.5, 119.0]:
    a, b = int(T(tb) * SR), int(T(tb + 0.5) * SR)
    w = np.linspace(0, 1, b - a)[:, None] ** 0.5
    DLY_SEND[a:b] += VOXP[a:b] * 0.6 * w
    REV_SEND[a:b] += VOXP[a:b] * 0.3 * w


def _dly(t):
    return pb.Pedalboard([pb.HighpassFilter(350), pb.LowpassFilter(6500),
                          pb.Delay(delay_seconds=t, feedback=0.4, mix=1.0)])


DLY = zeros(N)
DLY[:, 0] = pbproc(DLY_SEND, _dly(0.75 * BEAT))[:, 0]
DLY[:, 1] = pbproc(DLY_SEND, _dly(0.50 * BEAT))[:, 1]
REV_IN = np.vstack([zeros(int(0.03 * SR)), REV_SEND + 0.25 * DLY])[:N]       # 30 ms pre-delay
rv = pb.Pedalboard([pb.HighpassFilter(300), pb.Reverb(room_size=0.9, damping=0.45, wet_level=1.0, dry_level=0.0, width=1.0),
                    pb.LowpassFilter(8500)])
REV = pbproc(REV_IN, rv)

# sidechain from the kick
sc_music = sidechain(N, [(t, d) for t, d in kick_hits if t >= T(4)], depth=0.62, tau=0.085)
sc_saw = sidechain(N, kick_hits, depth=0.85, tau=0.09)
sc_vox = sidechain(N, kick_hits, depth=0.08, tau=0.05)
sc_fx = sidechain(N, kick_hits, depth=0.45, tau=0.08)
MUS *= sc_music[:, None]
BASS *= sc_music[:, None]
PAD *= sc_music[:, None]
STR *= sc_music[:, None] * 0.3 + 0.7
SAW *= sc_saw[:, None]
LEADS *= sc_music[:, None] * 0.5 + 0.5
CHOP *= sc_vox[:, None]
VOXP *= sc_vox[:, None]
REV *= sc_fx[:, None] * 0.5 + 0.5
DLY *= sc_fx[:, None]

# carve room for the voice: music/saw -9..-10 dB, pad/strings -4 dB, the kick -8 dB around 2.2-2.4 kHz while the voice sings
MUS = duck_band(MUS, key, 0.65)
SAW = duck_band(SAW, key, 0.7)
PAD = duck_band(PAD, key, 0.4)
STR = duck_band(STR, key, 0.4)

KICK = pbproc(KICK, pb.Pedalboard([pb.HighpassFilter(28), pb.Distortion(drive_db=3), pb.Gain(-3)]))
kick_lane = Auto(N, 1.0)
for a, b in [(48, 64)]:
    kick_lane.set(T(a), T(b), db(0.8))       # the instrumental drop hits a touch harder
KICK *= smooth(kick_lane.v, 5.0)[:, None]
KICK = duck_band(KICK, key, 0.6, fc=2200, q=0.6)
KICK += pbproc(KICK_TEASE, pb.Pedalboard([pb.HighpassFilter(28)]))
FX *= sc_fx[:, None] * 0.4 + 0.6
FX = duck_band(FX, key, 0.5)
PERC = duck_band(svf(PERC, 300, "hp", poles=2), key, 0.4, fc=2000)

# ----------------------------------------------------------------------------- mix
LEVELS = dict(kick=-2.5, mus=-2.0, pad=0.0, strings=0.0, saw=-0.5, lead=0.0, bass=-6.0, vox=6.0, chop=1.5,
              dly=-8.0, rev=-6.0, perc=0.0, fx=-1.5)
buses = dict(kick=KICK, mus=MUS, pad=PAD, strings=STR, saw=SAW, lead=LEADS, bass=BASS, vox=VOXP, chop=CHOP,
             dly=DLY, rev=REV, perc=PERC, fx=FX)
mix = sum(buses[k] * db(LEVELS[k]) for k in buses)

np.save(f"work/mix_{TAG}.npy", mix.astype(np.float32))
stems_out = dict(kick=KICK * db(LEVELS["kick"]),
                 music=sum(buses[k] * db(LEVELS[k]) for k in ("mus", "pad", "strings", "saw", "lead", "bass")),
                 vocals=VOXP * db(LEVELS["vox"]) + CHOP * db(LEVELS["chop"]),
                 fx=sum(buses[k] * db(LEVELS[k]) for k in ("dly", "rev", "perc", "fx")))
for k, v in stems_out.items():
    sf.write(f"work/bus_{TAG}_{k}.wav", v.astype(np.float32), SR, subtype="FLOAT")
json.dump({"bpm": BPM, "bar_s": BAR, "sections": [[s[0], s[1], s[2]] for s in SECTIONS],
           "kick_hits": [round(t, 4) for t, d in kick_hits if d >= 1.0]}, open(f"work/arrangement_{TAG}.json", "w"))
print("rendered premaster", mix.shape, "peak", np.abs(mix).max())
