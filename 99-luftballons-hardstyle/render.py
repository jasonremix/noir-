"""ZAEVEN - 99 Luftballons (Melodic Hardstyle Remix) - full render (premaster + buses).

Usage: python3 render.py      (needs work/{i,b,e}_*.wav from warp.py and work/mel_*16.npy from melody.py)

The original (E major) has three tempo regions; warp.py put each on the 150 BPM grid without touching the pitch:
  intro verse   (free, ~150 BPM)   intro bar k  -> Si(k)   one original bar = one remix bar, voice at natural speed
  band verses   (193 BPM)          band beat i  -> Sb(i)   one original beat = one remix beat (stretch 1.29)
  closing verse (free, ~150 BPM)   end bar k    -> Se(k)
All sections use the song's own progression E - F#m - A - B (one chord per bar); every section starts on E.

Remix bars R (4 beats = 1.6 s, R0 at 0.5 s):
  R0-4     intro      atmosphere: drone, air, radar ping; piano + "radio" voice preview the hook
  R4-21    intro      original intro keys (filtered) + the intro verse (voice at natural tempo)
  R21      turn       B held, verse pickup
  R22-38   verse      first band verse: pulse kick, offbeat sub, arps, hats, rim, shaker
  R38-50   build      third band verse, lines 1-4; kick tease, snare roll, chops, risers, breath
  R50-70   DROP 1     R50-58 lead plays the hook melody; R58-66 voice (fourth band verse, lines 5-8);
                      R66-70 lead reprise, screech, tape stop
  R70-86   breakdown  closing verse bars 1-8, a cappella over a drone, then piano plays the hook, strings, choir
  R86-94   build 2    closing verse bars 9-16, saws open, roll, breath on its last word
  R94-114  FINAL DROP R94-102 lead (octaves, thirds, choir); R102-110 voice (first band verse, lines 1-2 and 7-8)
                      + lead double; R110-114 lead + the repeated title line
  R114-122 outro      kick filter closes, piano hook, the intro's title words far away, last hit at R122
"""
import json
import numpy as np
import soundfile as sf
import pedalboard as pb
from fxlib import *
from synths import (hardkick, supersaw, saw_chord, pluck_chord, bell, choir, screech, mhz, reverse_bass, piano,
                    music_box, sparkle, strings, drone, air, radar_ping, synth_bass, pulse_kick, shaker, rim)

WJ = json.load(open("work/warp.json"))
BEAT, BAR = WJ["beat_s"], WJ["bar_s"]
BPM = 60.0 / BEAT
OFF = 0.5
END = 122
N = int((OFF + END * BAR + 8.0) * SR)


def T(r, b=0.0):
    """Remix time (s) of bar r, beat b."""
    return OFF + (4 * r + b) * BEAT


def Si(k, b=0.0):
    return WJ["intro_t0"] + (4 * k + b) * BEAT


def Sb(i):
    return WJ["band_t0"] + i * BEAT


def Se(k, b=0.0):
    return WJ["end_t0"] + (4 * k + b) * BEAT


SECTIONS = [("intro", 0, 21), ("turn", 21, 22), ("verse", 22, 38), ("build", 38, 50), ("drop1", 50, 70),
            ("breakdown", 70, 86), ("build2", 86, 94), ("final", 94, 114), ("outro", 114, 122), ("end", 122, 125)]


def section(r):
    for s in SECTIONS:
        if s[1] <= r < s[2]:
            return s[0]
    return "end"


# ----------------------------------------------------------------------------- harmony (E major, original key)
CYCLE = ["E", "F#m", "A", "B"]
TONES = {"E": (4, 8, 11), "F#m": (6, 9, 1), "A": (9, 1, 4), "B": (11, 3, 6), "Bsus": (11, 4, 6)}
ADD = {"E": 6, "F#m": 4, "A": 11, "B": 1, "Bsus": 1}       # colour tone: E add9, F#m7, A add9, B add9
VO = {"E": [59, 64, 68, 71], "F#m": [57, 61, 66, 69], "A": [57, 61, 64, 69], "B": [59, 63, 66, 71],
      "Bsus": [59, 64, 66, 71]}


def chord(r):
    r = int(np.floor(r))
    if r < 4:
        return CYCLE[r % 4]
    if r == 4:
        return "E"
    if r < 21:
        return CYCLE[(r - 5) % 4]
    if r == 21:
        return "B"
    return CYCLE[(r - 22) % 4]


def chord_at(r, b=0.0):
    """Harmony on beat b of bar r: the second half of every B bar is Bsus4 - the voice holds E over it at the
    ends of the lines, and the hook lands on E there too."""
    ch = chord(r)
    return "Bsus" if ch == "B" and b >= 2 - 1e-9 else ch


def kick_midi(ch):
    return 28 + (TONES[ch][0] - 4) % 12          # E1 F#1 A1 B1


def bass_midi(ch, lo=40):
    return lo + (TONES[ch][0] - lo) % 12


# ----------------------------------------------------------------------------- stems
def declick(x, k=10.0, floor=0.02, half=64, fade=32, lp_hz=800):
    """Single-sample discontinuities in a separated/stretched stem (2nd difference > k x its local mean): the
    ~3 ms around each is crossfaded to a low-passed copy. QC found four in the intro vocal, one in the band part."""
    from scipy.signal import butter, sosfiltfilt
    d2 = np.abs(np.diff(x, 2, axis=0)).max(1)
    loc = np.convolve(d2, np.ones(2048) / 2048, "same") + 1e-6
    hits = np.where((d2 > k * loc) & (d2 > floor))[0] + 1
    hits = hits[(hits > half) & (hits < len(x) - half)]
    if not len(hits):
        return x
    y = x.copy()
    lp = sosfiltfilt(butter(4, lp_hz, "low", fs=SR, output="sos"), x, axis=0)
    ramp = np.sin(np.linspace(0, np.pi / 2, fade)) ** 2
    m = np.ones(2 * half)
    m[:fade], m[-fade:] = ramp, ramp[::-1]
    for h in hits:
        a = h - half
        y[a:a + 2 * half] = x[a:a + 2 * half] * (1 - m[:, None]) + lp[a:a + 2 * half] * m[:, None]
    return y.astype(np.float32)


ST = {}
for tag in ("i", "b", "e"):
    ST[tag] = {n: to_stereo(sf.read(f"work/{tag}_{n}.wav")[0]) for n in ["vocals", "other", "bass", "drums"]}
    ST[tag]["vocals"] = declick(ST[tag]["vocals"])
MEL = {"i": np.load("work/mel_i16.npy"), "b": np.load("work/mel_b16.npy"), "e": np.load("work/mel_e16.npy")}
MT0 = {"i": WJ["intro_t0"], "b": WJ["band_t0"], "e": WJ["end_t0"]}


def seg(tag, stem, t0, t1):
    x = ST[tag][stem]
    return x[max(0, int(round(t0 * SR))):int(round(t1 * SR))]


