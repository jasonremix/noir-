#!/usr/bin/env python3
"""WILDFLOWER - Depri Remix.

Builds a slow, sad half-time beat plus background vocals around the isolated
lead vocal in src_audio/vocals.wav (not in the repo) and writes the mixes to out/.

Everything is synthesised here: felt piano, strings, 808/sub, lo-fi drums,
rain and vinyl. The background vocals are made from the lead vocal itself:
chord-following harmonies (WORLD vocoder), an octave-down shadow, an "ooh"
choir sampled from the held note in the intro, chops and reverse swells.

Usage:  python3 render.py            (full render)
        python3 render.py --preview  (first 70 s only)
"""
import os, sys, time, json
import numpy as np
import soundfile as sf
import librosa
import pyworld as pw
import pyloudnorm as pyln
from scipy import signal
from pedalboard import (Pedalboard, Compressor, Limiter, HighpassFilter, LowpassFilter,
                        PeakFilter, LowShelfFilter, HighShelfFilter, PitchShift, Chorus)

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src_audio', 'vocals.wav')
OUT = os.path.join(HERE, 'out')
CACHE = os.path.join(OUT, 'cache')
os.makedirs(CACHE, exist_ok=True)

PREVIEW = '--preview' in sys.argv
TARGET_LUFS = -11.0
# stem loudness relative to the lead vocal (LU)
LEVELS = dict(lead=0.0, bgv=-8.5, swells=-14.0, piano=-5.5, strings=-11.0, bass=-9.0, drums=-7.5,
              rain=-21.0, vinyl=-27.0)

# ---------------------------------------------------------------- grid & tuning
# measured from the vocal: 148.02 BPM (played as 74 BPM half-time),
# vocal sits ~20 cents sharp of A440, so every instrument is tuned to it.
TUNE = 0.20
BPM = 148.02
BEAT = 60.0 / BPM
T0 = -0.015                      # time of beat 0
STEP = BEAT / 2                  # 16th note of the 74 BPM half-time feel
HT = 8 * BEAT                    # one half-time bar = 8 beats = 3.243 s


def beat_t(b):
    return T0 + b * BEAT


def ht_t(j):
    """start of half-time bar j (bar 0 is a one-bar pickup before HT0)."""
    return beat_t(8 * j + 4)


def hz(m):
    return 440.0 * 2 ** ((m - 69 + TUNE) / 12)


def db(x):
    return 10 ** (x / 20)


VOC_LEN = sf.info(SRC).frames / SR
END_T = ht_t(80) + 9.0           # last chord + ring out
N = int(END_T * SR)
if PREVIEW:
    N = int(70 * SR)

rng = np.random.default_rng(11)

# ---------------------------------------------------------------- chord chart
# one entry per half-time bar, "A/B" splits it into two 4-beat halves.
CHART = {}


def put(j0, seq):
    for i, c in enumerate(seq):
        CHART[j0 + i] = c


VERSE = ['F#m11', 'Dmaj9', 'Amaj9', 'C#m7'] * 2
put(0, ['F#m11', 'Dmaj9', 'Amaj9', 'C#m7'])                                   # intro
put(4, VERSE)                                                                 # verse 1
put(12, ['Dmaj9', 'Aadd9', 'F#m7', 'Bm9', 'Dmaj9', 'Aadd9', 'F#m7', 'Bm9/Eadd9'])  # chorus 1
put(20, ['F#m9', 'Aadd9', 'Dmadd9/C#7', 'Dmmaj7/F#m7', 'F#m9', 'C#m7/Aadd9', 'Dmaj9', 'Eadd9'])
put(28, ['Bm9', 'Aadd9', 'F#m11', 'F#m11', 'C#m7'])                           # interlude
put(33, VERSE)                                                                # verse 2
put(41, ['Dmaj9', 'Aadd9', 'F#m7', 'F#m9', 'Dmaj9', 'Amaj9', 'Dmadd9/C#7', 'F#m7'])  # chorus 2
put(49, ['F#m9', 'Amaj9', 'Dmadd9/C#7', 'F#m9', 'Dmaj9', 'Amaj9', 'C#m7/Eadd9', 'Eadd9/Dm6',
         'Bm9', 'Amaj9/C#m7', 'C#m7/Bm9', 'C#7/Dmaj7', 'C#m7/Aadd9', 'Bm9/F#m7', 'F#m9', 'C#m7', 'C#m7'])  # bridge
put(66, ['F#m11', 'Dmaj9', 'Amaj9', 'C#m7', 'Eadd9'])                         # breakdown (no vocal)
put(71, ['Aadd9/C#m7', 'C#m7/Dmaj9', 'F#m11/Aadd9', 'F#m9/Dmaj9', 'Aadd9/C#m7', 'C#m7/Bm9',
         'F#m11/Dmaj9', 'C#m7/Dsus2', 'Dsus2', 'F#madd9'])                    # outro

# root = 808 note, lh/rh = piano, pad = strings, choir = "ooh" voices
VOICING = {
    'F#m11':  dict(root=30, lh=[42, 49], rh=[57, 59, 64], pad=[54, 57, 61, 64, 71], choir=[57, 61, 64]),
    'F#m9':   dict(root=30, lh=[42, 49], rh=[57, 61, 64, 68], pad=[54, 57, 61, 64, 68], choir=[57, 61, 68]),
    'F#m7':   dict(root=30, lh=[42, 49], rh=[57, 61, 64], pad=[54, 57, 61, 64], choir=[57, 61, 64]),
    'F#madd9': dict(root=30, lh=[42, 49], rh=[57, 61, 68], pad=[54, 61, 68], choir=[57, 61, 68]),
    'Dmaj9':  dict(root=38, lh=[38, 45], rh=[54, 57, 61, 64], pad=[50, 57, 61, 64, 66], choir=[57, 61, 66]),
    'Dmaj7':  dict(root=38, lh=[38, 45], rh=[54, 57, 61], pad=[50, 54, 57, 61], choir=[54, 57, 61]),
    'Amaj9':  dict(root=33, lh=[45, 52], rh=[56, 59, 61, 64], pad=[52, 56, 59, 61, 64], choir=[56, 61, 64]),
    'Aadd9':  dict(root=33, lh=[45, 52], rh=[57, 59, 61, 64], pad=[52, 57, 59, 61, 64], choir=[57, 61, 64]),
    'C#m7':   dict(root=37, lh=[37, 44], rh=[56, 59, 64], pad=[49, 56, 59, 64], choir=[56, 59, 64]),
    'Bm9':    dict(root=35, lh=[47, 54], rh=[57, 61, 62], pad=[50, 54, 57, 61, 66], choir=[57, 62, 66]),
    'Eadd9':  dict(root=40, lh=[40, 47], rh=[56, 59, 66], pad=[52, 56, 59, 66], choir=[56, 59, 66]),
    'Dmadd9': dict(root=38, lh=[38, 45], rh=[53, 57, 62, 64], pad=[50, 53, 57, 62, 64], choir=[57, 62, 65]),
    'Dmmaj7': dict(root=38, lh=[38, 45], rh=[53, 57, 61], pad=[50, 53, 57, 61, 64], choir=[53, 57, 61]),
    'Dm6':    dict(root=38, lh=[38, 45], rh=[53, 59, 62], pad=[50, 53, 57, 59], choir=[53, 59, 62]),
    'C#7':    dict(root=37, lh=[37, 44], rh=[53, 56, 59], pad=[49, 53, 56, 59], choir=[53, 59, 61]),
    'Dsus2':  dict(root=38, lh=[38, 45], rh=[52, 57, 62, 64], pad=[50, 57, 62, 64], choir=[57, 62, 64]),
}


