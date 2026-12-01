"""Hard dance synth kit (numpy): hardstyle / hardtekk kick, tekk offbeat bass, reverse bass,
supersaw lead + pad, screech, drums, FX, reverb, delay, sidechain, limiter.
Everything is deterministic (seeded noise)."""
import numpy as np
from scipy import signal

SR = 44100
_rng = np.random.default_rng(7)


def rng(seed):
    return np.random.default_rng(seed)


def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def tv(n):
    return np.arange(n) / SR


def ns(sec):
    return int(round(sec * SR))


# ---------------------------------------------------------------- filters
def butter(x, kind, f, order=2):
    f = np.atleast_1d(np.asarray(f, dtype=float)) / (SR / 2)
    wn = float(f[0]) if f.size == 1 else f
    sos = signal.butter(order, wn, btype=kind, output="sos")
    return signal.sosfilt(sos, x, axis=-1)


def peq(x, f0, gain_db, q=1.0):
    A = 10 ** (gain_db / 40)
    w0 = 2 * np.pi * f0 / SR
    al = np.sin(w0) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w0), 1 - al * A]
    a = [1 + al / A, -2 * np.cos(w0), 1 - al / A]
    return signal.lfilter(b, a, x, axis=-1)


def shelf(x, f0, gain_db, high=True):
    A = 10 ** (gain_db / 40)
    w0 = 2 * np.pi * f0 / SR
    al = np.sin(w0) / 2 * np.sqrt(2)
    c = np.cos(w0)
    if high:
        b = [A * ((A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al), -2 * A * ((A - 1) + (A + 1) * c),
             A * ((A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al, 2 * ((A - 1) - (A + 1) * c),
             (A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al]
    else:
        b = [A * ((A + 1) - (A - 1) * c + 2 * np.sqrt(A) * al), 2 * A * ((A - 1) - (A + 1) * c),
             A * ((A + 1) - (A - 1) * c - 2 * np.sqrt(A) * al)]
        a = [(A + 1) + (A - 1) * c + 2 * np.sqrt(A) * al, -2 * ((A - 1) + (A + 1) * c),
             (A + 1) + (A - 1) * c - 2 * np.sqrt(A) * al]
    return signal.lfilter(b, a, x, axis=-1)


def svf_lp(x, fc, q=0.8):
    """Time-varying 2-pole state-variable lowpass (Chamberlin/TPT), fc array or scalar."""
    n = x.shape[-1]
    fc = np.broadcast_to(np.asarray(fc, dtype=float), (n,))
    g = np.tan(np.pi * np.clip(fc, 20, SR * 0.45) / SR)
    k = 1.0 / q
    mono = x.ndim == 1
    xs = x[None] if mono else x
    out = np.zeros_like(xs)
    a1 = 1 / (1 + g * (g + k))
    a2 = g * a1
    a3 = g * a2
    for ch in range(xs.shape[0]):
        ic1 = 0.0
        ic2 = 0.0
        xc = xs[ch]
        oc = out[ch]
        # block-free loop in python is slow; use numba-less trick: process in chunks with constant g
        step = 32
        for i in range(0, n, step):
            gg = g[i]
            A1 = 1 / (1 + gg * (gg + k)); A2 = gg * A1; A3 = gg * A2
            seg = xc[i:i + step]
            o = np.empty_like(seg)
            for j in range(seg.shape[0]):
                v3 = seg[j] - ic2
                v1 = A1 * ic1 + A2 * v3
                v2 = ic2 + A2 * ic1 + A3 * v3
                ic1 = 2 * v1 - ic1
                ic2 = 2 * v2 - ic2
                o[j] = v2
            oc[i:i + step] = o
    return out[0] if mono else out


def sweep(x, f0, f1, kind="lowpass", q=0.9, block=256, curve="log"):
    """Block-wise swept biquad (fast). f0->f1 across the whole signal."""
    n = x.shape[-1]
    nb = int(np.ceil(n / block))
    p = np.linspace(0, 1, nb)
    fs = f0 * (f1 / f0) ** p if curve == "log" else f0 + (f1 - f0) * p
    y = np.zeros_like(x)
    zi = None
    for b in range(nb):
        f = float(np.clip(fs[b], 30, SR * 0.45))
        w0 = 2 * np.pi * f / SR
        al = np.sin(w0) / (2 * q)
        c = np.cos(w0)
        if kind == "lowpass":
            bb = [(1 - c) / 2, 1 - c, (1 - c) / 2]
        elif kind == "highpass":
            bb = [(1 + c) / 2, -(1 + c), (1 + c) / 2]
        else:
            bb = [al, 0, -al]
        aa = [1 + al, -2 * c, 1 - al]
        bb = np.array(bb) / aa[0]
        aa = np.array(aa) / aa[0]
        seg = x[..., b * block:(b + 1) * block]
        if zi is None:
            zi = np.zeros(x.shape[:-1] + (2,))
        out, zi = signal.lfilter(bb, aa, seg, axis=-1, zi=zi)
        y[..., b * block:(b + 1) * block] = out
    return y


def sweep_curve(x, fs, kind="lowpass", q=0.9, block=256):
    """Swept biquad following an arbitrary per-sample cutoff curve fs (sampled per block)."""
    n = x.shape[-1]
    nb = int(np.ceil(n / block))
    y = np.zeros_like(x)
    zi = np.zeros(x.shape[:-1] + (2,))
    for b in range(nb):
        f = float(np.clip(fs[min(b * block, n - 1)], 30, SR * 0.45))
        w0 = 2 * np.pi * f / SR
        al = np.sin(w0) / (2 * q)
        c = np.cos(w0)
        if kind == "lowpass":
            bb = [(1 - c) / 2, 1 - c, (1 - c) / 2]
        elif kind == "highpass":
            bb = [(1 + c) / 2, -(1 + c), (1 + c) / 2]
        else:
            bb = [al, 0, -al]
        aa = [1 + al, -2 * c, 1 - al]
        bb = np.array(bb) / aa[0]
        aa = np.array(aa) / aa[0]
        seg = x[..., b * block:(b + 1) * block]
        out, zi = signal.lfilter(bb, aa, seg, axis=-1, zi=zi)
        y[..., b * block:(b + 1) * block] = out
    return y


# ---------------------------------------------------------------- oscillators
def saw_blep(freq, phase0=0.0):
    """Band-limited saw (polyBLEP). freq: array (Hz) per sample."""
    dt = np.asarray(freq, dtype=float) / SR
    ph = (phase0 + np.cumsum(dt)) % 1.0
    y = 2 * ph - 1
    dtb = np.broadcast_to(dt, ph.shape)
    m1 = ph < dtb
    t = ph[m1] / dtb[m1]
    y[m1] -= t + t - t * t - 1
    m2 = ph > 1 - dtb
    t = (ph[m2] - 1) / dtb[m2]
    y[m2] -= t * t + t + t + 1
    return y


def square_blep(freq, phase0=0.0, pw=0.5):
    return 0.5 * (saw_blep(freq, phase0) - saw_blep(freq, (phase0 + pw) % 1.0))


def sine_f(freq, phase0=0.0):
    ph = phase0 + 2 * np.pi * np.cumsum(np.asarray(freq, dtype=float)) / SR
    return np.sin(ph)


def env_adsr(n, a, d, s, r, total=None):
    """ADSR over n samples (gate = n - release)."""
    a_n, d_n, r_n = ns(a), ns(d), ns(r)
    gate = max(1, n - r_n)
    e = np.full(n, s, dtype=float)
    ia = min(a_n, gate)
    if ia > 0:
        e[:ia] = np.linspace(0, 1, ia, endpoint=False)
    idd = min(d_n, max(0, gate - ia))
    if idd > 0:
        e[ia:ia + idd] = 1 - (1 - s) * (np.linspace(0, 1, idd) ** 0.6)
    lvl = e[gate - 1] if gate > 0 else s
    if r_n > 0 and gate < n:
        e[gate:] = lvl * np.exp(-np.linspace(0, 6, n - gate))
    return e


def pan2(x, pan):
    """Equal-power pan; pan in [-1, 1]. Returns (2, n)."""
    a = (pan + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)])


def to_st(x):
    return x if x.ndim == 2 else np.stack([x, x])


# ---------------------------------------------------------------- distortion
def softclip(x, drive=1.0):
    return np.tanh(x * drive)


def hardclip(x, c=1.0):
    return np.clip(x, -c, c)


def foldback(x, th=0.8):
    return np.where(np.abs(x) > th, np.sign(x) * (2 * th - np.abs(x)), x)


# ---------------------------------------------------------------- drums
def kick_hard(tail_hz=46.25, length=0.33, style="tekk", seed=1):
    """Hardstyle / hardtekk kick: click + clean punch + distorted pitched body/tail tuned to tail_hz."""
    n = ns(length)
    t = tv(n)
    r = rng(seed)
    # pitch envelope: very fast drop from 3.5 kHz, then glide to tail pitch
    f = tail_hz + 2600 * np.exp(-t / 0.0022) + 260 * np.exp(-t / 0.018) + 40 * np.exp(-t / 0.06)
    body = sine_f(f)
    # amplitude: full through the punch, tail decays (tekk tighter)
    rel = 0.16 if style == "tekk" else 0.22
    amp = np.where(t < 0.04, 1.0, np.exp(-(t - 0.04) / rel))
    amp *= np.clip((length - t) / 0.012, 0, 1)  # declick end
    x = body * amp
    # distortion chain: drive -> tanh -> mid emphasis -> clip -> bandlimit
    d = np.tanh(x * 7.0)
    d = peq(d, 1600, 7, q=0.8)
    d = peq(d, 300, -3, q=1.0)
    d = np.tanh(d * 2.4)
    d = foldback(d * 1.1, 0.95)
    d = butter(d, "lowpass", 9000, 2)
    d = butter(d, "highpass", 35, 2)
    # clean punch (sub / low mid), keeps the low end tight
    pf = 52 + 140 * np.exp(-t / 0.025)
    punch = sine_f(pf) * np.exp(-t / 0.09) * np.clip((length - t) / 0.01, 0, 1)
    # click
    cn = ns(0.006)
    click = np.zeros(n)
    nz = r.standard_normal(cn) * np.exp(-np.linspace(0, 6, cn))
    click[:cn] = butter(nz, "highpass", 3500, 2)
    k = 0.62 * d + 0.55 * punch + 0.35 * click
    k = np.tanh(k * 1.2) / np.tanh(1.2)
    return k * 0.95


def kick_hardstyle(tail_hz=46.25, length=0.39, seed=2):
    """Euphoric hardstyle kick: click + clean punch + short 'tok' + a long, heavily distorted tonal tail
    that glides down onto tail_hz (the kick is the bass: tune tail_hz to the chord root)."""
    n = ns(length)
    t = tv(n)
    r = rng(seed)
    f = tail_hz + 3200 * np.exp(-t / 0.0018) + 380 * np.exp(-t / 0.012) + 0.9 * tail_hz * np.exp(-t / 0.05)
    body = sine_f(f)
    amp = np.where(t < 0.03, 1.0, 0.86 + 0.14 * np.exp(-(t - 0.03) / 0.03))
    f0 = length * 0.62
    amp *= np.where(t < f0, 1.0, np.cos(np.clip((t - f0) / (length - f0), 0, 1) * np.pi / 2) ** 1.5)
    d = np.tanh(body * amp * 9.0)
    d = peq(d, 900, 6.0, 0.9)
    d = peq(d, 2500, 4.0, 1.2)
    d = peq(d, 250, -4.0, 0.8)
    d = np.tanh(d * 2.2)
    d = foldback(d * 1.15, 0.92)
    d = butter(d, "lowpass", 8000, 2)
    d = butter(d, "highpass", 30, 2)
    d *= amp > 1e-3
    tok = np.tanh(sine_f(180 + 1500 * np.exp(-t / 0.004)) * np.exp(-t / 0.025) * 6)
    tok = butter(tok, "bandpass", [600, 4000], 2)
    punch = sine_f(55 + 120 * np.exp(-t / 0.02)) * np.exp(-t / 0.08)
    cn = ns(0.005)
    click = np.zeros(n)
    click[:cn] = butter(r.standard_normal(cn) * np.exp(-np.linspace(0, 6, cn)), "highpass", 3500, 2)
    k = 0.6 * d + 0.35 * tok + 0.5 * punch + 0.3 * click
    k *= np.clip((length - t) / 0.006, 0, 1)
    return np.tanh(k * 1.25) / np.tanh(1.25) * 0.95


def clap(seed=3, length=0.35):
    n = ns(length)
    r = rng(seed)
    t = tv(n)
    nz = r.standard_normal(n)
    e = np.zeros(n)
    for off in (0.0, 0.009, 0.018, 0.026):
        i = ns(off)
        e[i:] += np.exp(-(t[: n - i]) / 0.006) * 0.8
    e += np.exp(-np.maximum(t - 0.026, 0) / 0.09) * (t >= 0.026) * 0.6
    x = butter(nz, "bandpass", [900, 6000], 2) * e
    x = peq(x, 1200, 4, 1.2)
    return np.tanh(x * 1.6) * 0.8


def snare(seed=4, length=0.25, tone=190):
    n = ns(length)
    t = tv(n)
    r = rng(seed)
    nz = butter(r.standard_normal(n), "highpass", 1200, 2) * np.exp(-t / 0.07)
    body = sine_f(tone + 60 * np.exp(-t / 0.01)) * np.exp(-t / 0.045)
    return np.tanh((nz * 0.8 + body * 0.7) * 1.5) * 0.7


def hat(open_=False, seed=5):
    length = 0.28 if open_ else 0.06
    n = ns(length)
    t = tv(n)
    r = rng(seed)
    nz = r.standard_normal(n)
    # metallic partials
    met = sum(square_blep(np.full(n, f), r.random()) for f in (2390, 3170, 4120, 5210, 6380, 7730))
    x = butter(nz * 0.7 + met * 0.25, "highpass", 7000, 2)
    dec = 0.09 if open_ else 0.018
    return x * np.exp(-t / dec) * 0.5


def ride(seed=6, length=0.9):
    n = ns(length)
    t = tv(n)
    r = rng(seed)
    met = sum(square_blep(np.full(n, f), r.random()) for f in (3020, 3770, 4580, 5450, 6910, 8030, 9500))
    x = butter(met * 0.3 + r.standard_normal(n) * 0.2, "highpass", 5500, 2)
    return x * (0.6 * np.exp(-t / 0.05) + 0.4 * np.exp(-t / 0.35)) * 0.35


def crash(seed=8, length=2.4):
    n = ns(length)
    t = tv(n)
    r = rng(seed)
    nz = r.standard_normal((2, n))
    met = sum(square_blep(np.full(n, f), r.random()) for f in (2610, 3410, 4430, 5690, 7330))
    x = butter(nz * 0.8 + met * 0.2, "highpass", 4000, 2)
    x = peq(x, 6500, 4, 0.8)
    return x * np.exp(-t / 0.7) * 0.4


# ---------------------------------------------------------------- basses
def tekk_bass(midi_note, length, cutoff=1400, seed=11):
    """Short, punchy, distorted offbeat bass (hardtekk)."""
    n = ns(length)
    t = tv(n)
    f0 = hz(midi_note)
    r = rng(seed)
    x = 0.55 * saw_blep(np.full(n, f0 * 1.003), r.random()) + 0.55 * saw_blep(np.full(n, f0 * 0.997), r.random()) \
        + 0.6 * square_blep(np.full(n, f0 / 2), r.random())
    fenv = cutoff * 0.35 + cutoff * np.exp(-t / 0.05)
    x = sweep_curve(x, fenv, "lowpass", q=1.4, block=64)
    amp = np.minimum(1, t / 0.003) * np.exp(-t / (length * 0.9)) * np.clip((length - t) / 0.008, 0, 1)
    x = np.tanh(x * amp * 3.2)
    x = butter(x, "highpass", 38, 2)
    sub = np.sin(2 * np.pi * f0 / 2 * t) * amp
    return 0.75 * x + 0.35 * sub


def reverse_bass(midi_note, length, seed=12):
    """Hardstyle reverse bass: kick-tail tone swelling into the next kick."""
    n = ns(length)
    t = tv(n)
    f0 = hz(midi_note)
    body = sine_f(np.full(n, f0)) + 0.4 * sine_f(np.full(n, f0 * 2))
    swell = (t / length) ** 1.8
    x = np.tanh(body * swell * 6)
    x = peq(x, 1400, 6, 0.8)
    x = np.tanh(x * 1.8)
    x = butter(x, "lowpass", 7000, 2)
    x *= np.clip((length - t) / 0.006, 0, 1) * np.clip(t / 0.003, 0, 1)
    return x * 0.75


def sub_bass(midi_note, length):
    n = ns(length)
    t = tv(n)
    x = np.sin(2 * np.pi * hz(midi_note) * t)
    return x * np.clip(t / 0.01, 0, 1) * np.clip((length - t) / 0.02, 0, 1)


# ---------------------------------------------------------------- leads / pads
def supersaw(midi_notes, length, voices=9, detune_cents=28, cutoff=7000, a=0.004, d=0.25, s=0.85, r=0.12,
             seed=21, width=0.9, glide_from=None, vib=0.0):
    """Supersaw; midi_notes: list of notes (chord). Returns stereo (2, n)."""
    n = ns(length + r)
    t = tv(n)
    rs = rng(seed)
    out = np.zeros((2, n))
    spreads = np.linspace(-1, 1, voices)
    for m in midi_notes:
        f = np.full(n, hz(m))
        if glide_from is not None:
            f = hz(m) + (hz(glide_from) - hz(m)) * np.exp(-t / 0.035)
        if vib > 0:
            f = f * 2 ** (vib / 1200 * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.25) / 0.3, 0, 1))
        for i, sp in enumerate(spreads):
            dc = sp * detune_cents * (0.6 + 0.4 * abs(sp))
            v = saw_blep(f * 2 ** (dc / 1200), rs.random())
            g = 1.0 if i == voices // 2 else 0.7
            out += pan2(v * g, sp * width)
    out /= (voices * 0.8 * np.sqrt(len(midi_notes)))
    env = env_adsr(n, a, d, s, r)
    out = butter(out * env, "lowpass", cutoff, 2)
    out = butter(out, "highpass", 150, 2)
    return out