def quiet(tag, t_lo, t_hi, stem="vocals"):
    """Quietest 20 ms point of a stem between t_lo and t_hi (s): the cut point between two sung lines."""
    x = ST[tag][stem][int(t_lo * SR):int(t_hi * SR)].mean(1)
    w = int(0.02 * SR)
    e = np.convolve(x ** 2, np.ones(w) / w, "same")
    return t_lo + int(np.argmin(e[w:-w]) + w) / SR


# vocal takes: (tag, src from, src to, remix time of src_anchor, src_anchor, fade in, fade out)
TAKES = []
MEL_R = np.full(END * 16 + 64, np.nan)           # sung melody on the remix grid (16ths), for clash checks


def take(bus, tag, s0, s1, anchor_src, anchor_dst, fin=0.02, fout=0.08, gain=1.0):
    x = fade(seg(tag, "vocals", s0, s1), fin, fout)
    at = anchor_dst + (s0 - anchor_src)
    add(bus, x, at, gain)
    TAKES.append((tag, s0, s1, at))
    mel = MEL[tag]
    for idx in range(int(np.ceil((s0 - MT0[tag]) / 0.1)), int((s1 - MT0[tag]) / 0.1)):
        if 0 <= idx < len(mel):
            q = int(round((at + (MT0[tag] + idx * 0.1 - s0) - OFF) / 0.1))
            if 0 <= q < len(MEL_R):
                MEL_R[q] = mel[idx]
    return at


names = ["KICK", "KTEASE", "PULSE", "VBASS", "SUB", "SBASS", "SAW", "LEAD", "ARP", "PIANO", "PAD", "STR", "CHOIR",
         "ATMOS", "KEYS", "VOX", "CHOP", "PERC", "FX"]
B_ = {k: zeros(N) for k in names}
(KICK, KTEASE, PULSE, VBASS, SUB, SBASS, SAW, LEAD, ARP, PIANO, PAD, STR, CHOIR, ATMOS, KEYS, VOX, CHOP, PERC,
 FX) = (B_[k] for k in names)
REV_MUS, REV_VOX, REV_CHOP = zeros(N), zeros(N), zeros(N)        # reverb sends (kept apart for the instrumentals)
DLY_MUS, DLY_VOX, DLY_CHOP = zeros(N), zeros(N), zeros(N)
kick_hits = []

# ----------------------------------------------------------------------------- the voice (original takes)
# intro verse, one take: lead-in bar (pickup) .. intro bar 16, tail into the turn bar
take(VOX, "i", Si(0, 1.5), Si(17, 2.0), Si(0), T(4), 0.15, 0.9)
# first band verse: from its pickup (band beat 133.77) to the end of line 8
v2a = quiet("b", Sb(132.6), Sb(133.7))
take(VOX, "b", v2a, Sb(199.0), Sb(134), T(22), 0.01, 0.6)
# build: third band verse, lines 1-4, cut before the pickup of line 5
v3a = quiet("b", Sb(228.4), Sb(229.4))
v3b = quiet("b", Sb(260.2), Sb(261.0))
take(VOX, "b", v3a, v3b, Sb(230), T(38), 0.01, 0.25)
# drop 1, second half: fourth band verse, lines 5-8
v4a = quiet("b", Sb(421.2), Sb(421.9))          # the pause before the line (QC: 420.4-421.1 caught a word's tail)
v4b = quiet("b", Sb(453.2), Sb(455.0))
take(VOX, "b", v4a, v4b, Sb(422), T(58), 0.01, 0.35)
# breakdown: closing verse bars 1-8 (bars 5-8 a cappella)
e1b = quiet("e", Se(8, 2.0), Se(8, 3.4))
take(VOX, "e", Se(1, 0.0), e1b, Se(1), T(70), 0.05, 0.4)
# build 2: closing verse bars 9-16, the last word's tail rings into the drop
take(VOX, "e", e1b + 0.12, Se(17, 2.4), Se(9), T(86), 0.04, 1.2)   # legato join: start on the next onset
# final drop: first band verse lines 1-2 and 7-8, then fourth band verse line 9 (the repeated title line)
f1b = quiet("b", Sb(148.6), Sb(149.6))
take(VOX, "b", v2a, f1b, Sb(134), T(102), 0.01, 0.2)
f2a = quiet("b", Sb(180.9), Sb(181.6))
take(VOX, "b", f2a, Sb(198.6), Sb(182), T(106), 0.01, 0.5)
f3a = quiet("b", Sb(458.6), Sb(459.6))
take(VOX, "b", f3a, Sb(470.5), Sb(462), T(112), 0.01, 0.8)

# ----------------------------------------------------------------------------- vocal chops
NEUN_LB = fade(seg("b", "vocals", Sb(133.72), Sb(139.3)), 0.004, 0.12)     # the title line, 4 beats
LB = fade(seg("b", "vocals", Sb(136.92), Sb(139.3)), 0.004, 0.12)          # its last word
NEUN = fade(seg("b", "vocals", Sb(133.72), Sb(134.45)), 0.003, 0.02)       # its first syllable
LUFT = fade(seg("b", "vocals", Sb(136.92), Sb(137.45)), 0.003, 0.03)       # first syllable of the last word
VON99 = fade(seg("i", "vocals", Si(4, 2.2), Si(6, 0.6)), 0.05, 0.6)        # the title words from the intro verse


def chop_at(x, t, kind="dry", gain=1.0, dly=0.3, rev=0.25):
    if kind == "radio":
        x = svf(svf(x, 650, "hp"), 3200, "lp") * 1.6
        x = np.tanh(2.0 * x) / 2.0 * 1.6
    if kind == "far":
        x = svf(svf(x, 350, "hp"), 4200, "lp")
    add(CHOP, x, t, gain)
    add(DLY_CHOP, x, t, dly * gain)
    add(REV_CHOP, x, t, rev * gain)


def stutter(x, r, b0, b1, step, gain=0.8, pitch_up=0.0):
    bs = np.arange(b0, b1 - 1e-9, step)
    for i, b in enumerate(bs):
        p = pitch_up * i / max(1, len(bs) - 1)
        piece = resample_pitch(x, p) if p else x
        piece = piece[:int(step * BEAT * SR * 0.85)]
        add(CHOP, fade(piece, 0.002, 0.008), T(r, b), gain)


chop_at(NEUN_LB, T(0, -0.28), "radio", 0.55, 0.35, 0.5)          # intro: the hook as a memory, from a radio
chop_at(NEUN_LB, T(46, -0.28), "dry", 0.75, 0.45, 0.3)           # build: hook call after line 4
chop_at(LB, T(47, 0.0), "radio", 0.6, 0.4, 0.3)
chop_at(LB, T(47, 2.0), "radio", 0.6, 0.4, 0.3)
chop_at(LB, T(48, 0.0), "dry", 0.7, 0.35, 0.25)
stutter(NEUN, 48, 2.0, 4.0, 0.5, 0.55)
stutter(NEUN, 49, 0.0, 2.0, 0.25, 0.6, 2.0)
chop_at(LUFT, T(49, 2.0), "dry", 0.7, 0.8, 0.8)                  # the last word before the breath
for r in (51, 55):                                               # drop 1 lead: answers in the lead's rests
    chop_at(LB, T(r, 2.55), "radio", 0.5, 0.45, 0.25)
