"""Wolke 7 - Love Hardstyle / Hardtekk Remix - full render (premaster).

Usage: python3 render.py            (needs work/w_*.wav from warp.py, work/melody16.npy from melody.py)

The original (Suno, acoustic guitar + male voice, B minor, 130-135 BPM drifting) is warped beat by beat onto a
rigid 160 BPM grid and pitched up 3 semitones (D minor, the sped-up hardtekk voice): original beat i sits at
LEAD + i * 0.375 s in work/w_*.wav. One original beat = one remix beat, so the voice keeps its own phrasing.
Sections are cut from the original at its own downbeats (they move by a beat between verse and chorus, see
grid.json) and laid on remix bars of 4 beats (1.5 s). Every chorus drops on "hoch" ("Du hebst mich hoch").

Remix bars R (4 beats; source = original beat at the start of the block):
   R0-7     intro      heartbeat, piano plays the hook line, filtered guitar, far "Auf Wolke sieben", kick tease
   R8-18    verse 1a   orig 2-46: Love-Hardstyle groove - short kick + offbeat reverse bass, guitar, plucks
   R19-34   verse 1b   orig 46-110: Hardtekk groove - tekk kick + rolling 16th bass, hats, piano
   R35-43   pre 1      orig 110-146: no kick, piano + pad + guitar, snare roll, kick roll, stop on "Du hebst mich"
   R44-61   DROP 1     orig 146-218: euphoric kick on the chords, supersaws, claps, crash, piano arps
   R62-77   LEAD DROP  lead plays the final-chorus melody (orig 383-447 timeline), chops, screech, tape stop
   R78-88   break      orig 219-263: verse 2 - guitar, piano, choir, heartbeat, no kick
   R89-96   pre 2      orig 263-295: tekk groove -> build -> stop on "Du hebst mich"
   R97-109  DROP 2     orig 295-347
   R110-118 bridge     orig 347-383: piano, choir, guitar; build; stop on "Denn du hebst mich"
   R119-135 FINAL      orig 383-451: final chorus, octave saws, choir, lead double, 1/16 hats
   R136-143 CLIMAX     lead: "Kein Ende ... wo unsere Liebe brennt" melody (orig 419-451 timeline), chops
   R144-150 outro      orig 451-479: original guitar outro, kick filter closes, piano, heartbeat
   R151     end        last kick with its tail, impact, sparkle, "Wolke sieben" echo
"""
import json
import numpy as np
import soundfile as sf
import pedalboard as pb
from fxlib import *
from synths import (hardkick, supersaw, saw_chord, pluck_chord, bell, choir, screech, mhz, tekk_kick, roll_note,
                    reverse_bass, piano, heartbeat, sparkle)

WJ = json.load(open("work/warp.json"))
G = json.load(open("grid.json"))
LW, BEAT = WJ["lead_s"], WJ["beat_s"]          # warped stems: original beat i at LW + i * BEAT
BAR = 4 * BEAT
OFF = 1.0                                       # remix time of R0
END = 151
N = int((OFF + END * BAR + 9.0) * SR)
BPM = 60.0 / BEAT
NB = WJ["n_beats"]


def T(r, b=0.0):
    """Remix time (s) of remix bar r, beat b."""
    return OFF + (4 * r + b) * BEAT


def Wt(i):
    """Time (s) of original beat i in the warped stems."""
    return LW + i * BEAT


# ----------------------------------------------------------------------------- sections
# name, R from, R to, timeline source (original beat at R from; None = synthetic), vocals from the block?
SECTIONS = [
    ("intro", 0, 8, 419, False), ("verse1a", 8, 19, 2, True), ("verse1b", 19, 35, 46, True),
    ("pre1", 35, 44, 110, True), ("drop1", 44, 62, 146, True), ("lead1", 62, 78, 383, False),
    ("verse2", 78, 89, 219, True), ("pre2", 89, 97, 263, True), ("drop2", 97, 110, 295, True),
    ("bridge", 110, 119, 347, True), ("final", 119, 136, 383, True), ("climax", 136, 144, 419, False),
    ("outro", 144, 151, 451, True), ("end", 151, 156, None, False),
]
DROPS = ("drop1", "lead1", "drop2", "final", "climax")


def section(r):
    for s in SECTIONS:
        if s[1] <= r < s[2]:
            return s
    return SECTIONS[-1]


def src_beat(r, b=0.0):
    """Original beat (timeline) under remix bar r, beat b."""
    s = section(r)
    if s[3] is None:
        return None
    return s[3] + 4 * (r - s[1]) + b


# ----------------------------------------------------------------------------- harmony (remix key: D minor)
ROOTS = G["roots"]
# original root -> remix chord (+3 st); an F# bass in the original carries the D chord above it (vocal sings A):
# D/F# -> remix F/A ("Fa": F major, A in the bass and in the kick)
CH_OF = {"B": "Dm", "G": "Bb", "D": "F", "A": "C", "E": "Gm", "F": "Fa"}
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "Bb", "B"]
TONES = {"Dm": (2, 5, 9), "F": (5, 9, 0), "C": (0, 4, 7), "Bb": (10, 2, 5), "Gm": (7, 10, 2), "Fa": (9, 0, 5)}
VO = {"Dm": [57, 62, 65, 69], "F": [57, 60, 65, 69], "C": [55, 60, 64, 67], "Bb": [58, 62, 65, 70],
      "Gm": [55, 58, 62, 67], "Fa": [57, 60, 65, 69]}         # supersaw voicings (A3..A#4 region)
MEL16 = np.load("work/melody16.npy")


def clash_pcs(ch, s0, s1):
    """Chord tones (not the bass) that sit a semitone from a note the voice holds in source beats [s0, s1):
    those are left out of the synth voicings (sung suspensions, passing chords the bass root can't show)."""
    if s0 is None:
        return set()
    v = MEL16[int(max(0, s0) * 4):int(max(0, s1) * 4)]
    v = v[np.isfinite(v)]
    if len(v) < 3:
        return set()
    pcs = np.round(v).astype(int) % 12
    held = {p for p in set(pcs) if np.mean(pcs == p) >= 0.25}
    return {t for t in TONES[ch][1:] if any((t - p) % 12 in (1, 11) for p in held)}