def pad(midi_notes, length, cutoff0=600, cutoff1=4000, seed=31):
    x = supersaw(midi_notes, length, voices=7, detune_cents=18, cutoff=16000, a=0.4, d=0.5, s=0.9, r=0.8,
                 seed=seed, width=1.0)
    return sweep(x, cutoff0, cutoff1, "lowpass", q=0.8)


def pluck(midi_notes, length=0.3, seed=41):
    x = supersaw(midi_notes, length, voices=5, detune_cents=12, cutoff=16000, a=0.001, d=0.12, s=0.0, r=0.08,
                 seed=seed, width=0.7)
    n = x.shape[1]
    t = tv(n)
    return sweep_curve(x, 600 + 7000 * np.exp(-t / 0.06), "lowpass", q=1.0, block=64)


def screech(midi_note, length, seed=51):
    """Hardstyle screech: FM'ed, distorted, formant-swept saw."""
    n = ns(length)
    t = tv(n)
    f0 = hz(midi_note)
    lfo = np.sin(2 * np.pi * 6.0 * t)
    f = f0 * 2 ** ((0.4 * lfo + 12 * np.exp(-t / 0.05) * -0.2) / 12)
    mod = np.sin(2 * np.pi * np.cumsum(f * 2.01) / SR) * (3 + 2 * lfo)
    car = np.sin(2 * np.pi * np.cumsum(f) / SR + mod)
    x = np.tanh((car + 0.6 * saw_blep(f)) * 4)
    form = 900 + 1800 * (0.5 + 0.5 * np.sin(2 * np.pi * 3.0 * t))
    x = sweep_curve(x, form, "bandpass", q=3.0, block=64) * 3
    x = np.tanh(x * 2)
    amp = np.clip(t / 0.005, 0, 1) * np.clip((length - t) / 0.02, 0, 1)
    return to_st(x * amp * 0.5)


