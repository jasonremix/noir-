"""ZAEVEN production toolkit: oscillators, filters, dynamics, space, mastering.

Everything is float64, 44.1 kHz, deterministic (seeded noise). Mono signals are 1-D arrays,
stereo signals are (n, 2) arrays.
"""
import numpy as np
from numba import njit
from scipy import signal as sps

SR = 44100
TWO_PI = 2.0 * np.pi


def rng(seed):
    return np.random.default_rng(seed)


def db(x):
    return 10.0 ** (x / 20.0)


def to_db(x):
    return 20.0 * np.log10(np.maximum(np.abs(x), 1e-12))


def stereo(x, pan=0.0):
    """Constant-power pan of a mono signal, pan in [-1, 1]."""
    a = (pan + 1.0) * np.pi / 4.0
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1) * np.sqrt(2.0)


def silence(n, ch=2):
    return np.zeros((n, ch)) if ch == 2 else np.zeros(n)


def mtof(m):
    return 440.0 * 2.0 ** ((np.asarray(m, dtype=float) - 69.0) / 12.0)


# --------------------------------------------------------------------------------------------
# Oscillators (PolyBLEP, per-sample frequency so pitch can bend and glide)
# --------------------------------------------------------------------------------------------
@njit(cache=True)
def _polyblep(t, dt):
    if t < dt:
        t = t / dt
        return t + t - t * t - 1.0
    elif t > 1.0 - dt:
        t = (t - 1.0) / dt
        return t * t + t + t + 1.0
    return 0.0


@njit(cache=True)
def osc_saw(freq, phase0, sr):
    n = freq.shape[0]
    out = np.empty(n)
    ph = phase0
    for i in range(n):
        dt = freq[i] / sr
        out[i] = 2.0 * ph - 1.0 - _polyblep(ph, dt)
        ph += dt
        if ph >= 1.0:
            ph -= 1.0
    return out


@njit(cache=True)
def osc_square(freq, phase0, pw, sr):
    n = freq.shape[0]
    out = np.empty(n)
    ph = phase0
    for i in range(n):
        dt = freq[i] / sr
        v = 1.0 if ph < pw else -1.0
        v += _polyblep(ph, dt)
        p2 = ph - pw
        if p2 < 0.0:
            p2 += 1.0
        v -= _polyblep(p2, dt)
        out[i] = v
        ph += dt
        if ph >= 1.0:
            ph -= 1.0
    return out


def osc_sine(freq, phase0=0.0, sr=SR):
    ph = phase0 * TWO_PI + TWO_PI * np.cumsum(freq) / sr
    return np.sin(ph)


def osc_tri(freq, phase0=0.0, sr=SR):
    ph = (phase0 + np.cumsum(freq) / sr) % 1.0
    return 4.0 * np.abs(ph - 0.5) - 1.0


def supersaw(freq, voices=7, detune=0.25, seed=0, sr=SR, spread=1.0):
    """Unison saw stack, returns stereo. detune in semitones (outer voices)."""
    r = rng(seed)
    n = freq.shape[0]
    out = np.zeros((n, 2))
    offs = np.linspace(-1.0, 1.0, voices)
    for k, o in enumerate(offs):
        d = o * detune * (0.6 + 0.4 * abs(o))
        f = freq * 2.0 ** (d / 12.0)
        s = osc_saw(f, r.random(), sr)
        pan = o * spread
        g = 1.0 if k == voices // 2 else 0.8
        out += stereo(s, pan) * g
    return out / np.sqrt(voices)


