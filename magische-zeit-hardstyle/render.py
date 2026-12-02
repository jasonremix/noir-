"""Magische Zeit (ZAEVEN Remix) - Winter Hardstyle - full render (premaster).

Usage: python3 render.py            (needs work/stem_*.wav from sep.py)

The original runs in 6/8 on a steady pulse of 157.99 BPM (grid.json). The remix puts a hardstyle kick on
every pulse, so the voice stays in its own speed and timing (no time stretch at all): one original bar =
one remix bar of six kicks (2.279 s). Claps on 2-4-6, the original's backbeat (pulse 4) lands on a clap.

Arrangement (remix bars R, six kicks each; source = original bars B):
   R0-3    intro      wind, sleigh bells, church bell; "Magische Zeit, bist du bereit?" a cappella (B0-1), music box hook
   R4-7    intro kick filtered kick opens, offbeat plucks, choir, ice riser
   R8-11   verse 1a   B2-5: voice, piano/keys of the original, music box, church bells on "kling, kling, kling" - no kick
   R12-15  verse 1b   B6-9: kick + claps + sleigh bells; R15 build: kick roll, snare roll, ice riser
   R16-23  DROP 1     B10-17: "Frohe, frohe, frohe Weihnachten" - tuned kicks, supersaw chords, glockenspiel
   R24-30  LEAD DROP  chorus chords, supersaw lead plays the "Frohe Weihnacht" melody, chops, frost screech, tape stop
   R31     a cappella "Spürst du, wenn Hände wieder Brücken bauen" (pickup into the break)
   R32-39  break      B18-25: no kick - keys, choir, strings, wind, voice in a big room
   R40-47  mid        B26-33: kick returns (filtered -> full), plucks; R47 stops for the bridge
   R48-51  bridge     B34-37: "Und dass tausend kleine Wunder ..." - pad, choir, bells, no kick
   R52-59  build      B38-45: verse 3, kick tease opening -> full -> roll, snare roll, risers; "Weihnacht ist hier" stop
   R60-67  FINAL DROP B46-53: chorus again, full saws + glockenspiel + 1/16 sleigh bells
   R68-75  CLIMAX     B54-61: "Magische Zeit, bist du bereit?" - octave saws, choir, 1/16 hats, lead echoes
   R76-79  outro      kick filter closes, music box plays the hook, wind, "Magische Zeit" echo
   R80     end        last kick with its tail, impact, church bell
"""
import json
import numpy as np
import soundfile as sf
import pedalboard as pb
from fxlib import *
from synths import (hardkick, supersaw, saw_chord, pluck_chord, bell, music_box, sleigh, church_bell, choir, wind,
                    ice_shimmer, screech, mhz)

G = json.load(open("grid.json"))
P = G["pulse_s"]                  # original pulse = remix beat
C0 = G["pulse0_s"]                # original bar 0, pulse 0
BEAT = P
BAR = 6 * P
OFF = 1.2                         # remix time of R0 (room for the first pickup and the wind fade-in)
END = 80
N = int((OFF + END * BAR + 8.0) * SR)
BPM = 60.0 / P


def T(r, b=0.0):
    """Remix time (s) of remix bar r, beat b."""
    return OFF + (6 * r + b) * P


def O(k, b=0.0):
    """Original time (s) of original bar k, beat (pulse) b."""
    return C0 + (6 * k + b) * P


stems = {n: to_stereo(sf.read(f"work/stem_{n}.wav")[0]) for n in ["vocals", "other", "bass"]}

# ----------------------------------------------------------------------------- harmony
# measured per original bar (chroma of other+bass, grid.json comment): (first half, second half)
OCH = {}
for k in range(2, 10):
    OCH[k] = ("G#m", "F#") if k % 2 == 0 else ("E", "G#m/D#")
PROG = ["G#m", "F#", "Fm", "E"]
for a in (10, 26, 46, 54):
    for i in range(8):
        OCH[a + i] = (PROG[i % 4],) * 2
for i, r in enumerate(["G#", "F#", "F", "E", "G#", "F#", "F", "E"]):   # verse 2: roots only (voicings unclear)
    OCH[18 + i] = (r + "1",) * 2
for k, c in zip(range(34, 38), [("C#m", "C#m"), ("C#m", "C#m"), ("D#", "D#1"), ("N", "N")]):   # B37: turnaround, no synth chord
    OCH[k] = c
for k in (47, 51, 55, 59):          # in the final chorus + outro the F# bar is a sus4 (B instead of A#, measured)
    OCH[k] = ("F#s4",) * 2
PROG_SYN = ["G#m", "F#s4", "Fm", "E"]     # intro / outro (they carry the title line, which sings B over the F# bar)
for k in range(38, 46):
    OCH[k] = ("G#m", "F#") if k % 2 == 0 else ("Fm", "E")
OCH[45] = ("Fm", "B/D#")

SECTIONS = [  # name, R from, R to, source original bar at R from (None = synth only, chorus progression)
    ("intro", 0, 4, None), ("introk", 4, 8, None), ("verse1a", 8, 12, 2), ("verse1b", 12, 16, 6),
    ("drop1", 16, 24, 10), ("lead1", 24, 31, 10), ("acap", 31, 32, 17), ("break", 32, 40, 18),
    ("mid", 40, 48, 26), ("bridge", 48, 52, 34), ("build", 52, 60, 38), ("final", 60, 68, 46),
    ("climax", 68, 76, 54), ("outro", 76, 80, None), ("end", 80, 84, None),
]


def section(r):
    for s in SECTIONS:
        if s[1] <= r < s[2]:
            return s
    return SECTIONS[-1]