# ---------------------------------------------------------------- fx
def noise_riser(length, f0=300, f1=9000, seed=61):
    n = ns(length)
    r = rng(seed)
    x = r.standard_normal((2, n))
    x = sweep(x, f0, f1, "bandpass", q=1.6, block=256)
    x = x * (np.linspace(0, 1, n) ** 2.2) * 1.4
    return x


def uplifter(length, m0=54, m1=90, seed=62):
    n = ns(length)
    t = tv(n)
    f = hz(m0) * (hz(m1) / hz(m0)) ** (t / length) ** 1.5
    x = saw_blep(f) * 0.5 + saw_blep(f * 1.01, 0.3) * 0.5
    x = butter(x, "highpass", 300, 2)
    return to_st(x * (t / length) ** 2 * 0.3)


def impact(seed=63, length=3.0):
    n = ns(length)
    t = tv(n)
    r = rng(seed)
    boom = sine_f(30 + 70 * np.exp(-t / 0.15)) * np.exp(-t / 0.6)
    nz = r.standard_normal((2, n))
    nz = sweep(nz, 8000, 200, "lowpass", q=0.7) * np.exp(-t / 0.5)
    return to_st(np.tanh(boom * 2) * 0.8) + nz * 0.35


def downlifter(length=2.0, seed=64):
    n = ns(length)
    r = rng(seed)
    x = r.standard_normal((2, n))
    x = sweep(x, 9000, 250, "bandpass", q=1.4) * np.linspace(1, 0, n) ** 1.5
    return x * 1.2