stutter(LUFT, 69, 0.0, 2.0, 0.25, 0.5, 3.0)                      # into the tape stop
for r in (97, 101):
    chop_at(LB, T(r, 2.55), "dry", 0.5, 0.45, 0.3)
chop_at(LB, T(99, 2.55), "radio", 0.45, 0.45, 0.3)
chop_at(VON99, T(118, 0.0), "far", 0.55, 0.5, 1.0)              # outro memory
chop_at(LB, T(122, 0.1), "far", 0.45, 0.7, 1.4)                  # over the last hit

# ----------------------------------------------------------------------------- melody (from the voice)
SCALE = {4, 6, 8, 9, 11, 1, 3}                                   # E major


def snap(x):
    m = int(round(x))
    if m % 12 in SCALE:
        return m
    return min((m - 1, m + 1), key=lambda c: (c % 12 not in SCALE, abs(c - x)))


# The hook as a lead would play it: transcribed from the measured 8ths of all twelve verse lines of the band part
# (consensus per 8th; pyin alone merges repeated syllables on one pitch into one long note).
# Two 2-bar lines: A over E - F#m (the title line), B over A - B (the answer line, landing on E).
FS, E5, GS, CS, A5 = 78, 76, 80, 73, 81
HOOK_A = [(0, .5, FS), (.5, .5, FS), (1, .5, FS), (1.5, .5, E5), (2, .5, E5), (2.5, .5, FS), (3, .5, GS), (3.5, .5, GS),
          (4, .5, FS), (4.5, .5, FS), (5, .5, E5), (5.5, 1.75, CS), (7.5, .5, A5)]
HOOK_B = [(0, .5, A5), (.5, .5, A5), (1, .5, A5), (1.5, .5, A5), (2, .5, A5), (2.5, .5, A5), (3, .5, A5), (3.5, .5, GS),
          (4, .5, A5), (4.5, .5, GS), (5, .5, GS), (5.5, .5, FS), (6, 2.0, E5)]


def hook(r0, lines, transpose=0, cut=None, last_pickup=True):
    """[(time, length s, midi)] for the hook lines ("A"/"B" per 2 bars) from bar r0."""
    ev = []
    for k, ln in enumerate(lines):
        pat = HOOK_A if ln == "A" else HOOK_B
        if ln == "A" and not last_pickup and k == len(lines) - 1:
            pat = pat[:-1]
        for o, L, m in pat:
            ev.append((T(r0 + 2 * k, o), L * BEAT, m + transpose))
    if cut is not None:
        ev = [(t, min(L, cut - t), m) for t, L, m in ev if t < cut - 0.02]
    return ev


# ----------------------------------------------------------------------------- clash check against the voice
def clash_pcs(ch, t0, t1):
    """Chord tones (not the root) a semitone from a note the voice holds in [t0, t1) - left out of the voicings."""
    a, b = int(round((t0 - OFF) / 0.1)), int(round((t1 - OFF) / 0.1))
    v = MEL_R[max(0, a):max(0, b)]
    v = v[np.isfinite(v)]
    if len(v) < 3:
        return frozenset()
    pcs = np.array([snap(x) for x in v]) % 12
    held = {p for p in set(pcs) if np.mean(pcs == p) >= 0.25}
    tones = list(TONES[ch][1:]) + [ADD[ch]]
    return frozenset(t for t in tones if any((t - p) % 12 in (1, 11) for p in held))


def spans(r0, r1, step=2):
    """[(t0, t1, chord, drop)] for bars r0..r1, read every `step` beats and merged."""
    out = []
    for u in range(int(4 * r0), int(4 * r1), step):
        r, b = divmod(u, 4)
        ch = chord_at(r, b)
        if out and out[-1][2] == ch:
            out[-1][1] = T(r, b + step)
        else:
            out.append([T(r, b), T(r, b + step), ch])
    return [(t0, t1, ch, clash_pcs(ch, t0, t1)) for t0, t1, ch in out]


def vo(ch, drop, base=None, colour=False):
    v = [m for m in (base or VO[ch]) if m % 12 not in drop]
    if colour and ADD[ch] not in drop:
        v.append(max(m for m in range(60, 76) if m % 12 == ADD[ch]))
    if len(v) < 3:
        root = [m for m in (base or VO[ch]) if m % 12 == TONES[ch][0]][:1] or (base or VO[ch])[:1]
        v = sorted(set(v + [root[0] + 12]))
    return sorted(v)


def voicing(ch, lo, hi, drop=(), colour=False):
    pcs = set(TONES[ch]) | ({ADD[ch]} if colour else set())
    return [m for m in range(lo, hi + 1) if m % 12 in pcs and m % 12 not in drop]


def chord_bus(r0, r1, fn, step=2):
    out = zeros(N)
    for k, (t0, t1, ch, drop) in enumerate(spans(r0, r1, step)):
        add(out, fn(ch, drop, t1 - t0, k + 13 * int(r0)), t0)
    return out


SPANS = spans(0, END + 1)


def span_at(t):
    for t0, t1, ch, drop in SPANS:
        if t0 - 1e-6 <= t < t1:
            return ch, drop
    return "E", frozenset()


# ----------------------------------------------------------------------------- kicks
KB = {}


def kick_sample(ch, L, kind="hard"):
    m = kick_midi(ch)
    key = (kind, m, round(L, 3))
    if key not in KB:
        KB[key] = hardkick(m, L, drive=7.5 if kind == "hard" else 6.0, seed=m)
    return KB[key]


FULL = [0, 1, 2, 3]
END4 = [0, 1, 2, 2.5, 3, 3.5]
END8 = [0, 1, 2, 2.5, 3, 3.25, 3.5, 3.75]
KPLAN = {}                                                   # bar -> (beats, tag) ; tag None = full kick
for r in range(38, 46):
    KPLAN[r] = (FULL, "tease")
KPLAN[46] = (FULL, "tease")
KPLAN[47] = (FULL, "tease")
KPLAN[48] = ([i * 0.5 for i in range(8)], "build")
KPLAN[49] = ([i * 0.25 for i in range(8)], "build")          # 16ths up to beat 2, then the breath
for r in range(50, 70):
    p = (r - 50) % 8
    KPLAN[r] = (END8 if p == 7 else END4 if p == 3 else FULL, None)
KPLAN[69] = ([0, 1, 2], None)                                # the tape stop takes the rest of the bar
for r in range(82, 86):
    KPLAN[r] = (FULL, "tease")
for r in range(86, 90):
    KPLAN[r] = (FULL, "tease")
for r in (90, 91):
    KPLAN[r] = (FULL, "build")
KPLAN[92] = ([i * 0.5 for i in range(8)], "build")
KPLAN[93] = ([i * 0.25 for i in range(4)], "build")          # 16ths up to beat 1: the last word alone, then the drop
for r in range(94, 114):
    p = (r - 94) % 8
    KPLAN[r] = (END8 if p == 7 else END4 if p == 3 else FULL, None)
for r in range(114, 118):
    KPLAN[r] = (END4 if r == 117 else FULL, None)