def src_bar(r):
    s = section(r)
    return None if s[3] is None else s[3] + (r - s[1])


def chord(r, b=0.0):
    k = src_bar(r)
    if k is None or k not in OCH:
        return PROG_SYN[r % 4]
    return OCH[k][0 if b < 3 else 1]


NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def root(ch):
    """Chord name -> its root; for slash chords the root of the upper chord."""
    ch = ch.split("/")[0]
    return ch[:2] if len(ch) > 1 and ch[1] == "#" else ch[:1]


def bass_of(ch):
    return ch.split("/")[1] if "/" in ch else root(ch)


def pc(ch):
    """Pitch class of the bass note (kicks, sub)."""
    return NAMES.index(bass_of(ch))


def kick_midi(ch):
    return 28 + (pc(ch) - 4) % 12          # E1 .. D#2: G#1 F#1 F1 E1, C#2, D#2


QUAL = {"m": (0, 3, 7), "": (0, 4, 7), "5": (0, 7), "1": (0,), "s4": (0, 5, 7), "N": ()}


def tones(ch):
    up = ch.split("/")[0]
    q = up[len(root(ch)):]
    return [(NAMES.index(root(ch)) + i) % 12 for i in QUAL[q]]


def voicing(ch, lo=55, hi=70):
    """Chord tones between lo and hi (midi), close position."""
    return [m for m in range(lo, hi + 1) if m % 12 in tones(ch)]


def bass_midi(ch, lo=40):
    return lo + (pc(ch) - lo) % 12      # E2..D#3


# ----------------------------------------------------------------------------- buses
KICK, KTEASE, MUS, BASS, VOX, CHOP, PERC, FX, SAW, LEAD, GLOCK, PLUCK, PAD, CHOIR, WIND, SLEIGH, BELLS = (zeros(N) for _ in range(17))
REV_SEND, DLY_SEND = zeros(N), zeros(N)
kick_hits = []                       # (time, depth) for the sidechain

# ----------------------------------------------------------------------------- kicks
KLEN = BEAT - 0.004
KB = {}


def kick_sample(ch, L):
    m = kick_midi(ch)
    key = (m, round(L, 3))
    if key not in KB:
        KB[key] = hardkick(m, L, seed=m)
    return KB[key]


def full(b):
    return list(range(6))


def fill(kind):
    if kind == "end8":      # end of an 8-bar phrase
        return [0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.25, 5.5, 5.75]
    if kind == "end4":
        return [0, 1, 2, 3, 4, 4.5, 5, 5.5]
    return list(range(6))


KPLAN = {}                          # remix bar -> (beats, tag)
for r in range(4, 8):
    KPLAN[r] = (full(r), "tease")
for r in range(12, 15):
    KPLAN[r] = (full(r), None)
KPLAN[15] = ([0, 1, 2, 2.5, 3, 3.5, 4, 4.25, 4.5, 4.75, 5], "build")
for r in range(16, 24):
    KPLAN[r] = (fill("end8" if r == 23 else "end4" if r == 19 else None), None)
for r in range(24, 30):
    KPLAN[r] = (fill("end4" if r == 27 else None), None)
KPLAN[30] = ([0, 1, 2, 3], None)
for r in range(38, 40):
    KPLAN[r] = (full(r), "tease")
for r in range(40, 47):
    KPLAN[r] = (fill("end4" if r in (43,) else None), None)
KPLAN[47] = ([0], None)
for r in range(52, 56):
    KPLAN[r] = (full(r), "tease")
for r in range(56, 58):
    KPLAN[r] = (full(r), None)
KPLAN[58] = ([i * 0.5 for i in range(12)], "build")
KPLAN[59] = ([i * 0.25 for i in range(10)], "build")       # 16ths up to beat 2.5, then the stop for "Weihnacht ist hier"
for r in range(60, 76):
    KPLAN[r] = (fill("end8" if r in (67, 75) else "end4" if r in (63, 71) else None), None)
for r in range(76, 78):
    KPLAN[r] = (full(r), None)

for r, (beats, tag) in sorted(KPLAN.items()):
    hits = [T(r, b) for b in beats]
    nxt = hits[1:] + [T(r + 1)]
    for b, t, tn in zip(beats, hits, nxt):
        L = min(KLEN, tn - t - 0.003)
        k = kick_sample(chord(r, b), round(L, 3))
        g = 1.0 if b % 1 == 0 else 0.82
        add(KTEASE if tag == "tease" else KICK, k, t, g)
        kick_hits.append((t, 0.35 if tag == "tease" else 1.0))
FINAL_KICK = fade(hardkick(kick_midi("G#m"), 1.6, drive=8, seed=99), 0, 0.6)
add(KICK, FINAL_KICK, T(80), 1.0)
kick_hits.append((T(80), 1.0))

# ----------------------------------------------------------------------------- original stems (vocal + music)


def seg(stem, t0, t1):
    return stems[stem][max(0, int(round(t0 * SR))):int(round(t1 * SR))]


def place(dst, stem, k_from, b_from, k_to, b_to, r_at, b_at, gain=1.0, fin=0.01, fout=0.03):
    """Copy original [B k_from beat b_from, B k_to beat b_to) to remix bar r_at beat b_at."""
    add(dst, fade(seg(stem, O(k_from, b_from), O(k_to, b_to)), fin, fout), T(r_at, b_at), gain)