def chord(r, b=0.0):
    i = src_beat(r, b)
    if i is None:
        return "Dm"
    i = int(np.clip(np.floor(i + 1e-6), 0, len(ROOTS) - 1))
    return CH_OF[ROOTS[i]]


def pc(ch):
    return TONES[ch][0]


def kick_midi(ch):
    return 28 + (pc(ch) - 4) % 12          # E1 .. D#2: Dm -> D2, F -> F1, C -> C2, Bb -> A#1, Gm -> G1, A -> A1


def bass_midi(ch, lo=38):
    return lo + (pc(ch) - lo) % 12


def voicing(ch, lo, hi, drop=()):
    return [m for m in range(lo, hi + 1) if m % 12 in TONES[ch] and m % 12 not in drop]


def chord_spans(r0, r1, step=2):
    """[(t0, t1, chord, drop)] over remix bars r0..r1, chord read every `step` beats, merged;
    drop = chord tones that would rub against the voice (clash_pcs)."""
    out = []
    for u in range(4 * r0, 4 * r1, step):
        r, b = divmod(u, 4)
        ch = chord(r, b)
        if out and out[-1][2] == ch:
            out[-1][1] = T(r, b + step)
        else:
            out.append([T(r, b), T(r, b + step), ch, src_beat(r, b)])
    res = []
    for t0, t1, ch, s0 in out:
        s1 = None if s0 is None else s0 + (t1 - t0) / BEAT
        res.append((t0, t1, ch, frozenset(clash_pcs(ch, s0, s1))))
    return res


# ----------------------------------------------------------------------------- stems
stems = {n: to_stereo(sf.read(f"work/w_{n}.wav")[0]) for n in ["vocals", "other", "drums", "bass"]}
stems["gtr"] = stems["other"] + stems["drums"] + 0.8 * stems["bass"]     # the original acoustic band, voice removed


def seg(stem, i0, i1):
    return stems[stem][max(0, int(round(Wt(i0) * SR))):int(round(Wt(i1) * SR))]


def place(dst, stem, i0, i1, r, b=0.0, gain=1.0, fin=0.01, fout=0.03):
    """Copy original beats [i0, i1) (warped) to remix bar r beat b."""
    add(dst, fade(seg(stem, i0, i1), fin, fout), T(r, b), gain)


def place_block(dst, stem, r0, r1, gain=1.0, fin=0.01, fout=0.03, pre=0.0, post=0.0):
    """Copy a section's own source span (bars r0..r1 of one section) with optional pickup/tail beats."""
    i0 = src_beat(r0) - pre
    i1 = src_beat(r1 - 1, 4) + post
    add(dst, fade(seg(stem, i0, i1), fin, fout), T(r0, -pre), gain)


# ----------------------------------------------------------------------------- buses
names = ["KICK", "KTEASE", "TEKK", "RBASS", "SUB", "SAW", "LEAD", "PLUCK", "PIANO", "PAD", "CHOIR", "GTR", "VOX",
         "CHOP", "PERC", "FX", "SPARK"]
B_ = {k: zeros(N) for k in names}
KICK, KTEASE, TEKK, RBASS, SUB, SAW, LEAD, PLUCK, PIANO, PAD, CHOIR, GTR, VOX, CHOP, PERC, FX, SPARK = (B_[k] for k in names)
REV_SEND, DLY_SEND = zeros(N), zeros(N)
kick_hits = []                       # (time, depth) for the sidechain

# ----------------------------------------------------------------------------- kicks
KB = {}


def kick_sample(kind, ch, L):
    m = kick_midi(ch)
    key = (kind, m, round(L, 3))
    if key not in KB:
        if kind == "tekk":
            KB[key] = tekk_kick(m, min(L, 0.2), seed=m)
        elif kind == "short":                        # reverse-bass groove: kick tail cut at half a beat
            KB[key] = fade(hardkick(m, max(L, 0.05), seed=m), 0, 0.012)
        else:
            KB[key] = hardkick(m, L, seed=m)
    return KB[key]


FULL = [0, 1, 2, 3]
END4 = [0, 1, 2, 2.5, 3, 3.5]
END8 = [0, 1, 2, 2.5, 3, 3.25, 3.5, 3.75]
KPLAN = {}                          # remix bar -> (beats, kind, tag)
for r in range(4, 8):
    KPLAN[r] = (FULL, "hard", "tease")
for r in range(8, 19):
    KPLAN[r] = (END4 if r == 18 else FULL, "short", None)
for r in range(19, 35):
    KPLAN[r] = (FULL, "tekk", None)
KPLAN[34] = ([0, 1, 2, 3, 3.5], "tekk", None)
for r in range(39, 42):
    KPLAN[r] = (FULL, "hard", "tease")
KPLAN[42] = ([i * 0.5 for i in range(8)], "hard", "build")
KPLAN[43] = ([i * 0.25 for i in range(7)], "hard", "build")        # 16ths up to beat 1.5, then "Du hebst mich" alone
for r in range(44, 62):
    KPLAN[r] = (END8 if r in (51, 59) else END4 if r in (47, 55) else FULL, "hard", None)
for r in range(62, 78):
    KPLAN[r] = (END8 if r == 69 else END4 if r in (65, 73) else FULL, "hard", None)
KPLAN[77] = ([0, 1, 2], "hard", None)
for r in range(87, 89):
    KPLAN[r] = (FULL, "hard", "tease")
for r in range(89, 93):
    KPLAN[r] = (FULL, "tekk", None)
for r in range(93, 95):
    KPLAN[r] = (FULL, "hard", None)
KPLAN[95] = ([i * 0.5 for i in range(8)], "hard", "build")
KPLAN[96] = ([i * 0.25 for i in range(10)], "hard", "build")       # "Du" sings on beat 2.5
for r in range(97, 110):
    KPLAN[r] = (END8 if r == 104 else END4 if r == 100 else FULL, "hard", None)
KPLAN[108] = (END4, "hard", None)
KPLAN[109] = ([0, 1, 2], "hard", None)
for r in range(114, 117):
    KPLAN[r] = (FULL, "hard", "tease")
