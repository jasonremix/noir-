"""Olson - Alle Risse heilen (ZAEVEN Remix) - melodic hardstyle, 150 BPM, A minor - full render (premaster + buses).

Usage: python3 render.py      (needs work/w_*.wav + work/ref_lead_am.wav from warp.py and work/mel16.npy from melody.py)

The original (116 BPM on a click, A minor) is warped beat for beat onto the 150 BPM grid, pitch untouched:
original bar k starts at O(k) in the warped stems. Its whole song runs on one two-bar cycle, a chord per half bar:
Am - F | G - Em. The user's reference sounds are used as they are:
  in/ref_kick.wav   the blast kick (tail on F1 + 23 cent): tape-tuned per chord root, it is the only hardstyle kick
  in/ref_lead.wav   the 150 BPM lead (C# minor, F#m-A-B-E): four semitones down = Dm-F-G-C, it carries the
                    kick intro and the lead drop (its own bass is filtered out, the tuned kick takes the floor)
  in/ref_vocal.wav  the "Hardstyle Energy" shout: on the last bar of both builds, over the roll

Remix bars R (4 beats = 1.6 s, R0 at 0.5 s), vocal takes keep the original bar alignment (O k -> R k + shift):
  R0-6     intro       the song's own opening chorus (O0-7) over pads, piano, the filtered original keys
  R6-8     tease       kick tease under the intro's last lines
  R8-16    kick intro  user lead (Dm F G C), filter opens over 8 bars, full tuned kick + offbeat bass
  R16-30   verse 1     O8-21: pulse kick + offbeat sub, hats, then the hardstyle kick low-passed underneath
  R30-32   break       O22-23: kick out, riser
  R32-36   pre 1       O24-27 "Man sagt, alle Risse heil'n mit der Zeit": piano, strings, snare roll, saws open
  R36-38   build       kick roll 8ths -> 16ths, stutter chops, the shout, a breath
  R38-46   DROP 1      O28-35 chorus: tuned kick (A F G E), offbeat bass, supersaws, soft lead double
  R46-50   post 1      O36-39 "Alle Risse heil'n mit der Zeit": hook lead answers
  R50-58   LEAD DROP   the user's lead over Dm F G C, chops "alle Risse heil'n", tape stop
  R58-66   verse 2     O40-47 breakdown: piano, original keys, strings, no kick
  R66-70   pre 2       O48-51: kick tease, roll, risers
  R70-72   build 2     stutter chops, the shout, breath
  R72-84   FINAL       O52-63 chorus 2 + post 2: lead double, choir, 16th hats
  R84-92   CLIMAX      the chorus hook as a supersaw lead in octaves + thirds, choir, chops
  R92-100  outro       O64-71 last chorus: kick filter closes, piano, pads
  R100-104 end         O72-75 "alle Risse heil'n": last hit, ring out
"""
import json
import numpy as np
import soundfile as sf
import pedalboard as pb
from fxlib import *
from synths import (supersaw, saw_chord, pluck_chord, choir, screech, mhz, piano, music_box, strings, drone, air,
                    synth_bass, pulse_kick, shaker, rim)

WJ = json.load(open("work/warp.json"))
BEAT, BAR = WJ["beat_s"], WJ["bar_s"]
BPM = 60.0 / BEAT
OFF = 0.5
END = 104
N = int((OFF + END * BAR + 6.0) * SR)
P_ORIG, B0_ORIG = WJ["orig_period_s"], WJ["orig_beat0_s"]


def T(r, b=0.0):
    """Remix time (s) of bar r, beat b."""
    return OFF + (4 * r + b) * BEAT


def O(k, b=0.0):
    """Warped-stem time (s) of original bar k, beat b."""
    return WJ["t0"] + (4 * k + b) * BEAT


def Ot(t_orig):
    """Warped-stem time of an original time (s), e.g. a word time from transcribe.py."""
    return WJ["t0"] + (t_orig - B0_ORIG) / P_ORIG * BEAT


SECTIONS = [("intro", 0, 6), ("tease", 6, 8), ("kickintro", 8, 16), ("verse1", 16, 30), ("break", 30, 32),
            ("pre1", 32, 36), ("build1", 36, 38), ("drop1", 38, 46), ("post1", 46, 50), ("leaddrop", 50, 58),
            ("verse2", 58, 66), ("pre2", 66, 70), ("build2", 70, 72), ("final", 72, 84), ("climax", 84, 92),
            ("outro", 92, 100), ("end", 100, 104)]


def section(r):
    for s in SECTIONS:
        if s[1] <= r < s[2]:
            return s[0]
    return "end"


# ----------------------------------------------------------------------------- harmony (A minor)
LEADSEC = [(8, 16), (50, 58)]
LEAD_CYCLE = ["Dm", "F", "G", "C"]
TONES = {"Am": (9, 0, 4), "F": (5, 9, 0), "G": (7, 11, 2), "Em": (4, 7, 11), "Dm": (2, 5, 9), "C": (0, 4, 7)}
ADD = {"Am": 11, "F": 4, "G": 9, "Em": 2, "Dm": 0, "C": 2}           # colour: Am add9, Fmaj7, G add9, Em7, Dm7, C add9
VO = {"Am": [57, 60, 64, 69], "F": [57, 60, 65, 69], "G": [55, 59, 62, 67], "Em": [55, 59, 64, 67],
      "Dm": [57, 62, 65, 69], "C": [55, 60, 64, 67]}
KICK_MIDI = {"Am": 33, "F": 29, "G": 31, "Em": 28, "Dm": 26, "C": 36}   # A1 F1 G1 E1 D1 C2 (tape-tuned: higher = shorter;
#                                                                         D2 would end 60 ms before the next beat)


def chord_at(r, b=0.0):
    r = int(np.floor(r))
    for a, c in LEADSEC:
        if a <= r < c:
            return LEAD_CYCLE[(r - a) % 4]
    if r >= 100:
        return ["Am", "F", "G", "Am"][min(r - 100, 3)]
    if r in (35, 37, 71):                         # end of the pre-chorus and of the builds: G held into the drop
        return "G"
    if r % 2 == 0:
        return "Am" if b < 2 - 1e-9 else "F"
    return "G" if b < 2 - 1e-9 else "Em"