# ---------------------------------------------------------------- spaces
_ir_cache = {}


def reverb_ir(length=2.2, decay=0.55, seed=71, pre=0.012, damp=6000):
    key = (length, decay, seed, pre, damp)
    if key in _ir_cache:
        return _ir_cache[key]
    n = ns(length)
    t = tv(n)
    r = rng(seed)
    ir = r.standard_normal((2, n)) * np.exp(-t / decay)
    ir = sweep(ir, damp, damp * 0.25, "lowpass", q=0.7)
    p = ns(pre)
    ir = np.concatenate([np.zeros((2, p)), ir], axis=1)
    ir /= np.sqrt((ir ** 2).sum(axis=1, keepdims=True))
    _ir_cache[key] = ir
    return ir


def reverb(x, wet=0.25, hp=250, **kw):
    x = to_st(x)
    ir = reverb_ir(**kw)
    src = butter(x, "highpass", hp, 2)
    w = np.stack([signal.fftconvolve(src[0], ir[0]), signal.fftconvolve(src[1], ir[1])])
    w = w[:, : x.shape[1] + ir.shape[1]]
    out = np.zeros((2, w.shape[1]))
    out[:, : x.shape[1]] += x
    out += w * wet
    return out


def pingpong(x, delay_s, fb=0.4, wet=0.3, taps=6, lp=5000):
    x = to_st(x)
    d = ns(delay_s)
    n = x.shape[1] + d * taps
    out = np.zeros((2, n))
    out[:, : x.shape[1]] += x
    mono = butter(x.mean(axis=0), "lowpass", lp, 1)
    mono = butter(mono, "highpass", 300, 1)
    for k in range(1, taps + 1):
        ch = (k - 1) % 2
        out[ch, k * d: k * d + x.shape[1]] += mono * wet * fb ** (k - 1)
    return out