# vocals: intro a cappella, verse 1 + chorus 1 (cut before "Spürst du" of verse 2), then B16.4 .. end in one take
place(VOX, "vocals", 0, -0.85, 1, 5.0, 0, -0.85, 1.0, 0.05, 0.6)
place(VOX, "vocals", 1, 5.0, 16, 4.25, 7, 5.0, 1.0, 0.03, 0.12)
place(VOX, "vocals", 16, 4.25, 62, 0, 30, 4.25, 1.0, 0.02, 0.5)

# music of the original ("other": keys, strings, synths) where it carries the harmony
place(MUS, "other", 2, -0.5, 10, 0, 8, -0.5, 1.0, 0.3, 0.01)          # verse 1
place(MUS, "other", 10, 0, 18, 0, 16, 0, 1.0, 0.004, 0.01)             # chorus 1 (under the saws)
place(MUS, "other", 10, 0, 17, 0, 24, 0, 1.0, 0.004, 0.02)             # lead drop: chorus 1 again
place(MUS, "other", 18, 0, 62, 0, 32, 0, 1.0, 0.2, 1.0)                # break .. climax
place(BASS, "bass", 37, 0, 42, 0, 51, 0, 0.9, 0.4, 1.2)               # bridge end + build start: original bass (before the full kick)

# ----------------------------------------------------------------------------- vocal chops (word times: lyrics.json)
def chop_orig(t0, t1, fin=0.005, fout=0.04):
    return fade(seg("vocals", t0, t1), fin, fout)


WEIH = chop_orig(O(14, 2.5), O(14, 4.6))             # "Weihnacht" (aligned: B15 b2.54, same melody in B14)
FROHE = chop_orig(O(14, 0.8), O(14, 1.78))           # "frohe"
MAGISCH = chop_orig(O(53, 5.4), O(54, 1.9))          # "Magische Zeit"
SYL = chop_orig(O(14, 2.5), O(14, 2.67))             # "Weih-"


def chop_at(x, t, kind="dry", gain=1.0, dly=0.3, rev=0.25):
    if kind == "radio":
        x = svf(svf(x, 500, "hp"), 3800, "lp") * 1.4
    if kind == "far":
        x = svf(svf(x, 300, "hp"), 4500, "lp")
    if kind == "crush":
        x = pbproc(x, pb.Pedalboard([pb.Bitcrush(bit_depth=8), pb.Distortion(drive_db=6)])) * 0.6
    if kind == "up12":
        x = resample_pitch(x, 12)
    add(CHOP, x, t, gain)
    add(DLY_SEND, x, t, dly * gain)
    add(REV_SEND, x, t, rev * gain)


def stutter(r, b0, b1, step, s0=0, s1=5, gain=0.8):
    bs = np.arange(b0, b1 - 1e-9, step)
    for i, b in enumerate(bs):
        st = s0 + (s1 - s0) * i / max(1, len(bs) - 1)
        piece = resample_pitch(SYL, st)[:int(step * BEAT * SR * 0.9)]
        add(CHOP, fade(piece, 0.002, 0.01), T(r, b), gain)


chop_at(MAGISCH, T(5, -0.6), "far", 0.45, 0.6, 0.9)          # intro kick: the title from far away
chop_at(WEIH, T(26, 2.5), "radio", 0.6, 0.45, 0.3)           # lead drop: the hook answers the lead
chop_at(FROHE, T(28, 0.8), "dry", 0.55, 0.4, 0.3)
chop_at(WEIH, T(28, 2.5), "dry", 0.6, 0.45, 0.35)
chop_at(WEIH, T(29, 2.5), "crush", 0.5, 0.35, 0.2)
stutter(15, 5.0, 5.5, 0.125, 0, 4, 0.45)
stutter(29, 5.0, 6.0, 0.125, 0, 7, 0.5)
chop_at(MAGISCH, T(77, -0.6), "dry", 0.55, 0.7, 0.8)         # outro echo
chop_at(MAGISCH, T(79, -0.6), "far", 0.4, 0.8, 1.0)
chop_at(WEIH, T(80, 0.0), "dry", 0.5, 0.6, 1.0)

# ----------------------------------------------------------------------------- percussion
OH, CHH, CR, SN = open_hat(), closed_hat(), crash(), snare()


def clap():
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    x = zeros(n)
    for i, d in enumerate([0, 0.009, 0.018, 0.026]):
        a = int(d * SR)
        x[a:] += (svf(noise(n - a), 1300, "bp", q=0.9, poles=2) * env_exp(n - a, 0.012 if i < 3 else 0.11))
    x += 0.25 * to_stereo(np.sin(2 * np.pi * 210 * t) * np.exp(-t / 0.03))
    return fade(x / np.abs(x).max(), 0, 0.02)


CLAP = clap()
for r, (beats, tag) in KPLAN.items():
    if tag is not None:
        continue
    for b in range(6):
        add(PERC, OH, T(r, b + 0.5), db(-17))
        if b % 2 == 1:
            add(PERC, CLAP, T(r, b), db(-9))
    if 68 <= r < 76 or 64 <= r < 68:
        for s in range(24):
            if s % 2:
                add(PERC, CHH, T(r, s * 0.25), db(-25))

for r, g in [(0, -10), (8, -13), (12, -11), (16, -6), (20, -10), (24, -7), (28, -10), (32, -9), (40, -10), (44, -9),
             (48, -9), (52, -12), (56, -11), (60, -5), (64, -9), (68, -6), (72, -9), (80, -6)]:
    add(PERC, CR, T(r), db(g))
for r in [8, 16, 24, 32, 48, 60, 68, 80]:
    rc = reverse_fx(crash(BAR * 0.6, 0.6))
    add(FX, rc, T(r) - len(rc) / SR, db(-15))