# --------------------------------------------------------------------------------------------
# Filters
# --------------------------------------------------------------------------------------------
def biquad(kind, f0, q=0.707, gain_db=0.0, sr=SR):
    A = 10 ** (gain_db / 40.0)
    w0 = TWO_PI * f0 / sr
    cw, sw = np.cos(w0), np.sin(w0)
    alpha = sw / (2 * q)
    if kind == 'lp':
        b = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2]; a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == 'hp':
        b = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2]; a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == 'bp':
        b = [alpha, 0, -alpha]; a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == 'peak':
        b = [1 + alpha * A, -2 * cw, 1 - alpha * A]; a = [1 + alpha / A, -2 * cw, 1 - alpha / A]
    elif kind == 'lowshelf':
        sa = 2 * np.sqrt(A) * alpha
        b = [A * ((A + 1) - (A - 1) * cw + sa), 2 * A * ((A - 1) - (A + 1) * cw), A * ((A + 1) - (A - 1) * cw - sa)]
        a = [(A + 1) + (A - 1) * cw + sa, -2 * ((A - 1) + (A + 1) * cw), (A + 1) + (A - 1) * cw - sa]
    elif kind == 'highshelf':
        sa = 2 * np.sqrt(A) * alpha
        b = [A * ((A + 1) + (A - 1) * cw + sa), -2 * A * ((A - 1) + (A + 1) * cw), A * ((A + 1) + (A - 1) * cw - sa)]
        a = [(A + 1) - (A - 1) * cw + sa, 2 * ((A - 1) - (A + 1) * cw), (A + 1) - (A - 1) * cw - sa]
    else:
        raise ValueError(kind)
    b = np.array(b) / a[0]; a = np.array(a) / a[0]
    return np.concatenate([b, a])[None, :]


def filt(x, kind, f0, q=0.707, gain_db=0.0, order=1):
    sos = np.concatenate([biquad(kind, f0, q, gain_db)] * order, axis=0)
    return sps.sosfilt(sos, x, axis=0)


def eq(x, bands):
    """bands: list of (kind, f0, q, gain_db)."""
    for b in bands:
        x = filt(x, *b)
    return x


def lr_split(x, fc):
    """Linkwitz-Riley 4th order crossover -> (low, high)."""
    lo = filt(filt(x, 'lp', fc, 0.7071), 'lp', fc, 0.7071)
    hi = filt(filt(x, 'hp', fc, 0.7071), 'hp', fc, 0.7071)
    return lo, hi


@njit(cache=True)
def svf(x, cutoff, res, mode, sr):
    """TPT state-variable filter with per-sample cutoff. mode 0=lp 1=bp 2=hp. res 0..1."""
    n = x.shape[0]
    out = np.empty(n)
    ic1 = 0.0
    ic2 = 0.0
    k = 2.0 - 2.0 * res
    for i in range(n):
        fc = cutoff[i]
        if fc > sr * 0.45:
            fc = sr * 0.45
        if fc < 10.0:
            fc = 10.0
        g = np.tan(np.pi * fc / sr)
        a1 = 1.0 / (1.0 + g * (g + k))
        a2 = g * a1
        a3 = g * a2
        v3 = x[i] - ic2
        v1 = a1 * ic1 + a2 * v3
        v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2.0 * v1 - ic1
        ic2 = 2.0 * v2 - ic2
        if mode == 0:
            out[i] = v2
        elif mode == 1:
            out[i] = v1
        else:
            out[i] = x[i] - k * v1 - v2
    return out


def svf_st(x, cutoff, res=0.2, mode=0):
    if np.isscalar(cutoff):
        cutoff = np.full(x.shape[0], float(cutoff))
    if x.ndim == 1:
        return svf(x, cutoff, res, mode, SR)
    return np.stack([svf(x[:, c].copy(), cutoff, res, mode, SR) for c in range(x.shape[1])], axis=1)