def chord_events():
    """list of (start_s, end_s, name, ht_index, half) for the whole chart."""
    ev = []
    for j in sorted(CHART):
        parts = CHART[j].split('/')
        if len(parts) == 1:
            ev.append([ht_t(j), ht_t(j + 1), parts[0], j, 0])
        else:
            mid = ht_t(j) + HT / 2
            ev.append([ht_t(j), mid, parts[0], j, 0])
            ev.append([mid, ht_t(j + 1), parts[1], j, 1])
    # merge consecutive identical chords (pedal holds through)
    out = []
    for e in ev:
        if out and out[-1][2] == e[2] and abs(out[-1][1] - e[0]) < 1e-6 and e[3] - out[-1][3] <= 1:
            out[-1][1] = e[1]
        else:
            out.append(e)
    out[-1][1] = ht_t(80) + 7.0   # final chord rings
    return out


CHORDS = chord_events()


def chord_at(t):
    for e in CHORDS:
        if e[0] <= t < e[1]:
            return e[2]
    return None


# ---------------------------------------------------------------- arrangement
# gain envelopes are given per half-time bar: list of (j_from, j_to, dB); None = silent
def env_from(spec, ramp=0.25):
    """piecewise-constant dB spec -> per-sample linear gain with short ramps."""
    g = np.zeros(N, dtype=np.float32)
    for j0, j1, d in spec:
        a = max(0, int(ht_t(j0) * SR)) if j0 > 0 else 0
        b = min(N, int(ht_t(j1) * SR)) if j1 < 81 else N
        if a < b:
            g[a:b] = db(d)
    k = int(ramp * SR)
    if k > 1:
        win = np.ones(k, dtype=np.float32) / k
        g = signal.fftconvolve(g, win, mode='same').astype(np.float32)
    return g


def keyframes(points):
    """[(time_s, value), ...] -> per-sample linear envelope."""
    ts = np.array([p[0] for p in points], dtype=np.float64)
    vs = np.array([p[1] for p in points], dtype=np.float64)
    return np.interp(np.arange(N) / SR, ts, vs).astype(np.float32)


def darken(x, amount, cutoff=650):
    """crossfade to a steep low-passed copy: 'muffled / underwater' automation."""
    d = sos_filter(x, 'low', cutoff, order=4)
    return x * (1 - amount) + d * amount * 1.25


def place(buf, x, t, gain=1.0, pan=0.0):
    """add mono or stereo x into stereo buf at time t."""
    i = int(round(t * SR))
    if x.ndim == 1:
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        x = np.stack([x * l * 1.4142, x * r * 1.4142])
    if i < 0:
        x = x[:, -i:]
        i = 0
    n = min(x.shape[1], buf.shape[1] - i)
    if n > 0:
        buf[:, i:i + n] += gain * x[:, :n]


def stereo(n=None):
    return np.zeros((2, N if n is None else n), dtype=np.float32)


# ---------------------------------------------------------------- dsp helpers
def sos_filter(x, kind, f, order=2, q=None):
    if kind == 'bp':
        sos = signal.butter(order, [f[0], f[1]], btype='bandpass', fs=SR, output='sos')
    else:
        sos = signal.butter(order, f, btype=kind, fs=SR, output='sos')
    return signal.sosfilt(sos, x, axis=-1).astype(np.float32)


def make_ir(t60, predelay=0.02, bright=0.5, seed=0, length=None):
    """synthetic stereo hall IR: decorrelated noise, frequency dependent decay, soft early reflections."""
    r = np.random.default_rng(seed)
    L = int((length or t60 * 1.3) * SR)
    t = np.arange(L) / SR
    out = np.zeros((2, L), dtype=np.float32)
    bands = [(None, 400, 1.15), (400, 2000, 1.0), (2000, 6000, 0.6 + 0.3 * bright), (6000, None, 0.3 + 0.3 * bright)]
    for ch in range(2):
        n = r.standard_normal(L).astype(np.float32)
        acc = np.zeros(L, dtype=np.float32)
        for lo, hi, k in bands:
            if lo is None:
                b = sos_filter(n, 'low', hi)
            elif hi is None:
                b = sos_filter(n, 'high', lo)
            else:
                b = sos_filter(n, 'bp', (lo, hi))
            acc += b * np.exp(-6.9 * t / (t60 * k)).astype(np.float32)
        # fade-in of the diffuse tail (no hard onset)
        acc *= np.clip(t / 0.03, 0, 1) ** 1.5
        er = np.zeros(L, dtype=np.float32)
        for d in r.uniform(0.004, 0.06, 12):
            er[int(d * SR)] += r.uniform(-0.6, 0.6) * np.exp(-d * 20)
        acc += sos_filter(er, 'low', 7000) * 3
        out[ch] = acc
    pd = int(predelay * SR)
    out = np.concatenate([np.zeros((2, pd), dtype=np.float32), out], axis=1)
    out /= np.sqrt(np.sum(out ** 2) / 2)
    return out


IR_HALL = make_ir(4.8, predelay=0.035, bright=0.35, seed=1)
IR_PLATE = make_ir(2.4, predelay=0.015, bright=0.7, seed=2)
IR_ROOM = make_ir(0.9, predelay=0.006, bright=0.5, seed=3)


def reverb(x, ir, wet=1.0):
    """x stereo (2,n) -> wet signal (2,n) (input L->IR L, R->IR R, with a little cross-feed)."""
    if x.ndim == 1:
        x = np.stack([x, x])
    y = np.stack([signal.oaconvolve(x[0] * 0.8 + x[1] * 0.2, ir[0])[:x.shape[1]],
                  signal.oaconvolve(x[1] * 0.8 + x[0] * 0.2, ir[1])[:x.shape[1]]]).astype(np.float32)
    return y * wet


def pb(board, x):
    return board(x.astype(np.float32), SR)