KPLAN[117] = ([i * 0.5 for i in range(8)], "hard", "build")
KPLAN[118] = ([i * 0.25 for i in range(6)], "hard", "build")       # "Denn du hebst mich" from beat 1.6
for r in range(119, 144):
    KPLAN[r] = (END8 if r in (126, 134, 143) else END4 if r in (122, 130, 139) else FULL, "hard", None)
for r in range(144, 148):
    KPLAN[r] = (FULL, "hard", None)

for r, (beats, kind, tag) in sorted(KPLAN.items()):
    hits = [T(r, b) for b in beats]
    nxt = hits[1:] + [T(r + 1)]
    if tag == "build" or r in (77, 109):          # rolls / stops end dry: the last hit is as short as the roll step
        nxt[-1] = min(nxt[-1], hits[-1] + (hits[-1] - hits[-2] if len(hits) > 1 else BEAT))
    for b, t, tn in zip(beats, hits, nxt):
        L = min(BEAT - 0.004, tn - t - 0.003)
        if kind == "short":
            L = min(L, 0.5 * BEAT)
        k = kick_sample(kind, chord(r, b), round(L, 3))
        g = 1.0 if b % 1 == 0 else 0.82
        if kind == "tekk":
            g *= 0.9
        add(KTEASE if tag == "tease" else KICK, k, t, g)
        kick_hits.append((t, 0.35 if tag == "tease" else 1.0))
FINAL_KICK = fade(hardkick(kick_midi("Dm"), 1.8, drive=8, seed=99), 0, 0.7)
add(KICK, FINAL_KICK, T(151), 1.0)
kick_hits.append((T(151), 1.0))

# reverse bass (verse 1a): offbeat swell into the next kick
for r in range(8, 19):
    for b in range(4):
        if r == 18 and b >= 2:
            continue
        ch = chord(r, b + 0.5)
        x = reverse_bass(kick_midi(ch), 0.5 * BEAT - 0.004, seed=r)
        add(RBASS, x, T(r, b + 0.5), 0.9)

# rolling tekk bass (verse 1b, pre 2): kick on the 1st 16th, bass on 2-3-4
RN = {}
for r in list(range(19, 35)) + list(range(89, 93)):
    for b in range(4):
        if r == 34 and b == 3:
            continue
        ch = chord(r, b)
        m = bass_midi(ch, 38)
        if m not in RN:
            RN[m] = roll_note(m)
        for j in (1, 2, 3):
            add(TEKK, RN[m], T(r, b + j / 4), 0.95 if j == 1 else 0.85)

# ----------------------------------------------------------------------------- original stems (voice + acoustic band)
# contiguous runs are placed as one take (no seams inside a phrase)
place(VOX, "vocals", 0.0, 218.0, 8, -2.0, 1.0, 0.3, 0.6)          # verse 1 .. drop 1 (orig 2-218 at R8)
place(VOX, "vocals", 219.0, 451.0, 78, 0.0, 1.0, 0.4, 0.8)        # verse 2 .. final chorus (orig 219-451 at R78)

# acoustic band (guitar): intro (filtered), verse 1, pre 1, breaks, outro
place(GTR, "gtr", 419, 451, 0, 0.0, 1.0, 1.5, 0.05)               # intro: the final-chorus chords, filtered below
place(GTR, "gtr", 2, 146, 8, 0.0, 1.0, 0.02, 0.05)                 # verse 1 + pre 1
place(GTR, "gtr", 219, 295, 78, 0.0, 1.0, 0.3, 0.03)               # verse 2 + pre 2
place(GTR, "gtr", 347, 383, 110, 0.0, 1.0, 0.1, 0.03)              # bridge
place(GTR, "gtr", 451, 479, 144, 0.0, 1.0, 0.02, 2.5)              # outro


# ----------------------------------------------------------------------------- vocal chops
def chop(i0, i1, fin=0.006, fout=0.05):
    return fade(seg("vocals", i0, i1), fin, fout)


AW7_A = chop(177.4, 180.3)            # "Auf Wolke sieben" (chorus 1, before "ich bin bei dir")
AW7_B = chop(204.4, 207.9, fout=0.25)  # "Auf Wolke sieben" (chorus 1, before "wo unsere Liebe brennt")
HOCH = chop(143.7, 147.2, fout=0.3)    # "Du hebst mich hoch"
WOL = chop(177.45, 177.95)             # "Wol-" (stutter source)


def chop_at(x, t, kind="dry", gain=1.0, dly=0.3, rev=0.25):
    if kind == "radio":
        x = svf(svf(x, 500, "hp"), 3800, "lp") * 1.4
    if kind == "far":
        x = svf(svf(x, 300, "hp"), 4500, "lp")
    if kind == "up12":
        x = resample_pitch(x, 12)
    add(CHOP, x, t, gain)
    add(DLY_SEND, x, t, dly * gain)
    add(REV_SEND, x, t, rev * gain)


def stutter(r, b0, b1, step, s0=0, s1=5, gain=0.8):
    bs = np.arange(b0, b1 - 1e-9, step)
    for i, b in enumerate(bs):
        st = s0 + (s1 - s0) * i / max(1, len(bs) - 1)
        piece = resample_pitch(WOL, st)[:int(step * BEAT * SR * 0.9)]
        add(CHOP, fade(piece, 0.002, 0.01), T(r, b), gain)


chop_at(AW7_B, T(5, 0.6), "far", 0.5, 0.6, 1.0)          # intro: the hook from far away
chop_at(AW7_A, T(66, 0.4), "radio", 0.55, 0.45, 0.3)     # lead drop answers
chop_at(AW7_A, T(70, 0.4), "dry", 0.6, 0.45, 0.3)
chop_at(AW7_B, T(74, 0.4), "dry", 0.6, 0.5, 0.35)
stutter(61, 3.0, 4.0, 0.125, 0, 7, 0.45)                 # into the lead drop
chop_at(AW7_A, T(138, 0.4), "dry", 0.6, 0.45, 0.35)      # climax answers
chop_at(AW7_B, T(142, 0.4), "up12", 0.35, 0.5, 0.4)
chop_at(AW7_B, T(146, 0.6), "far", 0.45, 0.6, 0.9)       # outro echo
chop_at(AW7_B, T(151, 0.4), "dry", 0.5, 0.7, 1.2)        # last word over the final hit