for r, (beats, tag) in sorted(KPLAN.items()):
    hits = [T(r, b) for b in beats]
    nxt = hits[1:] + [T(r + 1)]
    if tag == "build" or r == 69:
        nxt[-1] = min(nxt[-1], hits[-1] + (hits[-1] - hits[-2] if len(hits) > 1 else BEAT))
    for b, t, tn in zip(beats, hits, nxt):
        L = min(BEAT - 0.004, tn - t - 0.003)
        k = kick_sample(chord(r), round(L, 3))
        g = 1.0 if b % 1 == 0 else 0.84
        add(KTEASE if tag == "tease" else KICK, k, t, g)
        kick_hits.append((t, 0.35 if tag == "tease" else 1.0))
FINAL_KICK = fade(hardkick(kick_midi("E"), 2.2, drive=8, seed=99), 0, 0.9)
add(KICK, FINAL_KICK, T(122), 1.0)
kick_hits.append((T(122), 1.0))

# verse pulse: soft round kick on 1 and 3 (first half), on every beat (second half)
PK = pulse_kick()
for r in range(22, 38):
    for b in ([0, 2] if r < 30 else [0, 1, 2, 3]):
        if r == 37 and b == 3:
            continue
        add(PULSE, PK, T(r, b), 1.0 if b in (0, 2) else 0.75)
        kick_hits.append((T(r, b), 0.25))

# verse bass: offbeat sub plucks (8ths between the pulses) - "dezenter Bass" with movement
VB = {}
for r in range(22, 38):
    for b in np.arange(0.5, 4, 1.0):
        if r == 37 and b > 2:
            continue
        m = bass_midi(chord(r), 28)
        if m not in VB:
            n = int(0.33 * SR)
            t = np.arange(n) / SR
            f = float(mhz(m))
            x = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t) + 0.08 * np.sin(6 * np.pi * f * t)
            env = np.clip(t / 0.006, 0, 1) * np.exp(-t / 0.16) * np.clip((0.33 - t) / 0.03, 0, 1)
            VB[m] = to_stereo(np.tanh(1.6 * x * env))
        add(VBASS, VB[m], T(r, b), 1.0 if r >= 30 else 0.8)

# ----------------------------------------------------------------------------- percussion
OH, CHH, CR, SN = open_hat(), closed_hat(), crash(), snare()
SH = [shaker(seed=k) for k in range(4)]
RIM = rim()


def clap():
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    x = zeros(n)
    for i, d in enumerate([0, 0.009, 0.018, 0.026]):
        a = int(d * SR)
        x[a:] += svf(noise(n - a), 1300, "bp", q=0.9, poles=2) * env_exp(n - a, 0.012 if i < 3 else 0.11)
    x += 0.25 * to_stereo(np.sin(2 * np.pi * 210 * t) * np.exp(-t / 0.03))
    return fade(x / np.abs(x).max(), 0, 0.02)


CLAP = clap()
DROPS = ("drop1", "final")
for r, (beats, tag) in KPLAN.items():
    s = section(r)
    if tag is not None and s != "build2":
        continue
    if tag is not None and r < 90:
        continue
    for b in range(4):
        add(PERC, OH, T(r, b + 0.5), db(-16 if s in DROPS else -19))
        if b % 2 == 1:
            add(PERC, CLAP, T(r, b), db(-8.5 if s in DROPS else -11))
    if s == "final" or s == "outro":
        for q in range(16):
            if q % 2:
                add(PERC, CHH, T(r, q * 0.25), db(-23))
# verse: hats, rim, shaker, soft claps late
for r in range(22, 38):
    for b in range(4):
        add(PERC, CHH, T(r, b + 0.5), db(-17 if r < 30 else -14))
        if b % 2 == 1 and r >= 26:
            add(PERC, RIM, T(r, b), db(-16))
        if b % 2 == 1 and r >= 34:
            add(PERC, CLAP, T(r, b), db(-12))
    if r >= 30:
        for q in range(16):
            add(PERC, SH[q % 4], T(r, q * 0.25), db(-23 + (3 if q % 2 else 0)))
# build: hats come in with the tease
for r in range(42, 48):
    for b in range(4):
        add(PERC, OH, T(r, b + 0.5), db(-21))

CRASHES = [(4, -16), (22, -12), (30, -14), (38, -10), (50, -4), (54, -10), (58, -7), (62, -10), (66, -7), (70, -9),
           (78, -12), (86, -10), (90, -12), (94, -3), (98, -9), (102, -6), (106, -9), (110, -7), (114, -6), (122, -4)]
for r, g in CRASHES:
    add(PERC, CR, T(r), db(g))
for r in [22, 38, 50, 70, 86, 94, 114]:
    rc = reverse_fx(crash(BAR * 0.6, 0.6))
    add(FX, rc, T(r) - len(rc) / SR, db(-15))
for r, g in [(50, -2), (70, -6), (94, -1), (122, -2), (22, -14)]:
    add(FX, impact(), T(r), db(g))
add(FX, downlifter(2 * BAR), T(70), db(-7))
add(FX, downlifter(2 * BAR, g0=-10), T(114, 2), db(-9))
add(FX, downlifter(3 * BAR, g0=-6), T(122), db(-4))


def snare_roll(plan, stop, g0=-30, g1=-10):
    ev = []
    for r, step in plan:
        b = 0.0
        while b < 4 - 1e-9:
            if T(r, b) < stop - 1e-6:
                ev.append(T(r, b))
            b += step
    n = len(ev)
    for i, t in enumerate(ev):
        p = i / max(1, n - 1)
        s = snare(body_hz=180 * 2 ** (p * 9 / 12))
        add(PERC, svf(s, 150 + 900 * p, "hp", poles=2), t, db(g0 + (g1 - g0) * p))


snare_roll([(44, 1), (45, 1), (46, 0.5), (47, 0.5), (48, 0.25), (49, 0.125)], T(49, 2.0), -32, -10)
snare_roll([(88, 1), (89, 1), (90, 0.5), (91, 0.5), (92, 0.25), (93, 0.125)], T(93, 1.0), -32, -9)
snare_roll([(84, 1), (85, 0.5)], T(86), -38, -24)
snare_roll([(36, 1), (37, 0.5)], T(37, 3.5), -36, -22)
for r0, r1, g0, g1 in [(45, 49.5, -38, -12), (89, 93.25, -36, -10), (17, 21.9, -44, -24), (35, 38, -40, -22),
                       (82, 86, -42, -22)]:
    add(FX, fade(noise_riser(T(r1) - T(r0), g0=g0, g1=g1), 0, 0.03), T(r0))
add(FX, fade(saw_riser(T(49, 2.0) - T(47), 52, 76, g0=-38, g1=-16), 0, 0.03), T(47))
add(FX, fade(saw_riser(T(93, 1.0) - T(91), 52, 76, g0=-36, g1=-14), 0, 0.03), T(91))
# the breath before the drops: a reverse-reverb swell of the voice
sw = reverse_reverb(LB, room=0.92, tail=1.4)
add(FX, fade(svf(sw, 400, "hp"), 0.3, 0.01), T(50) - len(sw) / SR, db(-10))
fl = seg("e", "vocals", Se(16, 1.0), Se(16, 3.5))
sw2 = reverse_reverb(fl, room=0.92, tail=1.4)
add(FX, fade(svf(sw2, 400, "hp"), 0.3, 0.01), T(94) - len(sw2) / SR, db(-12))

