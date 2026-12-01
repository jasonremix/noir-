# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile", "mido"]
# ///
"""Lasst uns froh und munter sein – Kinder Hardtekk Remix.

    MOTION_REEL_SKILL=<skill> uv run froh-munter-hardtekk/audio/remix.py            full track + stems + MIDI
    MOTION_REEL_SKILL=<skill> uv run froh-munter-hardtekk/audio/remix.py --teaser   + teaser bed for the film

Source: the children's vocal of the supplied recording (Demucs stem, audio/stems/vocals.wav, 148 BPM,
B-flat major), varispeeded by 176/148 (= +3 semitones, the classic sped-up Kinder-Hardtekk voice) onto a
176 BPM grid in D-flat major. Everything else is synthesized here: distorted hardtekk kick, rolling
"tekk" bass on the three off-16ths, clap, hats, sleigh bells, supersaw lead playing the melody,
glockenspiel, pad, risers and snare rolls. Melody, chords and the verse grid were measured from the
recording (see docs/remix_notes.md).

Everything is placed in remix beats B (beat 0 = 0.0 s). A sung verse is addressed in verse beats w,
where w = 0 is the first word ("Lasst") and the verse runs w 0..40 (five 2-bar phrases P1..P5).
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
from scipy import signal

sys.path.insert(0, os.path.join(os.environ["MOTION_REEL_SKILL"], "scripts"))
from dsp import SR, filt, peq, saw, adsr, clap, hat, crash, riser, sub_drop, reverb_ir, limit, ebur128  # noqa: E402

FILM = Path(__file__).resolve().parents[1]
STEMS = FILM / "audio" / "stems"
OUT = FILM / "audio" / "remix"

BPM = 176.0
T = 60 / BPM
ORIG_BPM, ORIG_OFF = 148.0, 0.05461          # measured grid of the recording (2.8 ms rms fit)
RATIO = BPM / ORIG_BPM                       # varispeed factor -> +3.0 semitones
SEMI = 3
BARS = 88
END_B = BARS * 4
TAIL = 3.0
N = int((END_B * T + TAIL) * SR)
R = np.random.default_rng(176)

# ------------------------------------------------------------------ the song, as measured (B-flat)
# melody in verse beats (w, midi, beats); +SEMI when played
# Lasst(0) uns(1) froh(1.75, pushed) und(2.5) mun(3) ter(3.5) sein(4)
P1 = [(0, 65, 1), (1, 65, .75), (1.75, 65, .75), (2.5, 67, .5), (3, 65, .5), (3.5, 63, .5), (4, 62, 3.5)]
P2 = [(w + 8, {65: 63, 67: 65, 63: 62, 62: 60}[m], d) for w, m, d in P1]   # the same line a step lower
# the kids push the long notes of the refrain a 16th early ("Lus-tig, lus-tig", "bald", "da"); the lead follows
P3 = [(15.75, 58, 1), (16.75, 60, 1), (17.75, 62, 1), (18.75, 63, 1), (19.75, 65, .75), (20.5, 67, .5), (21, 65, .5),
      (21.5, 67, .5), (22, 65, 1.75)]
P4 = [(23.75, 70, 1.25), (25, 65, 1), (26, 65, .5), (26.5, 67, .5), (27, 65, .5), (27.5, 63, .5), (28, 62, 1),
      (29, 60, .75), (29.75, 65, 2)]
P5 = [(w + 8, m, d) for w, m, d in P4[:-1]] + [(37.75, 58, 2.25)]
MELODY = P1 + P2 + P3 + P4 + P5
# chords per verse (w0, w1, name); measured from the bass + keys stems
CHART = [(0, 8, "Bb"), (8, 12, "Cm"), (12, 16, "F"), (16, 20, "Bb"), (20, 24, "Gm"), (24, 26, "Bb"),
         (26, 28, "F"), (28, 32, "Bb"), (32, 34, "Bb"), (34, 38, "F"), (38, 40, "Bb")]
CHORD = {"Bb": (46, [58, 62, 65]), "Cm": (48, [60, 63, 67]), "F": (41, [57, 60, 65]),
         "Gm": (43, [55, 58, 62]), "Eb": (39, [55, 58, 63])}


def hzm(m):
    return 440.0 * 2 ** ((m - 69) / 12)


# ------------------------------------------------------------------ tracks + placement
TRACKS = ["kick", "bass", "clap", "hats", "bells", "lead", "glock", "pad", "vox", "fx"]
ARR_END = [None]   # teaser render: events starting at or after this beat are skipped


class Mix:
    def __init__(self):
        self.t = {k: np.zeros((2, N)) for k in TRACKS}
        self.send = np.zeros((2, N))      # reverb send
        self.dsend = np.zeros((2, N))     # dotted-8th delay send
        self.kicks = []                   # kick times (s) for the sidechain

    def put(self, track, sig, B, gain=1.0, pan=0.0, rev=0.0, dly=0.0):
        if ARR_END[0] is not None and B >= ARR_END[0] - 0.5:
            return
        s = int(round(B * T * SR))
        if sig.ndim == 1:
            a = (pan + 1) / 2
            sig = np.stack([sig * np.sqrt(1 - a), sig * np.sqrt(a)])
        if s < 0:
            sig, s = sig[:, -s:], 0
        e = min(N, s + sig.shape[1])
        if e <= s:
            return
        x = gain * sig[:, : e - s]
        self.t[track][:, s:e] += x
        if rev:
            self.send[:, s:e] += rev * x
        if dly:
            self.dsend[:, s:e] += dly * x


MX = Mix()


def tv(n):
    return np.arange(n) / SR


def fade(x, a=0.004, r=0.02):
    n = x.shape[-1]
    g = np.ones(n)
    na, nr = min(n, int(a * SR)), min(n, int(r * SR))
    if na:
        g[:na] = np.linspace(0, 1, na)
    if nr:
        g[n - nr:] *= np.linspace(1, 0, nr)
    return x * g


# ------------------------------------------------------------------ instruments
def hk_kick(tail=52.0, long=False):
    """Hardtekk kick: fast pitch drop into a tuned tail, driven hard, gated short for the rolling bass."""
    n = int((0.9 if long else 0.2) * SR)
    t = tv(n)
    f = tail + 480 * np.exp(-t / 0.008) + 120 * np.exp(-t / 0.045)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * (1 - np.exp(-t / 0.0006))
    x = np.tanh(5.5 * body * np.exp(-t / (0.35 if long else 0.12))) / np.tanh(5.5)
    x *= np.exp(-np.maximum(t - (0.30 if long else 0.042), 0) / (0.25 if long else 0.02))
    click = filt(R.standard_normal(n) * np.exp(-t / 0.0022), "bandpass", [1800, 9000]) * 0.45
    tok = np.sin(2 * np.pi * 1450 * t) * np.exp(-t / 0.005) * 0.35
    x = x + click + tok
    x = peq(peq(peq(x, 60, 3, 0.9), 300, -4, 1.3), 3400, 4, 1.0)
    return np.tanh(1.4 * x) / np.tanh(1.4)


def roll_note(m):
    """One 16th of the rolling tekk bass: saw+square, plucked low-pass, a little drive."""
    n = int(0.078 * SR)
    t = tv(n)
    f = hzm(m)
    raw = 0.6 * saw(f, n) + 0.25 * (saw(f, n) - saw(f, n, 0.5))
    bright = filt(raw, "lowpass", 2600) * np.exp(-t / 0.012)
    dark = filt(raw, "lowpass", 520)
    x = (bright * 0.8 + dark) * adsr(n, a=0.0015, d=0.05, s=0.55, r=0.018)
    return np.tanh(2.2 * x) * 0.8


def sub_note(m, beats):
    n = int(beats * T * SR)
    t = tv(n)
    x = np.sin(2 * np.pi * hzm(m) * t) + 0.15 * np.sin(4 * np.pi * hzm(m) * t)
    return fade(x * adsr(n, 0.02, 0.4, 0.8, 0.12), 0.02, 0.12)


def snare():
    n = int(0.28 * SR)
    t = tv(n)
    body = np.sin(2 * np.pi * (180 + 60 * np.exp(-t / 0.01)) * t) * np.exp(-t / 0.035) * 0.6
    noise = filt(R.standard_normal(n), "bandpass", [700, 7500]) * np.exp(-t / 0.07)
    return body + noise * 0.7


def clapsnare():
    c, s = clap(), snare()
    return np.tanh(1.5 * (c[: len(s)] * 0.9 + s * 0.6))


def sleigh(accent=1.0):
    """A shake of a ring of small bells: jittered inharmonic partials + a noise wash."""
    n = int(0.22 * SR)
    t = tv(n)
    x = filt(R.standard_normal(n), "highpass", 6000) * np.exp(-t / 0.03) * 0.25
    for _ in range(9):
        d = R.uniform(0, 0.018)
        f0 = R.uniform(3600, 8200)
        m = t >= d
        tt = t[m] - d
        for r, a in ((1.0, 1.0), (1.47, 0.6), (2.09, 0.35)):
            if f0 * r < 20000:
                x[m] += a * 0.12 * np.sin(2 * np.pi * f0 * r * tt + R.uniform(0, 6.28)) * np.exp(-tt / R.uniform(0.03, 0.09))
    return x * accent


def glock(m, length=1.8):
    n = int(length * SR)
    t = tv(n)
    f = hzm(m)
    x = np.zeros(n)
    for r, a, d in ((1, 1.0, 1.3), (2.756, 0.42, 0.42), (5.404, 0.2, 0.16), (8.933, 0.09, 0.07)):
        if f * r < 20000:
            x += a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d)
    x += filt(R.standard_normal(n) * np.exp(-t / 0.0015), "highpass", 4000) * 0.12
    return x * (1 - np.exp(-t / 0.0008))


DETUNE = np.array([-27, -16, -7, 0, 7, 16, 27]) / 1200
PANS = np.array([-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9])


def supersaw(m, beats, bright=1.0):
    """Hardtekk lead: 7 detuned saws spread in stereo + a square an octave up (the kid-bright edge)."""
    n = int((beats * T + 0.09) * SR)
    t = tv(n)
    f = hzm(m) * (1 + 0.004 * np.sin(2 * np.pi * 5.6 * np.maximum(t - 0.12, 0)) * np.clip((t - 0.12) / 0.2, 0, 1))
    scoop = 2 ** (-0.6 * np.exp(-t / 0.012) / 12)          # tiny pitch scoop into each note
    L, Rr = np.zeros(n), np.zeros(n)
    for dt, p in zip(DETUNE, PANS):
        v = saw(f * scoop * 2 ** dt, n, R.uniform())
        L += v * np.sqrt((1 - p) / 2)
        Rr += v * np.sqrt((1 + p) / 2)
    sq = (saw(2 * f * scoop, n) - saw(2 * f * scoop, n, 0.5)) * 0.22 * bright
    env = adsr(n, a=0.004, d=0.18, s=0.78, r=0.07)
    x = np.stack([L + sq, Rr + sq]) * env / 3.2
    x = np.stack([filt(c, "lowpass", 7500 * bright + 1500) for c in x])
    return np.tanh(1.4 * x)


def pad_chord(notes, beats):
    n = int((beats * T + 0.3) * SR)
    L, Rr = np.zeros(n), np.zeros(n)
    for m in notes:
        for dt, p in zip(DETUNE[1:-1] * 0.8, PANS[1:-1]):
            v = saw(hzm(m) * 2 ** dt, n, R.uniform())
            L += v * np.sqrt((1 - p) / 2)
            Rr += v * np.sqrt((1 + p) / 2)
    env = adsr(n, a=0.12, d=0.3, s=0.85, r=0.28)
    x = np.stack([filt(L, "lowpass", 2200), filt(Rr, "lowpass", 2200)]) * env
    return x / (3 * len(notes))


def snare_roll(B0, B1, gain=0.5):
    """Accelerating roll: quarters -> 8ths -> 16ths -> 32nds over the window, rising in level and pitch."""
    span = B1 - B0
    b = B0
    while b < B1 - 1e-6:
        p = (b - B0) / span
        step = 1.0 if p < 0.25 else 0.5 if p < 0.5 else 0.25 if p < 0.8 else 0.125
        s = snare()
        k = 1 + 0.5 * p                      # pitch up by resampling
        s = np.interp(np.arange(0, len(s), k), np.arange(len(s)), s)
        MX.put("fx", s, b, gain * (0.35 + 0.65 * p ** 1.5), pan=0.1 * np.sin(b * 3), rev=0.25)
        b += step


# ------------------------------------------------------------------ the vocal
def load_vocal():
    y, sr0 = sf.read(STEMS / "vocals.wav", always_2d=True)
    y = y.T.astype(np.float64)
    y = librosa.resample(y, orig_sr=sr0 * RATIO, target_sr=SR, res_type="soxr_hq")
    # gate the separation's bleed between lines
    env = np.sqrt(signal.lfilter([1 - 0.999], [1, -0.999], (y ** 2).mean(axis=0)))
    db = 20 * np.log10(env + 1e-9)
    g = np.clip((db + 48) / 10, 0, 1)
    g = signal.lfilter([1 - 0.995], [1, -0.995], g)
    y = y * g
    # clean + bright: low cut, mud cut, presence, air
    y = np.stack([peq(peq(peq(filt(c, "highpass", 150), 280, -2.5, 1.0), 3200, 3.5, 0.9), 10500, 3.0, 0.7) for c in y])
    # compressor (3:1 over -20 dBFS peak-ish, 5 ms / 90 ms)
    lvl = np.abs(y).max(axis=0)
    a, r = np.exp(-1 / (0.005 * SR)), np.exp(-1 / (0.09 * SR))
    e = signal.lfilter([1 - r], [1, -r], lvl)          # cheap release-weighted envelope
    e = np.maximum(e, signal.lfilter([1 - a], [1, -a], lvl))
    edb = 20 * np.log10(e + 1e-9)
    gr = np.where(edb > -20, (-20 - edb) * (1 - 1 / 3), 0)
    y = y * 10 ** (gr / 20)
    return np.tanh(1.6 * y) / 1.6


VOC = None


def vtime(verse, w):
    """Time (s) in the varispeeded vocal of verse beat w of verse k (verse k sings from song beat 40k+1)."""
    return (ORIG_OFF + (40 * verse + 1 + w) * (60 / ORIG_BPM)) / RATIO


def vseg(verse, w0, w1, fi=0.012, fo=0.06, pitch=1.0):
    s0, s1 = int(round(vtime(verse, w0) * SR)), int(round(vtime(verse, w1) * SR))
    x = fade(VOC[:, s0:s1].copy(), fi, fo)
    if pitch != 1.0:
        idx = np.arange(0, x.shape[1], pitch)
        x = np.stack([np.interp(idx, np.arange(x.shape[1]), c) for c in x])
    return x


def sing(verse, w0, w1, B_w0, gain=1.0, rev=0.12, dly=0.0, **kw):
    """Place verse beats w0..w1 of a verse with w0 landing on remix beat B_w0."""
    MX.put("vox", vseg(verse, w0, w1, **kw), B_w0, gain, rev=rev, dly=dly)


# ------------------------------------------------------------------ harmony + melody helpers
CHORDLINE = []   # (B0, B1, name) for the whole track, in B-flat names (played +SEMI)
NOTES = {"lead": [], "glock": [], "bass": [], "pad": []}   # for the MIDI export: (B, midi, beats, vel)


def chords_for(Bw0, w0, w1):
    """Chord chart of a verse window w0..w1 placed with verse beat 0 at remix beat Bw0."""
    for a, b, name in CHART:
        a2, b2 = max(a, w0), min(b, w1)
        if a2 < b2:
            CHORDLINE.append((Bw0 + a2, Bw0 + b2, name))


def chord_at(B):
    for a, b, name in CHORDLINE:
        if a <= B < b:
            return name
    return None


def melody(Bw0, w0, w1, inst, gain=1.0, octave=0, **kw):
    for w, m, d in MELODY:
        if w0 <= w < w1:
            mm = m + SEMI + 12 * octave
            B = Bw0 + w
            if ARR_END[0] is not None and B >= ARR_END[0]:
                continue
            if inst == "lead":
                MX.put("lead", supersaw(mm, d * 0.96, kw.get("bright", 1.0)), B, gain, rev=0.22, dly=kw.get("dly", 0.0))
            else:
                MX.put("glock", glock(mm), B, gain, pan=kw.get("pan", 0.0), rev=0.3, dly=kw.get("dly", 0.0))
            NOTES[inst].append((B, mm, d, 100))


# ------------------------------------------------------------------ arrangement
def drums(B0, B1, kick=True, roll=True, clp=True, hats=True, bells=True, kick_lp=None, skip_last=False):
    for B in range(int(B0), int(B1)):
        if skip_last and B == int(B1) - 1:
            continue
        name = chord_at(B) or "Bb"
        root = CHORD[name][0] + SEMI
        while hzm(root) >= 104:
            root -= 12
        while hzm(root) < 52:
            root += 12
        if kick:
            k = hk_kick()
            if kick_lp is not None:
                fc = kick_lp(B)
                k = filt(k, "lowpass", fc, 4) * (1.4 if fc < 800 else 1.0)
            MX.put("kick", k, B, 1.0)
            MX.kicks.append(B * T)
        if roll:
            for j in (1, 2, 3):
                MX.put("bass", roll_note(root), B + j / 4, 0.95 if j == 1 else 0.85)
            NOTES["bass"] += [(B + j / 4, root, 0.25, 100) for j in (1, 2, 3)]
        if clp and B % 2 == 1:
            MX.put("clap", clapsnare(), B, 0.75, rev=0.18)
        if hats:
            MX.put("hats", hat(open_=True)[: int(0.13 * SR)], B + 0.5, 0.5, pan=0.15)
            for j in (1, 3):
                MX.put("hats", hat(), B + j / 4, 0.22, pan=-0.25)
        if bells:
            for j in range(4):
                MX.put("bells", sleigh(1.0 if j == 2 else 0.55), B + j / 4, 0.5, pan=0.35 * np.sin(B + j))


def pads(B0, B1, gain=0.5, glock_arp=False):
    for a, b, name in CHORDLINE:
        a2, b2 = max(a, B0), min(b, B1)
        if a2 >= b2:
            continue
        notes = [m + SEMI for m in CHORD[name][1]]
        MX.put("pad", pad_chord(notes, b2 - a2), a2, gain, rev=0.25)
        NOTES["pad"] += [(a2, m, b2 - a2, 80) for m in notes]
        if glock_arp:
            arp = notes + [notes[0] + 12, notes[1] + 12]
            k = 0
            B = a2
            while B < b2 - 1e-6:
                MX.put("glock", glock(arp[k % len(arp)] + 12, 0.9), B, 0.16, pan=0.5 * np.sin(k * 1.7), rev=0.35, dly=0.3)
                k += 1
                B += 0.5


def subs(B0, B1, gain=0.6):
    for a, b, name in CHORDLINE:
        a2, b2 = max(a, B0), min(b, B1)
        if a2 < b2:
            MX.put("bass", sub_note(CHORD[name][0] + SEMI - 12, b2 - a2), a2, gain)


def build_fx(B0, B1, gain=1.0):
    span = (B1 - B0) * T
    MX.put("fx", riser(span), B0, 0.4 * gain)
    snare_roll(B0, B1 - 0.5, 0.4 * gain)


def kick_roll(B0, B8, B16, B_end):
    """Build kicks: low-passed quarters opening up, then 8ths, then 16ths; kept under the drop's level."""
    for B in np.arange(B0, B8, 1.0):
        MX.put("kick", filt(hk_kick(), "lowpass", 300 + 2500 * ((B - B0) / (B8 - B0)) ** 2, 2), B, 0.6)
    for B in np.arange(B8, B16, 0.5):
        MX.put("kick", filt(hk_kick(), "lowpass", 3000, 2), B, 0.45)
    for B in np.arange(B16, B_end, 0.25):
        MX.put("kick", filt(hk_kick(), "lowpass", 2500, 2), B, 0.32 + 0.1 * (B - B16) / (B_end - B16))


