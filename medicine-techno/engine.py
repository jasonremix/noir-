"""Small DSP + synth engine for the Medicine techno rework.

Everything is numpy/numba, rendered offline at 44.1 kHz, stereo arrays shaped (n, 2).
"""
import numpy as np
from numba import njit
from scipy import signal

SR = 44100
RNG = np.random.default_rng(1607)


def db(x):
    return 10.0 ** (x / 20.0)


def midi_hz(m):
    return 440.0 * 2.0 ** ((np.asarray(m, dtype=float) - 69.0) / 12.0)


def stereo(x):
    return np.stack([x, x], axis=1) if x.ndim == 1 else x


def pan(x, p):
    """equal-power pan of a mono signal, p in [-1, 1]"""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


def add_at(buf, x, start):
    start = int(round(start))
    if start >= len(buf):
        return
    if start < 0:
        x = x[-start:]
        start = 0
    n = min(len(x), len(buf) - start)
    if n > 0:
        buf[start:start + n] += x[:n]


# ----------------------------------------------------------------------------- filters
def sos_filter(x, kind, f, order=2, q=None):
    if q is not None and order == 2 and kind in ("lowpass", "highpass"):
        b, a = rbj(kind, f, q)
        return signal.lfilter(b, a, x, axis=0)
    sos = signal.butter(order, f, btype=kind, fs=SR, output="sos")
    return signal.sosfilt(sos, x, axis=0)


def rbj(kind, f, q=0.707, gain_db=0.0):
    w = 2 * np.pi * f / SR
    cw, sw = np.cos(w), np.sin(w)
    al = sw / (2 * q)
    A = 10 ** (gain_db / 40)
    if kind == "lowpass":
        b = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2]; a = [1 + al, -2 * cw, 1 - al]
    elif kind == "highpass":
        b = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2]; a = [1 + al, -2 * cw, 1 - al]
    elif kind == "bandpass":
        b = [al, 0, -al]; a = [1 + al, -2 * cw, 1 - al]
    elif kind == "peak":
        b = [1 + al * A, -2 * cw, 1 - al * A]; a = [1 + al / A, -2 * cw, 1 - al / A]
    elif kind == "lowshelf":
        sq = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) - (A - 1) * cw + sq), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - sq)]
        a = [(A + 1) + (A - 1) * cw + sq, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - sq]
    elif kind == "highshelf":
        sq = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) + (A - 1) * cw + sq), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - sq)]
        a = [(A + 1) - (A - 1) * cw + sq, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - sq]
    else:
        raise ValueError(kind)
    b = np.array(b) / a[0]; a = np.array(a) / a[0]
    return b, a


def eq(x, kind, f, gain_db=0.0, q=0.707):
    b, a = rbj(kind, f, q, gain_db)
    return signal.lfilter(b, a, x, axis=0)


@njit(cache=True)
def _svf(x, cutoff, res, mode):
    """Cytomic TPT state-variable filter, per-sample cutoff (Hz) and resonance (0..~0.97).
    mode 0 = lowpass, 1 = bandpass, 2 = highpass"""
    n = x.shape[0]
    y = np.empty(n)
    ic1 = 0.0
    ic2 = 0.0
    for i in range(n):
        fc = cutoff[i]
        if fc > 20000.0:
            fc = 20000.0
        if fc < 15.0:
            fc = 15.0
        g = np.tan(np.pi * fc / SR)
        k = 2.0 - 2.0 * res[i]
        a1 = 1.0 / (1.0 + g * (g + k))
        a2 = g * a1
        a3 = g * a2
        v3 = x[i] - ic2
        v1 = a1 * ic1 + a2 * v3
        v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2.0 * v1 - ic1
        ic2 = 2.0 * v2 - ic2
        if mode == 0:
            y[i] = v2
        elif mode == 1:
            y[i] = v1
        else:
            y[i] = x[i] - k * v1 - v2
    return y


def svf(x, cutoff, res=0.1, mode="lp"):
    m = {"lp": 0, "bp": 1, "hp": 2}[mode]
    n = x.shape[0]
    cutoff = np.broadcast_to(np.asarray(cutoff, dtype=float), (n,)).copy()
    res = np.broadcast_to(np.asarray(res, dtype=float), (n,)).copy()
    if x.ndim == 1:
        return _svf(np.ascontiguousarray(x, dtype=float), cutoff, res, m)
    return np.stack([_svf(np.ascontiguousarray(x[:, c], dtype=float), cutoff, res, m) for c in range(x.shape[1])], axis=1)


# ----------------------------------------------------------------------------- oscillators
@njit(cache=True)
def _polyblep(t, dt):
    if t < dt:
        t /= dt
        return t + t - t * t - 1.0
    elif t > 1.0 - dt:
        t = (t - 1.0) / dt
        return t * t + t + t + 1.0
    return 0.0