for r, g in [(16, -3), (24, -5), (32, -6), (40, -7), (60, -2), (68, -4), (80, -2)]:
    add(FX, impact(), T(r), db(g))
add(FX, downlifter(2 * BAR), T(32), db(-6))
add(FX, downlifter(BAR), T(48), db(-8))
add(FX, downlifter(3 * BAR, g0=-6), T(80), db(-3))


def snare_roll(plan, stop, g0=-28, g1=-10):
    ev = []
    for r, step in plan:
        b = 0.0
        while b < 6 - 1e-9:
            t = T(r, b)
            if t < stop - 1e-6:
                ev.append(t)
            b += step
    n = len(ev)
    for i, t in enumerate(ev):
        p = i / max(1, n - 1)
        s = snare(body_hz=180 * 2 ** (p * 9 / 12))
        add(PERC, svf(s, 150 + 900 * p, "hp", poles=2), t, db(g0 + (g1 - g0) * p))


snare_roll([(14, 1), (15, 0.5)], T(15, 5.5), -30, -13)
snare_roll([(56, 1), (57, 0.5), (58, 0.25), (59, 0.125)], T(59, 2.5), -30, -11)
snare_roll([(59, 0.25)], T(59, 5.25), -34, -22)                 # quiet under "Weihnacht ist hier"
snare_roll([(46, 0.5), (47, 0.25)], T(47, 1.5), -32, -18)