def drop_fx(B):
    MX.put("fx", crash(2.4), B, 0.55, rev=0.2)
    MX.put("fx", sub_drop(1.3, 90, 38), B, 0.7)
    rc = crash(1.4)[::-1].copy()
    MX.put("fx", rc * np.linspace(0, 1, len(rc)) ** 2, B - 1.4 / T, 0.35)


def stutter(verse, w0, wlen, B0, B1, step0=0.5, rise=1.12):
    """Repeat one chopped syllable from B0 to B1, halving the step half-way, pitching up each hit."""
    B, k = B0, 0
    while B < B1 - 1e-6:
        step = step0 if B < (B0 + B1) / 2 else step0 / 2
        MX.put("vox", vseg(verse, w0, w0 + min(wlen, step * 0.95), 0.003, 0.012, pitch=rise ** (k / 4)), B, 0.95, rev=0.15)
        B += step
        k += 1


def arrange():
    # INTRO  B0-32: glock plays the opening line, then the kids sing it filtered over a rising kick
    chords_for(0, 0, 16)
    chords_for(16, 0, 16)
    melody(0, 0, 16, "glock", 0.55, octave=1, dly=0.15)
    melody(16, 0, 16, "glock", 0.35, octave=1)
    pads(0, 32, 0.32)
    for B in range(0, 32):
        for j in (0, 2):
            MX.put("bells", sleigh(0.8 if j == 2 else 0.4), B + j / 4, 0.4 if B >= 8 else 0.2, pan=0.4 * np.sin(B))
    tel = vseg(1, -0.4, 8)
    MX.put("vox", np.stack([filt(c, "bandpass", [380, 3400], 2) for c in tel]) * 1.6, 16 - 0.4, 0.9, rev=0.35, dly=0.3)
    sing(1, 7.6, 16, 24 - 0.4, 0.95, rev=0.3)
    drums(16, 32, roll=False, clp=False, hats=False, bells=False, kick_lp=lambda B: 180 * (14 ** ((B - 16) / 15)))
    drums(24, 32, kick=False, roll=False, clp=False, bells=False)
    build_fx(28, 32, 0.8)
    MX.put("fx", crash(2.4), 32, 0.5, rev=0.2)

    # VERSE A  B32-72: verse 2 over the full groove
    chords_for(32, 0, 40)
    sing(2, -0.4, 40.4, 32 - 0.4)
    drums(32, 72, skip_last=True)
    pads(32, 72, 0.22)
    melody(32, 15.5, 40, "glock", 0.22, octave=1, pan=0.3)

    # BREAK 1  B72-88: refrain (verse 3), no kick, big room
    chords_for(56, 16, 32)
    sing(3, 15.75, 32, 72 - 0.25, rev=0.35, dly=0.25)
    pads(72, 88, 0.45, glock_arp=True)
    subs(72, 88, 0.5)
    for B in range(72, 88):
        MX.put("bells", sleigh(0.6), B + 0.5, 0.25, pan=0.4 * np.sin(B))
    # BUILD 1  B88-104: "Lus-tig! Lus-tig!" chops, tralala, stutter, kick roll, riser, silence before the drop
    CHORDLINE.append((88, 104, "F"))
    for B in (88, 90, 92, 94):           # chops start just before the pushed "Lus" so it lands on the beat
        sing(1, 15.72, 17.7, B, 1.0, rev=0.2)
    sing(1, 19.72, 23.7, 96, 1.0, rev=0.2)
    stutter(1, 22, 0.24, 100, 103.5)
    kick_roll(88, 96, 100, 103.5)
    pads(88, 103.5, 0.35)
    build_fx(88, 104)

    # DROP 1  B104-168: verse 1 + refrain again, lead on the melody
    drop_fx(104)
    chords_for(104, 0, 40)
    chords_for(128, 16, 40)
    sing(1, -0.4, 40.4, 104 - 0.4)
    sing(1, 15.75, 40.4, 144 - 0.25)
    melody(104, 0, 40, "lead", 0.5)
    melody(128, 15.5, 40, "lead", 0.5)
    melody(128, 15.5, 40, "glock", 0.25, octave=1)
    drums(104, 168, skip_last=True)
    pads(104, 168, 0.3)
    MX.put("fx", crash(2.0), 120, 0.35, rev=0.2)
    MX.put("fx", crash(2.4), 144, 0.45, rev=0.2)

    # VERSE B  B168-208: verse 3, groove without lead
    chords_for(168, 0, 40)
    sing(3, -0.4, 40.4, 168 - 0.4)
    drums(168, 176, roll=False, clp=False)
    drums(176, 208)
    pads(168, 208, 0.22, glock_arp=True)
    MX.put("fx", crash(2.4), 168, 0.4, rev=0.2)
    snare_roll(204, 208, 0.35)

    # BREAK 2  B208-224: "bald ist Nikolausabend da" x2 (verse 4); BUILD 2 B224-240 with the title line
    chords_for(184, 24, 40)
    sing(4, 23.85, 40.4, 208 - 0.15, rev=0.35, dly=0.25)
    pads(208, 224, 0.45, glock_arp=True)
    subs(208, 224, 0.5)
    CHORDLINE.append((224, 232, "Bb"))
    CHORDLINE.append((232, 240, "F"))
    sing(1, -0.4, 8, 224 - 0.4, 1.0, rev=0.25, dly=0.2)
    for B in (232, 234):
        sing(1, 15.72, 17.7, B, 1.0, rev=0.2)
    sing(1, 19.72, 23.7, 236, 1.0, rev=0.2)
    stutter(1, 22, 0.24, 238, 239.5, step0=0.25, rise=1.18)
    kick_roll(224, 232, 236, 239.5)
    pads(224, 239.5, 0.35)
    build_fx(224, 240, 1.1)

    # DROP 2  B240-304: verse 4 + refrain, lead doubled an octave up
    drop_fx(240)
    chords_for(240, 0, 40)
    chords_for(264, 16, 40)
    sing(4, -0.4, 40.4, 240 - 0.4)
    sing(4, 15.75, 40.4, 280 - 0.25)
    for Bw0, a, b in ((240, 0, 40), (264, 15.5, 40)):
        melody(Bw0, a, b, "lead", 0.5)
        melody(Bw0, a, b, "lead", 0.2, octave=1, bright=0.7)
        melody(Bw0, a, b, "glock", 0.22, octave=1)
    drums(240, 304, skip_last=True)
    pads(240, 304, 0.3)
    for B in range(240, 304):
        MX.put("hats", hat()[: int(0.05 * SR)], B + 0.75, 0.18, pan=0.4)
    MX.put("fx", crash(2.0), 256, 0.35, rev=0.2)
    MX.put("fx", crash(2.4), 280, 0.45, rev=0.2)

    # OUTRO  B304-352: verse 5; the beat runs to the last line, then the kids alone with bells + glock
    drop_fx(304)
    chords_for(304, 0, 40)
    sing(5, -0.4, 40.4, 304 - 0.4)
    drums(304, 336)
    pads(304, 344, 0.28)
    melody(304, 0, 40, "glock", 0.3, octave=1, dly=0.15)
    subs(336, 344, 0.45)
    for B in range(336, 348):
        MX.put("bells", sleigh(0.7), B + 0.5, 0.3, pan=0.4 * np.sin(B))
    CHORDLINE.append((344, 352, "Bb"))
    MX.put("kick", hk_kick(long=True), 344, 1.0)
    MX.put("fx", crash(3.0), 344, 0.5, rev=0.3)
    pads(344, 352, 0.4)
    for k, m in enumerate([58, 62, 65, 70, 74, 77]):
        MX.put("glock", glock(m + SEMI + 12, 2.5), 344 + k * 0.5, 0.3, rev=0.4, dly=0.2)


