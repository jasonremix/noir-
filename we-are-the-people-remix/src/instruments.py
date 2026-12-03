"""Drums, kicks, leads and fx for the uptempo remix (all synthesized except the kick samples)."""
import numpy as np
from dsp import *  # noqa


# ---------------------------------------------------------------- kicks
def tune_kick(y, f_src, f_dst):
    """Tune a kick by varispeed (how kicks are classically tuned: pitch + length move together)."""
    return resample(y, f_dst / f_src)


def gate_kick(y, length, fade_out=0.012, fade_in=0.0005):
    """Cut a kick to a fixed length (one beat) so its tail never smears into the next kick."""
    out = fit(y, int(length * SR))
    return fade(out, fade_in, fade_out, 'cos')


def kick_from_loop(loop, bpm_loop, which=0):
    """Take hit #which out of a kick loop that has a kick on every beat."""
    L = 60 / bpm_loop
    a = int(which * L * SR)
    return loop[a:a + int(L * SR)].copy()


def tame_whistle(kick, cut_db=8.0, q=3.0, fmin=400, fmax=6000):
    """Find the strongest tonal whistle/peep of a kick in the voice band and notch it down,
    so it neither clashes with the key nor masks the singer."""
    m = kick[:int(0.3 * SR)].mean(axis=1)
    X = np.abs(np.fft.rfft(m * np.hanning(len(m)), n=1 << 16))
    fr = np.fft.rfftfreq(1 << 16, 1 / SR)
    band = (fr > fmin) & (fr < fmax)
    f = fr[band][X[band].argmax()]
    out = peq(kick, f, -cut_db, q)
    return peq(out, f * 2, -cut_db / 2, q)


def clean_low(kick, f_cut=120, keep_click=True):
    """Mono-ize the sub so the low end stays tight on a festival PA."""
    lo = lp(kick, f_cut, 4)
    hi = kick - lo
    mono_lo = lo.mean(axis=1, keepdims=True).repeat(2, axis=1)
    return mono_lo + hi


# ---------------------------------------------------------------- percussion
def clap(seed=3, decay=0.16, tone=1400):
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    nz = noise(n, seed=seed)
    env = np.zeros(n)
    for k, off in enumerate([0, 0.009, 0.018, 0.027]):
        i = int(off * SR)
        env[i:] = np.maximum(env[i:], np.exp(-(t[:n - i]) / (0.0045 if k < 3 else decay)) * (0.8 if k < 3 else 1))
    c = bp(nz, tone * 0.6, tone * 2.6, 2) * env[:, None]
    c = peq(c, tone, 4, 1.2)
    return c / np.abs(c).max()


def snare(seed=5, decay=0.12, pitch=210):
    n = int(0.35 * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * pitch * t * (1 + 0.6 * np.exp(-t / 0.01))) * np.exp(-t / 0.05)
    nz = hp(noise(n, seed=seed), 1800, 2) * np.exp(-t / decay)[:, None]
    s = pan(body * 0.8, 0) + nz * 0.9
    return s / np.abs(s).max()


def hat(seed=9, decay=0.035, open_=False):
    n = int((0.4 if open_ else 0.12) * SR)
    t = np.arange(n) / SR
    # metallic: square partials + noise
    fr = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0]
    m = sum(np.sign(np.sin(2 * np.pi * f * 8.1 * t)) for f in fr) / len(fr)
    x = 0.5 * m + noise(n, seed=seed)[:, 0]
    x = hp(x[:, None].repeat(2, axis=1), 7500, 4)
    x *= np.exp(-t / (0.18 if open_ else decay))[:, None]
    return x / np.abs(x).max()


def crash(seed=11, length=2.8):
    n = int(length * SR)
    t = np.arange(n) / SR
    x = hp(noise(n, seed=seed), 4500, 2) * np.exp(-t / 0.7)[:, None]
    x += hp(noise(n, seed=seed + 1), 9000, 2) * np.exp(-t / 1.4)[:, None] * 0.5
    return width(x / np.abs(x).max(), 1.3)


def impact(length=3.0, f0=62, f1=28):
    """Sub drop + noise thump for drop downbeats."""
    n = int(length * SR)
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / 0.35)
    sub = sine(f, n) * np.exp(-t / 1.1)
    thump = lp(noise(n, seed=21), 900, 2)[:, 0] * np.exp(-t / 0.08) * 0.6
    x = sub + thump
    return pan(x / np.abs(x).max(), 0)