# sleigh bells: 8ths in verse 1b / mid, 16ths with accents in the drops, quarters in the intro / break
for r in range(N // int(BAR * SR) + 1):
    s = section(r)[0]
    if s in ("drop1", "lead1", "final", "climax"):
        step, g = 0.25, -10
    elif s in ("verse1b", "mid", "introk"):
        step, g = 0.5, -10
    elif s in ("intro", "verse1a", "break", "outro"):
        step, g = 1.0, -13
    else:
        continue
    for i, b in enumerate(np.arange(0, 6, step)):
        acc = 1.0 if (b % 1) == 0.5 else 0.55 if (b % 1) == 0 else 0.35
        add(SLEIGH, sleigh(acc, seed=r * 31 + i), T(r, b), db(g))

# ----------------------------------------------------------------------------- winter colours
# church bells: start, "kling, kling, kling" (verse 1 + verse 3), drops, end
CB = {}


def cbell(m):
    if m not in CB:
        CB[m] = church_bell(m, 7.0, seed=m)
    return CB[m]


add(BELLS, cbell(56), T(0, -1.2), db(-12))        # G#3 under the first "Magische"
for r in (9, 53):                   # "ding, ding, ding" is sung on beats 3, 4, 5 (aligned) on B3 - A#3 - G#3
    for b, m in zip((3, 4, 5), (71, 70, 68)):
        add(BELLS, cbell(m), T(r, b), db(-11))
for r in (16, 60, 80):
    add(BELLS, cbell(44), T(r), db(-7))           # low G#2 on the drops and the end
    add(BELLS, cbell(56), T(r, 0.02), db(-11))

# wind
WN = wind(N / SR, seed=1)
wind_env = Auto(N, 0.0)
wind_env.set(0, T(0), 0.0, 1.0, "lin")
wind_env.set(T(0), T(4), 1.0, 0.7, "lin")
wind_env.set(T(4), T(8), 0.7, 0.0, "lin")
wind_env.set(T(30, 4), T(40), 0.6, 0.0, "lin")
wind_env.set(T(47), T(52), 0.0, 0.8, "lin")
wind_env.set(T(52), T(56), 0.8, 0.0, "lin")
wind_env.set(T(76), T(80), 0.0, 0.9, "lin")
wind_env.set(T(80), N / SR, 0.9, 0.0, "lin")
WIND = WN * wind_env.v[:, None]

# music box: the chorus hook, slow and high, in the intro and outro
MELODY = [  # (bar of the 4-bar cycle, beat, beats, midi) - the "Frohe, frohe, frohe Weihnacht(en)" line, pyin-measured
    (0, 0, .5, 54), (0, .5, .5, 56), (0, 1, .5, 58), (0, 1.5, .5, 59), (0, 2, .5, 61), (0, 2.5, .5, 63), (0, 3, 1, 61), (0, 4, 2, 59),
    (1, 0, .5, 54), (1, .5, .5, 56), (1, 1, .5, 58), (1, 1.5, .5, 59), (1, 2, .5, 61), (1, 2.5, 1, 63), (1, 3.5, .5, 61), (1, 4, .75, 59), (1, 4.75, 1.25, 58),
    (2, 0, .5, 54), (2, .5, .5, 56), (2, 1, .5, 58), (2, 1.5, .5, 59), (2, 2, .5, 61), (2, 2.5, .5, 63), (2, 3, 1, 61), (2, 4, 1.5, 59), (2, 5.5, .5, 58),
    (3, 0, .25, 61), (3, .25, .75, 63), (3, 1, 1, 61), (3, 2, .5, 59), (3, 2.5, .5, 61), (3, 3, .5, 56), (3, 3.5, 1.5, 54), (3, 5, 1, 56),
]


def melody_notes(r0, bars=4, transpose=0):
    """Hook notes for remix bars r0 .. r0+bars-1; the cycle bar is r % 4 (the chorus progression starts on r % 4 == 0)."""
    return [(T(r, beat), d, m + transpose) for r in range(r0, r0 + bars) for b, beat, d, m in MELODY if b == r % 4]


for r0, bars, g in [(2, 2, -29), (4, 4, -34), (76, 4, -30)]:
    for t, d, m in melody_notes(r0, bars, 24):
        add(GLOCK, to_stereo(music_box(m, 1.6)), t, db(g))
# glockenspiel doubles the lead an octave up in the lead drop; arpeggios in the drops
for r0 in (24, 28):
    for t, d, m in melody_notes(r0, 3 if r0 == 28 else 4, 24):
        add(GLOCK, to_stereo(bell(m, 1.0)), t, db(-28))
for r in list(range(16, 24)) + list(range(60, 76)):
    ch = chord(r)
    arp = voicing(ch, 75, 88)
    for i, b in enumerate(np.arange(0.5, 6, 1.0)):
        m = arp[i % len(arp)]
        add(GLOCK, to_stereo(bell(m, 0.8, 0.8, 0.35)), T(r, b), db(-24 if r < 68 else -22))
# ice risers into the drops
for r0, r1, g1 in [(6, 8, -12), (14, 16, -10), (22, 24, -14), (58, 60, -9), (66, 68, -13), (38, 40, -14)]:
    x = ice_shimmer(T(r1) - T(r0), [56, 58, 59, 61, 63, 66], seed=r0, g1=g1)
    add(FX, fade(x, 0.2, 0.05), T(r0))
for r0, r1, g0, g1 in [(4, 8, -38, -16), (13, 16, -38, -13), (57, 59.42, -36, -12), (44, 47, -38, -18)]:
    add(FX, fade(noise_riser(T(r1) - T(r0), g0=g0, g1=g1), 0, 0.03), T(r0))
add(FX, fade(saw_riser(T(15, 5.5) - T(14), 51, 75, g0=-38, g1=-17), 0, 0.03), T(14))
add(FX, fade(saw_riser(T(59, 5.3) - T(57), 51, 75, g0=-36, g1=-15), 0, 0.03), T(57))

# ----------------------------------------------------------------------------- synths
VO = {"G#m": [56, 59, 63, 68], "F#": [54, 58, 61, 66], "Fm": [53, 56, 60, 65], "E": [52, 56, 59, 64],
      "G#m/D#": [51, 56, 59, 63], "B/D#": [51, 54, 59, 63], "C#m": [49, 52, 56, 61], "F#s4": [54, 59, 61, 66],
      "D#": [51, 55, 58, 63], "N": []}


def vo(ch):
    if ch in VO:
        return VO[ch]
    r = 44 + (pc(ch) - 44) % 12           # roots only (G#2..G3 + octaves) where the voicing is unclear
    return [r + 12, r + 24]


def chord_bus(bars, fn, halves=True):
    out = zeros(N)
    for r in bars:
        for h in ((0, 1) if halves else (0,)):
            ch = chord(r, 3 * h)
            if ch == "N":
                continue
            L = 3 * BEAT if halves else BAR
            if halves and h == 1 and chord(r, 3) == chord(r, 0):
                continue
            if halves and h == 0 and chord(r, 3) == chord(r, 0):
                L = BAR
            add(out, fn(ch, L, r * 2 + h), T(r, 3 * h))
    return out


# supersaw chords (drops), hard sidechain
SAW = chord_bus(list(range(16, 31)) + list(range(60, 76)), lambda ch, L, s: saw_chord(vo(ch), L, 7, 0.18, seed=s))
SAW += 0.55 * chord_bus(list(range(24, 31)) + list(range(68, 76)), lambda ch, L, s: saw_chord([m + 12 for m in vo(ch)], L, 5, 0.22, seed=900 + s))
saw_lp = Auto(N, 9000.0)
saw_lp.set(T(16), T(24), 5200)
saw_lp.set(T(24), T(31), 11000)
saw_lp.set(T(60), T(68), 6000)
saw_lp.set(T(68), T(76), 9000)
SAW = svf(svf(SAW, 220, "hp", poles=2), saw_lp.v, "lp", q=0.8, poles=2)
SAW = pbproc(SAW, pb.Pedalboard([pb.Distortion(drive_db=4), pb.Chorus(rate_hz=0.6, depth=0.2, mix=0.3)]))
SAW = SAW / (np.abs(SAW).max() + 1e-9) * db(-9.5)
saw_gain = Auto(N, 0.0)
saw_gain.set(T(16), T(24), db(0))
saw_gain.set(T(24), T(30, 4), 1.0)
saw_gain.set(T(60), T(68), db(0))
saw_gain.set(T(68), T(76), db(1))
SAW *= np.convolve(saw_gain.v, np.ones(220) / 220, "same")[:, None]

# offbeat plucks (intro kick, verse 1b, mid, build)
PLUCK = zeros(N)
for r in list(range(4, 8)) + list(range(12, 16)) + list(range(40, 47)) + list(range(56, 59)):
    for b in np.arange(0.5, 6, 1.0):
        ch = chord(r, b)
        add(PLUCK, pluck_chord([m + 12 for m in vo(ch)][:4], 0.22, seed=r * 7 + int(b)), T(r, b))
pl_lp = Auto(N, 9000.0)
pl_lp.set(T(4), T(8), 600, 7000, "ease")
pl_lp.set(T(40), T(44), 900, 9000, "ease")
PLUCK = svf(PLUCK, pl_lp.v, "lp", poles=2)
PLUCK = PLUCK / (np.abs(PLUCK).max() + 1e-9) * db(-16)
add(DLY_SEND, PLUCK, 0, 0.35)

# lead: the chorus melody (from the voice) an octave up, lead drop + outro reprise (soft)
def lead_line(r0, bars, glide=0.03):
    n = int(bars * BAR * SR)
    midi = np.full(n, np.nan)
    amp = np.zeros(n)
    for b, beat, d, m in MELODY:
        if b >= bars:
            continue
        a = int((b * BAR + beat * BEAT) * SR)
        e = min(n, int((b * BAR + (beat + d) * BEAT) * SR))
        midi[a:e] = m + 12
        L = e - a
        env = np.ones(L)
        at, rl = int(0.005 * SR), min(int(0.05 * SR), L // 3)
        env[:at] = np.linspace(0, 1, at)
        env[L - rl:] = np.linspace(1, 0, rl)
        amp[a:e] = np.maximum(amp[a:e], env)
    idx = np.arange(n)
    ok = ~np.isnan(midi)
    midi = np.interp(idx, idx[ok], midi[ok])
    k = int(glide * SR)
    midi = np.convolve(np.pad(midi, (k, k), mode="edge"), np.ones(k) / k, "same")[k:-k]
    f = mhz(midi)
    x = supersaw(f, n, 7, 0.14, seed=r0) + 0.45 * supersaw(2 * f, n, 5, 0.12, seed=r0 + 1)
    out = zeros(N)
    add(out, x * amp[:, None], T(r0))
    return out


LEAD = lead_line(24, 4) + lead_line(28, 3) + 0.35 * lead_line(72, 4)
LEAD = svf(svf(LEAD, 260, "hp", poles=2), 7800, "lp", q=0.9, poles=2)
LEAD = pbproc(LEAD, pb.Pedalboard([pb.Distortion(drive_db=6), pb.Gain(-6)]))
LEAD = LEAD / (np.abs(LEAD).max() + 1e-9) * db(-4.5)
add(DLY_SEND, LEAD, 0, 0.22)
add(REV_SEND, LEAD, 0, 0.25)

# frost screech: two short calls in the lead drop where the lead rests (beat 4-6 of bars 25 and 27)
for r in (25, 27):
    n = int(2 * BEAT * SR)
    curve = np.concatenate([np.linspace(80, 75, n // 2), np.full(n - n // 2, 75)])
    add(FX, fade(screech(curve, n, seed=r), 0.003, 0.08), T(r, 4), db(-17))
    kick_hits.append((T(r, 4), 1.0))

# pads + choir
PAD = chord_bus(list(range(0, 8)) + list(range(31, 40)) + list(range(48, 52)) + list(range(76, 81)),
                lambda ch, L, s: saw_chord(vo(ch), L, 5, 0.11, attack=0.3, release=0.4, seed=300 + s))
pad_env = Auto(N, 0.0)
pad_env.set(0, T(4), 0.4, 1.0, "lin")
pad_env.set(T(4), T(8), 1.0, 0.5, "lin")
pad_env.set(T(31), T(40), 0.7, 1.0, "lin")
pad_env.set(T(48), T(52), 1.0)
pad_env.set(T(76), T(81), 1.0, 0.0, "lin")
PAD = svf(svf(PAD, 180, "hp", poles=2), 1900, "lp", q=0.7) * np.convolve(pad_env.v, np.ones(800) / 800, "same")[:, None]
PAD = pbproc(PAD, pb.Pedalboard([pb.Chorus(rate_hz=0.25, depth=0.35, centre_delay_ms=9, mix=0.5)]))
PAD = PAD / (np.abs(PAD).max() + 1e-9) * db(-15)

CHOIR = chord_bus(list(range(4, 8)) + list(range(32, 40)) + list(range(48, 52)) + list(range(68, 76)),
                  lambda ch, L, s: choir([m + 12 for m in vo(ch)][:3], L, "o" if s < 2 * 68 else "a", 0.3, 0.5, seed=s))
ch_env = Auto(N, 0.0)
ch_env.set(T(4), T(8), 0.4, 0.9, "lin")
ch_env.set(T(32), T(40), 0.6, 1.0, "lin")
ch_env.set(T(48), T(52), 1.0)
ch_env.set(T(68), T(76), 0.8)
CHOIR = CHOIR * np.convolve(ch_env.v, np.ones(800) / 800, "same")[:, None]
CHOIR = CHOIR / (np.abs(CHOIR).max() + 1e-9) * db(-16)
add(REV_SEND, CHOIR, 0, 0.5)

# sub bass where there is no kick but the harmony needs a floor (verse 1a, break, bridge)
def sub_note(m, L):
    n = int(L * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * float(mhz(m)) * t) + 0.15 * np.sin(4 * np.pi * float(mhz(m)) * t)
    return fade(to_stereo(x), 0.04, 0.12)


for r in list(range(8, 12)) + list(range(32, 38)):
    for h in (0, 1):
        ch = chord(r, 3 * h)
        add(BASS, sub_note(bass_midi(ch, 28 + 12), 3 * BEAT), T(r, 3 * h), db(-14))

# ----------------------------------------------------------------------------- music automation
mus_hp = Auto(N, 30.0)
mus_lp = Auto(N, 20000.0)
mus_gain = Auto(N, 1.0)
mus_hp.set(T(12), T(16), 160)
mus_hp.set(T(15), T(16), 160, 900, "ease")
mus_hp.set(T(16), T(31), 260)
mus_hp.set(T(38), T(40), 30, 160)
mus_hp.set(T(40), T(48), 160)
mus_hp.set(T(54), T(60), 160, 1200, "ease")
mus_hp.set(T(60), T(76), 240)
mus_lp.set(T(30, 3), T(31), 20000, 2000, "exp")
mus_lp.set(T(32), T(34), 4000, 14000, "ease")
mus_lp.set(T(76), T(80), 14000, 700, "exp")
mus_gain.set(T(8), T(12), 0.95)
mus_gain.set(T(12), T(16), 0.85)
mus_gain.set(T(16), T(24), 0.6)
mus_gain.set(T(24), T(31), 0.55)
mus_gain.set(T(31), T(32), 0.0)
mus_gain.set(T(32), T(40), 1.0)
mus_gain.set(T(40), T(48), 0.85)
mus_gain.set(T(48), T(52), 1.0)
mus_gain.set(T(52), T(60), 0.9)
mus_gain.set(T(59, 2.5), T(60), 0.25)
mus_gain.set(T(60), T(76), 0.55)
mus_gain.set(T(76), T(80), 0.8)
mus_gain.v = np.convolve(mus_gain.v, np.ones(200) / 200, "same")
MUS = svf(MUS, mus_hp.v, "hp", poles=2)
MUS = svf(MUS, mus_lp.v, "lp", q=0.9, poles=4)
brk = Auto(N, 0.0)
brk.set(T(8), T(12), 0.6)
brk.set(T(32), T(40), 1.0)
brk.set(T(48), T(52), 1.0)
wide = pbproc(MUS, pb.Pedalboard([pb.Chorus(rate_hz=0.4, depth=0.25, centre_delay_ms=9, feedback=0.0, mix=0.4)]))
MUS = MUS * (1 - brk.v[:, None]) + wide * brk.v[:, None]
add(REV_SEND, MUS * (0.05 + 0.3 * brk.v[:, None]), 0)
MUS *= mus_gain.v[:, None]

# tape stop at the end of the lead drop: everything tonal + kick slows down into the a cappella line
for name in ("MUS", "KICK", "PERC", "SAW", "LEAD", "GLOCK", "SLEIGH", "CHOP"):
    globals()[name] = tape_stop(globals()[name], T(30, 3), T(30, 4.2), 1.6)
mute = Auto(N, 1.0)
mute.set(T(30, 4.2), T(31, 5.6), 0.0)
mute.v = np.convolve(mute.v, np.ones(300) / 300, "same")
for name in ("MUS", "KICK", "PERC", "SAW", "LEAD", "GLOCK", "SLEIGH", "CHOP"):
    globals()[name] = globals()[name] * mute.v[:, None]
# the stop before the final drop: "Weihnacht ist hier" nearly alone
stop2 = Auto(N, 1.0)
stop2.set(T(59, 2.5), T(60) - 0.02, 0.15)
stop2.v = np.convolve(stop2.v, np.ones(200) / 200, "same")
for name in ("PLUCK", "SLEIGH", "BASS"):
    globals()[name] = globals()[name] * stop2.v[:, None]

tease_lp = Auto(N, 160.0)
tease_lp.set(T(4), T(8), 150, 2500, "ease")
tease_lp.set(T(38), T(40), 140, 700, "ease")
tease_lp.set(T(52), T(56), 150, 3000, "ease")
KTEASE = svf(KTEASE, tease_lp.v, "lp", poles=4) * 0.3
k_lp = Auto(N, 20000.0)
k_lp.set(T(12), T(13), 600, 20000, "ease")
k_lp.set(T(40), T(42), 500, 20000, "ease")
k_lp.set(T(76), T(78), 14000, 250, "exp")
KICK = svf(KICK, k_lp.v, "lp", poles=2)


# ----------------------------------------------------------------------------- voice
def envelope(x, att=0.008, rel=0.18):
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
    bp = svf(x, fc, "bp", q=q, poles=2)
    return x - (depth * key)[:, None] * bp


VOXD = deess(svf(VOX, 100, "hp", poles=2))
VOXP = pbproc(VOXD, pb.Pedalboard([
    pb.Compressor(threshold_db=-24, ratio=3.5, attack_ms=3, release_ms=80),
    pb.PeakFilter(cutoff_frequency_hz=300, gain_db=-2.5, q=0.9),
    pb.PeakFilter(cutoff_frequency_hz=3200, gain_db=3.0, q=0.7),
    pb.HighShelfFilter(cutoff_frequency_hz=10000, gain_db=2.5),
    pb.Compressor(threshold_db=-14, ratio=2.0, attack_ms=10, release_ms=120),
    pb.Gain(4.0),
]))
VOXP = VOXP + 0.22 * pbproc(VOXP, pb.Pedalboard([pb.HighpassFilter(700), pb.Distortion(drive_db=12), pb.Gain(-12)]))
vox_gain = Auto(N, 1.0)
vox_gain.set(T(60), T(68), db(1.0))
vox_gain.set(T(68), T(76), db(2.0))
VOXP *= np.convolve(vox_gain.v, np.ones(2000) / 2000, "same")[:, None]
key = envelope(VOXP, 0.01, 0.2)
key = np.clip(key / (np.percentile(key[key > 1e-3], 90) + 1e-9), 0, 1)
vrev = Auto(N, 0.12)
for a, b in [(0, 4), (8, 12), (31, 40), (48, 52)]:
    vrev.set(T(a), T(b), 0.34)
vrev.set(T(-1), T(0, 3), 0.55)
REV_SEND += VOXP * np.convolve(vrev.v, np.ones(2000) / 2000, "same")[:, None]
for r, b in [(1, 3.5), (15, 3.0), (30, 3.2), (47, 0.0), (59, 3.6), (75, 3.5)]:       # delay throws on phrase ends
    a, e = int(T(r, b) * SR), int(T(r, b + 0.8) * SR)
    w = np.linspace(0, 1, e - a)[:, None] ** 0.5
    DLY_SEND[a:e] += VOXP[a:e] * 0.6 * w
    REV_SEND[a:e] += VOXP[a:e] * 0.3 * w


def _dly(t):
    return pb.Pedalboard([pb.HighpassFilter(350), pb.LowpassFilter(6500), pb.Delay(delay_seconds=t, feedback=0.4, mix=1.0)])


DLY = zeros(N)
DLY[:, 0] = pbproc(DLY_SEND, _dly(1.5 * BEAT))[:, 0]
DLY[:, 1] = pbproc(DLY_SEND, _dly(1.0 * BEAT))[:, 1]
REV_IN = np.vstack([zeros(int(0.03 * SR)), REV_SEND + 0.25 * DLY])[:N]
REV = pbproc(REV_IN, pb.Pedalboard([pb.HighpassFilter(300), pb.Reverb(room_size=0.92, damping=0.4, wet_level=1.0, dry_level=0.0, width=1.0),
                                    pb.LowpassFilter(9000)]))
# bells + glock get their own shimmer room
GLOCK = GLOCK + 0.5 * pbproc(GLOCK, pb.Pedalboard([pb.Reverb(room_size=0.85, damping=0.2, wet_level=1.0, dry_level=0.0, width=1.0)]))
BELLS = svf(BELLS + 0.4 * pbproc(BELLS, pb.Pedalboard([pb.Reverb(room_size=0.95, damping=0.5, wet_level=1.0, dry_level=0.0, width=1.0)])), 170, "hp", poles=2)

# ----------------------------------------------------------------------------- sidechain + carving
sc_music = sidechain(N, [(t, d) for t, d in kick_hits], depth=0.6, tau=0.08, length=0.3)
sc_saw = sidechain(N, kick_hits, depth=0.85, tau=0.085, length=0.3)
sc_vox = sidechain(N, kick_hits, depth=0.08, tau=0.05)
sc_fx = sidechain(N, kick_hits, depth=0.45, tau=0.08)
for name, sc in [("MUS", sc_music), ("BASS", sc_music), ("PAD", sc_music), ("PLUCK", sc_saw), ("SAW", sc_saw),
                 ("CHOIR", 0.5 + 0.5 * sc_music), ("GLOCK", 0.6 + 0.4 * sc_music), ("LEAD", 0.5 + 0.5 * sc_music),
                 ("CHOP", sc_vox), ("WIND", sc_fx)]:
    globals()[name] = globals()[name] * sc[:, None]
VOXP = VOXP * sc_vox[:, None]
REV = REV * (0.5 + 0.5 * sc_fx)[:, None]
DLY = DLY * sc_fx[:, None]

MUS = duck_band(MUS, key, 0.65)
SAW = duck_band(SAW, key, 0.7)
PAD = duck_band(PAD, key, 0.4)
CHOIR = duck_band(CHOIR, key, 0.5)
GLOCK = duck_band(GLOCK, key, 0.3, fc=3000)
PLUCK = duck_band(PLUCK, key, 0.5)
KICK = pbproc(KICK, pb.Pedalboard([pb.HighpassFilter(28), pb.Distortion(drive_db=2), pb.Gain(-2)]))
KICK = duck_band(KICK, key, 0.55, fc=2200, q=0.6)
KICK += pbproc(KTEASE, pb.Pedalboard([pb.HighpassFilter(28)]))
FX = FX * (sc_fx[:, None] * 0.4 + 0.6)
FX = duck_band(FX, key, 0.5)
PERC = duck_band(svf(PERC, 300, "hp", poles=2), key, 0.4, fc=2000)
SLEIGH = duck_band(SLEIGH, key, 0.3, fc=6000)

# ----------------------------------------------------------------------------- mix
LEVELS = dict(kick=-2.0, mus=-2.0, pad=0.0, choir=-1.0, saw=-0.5, lead=-0.5, pluck=-1.0, bass=-4.0, vox=6.0,
              chop=1.0, dly=-8.0, rev=-6.0, perc=0.0, fx=-1.5, glock=-1.0, sleigh=-1.0, bells=-3.0, wind=-19.0)
buses = dict(kick=KICK, mus=MUS, pad=PAD, choir=CHOIR, saw=SAW, lead=LEAD, pluck=PLUCK, bass=BASS, vox=VOXP, chop=CHOP,
             dly=DLY, rev=REV, perc=PERC, fx=FX, glock=GLOCK, sleigh=SLEIGH, bells=BELLS, wind=WIND)
mix = sum(buses[k] * db(LEVELS[k]) for k in buses)
np.save("work/mix.npy", mix.astype(np.float32))
groups = dict(kick=["kick"], music=["mus", "pad", "choir", "saw", "lead", "pluck", "bass"], vocals=["vox", "chop"],
              winter=["glock", "sleigh", "bells", "wind"], fx=["dly", "rev", "perc", "fx"])
groups.update({k: [k] for k in ["saw", "lead", "mus", "glock", "sleigh", "bells", "wind", "perc", "choir", "pad", "pluck"]})
for g, ks in groups.items():
    sf.write(f"work/bus_{g}.wav", sum(buses[k] * db(LEVELS[k]) for k in ks).astype(np.float32), SR, subtype="FLOAT")
json.dump({"bpm": BPM, "beat_s": BEAT, "bar_s": BAR, "beats_per_bar": 6, "offset_s": OFF,
           "sections": [[s[0], s[1], s[2], s[3]] for s in SECTIONS],
           "orig_to_remix": [[0, 0], [2, 8], [18, 32]],
           "kick_hits": [round(t, 4) for t, d in kick_hits if d >= 1.0]},
          open("work/arrangement.json", "w"), indent=1)
print(f"rendered premaster {mix.shape[0] / SR:.1f} s, peak {np.abs(mix).max():.2f}, {BPM:.2f} BPM")