# ------------------------------------------------------------------ mixdown
LEVEL = {"kick": 1.25, "bass": 0.42, "clap": 0.75, "hats": 0.3, "bells": 0.42, "lead": 0.5,
         "glock": 0.55, "pad": 0.5, "vox": 1.55, "fx": 0.6}
DUCK = {"pad": 0.7, "lead": 0.35, "bells": 0.3, "glock": 0.2, "vox": 0.12, "hats": 0.2}


def duck(kt, depth, release):
    """Kick sidechain gain: 2 ms dip to 1-depth, exponential recovery; windowed so it stays cheap."""
    g = np.ones(N)
    L = int(6 * release * SR)
    e = 1 - depth * np.exp(-np.arange(L) / SR / release)
    a = int(0.002 * SR)
    e[:a] = np.linspace(1, 1 - depth, a)
    for k in kt:
        s = int(k * SR)
        seg = g[s:s + L]
        np.minimum(seg, e[:len(seg)], out=seg)
    return g


def mixdown():
    sc = {}
    kt = np.array(MX.kicks)
    for k, depth in DUCK.items():
        sc[k] = duck(kt, depth, 0.09)
    stems = {}
    for k in TRACKS:
        x = MX.t[k] * LEVEL[k]
        if k in sc:
            x = x * sc[k]
        stems[k] = x
    # returns: hall + dotted-8th ping-pong delay, both ducked by the kick
    ir = reverb_ir(length=2.4, decay=0.55, seed_=7)
    send = np.stack([filt(c, "highpass", 300) for c in MX.send])
    hall = np.stack([signal.fftconvolve(send[c], ir[c])[:N] for c in range(2)]) * 0.55
    d = int(0.75 * T * SR)
    ds = np.stack([filt(c, "bandpass", [400, 6000]) for c in MX.dsend])
    dl = np.zeros_like(ds)
    for k in range(1, 5):
        sh = d * k
        dl[(k + 1) % 2, sh:] += ds.sum(axis=0)[:-sh] * 0.5 ** k
    stems["returns"] = (hall + dl * 0.6) * duck(kt, 0.55, 0.12)
    return stems


