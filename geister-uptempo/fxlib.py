"""Small DSP toolkit for the uptempo remix: filters with per-sample automation,
synth percussion/FX, sidechain, tape stop, pedalboard wrappers."""
import numpy as np
from numba import njit
import pedalboard as pb
import librosa

SR = 44100
RNG = np.random.default_rng(1307)


# ---------------------------------------------------------------- basics
def load_grid():
    """[t0, period] of the original: grid.json (committed, validated) or work/grid.npy (measure_grid.py)."""
    import json, os
    if os.path.exists("grid.json"):
        g = json.load(open("grid.json"))
        return np.array([g["t0_beat0_attack_s"], g["period_s"]])
    return np.load("work/grid.npy")


def db(x):
    return 10 ** (x / 20.0)


def zeros(n):
    return np.zeros((int(n), 2), dtype=np.float64)


def to_stereo(x):
    x = np.asarray(x, dtype=np.float64)
    return np.stack([x, x], 1) if x.ndim == 1 else x


def fade(x, fin=0.0, fout=0.0):
    x = x.copy()
    n = len(x)
    a = min(int(fin * SR), n)
    b = min(int(fout * SR), n)
    if a > 0:
        x[:a] *= np.linspace(0, 1, a)[:, None]
    if b > 0:
        x[n - b:] *= np.linspace(1, 0, b)[:, None]
    return x


def add(dst, src, t, gain=1.0):
    """Mix src (N,2) into dst at time t (s); clips to bounds."""
    i = int(round(t * SR))
    src = to_stereo(src)
    a, b = max(0, i), min(len(dst), i + len(src))
    if b > a:
        dst[a:b] += src[a - i:b - i] * gain


def pbproc(x, board):
    """Run a pedalboard chain on an (N,2) array."""
    y = board(np.ascontiguousarray(x.T, dtype=np.float32), SR)
    y = y.T.astype(np.float64)
    if len(y) < len(x):
        y = np.vstack([y, zeros(len(x) - len(y))])
    return y[:len(x)]


# ---------------------------------------------------------------- filters
@njit(cache=True)
def _svf(x, fc, q, mode, sr):
    y = np.empty_like(x)
    ic1 = 0.0
    ic2 = 0.0
    k = 1.0 / q
    for n in range(x.shape[0]):
        f = fc[n]
        if f > 0.45 * sr:
            f = 0.45 * sr
        if f < 10.0:
            f = 10.0
        g = np.tan(np.pi * f / sr)
        a1 = 1.0 / (1.0 + g * (g + k))
        a2 = g * a1
        a3 = g * a2
        v3 = x[n] - ic2
        v1 = a1 * ic1 + a2 * v3
        v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2.0 * v1 - ic1
        ic2 = 2.0 * v2 - ic2
        if mode == 0:
            y[n] = v2
        elif mode == 1:
            y[n] = x[n] - k * v1 - v2
        else:
            y[n] = v1 * k
    return y


def svf(x, fc, mode="lp", q=0.707, poles=4):
    """State-variable filter, fc scalar or per-sample array. poles=2 or 4."""
    x = to_stereo(x)
    fc = np.broadcast_to(np.asarray(fc, dtype=np.float64), (len(x),)).copy()
    m = {"lp": 0, "hp": 1, "bp": 2}[mode]
    out = np.empty_like(x)
    for c in range(2):
        y = _svf(np.ascontiguousarray(x[:, c]), fc, q if poles == 2 else 0.541, m, float(SR))
        if poles == 4:
            y = _svf(y, fc, q if q != 0.707 else 1.307, m, float(SR))
        out[:, c] = y
    return out


def ramp(n, a, b, curve="exp"):
    t = np.linspace(0, 1, int(n))
    if curve == "exp":
        return a * (b / a) ** t
    if curve == "lin":
        return a + (b - a) * t
    if curve == "ease":  # slow start, fast end
        return a * (b / a) ** (t ** 2)
    raise ValueError(curve)


class Auto:
    """Piecewise automation lane, built from segments in seconds."""

    def __init__(self, n, value):
        self.v = np.full(int(n), float(value))

    def set(self, t0, t1, a, b=None, curve="exp"):
        i0, i1 = int(t0 * SR), int(t1 * SR)
        i0, i1 = max(0, i0), min(len(self.v), i1)
        if i1 <= i0:
            return
        if b is None:
            self.v[i0:i1] = a
        else:
            self.v[i0:i1] = ramp(i1 - i0, a, b, curve)

    def hold(self, t0, a):
        self.v[int(t0 * SR):] = a


# ---------------------------------------------------------------- sidechain
def sidechain(n, hits, depth=0.6, attack=0.004, tau=0.075, length=0.29):
    """Gain curve (N,) that ducks after each hit time."""
    duck = np.zeros(int(n))
    L = int(length * SR)
    t = np.arange(L) / SR
    shape = np.where(t < attack, t / attack, np.exp(-(t - attack) / tau))
    shape *= np.clip((length - t) / 0.02, 0, 1)
    for h, d in hits:
        i = int(h * SR)
        a, b = max(0, i), min(int(n), i + L)
        if b > a:
            duck[a:b] = np.maximum(duck[a:b], shape[a - i:b - i] * depth * d)
    return 1.0 - duck


# ---------------------------------------------------------------- pitch / time
def resample_pitch(x, semis):
    """Tape-style pitch shift (changes length) - the classic way to tune kicks."""
    if abs(semis) < 1e-6:
        return to_stereo(x).copy()
    x = to_stereo(x)
    target = SR * 2 ** (-semis / 12.0)
    y = librosa.resample(np.ascontiguousarray(x.T), orig_sr=SR, target_sr=int(round(target)), res_type="soxr_vhq")
    return y.T.astype(np.float64)