# ----------------------------------------------------------------------------- atmosphere (cinematic textures)
add(ATMOS, drone(28 + 12, T(9) - T(0) + 2.0, seed=1), T(0), db(-4))
add(ATMOS, air(T(14) - T(0), seed=1), T(0), db(-14))
add(ATMOS, drone(28 + 12, T(78) - T(73) + 2.0, seed=2), T(73), db(-3))      # a cappella part: open fifth E-B
add(ATMOS, air(T(86) - T(70), seed=2), T(70), db(-15))
add(ATMOS, drone(28 + 12, T(124) - T(117), seed=3), T(117), db(-5))
add(ATMOS, air(T(124) - T(114), seed=3), T(114), db(-15))
PING = radar_ping(88)
for t, g in [(T(0, 0.0), -12), (T(2, 0.0), -15), (T(74, 0.0), -16), (T(76, 0.0), -18), (T(120, 0.0), -16)]:
    add(ATMOS, PING, t, db(g))
    add(DLY_MUS, to_stereo(PING), t, db(g) * 0.8)

# ----------------------------------------------------------------------------- original intro keys (nostalgia)
KEYS_SRC = seg("i", "other", Si(0, 0.0), Si(17, 0.0))
add(KEYS, fade(KEYS_SRC, 0.6, 0.3), T(4), 1.0)
k_lp = Auto(N, 3800.0)
k_lp.set(T(4), T(12), 2200, 5200, "exp")
KEYS = svf(svf(KEYS, 240, "hp", poles=2), k_lp.v, "lp", q=0.7, poles=2)
KEYS = pbproc(KEYS, pb.Pedalboard([pb.Chorus(rate_hz=0.35, depth=0.3, centre_delay_ms=8, mix=0.4)]))
add(REV_MUS, KEYS, 0, 0.25)

# ----------------------------------------------------------------------------- synths
# supersaw chords: drops, final build swell
SAWS = zeros(N)
for r0, r1 in [(50, 70), (94, 114), (86, 94), (114, 116), (42, 50)]:
    SAWS += chord_bus(r0, r1, lambda ch, d, L, s: saw_chord(vo(ch, d), L, 7, 0.18, seed=s))
for r0, r1 in [(50, 58), (94, 114)]:
    SAWS += 0.5 * chord_bus(r0, r1, lambda ch, d, L, s: saw_chord([m + 12 for m in vo(ch, d)], L, 5, 0.22, seed=900 + s))
saw_lp = Auto(N, 9000.0)
saw_lp.set(T(50), T(58), 10000)
saw_lp.set(T(58), T(66), 5200)
saw_lp.set(T(66), T(70), 9500)
saw_lp.set(T(86), T(93, 1.0), 500, 7000, "ease")
saw_lp.set(T(42), T(49, 2.0), 400, 6000, "ease")
saw_lp.set(T(94), T(102), 12000)
saw_lp.set(T(102), T(110), 7000)
saw_lp.set(T(110), T(114), 10000)
saw_lp.set(T(114), T(116), 9000, 600, "exp")
SAWS = svf(svf(SAWS, 230, "hp", poles=2), saw_lp.v, "lp", q=0.8, poles=2)
SAWS = pbproc(SAWS, pb.Pedalboard([pb.Distortion(drive_db=4), pb.Chorus(rate_hz=0.6, depth=0.2, mix=0.3)]))
SAWS = SAWS / (np.abs(SAWS).max() + 1e-9) * db(-9.5)
saw_g = Auto(N, 0.0)
saw_g.set(T(50), T(58), 1.0)
saw_g.set(T(58), T(66), db(-0.3))
saw_g.set(T(66), T(70), 1.0)
saw_g.set(T(86), T(93, 1.0), db(-14), db(-3), "exp")
saw_g.set(T(42), T(49, 2.0), db(-18), db(-5), "exp")
saw_g.set(T(94), T(102), db(0.5))
saw_g.set(T(102), T(110), db(0.0))
saw_g.set(T(110), T(114), db(0.5))
saw_g.set(T(114), T(116), db(-2))
SAW += SAWS * np.convolve(saw_g.v, np.ones(220) / 220, "same")[:, None]


# lead: the sung hook melody on a supersaw lead, octave layer, slight glide
SC_E = [4, 6, 8, 9, 11, 13, 15]                                  # E major degrees (semitones over E)


def third_below(m):
    deg = [d for d in range(-24, 40) if (d % 12) in {x % 12 for x in SC_E}]
    rel = m - 64
    below = [d for d in deg if d < rel]
    return 64 + below[-2] if len(below) >= 2 else m - 3


def lead_line(r0, bars, lines, glide=0.018, gain=1.0, cut=None, octave=0.45, harmony=0.0):
    ev = hook(r0, lines, 0, cut)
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
    x = supersaw(f, n, 7, 0.15, seed=r0) + octave * supersaw(2 * f, n, 5, 0.12, seed=r0 + 1)
    if harmony:                                   # a diatonic third below (E major), for the final drop
        hm = np.array([third_below(int(round(v))) for v in midi])
        x += harmony * supersaw(mhz(hm), n, 5, 0.14, seed=r0 + 2)
    out = zeros(N)
    add(out, x * amp[:, None] * gain, t0)
    return out, ev


L_A, EV_A = lead_line(50, 8, "ABAB", cut=T(57, 3.0))                        # drop 1: the hook
L_B, _ = lead_line(66, 4, "AB", cut=T(69, 2.0))                             # drop 1 reprise
L_C, EV_C = lead_line(94, 8, "ABAB", cut=T(101, 3.5), octave=0.7, harmony=0.45)   # final drop: octaves + thirds
L_D, _ = lead_line(102, 4, "AB", gain=0.3, cut=T(105, 3.3))                 # soft double under the voice
L_E, _ = lead_line(106, 4, "AB", gain=0.3)
L_F, _ = lead_line(110, 2, "A", gain=0.9, cut=T(111, 1.5))
L_G, _ = lead_line(112, 2, "B", gain=0.35)
LEADS = L_A + L_B + L_C + L_D + L_E + L_F + L_G
LEADS = svf(svf(LEADS, 280, "hp", poles=2), 8200, "lp", q=0.9, poles=2)
LEADS = pbproc(LEADS, pb.Pedalboard([pb.Distortion(drive_db=6), pb.Gain(-6)]))
LEAD += LEADS / (np.abs(LEADS).max() + 1e-9) * db(-4.5)
add(DLY_MUS, LEAD, 0, 0.2)
add(REV_MUS, LEAD, 0, 0.22)