# ----------------------------------------------------------------------------- melody (from the voice)
SCALE = (2, 4, 5, 7, 9, 10, 0)


def snap(x):
    m = int(round(x))
    if m % 12 in SCALE:
        return m
    return min((m - 1, m + 1), key=lambda c: (c % 12 not in SCALE, abs(c - x)))


def melody_notes(i0, i1):
    """Notes of the sung line over original beats [i0, i1): [(beat offset from i0, length in beats, midi)].
    pyin per 16th -> octave-jump repair -> scale snap (D minor) -> 8th grid -> merge repeats (retrigger on gaps)."""
    a, b = int(i0 * 4), int(i1 * 4)
    raw = MEL16[a:b].copy()
    ok = np.isfinite(raw)
    if ok.sum() == 0:
        return []
    med = np.nanmedian(raw)
    for k in range(len(raw)):                 # octave errors against the local median
        if ok[k]:
            loc = np.nanmedian(raw[max(0, k - 8):k + 9])
            while raw[k] - loc > 7:
                raw[k] -= 12
            while loc - raw[k] > 7:
                raw[k] += 12
    eighth = []
    for e in range(len(raw) // 2):
        v = raw[2 * e:2 * e + 2]
        v = v[np.isfinite(v)]
        eighth.append(snap(np.median(v)) if len(v) else None)
    notes = []
    for e, m in enumerate(eighth):
        if m is None:
            continue
        if notes and notes[-1][2] == m and notes[-1][0] + notes[-1][1] == e * 0.5 and notes[-1][1] < 2.0:
            notes[-1][1] += 0.5
        else:
            notes.append([e * 0.5, 0.5, m])
    # drop 8th blips between two longer notes of the same pitch
    out = []
    for n in notes:
        if out and n[1] <= 0.5 and len(out) >= 1 and out[-1][1] >= 1.0 and abs(n[2] - out[-1][2]) >= 3:
            continue
        out.append(n)
    return out


def melody_events(r0, bars, src0, transpose=0):
    """[(time, length s, midi)] for remix bars r0.. with the melody of original beats src0.. (one beat = one beat)."""
    return [(T(r0, o), L * BEAT, m + transpose) for o, L, m in melody_notes(src0, src0 + 4 * bars)]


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
for r, (beats, kind, tag) in KPLAN.items():
    if tag is not None:
        continue
    s = section(r)[0]
    for b in range(4):
        add(PERC, OH, T(r, b + 0.5), db(-17 if kind != "short" else -19))
        if b % 2 == 1:
            add(PERC, CLAP, T(r, b), db(-9 if s in DROPS else -11))
    if kind == "tekk" or s in ("final", "climax"):
        for q in range(16):
            if q % 2:
                add(PERC, CHH, T(r, q * 0.25), db(-24))

CRASHES = [(0, -12), (8, -11), (19, -9), (44, -5), (48, -10), (52, -9), (56, -10), (62, -5), (66, -10), (70, -8),
           (74, -10), (78, -9), (89, -10), (97, -5), (101, -10), (105, -9), (110, -8), (119, -4), (123, -9),
           (127, -8), (131, -9), (136, -5), (140, -9), (144, -8), (151, -5)]
for r, g in CRASHES:
    add(PERC, CR, T(r), db(g))
for r in [8, 19, 44, 62, 78, 97, 110, 119, 136, 151]:
    rc = reverse_fx(crash(BAR * 0.6, 0.6))
    add(FX, rc, T(r) - len(rc) / SR, db(-14))
for r, g in [(44, -3), (62, -5), (78, -7), (97, -3), (110, -7), (119, -2), (136, -4), (151, -2)]:
    add(FX, impact(), T(r), db(g))
add(FX, downlifter(2 * BAR), T(78), db(-6))
add(FX, downlifter(2 * BAR), T(110), db(-7))
add(FX, downlifter(3 * BAR, g0=-6), T(151), db(-3))


def snare_roll(plan, stop, g0=-28, g1=-10):
    ev = []
    for r, step in plan:
        b = 0.0
        while b < 4 - 1e-9:
            t = T(r, b)
            if t < stop - 1e-6:
                ev.append(t)
            b += step
    n = len(ev)
    for i, t in enumerate(ev):
        p = i / max(1, n - 1)
        s = snare(body_hz=180 * 2 ** (p * 9 / 12))
        add(PERC, svf(s, 150 + 900 * p, "hp", poles=2), t, db(g0 + (g1 - g0) * p))


snare_roll([(39, 1), (40, 1), (41, 0.5), (42, 0.25), (43, 0.125)], T(43, 1.5), -32, -11)
snare_roll([(93, 1), (94, 0.5), (95, 0.25), (96, 0.125)], T(96, 2.4), -32, -11)
snare_roll([(114, 1), (115, 1), (116, 0.5), (117, 0.25), (118, 0.125)], T(118, 1.5), -32, -10)
snare_roll([(33, 0.5), (34, 0.25)], T(34, 3.5), -34, -18)
snare_roll([(17, 0.5), (18, 0.25)], T(18, 4.0), -36, -22)

# ----------------------------------------------------------------------------- love colours: heartbeat, sparkle, risers
HB = heartbeat()
for r in range(0, 4):
    for b in (0, 2):
        add(SPARK, HB, T(r, b), db(-6 + 1.5 * r))
for r in (78, 79, 80, 81):
    for b in (0, 2):
        add(SPARK, HB, T(r, b), db(-10))
for r in (110, 111):
    for b in (0, 2):
        add(SPARK, HB, T(r, b), db(-11))
for r in (148, 149, 150):
    for b in (0, 2):
        add(SPARK, HB, T(r, b), db(-9 - 2 * (r - 148)))
SPK = [62, 65, 69, 72, 74, 77]
for r0, r1, g1 in [(5, 8, -12), (41, 43.4, -10), (59, 62, -14), (94, 96.6, -10), (116, 118.4, -9), (133, 136, -13),
                   (0, 4, -20)]:
    x = sparkle(T(r1) - T(r0), SPK, seed=int(r0), g1=g1)
    add(SPARK, fade(x, 0.2, 0.05), T(r0))
for r0, r1, g0, g1 in [(4, 8, -38, -16), (40, 43.4, -38, -12), (93, 96.6, -36, -12), (115, 118.4, -36, -11),
                       (31, 35, -40, -20), (16, 19, -42, -24)]:
    add(FX, fade(noise_riser(T(r1) - T(r0), g0=g0, g1=g1), 0, 0.03), T(r0))
add(FX, fade(saw_riser(T(43, 1.5) - T(41), 50, 74, g0=-38, g1=-17), 0, 0.03), T(41))
add(FX, fade(saw_riser(T(96, 2.4) - T(94), 50, 74, g0=-36, g1=-16), 0, 0.03), T(94))
add(FX, fade(saw_riser(T(118, 1.5) - T(116), 50, 74, g0=-36, g1=-15), 0, 0.03), T(116))
# the "Du hebst mich" bars: reverse reverb swell of the vocal into the drop
for r, b0 in [(43, 1.5), (96, 2.4), (118, 1.5)]:
    i0 = src_beat(r, b0)
    sw = reverse_reverb(seg("vocals", i0, i0 + 2.6), room=0.9, tail=1.2)
    add(FX, fade(svf(sw, 400, "hp"), 0.3, 0.01), T(r + 1) - len(sw) / SR, db(-12))


# ----------------------------------------------------------------------------- synths
def chord_bus(r0, r1, fn, step=2):
    out = zeros(N)
    for k, (t0, t1, ch, drop) in enumerate(chord_spans(r0, r1, step)):
        add(out, fn((ch, drop), t1 - t0, k + 13 * r0), t0)
    return out


def vo(sp):
    """Voicing of a span (chord, drop): clashing tones out, root doubled if only one note would be left."""
    ch, drop = sp if isinstance(sp, tuple) else (sp, ())
    v = [m for m in VO[ch] if m % 12 not in drop]
    if len(v) < 3:
        r = [m for m in VO[ch] if m % 12 == TONES[ch][0]][:1] or VO[ch][:1]
        v = sorted(set(v + [r[0] + 12, r[0] - 12 if r[0] - 12 >= 45 else r[0] + 24]))
    return v


# supersaw chords (drops), hard sidechain
DROP_BARS = [(44, 62), (62, 78), (97, 110), (119, 136), (136, 144)]
SAW = zeros(N)
for r0, r1 in DROP_BARS:
    SAW += chord_bus(r0, r1, lambda sp, L, s: saw_chord(vo(sp), L, 7, 0.18, seed=s))
for r0, r1 in [(62, 78), (119, 136), (136, 144)]:
    SAW += 0.55 * chord_bus(r0, r1, lambda sp, L, s: saw_chord([m + 12 for m in vo(sp)], L, 5, 0.22, seed=900 + s))
saw_lp = Auto(N, 9000.0)
saw_lp.set(T(44), T(62), 5600)
saw_lp.set(T(62), T(78), 11000)
saw_lp.set(T(97), T(110), 6500)
saw_lp.set(T(119), T(136), 8000)
saw_lp.set(T(136), T(144), 11000)
SAW = svf(svf(SAW, 220, "hp", poles=2), saw_lp.v, "lp", q=0.8, poles=2)
SAW = pbproc(SAW, pb.Pedalboard([pb.Distortion(drive_db=4), pb.Chorus(rate_hz=0.6, depth=0.2, mix=0.3)]))
SAW = SAW / (np.abs(SAW).max() + 1e-9) * db(-9.5)
saw_gain = Auto(N, 0.0)
saw_gain.set(T(44), T(62), db(-1))
saw_gain.set(T(62), T(77, 2), 1.0)
saw_gain.set(T(97), T(109, 2.5), db(0))
saw_gain.set(T(119), T(136), db(0.5))
saw_gain.set(T(136), T(144), db(1))
SAW *= np.convolve(saw_gain.v, np.ones(220) / 220, "same")[:, None]

SPANS = chord_spans(0, END)


def span_at(t):
    for t0, t1, ch, drop in SPANS:
        if t0 - 1e-6 <= t < t1:
            return ch, drop
    return "Dm", frozenset()


# offbeat plucks (verse 1, pre 2 groove)
PLUCK = zeros(N)
for r in list(range(8, 35)) + list(range(89, 96)):
    for b in np.arange(0.5, 4, 1.0):
        add(PLUCK, pluck_chord([m + 12 for m in vo(span_at(T(r, b)))][:4], 0.2, seed=r * 7 + int(b)), T(r, b))
pl_lp = Auto(N, 9000.0)
pl_lp.set(T(8), T(12), 900, 5000, "ease")
pl_lp.set(T(12), T(19), 5000)
pl_lp.set(T(19), T(35), 7000)
PLUCK = svf(PLUCK, pl_lp.v, "lp", poles=2)
pl_g = Auto(N, 1.0)
pl_g.set(T(8), T(19), 0.6)
PLUCK *= pl_g.v[:, None]
PLUCK = PLUCK / (np.abs(PLUCK).max() + 1e-9) * db(-16)
add(DLY_SEND, PLUCK, 0, 0.35)


# lead: the sung melody (pyin) played by a supersaw lead, octave layer on top
def lead_line(r0, bars, src0, transpose=0, glide=0.025, gain=1.0):
    ev = melody_events(r0, bars, src0, transpose)
    t0 = T(r0)
    n = int(bars * BAR * SR) + int(0.5 * SR)
    midi = np.full(n, np.nan)
    amp = np.zeros(n)
    for t, L, m in ev:
        a = int((t - t0) * SR)
        e = min(n, a + int(L * SR))
        midi[a:e] = m
        Ln = e - a
        env = np.ones(Ln)
        at, rl = int(0.004 * SR), min(int(0.04 * SR), Ln // 3)
        env[:at] = np.linspace(0, 1, at)
        env[Ln - rl:] = np.linspace(1, 0, rl)
        amp[a:e] = np.maximum(amp[a:e], env)
    idx = np.arange(n)
    ok = ~np.isnan(midi)
    if not ok.any():
        return zeros(N), ev
    midi = np.interp(idx, idx[ok], midi[ok])
    k = int(glide * SR)
    midi = np.convolve(np.pad(midi, (k, k), mode="edge"), np.ones(k) / k, "same")[k:-k]
    f = mhz(midi)
    x = supersaw(f, n, 7, 0.14, seed=r0) + 0.45 * supersaw(2 * f, n, 5, 0.12, seed=r0 + 1)
    out = zeros(N)
    add(out, x * amp[:, None] * gain, t0)
    return out, ev


L1, EV_L1 = lead_line(62, 16, 383, 0)
L2, EV_L2 = lead_line(136, 8, 419, 0)
L3, _ = lead_line(119, 17, 383, 0, gain=0.28)           # soft double in the final chorus
LEAD = L1 + L2 + L3
LEAD = svf(svf(LEAD, 260, "hp", poles=2), 7800, "lp", q=0.9, poles=2)
LEAD = pbproc(LEAD, pb.Pedalboard([pb.Distortion(drive_db=6), pb.Gain(-6)]))
LEAD = LEAD / (np.abs(LEAD).max() + 1e-9) * db(-4.5)
add(DLY_SEND, LEAD, 0, 0.22)
add(REV_SEND, LEAD, 0, 0.25)

# screech: short calls in the lead drop where the lead rests
for r in (65, 73):
    n = int(1.5 * BEAT * SR)
    curve = np.concatenate([np.linspace(84, 79, n // 2), np.full(n - n // 2, 79)])
    add(FX, fade(screech(curve, n, seed=r), 0.003, 0.08), T(r, 2.5), db(-20))

# piano: hook line in the intro, chords in verse 1a / pre / breaks / outro, 8th arps in the drops
PIANO = zeros(N)
for t, L, m in melody_events(0, 8, 419, 0):
    add(PIANO, piano(m, min(2.5, L + 0.8), 0.7, seed=int(t * 100)), t, db(-9))
PIANO_CHORD_BARS = [(0, 8, -11), (8, 19, -9), (19, 35, -15), (35, 44, -9), (78, 89, -9), (110, 119, -8), (144, 151, -9)]
for r0, r1, g in PIANO_CHORD_BARS:
    for t0, t1, ch, drop in chord_spans(r0, r1):
        notes = voicing(ch, 50, 64, drop)[:4] + [bass_midi(ch, 38)]
        for m in notes:
            add(PIANO, piano(m, min(3.2, t1 - t0 + 0.6), 0.55, seed=m), t0, db(g - 4))
        if r0 in (35, 78, 110) and t1 - t0 >= 2 * BEAT:          # quarter-note pulse in the builds/breaks
            for tt in np.arange(t0 + BEAT, t1 - 1e-6, BEAT):
                for m in voicing(ch, 62, 74, drop)[:3]:
                    add(PIANO, piano(m, 0.6, 0.35, seed=m + 7), tt, db(g - 9))
for r0, r1 in [(44, 62), (97, 110), (119, 136)]:
    for r in range(r0, r1):
        for i, b in enumerate(np.arange(0, 4, 0.5)):
            ch, drop = span_at(T(r, b))
            arp = voicing(ch, 67, 81, drop)
            m = arp[(i * 2 + (i // 4)) % len(arp)]
            add(PIANO, piano(m, 0.5, 0.45, seed=m), T(r, b), db(-20))
add(REV_SEND, PIANO, 0, 0.22)

# pads + choir
PAD = zeros(N)
for r0, r1 in [(0, 8), (35, 44), (78, 89), (110, 119), (144, 152), (44, 62), (97, 110), (119, 136)]:
    PAD += chord_bus(r0, r1, lambda sp, L, s: saw_chord(vo(sp), L, 5, 0.11, attack=0.25, release=0.35, seed=300 + s))
pad_env = Auto(N, 0.0)
pad_env.set(0, T(8), 0.4, 1.0, "lin")
pad_env.set(T(35), T(44), 0.6, 1.0, "lin")
pad_env.set(T(44), T(62), 0.35)
pad_env.set(T(78), T(89), 1.0)
pad_env.set(T(97), T(110), 0.35)
pad_env.set(T(110), T(119), 1.0)
pad_env.set(T(119), T(136), 0.4)
pad_env.set(T(144), T(152), 1.0, 0.0, "lin")
PAD = svf(svf(PAD, 180, "hp", poles=2), 2000, "lp", q=0.7) * np.convolve(pad_env.v, np.ones(800) / 800, "same")[:, None]
PAD = pbproc(PAD, pb.Pedalboard([pb.Chorus(rate_hz=0.25, depth=0.35, centre_delay_ms=9, mix=0.5)]))
PAD = PAD / (np.abs(PAD).max() + 1e-9) * db(-15)

CHOIR = zeros(N)
for r0, r1, vow in [(78, 89, "o"), (110, 119, "o"), (119, 136, "a"), (136, 144, "a"), (4, 8, "o")]:
    CHOIR += chord_bus(r0, r1, lambda sp, L, s, vow=vow: choir([m + 12 for m in vo(sp)][:3], L, vow, 0.3, 0.5, seed=s))
ch_env = Auto(N, 0.0)
ch_env.set(T(4), T(8), 0.3, 0.8, "lin")
ch_env.set(T(78), T(89), 0.6, 1.0, "lin")
ch_env.set(T(110), T(119), 1.0)
ch_env.set(T(119), T(136), 0.7)
ch_env.set(T(136), T(144), 0.9)
CHOIR = CHOIR * np.convolve(ch_env.v, np.ones(800) / 800, "same")[:, None]
CHOIR = CHOIR / (np.abs(CHOIR).max() + 1e-9) * db(-16)
add(REV_SEND, CHOIR, 0, 0.5)


# sub bass where there is no kick but the harmony needs a floor (pre 1 start, breaks)
def sub_note(m, L):
    n = int(L * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * float(mhz(m)) * t) + 0.15 * np.sin(4 * np.pi * float(mhz(m)) * t)
    return fade(to_stereo(x), 0.04, 0.12)


for r0, r1 in [(35, 39), (110, 114), (0, 4)]:
    for t0, t1, ch, drop in chord_spans(r0, r1):
        add(SUB, sub_note(bass_midi(ch, 26 + 12), t1 - t0), t0, db(-15))

# ----------------------------------------------------------------------------- guitar (original band) automation
g_hp = Auto(N, 40.0)
g_lp = Auto(N, 20000.0)
g_gain = Auto(N, 0.0)
g_lp.set(0, T(8), 500, 6000, "ease")
g_gain.set(0, T(8), 0.55)
g_hp.set(T(8), T(19), 120)
g_gain.set(T(8), T(19), 2.2)
g_hp.set(T(19), T(35), 250)
g_gain.set(T(19), T(35), 1.2)
g_hp.set(T(35), T(39), 60)
g_hp.set(T(39), T(43), 60, 700, "ease")
g_gain.set(T(35), T(43, 1.5), 1.6)
g_gain.set(T(43, 1.5), T(44), 0.0)
g_hp.set(T(78), T(87), 40)
g_gain.set(T(78), T(87), 1.3)
g_hp.set(T(87), T(89), 40, 200)
g_gain.set(T(87), T(89), 1.1)
g_hp.set(T(89), T(96), 320)
g_gain.set(T(89), T(96, 2.4), 1.0)
g_gain.set(T(110), T(114), 1.5)
g_hp.set(T(114), T(118), 60, 600, "ease")
g_gain.set(T(114), T(118, 1.5), 1.3)
g_gain.set(T(144), T(152), 1.0)
g_hp.set(T(144), T(148), 220)
g_gain.v = np.convolve(g_gain.v, np.ones(300) / 300, "same")
GTR = svf(GTR, g_hp.v, "hp", poles=2)
GTR = svf(GTR, g_lp.v, "lp", q=0.8, poles=2)
brk = Auto(N, 0.0)
brk.set(T(78), T(89), 1.0)
brk.set(T(110), T(119), 1.0)
brk.set(T(144), T(152), 0.7)
wide = pbproc(GTR, pb.Pedalboard([pb.Chorus(rate_hz=0.4, depth=0.25, centre_delay_ms=9, feedback=0.0, mix=0.35)]))
GTR = GTR * (1 - brk.v[:, None]) + wide * brk.v[:, None]
add(REV_SEND, GTR * (0.05 + 0.25 * brk.v[:, None]) * g_gain.v[:, None], 0)
GTR *= g_gain.v[:, None]

# tape stop at the end of the lead drop
mute = Auto(N, 1.0)
mute.set(T(77, 3.6), T(78) - 0.01, 0.0)
mute.v = np.convolve(mute.v, np.ones(200) / 200, "same")


def _ts(x):
    return tape_stop(x, T(77, 2.0), T(77, 3.6), 1.6) * mute.v[:, None]


KICK, PERC, SAW, LEAD, PIANO, CHOP, PLUCK = (_ts(x) for x in (KICK, PERC, SAW, LEAD, PIANO, CHOP, PLUCK))
# the "Du hebst mich" stops: the voice nearly alone before each drop
for r, b0 in [(43, 1.5), (96, 2.4), (118, 1.5)]:
    st = Auto(N, 1.0)
    st.set(T(r, b0), T(r + 1) - 0.01, 0.08)
    st.v = np.convolve(st.v, np.ones(150) / 150, "same")
    PLUCK *= st.v[:, None]
    PAD *= (0.4 + 0.6 * st.v)[:, None]
    PIANO *= (0.3 + 0.7 * st.v)[:, None]
    TEKK *= st.v[:, None]
    SUB *= st.v[:, None]
# breath before drop 2 and the break: drop 2 ends on "brennt", the bridge starts with voice + piano
tease_lp = Auto(N, 160.0)
tease_lp.set(T(4), T(8), 150, 2500, "ease")
tease_lp.set(T(39), T(42), 160, 1500, "ease")
tease_lp.set(T(87), T(89), 140, 900, "ease")
tease_lp.set(T(114), T(117), 150, 1800, "ease")
KTEASE = svf(KTEASE, tease_lp.v, "lp", poles=4) * 0.32
k_lp = Auto(N, 20000.0)
k_lp.set(T(8), T(12), 900, 20000, "ease")
k_lp.set(T(144), T(148), 14000, 250, "exp")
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


# bleed gate: the separated voice carries a little guitar where nobody sings
ev = envelope(VOX, 0.005, 0.25)
p95 = np.percentile(ev[ev > 1e-5], 95)
lo_, hi_ = p95 * db(-44), p95 * db(-32)            # bleed sits ~40 dB under the singing
gate = np.clip((ev - lo_) / (hi_ - lo_), 0, 1)
gate = np.convolve(gate, np.ones(400) / 400, "same")
VOX = VOX * gate[:, None]
VOXD = deess(svf(VOX, 110, "hp", poles=2))
VOXP = pbproc(VOXD, pb.Pedalboard([
    pb.Compressor(threshold_db=-24, ratio=3.5, attack_ms=3, release_ms=80),
    pb.PeakFilter(cutoff_frequency_hz=280, gain_db=-2.5, q=0.9),
    pb.PeakFilter(cutoff_frequency_hz=3200, gain_db=3.0, q=0.7),
    pb.HighShelfFilter(cutoff_frequency_hz=10000, gain_db=2.5),
    pb.Compressor(threshold_db=-14, ratio=2.0, attack_ms=10, release_ms=120),
    pb.Gain(4.0),
]))
VOXP = VOXP + 0.2 * pbproc(VOXP, pb.Pedalboard([pb.HighpassFilter(700), pb.Distortion(drive_db=12), pb.Gain(-12)]))
vox_gain = Auto(N, 1.0)
vox_gain.set(T(119), T(136), db(-0.5))
VOXP *= np.convolve(vox_gain.v, np.ones(2000) / 2000, "same")[:, None]
key = envelope(VOXP, 0.01, 0.2)
key = np.clip(key / (np.percentile(key[key > 1e-3], 90) + 1e-9), 0, 1)
vrev = Auto(N, 0.12)
for a, b in [(35, 43), (78, 89), (110, 118)]:
    vrev.set(T(a), T(b), 0.3)
for r, b0 in [(43, 1.5), (96, 2.4), (118, 1.5)]:
    vrev.set(T(r, b0), T(r + 1), 0.45)
REV_SEND += VOXP * np.convolve(vrev.v, np.ones(2000) / 2000, "same")[:, None]
for r, b in [(61, 1.5), (109, 3.0), (135, 3.2), (34, 2.0), (88, 2.5)]:       # delay throws on phrase ends
    a, e = int(T(r, b) * SR), int(T(r, b + 0.8) * SR)
    w = np.linspace(0, 1, e - a)[:, None] ** 0.5
    DLY_SEND[a:e] += VOXP[a:e] * 0.6 * w
    REV_SEND[a:e] += VOXP[a:e] * 0.3 * w


def _dly(t):
    return pb.Pedalboard([pb.HighpassFilter(350), pb.LowpassFilter(6500), pb.Delay(delay_seconds=t, feedback=0.4, mix=1.0)])


DLY = zeros(N)
DLY[:, 0] = pbproc(DLY_SEND, _dly(0.75 * BEAT))[:, 0]
DLY[:, 1] = pbproc(DLY_SEND, _dly(1.0 * BEAT))[:, 1]
REV_IN = np.vstack([zeros(int(0.03 * SR)), REV_SEND + 0.25 * DLY])[:N]
REV = pbproc(REV_IN, pb.Pedalboard([pb.HighpassFilter(300), pb.Reverb(room_size=0.92, damping=0.4, wet_level=1.0, dry_level=0.0, width=1.0),
                                    pb.LowpassFilter(9000)]))
SPARK = SPARK + 0.5 * pbproc(svf(SPARK, 1500, "hp", poles=2), pb.Pedalboard([pb.Reverb(room_size=0.85, damping=0.2, wet_level=1.0, dry_level=0.0, width=1.0)]))

# ----------------------------------------------------------------------------- sidechain + carving
sc_music = sidechain(N, kick_hits, depth=0.6, tau=0.08, length=0.3)
sc_saw = sidechain(N, kick_hits, depth=0.85, tau=0.085, length=0.3)
sc_vox = sidechain(N, kick_hits, depth=0.08, tau=0.05)
sc_fx = sidechain(N, kick_hits, depth=0.45, tau=0.08)
GTR = GTR * sc_music[:, None]
SUB = SUB * sc_music[:, None]
PAD = PAD * sc_music[:, None]
PLUCK = PLUCK * sc_saw[:, None]
SAW = SAW * sc_saw[:, None]
CHOIR = CHOIR * (0.5 + 0.5 * sc_music)[:, None]
PIANO = PIANO * (0.55 + 0.45 * sc_music)[:, None]
LEAD = LEAD * (0.5 + 0.5 * sc_music)[:, None]
CHOP = CHOP * sc_vox[:, None]
VOXP = VOXP * sc_vox[:, None]
REV = REV * (0.5 + 0.5 * sc_fx)[:, None]
DLY = DLY * sc_fx[:, None]

GTR = duck_band(GTR, key, 0.6)
SAW = duck_band(SAW, key, 0.7)
PAD = duck_band(PAD, key, 0.4)
CHOIR = duck_band(CHOIR, key, 0.5)
PIANO = duck_band(PIANO, key, 0.4, fc=2600)
PLUCK = duck_band(PLUCK, key, 0.5)
LEAD = duck_band(LEAD, key, 0.5)
KICK = pbproc(KICK, pb.Pedalboard([pb.HighpassFilter(28), pb.Distortion(drive_db=2), pb.Gain(-2)]))
KICK = duck_band(KICK, key, 0.55, fc=2200, q=0.6)
KICK += pbproc(KTEASE, pb.Pedalboard([pb.HighpassFilter(28)]))
TEKK = duck_band(svf(TEKK, 45, "hp", poles=2), key, 0.4, fc=1500)
RBASS = duck_band(svf(RBASS, 30, "hp", poles=2), key, 0.5, fc=2000)
FX = FX * (sc_fx[:, None] * 0.4 + 0.6)
FX = duck_band(FX, key, 0.5)
PERC = duck_band(svf(PERC, 300, "hp", poles=2), key, 0.4, fc=2000)
SPARK = duck_band(SPARK, key, 0.3, fc=4000)

# ----------------------------------------------------------------------------- mix
LEVELS = dict(kick=-2.0, tekk=0.0, rbass=-1.0, gtr=-3.0, pad=0.0, choir=-1.0, saw=9.0, lead=-0.5,
              pluck=3.0, piano=-1.0, sub=-4.0, vox=8.0, chop=1.0, dly=-8.0, rev=-6.0, perc=0.0, fx=-1.5, spark=-2.0)
buses = dict(kick=KICK, tekk=TEKK, rbass=RBASS, gtr=GTR, pad=PAD, choir=CHOIR, saw=SAW, lead=LEAD, pluck=PLUCK,
             piano=PIANO, sub=SUB, vox=VOXP, chop=CHOP, dly=DLY, rev=REV, perc=PERC, fx=FX, spark=SPARK)
mix = sum(buses[k] * db(LEVELS[k]) for k in buses)
np.save("work/mix.npy", mix.astype(np.float32))
groups = dict(kick=["kick", "tekk", "rbass", "sub"], music=["gtr", "pad", "choir", "saw", "lead", "pluck", "piano"],
              vocals=["vox", "chop"], love=["spark"], fx=["dly", "rev", "perc", "fx"])
groups.update({k: [k] for k in ["saw", "lead", "gtr", "piano", "pad", "choir", "pluck", "tekk", "rbass", "perc", "spark"]})
groups["kickonly"] = ["kick"]
for g, ks in groups.items():
    sf.write(f"work/bus_{g}.wav", sum(buses[k] * db(LEVELS[k]) for k in ks).astype(np.float32), SR, subtype="FLOAT")
json.dump({"bpm": BPM, "beat_s": BEAT, "bar_s": BAR, "beats_per_bar": 4, "offset_s": OFF,
           "sections": [[s[0], s[1], s[2], s[3]] for s in SECTIONS],
           "lead1_notes": [[round(t, 3), round(L, 3), m] for t, L, m in EV_L1],
           "kick_hits": [round(t, 4) for t, d in kick_hits if d >= 1.0]},
          open("work/arrangement.json", "w"), indent=1)
print(f"rendered premaster {mix.shape[0] / SR:.1f} s, peak {np.abs(mix).max():.2f}, {BPM:.2f} BPM")