# --------------------------------------------------------------------------------------------
# Envelopes
# --------------------------------------------------------------------------------------------
def adsr(n, a, d, s, r, sr=SR, gate=None):
    """Linear-attack, exponential decay/release envelope of n samples; gate = sustain length (s)."""
    t = np.arange(n) / sr
    if gate is None:
        gate = n / sr - r
    env = np.empty(n)
    att = t < a
    env[att] = t[att] / max(a, 1e-6)
    dec = (~att) & (t < gate)
    env[dec] = s + (1 - s) * np.exp(-(t[dec] - a) / max(d, 1e-6) * 4.0)
    if gate > a:
        g_level = s + (1 - s) * np.exp(-(gate - a) / max(d, 1e-6) * 4.0)
    else:
        g_level = gate / max(a, 1e-6)
    rel = t >= gate
    env[rel] = g_level * np.exp(-(t[rel] - gate) / max(r, 1e-6) * 5.0)
    return env


def expdecay(n, tau, sr=SR):
    return np.exp(-np.arange(n) / (tau * sr))


def fade(x, fin=0.0, fout=0.0):
    n = x.shape[0]
    g = np.ones(n)
    a = int(fin * SR); b = int(fout * SR)
    if a > 0:
        g[:a] = np.linspace(0, 1, a) ** 2
    if b > 0:
        g[-b:] *= np.linspace(1, 0, b) ** 2
    return x * (g[:, None] if x.ndim == 2 else g)


# --------------------------------------------------------------------------------------------
# Dynamics
# --------------------------------------------------------------------------------------------
@njit(cache=True)
def _env_follow(x, att, rel, sr):
    n = x.shape[0]
    out = np.empty(n)
    a = np.exp(-1.0 / (att * sr))
    r = np.exp(-1.0 / (rel * sr))
    e = 0.0
    for i in range(n):
        v = x[i]
        if v > e:
            e = a * e + (1 - a) * v
        else:
            e = r * e + (1 - r) * v
        out[i] = e
    return out


def compress(x, thresh_db=-18.0, ratio=4.0, att=0.005, rel=0.12, knee_db=6.0, makeup_db=0.0,
             sidechain=None, rms=False, mix=1.0):
    """Feed-forward compressor (stereo-linked). Returns processed signal."""
    sc = x if sidechain is None else sidechain
    det = np.max(np.abs(sc), axis=1) if sc.ndim == 2 else np.abs(sc)
    if rms:
        det = np.sqrt(_env_follow(det ** 2, att, rel, SR))
    else:
        det = _env_follow(det, att, rel, SR)
    lev = to_db(det)
    over = lev - thresh_db
    gr = np.where(over <= -knee_db / 2, 0.0,
                  np.where(over >= knee_db / 2, over * (1 - 1 / ratio),
                           (1 - 1 / ratio) * (over + knee_db / 2) ** 2 / (2 * knee_db)))
    g = db(-gr + makeup_db)
    y = x * (g[:, None] if x.ndim == 2 else g)
    return mix * y + (1 - mix) * x


def saturate(x, drive=2.0, asym=0.0, os=4):
    """Oversampled tanh saturation (asym adds even harmonics)."""
    up = sps.resample_poly(x, os, 1, axis=0)
    y = np.tanh(drive * (up + asym)) - np.tanh(drive * asym)
    y /= np.tanh(drive)
    return sps.resample_poly(y, 1, os, axis=0)[: x.shape[0]]


def softclip(x, ceiling=1.0, knee=0.82, os=4):
    """Transparent oversampled soft clipper: linear up to knee*ceiling, smooth tanh shoulder above."""
    up = sps.resample_poly(x, os, 1, axis=0) / ceiling
    a = np.abs(up)
    k = knee
    y = np.where(a <= k, up, np.sign(up) * (k + (1 - k) * np.tanh((a - k) / (1 - k))))
    return sps.resample_poly(y * ceiling, 1, os, axis=0)[: x.shape[0]]