def bass_midi(ch, lo=40):
    return lo + (TONES[ch][0] - lo) % 12


# ----------------------------------------------------------------------------- stems
def declick(x, k=10.0, floor=0.02, half=64, fade_n=32, lp_hz=800):
    """Single-sample discontinuities in a separated/stretched stem (2nd difference > k x its local mean): the
    ~3 ms around each is crossfaded to a low-passed copy."""
    from scipy.signal import butter, sosfiltfilt
    d2 = np.abs(np.diff(x, 2, axis=0)).max(1)
    loc = np.convolve(d2, np.ones(2048) / 2048, "same") + 1e-6
    hits = np.where((d2 > k * loc) & (d2 > floor))[0] + 1
    hits = hits[(hits > half) & (hits < len(x) - half)]
    if not len(hits):
        return x
    y = x.copy()
    lp = sosfiltfilt(butter(4, lp_hz, "low", fs=SR, output="sos"), x, axis=0)
    rmp = np.sin(np.linspace(0, np.pi / 2, fade_n)) ** 2
    m = np.ones(2 * half)
    m[:fade_n], m[-fade_n:] = rmp, rmp[::-1]
    for h in hits:
        a = h - half
        y[a:a + 2 * half] = x[a:a + 2 * half] * (1 - m[:, None]) + lp[a:a + 2 * half] * m[:, None]
    return y


ST = {n: to_stereo(sf.read(f"work/w_{n}.wav")[0]) for n in ["vocals", "other", "bass", "drums"]}
ST["vocals"] = declick(ST["vocals"])
MEL = np.load("work/mel16.npy")


def seg(stem, t0, t1):
    x = ST[stem]
    return x[max(0, int(round(t0 * SR))):int(round(t1 * SR))]


def quiet(t_lo, t_hi, stem="vocals"):
    """Quietest 20 ms point of a stem between t_lo and t_hi (warped s): the cut point between two sung lines."""
    x = ST[stem][int(t_lo * SR):int(t_hi * SR)].mean(1)
    w = int(0.02 * SR)
    e = np.convolve(x ** 2, np.ones(w) / w, "same")
    return t_lo + int(np.argmin(e[w:-w]) + w) / SR


TAKES = []
MEL_R = np.full(END * 16 + 64, np.nan)           # sung melody on the remix grid (16ths), for clash checks


def take(bus, s0, s1, shift, fin=0.02, fout=0.08, gain=1.0):
    """Voice from warped s0..s1 (s), original bar k lands on remix bar k + shift."""
    x = fade(seg("vocals", s0, s1), fin, fout)
    at = T(0) + (s0 - O(0)) + shift * BAR
    add(bus, x, at, gain)
    TAKES.append((round(s0, 3), round(s1, 3), round(at, 3), shift))
    for idx in range(int(np.ceil((s0 - O(0)) / 0.1)), int((s1 - O(0)) / 0.1)):
        if 0 <= idx < len(MEL) and 0 <= idx + 16 * shift < len(MEL_R):
            MEL_R[idx + 16 * shift] = MEL[idx]
    return at


names = ["KICK", "KTEASE", "PULSE", "VBASS", "SUB", "SBASS", "SAW", "LEAD", "RLEAD", "ARP", "PIANO", "PAD", "STR",
         "CHOIR", "ATMOS", "KEYS", "VOX", "CHOP", "SHOUT", "PERC", "FX"]
B_ = {k: zeros(N) for k in names}
(KICK, KTEASE, PULSE, VBASS, SUB, SBASS, SAW, LEAD, RLEAD, ARP, PIANO, PAD, STR, CHOIR, ATMOS, KEYS, VOX, CHOP, SHOUT,
 PERC, FX) = (B_[k] for k in names)
REV_MUS, REV_VOX, REV_CHOP = zeros(N), zeros(N), zeros(N)        # reverb sends (kept apart for the instrumentals)
DLY_MUS, DLY_VOX, DLY_CHOP = zeros(N), zeros(N), zeros(N)
kick_hits = []

# ----------------------------------------------------------------------------- the voice (original takes)
# word times of the original (transcribe.py + the stem's envelope, s): the chorus lines start on the downbeats of
# O28 / O52 / O64 (58.3 / 107.9 / 132.7; each pre-chorus ends on "da" ~0.3 s before), verse 2 "Jürgen" 83.52,
# post 1 ends 82.34, post 2 holds "heil'n" to 132.2, the last ad-lib ends 156.8.
c1 = quiet(O(7, 2.5), O(8, 0.6))                         # intro chorus -> verse 1 (verse pickup ~ O8 beat 0.6)
take(VOX, max(0.0, O(0, -0.6)), c1, 0, 0.05, 0.05)
c2 = quiet(Ot(58.28) - 0.45, Ot(58.28) - 0.05)            # pre 1 "... da" | "Ich lieb' Leben"
take(VOX, c1, c2, 8, 0.01, 0.12)
c3 = quiet(Ot(82.34), Ot(83.52) - 0.02)                  # post 1 | verse 2
take(VOX, c2, c3, 10, 0.01, 0.3)
c4 = quiet(Ot(107.84) - 0.45, Ot(107.84) - 0.03)         # pre 2 | chorus 2
take(VOX, c3, c4, 18, 0.01, 0.12)
c5 = quiet(Ot(132.15), Ot(132.75))                       # post 2 "heil'n" (held to 132.2) | outro "Ich" (~132.74)
take(VOX, c4, c5, 20, 0.01, 0.12)
take(VOX, c5, min(Ot(158.0), len(ST["vocals"]) / SR), 28, 0.01, 1.5)
CUTS = dict(c1=c1, c2=c2, c3=c3, c4=c4, c5=c5)

# ----------------------------------------------------------------------------- vocal chops (from the post-chorus)
def wseg(t0, t1, fi=0.004, fo=0.04):
    return fade(seg("vocals", Ot(t0), Ot(t1)), fi, fo)