def riser(length, f0=300, f1=9000, seed=13):
    """White-noise riser with an upward band-pass sweep and a pitch-rising saw layer."""
    n = int(length * SR)
    x = noise(n, seed=seed)
    x = sweep_hp(x, f0 * 0.5, f1 * 0.6, 2)
    x = sweep_lp(x, f0 * 2, min(f1 * 1.6, 19000), 2)
    ramp = np.linspace(0, 1, n) ** 2.2
    x *= ramp[:, None]
    # pitched layer
    f = np.geomspace(110, 880, n)
    s = supersaw(f, n, detune=0.4, seed=seed) * (ramp ** 1.5)[:, None] * 0.25
    s = hp(s, 300)
    x = x + s
    return x / (np.abs(x).max() + 1e-9)


def downlifter(length=4.0, seed=17):
    n = int(length * SR)
    x = noise(n, seed=seed)
    x = sweep_lp(x, 12000, 200, 2)
    x *= (np.linspace(1, 0, n) ** 1.5)[:, None]
    return x / np.abs(x).max()


def snare_roll(length, bpm, start_div=4, end_div=32, seed=5):
    """Classic build-up roll: 1/4 -> 1/32 notes, crescendo, slight pitch rise."""
    n = int(length * SR)
    out = np.zeros((n, 2))
    beat = 60 / bpm
    t = 0.0
    while t < length:
        frac = t / length
        div = start_div * (end_div / start_div) ** (np.floor(frac * 4) / 3) if frac < 1 else end_div
        div = [4, 8, 16, 32][min(3, int(frac * 4))] if start_div == 4 else div
        pitch = 190 * (1 + 0.6 * frac ** 2)
        s = snare(seed=seed, decay=0.06 + 0.04 * (1 - frac), pitch=pitch) * (0.25 + 0.75 * frac ** 1.5)
        i = int(t * SR)
        k = min(len(s), n - i)
        out[i:i + k] += s[:k]
        t += beat * 4 / div
    return out


def reverse_bass_hit(f, length):
    """2010 hardstyle reverse bass: a distorted, reversed bass tail on the off-beat."""
    n = int(length * SR)
    t = np.arange(n) / SR
    x = saw(f, n) * 0.6 + sine(f, n)
    x = np.tanh(x * 3)
    x = lp(x[:, None].repeat(2, axis=1), 900, 2)
    env = (np.linspace(0, 1, n) ** 2.5)
    x *= env[:, None]
    x[-int(0.004 * SR):] *= np.linspace(1, 0, int(0.004 * SR))[:, None]
    return clean_low(x / np.abs(x).max(), 150)


# ---------------------------------------------------------------- melodic synths
def render_notes(notes, total_len, voice='supersaw', **kw):
    """notes: list of (start_s, dur_s, midi, vel). Returns stereo buffer."""
    out = np.zeros((int(total_len * SR) + SR, 2))
    for (st, du, mi, ve) in notes:
        x = note(voice, mi, du, ve, **kw)
        i = int(st * SR)
        k = min(len(x), len(out) - i)
        if k > 0:
            out[i:i + k] += x[:k]
    return out[:int(total_len * SR)]


def note(voice, midi, dur, vel=1.0, rel=0.12, glide_from=None, **kw):
    n = int((dur + rel) * SR)
    gate = int(dur * SR)
    f = mtof(midi)
    if voice == 'supersaw':          # 2010 euphoric lead / pad
        x = supersaw(f, n, detune=kw.get('detune', 0.25), seed=int(midi * 7) % 97)
        x += pan(saw(f / 2, n), 0) * 0.25          # sub-octave body
        env = adsr(n, 0.004, 0.25, 0.75, rel, gate)
        x = lp(x, kw.get('cutoff', 7500), 2)
    elif voice == 'pad':
        x = supersaw(f, n, detune=0.35, seed=int(midi * 3) % 89)
        env = adsr(n, 0.35, 0.5, 0.85, max(rel, 0.6), gate)
        x = lp(x, kw.get('cutoff', 3500), 2)
    elif voice == 'pluck':
        x = supersaw(f, n, detune=0.15, seed=int(midi) % 31)
        env = adsr(n, 0.002, 0.18, 0.0, 0.05, gate)
        x = lp(x, kw.get('cutoff', 5000), 2) * np.exp(-np.arange(n) / SR / 0.25)[:, None]
    elif voice == 'hoover':          # darker uptempo lead
        f_arr = f * (1 + 0.012 * np.sin(2 * np.pi * 5.5 * np.arange(n) / SR))
        x = supersaw(f_arr, n, detune=0.5, seed=5) + pan(saw(f_arr * 0.5, n), 0) * 0.5
        x = np.tanh(x * 2.5)
        env = adsr(n, 0.01, 0.2, 0.9, rel, gate)
        x = lp(x, kw.get('cutoff', 4500), 2)
    elif voice == 'sub':
        x = pan(sine(f, n), 0)
        env = adsr(n, 0.01, 0.1, 1.0, 0.05, gate)
    else:
        raise ValueError(voice)
    return x * env[:, None] * vel