def master(x, target=-9.0):
    """Bus glue + loudness: soft-clip drive into a true-peak-safe limiter, gain found by measuring."""
    x = np.stack([peq(peq(c, 40, 1.0, 0.7), 12000, 1.5, 0.7) for c in x])
    x = np.stack([filt(c, "highpass", 25, 2) for c in x])
    tmp = OUT / "_probe.wav"
    g = 1.0
    for _ in range(5):
        y = limit(np.tanh(g * x * 0.9) / 0.9, ceiling_db=-1.0)
        sf.write(tmp, y.T, SR, subtype="FLOAT")
        lufs, _ = ebur128(tmp)
        g *= 10 ** ((target - lufs) / 20)
    tmp.unlink()
    return limit(np.tanh(g * x * 0.9) / 0.9, ceiling_db=-1.0)


def write_midi(path):
    import mido
    mid = mido.MidiFile(ticks_per_beat=480)
    meta = mido.MidiTrack()
    meta.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(BPM)))
    meta.append(mido.MetaMessage("key_signature", key="Db"))
    meta.append(mido.MetaMessage("track_name", name="Lasst uns froh und munter sein - Kinder Hardtekk Remix"))
    mid.tracks.append(meta)
    for ch, (name, prog) in enumerate((("lead", 81), ("glock", 9), ("bass", 38), ("pad", 90))):
        ev = []
        for B, m, d, v in NOTES[name]:
            ev.append((int(round(B * 480)), 1, m, v))
            ev.append((int(round((B + d * 0.95) * 480)), 0, m, 0))
        ev.sort(key=lambda e: (e[0], e[1]))
        tr = mido.MidiTrack()
        tr.append(mido.MetaMessage("track_name", name=name))
        tr.append(mido.Message("program_change", channel=ch, program=prog))
        now = 0
        for tick, on, m, v in ev:
            tr.append(mido.Message("note_on" if on else "note_off", channel=ch, note=int(m), velocity=v, time=tick - now))
            now = tick
        mid.tracks.append(tr)
    mid.save(path)