RISSE = fade(seg("vocals", Ot(80.10), quiet(Ot(81.75), Ot(82.6))), 0.004, 0.12)   # "Alle Risse heil'n"
ALLE = wseg(80.10, 80.52, 0.003, 0.02)                                     # "Alle"
HEIL = fade(seg("vocals", Ot(81.0), quiet(Ot(81.75), Ot(82.6))), 0.004, 0.1)  # "heil'n"
ZEIT = fade(seg("vocals", Ot(78.35), quiet(Ot(79.3), Ot(80.05))), 0.004, 0.12)   # "mit der Zeit"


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


# builds: the title words as a call, then a stutter into the shout
for r in (36, 70):
    chop_at(RISSE, T(r, 0.0), "radio", 0.6, 0.4, 0.35)
    stutter(ALLE, r, 2.0, 4.0, 0.5, 0.6)
    stutter(ALLE, r + 1, 0.0, 0.5, 0.125, 0.55, 3.0)
# lead drop: the title answers the lead at the end of each four-bar phrase
for r in (51, 55):
    chop_at(RISSE, T(r, 2.0), "dry", 0.6, 0.45, 0.3)
chop_at(HEIL, T(53, 2.5), "radio", 0.5, 0.5, 0.3)
chop_at(ZEIT, T(57, 0.0), "dry", 0.55, 0.6, 0.5)
# climax: call and answer with the hook lead
for r in (85, 89):
    chop_at(RISSE, T(r, 2.0), "dry", 0.55, 0.45, 0.3)
chop_at(HEIL, T(87, 2.5), "radio", 0.5, 0.5, 0.3)
chop_at(HEIL, T(91, 2.5), "dry", 0.55, 0.7, 0.7)
# end: the title once more over the last hit
chop_at(RISSE, T(100, 0.1), "far", 0.35, 0.6, 1.2)

# ----------------------------------------------------------------------------- the shout (user's sample)
SH_RAW = to_stereo(sf.read("in/ref_vocal.wav")[0])
SH = svf(SH_RAW, 110, "hp", poles=2)
for r in (37, 71):
    t = T(r, 0.3)
    add(SHOUT, SH, t, 1.0)
    add(DLY_CHOP, SH, t, 0.25)
    add(REV_CHOP, SH, t, 0.35)

# ----------------------------------------------------------------------------- melody (from the voice)
SCALE = {9, 11, 0, 2, 4, 5, 7}                                    # A minor (natural)


def snap(x):
    m = int(round(x))
    if m % 12 in SCALE:
        return m
    return min((m - 1, m + 1), key=lambda c: (c % 12 not in SCALE, abs(c - x)))


# The chorus hook as a lead would play it (melody.py, chorus 1 bars O28-35, 16ths; pyin's slides cleaned up),
# an octave over the voice. One 4-bar line over Am-F | G-Em | Am-F | G-Em; beats from the line's first bar.
A4, B4, C5, D5, E5, G4 = 69, 71, 72, 74, 76, 67
HOOK = [(0, .5, A4), (.5, .5, G4), (1, .5, A4), (1.5, .5, A4), (2, .5, A4), (2.5, .5, A4), (3, .5, E5), (3.5, .25, D5),
        (3.75, .25, C5),
        (4, .5, B4), (4.5, .5, G4), (5, .5, G4), (5.5, .5, G4), (6, .5, G4), (6.5, .5, G4), (7, .5, D5), (7.5, .25, B4),
        (7.75, .25, A4),
        (8, .5, A4), (8.5, .5, G4), (9, .5, A4), (9.5, .5, A4), (10, .5, A4), (10.5, .5, A4), (11, .5, E5),
        (11.5, .25, D5), (11.75, .25, C5),
        (12, .5, B4), (12.5, .5, A4), (13, .5, G4), (13.5, .5, G4), (14, .5, G4), (14.5, .25, G4), (14.75, .25, C5),
        (15, .5, D5), (15.5, .25, C5), (15.75, .25, B4)]


def hook(r0, lines=1, transpose=0, cut=None, first_rest=False):
    """[(time, length s, midi)] for `lines` 4-bar hook lines from bar r0."""
    ev = []
    for k in range(lines):
        for o, L, m in HOOK:
            if first_rest and k == 0 and o < 1:
                continue
            ev.append((T(r0 + 4 * k, o), L * BEAT, m + transpose))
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


SPANS = spans(0, END)


def span_at(t):
    for t0, t1, ch, drop in SPANS:
        if t0 - 1e-6 <= t < t1:
            return ch, drop
    return "Am", frozenset()


# ----------------------------------------------------------------------------- kicks (the user's blast kick, tuned)
KS = to_stereo(sf.read("in/ref_kick.wav")[0])
KS_MIDI = 29.23                                   # measured: the tail sits at 44.1 Hz
KB = {}


