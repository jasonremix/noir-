"""Small numpy DSP toolkit for the remix: synths, drums, fx, mixing, mastering.

Everything works on float32/float64 stereo arrays shaped (n, 2) at SR.
"""
import subprocess, tempfile, os
import numpy as np
import soundfile as sf
from scipy import signal
from scipy.ndimage import maximum_filter1d
from numba import njit

SR = 44100
rng = np.random.default_rng(2010)


# ---------------------------------------------------------------- basics
def load(path, sr=SR):
    y, s = sf.read(path, dtype='float64', always_2d=True)
    if y.shape[1] == 1:
        y = np.repeat(y, 2, axis=1)
    if s != sr:
        y = resample(y, s / sr)
    return y


def save(path, y, sr=SR, subtype='FLOAT'):
    sf.write(path, y.astype(np.float32), sr, subtype=subtype)


def db(x):
    return 10 ** (x / 20)


def resample(y, ratio):
    """Varispeed: play `ratio` times faster (pitch and speed change together)."""
    n = len(y)
    m = int(round(n / ratio))
    t = np.arange(m) * ratio
    out = np.empty((m, y.shape[1]))
    for c in range(y.shape[1]):
        out[:, c] = np.interp(t, np.arange(n), y[:, c])
    return out


def stretch(y, tempo=1.0, pitch=1.0, mode='voice'):
    """High quality time stretch / pitch shift through ffmpeg's rubberband filter."""
    opts = {'voice': 'transients=smooth:window=standard:formant=preserved:pitchq=quality:channels=together',
            'music': 'transients=mixed:detector=compound:pitchq=quality:channels=together',
            'drums': 'transients=crisp:detector=percussive:pitchq=quality'}[mode]
    with tempfile.TemporaryDirectory() as d:
        a, b = os.path.join(d, 'a.wav'), os.path.join(d, 'b.wav')
        save(a, y)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', a, '-af',
                        f'rubberband=tempo={tempo}:pitch={pitch}:{opts}',
                        '-c:a', 'pcm_f32le', b], check=True)
        return load(b)


def fit(y, n):
    out = np.zeros((n, 2))
    k = min(n, len(y))
    out[:k] = y[:k]
    return out


def fade(y, fin=0.0, fout=0.0, shape='lin'):
    y = y.copy()
    n = len(y)
    for L, head in ((int(fin * SR), True), (int(fout * SR), False)):
        if L <= 0:
            continue
        L = min(L, n)
        r = np.linspace(0, 1, L)
        if shape == 'cos':
            r = 0.5 - 0.5 * np.cos(np.pi * r)
        if head:
            y[:L] *= r[:, None]
        else:
            y[-L:] *= r[::-1, None]
    return y


def pan(mono, p=0.0):
    """Equal-power pan, p in [-1, 1]."""
    a = (p + 1) * np.pi / 4
    return np.stack([mono * np.cos(a), mono * np.sin(a)], axis=1) * np.sqrt(2)


def width(y, w):
    m = (y[:, 0] + y[:, 1]) / 2
    s = (y[:, 0] - y[:, 1]) / 2 * w
    return np.stack([m + s, m - s], axis=1)


# ---------------------------------------------------------------- filters
def _sos(kind, f, order=2, q=None):
    f = np.clip(np.atleast_1d(f), 10, SR / 2 - 100)
    return signal.butter(order, f if len(f) > 1 else f[0], btype=kind, fs=SR, output='sos')


def hp(y, f, order=2):
    return signal.sosfilt(_sos('highpass', f, order), y, axis=0)


def lp(y, f, order=2):
    return signal.sosfilt(_sos('lowpass', f, order), y, axis=0)


def bp(y, f1, f2, order=2):
    return signal.sosfilt(_sos('bandpass', [f1, f2], order), y, axis=0)


def peq(y, f, gain_db, q=1.0):
    """RBJ peaking EQ."""
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f / SR
    al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]
    a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], y, axis=0)