def to_mp3(wav, mp3, br="320k"):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav), "-codec:a", "libmp3lame",
                    "-b:a", br, str(mp3)], check=True)


def render(end=None):
    global MX, CHORDLINE
    MX, CHORDLINE[:] = Mix(), []
    for k in NOTES:
        NOTES[k].clear()
    ARR_END[0] = end
    arrange()
    if end is not None:            # teaser ending: one long kick + crash, the kids' last "da" rings out
        ARR_END[0] = None
        MX.put("kick", hk_kick(long=True), end, 1.1)
        MX.put("fx", crash(3.0), end, 0.55, rev=0.35)
        MX.put("fx", sub_drop(1.6, 80, 34), end, 0.6)
        MX.kicks.append(end * T)
    return mixdown()


def main():
    global VOC
    ap = argparse.ArgumentParser()
    ap.add_argument("--teaser", action="store_true", help="also write the teaser bed + beats.json for the film")
    ap.add_argument("--teaser-from", type=float, default=88)
    ap.add_argument("--teaser-to", type=float, default=144)
    a = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    VOC = load_vocal()

    stems = render()
    full = sum(stems.values())
    inst = sum(v for k, v in stems.items() if k != "vox")
    end = int((END_B * T + TAIL) * SR)
    m_full = master(full)[:, :end]
    # instrumental with the same master gain curve is not needed for DJ use; master it on its own
    m_inst = master(inst)[:, :end]
    title = "Lasst_uns_froh_und_munter_sein_Kinder_Hardtekk_Remix"
    sf.write(OUT / f"{title}.wav", m_full.T, SR, subtype="PCM_24")
    sf.write(OUT / f"{title}_Instrumental.wav", m_inst.T, SR, subtype="PCM_24")
    to_mp3(OUT / f"{title}.wav", OUT / f"{title}.mp3")
    to_mp3(OUT / f"{title}_Instrumental.wav", OUT / f"{title}_Instrumental.mp3")
    sd = OUT / "stems"
    sd.mkdir(exist_ok=True)
    peak = max(np.abs(v).max() for v in stems.values())
    for k, v in stems.items():
        sf.write(sd / f"{k}.wav", (v[:, :end] / peak * 0.5).T, SR, subtype="PCM_24")
    write_midi(OUT / f"{title}.mid")
    sections = [("intro", 0), ("verse_a", 32), ("break_1", 72), ("build_1", 88), ("drop_1", 104), ("verse_b", 168),
                ("break_2", 208), ("build_2", 224), ("drop_2", 240), ("outro", 304), ("end", 344)]
    json.dump({"bpm": BPM, "period": T, "offset": 0.0, "key": "Db major", "bars": BARS, "duration": end / SR,
               "sections": [{"name": n, "beat": b, "time": round(b * T, 3)} for n, b in sections],
               "chords": [[a, b, n] for a, b, n in sorted(CHORDLINE)]},
              open(OUT / "remix_grid.json", "w"), indent=1)
    lufs, peak_db = ebur128(OUT / f"{title}.wav")
    print(f"full: {end / SR:.1f}s  {lufs:.1f} LUFS  peak {peak_db:.1f} dBFS")

    if a.teaser:
        B0, B1 = a.teaser_from, a.teaser_to
        st = render(end=B1)
        mix = sum(st.values())
        s0, s1 = int(round(B0 * T * SR)), int(round((B1 * T + 1.9) * SR))
        bed = mix[:, s0:s1].copy()
        bed[:, -int(0.6 * SR):] *= np.linspace(1, 0, int(0.6 * SR)) ** 2
        bed *= 10 ** (-3 / 20) / np.abs(bed).max()
        sf.write(FILM / "audio" / "music.wav", bed.T, SR, subtype="PCM_24")
        dur = bed.shape[1] / SR
        nb = int(dur / T) + 1
        beats = [round(i * T, 5) for i in range(nb)]
        rms = np.sqrt((bed ** 2).mean(axis=0))
        bar_energy = [round(float(rms[int(i * 4 * T * SR): int((i + 1) * 4 * T * SR)].mean()), 4) for i in range(int(nb / 4))]
        json.dump({"bpm": BPM, "period": round(T, 6), "offset": 0.0, "beats": beats, "fit_inliers": nb,
                   "fit_residual_ms": 0.0,
                   "sections": [{"name": "build", "beat": 0}, {"name": "drop", "beat": 104 - B0},
                                {"name": "refrain", "beat": 120 - B0}, {"name": "end", "beat": B1 - B0}],
                   "source": f"remix beats {B0:g}-{B1:g} (built on the 176 BPM grid, beat 0 = remix beat {B0:g})",
                   "downbeats": beats[::4], "bar_energy": bar_energy, "duration": round(dur, 3)},
                  open(FILM / "beats.json", "w"), indent=1)
        fj = json.load(open(FILM / "film.json"))
        fj["duration"] = round(dur, 3)
        json.dump(fj, open(FILM / "film.json", "w"), indent=1)
        print(f"teaser bed: {dur:.2f}s from remix beat {B0:g} (drop at film beat {104 - B0:g})")


if __name__ == "__main__":
    main()