# ---------------------------------------------------------------- dynamics
def sidechain_env(n, hit_samples, depth=0.8, attack=0.004, release=0.16, curve=2.0):
    g = np.ones(n)
    for h in hit_samples:
        if h >= n:
            continue
        m = min(n - h, ns(release * 3))
        tt = np.arange(m) / SR
        env = np.where(tt < attack, tt / attack, 1.0)
        rec = 1 - depth * (1 - np.clip(tt / release, 0, 1) ** (1 / curve)) * (tt >= attack) - depth * (tt < attack) * env
        g[h:h + m] = np.minimum(g[h:h + m], rec)
        # tiny pre-duck to avoid clicks
    return np.clip(g, 1 - depth, 1)


def comp(x, thresh_db=-18, ratio=4, attack=0.003, release=0.08, makeup_db=0):
    x = to_st(x)
    lvl = np.abs(x).max(axis=0)
    a = np.exp(-1 / (attack * SR))
    r = np.exp(-1 / (release * SR))
    # envelope follower (vectorized approximation via lfilter on attack, then max-hold release)
    env = signal.lfilter([1 - r], [1, -r], lvl)
    env = np.maximum(env, signal.lfilter([1 - a], [1, -a], lvl))
    db = 20 * np.log10(env + 1e-9)
    over = np.maximum(0, db - thresh_db)
    gr = -over * (1 - 1 / ratio) + makeup_db
    return x * 10 ** (gr / 20)