def tape_stop(x, t0, t1, curve=2.0):
    """Slow the audio in [t0,t1) down to a standstill (pitch + speed drop)."""
    x = x.copy()
    i0, i1 = int(t0 * SR), int(t1 * SR)
    n = i1 - i0
    rate = (1 - np.linspace(0, 1, n)) ** curve
    pos = i0 + np.cumsum(rate)
    idx = np.arange(len(x))
    for c in range(2):
        x[i0:i1, c] = np.interp(pos, idx, x[:, c]) * np.linspace(1, 0.6, n)
    k = min(n, int(0.012 * SR))                   # land on silence: no step into whatever follows
    x[i1 - k:i1] *= np.linspace(1, 0, k)[:, None]
    return x


# ---------------------------------------------------------------- synth parts
def noise(n, stereo=True):
    return RNG.standard_normal((int(n), 2 if stereo else 1)).repeat(1 if stereo else 2, 1)


def env_exp(n, tau, attack=0.0005):
    t = np.arange(int(n)) / SR
    a = np.clip(t / attack, 0, 1) if attack > 0 else 1
    return (a * np.exp(-t / tau))[:, None]


def open_hat(length=0.16, tau=0.055):
    n = int(length * SR)
    x = svf(noise(n), 7500, "hp", poles=4)
    x += 0.6 * svf(noise(n), 10500, "bp", q=2.5, poles=2)
    x *= env_exp(n, tau)
    x = fade(x, 0, 0.01)
    return x / np.abs(x).max()


def closed_hat():
    return open_hat(0.05, 0.012)


def crash(length=3.2, tau=1.0):
    n = int(length * SR)
    x = svf(noise(n), 4200, "hp", poles=2)
    t = np.arange(n) / SR
    for f in (3150, 4730, 5210, 6890, 8420, 9970):
        ph = RNG.uniform(0, 2 * np.pi, 2)
        x += 0.25 * np.stack([np.sin(2 * np.pi * f * 1.003 * t + ph[0]), np.sin(2 * np.pi * f * t + ph[1])], 1)
    x = svf(x, 3000, "hp", poles=2)
    x *= env_exp(n, tau, attack=0.002) * (0.6 + 0.4 * env_exp(n, 0.08, 0))
    x = fade(x, 0, 0.3)
    return x / np.abs(x).max()


def snare(body_hz=190, length=0.18):
    n = int(length * SR)
    t = np.arange(n) / SR
    f = body_hz * (1 + 0.35 * np.exp(-t / 0.012))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.05)
    nz = svf(noise(n), 1800, "hp", poles=2) * env_exp(n, 0.07)
    x = 0.55 * to_stereo(body) + 0.8 * nz
    x = fade(x, 0, 0.01)
    return x / np.abs(x).max()


def impact(length=2.5):
    n = int(length * SR)
    t = np.arange(n) / SR
    f = 30 + 45 * np.exp(-t / 0.12)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.7)
    nz = svf(noise(n), 900, "lp", poles=2) * env_exp(n, 0.25, 0.001)
    x = to_stereo(np.tanh(2.2 * sub)) * 0.9 + 0.5 * nz
    x = fade(x, 0, 0.4)
    return x / np.abs(x).max()


def noise_riser(length, f0=300, f1=11000, g0=-30, g1=-6):
    n = int(length * SR)
    x = svf(noise(n), ramp(n, f0, f1, "ease"), "bp", q=1.2, poles=2)
    x += 0.3 * svf(noise(n), ramp(n, f0 * 4, min(f1 * 1.5, 18000), "ease"), "hp", poles=2)
    x /= np.abs(x).max()
    gain = db(ramp(n, g0, g1, "lin"))
    return x * gain[:, None]


def downlifter(length, f0=9000, f1=150, g0=-8, g1=-40):
    n = int(length * SR)
    x = svf(noise(n), ramp(n, f0, f1, "exp"), "bp", q=1.0, poles=2)
    x /= np.abs(x).max()
    return x * db(ramp(n, g0, g1, "lin"))[:, None]


def saw_riser(length, midi0, midi1, voices=7, detune=0.18, g0=-30, g1=-10):
    """Supersaw pitch riser."""
    n = int(length * SR)
    m = ramp(n, midi0, midi1, "lin")
    f = 440 * 2 ** ((m - 69) / 12)
    out = zeros(n)
    for v in range(voices):
        d = (v - (voices - 1) / 2) / ((voices - 1) / 2) * detune
        ph = np.cumsum(f * 2 ** (d / 12) / SR) + RNG.uniform()
        s = 2 * (ph % 1.0) - 1
        pan = 0.5 + 0.45 * (v / (voices - 1) - 0.5) * 2
        out[:, 0] += s * (1 - pan)
        out[:, 1] += s * pan
    out = svf(out, ramp(n, 600, 12000, "ease"), "lp", poles=2)
    out = np.tanh(1.5 * out / np.abs(out).max())
    return out / np.abs(out).max() * db(ramp(n, g0, g1, "lin"))[:, None]


def reverse_fx(x):
    return x[::-1].copy()


def reverse_reverb(x, room=0.95, wet=1.0, tail=2.0):
    """Wet-only long reverb of x, reversed: a swell that ends where x starts."""
    pad = np.vstack([x, zeros(int(tail * SR))])
    w = pbproc(pad, pb.Pedalboard([pb.Reverb(room_size=room, damping=0.3, wet_level=wet, dry_level=0.0, width=1.0)]))
    return w[::-1].copy()