def tape_wow(x, depth_ms=2.2, rate=0.55, flutter_ms=0.25, frate=6.3, seed=5):
    """slow pitch wobble via modulated delay (lo-fi tape)."""
    r = np.random.default_rng(seed)
    n = x.shape[-1]
    t = np.arange(n) / SR
    ph = r.uniform(0, 6.28)
    d = (depth_ms * (0.5 + 0.5 * np.sin(2 * np.pi * rate * t + ph)) +
         flutter_ms * (0.5 + 0.5 * np.sin(2 * np.pi * frate * t)) +
         0.6 * depth_ms * (0.5 + 0.5 * np.sin(2 * np.pi * 0.13 * t + 1.3))) / 1000 * SR
    idx = np.arange(n) - d - 5
    i0 = np.floor(idx).astype(np.int64)
    fr = (idx - i0).astype(np.float32)
    i0 = np.clip(i0, 0, n - 2)
    if x.ndim == 1:
        return (x[i0] * (1 - fr) + x[i0 + 1] * fr).astype(np.float32)
    return np.stack([(c[i0] * (1 - fr) + c[i0 + 1] * fr) for c in x]).astype(np.float32)


def peak_limit(x, ceiling_db=-1.3, look=0.004, hold=0.045, smooth=0.012):
    """look-ahead brickwall: per-sample required gain, widened (hold) and smoothed so it never overshoots."""
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    c = db(ceiling_db)
    pk = np.max(np.abs(x), axis=0)
    g = np.minimum(1.0, c / np.maximum(pk, 1e-9))
    g = minimum_filter1d(g, size=int(2 * (look + hold) * SR) + 1)
    g = uniform_filter1d(g, size=int(smooth * SR))
    g = minimum_filter1d(g, size=int(smooth * SR) + 1)       # moving average must not undo the reduction
    g = uniform_filter1d(g, size=int(smooth * SR) // 2 + 1)
    y = x * g
    return np.clip(y, -c, c).astype(np.float32)


def sat(x, drive=1.5):
    return (np.tanh(x * drive) / np.tanh(drive)).astype(np.float32)


# ---------------------------------------------------------------- instruments
_piano_cache = {}


def piano_note(m, vel, dur):
    """felt piano: inharmonic partials, 3 detuned strings, two-stage decay, soft hammer."""
    key = (m, round(vel, 2), round(dur, 2))
    if key in _piano_cache:
        return _piano_cache[key]
    f = hz(m)
    rel = 0.35
    L = int((dur + rel + 0.05) * SR)
    t = np.arange(L, dtype=np.float32) / SR
    T = float(np.clip(4.2 * (261.6 / f) ** 0.55, 1.2, 11.0))
    B = 0.00018 * (f / 261.6) ** 0.5
    x = np.zeros(L, dtype=np.float32)
    bright = 0.32 - 0.18 * vel
    K = int(min(14, 5200 / f))
    for n in range(1, K + 1):
        fn = n * f * np.sqrt(1 + B * n * n)
        a = (1.0 / n ** 1.25) * np.exp(-(n - 1) * bright)
        tau = T / (1 + 0.45 * (n - 1))
        e = 0.62 * np.exp(-t / (tau * 0.22)) + 0.38 * np.exp(-t / tau)
        ph = rng.uniform(0, 6.283)
        if n <= 4:
            s = sum(np.sin(2 * np.pi * fn * 2 ** (c / 1200) * t + ph + k) for k, c in enumerate((-0.7, 0.0, 0.8))) / 3
        else:
            s = np.sin(2 * np.pi * fn * t + ph)
        x += (a * e * s).astype(np.float32)
    att = int(0.006 * SR)
    x[:att] *= np.linspace(0, 1, att) ** 1.6
    # hammer / felt thump
    hn = int(0.03 * SR)
    th = rng.standard_normal(hn).astype(np.float32) * np.exp(-np.arange(hn) / (0.006 * SR))
    th = sos_filter(th, 'low', min(1800, f * 3))
    x[:hn] += th * 0.12
    # damper release
    d0 = int(dur * SR)
    if d0 < L:
        x[d0:] *= np.exp(-np.arange(L - d0) / (0.11 * SR))
    x *= vel * 0.18
    _piano_cache[key] = x
    return x


def piano_part():
    """chords (rolled, pedal held) + a sad descending arp above the vocal."""
    bus = stereo()
    arp_on = set(range(0, 12)) | set(range(28, 41)) | set(range(66, 80))
    for (a, b, name, j, half) in CHORDS:
        if a > N / SR:
            continue
        v = VOICING[name]
        dur = b - a
        # dynamics per section
        if j < 4:
            vl, vr = 0.42, 0.30
        elif 12 <= j < 28 or 41 <= j < 66:
            vl, vr = 0.50, 0.36
        elif 66 <= j < 71:
            vl, vr = 0.55, 0.42
        else:
            vl, vr = 0.45, 0.33
        for i, m in enumerate(v['lh']):
            place(bus, piano_note(m, vl * rng.uniform(0.93, 1.05), dur), a + i * 0.012, pan=-0.25)
        for i, m in enumerate(v['rh']):
            place(bus, piano_note(m, vr * rng.uniform(0.9, 1.06), dur - 0.02), a + 0.035 + i * 0.028, pan=0.15)
        # soft re-strike in the middle of long chords
        if dur >= HT - 0.01 and j >= 4 and j not in arp_on:
            for i, m in enumerate(v['rh']):
                place(bus, piano_note(m, vr * 0.55, dur / 2), a + dur / 2 + 0.02 + i * 0.02, pan=0.15)
    # arp: chord tones mapped to 68..83, sighing figure
    for j in sorted(arp_on):
        if j not in CHART:
            continue
        for half, name in enumerate(CHART[j].split('/') if '/' in CHART[j] else [CHART[j], CHART[j]]):
            v = VOICING[name]
            pcs = sorted({p % 12 for p in v['pad'] + v['rh']})
            pool = sorted(m for m in range(68, 84) if m % 12 in pcs)
            hi = pool[-4:] if len(pool) >= 4 else pool
            # steps within this half (8 steps): (step, index into hi from top)
            fig = [(0, -1), (3, -2), (5, -3), (6, -4)] if half == 0 else [(0, -2), (2, -3), (5, -4), (7, -3)]
            for s, k in fig:
                t = ht_t(j) + half * HT / 2 + s * STEP
                if t > N / SR:
                    continue
                vel = (0.30 if s == 0 else 0.22) * rng.uniform(0.85, 1.1)
                if 66 <= j < 71:
                    vel *= 1.25
                place(bus, piano_note(hi[k], vel, STEP * 2.6), t + rng.uniform(-0.006, 0.008), pan=0.35)
    # piano bus: tape wobble, dark felt EQ, a little room
    bus = tape_wow(bus)
    bus = pb(Pedalboard([HighpassFilter(55), LowpassFilter(4200), LowShelfFilter(180, 1.5),
                         PeakFilter(2600, -2.5, 0.8), Compressor(-22, 2.2, 15, 180)]), bus)
    return bus


def saw_table(nh, size=4096):
    x = np.arange(size) / size
    tab = np.zeros(size, dtype=np.float32)
    for n in range(1, nh + 1):
        tab += (np.sin(2 * np.pi * n * x) / n * np.exp(-n / (nh * 0.55))).astype(np.float32)
    return tab / np.max(np.abs(tab))


def strings_note(m, dur, att=1.2, rel=1.6):
    f = hz(m)
    L = int((dur + rel) * SR)
    t = np.arange(L) / SR
    nh = int(max(3, min(60, 6000 / f)))
    tab = saw_table(nh)
    out = np.zeros((2, L), dtype=np.float32)
    for k in range(6):
        det = (k - 2.5) * 4.0 + rng.uniform(-1.5, 1.5)               # cents
        vib = 1 + 0.0035 * np.sin(2 * np.pi * (4.8 + rng.uniform(-0.4, 0.4)) * t + rng.uniform(0, 6)) * np.clip((t - 0.6) / 0.8, 0, 1)
        ph = np.cumsum(f * 2 ** (det / 1200) * vib / SR) + rng.uniform(0, 1)
        s = np.interp((ph % 1) * 4096, np.arange(4096), tab).astype(np.float32)
        pan = (k / 5) * 2 - 1
        out[0] += s * np.cos((pan * 0.8 + 1) * np.pi / 4)
        out[1] += s * np.sin((pan * 0.8 + 1) * np.pi / 4)
    e = np.ones(L, dtype=np.float32)
    a = int(att * SR)
    e[:a] = (np.linspace(0, 1, a) ** 2)
    d0 = int(dur * SR)
    e[d0:] *= np.linspace(1, 0, L - d0) ** 2
    return out * e * 0.05


def strings_part():
    bus = stereo()
    on = set(range(12, 28)) | set(range(41, 66)) | set(range(66, 71)) | set(range(71, 78))
    for (a, b, name, j, half) in CHORDS:
        if j not in on or a > N / SR:
            continue
        notes = VOICING[name]['pad'][:]
        if 49 <= j < 66 or 41 <= j < 49:
            notes = notes + [notes[-1] + 12]            # high line in chorus 2 / bridge
        for m in notes:
            place(bus, strings_note(m, b - a + 0.15), a - 0.05)
    bus = pb(Pedalboard([HighpassFilter(140), LowpassFilter(3800), PeakFilter(900, -3, 0.7),
                         Chorus(0.3, 0.25, 7, 0.0, 0.35)]), bus)
    return bus


_808_cache = {}


def bass_note(m, dur, kind='808', glide_from=None):
    key = (m, round(dur, 3), kind, glide_from)
    if key in _808_cache:
        return _808_cache[key]
    f = hz(m)
    L = int((dur + 0.08) * SR)
    t = np.arange(L) / SR
    if kind == '808':
        fstart = hz(glide_from) if glide_from is not None else f * 2 ** (2.5 / 12)
        tg = 0.09 if glide_from is not None else 0.035
        fi = f + (fstart - f) * np.exp(-t / tg)
        ph = 2 * np.pi * np.cumsum(fi) / SR
        x = np.sin(ph) + 0.18 * np.sin(2 * ph)
        e = np.exp(-t / max(0.9, dur * 0.65))
        x = sat(x * e, 1.35) * 0.9
    else:  # soft sub sine
        ph = 2 * np.pi * f * t
        x = np.sin(ph) * np.clip(t / 0.08, 0, 1) * np.exp(-t / 3.0)
    d0 = int(dur * SR)
    x[d0:] *= np.linspace(1, 0, L - d0)
    x = x.astype(np.float32)
    _808_cache[key] = x
    return x


def bass_part():
    bus = np.zeros(N, dtype=np.float32)
    on808 = set(range(12, 28)) | set(range(41, 66))
    onsub = set(range(6, 12)) | set(range(33, 41)) | set(range(71, 77))
    prev = None
    for (a, b, name, j, half) in CHORDS:
        if a > N / SR:
            continue
        r = VOICING[name]['root']
        if j in on808:
            # long 808 on the chord, small re-hit on the "and" of beat 3 (step 10) of full bars
            glide = prev if (prev is not None and rng.random() < 0.35 and abs(prev - r) <= 7) else None
            first = min(b - a, 10 * STEP) if b - a > HT * 0.9 else b - a
            x = bass_note(r, first - 0.02, '808', glide)
            i = int(a * SR)
            n = min(len(x), N - i)
            bus[i:i + n] += x[:n]
            if b - a > HT * 0.9:
                x2 = bass_note(r, b - a - 10 * STEP - 0.02, '808')
                i = int((a + 10 * STEP) * SR)
                n = min(len(x2), N - i)
                bus[i:i + n] += 0.8 * x2[:n]
            prev = r
        elif j in onsub:
            x = bass_note(r + 12 if r < 33 else r, b - a, 'sub')
            i = int(a * SR)
            n = min(len(x), N - i)
            bus[i:i + n] += 0.5 * x[:n]
            prev = None
    bus = sos_filter(sos_filter(bus, 'low', 260, order=4), 'high', 26, order=2)
    return bus


# ---------------------------------------------------------------- drums
def kick(soft=1.0):
    L = int(0.6 * SR)
    t = np.arange(L) / SR
    f = 46 + 75 * np.exp(-t / 0.045)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.32)
    c = rng.standard_normal(int(0.004 * SR)) * np.linspace(1, 0, int(0.004 * SR))
    x[:len(c)] += 0.25 * c
    x = sos_filter(sat(x, 1.6), 'low', 2400 if soft >= 1 else 900)
    return x * 0.9