@njit(cache=True)
def _saw(freq, phase0):
    n = freq.shape[0]
    y = np.empty(n)
    ph = phase0
    for i in range(n):
        dt = freq[i] / SR
        y[i] = 2.0 * ph - 1.0 - _polyblep(ph, dt)
        ph += dt
        if ph >= 1.0:
            ph -= 1.0
    return y


@njit(cache=True)
def _square(freq, phase0, pw):
    n = freq.shape[0]
    y = np.empty(n)
    ph = phase0
    for i in range(n):
        dt = freq[i] / SR
        v = 1.0 if ph < pw else -1.0
        v += _polyblep(ph, dt)
        t2 = ph - pw
        if t2 < 0.0:
            t2 += 1.0
        v -= _polyblep(t2, dt)
        y[i] = v
        ph += dt
        if ph >= 1.0:
            ph -= 1.0
    return y


@njit(cache=True)
def _sine(freq, phase0):
    n = freq.shape[0]
    y = np.empty(n)
    ph = phase0
    for i in range(n):
        y[i] = np.sin(2.0 * np.pi * ph)
        ph += freq[i] / SR
        if ph >= 1.0:
            ph -= 1.0
    return y


def osc(kind, freq, n, phase=None, pw=0.5):
    f = np.broadcast_to(np.asarray(freq, dtype=float), (n,)).copy()
    ph = RNG.random() if phase is None else phase
    if kind == "saw":
        return _saw(f, ph)
    if kind == "square":
        return _square(f, ph, pw)
    if kind == "sine":
        return _sine(f, ph)
    if kind == "tri":
        s = _square(f, ph, 0.5)
        y = np.cumsum(s) * (4 * f / SR)
        return y - sos_filter(y, "lowpass", 8)
    raise ValueError(kind)


def supersaw(freq, n, voices=7, detune=0.18, width=1.0, drift=0.0015):
    """JP-8000 style supersaw, stereo. freq: scalar or per-sample array."""
    f = np.broadcast_to(np.asarray(freq, dtype=float), (n,))
    offs = np.array([-0.11002313, -0.06288439, -0.01952356, 0.0, 0.01991221, 0.06216538, 0.10745242])[:voices]
    out = np.zeros((n, 2))
    for j, o in enumerate(offs):
        ratio = 1.0 + o * detune
        lfo = 1.0 + drift * np.sin(2 * np.pi * (0.13 + 0.07 * j) * np.arange(n) / SR + RNG.random() * 6.28)
        v = _saw(np.ascontiguousarray(f * ratio * lfo), RNG.random())
        g = 1.0 if o == 0.0 else 0.62
        p = 0.0 if o == 0.0 else np.clip(o / 0.11 * width, -1, 1)
        out += pan(v * g, p)
    return out / voices * 1.6


# ----------------------------------------------------------------------------- envelopes
def adsr(n, a, d, s, r, gate_len=None, curve=4.0):
    """samples: a,d,r in seconds; gate_len in seconds (note-on time); returns n samples"""
    t = np.arange(n) / SR
    gate = gate_len if gate_len is not None else n / SR
    env = np.zeros(n)
    a = max(a, 1e-4)
    att = t < a
    env[att] = (t[att] / a)
    dec = (t >= a) & (t < gate)
    env[dec] = s + (1 - s) * np.exp(-(t[dec] - a) / max(d, 1e-4) * 1.0)
    lvl_at_gate = s + (1 - s) * np.exp(-max(gate - a, 0) / max(d, 1e-4)) if gate > a else min(gate / a, 1)
    rel = t >= gate
    # r = time to fall ~40 dB after note-off
    env[rel] = lvl_at_gate * np.exp(-4.6 * (t[rel] - gate) / max(r, 1e-4)) if r > 0 else 0
    return env


def ramp(n, a, b, shape=1.0):
    x = np.linspace(0, 1, n) ** shape
    return a + (b - a) * x


def exp_ramp(n, a, b):
    return a * (b / a) ** np.linspace(0, 1, n)


# ----------------------------------------------------------------------------- effects
def soft_clip(x, drive=1.0):
    return np.tanh(x * drive) / np.tanh(drive)


def make_ir(seconds, decay_s, sr=SR, predelay=0.0, damp_start=9000.0, damp_end=1500.0, width=1.0, seed=7, early=True):
    """Synthetic stereo hall IR: exponentially decaying noise whose brightness falls over time."""
    rng = np.random.default_rng(seed)
    n = int(seconds * sr)
    t = np.arange(n) / sr
    env = np.exp(-6.91 * t / decay_s)  # -60 dB at decay_s
    fade_in = np.clip(t / 0.025, 0, 1) ** 2
    ir = np.zeros((n, 2))
    for c in range(2):
        noise = rng.standard_normal(n)
        # time-varying damping: crossfade between bright and dark versions
        bright = sos_filter(noise, "lowpass", damp_start, 2)
        dark = sos_filter(noise, "lowpass", damp_end, 2)
        mix = np.clip(t / (decay_s * 0.6), 0, 1)
        ir[:, c] = (bright * (1 - mix) + dark * mix) * env * fade_in
    if early:
        for k in range(14):
            d = rng.uniform(0.006, 0.08)
            g = 0.6 * np.exp(-d / 0.05)
            idx = int(d * sr)
            ir[idx, rng.integers(0, 2)] += g * rng.choice([-1, 1])
    mid = ir.mean(axis=1, keepdims=True)
    side = (ir[:, :1] - ir[:, 1:]) / 2
    ir = np.concatenate([mid + side * width, mid - side * width], axis=1)
    ir = sos_filter(ir, "highpass", 120, 2)
    pd = int(predelay * sr)
    ir = np.concatenate([np.zeros((pd, 2)), ir])
    ir /= np.sqrt((ir ** 2).sum() / 2)
    return ir