def kick_sample(ch, L):
    """Tape-tuned (resampled) to the chord root, cut to L s with a short release."""
    m = KICK_MIDI[ch]
    key = (m, round(L, 3))
    if key not in KB:
        x = resample_pitch(KS, m - KS_MIDI)
        n = min(len(x), int(L * SR))
        x = x[:n].copy()
        rl = min(int(0.012 * SR), n // 4)
        x[n - rl:] *= np.linspace(1, 0, rl)[:, None] ** 1.5
        KB[key] = x / (np.abs(x).max() + 1e-9)
    return KB[key]


FULL = [0, 1, 2, 3]
END4 = [0, 1, 2, 2.5, 3, 3.5]
END8 = [0, 1, 2, 2.5, 3, 3.25, 3.5, 3.75]
KPLAN = {}                                                   # bar -> (beats, tag) ; tag None = full kick


def drop_bars(r0, r1, tag=None):
    for r in range(r0, r1):
        p = (r - r0) % 8
        KPLAN[r] = (END8 if p == 7 else END4 if p == 3 else FULL, tag)


for r in (6, 7):
    KPLAN[r] = (FULL, "tease")
drop_bars(8, 16)
for r in range(24, 30):
    KPLAN[r] = (FULL, "verse")
for r in (32, 33, 34, 35):
    KPLAN[r] = (FULL if r < 35 else [0, 1, 2], "tease")
KPLAN[36] = ([i * 0.5 for i in range(8)], "build")
KPLAN[37] = ([i * 0.25 for i in range(8)], "build")          # 16ths up to beat 2, the shout rings on, the breath
drop_bars(38, 50)
drop_bars(50, 58)
KPLAN[57] = ([0, 1, 2], None)                                # the tape stop takes the rest of the bar
for r in range(66, 70):
    KPLAN[r] = (FULL if r < 69 else [0, 1, 2, 2.5, 3, 3.5], "tease")
KPLAN[70] = ([i * 0.5 for i in range(8)], "build")
KPLAN[71] = ([i * 0.25 for i in range(8)], "build")
drop_bars(72, 84)
drop_bars(84, 92)
for r in range(92, 96):
    KPLAN[r] = (END4 if r == 95 else FULL, None)

for r, (beats, tag) in sorted(KPLAN.items()):
    hits = [T(r, b) for b in beats]
    nxt = hits[1:] + [T(r + 1)]
    if tag == "build" or r == 57 or len(beats) < 4:
        nxt[-1] = min(nxt[-1], hits[-1] + (hits[-1] - hits[-2] if len(hits) > 1 else BEAT))
    for b, t, tn in zip(beats, hits, nxt):
        L = min(BEAT - 0.004, tn - t - 0.003)
        k = kick_sample(chord_at(r, b % 4), round(L, 3))
        g = 1.0 if b % 1 == 0 else 0.84
        dest = KTEASE if tag in ("tease", "verse") else KICK
        add(dest, k, t, g * (0.75 if tag == "verse" else 1.0))
        kick_hits.append((t, 0.35 if tag in ("tease", "verse") else 1.0))
FINAL_KICK = kick_sample("Am", 2.0)
FK = resample_pitch(KS, KICK_MIDI["Am"] - KS_MIDI)
FK = np.vstack([FK, zeros(int(1.6 * SR))])
FK = fade(pbproc(FK, pb.Pedalboard([pb.Reverb(room_size=0.7, damping=0.5, wet_level=0.25, dry_level=1.0)])), 0, 1.2)
add(KICK, FK, T(100), 1.0)
kick_hits.append((T(100), 1.0))

# verse pulse: soft round kick on 1 and 3 (first half), on every beat (second half)
PK = pulse_kick()
for r in range(16, 30):
    for b in ([0, 2] if r < 22 else [0, 1, 2, 3]):
        add(PULSE, PK, T(r, b), 1.0 if b in (0, 2) else 0.75)
        kick_hits.append((T(r, b), 0.25))

# verse bass: offbeat sub plucks (8ths between the pulses)
VB = {}
for r in range(16, 30):
    for b in np.arange(0.5, 4, 1.0):
        m = bass_midi(chord_at(r, b), 28)
        if m not in VB:
            n = int(0.33 * SR)
            t = np.arange(n) / SR
            f = float(mhz(m))
            x = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t) + 0.08 * np.sin(6 * np.pi * f * t)
            env = np.clip(t / 0.006, 0, 1) * np.exp(-t / 0.16) * np.clip((0.33 - t) / 0.03, 0, 1)
            VB[m] = to_stereo(np.tanh(1.6 * x * env))
        add(VBASS, VB[m], T(r, b), 1.0 if r >= 22 else 0.8)

# ----------------------------------------------------------------------------- percussion
OH, CHH, CR, SN = open_hat(), closed_hat(), crash(), snare()
SHK = [shaker(seed=k) for k in range(4)]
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
BIG = ("drop1", "post1", "leaddrop", "final", "climax")
for r, (beats, tag) in KPLAN.items():
    s = section(r)
    if tag is not None:
        continue
    for b in range(4):
        add(PERC, OH, T(r, b + 0.5), db(-16 if s in BIG else -19))
        if b % 2 == 1:
            add(PERC, CLAP, T(r, b), db(-8.5 if s in BIG else -11))
    if s in ("final", "climax"):
        for q in range(16):
            if q % 2:
                add(PERC, CHH, T(r, q * 0.25), db(-23))
# verse 1: hats, rim, shaker, claps late
for r in range(16, 30):
    for b in range(4):
        add(PERC, CHH, T(r, b + 0.5), db(-17 if r < 22 else -14))
        if b % 2 == 1 and r >= 20:
            add(PERC, RIM, T(r, b), db(-16))
        if b % 2 == 1 and r >= 24:
            add(PERC, CLAP, T(r, b), db(-12))
    if r >= 22:
        for q in range(16):
            add(PERC, SHK[q % 4], T(r, q * 0.25), db(-23 + (3 if q % 2 else 0)))
# pre-choruses: hats come in with the tease
for r in list(range(32, 36)) + list(range(66, 70)):
    for b in range(4):
        add(PERC, OH, T(r, b + 0.5), db(-21))

CRASHES = [(0, -18), (8, -6), (16, -12), (24, -14), (32, -12), (38, -4), (42, -10), (46, -8), (50, -5), (54, -10),
           (58, -10), (66, -12), (72, -3), (76, -9), (80, -7), (84, -4), (88, -8), (92, -7), (100, -4)]
for r, g in CRASHES:
    add(PERC, CR, T(r), db(g))
for r in [8, 16, 32, 38, 50, 58, 72, 84, 92]:
    rc = reverse_fx(crash(BAR * 0.6, 0.6))
    add(FX, rc, T(r) - len(rc) / SR, db(-15))
for r, g in [(8, -5), (38, -2), (50, -4), (72, -1), (84, -4), (100, -2), (58, -8)]:
    add(FX, impact(), T(r), db(g))
add(FX, downlifter(2 * BAR), T(58), db(-7))
add(FX, downlifter(2 * BAR, g0=-10), T(96), db(-9))
add(FX, downlifter(3 * BAR, g0=-6), T(100), db(-4))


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


snare_roll([(33, 1), (34, 0.5), (35, 0.5), (36, 0.25), (37, 0.125)], T(37, 2.0), -34, -10)
snare_roll([(67, 1), (68, 0.5), (69, 0.5), (70, 0.25), (71, 0.125)], T(71, 2.0), -32, -9)
snare_roll([(6, 1), (7, 0.5)], T(7, 3.5), -36, -18)
snare_roll([(28, 1), (29, 0.5), (30, 0.5), (31, 0.25)], T(31, 3.0), -40, -22)
for r0, r1, g0, g1 in [(34, 37.5, -38, -12), (68, 71.5, -36, -10), (4, 7.9, -42, -22), (29, 31.9, -42, -22),
                       (62, 66, -44, -26)]:
    add(FX, fade(noise_riser(T(r1) - T(r0), g0=g0, g1=g1), 0, 0.03), T(r0))