def snare():
    L = int(0.45 * SR)
    t = np.arange(L) / SR
    body = np.sin(2 * np.pi * np.cumsum(170 + 40 * np.exp(-t / 0.02)) / SR) * np.exp(-t / 0.07)
    nz = sos_filter(rng.standard_normal(L), 'bp', (900, 7000)) * np.exp(-t / 0.16)
    clap = np.zeros(L)
    for k, d in enumerate((0.0, 0.011, 0.022)):
        i = int(d * SR)
        seg = rng.standard_normal(int(0.012 * SR)) * np.exp(-np.arange(int(0.012 * SR)) / (0.003 * SR))
        clap[i:i + len(seg)] += seg
    clap = sos_filter(clap, 'bp', (900, 3200)) * 1.2
    x = 0.55 * body + 0.6 * nz + clap
    return sos_filter(x, 'low', 7500).astype(np.float32) * 0.5


def hat(open_=False):
    L = int((0.32 if open_ else 0.07) * SR)
    t = np.arange(L) / SR
    x = sos_filter(rng.standard_normal(L), 'high', 7000) * np.exp(-t / (0.12 if open_ else 0.018))
    return x.astype(np.float32) * 0.22


def rim():
    L = int(0.12 * SR)
    t = np.arange(L) / SR
    x = np.sin(2 * np.pi * 1650 * t) * np.exp(-t / 0.012) + 0.4 * sos_filter(rng.standard_normal(L), 'bp', (2000, 6000)) * np.exp(-t / 0.008)
    return sos_filter(x, 'low', 6000).astype(np.float32) * 0.35