# screech calls in the reprise rests
for r in (67,):
    n = int(1.4 * BEAT * SR)
    curve = np.concatenate([np.linspace(85, 80, n // 2), np.full(n - n // 2, 80)])
    add(FX, fade(screech(curve, n, seed=r), 0.003, 0.08), T(r, 2.55), db(-19))

# piano: hook preview (intro), soft chords (intro verse, breakdown, outro), hook (breakdown, outro), drop arps
for t, L, m in hook(0, "AB", -12, cut=T(4)):
    add(PIANO, piano(m, min(2.4, L + 0.9), 0.62, seed=int(t * 100)), t, db(-8))
    add(PIANO, music_box(m + 12, 1.6)[:, None] * np.ones(2) * 0.25, t, db(-10))
for t, L, m in hook(78, "ABAB", -12):
    add(PIANO, piano(m, min(2.6, L + 1.0), 0.7, seed=int(t * 100)), t, db(-6.5))
for t, L, m in hook(114, "AB", -12, cut=T(117, 3.0)):
    add(PIANO, piano(m, min(2.6, L + 1.0), 0.6, seed=int(t * 100)), t, db(-9))
for t, L, m in hook(118, "A", -12, cut=T(120), last_pickup=False):
    add(PIANO, music_box(m + 12, 2.0)[:, None] * np.ones(2) * 0.6, t, db(-9))
for r0, r1, g, pulse in [(0, 4, -14, False), (4, 21, -12, False), (21, 22, -12, False), (22, 38, -14, False),
                         (70, 74, -9, True),
                         (78, 86, -11, True), (114, 122, -11, False)]:
    for t0, t1, ch, drop in spans(r0, r1):
        notes = voicing(ch, 52, 66, drop, colour=True)[:4] + [bass_midi(ch, 40)]
        for m in notes:
            add(PIANO, piano(m, min(3.4, t1 - t0 + 0.8), 0.5, seed=m), t0, db(g - 4))
        if pulse and t1 - t0 >= 2 * BEAT:
            for tt in np.arange(t0 + BEAT, t1 - 1e-6, BEAT):
                for m in voicing(ch, 64, 76, drop)[:3]:
                    add(PIANO, piano(m, 0.6, 0.33, seed=m + 7), tt, db(g - 10))
for r0, r1 in [(58, 66), (102, 110)]:                             # 8th arps under the voice in the drops
    for r in range(r0, r1):
        for i, b in enumerate(np.arange(0, 4, 0.5)):
            ch, drop = span_at(T(r, b))
            arp = voicing(ch, 68, 83, drop)
            m = arp[(i * 2 + (i // 4)) % len(arp)]
            add(PIANO, piano(m, 0.5, 0.45, seed=m), T(r, b), db(-19))
add(REV_MUS, PIANO, 0, 0.24)

# arps: 16th plucks (verse, build), 8th plucks (drops)
for r in range(14, 50):
    if 21 <= r < 22:
        continue
    for q in range(16 if r >= 22 else 8):
        step = 0.25 if r >= 22 else 0.5
        b = q * step
        ch, drop = span_at(T(r, b))
        arp = voicing(ch, 64, 83, drop, colour=True)
        pat = [0, 2, 4, 3, 1, 3, 5, 2]
        m = arp[pat[q % 8] % len(arp)]
        add(ARP, pluck_chord([m], 0.22, cutoff=4200, decay=0.09, seed=m + q), T(r, b), 0.9 if q % 4 == 0 else 0.6)
for r in list(range(50, 70)) + list(range(94, 114)):
    for b in np.arange(0.5, 4, 1.0):
        ch, drop = span_at(T(r, b))
        add(ARP, pluck_chord([m + 12 for m in vo(ch, drop)][:4], 0.2, seed=r * 7 + int(b)), T(r, b), 0.8)
arp_lp = Auto(N, 9000.0)
arp_lp.set(T(14), T(21), 700, 2200, "ease")
arp_lp.set(T(22), T(30), 1800, 3500, "exp")
arp_lp.set(T(30), T(38), 3500, 6000, "exp")
arp_lp.set(T(38), T(46), 3000, 5000, "exp")
arp_lp.set(T(46), T(49, 2), 5000, 11000, "ease")
ARP[:] = svf(ARP, arp_lp.v, "lp", poles=2)
arp_g = Auto(N, 1.0)
arp_g.set(T(14), T(21), 0.0, 0.7, "lin")
arp_g.set(T(22), T(38), 0.85)
arp_g.set(T(50), T(70), 0.75)
arp_g.set(T(94), T(114), 0.8)
ARP *= np.convolve(arp_g.v, np.ones(400) / 400, "same")[:, None]
ARP[:] = ARP / (np.abs(ARP).max() + 1e-9) * db(-14)
add(DLY_MUS, ARP, 0, 0.35)

# pads (warm saw pad) and strings
PADS = zeros(N)
for r0, r1 in [(0, 22), (22, 38), (38, 50), (70, 73), (78, 94), (114, 123), (50, 70), (94, 114)]:
    PADS += chord_bus(r0, r1, lambda ch, d, L, s: saw_chord(vo(ch, d, colour=True), L, 5, 0.11, attack=0.3,
                                                             release=0.4, seed=300 + s))
pad_env = Auto(N, 0.0)
pad_env.set(T(0), T(4), 0.3, 1.0, "lin")
pad_env.set(T(4), T(22), 1.0)
pad_env.set(T(22), T(38), 1.0)
pad_env.set(T(38), T(50), 1.0, 1.3, "lin")
pad_env.set(T(50), T(70), 0.18)
pad_env.set(T(70), T(73), 1.2)
pad_env.set(T(78), T(86), 1.1, 1.4, "lin")
pad_env.set(T(86), T(94), 1.3)
pad_env.set(T(94), T(114), 0.22)
pad_env.set(T(114), T(123), 1.0, 0.0, "lin")
PADS = svf(svf(PADS, 170, "hp", poles=2), 2200, "lp", q=0.7) * np.convolve(pad_env.v, np.ones(800) / 800, "same")[:, None]
PADS = pbproc(PADS, pb.Pedalboard([pb.Chorus(rate_hz=0.25, depth=0.35, centre_delay_ms=9, mix=0.5)]))
PAD += PADS / (np.abs(PADS).max() + 1e-9) * db(-15)

STRS = zeros(N)
for r0, r1 in [(12, 22), (30, 38), (38, 50), (70, 73), (78, 94), (94, 114), (114, 123)]:
    STRS += chord_bus(r0, r1, lambda ch, d, L, s: strings(voicing(ch, 52, 71, d)[:5], L, 0.5, 0.8, seed=s))
st_env = Auto(N, 0.0)
st_env.set(T(12), T(21), 0.2, 0.8, "lin")
st_env.set(T(21), T(22), 0.8, 0.0, "lin")
st_env.set(T(30), T(38), 0.25, 0.5, "lin")
st_env.set(T(38), T(49, 2.0), 0.5, 1.0, "lin")
st_env.set(T(70), T(73), 0.8)
st_env.set(T(78), T(86), 0.5, 1.0, "lin")
st_env.set(T(86), T(94), 1.0)
st_env.set(T(94), T(114), 0.45)
st_env.set(T(114), T(123), 0.9, 0.0, "lin")
STR += STRS * np.convolve(st_env.v, np.ones(800) / 800, "same")[:, None] / (np.abs(STRS).max() + 1e-9) * db(-13)
add(REV_MUS, STR, 0, 0.3)

CHS = zeros(N)
for r0, r1, vow in [(78, 86, "o"), (90, 94, "a"), (94, 114, "a")]:
    CHS += chord_bus(r0, r1, lambda ch, d, L, s, vow=vow: choir(voicing(ch, 64, 76, d)[:3], L, vow, 0.3, 0.5, seed=s))
ch_env = Auto(N, 0.0)
ch_env.set(T(78), T(86), 0.4, 0.9, "lin")
ch_env.set(T(90), T(94), 0.3, 0.8, "lin")
ch_env.set(T(94), T(102), 1.0)
ch_env.set(T(102), T(114), 0.6)
CHOIR += CHS * np.convolve(ch_env.v, np.ones(800) / 800, "same")[:, None] / (np.abs(CHS).max() + 1e-9) * db(-15)
add(REV_MUS, CHOIR, 0, 0.5)


# sub: sustained roots where there is no kick but the harmony needs a floor
def sub_note(m, L):
    n = int(L * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * float(mhz(m)) * t) + 0.12 * np.sin(4 * np.pi * float(mhz(m)) * t)
    return fade(to_stereo(x), 0.06, 0.15)


for r0, r1, g in [(13, 21, -18), (21, 22, -16), (70, 74, -14), (78, 86, -14), (118, 122, -16)]:
    for t0, t1, ch, drop in spans(r0, r1):
        add(SUB, sub_note(bass_midi(ch, 28), t1 - t0), t0, db(g))

# upper synth-bass layer in the drops: offbeat 8ths an octave over the kick root, pumping
SBK = {}
for r in list(range(50, 69)) + list(range(94, 114)):
    for b in np.arange(0.5, 4, 1.0):
        ch = chord(r)
        m = kick_midi(ch)
        if m not in SBK:
            SBK[m] = synth_bass(m, 0.36, seed=m)
        add(SBASS, SBK[m], T(r, b), 1.0)

# ----------------------------------------------------------------------------- arrangement automation
# tape stop at the end of drop 1 (bar 69, beat 2 -> 3.6)
mute = Auto(N, 1.0)
mute.set(T(69, 3.6), T(70) - 0.01, 0.0)
mute.v = np.convolve(mute.v, np.ones(200) / 200, "same")


def _ts(x):
    return tape_stop(x, T(69, 2.0), T(69, 3.6), 1.6) * mute.v[:, None]


KICK, PERC, SAW, LEAD, PIANO, CHOP, ARP, SBASS, PAD, CHOIR = (_ts(x) for x in (KICK, PERC, SAW, LEAD, PIANO, CHOP, ARP,
                                                                             SBASS, PAD, CHOIR))
# the breaths before the drops: voice / chop + swell alone
for t0, t1 in [(T(49, 2.0), T(50)), (T(93, 1.0), T(94))]:
    st = Auto(N, 1.0)
    st.set(t0, t1 - 0.01, 0.0)
    st.v = np.convolve(st.v, np.ones(150) / 150, "same")
    for X in (ARP, PAD, PIANO, PERC, SAW, STR, KTEASE):
        X *= (0.06 + 0.94 * st.v)[:, None]
# kick tease filters
tease_lp = Auto(N, 160.0)
tease_lp.set(T(38), T(46), 130, 600, "ease")
tease_lp.set(T(46), T(48), 600, 2500, "ease")
tease_lp.set(T(82), T(86), 120, 300, "ease")
tease_lp.set(T(86), T(90), 250, 1800, "ease")
KTEASE = svf(KTEASE, tease_lp.v, "lp", poles=4) * 0.4
k_lp = Auto(N, 20000.0)
k_lp.set(T(90), T(92), 2500, 20000, "ease")
k_lp.set(T(114), T(118), 16000, 220, "exp")
KICK = svf(KICK, k_lp.v, "lp", poles=2)


# ----------------------------------------------------------------------------- voice processing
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


def deess(x, fc=6800, thresh_pct=80, ratio_max=0.6):
    s = svf(x, fc, "bp", q=1.0, poles=2)
    e = envelope(s, 0.002, 0.04)
    act = e[e > 1e-4]
    thr = np.percentile(act, thresh_pct) if len(act) else 1.0
    red = np.clip(1 - thr / np.maximum(e, 1e-9), 0, ratio_max)
    return x - red[:, None] * s


def duck_band(x, key, depth, fc=2400, q=0.55):
    return x - (depth * key)[:, None] * svf(x, fc, "bp", q=q, poles=2)


def gate_bleed(x):
    ev = envelope(x, 0.005, 0.25)
    p95 = np.percentile(ev[ev > 1e-5], 95)
    lo_, hi_ = p95 * db(-46), p95 * db(-34)
    g = np.clip((ev - lo_) / (hi_ - lo_), 0, 1)
    g = np.convolve(g, np.ones(400) / 400, "same")
    return x * g[:, None]


VOX = gate_bleed(VOX)
VOXD = deess(svf(VOX, 105, "hp", poles=2))
VOXP = pbproc(VOXD, pb.Pedalboard([
    pb.Compressor(threshold_db=-24, ratio=3.0, attack_ms=4, release_ms=90),
    pb.PeakFilter(cutoff_frequency_hz=300, gain_db=-2.5, q=0.9),
    pb.PeakFilter(cutoff_frequency_hz=3100, gain_db=3.0, q=0.7),
    pb.HighShelfFilter(cutoff_frequency_hz=10000, gain_db=2.0),
    pb.Compressor(threshold_db=-14, ratio=2.0, attack_ms=10, release_ms=120),
    pb.Gain(4.0),
]))
VOXP = VOXP + 0.18 * pbproc(VOXP, pb.Pedalboard([pb.HighpassFilter(700), pb.Distortion(drive_db=12), pb.Gain(-12)]))
vg = Auto(N, 1.0)
vg.set(T(0), T(22), db(-1.0))                                     # intro: intimate, a touch lower
vg.set(T(22), T(38), db(-0.5))
vg.set(T(70), T(86), db(-0.5))
vg.set(T(50), T(70), db(-1.0))                                     # drops: saws carry more, voice a hair lower
vg.set(T(94), T(114), db(0.0))                                     # final drop: the voice is the peak (QC)
VOXP *= np.convolve(vg.v, np.ones(2000) / 2000, "same")[:, None]
key = envelope(VOXP, 0.01, 0.2)
key = np.clip(key / (np.percentile(key[key > 1e-3], 90) + 1e-9), 0, 1)
vrev = Auto(N, 0.12)
vrev.set(T(0), T(22), 0.22)
vrev.set(T(70), T(94), 0.32)
vrev.set(T(73), T(78), 0.45)
vrev.set(T(93, 1.0), T(94, 2.0), 0.5)
REV_VOX += VOXP * np.convolve(vrev.v, np.ones(2000) / 2000, "same")[:, None]
for r, b in [(37, 1.5), (45, 2.5), (65, 2.0), (77, 1.5), (93, 1.5), (109, 2.0), (113, 2.0), (21, 0.5)]:
    a, e = int(T(r, b) * SR), int(T(r, b + 0.9) * SR)               # delay throws on line ends
    w = np.linspace(0, 1, e - a)[:, None] ** 0.5
    DLY_VOX[a:e] += VOXP[a:e] * 0.6 * w
    REV_VOX[a:e] += VOXP[a:e] * 0.3 * w


def _dly(t):
    return pb.Pedalboard([pb.HighpassFilter(350), pb.LowpassFilter(6500), pb.Delay(delay_seconds=t, feedback=0.4, mix=1.0)])


def delay(send):
    out = zeros(N)
    out[:, 0] = pbproc(send, _dly(0.75 * BEAT))[:, 0]
    out[:, 1] = pbproc(send, _dly(1.0 * BEAT))[:, 1]
    return out


def reverb(send):
    x = np.vstack([zeros(int(0.03 * SR)), send])[:N]
    return pbproc(x, pb.Pedalboard([pb.HighpassFilter(300), pb.Reverb(room_size=0.92, damping=0.4, wet_level=1.0,
                                                                        dry_level=0.0, width=1.0), pb.LowpassFilter(9000)]))


D_V, D_C, D_M = delay(DLY_VOX), delay(DLY_CHOP), delay(DLY_MUS)
R_V, R_C, R_M = reverb(REV_VOX + 0.25 * D_V), reverb(REV_CHOP + 0.25 * D_C), reverb(REV_MUS + 0.25 * D_M)

# ----------------------------------------------------------------------------- sidechain + carving
sc_music = sidechain(N, kick_hits, depth=0.6, tau=0.08, length=0.3)
sc_saw = sidechain(N, kick_hits, depth=0.85, tau=0.085, length=0.3)
sc_vox = sidechain(N, kick_hits, depth=0.07, tau=0.05)
sc_fx = sidechain(N, kick_hits, depth=0.45, tau=0.08)
sc_sb = sidechain(N, kick_hits, depth=0.95, tau=0.06, length=0.2)
for X in (PAD, STR, SUB, KEYS, ATMOS, VBASS):
    X *= sc_music[:, None]
for X in (ARP, SAW):
    X *= sc_saw[:, None]
SBASS *= sc_sb[:, None]
CHOIR *= (0.5 + 0.5 * sc_music)[:, None]
PIANO *= (0.55 + 0.45 * sc_music)[:, None]
LEAD *= (0.5 + 0.5 * sc_music)[:, None]
CHOP *= sc_vox[:, None]
VOXP *= sc_vox[:, None]
R_M *= (0.5 + 0.5 * sc_fx)[:, None]
R_V *= (0.6 + 0.4 * sc_fx)[:, None]
R_C *= (0.6 + 0.4 * sc_fx)[:, None]
D_M *= sc_fx[:, None]
KICK = pbproc(KICK, pb.Pedalboard([pb.HighpassFilter(28), pb.Distortion(drive_db=2), pb.Gain(-2)]))
KICK += pbproc(KTEASE, pb.Pedalboard([pb.HighpassFilter(28)]))
SBASS = svf(SBASS, 170, "hp", poles=2)
FX = FX * (sc_fx[:, None] * 0.4 + 0.6)
PERC = svf(PERC, 280, "hp", poles=2)
PULSE = svf(PULSE, 30, "hp", poles=2)

# vocal-keyed dynamic EQ (music steps back in the presence band while she sings) - full version only;
# the instrumentals use the same buses without it
DUCK = dict(KEYS=(0.6, 2400), SAW=(0.7, 2400), PAD=(0.45, 2400), STR=(0.45, 2400), CHOIR=(0.5, 2400),
            PIANO=(0.4, 2600), ARP=(0.5, 2400), LEAD=(0.55, 2400), KICK=(0.55, 2200), SBASS=(0.5, 2000),
            FX=(0.5, 2400), PERC=(0.4, 2000), ATMOS=(0.3, 3000), CHOP=(0.5, 2400))

# ----------------------------------------------------------------------------- mix
LEVELS = dict(kick=-2.0, pulse=-6.0, vbass=-5.0, sub=-4.0, sbass=-15.0, saw=8.0, lead=-0.5, arp=6.0, piano=-0.5,
              pad=4.0, str=2.5, choir=3.0, atmos=-10.0, keys=-1.0, vox=7.5, chop=1.0, perc=0.0, fx=-2.0,
              rv=-5.5, rc=-6.0, rm=-6.0, dv=-8.0, dc=-8.0, dm=-9.0)
bus = dict(kick=KICK, pulse=PULSE, vbass=VBASS, sub=SUB, sbass=SBASS, saw=SAW, lead=LEAD, arp=ARP, piano=PIANO,
           pad=PAD, str=STR, choir=CHOIR, atmos=ATMOS, keys=KEYS, vox=VOXP, chop=CHOP, perc=PERC, fx=FX,
           rv=R_V, rc=R_C, rm=R_M, dv=D_V, dc=D_C, dm=D_M)
VOCAL_KEYS = ("vox", "rv", "dv")
CHOP_KEYS = ("chop", "rc", "dc")
GROUPS = dict(kick=["kick", "pulse"], bass=["vbass", "sub", "sbass"],
              synths=["saw", "lead", "arp", "piano", "pad", "str", "choir", "keys"],
              vocals=["vox", "rv", "dv"], chops=["chop", "rc", "dc"], fx=["perc", "fx", "atmos", "rm", "dm"])
mix, inst, inst_nc = zeros(N), zeros(N), zeros(N)
grp = {g: zeros(N) for g in GROUPS}
for k in list(bus):
    x = bus.pop(k) * db(LEVELS[k])
    d = DUCK.get(k.upper())
    xd = duck_band(x, key, d[0], d[1]) if d else x
    mix += xd
    if k not in VOCAL_KEYS:
        inst += x
        if k not in CHOP_KEYS:
            inst_nc += x
    for g, ks in GROUPS.items():
        if k in ks:
            grp[g] += xd
    sf.write(f"work/bus_{k}.wav", xd.astype(np.float32), SR, subtype="FLOAT")
    del x, xd
np.save("work/mix.npy", mix.astype(np.float32))
np.save("work/mix_inst.npy", inst.astype(np.float32))
np.save("work/mix_inst_nochops.npy", inst_nc.astype(np.float32))
for g in GROUPS:
    sf.write(f"work/bus_{g}.wav", grp[g].astype(np.float32), SR, subtype="FLOAT")
json.dump({"bpm": BPM, "beat_s": BEAT, "bar_s": BAR, "beats_per_bar": 4, "offset_s": OFF, "key": "E major",
           "sections": [list(s) for s in SECTIONS],
           "chords": [chord(r) for r in range(END + 1)],
           "takes": [[t, round(a, 3), round(b, 3), round(at, 3)] for t, a, b, at in TAKES],
           "lead_hook": [[round(t, 3), round(L, 3), m] for t, L, m in EV_A],
           "kick_hits": [round(t, 4) for t, d in kick_hits if d >= 1.0]},
          open("work/arrangement.json", "w"), indent=1)
print(f"rendered premaster {mix.shape[0] / SR:.1f} s, peak {np.abs(mix).max():.2f}, {BPM:.2f} BPM")