def convolve(x, ir):
    x = stereo(x)
    out = np.stack([signal.oaconvolve(x[:, c], ir[:, c]) for c in range(2)], axis=1)
    return out[: len(x)]


def delay(x, time_s, feedback=0.45, taps=10, pingpong=True, lp=4500.0, hp=300.0):
    x = stereo(x)
    out = np.zeros_like(x)
    d = int(round(time_s * SR))
    cur = sos_filter(x, "highpass", hp, 2)
    g = 1.0
    for k in range(1, taps + 1):
        cur = sos_filter(cur, "lowpass", lp, 1)
        g *= feedback
        tap = cur * g
        if pingpong and k % 2 == 1:
            tap = tap[:, ::-1]
        add_at(out, tap, d * k)
    return out


def sidechain_env(n, hits, depth=0.8, release=0.22, attack=0.004, shape=2.2):
    """gain curve dipping at each sample index in hits (kick positions)"""
    g = np.ones(n)
    L = int((release + attack) * SR)
    t = np.arange(L) / SR
    curve = np.where(t < attack, 1 - depth * (t / attack), 1 - depth * (1 - np.clip((t - attack) / release, 0, 1)) ** shape)
    for h in hits:
        h = int(h)
        if h >= n:
            continue
        m = min(L, n - h)
        g[h:h + m] = np.minimum(g[h:h + m], curve[:m])
    return g


@njit(cache=True)
def _env_follow(x, att, rel):
    n = x.shape[0]
    y = np.empty(n)
    e = 0.0
    for i in range(n):
        v = x[i]
        if v > e:
            e = att * e + (1 - att) * v
        else:
            e = rel * e + (1 - rel) * v
        y[i] = e
    return y


def compress(x, thresh_db=-18, ratio=3.0, attack=0.01, release=0.15, makeup_db=0.0, knee_db=6.0):
    x = stereo(x)
    lvl = np.sqrt(np.maximum((x ** 2).max(axis=1), 1e-12))
    att = np.exp(-1 / (attack * SR)); rel = np.exp(-1 / (release * SR))
    env = _env_follow(lvl, att, rel)
    edb = 20 * np.log10(np.maximum(env, 1e-9))
    over = edb - thresh_db
    gr = np.where(over <= -knee_db / 2, 0.0,
                  np.where(over >= knee_db / 2, over * (1 - 1 / ratio),
                           (1 - 1 / ratio) * (over + knee_db / 2) ** 2 / (2 * knee_db)))
    return x * db(-gr + makeup_db)[:, None]


def limiter(x, ceiling_db=-1.0, lookahead=0.005, release=0.08):
    x = stereo(x)
    ceil = db(ceiling_db)
    peak = np.abs(x).max(axis=1)
    need = np.minimum(1.0, ceil / np.maximum(peak, 1e-9))
    la = int(lookahead * SR)
    # running min over lookahead window (gain must already be down when the peak arrives)
    from scipy.ndimage import minimum_filter1d
    g = minimum_filter1d(need, size=2 * la + 1, origin=0)
    # smooth: instant attack via the min filter, exponential release
    rel = np.exp(-1 / (release * SR))
    g_s = 1 - _env_follow(1 - g, 0.0, rel)
    # light attack smoothing so the gain change isn't a step
    k = np.hanning(la * 2 + 1); k /= k.sum()
    g_s = np.minimum(g_s, np.convolve(g, k, mode="same"))
    y = x * g_s[:, None]
    return np.clip(y, -ceil, ceil)


def stretch_pitch_ffmpeg(x, tempo=1.0, pitch=1.0, tmpdir="/tmp"):
    """time-stretch/pitch via ffmpeg rubberband filter. x stereo float."""
    import subprocess, soundfile as sf, os, uuid
    a = os.path.join(tmpdir, f"rb_{uuid.uuid4().hex}.wav")
    b = a.replace(".wav", "_o.wav")
    sf.write(a, stereo(x).astype(np.float32), SR, subtype="FLOAT")
    filt = f"rubberband=tempo={tempo}:pitch={pitch}:formant=preserved:pitchq=quality:window=standard"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", a, "-af", filt, "-c:a", "pcm_f32le", b], check=True)
    y, _ = sf.read(b, always_2d=True)
    os.remove(a); os.remove(b)
    return y