def riser(dur=2.6):
    """reverse cymbal / noise swell that ends exactly at its placement time + dur."""
    L = int(dur * SR)
    t = np.arange(L) / SR
    x = sos_filter(rng.standard_normal((2, L)), 'high', 3500) * (t / dur) ** 3
    return x.astype(np.float32) * 0.22


def drums_part():
    """returns (dry_bus, snare_send, risers) stereo."""
    dry = stereo()
    send = stereo()
    K, Ks, S, R = kick(), kick(0.5), snare(), rim()
    def hit(x, t, g=1.0, pan=0.0, rev=0.0):
        if t < N / SR:
            place(dry, x, t + rng.uniform(-0.003, 0.004), g, pan)
            if rev:
                place(send, x, t, g * rev, pan)

    for j in range(0, 81):
        t0 = ht_t(j)
        if 8 <= j < 12:                                   # verse 1, second half: just kick + big snare
            hit(K, t0, 0.8)
            hit(K, t0 + 10 * STEP, 0.55)
            hit(S, t0 + 8 * STEP, 0.55, rev=1.0)
            if j >= 10:
                for s in range(0, 16, 2):
                    hit(hat(), t0 + s * STEP + (0.018 if s % 4 == 2 else 0), 0.25 + 0.1 * (s % 4 == 0), 0.3)
        elif (12 <= j < 28 and j != 22) or 41 <= j < 65:     # choruses, post, bridge
            big = 49 <= j < 65
            hit(K, t0, 1.0)
            hit(K, t0 + 10 * STEP, 0.7)
            if j % 2 == 1:
                hit(K, t0 + 7 * STEP, 0.45)
            hit(S, t0 + 8 * STEP, 0.8, rev=0.9)
            if j % 4 == 3:
                hit(R, t0 + 14 * STEP, 0.5, 0.2, 0.4)
            # hats: 8ths with swing, rolls at phrase ends / in the climax
            for s in range(0, 16, 2):
                g = 0.42 if s % 4 == 0 else 0.3
                hit(hat(), t0 + s * STEP + (0.02 if s % 4 == 2 else 0), g, 0.3)
            if j % 4 == 3 or (big and j >= 57):
                for k in range(6):                         # triplet roll into the next bar
                    hit(hat(), t0 + 13 * STEP + k * (3 * STEP / 6), 0.18 + 0.04 * k, 0.3)
            if j % 8 == 7:
                hit(hat(True), t0 + 14 * STEP, 0.25, -0.3)
        elif 33 <= j < 41:                                # verse 2: kick + rim, snare back at 37
            hit(K, t0, 0.8)
            hit(K, t0 + 10 * STEP, 0.55)
            if j >= 37:
                hit(S, t0 + 8 * STEP, 0.6, rev=1.0)
            else:
                hit(R, t0 + 8 * STEP, 0.7, -0.1, 0.8)
            for s in range(0, 16, 2):
                hit(hat(), t0 + s * STEP + (0.02 if s % 4 == 2 else 0), 0.22, 0.3)
        elif 71 <= j < 77:                                # outro heartbeat
            hit(Ks, t0, 0.65)
            hit(Ks, t0 + 0.9 * STEP, 0.4)
    # risers into the big sections
    rise = stereo()
    for j in (12, 23, 33, 41, 49, 57, 71):
        place(rise, riser(), ht_t(j) - 2.6, 0.9)
    dry = pb(Pedalboard([HighpassFilter(30), Compressor(-16, 3, 8, 120), LowpassFilter(9500)]), dry)
    return dry, send, rise


# ---------------------------------------------------------------- ambience
def rain_and_vinyl():
    n = N
    t = np.arange(n) / SR
    # rain: filtered noise bed + droplets
    bed = rng.standard_normal((2, n)).astype(np.float32)
    bed = sos_filter(sos_filter(bed, 'low', 2600), 'high', 250)
    mod = 0.75 + 0.25 * np.sin(2 * np.pi * 0.045 * t + 1.0) * np.sin(2 * np.pi * 0.11 * t)
    bed *= mod.astype(np.float32) * 0.09
    drops = np.zeros((2, n), dtype=np.float32)
    for _ in range(int(n / SR * 24)):
        i = rng.integers(0, n - 2000)
        f = rng.uniform(1800, 5200)
        L = rng.integers(300, 1400)
        d = np.sin(2 * np.pi * f * np.arange(L) / SR) * np.exp(-np.arange(L) / (L / 5))
        c = rng.integers(0, 2)
        drops[c, i:i + L] += d * rng.uniform(0.005, 0.03)
    rain = bed + sos_filter(drops, 'low', 6000)
    # vinyl: crackle + hiss
    vin = np.zeros((2, n), dtype=np.float32)
    for _ in range(int(n / SR * 9)):
        i = rng.integers(0, n - 200)
        vin[:, i:i + 40] += (rng.standard_normal(40) * np.exp(-np.arange(40) / 6) * rng.uniform(0.02, 0.25) ** 2)
    vin = sos_filter(vin, 'bp', (700, 7000))
    vin += sos_filter(rng.standard_normal((2, n)).astype(np.float32), 'bp', (3000, 11000)) * 0.004
    return rain, vin


# ---------------------------------------------------------------- vocals
def load_vocal():
    x, sr = sf.read(SRC, always_2d=True)
    x = x.T.astype(np.float32)
    v = np.zeros((2, N), dtype=np.float32)
    n = min(N, x.shape[1])
    v[:, :n] = x[:, :n]
    return v


def world_analyse(x, fs, tag):
    path = os.path.join(CACHE, f'world_{tag}.npz')
    if os.path.exists(path):
        d = np.load(path)
        return d['f0'], d['sp'], d['ap'], d['t']
    x = x.astype(np.float64)
    f0, t = pw.harvest(x, fs, f0_floor=90, f0_ceil=800, frame_period=5.0)
    sp = pw.cheaptrick(x, f0, t, fs)
    ap = pw.d4c(x, f0, t, fs)
    np.savez(path, f0=f0, sp=sp.astype(np.float32), ap=ap.astype(np.float32), t=t)
    return f0, sp.astype(np.float32), ap.astype(np.float32), t