add(FX, fade(saw_riser(T(37, 2.0) - T(35), 52, 76, g0=-38, g1=-16), 0, 0.03), T(35))
add(FX, fade(saw_riser(T(71, 2.0) - T(69), 52, 76, g0=-36, g1=-14), 0, 0.03), T(69))
# the breath before the drops: a reverse-reverb swell of the title words
sw = reverse_reverb(RISSE, room=0.92, tail=1.4)
for r in (38, 72):
    add(FX, fade(svf(sw, 400, "hp"), 0.3, 0.01), T(r) - len(sw) / SR, db(-11))

# ----------------------------------------------------------------------------- atmosphere
add(ATMOS, drone(33 + 12, T(8) - T(0) + 2.0, seed=1), T(0), db(-6))
add(ATMOS, air(T(8) - T(0), seed=1), T(0), db(-15))
add(ATMOS, air(T(66) - T(58), seed=2), T(58), db(-16))
add(ATMOS, drone(33 + 12, T(104) - T(98), seed=3), T(98), db(-6))
add(ATMOS, air(T(104) - T(96), seed=3), T(96), db(-15))

# ----------------------------------------------------------------------------- the original keys (nostalgia)
for k0, k1, r0, fi in [(0, 8, 0, 0.8), (40, 48, 58, 0.4), (64, 72, 92, 0.4), (72, 76, 100, 0.2)]:
    add(KEYS, fade(seg("other", O(k0, -0.3), O(k1, 0.2)), fi, 0.4), T(r0, -0.3), 1.0)
k_lp = Auto(N, 3800.0)
k_lp.set(T(0), T(6), 1800, 4500, "exp")
k_lp.set(T(6), T(8), 4500, 900, "exp")
k_lp.set(T(58), T(66), 2600, 5200, "exp")
k_lp.set(T(92), T(104), 5200, 1600, "exp")
KEYS[:] = svf(svf(KEYS, 200, "hp", poles=2), k_lp.v, "lp", q=0.7, poles=2)
KEYS[:] = pbproc(KEYS, pb.Pedalboard([pb.Chorus(rate_hz=0.35, depth=0.3, centre_delay_ms=8, mix=0.35)]))
add(REV_MUS, KEYS, 0, 0.25)

# ----------------------------------------------------------------------------- the user's lead
RL = to_stereo(sf.read("work/ref_lead_am.wav")[0])
RL = svf(RL, 190, "hp", poles=4)                 # its own bass out: the tuned kick + offbeat bass take the floor
RL_LAT = 0.02                                     # the sample's grid starts 20 ms in (first onset at 0.26 16ths)
for r0, g in [(8, 0.85), (50, 1.0)]:
    add(RLEAD, RL, T(r0) - RL_LAT, g)
rl_lp = Auto(N, 16000.0)
rl_lp.set(T(8), T(15, 2.0), 350, 9000, "ease")
rl_lp.set(T(15, 2.0), T(16), 9000, 16000, "exp")
rl_lp.set(T(57, 2.0), T(58), 16000, 1200, "exp")
RLEAD[:] = svf(RLEAD, rl_lp.v, "lp", q=0.8, poles=2)
add(DLY_MUS, RLEAD, 0, 0.18)
add(REV_MUS, RLEAD, 0, 0.18)

# ----------------------------------------------------------------------------- synths
SAWS = zeros(N)
for r0, r1 in [(38, 50), (50, 58), (72, 84), (84, 92), (92, 94), (32, 38), (66, 72), (12, 16)]:
    SAWS += chord_bus(r0, r1, lambda ch, d, L, s: saw_chord(vo(ch, d), L, 7, 0.18, seed=s))
for r0, r1 in [(38, 46), (72, 92)]:
    SAWS += 0.5 * chord_bus(r0, r1, lambda ch, d, L, s: saw_chord([m + 12 for m in vo(ch, d)], L, 5, 0.22, seed=900 + s))
saw_lp = Auto(N, 9000.0)
saw_lp.set(T(12), T(16), 600, 5000, "ease")
saw_lp.set(T(32), T(37, 2.0), 400, 6500, "ease")
saw_lp.set(T(38), T(46), 10000)
saw_lp.set(T(46), T(50), 8000)
saw_lp.set(T(50), T(58), 5200)
saw_lp.set(T(66), T(71, 2.0), 450, 7000, "ease")
saw_lp.set(T(72), T(84), 11000)
saw_lp.set(T(84), T(92), 12000)
saw_lp.set(T(92), T(94), 9000, 600, "exp")
SAWS = svf(svf(SAWS, 230, "hp", poles=2), saw_lp.v, "lp", q=0.8, poles=2)
SAWS = pbproc(SAWS, pb.Pedalboard([pb.Distortion(drive_db=4), pb.Chorus(rate_hz=0.6, depth=0.2, mix=0.3)]))
SAWS = SAWS / (np.abs(SAWS).max() + 1e-9) * db(-9.5)
saw_g = Auto(N, 0.0)
saw_g.set(T(12), T(16), db(-18), db(-8), "exp")
saw_g.set(T(32), T(37, 2.0), db(-18), db(-4), "exp")
saw_g.set(T(38), T(46), 1.0)
saw_g.set(T(46), T(50), db(-0.5))
saw_g.set(T(50), T(58), db(-4.0))              # the user's lead brings its own chords: the saws only widen them
saw_g.set(T(66), T(71, 2.0), db(-16), db(-3), "exp")
saw_g.set(T(72), T(84), db(0.3))
saw_g.set(T(84), T(92), db(0.8))
saw_g.set(T(92), T(94), db(-2))
SAW += SAWS * np.convolve(saw_g.v, np.ones(220) / 220, "same")[:, None]

# lead: the sung hook on a supersaw lead, octave layer, slight glide
SC = [0, 2, 3, 5, 7, 8, 10]                                       # A minor degrees over A