def limiter(x, ceiling_db=-1.0, look_ms=5.0, release_ms=80.0):
    """Look-ahead brickwall limiter (sample peak, 4x oversampled detection)."""
    x = to_st(x)
    c = 10 ** (ceiling_db / 20)
    up = signal.resample_poly(x, 4, 1, axis=1)
    pk = np.abs(up).max(axis=0).reshape(-1, 4).max(axis=1)[: x.shape[1]]
    pk = np.pad(pk, (0, x.shape[1] - pk.shape[0]), mode="edge")
    need = np.minimum(1.0, c / np.maximum(pk, 1e-9))
    L = ns(look_ms / 1000)
    # running min over look-ahead window
    from scipy.ndimage import minimum_filter1d
    g = minimum_filter1d(need, size=2 * L + 1, mode="nearest")
    # smooth: release one-pole on the gain going up, instant down (already min-filtered)
    rel = np.exp(-1 / (release_ms / 1000 * SR))
    gs = np.empty_like(g)
    cur = 1.0
    # vectorized-ish via loop in chunks is slow; use lfilter on (1-g) with max trick
    inv = 1 - g
    sm = signal.lfilter([1 - rel], [1, -rel], inv)
    inv2 = np.maximum(inv, sm)
    # smooth attack with a short hann window so gain changes are not stepwise
    w = np.hanning(2 * L + 1)
    w /= w.sum()
    inv3 = np.convolve(inv2, w, mode="same")
    inv3 = np.maximum(inv3, inv)  # never exceed
    gs = 1 - inv3
    y = x * gs
    # delay compensation is unnecessary since min-filter is centred (look-ahead +/- L)
    return np.clip(y, -c, c)


def clipper(x, ceiling_db=-0.3, knee=0.6):
    """Oversampled soft-knee clipper: linear below knee*ceiling, tanh into the ceiling above."""
    x = to_st(x)
    c = 10 ** (ceiling_db / 20)
    k = knee * c
    up = signal.resample_poly(x, 4, 1, axis=1)
    a = np.abs(up)
    over = a > k
    y = up.copy()
    y[over] = np.sign(up[over]) * (k + (c - k) * np.tanh((a[over] - k) / (c - k)))
    return signal.resample_poly(y, 1, 4, axis=1)[:, : x.shape[1]]


def clip_rel(x, shave_db, knee=0.6):
    """Bus clipper: ceiling set shave_db below the bus's own peak."""
    pk = np.abs(x).max()
    if pk <= 0:
        return x
    return clipper(x, 20 * np.log10(pk) - shave_db, knee)


def lufs(x):
    import pyloudnorm as pyln
    meter = pyln.Meter(SR)
    return meter.integrated_loudness(to_st(x).T)