def voiced_runs(v):
    d = np.diff(np.concatenate([[0], v.astype(int), [0]]))
    return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))


def clean_pitch(f0):
    """midi pitch per frame, octave jumps removed, NaN where unvoiced."""
    v = f0 > 0
    m = np.full(len(f0), np.nan)
    m[v] = 12 * np.log2(f0[v] / 440) + 69 - TUNE
    for a, b in voiced_runs(v):
        seg = m[a:b]
        if b - a >= 5:
            med = signal.medfilt(seg, 9 if b - a >= 9 else (b - a) | 1)
            jump = np.abs(seg - med) > 7
            seg[jump] += 12 * np.round((med[jump] - seg[jump]) / 12)
            m[a:b] = seg
    return m


def warp_formants(sp, alpha):
    """alpha < 1 moves formants down (darker, 'other singer')."""
    nb = sp.shape[1]
    src = np.clip(np.arange(nb) / alpha, 0, nb - 1)
    i0 = np.floor(src).astype(int)
    i1 = np.minimum(i0 + 1, nb - 1)
    fr = (src - i0).astype(np.float32)
    return sp[:, i0] * (1 - fr) + sp[:, i1] * fr


def chord_pcs(name):
    v = VOICING[name]
    return {m % 12 for m in v['pad'] + v['rh'] + v['lh']}