def third_below(m):
    deg = [d for d in range(-24, 40) if (d % 12) in {x % 12 for x in SC}]
    rel = m - 69
    below = [d for d in deg if d < rel]
    return 69 + below[-2] if len(below) >= 2 else m - 3


def lead_line(r0, lines, glide=0.018, gain=1.0, cut=None, octave=0.45, harmony=0.0, first_rest=False):
    ev = hook(r0, lines, 0, cut, first_rest)
    t0 = T(r0)
    n = int(lines * 4 * BAR * SR) + int(0.5 * SR)
    midi = np.full(n, np.nan)
    amp = np.zeros(n)
    for t, L, m in ev:
        a = int((t - t0) * SR)
        e = min(n, a + int(L * SR))
        midi[a:e] = m
        Ln = e - a
        env = np.ones(Ln)
        at, rl = int(0.004 * SR), min(int(0.03 * SR), Ln // 3)
        env[:at] = np.linspace(0, 1, at)
        env[Ln - rl:] = np.linspace(1, 0, rl)
        amp[a:e] = np.maximum(amp[a:e], env)
    idx = np.arange(n)
    ok = ~np.isnan(midi)
    midi = np.interp(idx, idx[ok], midi[ok])
    k = int(glide * SR)
    midi = np.convolve(np.pad(midi, (k, k), mode="edge"), np.ones(k) / k, "same")[k:-k]
    f = mhz(midi)
    x = supersaw(f, n, 7, 0.15, seed=r0) + octave * supersaw(2 * f, n, 5, 0.12, seed=r0 + 1)
    if harmony:
        hm = np.array([third_below(int(round(v))) for v in midi])
        x += harmony * supersaw(mhz(hm), n, 5, 0.14, seed=r0 + 2)
    out = zeros(N)
    add(out, x * amp[:, None] * gain, t0)
    return out, ev


L_A, _ = lead_line(38, 2, gain=0.28, first_rest=True)                         # drop 1: soft double
L_B, EV_B = lead_line(46, 1, gain=0.6)                                         # post 1: the hook answers
L_C, _ = lead_line(72, 2, gain=0.3, first_rest=True)                           # final: soft double
L_D, _ = lead_line(80, 1, gain=0.55)                                           # post 2
L_E, EV_E = lead_line(84, 2, octave=0.75, harmony=0.45, cut=T(91, 3.6))        # climax: octaves + thirds
LEADS = L_A + L_B + L_C + L_D + L_E
LEADS = svf(svf(LEADS, 280, "hp", poles=2), 8200, "lp", q=0.9, poles=2)
LEADS = pbproc(LEADS, pb.Pedalboard([pb.Distortion(drive_db=6), pb.Gain(-6)]))
LEAD += LEADS / (np.abs(LEADS).max() + 1e-9) * db(-4.5)
add(DLY_MUS, LEAD, 0, 0.2)
add(REV_MUS, LEAD, 0, 0.22)
n = int(1.4 * BEAT * SR)
curve = np.concatenate([np.linspace(88, 81, n // 2), np.full(n - n // 2, 81)])
add(FX, fade(screech(curve, n, seed=89), 0.003, 0.08), T(89, 2.55), db(-21))

# piano: hook preview (intro tail), chords (intro, pre-choruses, verse 2, outro), hook (verse 2 end, outro)
for r0, r1, g in [(0, 8, -13), (32, 36, -11), (58, 66, -10), (66, 70, -12), (92, 100, -11), (100, 104, -12)]:
    for t0, t1, ch, drop in spans(r0, r1):
        notes = voicing(ch, 52, 66, drop, colour=True)[:4] + [bass_midi(ch, 40)]
        for m in notes:
            add(PIANO, piano(m, min(3.4, t1 - t0 + 0.8), 0.5, seed=m), t0, db(g - 4))
        if r0 in (58, 92) and t1 - t0 >= 2 * BEAT:
            for tt in np.arange(t0 + BEAT, t1 - 1e-6, BEAT):
                for m in voicing(ch, 64, 76, drop)[:3]:
                    add(PIANO, piano(m, 0.6, 0.33, seed=m + 7), tt, db(g - 10))
for t, L, m in hook(62, 1, -12):
    add(PIANO, piano(m, min(2.6, L + 1.0), 0.65, seed=int(t * 100)), t, db(-9))
for t, L, m in hook(96, 1, 0, cut=T(99, 3.0)):
    add(PIANO, music_box(m, 1.8)[:, None] * np.ones(2) * 0.6, t, db(-10))
for r0, r1 in [(38, 46), (72, 80)]:                               # 8th arps under the voice in the drops
    for r in range(r0, r1):
        for i, b in enumerate(np.arange(0, 4, 0.5)):
            ch, drop = span_at(T(r, b))
            arp = voicing(ch, 69, 84, drop)
            m = arp[(i * 2 + (i // 4)) % len(arp)]
            add(PIANO, piano(m, 0.5, 0.45, seed=m), T(r, b), db(-20))
add(REV_MUS, PIANO, 0, 0.24)

# arps: 16th plucks (verse 1, pre-choruses), offbeat 8th stabs (drops)
for r in list(range(16, 30)) + list(range(32, 37)) + list(range(66, 71)):
    for q in range(16):
        b = q * 0.25
        ch, drop = span_at(T(r, b))
        arp = voicing(ch, 64, 83, drop, colour=True)
        pat = [0, 2, 4, 3, 1, 3, 5, 2]
        m = arp[pat[q % 8] % len(arp)]
        add(ARP, pluck_chord([m], 0.22, cutoff=4200, decay=0.09, seed=m + q), T(r, b), 0.9 if q % 4 == 0 else 0.6)
for r in list(range(38, 50)) + list(range(72, 92)):
    for b in np.arange(0.5, 4, 1.0):
        ch, drop = span_at(T(r, b))
        add(ARP, pluck_chord([m + 12 for m in vo(ch, drop)][:4], 0.2, seed=r * 7 + int(b)), T(r, b), 0.8)
arp_lp = Auto(N, 9000.0)
arp_lp.set(T(16), T(22), 1500, 3000, "exp")
arp_lp.set(T(22), T(30), 3000, 5000, "exp")
arp_lp.set(T(32), T(37), 2500, 9000, "ease")
arp_lp.set(T(66), T(71), 2500, 9000, "ease")
ARP[:] = svf(ARP, arp_lp.v, "lp", poles=2)
arp_g = Auto(N, 1.0)
arp_g.set(T(16), T(30), 0.8)
arp_g.set(T(38), T(50), 0.75)
arp_g.set(T(72), T(92), 0.8)
ARP *= np.convolve(arp_g.v, np.ones(400) / 400, "same")[:, None]
ARP[:] = ARP / (np.abs(ARP).max() + 1e-9) * db(-14)
add(DLY_MUS, ARP, 0, 0.35)

# pads and strings
PADS = zeros(N)
for r0, r1 in [(0, 8), (8, 16), (16, 32), (32, 38), (38, 50), (58, 72), (72, 92), (92, 104)]:
    PADS += chord_bus(r0, r1, lambda ch, d, L, s: saw_chord(vo(ch, d, colour=True), L, 5, 0.11, attack=0.3,
                                                             release=0.4, seed=300 + s))
pad_env = Auto(N, 0.0)
pad_env.set(T(0), T(2), 0.3, 1.0, "lin")
pad_env.set(T(2), T(8), 1.0)
pad_env.set(T(8), T(16), 0.3)
pad_env.set(T(16), T(32), 0.8)
pad_env.set(T(32), T(38), 1.0, 1.3, "lin")
pad_env.set(T(38), T(50), 0.18)
pad_env.set(T(58), T(66), 1.2)
pad_env.set(T(66), T(72), 1.3)
pad_env.set(T(72), T(92), 0.22)
pad_env.set(T(92), T(104), 1.0, 0.0, "lin")
PADS = svf(svf(PADS, 170, "hp", poles=2), 2200, "lp", q=0.7) * np.convolve(pad_env.v, np.ones(800) / 800, "same")[:, None]
PADS = pbproc(PADS, pb.Pedalboard([pb.Chorus(rate_hz=0.25, depth=0.35, centre_delay_ms=9, mix=0.5)]))
PAD += PADS / (np.abs(PADS).max() + 1e-9) * db(-15)

STRS = zeros(N)
for r0, r1 in [(4, 8), (32, 38), (58, 72), (72, 92), (92, 104)]:
    STRS += chord_bus(r0, r1, lambda ch, d, L, s: strings(voicing(ch, 52, 71, d)[:5], L, 0.5, 0.8, seed=s))
st_env = Auto(N, 0.0)
st_env.set(T(4), T(8), 0.2, 0.7, "lin")
st_env.set(T(32), T(37, 2.0), 0.4, 1.0, "lin")
st_env.set(T(58), T(66), 0.5, 0.9, "lin")
st_env.set(T(66), T(71, 2.0), 0.9, 1.0, "lin")
st_env.set(T(72), T(92), 0.45)
st_env.set(T(92), T(104), 0.9, 0.0, "lin")
STR += STRS * np.convolve(st_env.v, np.ones(800) / 800, "same")[:, None] / (np.abs(STRS).max() + 1e-9) * db(-13)
add(REV_MUS, STR, 0, 0.3)

CHS = zeros(N)
for r0, r1, vow in [(62, 66, "o"), (68, 72, "a"), (72, 92, "a")]:
    CHS += chord_bus(r0, r1, lambda ch, d, L, s, vow=vow: choir(voicing(ch, 64, 76, d)[:3], L, vow, 0.3, 0.5, seed=s))
ch_env = Auto(N, 0.0)
ch_env.set(T(62), T(66), 0.4, 0.8, "lin")
ch_env.set(T(68), T(72), 0.3, 0.8, "lin")
ch_env.set(T(72), T(84), 0.6)
ch_env.set(T(84), T(92), 1.0)
CHOIR += CHS * np.convolve(ch_env.v, np.ones(800) / 800, "same")[:, None] / (np.abs(CHS).max() + 1e-9) * db(-15)
add(REV_MUS, CHOIR, 0, 0.5)


# sub: sustained roots where there is no kick but the harmony needs a floor
def sub_note(m, L):
    n = int(L * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * float(mhz(m)) * t) + 0.12 * np.sin(4 * np.pi * float(mhz(m)) * t)
    return fade(to_stereo(x), 0.06, 0.15)


for r0, r1, g in [(2, 6, -20), (30, 32, -16), (58, 66, -15), (96, 100, -16), (100, 104, -18)]:
    for t0, t1, ch, drop in spans(r0, r1):
        add(SUB, sub_note(bass_midi(ch, 28), t1 - t0), t0, db(g))

# upper synth-bass layer: offbeat 8ths an octave over the kick root, pumping
SBK = {}
for r in list(range(8, 16)) + list(range(38, 57)) + list(range(72, 92)) + list(range(92, 95)):
    for b in np.arange(0.5, 4, 1.0):
        ch = chord_at(r, b)
        m = KICK_MIDI[ch] + 12
        if m not in SBK:
            SBK[m] = synth_bass(m, 0.36, seed=m)
        add(SBASS, SBK[m], T(r, b), 1.0)

# ----------------------------------------------------------------------------- arrangement automation
# tape stop at the end of the lead drop (bar 57, beat 2 -> 3.6)
mute = Auto(N, 1.0)
mute.set(T(57, 3.6), T(58) - 0.01, 0.0)
mute.v = np.convolve(mute.v, np.ones(200) / 200, "same")


def _ts(x):
    return tape_stop(x, T(57, 2.0), T(57, 3.6), 1.6) * mute.v[:, None]


KICK, PERC, SAW, LEAD, RLEAD, PIANO, CHOP, ARP, SBASS, PAD, CHOIR = (_ts(x) for x in (
    KICK, PERC, SAW, LEAD, RLEAD, PIANO, CHOP, ARP, SBASS, PAD, CHOIR))
# the breaths before the drops: the shout's tail, the swell alone
for t0, t1 in [(T(37, 2.0), T(38)), (T(71, 2.0), T(72))]:
    st = Auto(N, 1.0)
    st.set(t0, t1 - 0.01, 0.0)
    st.v = np.convolve(st.v, np.ones(150) / 150, "same")
    for X in (ARP, PAD, PIANO, PERC, SAW, STR, KTEASE, KEYS):
        X *= (0.05 + 0.95 * st.v)[:, None]
# kick tease filters
tease_lp = Auto(N, 160.0)
tease_lp.set(T(6), T(8), 130, 1200, "ease")
tease_lp.set(T(24), T(30), 180, 700, "ease")
tease_lp.set(T(32), T(36), 150, 1500, "ease")
tease_lp.set(T(66), T(70), 150, 1800, "ease")
KTEASE = svf(KTEASE, tease_lp.v, "lp", poles=4) * 0.45
k_lp = Auto(N, 20000.0)
k_lp.set(T(36), T(37, 2.0), 2500, 20000, "ease")
k_lp.set(T(70), T(71, 2.0), 2500, 20000, "ease")
k_lp.set(T(92), T(96), 16000, 220, "exp")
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
vg.set(T(0), T(8), db(-1.0))
vg.set(T(16), T(32), db(-0.5))
vg.set(T(58), T(66), db(-0.5))
vg.set(T(38), T(50), db(1.0))
vg.set(T(72), T(84), db(1.5))
VOXP *= np.convolve(vg.v, np.ones(2000) / 2000, "same")[:, None]
SHOUT_P = pbproc(svf(SHOUT, 100, "hp", poles=2), pb.Pedalboard([
    pb.Compressor(threshold_db=-18, ratio=3.0, attack_ms=3, release_ms=80),
    pb.PeakFilter(cutoff_frequency_hz=2800, gain_db=2.0, q=0.7)]))
key = envelope(VOXP + SHOUT_P, 0.01, 0.2)
key = np.clip(key / (np.percentile(key[key > 1e-3], 90) + 1e-9), 0, 1)
vrev = Auto(N, 0.12)
vrev.set(T(0), T(8), 0.24)
vrev.set(T(58), T(70), 0.3)
vrev.set(T(92), T(104), 0.28)
vrev.set(T(100), T(104), 0.45)
REV_VOX += VOXP * np.convolve(vrev.v, np.ones(2000) / 2000, "same")[:, None]
for r, b in [(7, 2.5), (35, 2.5), (49, 2.0), (69, 2.5), (83, 2.0), (99, 2.5), (29, 3.0)]:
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
RLEAD *= (0.35 + 0.65 * sc_saw)[:, None]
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
KICK = pbproc(KICK, pb.Pedalboard([pb.HighpassFilter(28), pb.PeakFilter(cutoff_frequency_hz=3000, gain_db=-1.5, q=0.7),
                                   pb.Gain(-1)]))   # the blast kick is bright: 1.5 dB out of the voice band
KICK += pbproc(KTEASE, pb.Pedalboard([pb.HighpassFilter(28)]))
SBASS = svf(SBASS, 170, "hp", poles=2)
FX = FX * (sc_fx[:, None] * 0.4 + 0.6)
PERC = svf(PERC, 280, "hp", poles=2)
PULSE = svf(PULSE, 30, "hp", poles=2)

DUCK = dict(KEYS=(0.6, 2400), SAW=(0.7, 2400), PAD=(0.45, 2400), STR=(0.45, 2400), CHOIR=(0.5, 2400),
            PIANO=(0.4, 2600), ARP=(0.5, 2400), LEAD=(0.55, 2400), RLEAD=(0.5, 2400), KICK=(0.75, 2600),
            SBASS=(0.5, 2000), FX=(0.5, 2400), PERC=(0.4, 2000), ATMOS=(0.3, 3000), CHOP=(0.5, 2400))

# ----------------------------------------------------------------------------- mix
LEVELS = dict(kick=-5.0, pulse=-6.0, vbass=-5.0, sub=-4.0, sbass=-15.0, saw=8.0, lead=-0.5, rlead=7.0, arp=6.0,
              piano=-0.5, pad=4.0, str=2.5, choir=3.0, atmos=-10.0, keys=-1.0, vox=7.5, chop=1.0, shout=7.0,
              perc=0.0, fx=-2.0, rv=-5.5, rc=-6.0, rm=-6.0, dv=-8.0, dc=-8.0, dm=-9.0)
bus = dict(kick=KICK, pulse=PULSE, vbass=VBASS, sub=SUB, sbass=SBASS, saw=SAW, lead=LEAD, rlead=RLEAD, arp=ARP,
           piano=PIANO, pad=PAD, str=STR, choir=CHOIR, atmos=ATMOS, keys=KEYS, vox=VOXP, chop=CHOP, shout=SHOUT_P,
           perc=PERC, fx=FX, rv=R_V, rc=R_C, rm=R_M, dv=D_V, dc=D_C, dm=D_M)
VOCAL_KEYS = ("vox", "rv", "dv")
CHOP_KEYS = ("chop", "shout", "rc", "dc")
GROUPS = dict(kick=["kick", "pulse"], bass=["vbass", "sub", "sbass"],
              synths=["saw", "lead", "rlead", "arp", "piano", "pad", "str", "choir", "keys"],
              vocals=["vox", "rv", "dv"], chops=["chop", "shout", "rc", "dc"], fx=["perc", "fx", "atmos", "rm", "dm"])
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
json.dump({"bpm": BPM, "beat_s": BEAT, "bar_s": BAR, "beats_per_bar": 4, "offset_s": OFF, "key": "A minor",
           "sections": [list(s) for s in SECTIONS],
           "chords": [[chord_at(r, 0), chord_at(r, 2)] for r in range(END)],
           "takes": [list(t) for t in TAKES], "cuts": CUTS,
           "shout_at": [T(37, 0.3), T(71, 0.3)],
           "lead_hook_climax": [[round(t, 3), round(L, 3), m] for t, L, m in EV_E],
           "kick_hits": [round(t, 4) for t, d in kick_hits if d >= 1.0]},
          open("work/arrangement.json", "w"), indent=1, default=float)
print(f"rendered premaster {mix.shape[0] / SR:.1f} s, peak {np.abs(mix).max():.2f}, {BPM:.2f} BPM")