def shelf(y, f, gain_db, kind='high'):
    A = 10 ** (gain_db / 40)
    w = 2 * np.pi * f / SR
    al = np.sin(w) / 2 * np.sqrt(2)
    c = np.cos(w)
    if kind == 'high':
        b = [A * ((A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al), -2 * A * ((A - 1) + (A + 1) * c),
             A * ((A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al, 2 * ((A - 1) - (A + 1) * c),
             (A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al]
    else:
        b = [A * ((A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al), 2 * A * ((A - 1) - (A + 1) * c),
             A * ((A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al, -2 * ((A - 1) + (A + 1) * c),
             (A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], y, axis=0)


def sweep_lp(y, f_start, f_end, order=2, block=512):
    """Time-varying low-pass (exponential sweep), block-wise with state carry."""
    n = len(y)
    out = np.zeros_like(y)
    nb = int(np.ceil(n / block))
    fs = np.geomspace(f_start, f_end, nb)
    zi = None
    for i in range(nb):
        sos = _sos('lowpass', fs[i], order)
        if zi is None:
            zi = np.zeros((sos.shape[0], 2, y.shape[1]))
        seg = y[i * block:(i + 1) * block]
        out[i * block:(i + 1) * block], zi = signal.sosfilt(sos, seg, axis=0, zi=zi)
    return out


def sweep_hp(y, f_start, f_end, order=2, block=512):
    n = len(y)
    out = np.zeros_like(y)
    nb = int(np.ceil(n / block))
    fs = np.geomspace(f_start, f_end, nb)
    zi = None
    for i in range(nb):
        sos = _sos('highpass', fs[i], order)
        if zi is None:
            zi = np.zeros((sos.shape[0], 2, y.shape[1]))
        seg = y[i * block:(i + 1) * block]
        out[i * block:(i + 1) * block], zi = signal.sosfilt(sos, seg, axis=0, zi=zi)
    return out


# ---------------------------------------------------------------- dynamics
def env_follow(x, att=0.002, rel=0.08):
    return _env(np.abs(x).astype(np.float64), np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR)))


def sidechain(y, trig, depth=0.8, rel=0.18, curve=2.0):
    """Duck y with a pumping envelope triggered by onset times (seconds)."""
    n = len(y)
    g = np.ones(n)
    L = int(rel * SR)
    shape = 1 - depth * (1 - np.linspace(0, 1, L) ** (1 / curve))
    for t in trig:
        i = int(t * SR)
        if i >= n:
            continue
        k = min(L, n - i)
        g[i:i + k] = np.minimum(g[i:i + k], shape[:k])
    g = signal.lfilter([0.15], [1, -0.85], g)  # tiny smoothing to avoid clicks
    return y * g[:, None]


def compress(y, thr_db=-18, ratio=3.0, att=0.005, rel=0.12, makeup_db=0.0, knee=6):
    m = np.max(np.abs(y), axis=1)
    e = env_follow(m, att, rel)
    lv = 20 * np.log10(e + 1e-9)
    over = lv - thr_db
    gr = np.where(over <= -knee / 2, 0,
                  np.where(over >= knee / 2, over * (1 - 1 / ratio),
                           (1 - 1 / ratio) * (over + knee / 2) ** 2 / (2 * knee)))
    return y * db(-gr + makeup_db)[:, None]


def knee_clip(y, t=0.85):
    """Transparent below t, smooth saturation above (keeps the voice clean, rounds kick peaks)."""
    a = np.abs(y)
    over = a > t
    out = y.copy()
    out[over] = np.sign(y[over]) * (t + (1 - t) * np.tanh((a[over] - t) / (1 - t)))
    return out


def soft_clip(y, drive=1.0):
    return np.tanh(y * drive) / np.tanh(drive)




@njit(cache=True)
def _release_smooth(g, a):
    out = np.empty_like(g)
    prev = 1.0
    for i in range(len(g)):
        v = g[i]
        prev = a * prev + (1 - a) * v
        if v < prev:
            prev = v
        out[i] = prev
    return out


@njit(cache=True)
def _env(x, aa, ar):
    out = np.empty_like(x)
    e = 0.0
    for i in range(len(x)):
        v = x[i]
        if v > e:
            e = aa * e + (1 - aa) * v
        else:
            e = ar * e + (1 - ar) * v
        out[i] = e
    return out


def limiter(y, ceiling_db=-1.0, look=0.003, rel=0.06):
    """Look-ahead brickwall peak limiter using a 4x oversampled peak estimate."""
    c = db(ceiling_db)
    up = signal.resample_poly(y, 4, 1, axis=0)[:len(y) * 4]
    pk = np.max(np.abs(up), axis=1)
    pk = np.pad(pk, (0, len(y) * 4 - len(pk))).reshape(-1, 4).max(axis=1)
    pk = np.maximum(pk, np.max(np.abs(y), axis=1))
    L = max(1, int(look * SR))
    need = maximum_filter1d(np.maximum(pk / c, 1.0), size=2 * L + 1)
    g = _release_smooth(1 / need, np.exp(-1 / (rel * SR)))
    k = np.hanning(2 * L + 1)
    k /= k.sum()
    g = np.minimum(g, np.convolve(g, k, mode='same'))
    return np.clip(y * g[:, None], -c, c)


def lufs(y):
    """Integrated loudness (BS.1770 K-weighting, gated)."""
    pre = shelf(y, 1681.97, 4.0, 'high')
    k = hp(pre, 38.0, 2)
    blk = int(0.4 * SR)
    hop = int(0.1 * SR)
    if len(k) < blk:
        return -70.0
    p = np.array([np.mean(k[i:i + blk] ** 2, axis=0).sum() for i in range(0, len(k) - blk, hop)])
    l = -0.691 + 10 * np.log10(p + 1e-12)
    p = p[l > -70]
    if len(p) == 0:
        return -70.0
    rel = -0.691 + 10 * np.log10(p.mean()) - 10
    p2 = p[(-0.691 + 10 * np.log10(p)) > rel]
    return -0.691 + 10 * np.log10(p2.mean())


# ---------------------------------------------------------------- reverb / delay
def make_ir(t60=2.2, pre=0.02, bright=6000, stereo=True, seed=7):
    r = np.random.default_rng(seed)
    n = int((t60 * 1.2 + pre) * SR)
    t = np.arange(n) / SR
    env = np.exp(-6.91 * t / t60)
    ir = r.standard_normal((n, 2)) * env[:, None]
    ir = lp(ir, bright, 1)
    ir[:int(pre * SR)] = 0
    if not stereo:
        ir[:, 1] = ir[:, 0]
    return ir / np.sqrt((ir ** 2).sum(axis=0))


_IR_CACHE = {}


def reverb(y, mix=0.25, t60=2.2, pre=0.02, bright=6000, hpf=250):
    key = (t60, pre, bright)
    if key not in _IR_CACHE:
        _IR_CACHE[key] = make_ir(t60, pre, bright)
    ir = _IR_CACHE[key]
    src = hp(y, hpf, 2)
    wet = np.stack([signal.fftconvolve(src[:, c], ir[:, c])[:len(y)] for c in range(2)], axis=1)
    return y * (1 - mix) + wet * mix * 2.5


def delay(y, t, fb=0.35, mix=0.25, pingpong=True, lpf=5000, n=6):
    out = y.copy()
    d = int(t * SR)
    tap = lp(hp(y, 300), lpf)
    for i in range(1, n + 1):
        g = mix * fb ** (i - 1)
        sh = np.zeros_like(y)
        if d * i >= len(y):
            break
        sh[d * i:] = tap[:-d * i] if d * i > 0 else tap
        if pingpong and i % 2 == 1:
            sh = sh[:, ::-1]
        out += sh * g
    return out


# ---------------------------------------------------------------- oscillators
def _polyblep(ph, dt):
    out = np.zeros_like(ph)
    m = ph < dt
    t = ph[m] / dt[m]
    out[m] = t + t - t * t - 1
    m2 = ph > 1 - dt
    t = (ph[m2] - 1) / dt[m2]
    out[m2] = t * t + t + t + 1
    return out


def saw(freq, n, phase0=0.0):
    """Band-limited (polyBLEP) saw. freq: scalar or array of length n."""
    f = np.broadcast_to(np.asarray(freq, dtype=np.float64), (n,))
    dt = np.ascontiguousarray(f / SR)
    ph = (phase0 + np.cumsum(dt)) % 1.0
    return 2 * ph - 1 - _polyblep(ph, dt)


def sine(freq, n, phase0=0.0):
    f = np.broadcast_to(np.asarray(freq, dtype=np.float64), (n,))
    return np.sin(2 * np.pi * (phase0 + np.cumsum(f / SR)))


def supersaw(freq, n, voices=7, detune=0.22, mix=0.75, seed=1):
    """JP-8000 style supersaw, returns stereo."""
    r = np.random.default_rng(seed)
    offs = np.array([-0.11002313, -0.06288439, -0.01952356, 0, 0.01991221, 0.06216538, 0.10745242])[:voices]
    out = np.zeros((n, 2))
    for i, o in enumerate(offs):
        g = 1.0 if o == 0 else mix
        s = saw(np.asarray(freq) * (1 + o * detune), n, r.random())
        p = 0 if o == 0 else np.sign(o) * min(1, abs(o) * 9)
        out += pan(s * g, p * 0.9)
    return out / (1 + mix * (voices - 1)) * 1.6


def adsr(n, a=0.005, d=0.1, s=0.8, r=0.05, gate=None):
    gate = n if gate is None else min(gate, n)
    e = np.zeros(n)
    A, D, R = int(a * SR), int(d * SR), int(r * SR)
    i = 0
    seg = np.linspace(0, 1, max(A, 1), endpoint=False)[:gate]
    e[:len(seg)] = seg
    i = len(seg)
    if i < gate:
        seg = np.linspace(1, s, max(D, 1), endpoint=False)[:gate - i]
        e[i:i + len(seg)] = seg
        i += len(seg)
    if i < gate:
        e[i:gate] = s
    lvl = e[gate - 1] if gate > 0 else 0
    k = min(R, n - gate)
    if k > 0:
        e[gate:gate + k] = np.linspace(lvl, 0, k)
    return e


def noise(n, color='white', seed=None):
    r = np.random.default_rng(seed)
    w = r.standard_normal((n, 2))
    if color == 'pink':
        b, a = [0.049922035, -0.095993537, 0.050612699, -0.004408786], [1, -2.494956002, 2.017265875, -0.522189400]
        w = signal.lfilter(b, a, w, axis=0) * 4
    return w


def mtof(m):
    return 440.0 * 2 ** ((np.asarray(m) - 69) / 12)