def harmony_voice(f0, t, below=True):
    """note-wise harmony: each sung note moves to a chord tone a 3rd-6th below (or above) it.
    decisions are made per note (not per frame) so vibrato and slides keep one stable harmony."""
    m = clean_pitch(f0)
    v = ~np.isnan(m)
    shift = np.full(len(f0), np.nan)
    prev, prev_end = None, -999
    for a, b in voiced_runs(v):
        q = np.round(signal.medfilt(m[a:b], 9 if b - a >= 9 else (b - a) | 1)).astype(int)
        # split the run where the rounded pitch changes
        cuts = [0] + list(np.where(np.diff(q) != 0)[0] + 1) + [b - a]
        for c0, c1 in zip(cuts[:-1], cuts[1:]):
            i0, i1 = a + c0, a + c1
            note = int(q[c0])
            if i1 - i0 < 12 and prev is not None and i0 - prev_end < 30:
                shift[i0:i1] = prev            # slides / short blips keep the running harmony
                prev_end = i1
                continue
            c = chord_at(t[(i0 + i1) // 2])
            best = None
            if c is not None:
                pcs = chord_pcs(c)
                bs = 1e9
                rng_ = range(note - 9, note - 2) if below else range(note + 3, note + 10)
                for k in rng_:
                    if k % 12 in pcs:
                        iv = abs(note - k)
                        cost = {3: 0, 4: 0, 5: 1.2, 7: 1.4, 8: 0.9, 9: 1.1}.get(iv, 3)
                        if prev is not None and i0 - prev_end < 30:
                            cost += 0.15 * abs((k - note) - prev)   # prefer smooth harmony lines
                        if cost < bs:
                            best, bs = k, cost
            if best is None and prev is not None and i0 - prev_end < 30:
                best = note + prev
            if best is not None:
                shift[i0:i1] = best - note
                prev, prev_end = best - note, i1
    ok = ~np.isnan(shift)
    sh = np.where(ok, shift, 0.0)
    sh = np.convolve(sh, np.ones(5) / 5, mode='same')              # 25 ms portamento between notes
    out = np.zeros_like(f0)
    out[ok] = f0[ok] * 2 ** (sh[ok] / 12)
    # octave-error frames: rebuild from the cleaned pitch
    fix = ok & (np.abs(12 * np.log2(np.maximum(f0, 1) / 440) + 69 - TUNE - m) > 6)
    out[fix] = hz(m[fix] + sh[fix])
    return out


def bgv_harmonies(voc):
    fs = 32000
    path = os.path.join(CACHE, 'harm.npy')
    if os.path.exists(path) and not PREVIEW:
        return np.load(path)
    mono = librosa.resample(voc.mean(axis=0)[: int(min(VOC_LEN, N / SR) * SR)], orig_sr=SR, target_sr=fs)
    f0, sp, ap, t = world_analyse(mono, fs, 'lead' + ('_pv' if PREVIEW else ''))
    out = stereo()
    # low harmony doubled left/centre, high harmony right (quieter)
    specs = [(True, 0.93, -0.6, 0.0, 1.0), (True, 0.97, 0.1, 0.024, 0.7), (False, 1.03, 0.6, 0.012, 0.55)]
    cache = {}
    for below, alpha, pan, delay, lvl in specs:
        if below not in cache:
            cache[below] = harmony_voice(f0, t, below)
        nf0 = cache[below]
        y = pw.synthesize(np.ascontiguousarray(nf0), np.ascontiguousarray(warp_formants(sp, alpha), dtype=np.float64),
                          np.ascontiguousarray(ap, dtype=np.float64), fs, 5.0)
        # gate where the harmony is silent (avoid noisy unvoiced resynthesis)
        g = np.repeat((nf0 > 0).astype(np.float32), int(fs * 0.005))[:len(y)]
        g = np.convolve(g, np.ones(int(fs * 0.03)) / int(fs * 0.03), mode='same')
        y = (y[:len(g)] * g).astype(np.float32)
        y = librosa.resample(y, orig_sr=fs, target_sr=SR)
        y = sos_filter(y, 'high', 160)
        place(out, y, delay, lvl, pan)
    if not PREVIEW:
        np.save(path, out)
    return out


def octave_shadow(voc):
    path = os.path.join(CACHE, 'oct.npy')
    if os.path.exists(path) and not PREVIEW:
        return np.load(path)
    y = pb(Pedalboard([PitchShift(-12), LowpassFilter(2500), HighpassFilter(90)]), voc)
    if not PREVIEW:
        np.save(path, y)
    return y


# "ooh" choir sampled from the held G#4 at 10.5-14 s (first sound of the stem)
_choir_src = None


def choir_source():
    global _choir_src
    if _choir_src is None:
        x, _ = sf.read(SRC, start=int(10.45 * SR), stop=int(14.0 * SR), always_2d=True)
        x = x.mean(axis=1).astype(np.float64)
        f0, t = pw.harvest(x, SR, f0_floor=200, f0_ceil=600, frame_period=5.0)
        sp = pw.cheaptrick(x, f0, t, SR)
        ap = pw.d4c(x, f0, t, SR)
        vo = np.where(f0 > 0)[0]
        a, b = vo[0] + 50, vo[-1] - 50          # steady middle part of the held note
        _choir_src = (sp[a:b], ap[a:b])
    return _choir_src


_choir_cache = {}


def choir_note(m, dur, alpha=1.0, att=0.45, rel=1.0, vib=True):
    key = (m, round(dur, 2), alpha, att, rel, vib)
    if key in _choir_cache:
        return _choir_cache[key]
    sp, ap = choir_source()
    nfr = int((dur + rel) / 0.005) + 1
    nsrc = len(sp)
    # ping-pong through the steady frames with a random start: endless sustain without loops clicks
    pos = (np.arange(nfr) * 0.7 + rng.integers(0, nsrc)) % (2 * nsrc - 2)
    idx = np.where(pos < nsrc, pos, 2 * nsrc - 2 - pos).astype(int)
    spn = sp[idx]
    if alpha != 1.0:
        spn = warp_formants(spn, alpha)
    tt = np.arange(nfr) * 0.005
    v = (0.0045 * np.sin(2 * np.pi * 5.1 * tt + rng.uniform(0, 6)) * np.clip((tt - 0.5) / 0.6, 0, 1)) if vib else 0
    drift = 0.002 * np.sin(2 * np.pi * 0.3 * tt + rng.uniform(0, 6))
    f0 = hz(m) * (1 + v + drift)
    y = pw.synthesize(np.ascontiguousarray(f0, dtype=np.float64), np.ascontiguousarray(spn, dtype=np.float64),
                      np.ascontiguousarray(ap[idx], dtype=np.float64), SR, 5.0).astype(np.float32)
    L = len(y)
    e = np.ones(L, dtype=np.float32)
    a = min(L, int(att * SR))
    e[:a] = np.linspace(0, 1, a) ** 1.5
    d0 = min(L, int(dur * SR))
    e[d0:] *= np.linspace(1, 0, L - d0) ** 2
    y *= e
    y /= (np.sqrt(np.mean(y[: max(d0, 1)] ** 2)) + 1e-6)
    _choir_cache[key] = y
    return y


def choir_part():
    bus = stereo()
    air = stereo()
    on = set(range(2, 4)) | set(range(8, 33)) | set(range(37, 81))
    for (a, b, name, j, half) in CHORDS:
        if j not in on or a > N / SR:
            continue
        notes = VOICING[name]['choir']
        pans = [-0.6, 0.6, 0.0, -0.3, 0.3]
        for k, m in enumerate(notes):
            alpha = 0.92 if m < 58 else 1.0
            place(bus, choir_note(m, b - a + 0.1, alpha), a - 0.08 + k * 0.03, 0.10, pans[k])
            if 57 <= j < 65 or 66 <= j < 71:      # airy octave above in the climax + breakdown
                place(air, choir_note(m + 12, b - a + 0.1, 1.04, att=0.8), a, 0.05, -pans[k])
    return bus, air


def chop_part():
    """breakdown: sad vocal-chop melody from the choir sample (no lead vocal there)."""
    bus = stereo()
    melody = {66: [(0, 73, 3), (3, 71, 2), (6, 69, 2), (10, 64, 5)],
              67: [(0, 73, 3), (3, 69, 2), (6, 66, 2), (10, 64, 5)],
              68: [(0, 71, 3), (3, 68, 2), (6, 64, 2), (10, 61, 5)],
              69: [(0, 68, 3), (3, 64, 2), (6, 71, 7)],
              70: [(0, 66, 3), (3, 68, 2), (6, 64, 9)]}
    for j, notes in melody.items():
        for s, m, ln in notes:
            t = ht_t(j) + s * STEP
            y = choir_note(m, ln * STEP, 1.0, att=0.03, rel=0.25, vib=False)
            place(bus, y, t, 0.16, 0.15)
            place(bus, choir_note(m - 12, ln * STEP, 0.9, att=0.03, rel=0.25, vib=False), t, 0.07, -0.25)
    return bus


def reverse_swells(voc):
    """reverb tail of each section's first vocal phrase, reversed, swelling into it."""
    bus = stereo()
    env = np.abs(voc.mean(axis=0))
    env = signal.fftconvolve(env, np.ones(441) / 441, mode='same')
    for j in (4, 12, 33, 41, 49, 71):
        t0 = ht_t(j) - 1.0
        i0 = int(t0 * SR)
        if i0 >= N:
            continue
        seg_env = env[i0:i0 + int(3.0 * SR)]
        if len(seg_env) == 0:
            continue
        thr = 0.15 * env.max()
        on = np.argmax(seg_env > thr) if np.any(seg_env > thr) else int(1.0 * SR)
        ton = t0 + on / SR
        src = voc[:, int(ton * SR):int((ton + 0.9) * SR)]
        if src.shape[1] < 100:
            continue
        wet = reverb(np.pad(src, ((0, 0), (0, int(3.5 * SR)))), IR_HALL)
        rev = wet[:, ::-1][:, : int(3.0 * SR)]
        rev = rev[:, -int(2.8 * SR):]
        fade = np.linspace(0, 1, rev.shape[1]) ** 2
        place(bus, rev * fade, ton - rev.shape[1] / SR, 0.6)
    return bus


def delay_throws(x, beats=2.0, fb=0.38, n=6):
    """ping-pong echo of the lead vocal (dark, filtered)."""
    d = int(beats * BEAT * SR)
    y = stereo()
    src = sos_filter(sos_filter(x.mean(axis=0), 'low', 3200), 'high', 300)
    for k in range(1, n + 1):
        g = fb ** (k - 1)
        ch = (k + 1) % 2
        i = k * d
        if i < N:
            y[ch, i:] += g * src[:N - i]
    return y


# ---------------------------------------------------------------- mix
def mix():
    tm = time.time()
    log = lambda s: print(f'[{time.time() - tm:6.1f}s] {s}', flush=True)
    voc = load_vocal()
    log('vocal loaded')
    piano = piano_part(); log('piano')
    strings = strings_part(); log('strings')
    bass = bass_part(); log('bass')
    drums, snare_send, risers = drums_part(); log('drums')
    rain, vin = rain_and_vinyl(); log('ambience')
    choir, air = choir_part(); log('choir')
    chops = chop_part(); log('chops')
    harm = bgv_harmonies(voc); log('harmonies')
    octv = octave_shadow(voc); log('octave shadow')
    swells = reverse_swells(voc); log('swells')

    # --- automation (dB per half-time bar range)
    g_piano = env_from([(0, 4, -6), (4, 12, -5), (12, 28, -6), (28, 33, -2.5), (33, 41, -4),
                        (41, 66, -6.5), (66, 71, -1), (71, 81, -4.5)])
    g_strings = env_from([(12, 20, -9), (20, 28, -8), (41, 49, -8), (49, 57, -6.5), (57, 65, -5), (65, 66, -9),
                          (66, 71, -13), (71, 78, -14)], ramp=1.2)
    g_choir = env_from([(2, 4, -12), (8, 12, -13), (12, 28, -9), (28, 33, -11), (37, 41, -13), (41, 49, -9),
                        (49, 57, -8), (57, 65, -6.5), (65, 66, -9), (66, 71, -7), (71, 81, -11)], ramp=0.8)
    g_harm = env_from([(12, 28, -12), (41, 49, -11.5), (71, 79, -13)], ramp=0.4)
    g_oct = env_from([(12, 28, -17), (41, 49, -16), (49, 66, -14)], ramp=0.4)
    g_bass = env_from([(0, 81, 0)])
    g_rain = env_from([(0, 4, -16), (4, 12, -24), (12, 28, -30), (28, 33, -20), (33, 41, -26), (41, 66, -32),
                       (66, 71, -18), (71, 78, -20), (78, 81, -16)], ramp=2.0)
    # final fade
    fade = np.ones(N, dtype=np.float32)
    fa, fb_ = int((ht_t(80) + 3.0) * SR), N
    if fa < N:
        fade[fa:] = np.linspace(1, 0, N - fa) ** 1.5

    def mono_to_st(x):
        return np.stack([x, x])

    # --- lead vocal chain
    lead = pb(Pedalboard([HighpassFilter(95), PeakFilter(300, -2.0, 1.0), Compressor(-22, 3.0, 4, 90),
                          PeakFilter(4200, 1.5, 0.9), HighShelfFilter(11000, -1.5), LowpassFilter(15000)]), voc)
    lead_fx = (reverb(pb(Pedalboard([HighpassFilter(300), LowpassFilter(7000)]), lead), IR_PLATE) * 0.20 +
               reverb(pb(Pedalboard([HighpassFilter(400), LowpassFilter(5000)]), lead), IR_HALL) * 0.11 +
               delay_throws(lead) * 0.10)
    log('lead chain')

    # --- BGV bus: harmonies + octave + choir + chops share one big dark hall
    bgv_dry = harm * g_harm + octv * g_oct + choir * g_choir + air * g_choir * 0.8 + chops * 0.9
    bgv_dry = pb(Pedalboard([HighpassFilter(170), LowpassFilter(6500), PeakFilter(2800, -3, 1.0),
                             Compressor(-24, 2.5, 20, 200)]), bgv_dry)
    bgv = bgv_dry * 0.65 + reverb(bgv_dry, IR_HALL) * 0.55
    log('bgv bus')

    # --- filter automation: muffled intro that opens when she starts singing, underwater interlude
    dark = keyframes([(0, 1.0), (ht_t(2), 0.85), (ht_t(4) - 0.2, 0.0), (ht_t(28), 0.0), (ht_t(28) + 1.5, 0.75),
                      (ht_t(32) + 1.0, 0.75), (ht_t(33), 0.0), (ht_t(66), 0.0), (ht_t(66) + 0.1, 0.55),
                      (ht_t(68), 0.0), (END_T, 0.0)])
    piano = darken(piano, dark)
    strings = darken(strings, dark)
    # drop-outs right before the big sections: last half bar of drums/bass vanish, only voice + riser
    hole = np.ones(N, dtype=np.float32)
    for j in (11, 40, 48):
        a0, a1 = int((ht_t(j + 1) - HT / 2) * SR), int((ht_t(j + 1) - 0.01) * SR)
        if a1 < N:
            hole[a0:a1] = 0.0
    hole = signal.fftconvolve(hole, np.ones(400) / 400, mode='same').astype(np.float32)
    drums *= hole
    snare_send *= hole
    bass *= hole

    # --- beat stems
    stems = {
        'lead': lead + lead_fx,
        'bgv': bgv,
        'swells': swells,
        'piano': (piano + reverb(piano, IR_HALL) * 0.38) * g_piano,
        'strings': (strings + reverb(strings, IR_HALL) * 0.4) * g_strings,
        'bass': mono_to_st(bass * g_bass),
        'drums': drums + risers + reverb(pb(Pedalboard([HighpassFilter(250), LowpassFilter(6500)]), snare_send), IR_HALL) * 0.5,
        'rain': rain * g_rain,
        'vinyl': vin,
    }
    log('stems')
    # auto-balance: every stem gets a loudness relative to the lead vocal (integrated, gated)
    meter = pyln.Meter(SR)
    ref = meter.integrated_loudness(stems['lead'].T)
    for k, x in stems.items():
        cur = meter.integrated_loudness(x.T)
        if not np.isfinite(cur):
            continue
        g = db(ref + LEVELS[k] - cur)
        stems[k] = x * g
        print(f'    {k:8s} {cur:6.1f} LUFS -> {ref + LEVELS[k]:6.1f}')
    beat = sum(stems[k] for k in ('piano', 'strings', 'bass', 'drums', 'rain', 'vinyl'))
    bgv_all = stems['bgv'] + stems['swells']
    mixes = {'full': beat + bgv_all + stems['lead'], 'instrumental': beat, 'instrumental_bgv': beat + bgv_all}
    out = {}
    for name, x in mixes.items():
        y = x * fade
        out[name] = pb(Pedalboard([Compressor(-20, 1.8, 25, 250), LowShelfFilter(70, 1.0),
                                   HighShelfFilter(12000, -1.0)]), y)
    # one loudness target for all versions, set by the full mix, then a transparent look-ahead limiter
    gain = db(TARGET_LUFS - meter.integrated_loudness(out['full'].T))
    for name in out:
        y = peak_limit(out[name] * gain, -1.3)
        out[name] = y
        log(f'{name}: {meter.integrated_loudness(y.T):.1f} LUFS, peak {20*np.log10(np.abs(y).max()):.1f} dBFS')
    if PREVIEW or '--stems' in sys.argv:
        for k, x in stems.items():
            sf.write(os.path.join(CACHE, f'stem_{k}.wav'), (x * gain * db(-3)).T, SR, subtype='PCM_16')
    return out


def main():
    out = mix()
    suffix = '_preview' if PREVIEW else ''
    names = {'full': 'WILDFLOWER_Depri_Remix', 'instrumental': 'WILDFLOWER_Depri_Beat_Instrumental',
             'instrumental_bgv': 'WILDFLOWER_Depri_Beat_mit_Backgroundvocals'}
    for k, base in names.items():
        p = os.path.join(OUT, base + suffix + '.wav')
        sf.write(p, out[k].T, SR, subtype='PCM_24')
        print('wrote', p)
    json.dump(dict(bpm=BPM, feel='74 BPM half-time', tuning_semitones=TUNE, key='F# minor / A major',
                   chart={str(k): v for k, v in sorted(CHART.items())}),
              open(os.path.join(HERE, 'chart.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