@njit(cache=True)
def _limiter_gain(peak, ceiling, look, rel_coef):
    n = peak.shape[0]
    req = np.empty(n)
    for i in range(n):
        p = peak[i]
        req[i] = ceiling / p if p > ceiling else 1.0
    # running minimum over [i, i+look) with a monotonic deque (O(n))
    mn = np.empty(n)
    dq = np.empty(n, dtype=np.int64)
    head = 0
    tail = 0
    j = 0
    for i in range(n):
        while j < n and j < i + look:
            while tail > head and req[dq[tail - 1]] >= req[j]:
                tail -= 1
            dq[tail] = j
            tail += 1
            j += 1
        while dq[head] < i:
            head += 1
        mn[i] = req[dq[head]]
    g = np.empty(n)
    cur = 1.0
    for i in range(n):
        t = mn[i]
        if t < cur:
            cur = t
        else:
            cur = rel_coef * cur + (1 - rel_coef) * t
        g[i] = cur
    return g


def limiter(x, ceiling_db=-1.0, look_ms=1.5, rel_ms=80.0, os=4):
    """True-peak lookahead limiter: detection and gain at 4x oversampling."""
    ceiling = db(ceiling_db)
    up = sps.resample_poly(x, os, 1, axis=0)
    peak = np.max(np.abs(up), axis=1)
    look = int(look_ms * 1e-3 * SR * os)
    rel = np.exp(-1.0 / (rel_ms * 1e-3 * SR * os))
    g = _limiter_gain(peak, ceiling, look, rel)
    # smooth the gain curve slightly (raised cosine over the look-ahead) to avoid modulation clicks
    w = np.hanning(2 * look + 1); w /= w.sum()
    g = np.minimum(g, np.convolve(g, w, mode='same'))
    # delay audio by look so gain leads it
    up = np.concatenate([np.zeros((look, up.shape[1])), up[:-look]], axis=0) if look > 0 else up
    g = np.concatenate([g[look // 2:], np.full(look // 2, g[-1])])[: up.shape[0]] if look > 0 else g
    y = up * g[:, None]
    out = sps.resample_poly(y, 1, os, axis=0)[: x.shape[0]]
    # compensate the overall delay of look samples (at os rate)
    d = look // os
    if d > 0:
        out = np.concatenate([out[d:], np.zeros((d, out.shape[1]))], axis=0)
    return out


def true_peak_db(x, os=4):
    up = sps.resample_poly(x, os, 1, axis=0)
    return to_db(np.max(np.abs(up)))


# --------------------------------------------------------------------------------------------
# Space
# --------------------------------------------------------------------------------------------
def make_ir(rt60=2.0, predelay=0.02, size=1.0, damp=6000.0, width=1.0, seed=1, early=True):
    """Stereo reverb impulse response: decorrelated noise, frequency-dependent decay, early taps."""
    r = rng(seed)
    n = int((rt60 * 1.2 + predelay) * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    pd = int(predelay * SR)
    body = r.standard_normal((n - pd, 2))
    tt = t[: n - pd]
    # split into 3 bands with different decay times (highs die faster)
    lo, rest = lr_split(body, 400.0)
    mid, hi = lr_split(rest, damp * 0.5)
    env = lambda rt: np.exp(-6.9078 * tt / rt)[:, None]
    body = lo * env(rt60 * 1.15) + mid * env(rt60) + hi * env(rt60 * 0.45)
    # soft onset (diffusion build-up)
    body *= (1 - np.exp(-tt / (0.012 * size)))[:, None]
    ir[pd:] = body
    if early:
        for k in range(12):
            d = pd + int(r.uniform(0.003, 0.045) * size * SR)
            if d < n:
                ir[d, 0] += r.uniform(-1, 1) * 1.5 * (1 - k / 14)
                ir[min(n - 1, d + int(r.uniform(0, 0.004) * SR)), 1] += r.uniform(-1, 1) * 1.5 * (1 - k / 14)
    # width
    m = (ir[:, 0] + ir[:, 1]) / 2; s = (ir[:, 0] - ir[:, 1]) / 2 * width
    ir = np.stack([m + s, m - s], axis=1)
    ir /= np.sqrt(np.sum(ir ** 2) / 2)
    return ir


def convolve_st(x, ir):
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    out = np.stack([sps.fftconvolve(x[:, 0], ir[:, 0])[: x.shape[0]],
                    sps.fftconvolve(x[:, 1], ir[:, 1])[: x.shape[0]]], axis=1)
    return out


def reverb(x, ir, hp=200.0, lp=9000.0):
    wet = convolve_st(x, ir)
    return filt(filt(wet, 'hp', hp), 'lp', lp)


@njit(cache=True)
def _pingpong(xl, xr, d_l, d_r, fb, n_out):
    bl = np.zeros(n_out)
    br = np.zeros(n_out)
    for i in range(n_out):
        il = xl[i] if i < xl.shape[0] else 0.0
        ir = xr[i] if i < xr.shape[0] else 0.0
        fl = bl[i - d_l] if i >= d_l else 0.0
        fr = br[i - d_r] if i >= d_r else 0.0
        # cross feedback: left echoes come from right buffer and vice versa
        bl[i] = il + fb * fr
        br[i] = ir + fb * fl
    return bl, br


def pingpong(x, delay_s, fb=0.35, hp=300.0, lp=5000.0):
    """Ping-pong delay, returns wet only. First echo on the left, then alternates."""
    d = int(delay_s * SR)
    src = filt(filt(x, 'hp', hp), 'lp', lp)
    mono = src.mean(axis=1)
    xl = np.concatenate([np.zeros(d), mono])
    xr = np.zeros_like(xl)
    bl, br = _pingpong(xl, xr, d, d, fb, xl.shape[0])
    out = np.stack([bl, br], axis=1)[: x.shape[0]]
    return filt(out, 'lp', lp * 0.8)


@njit(cache=True)
def _mod_delay(x, base, depth, rate, phase, sr):
    n = x.shape[0]
    out = np.empty(n)
    for i in range(n):
        d = base + depth * np.sin(2 * np.pi * rate * i / sr + phase)
        pos = i - d * sr
        j = int(np.floor(pos))
        fr = pos - j
        if j >= 0 and j + 1 < n:
            out[i] = x[j] * (1 - fr) + x[j + 1] * fr
        else:
            out[i] = 0.0
    return out


def chorus(x, depth_ms=2.5, base_ms=12.0, rate=0.6, mix=0.4):
    xl = x[:, 0].copy(); xr = x[:, 1].copy()
    wl = _mod_delay(xl, base_ms * 1e-3, depth_ms * 1e-3, rate, 0.0, SR)
    wr = _mod_delay(xr, base_ms * 1e-3 * 1.13, depth_ms * 1e-3, rate * 1.07, np.pi / 2, SR)
    return x * (1 - mix * 0.5) + np.stack([wl, wr], axis=1) * mix


def width(x, w=1.0, mono_below=0.0):
    m = (x[:, 0] + x[:, 1]) / 2
    s = (x[:, 0] - x[:, 1]) / 2
    if mono_below > 0:
        s = filt(filt(s, 'hp', mono_below, 0.7071), 'hp', mono_below, 0.7071)
    s *= w
    return np.stack([m + s, m - s], axis=1)


def haas(x, ms=12.0):
    d = int(ms * 1e-3 * SR)
    m = x if x.ndim == 1 else x.mean(axis=1)
    r = np.concatenate([np.zeros(d), m[:-d]])
    return np.stack([m, r], axis=1)


# --------------------------------------------------------------------------------------------
# Loudness
# --------------------------------------------------------------------------------------------
def lufs(x):
    import pyloudnorm as pyln
    return pyln.Meter(SR).integrated_loudness(x)


def short_term_max(x):
    import pyloudnorm as pyln
    m = pyln.Meter(SR, block_size=3.0)
    hop = SR
    best = -99
    for s in range(0, max(1, x.shape[0] - 3 * SR), hop):
        seg = x[s:s + 3 * SR]
        try:
            best = max(best, m.integrated_loudness(seg))
        except Exception:
            pass
    return best
