# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""Es schneit – Kinder-Hardstyle-Remix (ZAEVEN Remix). 150 BPM, C-Dur, Vocals +3 Halbtöne.

    MOTION_REEL_SKILL=<skill> uv run es-schneit-hardstyle/audio/score.py

Input (original + stems stay out of git; made from the supplied MP3):
    audio/src/original.wav        the original, decoded
    audio/orig_bars.json          its tracked beat grid (≈120 BPM, hand-played, drifts ±2 %; tools/track_bars.py)
    audio/stems/*.wav             Demucs htdemucs stems (vocals, other, bass, drums; tools/separate.py)
Output:
    audio/remix/es_schneit_hardstyle_full.wav   the full remix, mastered (-9 LUFS, -1 dBTP)
    audio/remix/events.json                     sung "schneit" hits etc. on the remix clock
    audio/music.wav + beats.json                the TikTok preview cut (film clock), pre-master

The vocal is re-timed bar by bar: every beat the tracker found in the original is pinned to a beat
of the 150 BPM grid (rubberband R3 with a time map), so the drift of the hand-played original
disappears and the words sit on the kick. Pitch +3 semitones (A major -> C major; +2.9 applied, the
original is ~10 cents sharp) by polyphase resampling: brighter and "kinder", without the full
nightcore chipmunk. Everything else is synthesized here, seeded. Requires the rubberband CLI.
"""

import json
import os
import subprocess
import sys
import tempfile
from fractions import Fraction
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

sys.path.insert(0, os.path.join(os.environ["MOTION_REEL_SKILL"], "scripts"))
import dsp  # noqa: E402
from dsp import SR, NOTE, adsr, ebur128, filt, limit, peq, saw, tvec  # noqa: E402

FILM = Path(__file__).resolve().parent.parent
A = FILM / "audio"
BPM = 150.0
BEAT = 60.0 / BPM
SEMI = 3
END_RB = 408                      # last downbeat (R102.1) of the full remix
PREVIEW = (18, 80)                # TikTok cut: remix beats 18 .. 80 (+ tail)
TAIL = 2.0

dsp.seed(20261201)
rng = np.random.default_rng(1201)


def T(rb):
    return rb * BEAT


def mhz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def nm(s):
    return dsp.midi(s)


# ------------------------------------------------------------------ harmony
QUAL = {"": (0, 4, 7), "m": (0, 3, 7), "7": (0, 4, 7, 10), "sus": (0, 5, 7)}


def parse(ch):
    name, _, bass = ch.partition("/")
    root = name[:2] if len(name) > 1 and name[1] in "#b" else name[:1]
    r = NOTE[root]
    return r, QUAL[name[len(root):]], (NOTE[bass] if bass else r)


def tones(ch, lo, hi):
    r, iv, _ = parse(ch)
    pcs = {(r + i) % 12 for i in iv}
    return [m for m in range(lo, hi + 1) if m % 12 in pcs]


def bassnote(ch, lo=35):
    return lo + (parse(ch)[2] - lo) % 12


def bars(*chs):
    out = []
    for c in chs:
        if isinstance(c, str):
            out += [c] * 4
        elif len(c) == 2:
            out += [c[0]] * 2 + [c[1]] * 2
        else:
            out += list(c)
    return out


# Refrain / verse / bridge chords measured in the original (A major), moved up 3 semitones.
REF = bars("F", ("F", "C"), "C", ("C", "C/E", "F", "C"), "F", ("F", "C"), "C", ("C", "C/E", "F", "F"))
VERSE = bars("C", "C7", ("Bb", "F/A"), "C")
HOOKCH = bars("F", "C", "G", "Am", "F", "C", "G", "C")
BRIDGE = bars(("C", "F"), ("C/E", "G", "C", "C"), "F", ("C", "G", "C", "C"), ("F", "F", "F", "F7"), "D7",
              ("Gm", "Gm", "Gm", "G7"), ("C", "C", "C7/Bb", "C7/Bb"), ("C7/Bb", "Am", "Am", "Am"), ("G", "C", "C", "C"))

CH = {}


def lay(rb0, seq):
    for i, c in enumerate(seq):
        CH[rb0 + i] = c


lay(0, HOOKCH[:16])                 # R0-3   intro, music box
lay(16, bars("Dm", "F", "F", "G"))   # R4-7   tag + build
lay(32, REF)                         # R8-15  refrain 1 (full kick)
lay(64, HOOKCH[:16])                 # R16-19 lead hook
lay(80, VERSE)                       # R20-23 verse 1
lay(96, REF)                         # R24-31 refrain 2 (break)
lay(128, HOOKCH + HOOKCH)            # R32-47 drop 1
lay(192, bars("F", "C", "G", "C"))   # R48-51 breather
lay(208, VERSE)                      # R52-55 verse 2
lay(224, REF)                        # R56-63 refrain 3 (full kick)
lay(256, bars("F"))                  # R64
lay(260, BRIDGE)                     # R65-74 bridge (original band underneath)
lay(300, bars("C", "C", "C", "C", "C"))  # R75-79 build
lay(320, REF)                        # R80-87 final refrain
lay(352, bars("F", "F"))             # R88-89 tag
lay(360, HOOKCH)                     # R90-97 drop 2
lay(392, bars("F", "C", "G", "C", "C"))  # R98-102 outro


def chord(rb):
    return CH.get(int(np.floor(rb + 1e-6)), "C")


# Lead hook: (start eighth, length in eighths, note) over HOOKCH, 8 bars.
HOOK = [
    (0, 2, "C6"), (2, 1, "A5"), (3, 2, "C6"), (5, 1, "A5"), (6, 2, "F6"),
    (8, 1, "E6"), (9, 1, "D6"), (10, 2, "C6"), (12, 1, "G5"), (13, 1, "C6"), (14, 2, "E6"),
    (16, 2, "D6"), (18, 1, "B5"), (19, 2, "D6"), (21, 1, "B5"), (22, 2, "G6"),
    (24, 1, "E6"), (25, 1, "D6"), (26, 2, "C6"), (28, 1, "B5"), (29, 1, "C6"), (30, 2, "E6"),
    (32, 2, "C6"), (34, 1, "A5"), (35, 2, "C6"), (37, 1, "A5"), (38, 2, "F6"),
    (40, 1, "G6"), (41, 1, "F6"), (42, 2, "E6"), (44, 1, "D6"), (45, 1, "C6"), (46, 2, "E6"),
    (48, 1, "D6"), (49, 1, "E6"), (50, 1, "F6"), (51, 1, "E6"), (52, 2, "D6"), (54, 1, "B5"), (55, 1, "G5"),
    (56, 6, "C6"), (62, 1, "G5"), (63, 1, "B5"),
]


def hook_notes(bar0, bar1):
    """Notes of hook bars [bar0, bar1) as (beat offset from bar0, beats, midi)."""
    out = []
    for s, ln, n in HOOK:
        if bar0 * 8 <= s < bar1 * 8:
            out.append(((s - bar0 * 8) / 2, ln / 2, nm(n)))
    return out


# ------------------------------------------------------------------ instruments
def env(n, gate, a, d, s, r):
    t = tvec(n)
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    return e * np.where(t < gate, 1.0, np.clip(1 - (t - gate) / max(r, 1e-4), 0, 1))


def stereo(x, pan=0.0):
    a = (pan + 1) / 2
    return np.stack([x * np.sqrt(1 - a), x * np.sqrt(a)])


def supersaw(ms, gate, voices=7, cents=22, cutoff=6500, a=0.004, d=0.18, s=0.75, r=0.09, octave=0.3, hp=180):
    """Detuned-saw lead / stab / pad, stereo. ms: midi note or list of notes."""
    ms = [ms] if np.isscalar(ms) else list(ms)
    n = int((gate + r + 0.01) * SR)
    L, R = np.zeros(n), np.zeros(n)
    for m in ms:
        f = mhz(m)
        for v in range(voices):
            c = (v - (voices - 1) / 2) / ((voices - 1) / 2)
            x = saw(f * 2 ** (c * cents / 1200), n, phase0=rng.uniform())
            p = 0.5 + 0.42 * c
            L += x * np.sqrt(1 - p)
            R += x * np.sqrt(p)
        if octave:
            x = saw(2 * f, n, phase0=rng.uniform()) * octave * voices ** 0.5
            L += x * 0.7
            R += x * 0.7
    e = env(n, gate, a, d, s, r) / (len(ms) * voices) ** 0.5
    out = np.stack([filt(filt(ch, "lowpass", cutoff, 2), "highpass", hp, 2) for ch in (L, R)]) * e
    return out


def bell(m, dur=1.6, bright=1.0, decay=0.55):
    """Glockenspiel / music box (FM + inharmonic bar partial)."""
    n = int(dur * SR)
    t = tvec(n)
    f = mhz(m)
    mod = bright * 2.0 * np.exp(-t / 0.10) * np.sin(2 * np.pi * f * 3.5 * t)
    x = np.sin(2 * np.pi * f * t + mod) * np.exp(-t / decay)
    x += 0.30 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.13)
    x += 0.12 * np.sin(2 * np.pi * f * 5.40 * t) * np.exp(-t / 0.05)
    return x * (1 - np.exp(-t / 0.0006)) * np.clip((dur - t) / 0.05, 0, 1)


def sleigh(accent=1.0, dur=0.3, k=12):
    n = int(dur * SR)
    t = tvec(n)
    x = np.zeros(n)
    for _ in range(k):
        t0 = abs(rng.normal(0, 0.010))
        f = rng.uniform(4300, 9800)
        m = t >= t0
        tt = t[m] - t0
        x[m] += np.sin(2 * np.pi * f * tt + rng.uniform(0, 6)) * np.exp(-tt / rng.uniform(0.02, 0.07)) * rng.uniform(0.3, 1)
    x += filt(rng.standard_normal(n), "highpass", 6500) * np.exp(-t / 0.025) * 0.5
    return x * accent / k ** 0.5


def hardkick(tail=0.225, f_tail=65.41, drive=3.6):
    """Hardstyle kick: punch + distorted tuned tail (kept kid-friendly: moderate drive)."""
    n = int(tail * SR)
    t = tvec(n)
    f = f_tail * (1 + 0.22 * np.exp(-t / 0.05)) + 1500 * np.exp(-t / 0.0032) + 240 * np.exp(-t / 0.028)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR)
    amp = (1 - np.exp(-t / 0.0004)) * (0.55 + 0.45 * np.exp(-t / 0.04)) * np.clip((tail - t) / 0.03, 0, 1)
    x = np.tanh(drive * x * amp + 0.2 * drive * (x * amp) ** 2)
    x = filt(x, "highpass", 28, 2)
    x = x + filt(x, "bandpass", [1100, 3600]) * 0.35
    x = x + filt(rng.standard_normal(n), "highpass", 3000) * np.exp(-t / 0.0012) * 0.45
    x = peq(peq(x, 58, 3.0, 0.8), 400, -4.0, 1.0)
    return x / np.abs(x).max()


def softkick():
    return dsp.kick() * 0.9


def revbass(m, dur=0.2):
    """Reverse bass: a decaying distorted note played backwards -> swells into the next kick."""
    n = int(dur * SR)
    t = tvec(n)
    f = mhz(m)
    x = np.sin(2 * np.pi * f * t) + 0.45 * saw(f, n)
    x = filt(np.tanh(2.4 * x), "lowpass", 1000, 2)
    y = (x * np.exp(-t / (dur * 0.42)))[::-1]
    return y * np.clip(t / 0.004, 0, 1) * np.clip((dur - t) / 0.005, 0, 1)


def sub(m, dur):
    n = int(dur * SR)
    t = tvec(n)
    return np.sin(2 * np.pi * mhz(m) * t) * env(n, dur - 0.08, 0.03, 0.4, 0.9, 0.08)


def bigclap():
    n = int(0.45 * SR)
    t = tvec(n)
    c = np.zeros(n)
    cl = dsp.clap()
    c[: len(cl)] += cl
    c += filt(rng.standard_normal(n), "bandpass", [1500, 7000]) * np.exp(-t / 0.07) * 0.5
    c += np.sin(2 * np.pi * 185 * t) * np.exp(-t / 0.045) * 0.35
    return c / np.abs(c).max()


def snare(bright=0.5):
    n = int(0.18 * SR)
    t = tvec(n)
    x = filt(rng.standard_normal(n), "bandpass", [1200 + 2500 * bright, 9000]) * np.exp(-t / 0.05)
    x += np.sin(2 * np.pi * (190 + 140 * bright) * t) * np.exp(-t / 0.03) * 0.6
    return x / np.abs(x).max()


def fit(x, n):
    return x[..., :n] if x.shape[-1] >= n else np.pad(x, [(0, 0)] * (x.ndim - 1) + [(0, n - x.shape[-1])])


# ------------------------------------------------------------------ buses
class Mix:
    def __init__(self, seconds):
        self.n = int(seconds * SR)
        self.bus = {}

    def add(self, name, sig, rb=None, gain=1.0, pan=0.0, at=None):
        b = self.bus.setdefault(name, np.zeros((2, self.n)))
        if sig.ndim == 1:
            sig = stereo(sig, pan)
        s = int(round((T(rb) if at is None else at) * SR))
        if s < 0:
            sig, s = sig[:, -s:], 0
        e = min(s + sig.shape[1], self.n)
        if e > s:
            b[:, s:e] += gain * sig[:, : e - s]

    def get(self, name):
        return self.bus.setdefault(name, np.zeros((2, self.n)))


def duck(times_rb, n, depth=0.6, release=0.11, attack=0.003):
    g = np.ones(n)
    L = int(0.5 * SR)
    tt = tvec(L)
    shape = np.where(tt < attack, 1 - depth * tt / attack, 1 - depth * np.exp(-(tt - attack) / release))
    for rb in times_rb:
        s = int(round(T(rb) * SR))
        if 0 <= s < n:
            e = min(n, s + L)
            g[s:e] = np.minimum(g[s:e], shape[: e - s])
    return g


def verb(x, wet, decay=0.8, length=2.6, pre_hp=250):
    w = np.stack([filt(c, "highpass", pre_hp, 2) for c in x])
    return x + wet * (dsp.reverb(w, wet=1.0, length=length, decay=decay) - w)


def delay(x, beats, fb=0.35, wet=0.25, lp=5000):
    """Ping-pong delay, each repeat darker."""
    d = int(T(beats) * SR)
    n = x.shape[1]
    y = np.zeros_like(x)
    tap = x
    for k in range(1, 6):
        if d * k >= n:
            break
        tap = np.stack([filt(c, "lowpass", lp, 1) for c in tap])
        sh = np.zeros_like(x)
        sh[:, d * k:] = tap[:, : n - d * k]
        y += (sh[::-1] if k % 2 else sh) * fb ** (k - 1)
    return x + wet * y


# ------------------------------------------------------------------ vocal re-timing
ORIG = json.loads((A / "orig_bars.json").read_text())
OB = np.array(ORIG["beats"])
P0, P1 = np.median(np.diff(OB[:17])), np.median(np.diff(OB[-17:]))


def OT(ob):
    def bt(j):
        if j < 0:
            return OB[0] + j * P0
        if j >= len(OB):
            return OB[-1] + (j - len(OB) + 1) * P1
        return OB[j]
    i = int(np.floor(ob))
    return bt(i) + (ob - i) * (bt(i + 1) - bt(i))


_STEMS = {}


def stem(name):
    if name not in _STEMS:
        x, sr = sf.read(A / "stems" / f"{name}.wav", always_2d=True)
        x = x.T
        if sr != SR:
            x = signal.resample_poly(x, SR // 100, sr // 100, axis=1)
        _STEMS[name] = x
    return _STEMS[name]


PITCH = SEMI - 0.10   # the original sits ~+10 cents sharp of A440 (vocal +15, band +6): land on concert pitch
RATIO = Fraction(2 ** (-PITCH / 12)).limit_denominator(4000)   # resample up/down for the pitch shift


def warp(name, ob0, ob1, k=1.0):
    """Stem between orig beats ob0..ob1, every orig beat pinned to k remix beats, pitch +PITCH.

    Two steps, because rubberband 3.3 drops the pitch scale when a time map is given (it warns
    "NaN ... Resetting it to default" and outputs the original key): first a polyphase resample
    (pitch up, faster), then rubberband R3 with the time map only (a stretch of ~5 %)."""
    cache = A / "stems" / "warped" / f"{name}_{ob0:.2f}_{ob1:.2f}_{k:.4f}_p{PITCH:.2f}.wav"
    if not cache.exists():
        cache.parent.mkdir(parents=True, exist_ok=True)
        x = stem(name)
        ta = OT(ob0)
        clip = x[:, int(round(ta * SR)): int(round(OT(ob1) * SR))]
        clip = signal.resample_poly(clip, RATIO.numerator, RATIO.denominator, axis=1)
        r = RATIO.denominator / RATIO.numerator          # speed-up factor of the resample
        obs = [ob0] + [float(i) for i in range(int(np.ceil(ob0)), int(np.floor(ob1)) + 1) if ob0 < i < ob1] + [ob1]
        # rubberband 3.3 (R3) also leaves the first time-map interval unstretched, which shifts everything
        # after it. A 0.25 s silent pre-roll mapped 1:1 absorbs that; it is trimmed off again below.
        P = int(0.25 * SR)
        clip = np.concatenate([np.zeros((2, P)), clip], axis=1)
        with tempfile.TemporaryDirectory() as td:
            src, out, mp = Path(td) / "in.wav", Path(td) / "out.wav", Path(td) / "map.txt"
            sf.write(src, clip.T, SR, subtype="FLOAT")
            lines = ["0 0", f"{P} {P}"]
            for o in obs[1:]:
                sfr = P + int(round((OT(o) - ta) / r * SR))
                tfr = P + int(round((o - ob0) * k * BEAT * SR))
                lines.append(f"{min(sfr, clip.shape[1])} {tfr}")
            mp.write_text("\n".join(lines) + "\n")
            dur = P / SR + (ob1 - ob0) * k * BEAT
            subprocess.run(["rubberband", "-3", "-q", "-D", f"{dur:.6f}", "-M", str(mp), str(src), str(out)],
                           check=True, stderr=subprocess.DEVNULL)
            y, _ = sf.read(out, always_2d=True)
            y = y[P:]
        sf.write(cache, y, SR, subtype="FLOAT")
    y, _ = sf.read(cache, always_2d=True)
    y = y.T
    f = int(0.008 * SR)
    y[:, :f] *= np.linspace(0, 1, f)
    y[:, -f:] *= np.linspace(1, 0, f)
    return y


def gate(x, thr_db=-42, floor_db=-30, hold=0.12):
    e = dsp.env_follow(np.abs(x).max(axis=0), 0.002, hold)
    thr = 10 ** (thr_db / 20)
    g = np.clip((e / thr) ** 2, 10 ** (floor_db / 20), 1.0)
    g = np.convolve(g, np.ones(96) / 96, mode="same")
    return x * g


def vocal_chain(x):
    x = np.stack([filt(c, "highpass", 140, 2) for c in x])
    x = np.stack([peq(peq(peq(c, 260, -3.0, 1.0), 3200, 3.0, 0.8), 9500, 2.5, 0.7) for c in x])
    # gentle compressor (RMS, 4:1 above -22 dBFS)
    e = dsp.env_follow(np.sqrt((x ** 2).mean(axis=0)), 0.005, 0.12)
    thr = 10 ** (-22 / 20)
    g = np.where(e > thr, (np.maximum(e, 1e-9) / thr) ** (1 / 4 - 1), 1.0)
    return x * g


# vocal placements: (stem, ob0, ob1, rb of ob0, k)
VOX = [
    ("tag1", 229.3, 237.0, 19.3, 1.0),    # "Es schneit, es schneit, es schneit!"  schneit @ rb 20, 22, 24
    ("ref1", 2.0, 38.0, 30.0, 1.0),       # refrain 1, "schneit" @ rb 32
    ("v1r2", 39.0, 88.0, 79.0, 1.0),      # verse 1 + refrain 2
    ("v2r3", 90.0, 140.0, 206.0, 1.0),    # verse 2 + refrain 3
    ("brA", 140.0, 184.0, 260.0, 1.0),    # bridge "Aus Grau wird weiß ..."
    ("brB", 184.0, 196.8, 304.0, 16 / 14),  # kids: "Guck mal da oben!" (stretched to land the refrain on a bar)
    ("fin", 196.8, 237.5, 318.8, 1.0),    # final refrain + tag, "schneit" @ rb 320 ... 352, 354, 356
]
CHOP = (2.2, 5.3, 4.0)  # "Es schneit," from refrain 1; ob 4.0 is the sung "schneit"


# ------------------------------------------------------------------ arrangement
def arrange(preview=False):
    end_rb = PREVIEW[1] if preview else END_RB
    M = Mix(T(end_rb) + TAIL + 1.0)
    keep = (lambda rb: rb < end_rb) if preview else (lambda rb: rb <= end_rb)

    # ---------------- vocals
    for key, ob0, ob1, rb0, k in VOX:
        if preview and key not in ("tag1", "ref1"):
            continue
        y = warp("vocals", ob0, ob1, k)
        M.add("vox", gate(y), rb0)

    def chop(rb_schneit, gain=1.0):
        ob0, ob1, obs = CHOP
        y = warp("vocals", ob0, ob1)
        M.add("chop", gate(y), rb_schneit - (obs - ob0), gain)

    # ---------------- kick map
    full = [r for a, b in ((32, 80), (128, 192), (224, 256), (320, 357), (360, 392)) for r in range(a, b)]
    full = [r for r in full if keep(r)]
    # R4-R6 filtered quarters, then the R7 build: eighths, then sixteenths, up to half a beat before the drop
    filtered = list(range(16, 28)) + [28 + i * 0.5 for i in range(4)] + [30 + i * 0.25 for i in range(6)]
    bounce = [r for a, b in ((80, 92), (208, 220)) for r in range(a, b, 2)]
    build_k = [300 + i for i in range(4, 16)] + [316 + i * 0.5 for i in range(4)]  # R76-78 filtered, R79 eighths
    fills = [39 * 4 + 3.5, 47 * 4 + 3.5, 63 * 4 + 3.5, 97 * 4 + 3.5]
    K = hardkick()
    KF = filt(hardkick(), "lowpass", 380, 4) * 1.4
    for r in full + [f for f in fills if keep(f)]:
        M.add("kick", K, r)
    def cut(x, beats):
        n = min(len(x), int(T(beats) * SR))
        y = x[:n].copy()
        f = int(0.012 * SR)
        y[-f:] *= np.linspace(1, 0, f)
        return y

    for i, r in enumerate(filtered):
        step = (filtered[i + 1] - r) if i + 1 < len(filtered) else 0.5
        M.add("kick", cut(KF, step) if step < 1 else KF, r, 0.55 + 0.15 * min(1.0, (r - 16) / 15))
    if not preview:
        for i, r in enumerate(build_k):
            step = (build_k[i + 1] - r) if i + 1 < len(build_k) else 0.5
            M.add("kick", cut(KF, step) if step < 1 else KF, r, 0.45 + 0.4 * (r - 304) / 16)
        for r in bounce:
            M.add("kick", softkick(), r, 0.55)
    kick_times = sorted(set(full + [f for f in fills if keep(f)] + filtered + ([] if preview else bounce + build_k)))

    # ---------------- reverse bass, claps, hats (full sections)
    for r in full:
        M.add("bass", revbass(bassnote(chord(r)), 0.2), r + 0.5, 0.62)
        if r % 4 in (1, 3):
            M.add("clap", bigclap(), r, 0.5)
        M.add("hats", dsp.hat(open_=True), r + 0.5, 0.22, pan=0.15)
    for r in full:
        if (128 <= r < 192 and r >= 160) or 360 <= r < 392:   # 16ths in the second half of drop 1 + drop 2
            for s in (0.25, 0.75):
                M.add("hats", dsp.hat(), r + s, 0.10, pan=-0.2)

    # ---------------- bounce (verses): soft kick 1+3, claps 2+4, offbeat plucks, bass on 1+3
    for a in (80, 208):
        if preview:
            break
        for r in range(a, a + 16):
            ch = chord(r)
            if r % 4 in (1, 3):
                M.add("clap", bigclap(), r, 0.32)
            M.add("synth", dsp.pluck([dsp.note_name(m) for m in tones(ch, 60, 72)[:3]], 0.2, 2800), r + 0.5, 0.42, pan=0.2)
            if r % 2 == 0:
                M.add("bass", dsp.bass_note(dsp.note_name(bassnote(ch, 36)), T(1.6), 700), r, 0.45)
            for s in (0, 0.5):
                M.add("bells", sleigh(0.6 if s else 0.35), r + s, 0.25, pan=0.3)

    # ---------------- offbeat supersaw stabs in the kick refrains
    for a in (32, 224, 320):
        if not keep(a):
            continue
        for r in range(a, a + 32):
            M.add("synth", supersaw(tones(chord(r), 60, 72), 0.11, a=0.002, d=0.06, s=0.35, r=0.06, cutoff=4200, octave=0.15),
                  r + 0.5, 0.30)
            for s in (0, 0.5):
                M.add("bells", sleigh(0.8 if s else 0.4), r + s, 0.10, pan=0.35)
        # glockenspiel answers at the end of every 2-bar line
        for line in range(4):
            r0 = a + line * 8 + 6
            for i, m in enumerate(tones(chord(r0), 84, 96)[:4]):
                M.add("bells", bell(m, 1.2), r0 + i * 0.5, 0.12, pan=-0.3 + 0.2 * i)

    # ---------------- lead hook
    def lead(bar_rb, bar0, bar1, gain=0.36, big=False):
        for off, ln, m in hook_notes(bar0, bar1):
            x = supersaw(m - 12, T(ln) * 0.92, octave=0.45 if big else 0.3, cutoff=7500 if big else 6000)
            M.add("lead", x, bar_rb + off, gain)
            if big:
                M.add("lead", supersaw(m, T(ln) * 0.92, voices=5, cents=14, octave=0, cutoff=9000), bar_rb + off, gain * 0.32)

    def musicbox(bar_rb, bar0, bar1, gain=0.33):
        for off, ln, m in hook_notes(bar0, bar1):
            M.add("bells", bell(m, 1.4, bright=1.3, decay=0.45), bar_rb + off, gain, pan=0.15 * np.sin(off))

    musicbox(0, 0, 4)
    lead(64, 0, 4)
    if not preview:
        lead(128, 0, 8)
        lead(160, 0, 8, big=True)
        lead(360, 0, 8, gain=0.40, big=True)
        musicbox(192, 4, 8)
        musicbox(392, 4, 8)

    # ---------------- pads + sub
    def pad(rb0, rb1, gain=0.22, cutoff=2600, sub_gain=0.0, swell=False):
        r = rb0
        while r < rb1 and keep(r):
            ch = chord(r)
            r2 = r
            while r2 < rb1 and chord(r2) == ch:
                r2 += 1
            ln = T(r2 - r)
            cut = (cutoff * 0.35, cutoff) if swell else cutoff
            M.add("pad", dsp.pad_chord([dsp.note_name(m) for m in tones(ch, 55, 70)], ln + 0.15, cut, attack=0.12, release=0.3),
                  r, gain)
            if sub_gain:
                M.add("bass", sub(bassnote(ch, 36), ln), r, sub_gain)
            r = r2

    pad(0, 16, 0.16, 1800)
    pad(16, 28, 0.20, 2600, swell=True)
    M.add("pad", dsp.pad_chord([dsp.note_name(m) for m in tones("G", 55, 74)], T(3.5), (900, 5000), attack=0.05, release=0.08), 28, 0.16)
    pad(64, 80, 0.12, 2400)
    if not preview:
        pad(96, 124, 0.19, 3200, sub_gain=0.35)
        M.add("pad", dsp.pad_chord([dsp.note_name(m) for m in tones("F", 55, 74)], T(3.5), (900, 7000), attack=0.05, release=0.08), 124, 0.2)
        pad(128, 192, 0.12, 2600)
        pad(192, 206, 0.18, 2200, sub_gain=0.3)
        pad(256, 260, 0.2, 2000, sub_gain=0.3)
        pad(300, 318, 0.22, 4200, sub_gain=0.3, swell=True)
        pad(320, 356, 0.10, 2600)
        pad(360, 392, 0.12, 2600)
        pad(392, 408, 0.18, 2000, sub_gain=0.25)
        # break bells: chord-tone arpeggio in eighths, refrain 2
        for r in range(96, 124):
            ts = tones(chord(r), 79, 91)
            for s in (0, 0.5):
                M.add("bells", bell(ts[int(2 * (r + s)) % len(ts)], 0.9, 0.8, 0.35), r + s, 0.11, pan=0.25 * np.sin(r))

    # ---------------- bridge: the original band underneath (pitched + re-timed like the vocal)
    if not preview:
        for name, g in (("other", 0.55), ("bass", 0.45)):
            for ob0, ob1, rb0, k in ((140.0, 184.0, 260.0, 1.0), (184.0, 196.8, 304.0, 16 / 14)):
                y = warp(name, ob0, ob1, k)
                y = np.stack([filt(c, "lowpass", 5200, 2) for c in y])
                n = y.shape[1]
                fade = np.ones(n)
                if rb0 == 304.0:
                    fade = np.linspace(1, 0.0, n) ** 1.5
                M.add("band", y * fade, rb0, g)

    # ---------------- builds, risers, impacts
    def roll(rb0, rb1, g0=0.15, g1=0.6):
        hits, r, step = [], rb0, 1.0
        span = rb1 - rb0
        while r < rb1 - 1e-6:
            hits.append(r)
            p = (r - rb0) / span
            step = 1.0 if p < 0.25 else 0.5 if p < 0.5 else 0.25 if p < 0.8 else 0.125
            r += step
        for h in hits:
            p = (h - rb0) / span
            M.add("fx", snare(0.2 + 0.8 * p), h, g0 + (g1 - g0) * p ** 1.5, pan=0.1 * np.sin(h * 3))

    def riser(rb0, rb1, gain=0.22):
        M.add("fx", stereo(dsp.riser(T(rb1 - rb0))), rb0, gain)

    def impact(rb, gain=0.5):
        M.add("fx", stereo(dsp.sub_drop(1.4)), rb, gain)
        M.add("fx", stereo(dsp.crash(2.6), 0.2), rb, gain * 0.55)

    def downlift(rb, beats=4, gain=0.18):
        x = dsp.riser(T(beats))[::-1]
        M.add("fx", stereo(x), rb, gain)

    riser(16, 31.5, 0.2)
    roll(26, 31.5, 0.12, 0.45)
    impact(32, 0.55)
    M.add("fx", stereo(dsp.crash(2.4), -0.2), 64, 0.28)
    # sleigh-bell shimmer in the intro
    for r in range(8, 28):
        for s in (0, 0.5):
            M.add("bells", sleigh(0.5 if s else 0.25), r + s, 0.35, pan=0.25)

    if not preview:
        downlift(80)
        riser(88, 95.5, 0.16)
        roll(92, 95.5, 0.1, 0.45)
        M.add("fx", stereo(dsp.crash(2.4)), 96, 0.3)
        riser(112, 127.5, 0.24)
        roll(120, 127.5, 0.12, 0.6)
        impact(128, 0.6)
        M.add("fx", stereo(dsp.crash(2.4), 0.2), 160, 0.35)
        downlift(192, 6)
        riser(200, 206, 0.12)
        roll(216, 223.5, 0.1, 0.45)
        riser(216, 223.5, 0.16)
        impact(224, 0.45)
        downlift(256, 6)
        riser(300, 319.4, 0.25)
        roll(308, 319.0, 0.1, 0.6)
        impact(320, 0.6)
        roll(357, 359.75, 0.25, 0.6)
        impact(360, 0.6)
        downlift(392, 6)

    # ---------------- vocal chops
    if not preview:
        for r in (144, 160, 176, 376):
            chop(r, 0.9)
        chop(392, 1.0)

    # ---------------- endings
    def end_hit(rb):
        M.add("kick", K, rb, 1.0)
        impact(rb, 0.6)
        M.add("lead", supersaw(tones("C", 60, 76), 1.8, a=0.003, d=0.6, s=0.45, r=1.2, cutoff=5200, octave=0.3), rb, 0.32)
        for i, m in enumerate(tones("C", 72, 96)):
            M.add("bells", bell(m, 2.6, 1.0, 0.9), rb + i * 0.0625, 0.16, pan=-0.4 + 0.8 * i / 6)
        M.add("bass", sub(36, 1.8), rb, 0.45)

    if preview:
        chop(80, 1.0)
        end_hit(80)
    else:
        end_hit(END_RB)

    # ---------------- bus processing + sum
    n = M.n
    sc_hard = duck([r for r in kick_times], n, depth=0.65, release=0.10)
    sc_soft = duck([r for r in kick_times], n, depth=0.25, release=0.08)
    vox = vocal_chain(M.get("vox")) * 1.0
    vox = verb(vox, 0.16, decay=0.7, length=2.0)
    vox = delay(vox, 0.75, fb=0.3, wet=0.08)
    chopb = verb(vocal_chain(M.get("chop")), 0.45, decay=1.1, length=3.0)
    # the lead steps back while a vocal chop sings (envelope of the dry chop bus)
    ce = dsp.env_follow(np.abs(M.get("chop")).max(axis=0), 0.01, 0.35)
    ce = np.clip(ce / (ce.max() + 1e-9) * 2.0, 0, 1)
    lead_b = delay(verb(M.get("lead"), 0.32, decay=0.9, length=2.8), 0.75, fb=0.35, wet=0.14) * sc_hard * (1 - 0.5 * ce)
    synth_b = verb(M.get("synth"), 0.22, decay=0.6) * sc_hard
    pad_b = verb(M.get("pad"), 0.35, decay=1.2, length=3.0) * sc_hard
    bells_b = verb(M.get("bells"), 0.3, decay=1.0, length=2.6) * sc_soft
    band_b = verb(M.get("band"), 0.25, decay=1.0)
    clap_b = verb(M.get("clap"), 0.28, decay=0.55, length=1.4, pre_hp=400)
    bass_b = M.get("bass") * duck(kick_times, n, depth=0.9, release=0.06)
    kick_b = M.get("kick")
    hats_b = M.get("hats") * sc_soft
    fx_b = M.get("fx")

    stems = {"kick": kick_b * 0.95, "bass": bass_b * 0.9, "clap": clap_b * 1.3, "hats": hats_b, "lead": lead_b,
             "synth": synth_b, "pad": pad_b, "bells": bells_b, "band": band_b, "fx": fx_b,
             "vox": vox * 2.45 * sc_soft ** 0.5, "chop": chopb * 5.0}
    return M, stems


def premaster(stems):
    x = sum(stems.values())
    x = np.stack([filt(c, "highpass", 25, 2) for c in x])
    return x


def master(x, target=-9.0, ceiling=-1.0):
    g = 0.25 / (np.sqrt((x ** 2).mean()) + 1e-9)
    y = None
    for _ in range(6):
        y = limit(np.tanh(x * g * 0.9) / 0.9, ceiling_db=ceiling - 0.3)
        tmp = A / "remix" / "_m.wav"
        sf.write(tmp, y.T, SR, subtype="FLOAT")
        I, tp = ebur128(tmp)
        tmp.unlink()
        print(f"  master pass: gain {20 * np.log10(g):+.2f} dB -> {I:.2f} LUFS, TP {tp:.2f}")
        if abs(I - target) < 0.15:
            break
        g *= 10 ** ((target - I) / 20)
    return y


def main():
    (A / "remix").mkdir(parents=True, exist_ok=True)
    # ---------- full remix
    print("full remix ...")
    M, stems = arrange(preview=False)
    pre = premaster(stems)
    end = int((T(END_RB) + TAIL + 0.6) * SR)
    pre = pre[:, :end]
    pre[:, -int(0.6 * SR):] *= np.linspace(1, 0, int(0.6 * SR)) ** 2
    full = master(pre, -9.0)
    sf.write(A / "remix" / "es_schneit_hardstyle_full.wav", full.T, SR, subtype="PCM_24")
    # per-stem levels per section (HPF 150 Hz, so the kick's sub doesn't dominate), for the balance check
    secs = {"refrain1": (32, 64), "break": (96, 128), "drop1": (128, 192), "verse2": (208, 224), "bridge": (264, 300)}
    print("  stem    " + " ".join(f"{k:>9s}" for k in secs))
    for k, v in stems.items():
        row = []
        for a, b in secs.values():
            seg = v[:, int(T(a) * SR):int(T(b) * SR)]
            seg = np.stack([filt(c, "highpass", 150, 2) for c in seg])
            row.append(20 * np.log10(np.sqrt((seg ** 2).mean()) + 1e-12))
        print(f"  {k:6s}  " + " ".join(f"{r:9.1f}" for r in row))

    # ---------- preview cut (film clock: t=0 at remix beat PREVIEW[0])
    print("preview ...")
    Mp, stp = arrange(preview=True)
    pp = premaster(stp)
    a = int(round(T(PREVIEW[0]) * SR))
    b = int(round((T(PREVIEW[1]) + TAIL) * SR))
    cut = pp[:, a:b].copy()
    cut[:, -int(0.5 * SR):] *= np.linspace(1, 0, int(0.5 * SR)) ** 2
    cut *= 10 ** (-3 / 20) / np.abs(cut).max()
    dur = cut.shape[1] / SR
    sf.write(A / "music.wav", cut.T, SR, subtype="PCM_24")

    # ---------- film grid (beat 0 = the first sung "schneit", remix beat 20)
    off = T(20 - PREVIEW[0])
    beats = [round(T(i), 5) for i in range(int(dur / BEAT) + 1)]
    grid = {
        "bpm": BPM, "period": BEAT, "offset": round(off, 5), "beats": beats,
        "downbeats": [b_ for b_ in beats if round((b_ - off) / BEAT) % 4 == 0],
        "fit_inliers": 0, "fit_residual_ms": 0.0,
        "sections": [{"name": "tag", "beat": 0}, {"name": "build", "beat": 5}, {"name": "drop", "beat": 12},
                     {"name": "hook", "beat": 44}, {"name": "end", "beat": 60}],
        "source": "Es schneit (Kinder-Hardstyle, ZAEVEN Remix) – score.py, remix beats 18..80 + tail; grid exact (synthesized)",
        "duration": round(dur, 3),
    }
    mono = cut.mean(axis=0)
    bar = 4 * BEAT
    grid["bar_energy"] = [round(float(np.sqrt(np.mean(mono[int((off + i * bar) * SR):int((off + (i + 1) * bar) * SR)] ** 2) + 1e-12)), 4)
                          for i in range(int((dur - off) / bar))]
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    cfg = json.loads((FILM / "film.json").read_text())
    cfg["duration"] = round(dur, 3)
    (FILM / "film.json").write_text(json.dumps(cfg, indent=1) + "\n")

    events = {
        "remix_beat_seconds": BEAT,
        "preview_start_beat": PREVIEW[0],
        "schneit_full": [20, 22, 24, 32, 34, 48, 50, 96, 98, 112, 114, 224, 226, 240, 242, 320, 322, 336, 338, 352, 354, 356],
        "chops_full": [144, 160, 176, 376, 392],
        "schneit_preview_filmbeats": [0, 2, 4, 12, 14, 28, 30, 60],
        "sections_full": {"intro": 0, "tag": 19, "refrain1": 32, "hook": 64, "verse1": 80, "break": 96, "drop1": 128,
                          "breather": 192, "verse2": 208, "refrain3": 224, "bridge": 256, "final": 320, "tag2": 352,
                          "drop2": 360, "outro": 392, "end": END_RB},
    }
    (A / "remix" / "events.json").write_text(json.dumps(events, indent=1))
    print(f"-> audio/remix/es_schneit_hardstyle_full.wav ({full.shape[1] / SR:.1f} s), audio/music.wav ({dur:.2f} s), beats.json")


if __name__ == "__main__":
    main()
