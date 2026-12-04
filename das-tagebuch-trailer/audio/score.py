#!/usr/bin/env python3
"""DAS TAGEBUCH – original score, sound design and temp whisper, synthesized in code.

Everything audible is generated here from oscillators, filtered noise and physical-ish models
(additive piano, bowed-string ensemble, braams, taiko, stick-slip creaks, door slam, paper, pen,
fluorescent buzz, heartbeat). No samples, no library music, no third-party recordings.
The only external input is a Piper text-to-speech voice (de_DE-kerstin-low, dataset CC0), used
only for the TEMP whisper and the unintelligible whisper murmurs. It is converted into a breath
whisper (LPC analysis, noise excitation), so no voiced TTS is ever heard. Before release a real
recording replaces it: put it at audio/vo/whisper.wav and this script uses that instead.

Run from das-tagebuch-trailer/:   python3 audio/score.py [--voice /path/de_DE-kerstin-low.onnx]
Writes  audio/stems/{music,sfx,vo}.wav   premaster stems (float32, 48 kHz stereo)
        audio/mix.wav                    90 s main trailer, mastered to -14 LUFS / -1 dBTP (24-bit)
        audio/mix_teaser30.wav, audio/mix_cut15.wav   cutdowns from the same stems
        audio/vo/whisper_words.json      word onsets of the whisper (s5.js shows the words on them)
        audio/score_report.json          loudness, true peak, cue list, hit coverage
The timeline is the HITS list in film.js (seconds, main edit); this script checks every hit is voiced.
"""
import argparse, json, os, re, subprocess, sys, tempfile
import numpy as np
from scipy import signal
from scipy.io import wavfile
from scipy.linalg import solve_toeplitz
from scipy.interpolate import CubicSpline
from scipy.ndimage import maximum_filter1d

SR = 48000
DUR = 90.0
N = int(DUR * SR)
AUDIO = os.path.dirname(os.path.abspath(__file__))
FILM = os.path.dirname(AUDIO)

CUES = []          # (t, track, name) – every placed sound, for the report and the hit check


# ============================================================ basics
def R(seed):
    return np.random.default_rng(int(seed) & 0x7FFFFFFF)


def secs(s):
    return int(round(s * SR))


def tv(n):
    return np.arange(n, dtype=np.float64) / SR


NOTE = {'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6,
        'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


def m(name):
    g = re.match(r'([A-G][#b]?)(-?\d)$', name)
    return NOTE[g.group(1)] + 12 * (int(g.group(2)) + 1)


def hz(x):
    if isinstance(x, str):
        x = m(x)
    return 440.0 * 2 ** ((x - 69) / 12)


def sos(kind, f, order=2):
    if kind == 'bandpass':
        return signal.butter(order, [max(15, f[0]), min(SR * 0.45, f[1])], 'bandpass', fs=SR, output='sos')
    return signal.butter(order, min(max(f, 10), SR * 0.45), kind, fs=SR, output='sos')


def lp(x, f, order=2):
    return signal.sosfilt(sos('lowpass', f, order), x, axis=-1)


def hp(x, f, order=2):
    return signal.sosfilt(sos('highpass', f, order), x, axis=-1)


def bp(x, lo, hi, order=2):
    return signal.sosfilt(sos('bandpass', (lo, hi), order), x, axis=-1)


def peq(x, f0, gain_db, q=1.0):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f0 / SR; al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=-1)


def tv_filter(x, fc, kind='bandpass', q=2.0, block=256):
    """Time-varying filter: coefficients updated every block, state carried over."""
    y = np.zeros_like(x); zi = None
    for i in range(0, len(x), block):
        f = float(np.clip(fc[min(i, len(fc) - 1)], 25, SR * 0.44))
        if kind == 'bandpass':
            bw = f / q
            s = sos('bandpass', (max(20, f - bw / 2), min(SR * 0.45, f + bw / 2)), 1)
        else:
            s = sos(kind, f, 2)
        if zi is None:
            zi = np.zeros((s.shape[0], 2))
        y[i:i + block], zi = signal.sosfilt(s, x[i:i + block], zi=zi)
    return y


def white(n, seed):
    return R(seed).standard_normal(n)


def pink(n, seed):
    X = np.fft.rfft(white(n, seed)); f = np.fft.rfftfreq(n, 1 / SR); f[0] = f[1]
    x = np.fft.irfft(X / np.sqrt(f), n)
    return x / (np.std(x) + 1e-12)


def brown(n, seed):
    x = hp(np.cumsum(white(n, seed)), 15)
    return x / (np.std(x) + 1e-12)


def slow(n, rate, seed, lo=0.0, hi=1.0):
    """Smooth random curve (rate ~ changes per second) mapped to [lo, hi]."""
    k = max(4, int(n / SR * rate) + 4)
    pts = R(seed).random(k)
    x = CubicSpline(np.arange(k), pts)(np.linspace(0, k - 3, n))
    x = (x - x.min()) / (np.ptp(x) + 1e-12)
    return lo + (hi - lo) * x


def norm(x, peak=1.0):
    return x * (peak / (np.max(np.abs(x)) + 1e-12))


def fade(x, fi=0.0, fo=0.0):
    x = np.array(x, dtype=np.float64, copy=True); n = x.shape[-1]
    a, b = secs(fi), secs(fo)
    if a > 0:
        x[..., :a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    if b > 0:
        b = min(b, n); x[..., n - b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2
    return x


def env_ar(n, a, r_tau):
    t = tv(n)
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / r_tau)


def pan2(x, pan=0.0):
    a = (pan + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)]) * np.sqrt(2)


def db(g):
    return 10 ** (g / 20)


# ============================================================ the seeded hash the picture uses (lib/motion.js)
def _i32(v):
    v &= 0xFFFFFFFF
    return v - (1 << 32) if v & 0x80000000 else v


def _imul(a, b):
    return _i32((a & 0xFFFFFFFF) * (b & 0xFFFFFFFF))


def hash01(i, seed=1):
    a = _i32(i * 374761393 + seed * 668265263)
    a = _i32(a + 0x6D2B79F5)
    t = _imul(a ^ ((a & 0xFFFFFFFF) >> 15), 1 | a)
    t = _i32(t + _imul(t ^ ((t & 0xFFFFFFFF) >> 7), 61 | t)) ^ t
    return (((t ^ ((t & 0xFFFFFFFF) >> 14)) & 0xFFFFFFFF)) / 4294967296


# ============================================================ tracks
class Track:
    def __init__(self, name):
        self.name = name
        self.b = np.zeros((2, N))

    def add(self, sig, t, gain_db=0.0, pan=0.0, name=None):
        sig = np.asarray(sig, dtype=np.float64)
        st = pan2(sig, pan) if sig.ndim == 1 else sig
        i0 = secs(t)
        if i0 < 0:
            st = st[:, -i0:]; i0 = 0
        n = min(st.shape[1], N - i0)
        if n > 0:
            self.b[:, i0:i0 + n] += st[:, :n] * db(gain_db)
        if name:
            CUES.append((round(t, 3), self.name, name))

    def gate(self, t0, t1, curve):
        a, b = secs(t0), secs(t1)
        self.b[:, a:b] *= curve(tv(b - a))

    def cut(self, t0, t1, ramp=0.004):
        """Hard stop: silence from t0 to t1 with a few-ms ramp (no click)."""
        a, b, r = secs(t0), secs(t1), secs(ramp)
        CUES.append((round(t0, 3), self.name, 'stop'))
        self.b[:, a:b] = 0
        self.b[:, a - r:a] *= np.linspace(1, 0, r)
        self.b[:, b:b + r] *= np.linspace(0, 1, r)


def make_ir(rt60=2.6, pre=0.018, seed=1, damp=0.55, er=True):
    n = secs(rt60 * 1.25); t = tv(n)
    chans = []
    for c in range(2):
        w = white(n, seed * 10 + c)
        e = lambda rt: np.exp(-6.9 * t / rt)
        ir = lp(w, 450) * e(rt60 * 1.2) + bp(w, 450, 3500) * e(rt60) + hp(w, 3500) * e(rt60 * (1 - damp) + 0.08)
        ir *= np.minimum(1, t / 0.012)
        if er:   # a few early reflections
            rs = R(seed * 7 + c)
            for k in range(7):
                d = secs(0.006 + rs.random() * 0.05)
                ir[d] += (rs.random() * 0.8 + 0.4) * (0.7 ** k) * 6
        chans.append(np.concatenate([np.zeros(secs(pre)), ir]))
    ir = np.stack(chans)
    return ir / np.sqrt((ir ** 2).sum(axis=1, keepdims=True))


# Hard stops: nothing rings across them, not even the reverb.
MUSIC_STOPS = [(19.98, 20.0), (32.9, 34.2), (48.85, 49.0), (63.4, 64.6)]
SFX_STOPS = [(32.9, 32.9), (48.85, 49.0), (63.4, 64.6)]


def wet_segmented(dry, ir, stops):
    out = np.zeros_like(dry)
    starts = [0.0] + [b for a, b in stops]
    ends = [a for a, b in stops] + [DUR]
    for s0, e0 in zip(starts, ends):
        a, b = secs(s0), secs(e0)
        if b > a:
            out[:, a:b] = convolve(dry[:, a:b], ir)
            r = min(secs(0.004), b - a)
            if e0 < DUR:
                out[:, b - r:b] *= np.linspace(1, 0, r)
    return out


def convolve(st, ir):
    return np.stack([signal.fftconvolve(st[c], ir[c])[:st.shape[1]] for c in range(2)])


# ============================================================ instruments
def piano(note, vel=0.7, dur=None, bright=0.5, seed=0):
    """Additive piano: stiff-string partials, double-decay, beating unisons, hammer noise."""
    f0 = hz(note)
    tau = float(np.clip(3.4 * (73.4 / f0) ** 0.62, 0.32, 4.5))
    dur = dur or min(tau * 6.5, 16)
    n = secs(dur); t = tv(n)
    rs = R(seed + int(f0 * 10))
    B = 0.00011 if f0 < 200 else 0.00028
    out = np.zeros(n)
    for k in range(1, int(min(56, 15000 / f0)) + 1):
        fk = k * f0 * np.sqrt(1 + B * k * k)
        if fk > 15500:
            break
        a = (1.0 / k ** (1.25 - 0.55 * bright)) * (0.2 + abs(np.sin(np.pi * k / 7.4))) * vel ** (0.03 * k)
        tk = tau / (1 + (fk / 1700.0) ** 1.15)
        e = 0.55 * np.exp(-t / (tk * 0.16)) + 0.45 * np.exp(-t / tk)
        d = 1 + (rs.random() - 0.5) * 0.0014
        ph = rs.random() * 6.283
        out += a * e * (np.cos(2 * np.pi * fk * t + ph) + 0.8 * np.cos(2 * np.pi * fk * d * t + ph * 1.7))
    out += lp(white(n, seed + 3), min(7000, f0 * 14)) * np.exp(-t / 0.004) * 0.12
    out *= np.minimum(1, t / 0.0012)
    out = fade(out, 0, min(1.5, dur * 0.25))
    return norm(out, vel)


def saw_blep(freq, n, seed):
    dt = freq / SR
    ph = (np.cumsum(dt) + R(seed).random()) % 1.0
    y = 2 * ph - 1
    m1 = ph < dt; x = ph[m1] / dt[m1]; y[m1] -= x + x - x * x - 1
    m2 = ph > 1 - dt; x = (ph[m2] - 1) / dt[m2]; y[m2] -= x * x + x + x + 1
    return y


def strings(notes, dur, att=0.8, rel=1.2, cutoff=2600, voices=5, vib=0.0045, trem=0.0, trem_rate=12.0,
            seed=0, width=0.85, swell=None):
    """Bowed ensemble: detuned band-limited saws with delayed vibrato, body EQ, slow bow envelope."""
    n = secs(dur); t = tv(n)
    L = np.zeros(n); Rr = np.zeros(n)
    rs = R(seed + 11)
    wob = slow(n, 0.7, seed + 5, -1, 1)
    for note in notes:
        f = hz(note)
        for v in range(voices):
            det = 1 + (rs.random() - 0.5) * 0.009
            vr = 4.5 + rs.random() * 1.3; vp = rs.random() * 6.283
            fi = f * det * (1 + vib * np.minimum(1, t / 0.8) * np.sin(2 * np.pi * vr * t + vp) + 0.0012 * wob)
            y = saw_blep(fi, n, seed * 131 + v * 17 + int(f))
            p = ((v / max(1, voices - 1)) - 0.5) * 2 * width
            a = (p + 1) * np.pi / 4
            L += y * np.cos(a); Rr += y * np.sin(a)
    st = np.stack([L, Rr]) / np.sqrt(len(notes) * voices)
    st = hp(lp(st, cutoff, 2), 45)
    st = peq(st, 420, 2.5, 0.8); st = peq(st, 3000, -3.0, 1.0)
    e = np.minimum(1, (t / att)) ** 2 if att > 0 else np.ones(n)
    e = e * np.clip((dur - t) / rel, 0, 1) ** 1.5
    if swell is not None:
        e = e * swell(t / dur)
    if trem:
        e = e * (1 - trem * (0.5 + 0.5 * np.sin(2 * np.pi * trem_rate * t)))
    return st * e


def spiccato(note, vel=1.0, seed=0, length=0.13):
    n = secs(length + 0.25); t = tv(n)
    f = hz(note); y = np.zeros(n)
    for v in range(3):
        y += saw_blep(np.full(n, f * (1 + (v - 1) * 0.004)), n, seed + v)
    y = lp(y, 1900 + 1500 * vel)
    e = np.minimum(1, t / 0.004) * np.exp(-t / (length * 0.55))
    return y * e * vel / 3


def braam(notes, dur=2.6, seed=0, drive=2.4, open_tau=0.38):
    n = secs(dur); t = tv(n)
    chans = []
    for c in range(2):
        raw = np.zeros(n); rs = R(seed * 3 + c)
        for note in notes:
            f = hz(note)
            for v in range(4):
                raw += saw_blep(np.full(n, f * (1 + (rs.random() - 0.5) * 0.012)), n, seed * 97 + c * 13 + v + int(f))
        raw /= len(notes) * 2
        bright = lp(raw, 2600, 2) * np.exp(-t / open_tau)
        dark = lp(raw, 360, 2) * np.exp(-t / (dur * 0.6))
        x = np.tanh(drive * (0.9 * bright + dark))
        chans.append(x)
    st = np.stack(chans)
    f_sub = min(hz(x) for x in notes)
    sub = np.sin(2 * np.pi * f_sub * t) * np.exp(-t / (dur * 0.5)) * 0.6
    st = st + sub
    st *= np.minimum(1, t / 0.006)
    return fade(st, 0, 0.25)


def drum(f=62, dur=1.4, decay=0.45, skin=0.45, seed=0, bend=1.6):
    n = secs(dur); t = tv(n)
    fi = f * (1 + bend * np.exp(-t / 0.018))
    ph = 2 * np.pi * np.cumsum(fi) / SR
    body = np.sin(ph) * np.exp(-t / decay) + 0.28 * np.sin(1.59 * ph) * np.exp(-t / (decay * 0.35))
    nz = bp(white(n, seed), 120, 2400) * np.exp(-t / 0.022) * skin
    return norm(body + nz)


def impact(dur=6.0, seed=0, crack=1.0, metal=1.0, sub_f=(72, 24), attack=0.0015):
    n = secs(dur); t = tv(n)
    f = sub_f[1] + (sub_f[0] - sub_f[1]) * np.exp(-t / 0.55)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 1.7)
    boom = drum(46, dur, decay=1.1, skin=0.6, seed=seed + 1)
    cr = hp(white(n, seed + 2), 250) * np.exp(-t / 0.05) * crack
    cr = lp(cr, 7000)
    mt = np.zeros(n)
    for k, r in enumerate([1, 2.32, 3.67, 5.11, 6.93, 8.24]):
        mt += np.sin(2 * np.pi * 173 * r * t + k) * np.exp(-t / (1.6 / (1 + k * 0.6))) / (1 + k * 0.5)
    x = np.tanh(1.6 * (1.0 * sub + 0.8 * boom + 0.5 * cr + 0.12 * metal * mt))
    x *= np.minimum(1, t / attack) ** 2   # a few ms of attack: out of silence, a sharper edge makes AAC overshoot
    return norm(x)


def rev_swell(dur=1.5, seed=0, lo=2200):
    """A cymbal that plays backwards: rises to its hit at the very end."""
    n = secs(dur); t = tv(n)
    nz = hp(white(n, seed), lo)
    rs = R(seed + 1); mt = np.zeros(n)
    for _ in range(9):
        fc = 2500 + rs.random() * 9000
        mt += bp(white(n, seed + 7 + _), fc * 0.97, fc * 1.03)
    c = (nz * 0.6 + mt * 2.0) * np.exp(-t / (dur * 0.33))
    c = c[::-1]
    return norm(np.stack([c, np.roll(c, 37)]))


def riser(dur, seed=0, f0=300, f1=6000, tone=True):
    n = secs(dur); t = tv(n); p = t / dur
    fc = f0 * (f1 / f0) ** p
    nz = tv_filter(white(n, seed), fc, 'bandpass', q=1.6)
    y = nz
    if tone:
        y = y + 0.35 * lp(saw_blep(110 * 2 ** (2.2 * p), n, seed + 3), 3000)
    return norm(y * p ** 2.2)


def wind(dur, seed=0):
    n = secs(dur)
    chans = []
    for c in range(2):
        base = pink(n, seed + c)
        g1 = slow(n, 0.35, seed + 10 + c, 0.25, 1.0); g2 = slow(n, 0.5, seed + 20 + c, 0.1, 1.0)
        whistle_f = slow(n, 0.4, seed + 30 + c, 380, 1100)
        y = bp(base, 120, 520) * g1 + 0.55 * bp(base, 500, 1500) * g2
        y += 0.22 * tv_filter(white(n, seed + 40 + c), whistle_f, 'bandpass', q=9) * g2 ** 2 * 3
        chans.append(y)
    return norm(np.stack(chans))


def room_tone(n, seed=0):
    return np.stack([lp(pink(n, seed), 350), lp(pink(n, seed + 1), 350)])


def creak(dur, r0, r1, seed=0, body=(180, 410, 770, 1350, 2400), jitter=0.35, shape=None, noise=0.25):
    """Stick-slip friction: an irregular pulse train exciting a few wooden body modes."""
    n = secs(dur); rs = R(seed)
    imp = np.zeros(n); t = 0.0
    while t < dur:
        p = t / dur
        rate = r0 * (r1 / r0) ** p * (1 + jitter * (rs.random() - 0.5))
        a = (0.5 + 0.5 * rs.random()) * (shape(p) if shape else 1.0)
        imp[min(n - 1, secs(t))] += a
        t += 1 / max(rate, 5)
    ti = tv(secs(0.08)); ir = np.zeros_like(ti)
    for k, f in enumerate(body):
        ir += np.sin(2 * np.pi * f * (1 + 0.02 * rs.random()) * ti) * np.exp(-ti / (0.035 / (1 + 0.3 * k))) / (1 + 0.4 * k)
    y = signal.fftconvolve(imp, ir)[:n]
    env = lp(np.abs(imp) > 0, 30) if noise else 0
    y += noise * bp(white(n, seed + 1), 700, 3500) * np.clip(env * 40, 0, 1) * 0.3
    return norm(fade(y, 0.01, 0.05))


def slam(seed=0):
    n = secs(2.5); t = tv(n)
    thump = drum(52, 2.5, decay=0.2, skin=0.2, seed=seed, bend=0.8)
    crack = bp(white(n, seed + 1), 160, 4500) * np.exp(-t / 0.018)
    latch = np.zeros(n); lt = secs(0.012)
    latch[lt:] = (np.sin(2 * np.pi * 2650 * t[:-lt]) + 0.6 * np.sin(2 * np.pi * 4100 * t[:-lt])) * np.exp(-t[:-lt] / 0.02)
    rattle = np.zeros(n); r = creak(0.25, 90, 40, seed + 5, body=(320, 700, 1500), noise=0)
    rattle[secs(0.03):secs(0.03) + len(r)] = r * 0.3
    return norm(np.tanh(2.0 * (thump + 0.7 * crack + 0.25 * latch + rattle)))


def page_turn(dur=0.7, seed=0):
    n = secs(dur); t = tv(n); p = t / dur
    sw = tv_filter(white(n, seed), 1300 + 4200 * p, 'bandpass', q=0.9) * np.sin(np.pi * p) ** 1.6
    imp = (R(seed + 1).random(n) < 90 / SR) * R(seed + 2).random(n)
    ti = tv(secs(0.01))
    cr = signal.fftconvolve(imp, np.sin(2 * np.pi * 4200 * ti) * np.exp(-ti / 0.0015))[:n]
    cr *= np.sin(np.pi * p)
    return norm(sw + 0.6 * cr)


def pen(dur, seed=0, rate=6.5, circle=False):
    n = secs(dur); t = tv(n)
    nz = bp(white(n, seed), 2300, 7500)
    if circle:
        e = 0.55 + 0.45 * np.sin(2 * np.pi * 1.25 * t) ** 2
    else:
        e = (0.5 + 0.5 * np.sin(2 * np.pi * rate * t + 0.9 * np.sin(2 * np.pi * 1.3 * t))) ** 2
        gaps = slow(n, 3.0, seed + 4) > 0.22
        e = e * lp(gaps.astype(float), 25)
    grain = 1 + 0.7 * bp(white(n, seed + 5), 25, 180) / 1.0
    return norm(fade(nz * e * np.clip(grain, 0, 3), 0.02, 0.06))


def tube_buzz(t0, t1, seed=0, sd=13, strength=1.0):
    """Fluorescent hum (100 Hz family) gated by the same flicker table the corridor plate uses."""
    n = secs(t1 - t0); t = tv(n)
    hum = sum(np.sin(2 * np.pi * 100 * k * t + k) / k ** 0.75 for k in range(1, 18))
    hum = bp(hum, 90, 4000) + 0.15 * bp(white(n, seed), 2000, 6000)
    abs_t = t0 + t
    f = np.floor(abs_t * 24).astype(int)
    vals = {}
    def lit(fr):
        k = fr // 2
        if k not in vals:
            r = hash01(int(k), sd); vals[k] = 0.0 if r < 0.45 * strength else 0.4 if r < 0.6 else 1.0
        return vals[k]
    g = np.array([lit(x) for x in f])
    gs = lp(g, 300)
    clicks = np.abs(np.diff(np.concatenate([[g[0]], g]))) > 0.3
    ti = tv(secs(0.006))
    ck = signal.fftconvolve(clicks.astype(float), np.sin(2 * np.pi * 3100 * ti) * np.exp(-ti / 0.0012))[:n]
    return norm(hum * gs + 0.5 * ck)


def switch_click(seed=0):
    n = secs(0.12); t = tv(n)
    y = (np.sin(2 * np.pi * 3200 * t) * np.exp(-t / 0.005) + 0.7 * np.sin(2 * np.pi * 1150 * t) * np.exp(-t / 0.011)
         + 0.8 * np.sin(2 * np.pi * 170 * t) * np.exp(-t / 0.02) + hp(white(n, seed), 2000) * np.exp(-t / 0.002))
    return norm(y)


def blip(seed=0, f=660):
    n = secs(0.45); t = tv(n)
    a = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.08)
    b = np.zeros(n); o = secs(0.085)
    b[o:] = np.sin(2 * np.pi * f * 1.5 * t[:-o]) * np.exp(-t[:-o] / 0.11)
    return norm(lp(a + 0.8 * b, 2600))


def vibrate(dur=0.5, seed=0):
    n = secs(dur); t = tv(n)
    y = np.sign(np.sin(2 * np.pi * 165 * t)) * 0.5 + np.sin(2 * np.pi * 330 * t)
    y = lp(y, 900) + 0.2 * bp(white(n, seed), 300, 1500)
    return norm(fade(y, 0.02, 0.05))


def heartbeat(vel=1.0, seed=0):
    n = secs(0.7); t = tv(n)
    def thump(a, f0):
        return np.sin(2 * np.pi * np.cumsum(f0 + 38 * np.exp(-t / 0.018)) / SR) * np.exp(-t / 0.075) * a
    y = thump(1.0, 46)
    o = secs(0.24); d = thump(0.72, 52)
    y[o:] += d[:-o]
    y += lp(white(n, seed), 120) * np.exp(-t / 0.04) * 0.6
    return norm(lp(y, 190)) * vel


def glitch_sfx(dur=0.17, seed=0):
    n = secs(dur); rs = R(seed); y = np.zeros(n); i = 0
    while i < n:
        L = secs(0.008 + rs.random() * 0.02); seg = tv(L)
        k = rs.random()
        if k < 0.35:
            s = np.sign(np.sin(2 * np.pi * (200 + rs.random() * 2800) * seg))
        elif k < 0.7:
            s = white(L, seed + i)
        else:
            s = np.zeros(L)
        y[i:i + L] = s[:max(0, min(L, n - i))]
        i += L
    y = np.round(y * 6) / 6
    y = np.repeat(y[::4], 4)[:n]
    return norm(hp(y, 150))


def shimmer(dur=2.5, seed=0, notes=('D6', 'A6', 'D7', 'F6'), sweep=True):
    n = secs(dur); t = tv(n); p = t / dur
    y = np.zeros(n); rs = R(seed)
    for k, nt in enumerate(notes):
        f = hz(nt)
        y += np.sin(2 * np.pi * f * t + rs.random() * 6) * (0.5 + 0.5 * np.sin(2 * np.pi * (0.7 + k * 0.31) * t)) / (1 + k * 0.4)
    nz = tv_filter(white(n, seed + 3), 4000 + 6000 * p, 'bandpass', q=2) * 0.6
    e = np.sin(np.pi * p) ** 1.3
    x = (y * 0.5 + nz) * e
    pans = np.linspace(-0.7, 0.7, n) if sweep else np.zeros(n)
    a = (pans + 1) * np.pi / 4
    return norm(np.stack([x * np.cos(a), x * np.sin(a)]))


def tick(seed=0):
    n = secs(0.3); t = tv(n)
    y = (np.sin(2 * np.pi * 2400 * t) * np.exp(-t / 0.007) + 0.5 * np.sin(2 * np.pi * 5100 * t) * np.exp(-t / 0.004)
         + 0.6 * np.sin(2 * np.pi * 95 * t) * np.exp(-t / 0.04))
    return norm(y)


def music_box(note, seed=0, dur=3.0):
    n = secs(dur); t = tv(n); f = hz(note)
    y = np.zeros(n)
    for k, (r, d) in enumerate([(1, 1.4), (3.01, 0.5), (5.42, 0.22), (8.9, 0.09)]):
        y += np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) / (1 + k)
        y += 0.7 * np.sin(2 * np.pi * f * r * 1.004 * t) * np.exp(-t / d) / (1 + k)
    return norm(y * np.minimum(1, t / 0.002))


# ============================================================ voice (temp whisper)
def tts(text, model, length_scale=1.0, noise_scale=0.0):   # noise 0: the same audio on every run
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, 'v.wav')
        subprocess.run(['piper', '-m', model, '-f', out, '--length-scale', str(length_scale),
                        '--noise-scale', str(noise_scale), '--noise-w-scale', '0', '--sentence-silence', '0'],
                       input=text.encode('utf-8'), check=True, capture_output=True)
        sr, x = wavfile.read(out)
    x = x.astype(np.float64) / 32768.0
    g = np.gcd(SR, sr)
    return signal.resample_poly(x, SR // g, sr // g)


def whisperize(x, order=30, frame=0.025, hop=0.00625, seed=0, breath=0.0):
    """Unvoiced whisper: LPC spectral envelope per frame, re-excited with white noise."""
    fl, hp_ = secs(frame), secs(hop)
    xe = signal.lfilter([1, -0.94], [1], x)
    win = np.hanning(fl)
    out = np.zeros(len(x) + fl); nrm = np.zeros(len(x) + fl)
    noise = white(len(x) + fl, seed)
    for i in range(0, len(x) - fl, hp_):
        fr = xe[i:i + fl] * win
        r = np.correlate(fr, fr, 'full')[fl - 1:fl + order]
        if r[0] < 1e-10:
            continue
        r[0] *= 1.001
        a = solve_toeplitz(r[:order], -r[1:order + 1])
        y = signal.lfilter([1.0], np.concatenate([[1.0], a]), noise[i:i + fl]) * win
        y *= np.sqrt((fr ** 2).sum() / ((y ** 2).sum() + 1e-12))
        out[i:i + fl] += y * win; nrm[i:i + fl] += win ** 2
    out = out[:len(x)] / np.maximum(nrm[:len(x)], 1e-3)
    out = signal.lfilter([1], [1, -0.94], out)
    out = hp(out, 170)
    out = peq(out, 4200, 3.5, 0.9)
    return norm(out)


def word_onsets(x, n_words, weights):
    """Split a phrase into n_words by the deepest energy dips near the expected boundaries."""
    hop = secs(0.005)
    e = np.sqrt(np.convolve(x ** 2, np.ones(secs(0.02)) / secs(0.02), 'same'))[::hop]
    e = np.convolve(e, np.ones(5) / 5, 'same')
    on = np.argmax(e > e.max() * 0.06); off = len(e) - np.argmax(e[::-1] > e.max() * 0.06)
    cw = np.cumsum([0] + list(weights)) / sum(weights)
    out = [on]
    for k in range(1, n_words):
        exp_i = int(on + (off - on) * cw[k])
        lo, hi = max(out[-1] + 12, exp_i - 28), min(off - 10, exp_i + 28)
        if hi <= lo:
            out.append(exp_i); continue
        j = lo + int(np.argmin(e[lo:hi]))
        # onset = where energy rises again after the dip
        k2 = j
        while k2 < hi and e[k2] < e[j] * 1.8 + e.max() * 0.02:
            k2 += 1
        out.append(k2)
    return [o * hop / SR for o in out], off * hop / SR


# ============================================================ the score
def build_music(T):
    mu = Track('music')
    # ---------------- S1: black, wind; the city; one low piano note
    mu.add(piano('D2', 0.9, seed=1), 4.6, -11, name='piano D2 (city)')
    mu.add(piano('D1', 0.6, seed=2), 4.6, -17)
    mu.add(np.sin(2 * np.pi * hz('D1') * tv(secs(5))) * np.exp(-tv(secs(5)) / 1.6), 4.6, -22)
    mu.add(strings(['A2', 'D3', 'A3'], 3.2, att=2.2, rel=0.9, cutoff=900, vib=0.001, seed=3), 5.4, -26, name='cold pad')
    # ---------------- S2: two people, a story – the motif, strings rising
    mu.add(strings(['D3', 'A3', 'F4'], 4.2, att=1.5, rel=0.8, cutoff=1700, seed=4, swell=lambda p: 0.6 + 0.4 * p), 7.9, -29)
    mu.add(strings(['Bb2', 'F3', 'D4'], 2.9, att=0.6, rel=0.6, cutoff=2100, seed=5, swell=lambda p: 0.7 + 0.5 * p), 11.7, -25)
    motif = [(8.0, 'D4', .55), (8.7, 'F4', .5), (9.55, 'A4', .55), (10.35, 'G4', .45), (11.0, 'F4', .42),
             (11.8, 'E4', .5), (12.6, 'F4', .42), (13.35, 'A4', .5), (13.9, 'C5', .45)]
    for t, nt, v in motif:
        mu.add(piano(nt, v, bright=0.45, seed=int(t * 10)), t, -15, pan=0.12, name=f'motif {nt}')
    for t, nt, v in [(8.0, 'D3', .45), (11.8, 'Bb2', .45)]:
        mu.add(piano(nt, v, seed=int(t * 7)), t, -17, pan=-0.15)
    # golden hour: Bbmaj7 – F/A – Gm – A (unresolved), strings full, piano arpeggios + melody
    golden = [(14.4, 1.6, ['Bb2', 'F3', 'A3', 'D4'], 'Bb1'), (16.0, 1.2, ['A2', 'F3', 'C4', 'F4'], 'F1'),
              (17.2, 1.2, ['G2', 'Bb3', 'D4', 'G4'], 'G1'), (18.4, 0.85, ['A2', 'E3', 'C#4', 'E4'], 'A1')]
    for i, (t, d, ch, bass) in enumerate(golden):
        mu.add(strings(ch, d + 0.7, att=0.45 if i else 0.25, rel=0.55, cutoff=3200, seed=10 + i,
                       swell=(lambda p: 0.75 + 0.25 * p) if i < 3 else None), t - 0.05, -21 + i * 0.8, name=f'golden {ch[0]}')
        mu.add(strings([bass, bass.replace('1', '2')], d + 0.7, att=0.3, rel=0.5, cutoff=700, voices=3, seed=20 + i), t - 0.05, -22)
        steps = int(d / 0.3)
        for k in range(steps):
            nt = ch[(k % (len(ch) - 1)) + 1]
            nm = m(nt) + 12
            mu.add(piano(nm, 0.26 + 0.05 * (k == 0), bright=0.4, seed=100 + i * 10 + k), t + k * 0.3, -19, pan=0.3 * ((k % 2) * 2 - 1))
    for t, nt, v in [(14.4, 'D5', .55), (15.2, 'C5', .45), (16.0, 'A4', .5), (16.6, 'C5', .42), (17.2, 'D5', .55),
                     (17.8, 'F5', .5), (18.4, 'E5', .55)]:
        mu.add(piano(nt, v, bright=0.5, seed=int(t * 13)), t, -13, pan=0.05, name='golden melody' if t == 14.4 else None)
    mu.add(rev_swell(1.0, seed=31), 13.4, -26)
    # the light dies (19.25): the same flicker table the picture uses, then nothing
    seq = [1, 0.15, 0.85, 0.05, 0.5, 0.0, 0.25, 0, 0]
    def dying(t):
        k = np.array([seq[min(len(seq) - 1, int(x / 0.09))] for x in t])
        return lp(k, 220)[None, :]
    mu.gate(19.25, 20.0, dying)
    mu.cut(19.98, 20.0, ramp=0.002)
    # ---------------- S3: the secret
    mu.add(strings(['D2', 'A2'], 9.2, att=2.5, rel=0.5, cutoff=520, voices=4, vib=0.0015, seed=40), 20.0, -22, name='attic drone')
    mu.add(np.sin(2 * np.pi * hz('D1') * tv(secs(9))) * np.minimum(1, tv(secs(9)) / 3) * fade(np.ones(secs(9)), 0, 1), 20.0, -22)
    mu.add(strings(['Eb3'], 9.0, att=3.0, rel=1.0, cutoff=900, voices=3, seed=41), 23.9, -30)
    mu.add(strings(['D5', 'Eb5'], 10.8, att=4.0, rel=0.1, cutoff=3800, voices=4, vib=0.002, seed=42), 22.1, -36, name='glass cluster')
    for t, nt, v in [(26.2, 'A5', .4), (26.75, 'F5', .36), (27.85, 'E5', .36), (28.4, 'C#5', .38)]:
        mu.add(piano(nt, v, bright=0.35, seed=int(t * 17)), t, -15, pan=-0.1, name=f'diary {nt}')
    for k in range(8):   # corridor pulse on the 100 bpm grid the climax will use
        tt = 28.8 + k * 0.6
        if tt < 32.9:
            mu.add(drum(44, 0.8, decay=0.28, skin=0.1, seed=50 + k), tt, -21 + k * 1.0, name='pulse' if k == 0 else None)
    mu.add(strings(['D3', 'Eb3', 'A3', 'D4'], 2.05, att=1.6, rel=0.02, cutoff=3000, trem=0.75, trem_rate=13, seed=51,
                   swell=lambda p: p ** 2.2), 30.88, -12, name='tremolo crescendo')
    mu.add(riser(1.6, seed=52), 31.3, -20)
    mu.cut(32.9, 34.2)                     # the music stops. No tail.
    # ---------------- S4: the truth – drone, low piano on each cut, glass, swell to the climax
    mu.add(strings(['D2', 'A2', 'Eb3'], 14.7, att=1.2, rel=0.15, cutoff=650, voices=4, vib=0.001, seed=60,
                   swell=lambda p: 0.45 + 0.55 * p ** 1.5), 34.2, -19, name='S4 drone')
    for t, nt in [(34.4, 'D2'), (36.4, 'Bb1'), (38.4, 'A1')]:
        mu.add(piano(nt, 0.6, seed=int(t * 3)), t, -13, name=f'low piano {nt}')
    mu.add(piano('D1', 0.8, seed=71), 42.65, -10); mu.add(piano('D2', 0.7, seed=72), 42.65, -12)
    mu.add(strings(['D6', 'Eb6'], 4.9, att=3.0, rel=0.05, cutoff=7000, voices=4, trem=0.4, trem_rate=9, seed=73,
                   swell=lambda p: p ** 1.8), 44.0, -30)
    mu.add(strings(['D3', 'Eb3', 'Ab3', 'D4'], 2.9, att=2.4, rel=0.03, cutoff=2400, trem=0.6, trem_rate=14, seed=74,
                   swell=lambda p: p ** 2.5), 45.95, -14, name='card swell')
    mu.cut(48.85, 49.0, ramp=0.003)        # a breath of silence before the hit
    # ---------------- S5: climax at 100 bpm (0.6 s beats from 49.0)
    beat = 0.6
    bars = [(49.0, ['D1', 'D2', 'A2', 'F3'], 'D2'), (51.4, ['Bb0', 'Bb1', 'F2', 'D3'], 'Bb1'), (53.8, ['G1', 'D2', 'Bb2', 'G3'], 'G1'),
            (56.2, ['A1', 'E2', 'C#3', 'A3'], 'A1'), (58.6, ['D1', 'D2', 'A2', 'F3'], 'D2'), (61.0, ['Bb0', 'Bb1', 'F2', 'D3'], 'Bb1')]
    for i, (t, ch, root) in enumerate(bars):
        mu.add(braam(ch, 2.5, seed=80 + i), t, -7 + i * 0.6, name=f'braam {ch[1]}')
    # ostinato (16ths) on the bar's root
    pat = [0, 0, 12, 0, 7, 0, 12, 7]
    for i, (t, ch, root) in enumerate(bars):
        r = m(root) + 12
        for k in range(16):
            tt = t + k * beat / 4
            if tt >= 63.3:
                break
            acc = 1.0 if k % 4 == 0 else 0.7
            mu.add(spiccato(r + pat[k % 8], acc, seed=900 + i * 20 + k), tt, -14 + i * 0.9, pan=0.25 * np.sin(k))
    mu.add(spiccato(m('A2'), 1.0, seed=990), 62.2, -10)
    # percussion
    hits = []
    for b in range(24):
        tt = 49.0 + b * beat
        if tt >= 63.3:
            break
        if tt < 53.8:
            if b % 2 == 0:
                hits.append((tt, 1.0 if b % 4 == 0 else 0.75))
        elif tt < 59.8:
            hits.append((tt, 1.0 if b % 4 == 0 else 0.8))
            if b % 4 == 3:
                for s in range(1, 4):
                    hits.append((tt + s * beat / 4, 0.45 + 0.1 * s))
        else:
            hits.append((tt, 1.0)); hits.append((tt + beat / 2, 0.85))
    for k in range(4):
        hits.append((61.9 + k * 0.075, 0.6 + 0.1 * k))
    for j, (tt, v) in enumerate(hits):
        mu.add(drum(58 if v > 0.9 else 74, 1.3, decay=0.42, seed=1000 + j), tt, -10 + 6 * np.log10(v), pan=0.2 * np.sin(j * 1.7))
        if v >= 1.0:
            mu.add(np.sin(2 * np.pi * 40 * tv(secs(0.5))) * np.exp(-tv(secs(0.5)) / 0.18), tt, -14)
    for tt in [59.8, 60.1, 60.4, 60.7, 61.0, 61.3, 61.6, 61.9]:
        n = secs(0.3)
        mu.add(bp(white(n, int(tt * 100)), 300, 6000) * np.exp(-tv(n) / 0.05), tt, -22)
    for tt in [55.0, 59.8]:
        mu.add(impact(2.5, seed=int(tt), crack=0.3, metal=2.0), tt, -16, name='anvil')
    theme = [(53.8, 'D5'), (55.0, 'F5'), (56.2, 'A5'), (57.4, 'G5'), (58.6, 'F5'), (59.8, 'E5'), (61.0, 'D5'), (62.2, 'C#5')]
    for i, (t, nt) in enumerate(theme):
        d = 1.25 if i < 7 else 1.15
        mu.add(strings([nt, m(nt) - 12], d, att=0.08, rel=0.15, cutoff=4200, voices=6, vib=0.006, seed=1100 + i), t, -14 + i * 0.5,
               name='theme' if i == 0 else None)
    mu.add(riser(2.9, seed=1200, f0=200, f1=8000), 60.4, -17)
    mu.add(braam(['A0', 'A1', 'E2', 'C#3'], 1.4, seed=1201, drive=3.0), 63.3, -6, name='final braam')
    mu.cut(63.4, 64.6, ramp=0.003)         # total silence
    # ---------------- the whisper sits in silence; then the impact
    mu.add(braam(['D1', 'A1', 'D2'], 4.5, seed=1300, drive=2.0, open_tau=0.6), 67.45, -9, name='impact braam')
    # ---------------- S6: the title
    mu.add(strings(['D5', 'A5', 'D6'], 11.6, att=2.6, rel=1.6, cutoff=5200, voices=6, vib=0.003, seed=1400,
                   swell=lambda p: 0.55 + 0.45 * np.minimum(1, p * 3)), 68.0, -24, name='title rise')
    mu.add(strings(['D2', 'A2'], 11.6, att=1.8, rel=1.8, cutoff=500, voices=3, seed=1401), 68.0, -24)
    mu.add(piano('D2', 0.85, seed=1402), 72.6, -10, name='piano D2 (tagline)')
    mu.add(piano('D1', 0.55, seed=1403), 72.6, -16)
    # ---------------- S7: credits – the motif once more, quietly; the end card
    for t, nt, v in [(80.3, 'D4', .4), (81.1, 'F4', .36), (81.9, 'A4', .4), (83.1, 'G4', .36), (83.9, 'F4', .34),
                     (84.7, 'E4', .36), (85.5, 'D4', .4)]:
        mu.add(piano(nt, v, bright=0.35, seed=int(t * 19)), t, -12, pan=0.1, name='credits motif' if t == 80.3 else None)
    mu.add(strings(['D3', 'A3', 'F4'], 3.1, att=1.0, rel=0.6, cutoff=1500, seed=1500), 80.3, -27)
    mu.add(strings(['Bb2', 'F3', 'D4'], 3.4, att=0.8, rel=0.8, cutoff=1500, seed=1501), 83.1, -27)
    mu.add(strings(['D2', 'A2', 'D3'], 3.6, att=0.05, rel=1.4, cutoff=900, voices=4, seed=1502), 86.3, -20)
    mu.add(piano('D2', 0.6, seed=1503), 86.3, -13)
    rp = piano('A5', 0.5, seed=1504, dur=1.0)[::-1]
    mu.add(fade(rp, 0.3, 0), 88.6 - len(rp) / SR, -16, name='reverse piano')
    mu.add(music_box('D6', seed=1505), 88.6, -20, pan=-0.2, name='music box')
    mu.add(music_box('C#6', seed=1506), 88.95, -23, pan=0.25)
    mu.b[:, secs(89.95):] = 0
    mu.b[:, secs(89.3):secs(89.95)] *= np.cos(np.linspace(0, np.pi / 2, secs(89.95) - secs(89.3))) ** 2
    return mu


def build_sfx(T, whispers):
    fx = Track('sfx')
    rt = room_tone(N, 7) * db(-50)
    fx.b += rt
    # S1
    w = wind(8.6, seed=1)
    w = fade(w, 0.6, 2.4)
    fx.add(w, 0.0, -19, name='wind')
    n = secs(4.2); city = np.stack([lp(brown(n, 3), 260), lp(brown(n, 4), 260)])
    fx.add(fade(city, 1.5, 0.4), 4.0, -26, name='city rumble')
    # S2
    n = secs(3.9); room = np.stack([bp(pink(n, 5), 200, 1800), bp(pink(n, 6), 200, 1800)])
    fx.add(fade(room, 0.05, 0.3), 8.0, -38)
    fx.add(switch_click(1), 8.7, -18, pan=-0.4, name='switch L')
    fx.add(switch_click(2), 9.55, -19, pan=0.4, name='switch R')
    fx.add(blip(3, 660), 12.15, -22, pan=-0.3, name='message')
    fx.add(blip(4, 740), 13.35, -22, pan=0.3, name='reply')
    fx.add(rev_swell(1.2, seed=5), 13.2, -24, name='swell to golden')
    n = secs(0.72); t = tv(n)
    crackle = bp(white(n, 6), 1500, 7000) * (R(7).random(n) < 0.004) * 6 + 0.4 * np.sin(2 * np.pi * 100 * t) * np.exp(-t / 0.3)
    seq = [1, 0.15, 0.85, 0.05, 0.5, 0.0, 0.25, 0, 0]
    gate = np.array([seq[min(8, int(x / 0.09))] for x in t])
    fx.add(crackle * lp(gate, 300), 19.25, -22, name='filament flicker')
    fx.add(np.sin(2 * np.pi * 2900 * tv(secs(0.3))) * np.exp(-tv(secs(0.3)) / 0.05), 19.8, -34)
    # S3
    n = secs(12.9)
    att_amb = np.stack([lp(pink(n, 8), 900), lp(pink(n, 9), 900)]) + wind(12.9, seed=10) * 0.4
    fx.add(fade(att_amb, 0.6, 0.01), 20.0, -32, name='attic air')
    fx.add(creak(1.5, 20, 45, seed=11, body=(150, 330, 640, 1200), shape=lambda p: np.sin(np.pi * p)), 21.3, -27, pan=-0.5)
    fx.add(creak(1.15, 55, 110, seed=12, body=(600, 1300, 2600, 4100), shape=lambda p: np.sin(np.pi * min(1, p * 1.3)) ** 0.7), 23.9, -16, name='lid creak')
    n = secs(0.4); fx.add(lp(white(n, 13), 900) * np.exp(-tv(n) / 0.05), 26.2, -24, name='diary down')
    fx.add(page_turn(0.75, 14), 27.3, -17, pan=0.2, name='page turn')
    fx.add(tube_buzz(28.8, 30.9, seed=15), 28.8, -21, name='tube buzz')
    fx.add(creak(0.6, 35, 25, seed=16, body=(120, 260, 520, 900)), 29.95, -26, pan=0.3)
    fx.add(pen(1.35, seed=17), 31.1, -16, name='pen')
    fx.cut(32.9, 34.2)
    fx.b[:, secs(32.9):secs(34.2)] += rt[:, secs(32.9):secs(34.2)]
    fx.add(glitch_sfx(0.18, 18), 32.9, -20, name='glitch')
    fx.add(glitch_sfx(0.1, 19), 33.62, -24)
    # S4
    beats = []
    tt, iv = 34.2, 0.95
    while tt < 46.0 - 1e-6:
        beats.append(tt); iv = max(0.6, iv - 0.03); tt += iv
    sc = (46.0 - 34.2) / (beats[-1] + iv - 34.2)
    beats = [34.2 + (b - 34.2) * sc for b in beats] + [46.0 + k * 0.6 for k in range(5)]
    for k, b in enumerate(beats):
        fx.add(heartbeat(0.75 + 0.25 * k / len(beats), seed=20 + k), b, -11, name='heartbeat' if k == 0 else None)
    fx.add(vibrate(0.4, 21), 34.55, -24, pan=0.2, name='phone vibrates'); fx.add(vibrate(0.4, 22), 35.15, -26, pan=0.2)
    fx.add(page_turn(0.5, 23), 36.5, -24, pan=-0.2, name='photo lifted')
    n = secs(1.6)
    lamp = sum(np.sin(2 * np.pi * 100 * k * tv(n)) / k for k in range(1, 9))
    fl = np.array([1.0 if hash01(int(x * 12), 5) > 0.25 else 0.2 for x in 38.4 + tv(n)])
    fx.add(fade(bp(lamp, 90, 2500) * lp(fl, 200), 0.1, 0.2), 38.4, -32, name='lamp hum')
    fx.add(creak(2.5, 22, 48, seed=24, body=(170, 380, 720, 1280, 2300), jitter=0.45,
                 shape=lambda p: 0.4 + 0.6 * np.sin(np.pi * min(1, p * 1.1)) ** 0.5), 40.08, -14, pan=0.15, name='door creak')
    fx.add(impact(4.0, seed=25, crack=0.7, metal=0.6), 42.65, -8, name='hit')
    fx.add(tube_buzz(42.7, 44.0, seed=26, sd=17, strength=0.56), 42.7, -30)   # the figure shot flickers on table 17
    fx.add(pen(0.9, seed=27, circle=True), 44.3, -15, name='red circle')
    for i, (tt, w_, pn, g) in enumerate(whispers):
        fx.add(w_, tt, g, pan=pn, name='whispers')
    fx.add(glitch_sfx(0.12, 28), 47.2, -22, name='glitch 2')
    fx.add(rev_swell(1.25, seed=29), 48.85 - 1.25, -15, name='reverse cymbal')
    fx.cut(48.85, 49.0, ramp=0.003)
    # S5
    for tt in [55.0, 56.2, 57.4, 58.6]:
        n = secs(0.6); p = tv(n) / 0.6
        fx.add(tv_filter(white(n, int(tt * 10)), 500 + 4000 * p, 'bandpass', q=1.5) * np.sin(np.pi * p) ** 2, tt - 0.3, -24, pan=0.5 * np.sin(tt))
    n = secs(1.1); p = tv(n) / 1.1
    fx.add(tv_filter(white(n, 30), 300 + 2500 * p ** 2, 'bandpass', q=1.2) * p ** 2.5, 62.2, -15, name='door swing')
    fx.add(rev_swell(1.1, seed=31), 63.3 - 1.1, -18)
    fx.add(slam(32), 63.3, -3, name='slam')
    fx.add(glitch_sfx(0.08, 33), 63.32, -22)
    fx.cut(63.4, 64.6, ramp=0.003)
    fx.b[:, secs(63.4):secs(64.6)] = 0     # total silence: not even room tone
    # the impact
    fx.add(rev_swell(0.5, seed=34, lo=900), 67.45 - 0.5, -14, name='suck-in')
    fx.add(impact(7.0, seed=35, crack=1.0, metal=1.0, attack=0.008), 67.45, 0, name='impact')
    # S6/S7
    fx.add(shimmer(2.6, seed=36), 68.15, -26, name='title shimmer')
    fx.add(shimmer(1.4, seed=37, notes=('A6', 'D7', 'E7')), 73.3, -27, name='light sweep')
    fx.add(tick(38), 80.3, -20, name='tick')
    boom = impact(5.0, seed=39, crack=0.0, metal=0.3, sub_f=(60, 26))
    fx.add(boom, 86.3, -11, name='end card boom')
    breath = whispers[0][1][: secs(1.0)] if whispers else np.zeros(secs(1.0))
    fx.add(fade(lp(white(secs(1.2), 40), 2500) * np.sin(np.pi * tv(secs(1.2)) / 1.2) ** 2, 0.05, 0.3), 88.75, -34, name='breath')
    fx.add(fade(breath[::-1], 0.2, 0.3), 88.6, -30, pan=0.35)
    fx.b[:, secs(89.95):] = 0
    fx.b[:, secs(89.3):secs(89.95)] *= np.cos(np.linspace(0, np.pi / 2, secs(89.95) - secs(89.3))) ** 2
    return fx


def build_voice(model):
    """Temp whisper ('Was, wenn wir niemals hätten suchen sollen?') and the murmurs."""
    vo = Track('vo')
    words = ['Was,', 'wenn', 'wir', 'niemals', 'hätten', 'suchen', 'sollen?']
    real = os.path.join(AUDIO, 'vo', 'whisper.wav')
    info = {}
    if os.path.exists(real):
        sr, x = wavfile.read(real)
        x = x.astype(np.float64); x = x.mean(axis=1) if x.ndim > 1 else x
        x /= np.max(np.abs(x)) + 1e-9
        g = np.gcd(SR, sr); x = signal.resample_poly(x, SR // g, sr // g)
        w = x; info['source'] = 'audio/vo/whisper.wav (recording)'
    elif model:
        w = 'words'; info['source'] = f'TEMP: Piper {os.path.basename(model)} -> LPC whisper, word by word'
    else:
        w = None; info['source'] = 'none (no voice model, no recording)'
    murmurs = []
    if isinstance(w, str):
        # A whisper has no pitch, so words synthesized one at a time join without the prosody seams
        # voiced TTS would have. Each word is placed on its own time; s5.js shows the word on that time.
        gaps = [0.24, 0.05, 0.06, 0.09, 0.05, 0.06, 0.0]
        tcur = 64.65; info['words'] = []
        for i, word in enumerate(words):
            x = whisperize(tts(word.strip(',?'), model, length_scale=1.2), seed=10 + i)
            e = np.abs(x) > 0.04
            a, b = np.argmax(e), len(e) - np.argmax(e[::-1])
            x = fade(x[max(0, a - secs(0.01)):min(len(x), b + secs(0.06))], 0.004, 0.05)
            vo.add(x, tcur, -15 + (1.5 if i == 0 else 0))
            info['words'].append({'word': word, 't': round(tcur, 3)})
            tcur += len(x) / SR - 0.05 + gaps[i]
        info['end'] = round(tcur, 3)
        CUES.append((64.65, 'vo', 'whisper VO'))
        dry = vo.b.copy()
        vo.b += convolve(dry, make_ir(0.9, 0.008, seed=9, damp=0.7)) * 0.18
    elif w is not None:
        ons, end = word_onsets(w, len(words), [1.2, 1, 0.8, 2, 1.6, 1.6, 1.8])
        start = 64.65 - ons[0]
        vo.add(w, start, -15)
        CUES.append((64.65, 'vo', 'whisper VO'))
        info['words'] = [{'word': a, 't': round(start + b, 3)} for a, b in zip(words, ons)]
        info['end'] = round(start + end, 3)
        dry = vo.b.copy()
        vo.b += convolve(dry, make_ir(0.9, 0.008, seed=9, damp=0.7)) * 0.18
    if model:
        lines = ['niemand darf es wissen', 'ich habe es versprochen', 'sie war hier', 'bitte nicht', 'wo bist du nur',
                 'sag es niemandem']
        rs = R(77)
        frags = []
        for i, ln in enumerate(lines):
            x = whisperize(tts(ln, model, length_scale=1.1), seed=100 + i)
            if i % 2 == 0:
                x = x[::-1]
            rate = 0.85 + 0.3 * rs.random()
            g = np.gcd(1000, int(rate * 1000))
            x = signal.resample_poly(x, 1000 // g, int(rate * 1000) // g)
            frags.append(fade(x, 0.08, 0.15))
        plan = [(36.6, 0, -0.8, -36), (39.2, 1, 0.8, -36), (41.0, 2, -0.6, -35), (44.6, 3, 0.7, -32),
                (45.4, 4, -0.7, -29), (46.0, 5, 0.5, -26), (46.5, 0, -0.4, -27), (47.1, 1, 0.8, -27),
                (47.6, 2, -0.8, -26), (48.0, 3, 0.3, -26)]
        for tt, k, pn, g in plan:
            murmurs.append((tt, frags[k], pn, g))
    return vo, murmurs, info


# ============================================================ mastering
KB1 = ([1.53512485958697, -2.69169618940638, 1.19839281085285], [1.0, -1.69065929318241, 0.73248077421585])
KB2 = ([1.0, -2.0, 1.0], [1.0, -1.99004745483398, 0.99007225036621])


def lufs(x, short=False):
    y = signal.lfilter(*KB2, signal.lfilter(*KB1, x, axis=-1), axis=-1)
    blk, hop = (secs(3.0), secs(1.0)) if short else (secs(0.4), secs(0.1))
    p = (y ** 2).sum(axis=0)
    c = np.concatenate([[0], np.cumsum(p)])
    idx = np.arange(0, len(p) - blk + 1, hop)
    ms = (c[idx + blk] - c[idx]) / blk
    L = -0.691 + 10 * np.log10(ms + 1e-15)
    if short:
        return L, idx / SR
    g = ms[L > -70]
    if len(g) == 0:
        return -99.0
    rel = -0.691 + 10 * np.log10(g.mean()) - 10
    g2 = ms[(L > -70) & (L > rel)]
    return -0.691 + 10 * np.log10(g2.mean())


def true_peak(x):
    up = signal.resample_poly(x, 4, 1, axis=-1)
    return 20 * np.log10(np.max(np.abs(up)) + 1e-12)


def limit(x, ceiling_db=-1.2, hold=0.006):
    c = db(ceiling_db)
    up = signal.resample_poly(x, 4, 1, axis=-1)
    pk = np.max(np.abs(up), axis=0)
    pk = pk[: (len(pk) // 4) * 4].reshape(-1, 4).max(axis=1)
    pk = np.concatenate([pk, np.full(x.shape[1] - len(pk), pk[-1] if len(pk) else 0)])[: x.shape[1]]
    gr = 1 - np.minimum(1.0, c / np.maximum(pk, 1e-9))
    h = secs(hold) | 1
    gr = maximum_filter1d(gr, h)
    w = np.hanning(h); w /= w.sum()
    gr = np.convolve(gr, w, 'same')
    gr = maximum_filter1d(gr, secs(0.04) | 1)      # a slower release layer so it doesn't pump
    w2 = np.hanning(secs(0.04) | 1); w2 /= w2.sum()
    gr = np.convolve(gr, w2, 'same')
    return x * (1 - gr)


def softclip(x, knee_db=-6.0, ceil=1.0):
    t = db(knee_db) * ceil
    a = np.abs(x)
    over = a > t
    y = x.copy()
    y[over] = np.sign(x[over]) * (t + (ceil - t) * np.tanh((a[over] - t) / (ceil - t)))
    return y


def master(x, target=-14.0, ceiling=-1.6):   # codec_safe() then keeps the AAC encode under -1 dBTP
    """Loudness gain, a soft clipper that rounds the transient peaks, then a true-peak limiter."""
    y = x.copy()
    g = 0.0
    for _ in range(8):
        z = limit(softclip(x * db(g), -6.0, db(ceiling + 1.5)), ceiling - 0.25)
        L = lufs(z)
        if abs(L - target) < 0.05:
            break
        g += target - L
    y = z
    tp = true_peak(y)
    if tp > ceiling - 0.05:
        y *= db(ceiling - 0.1 - tp)
    return y


def codec_safe(y, limit_db=-1.15, iters=4):
    """Encode to AAC 320k, decode, and turn the level down locally wherever the codec overshoots
    the true-peak limit (it does on hard transients out of silence, like the impact at 67.45)."""
    y = y.copy()
    for _ in range(iters):
        with tempfile.TemporaryDirectory() as d:
            src, enc = os.path.join(d, 'a.wav'), os.path.join(d, 'a.m4a')
            wavfile.write(src, SR, y.T.astype(np.float32))
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-c:a', 'aac', '-b:a', '320k', enc], check=True)
            raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', enc, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'],
                                 capture_output=True, check=True).stdout
        dec = np.frombuffer(raw, np.float32).reshape(-1, 2).T.astype(np.float64)
        n = min(dec.shape[1], y.shape[1])
        up = np.abs(signal.resample_poly(dec[:, :n], 4, 1, axis=1)).max(axis=0)
        pk = up[: (len(up) // 4) * 4].reshape(-1, 4).max(axis=1)
        over = 20 * np.log10(pk + 1e-12) - limit_db
        if over.max() <= 0:
            break
        g = np.zeros(y.shape[1]); g[:len(over)] = np.maximum(over, 0)
        g = maximum_filter1d(g, secs(0.06) | 1)
        w = np.hanning(secs(0.06) | 1); w /= w.sum()
        g = np.convolve(g, w, 'same')
        y *= db(-(g + 0.15 * (g > 0)))
    return y


def write(path, x, bits=24):
    if bits != 32:
        x = np.clip(x, -1, 1)
    if bits == 32:
        wavfile.write(path, SR, x.T.astype(np.float32))
    else:
        tmp = path + '.f32.wav'
        wavfile.write(tmp, SR, x.T.astype(np.float32))
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'pcm_s24le', path], check=True)
        os.remove(tmp)


# ============================================================ cutdowns (same segment lists as film.js EDITS)
AUDIO_EDITS = {
    # out start, source start, length.  The video's end-card segment is voiced by the impact tail and the
    # trailer's last sound instead of the title cue, so a cutdown ends like the trailer ends.
    'teaser30': {'dur': 30.0, 'segs': [[0.0, 19.0, 1.0], [1.0, 20.0, 3.0], [4.0, 23.9, 2.0], [6.0, 26.6, 2.2], [8.2, 30.9, 2.0],
                                       [10.2, 32.9, 1.5], [11.7, 34.4, 1.3], [13.0, 40.4, 1.6], [14.6, 42.5, 1.4], [16.0, 55.0, 6.4],
                                       [22.4, 62.2, 1.2], [23.6, 64.6, 3.0], [26.6, 67.6, 1.7], [28.3, 88.3, 1.7]]},
    'cut15': {'dur': 15.0, 'segs': [[0.0, 30.9, 2.0], [2.0, 32.9, 1.5], [3.5, 42.5, 1.2], [4.7, 57.4, 3.4], [8.1, 62.6, 0.8],
                                    [8.9, 67.2, 0.5], [9.4, 67.7, 3.4], [12.8, 87.8, 2.2]]},
}


def cutdown(premix, spec):
    n = secs(spec['dur']); out = np.zeros((2, n)); xf = secs(0.012)
    segs = spec['segs']
    for i, (o, s, l) in enumerate(segs):
        a, b = secs(s), secs(s + l)
        seg = premix[:, a:min(b + xf, N)].copy()
        contiguous_in = i > 0 and abs(segs[i - 1][1] + segs[i - 1][2] - s) < 1e-6
        if not contiguous_in and i > 0:
            seg[:, :xf] *= np.linspace(0, 1, xf)
        seg[:, -xf:] *= np.linspace(1, 0, xf)
        i0 = secs(o); m_ = min(seg.shape[1], n - i0)
        out[:, i0:i0 + m_] += seg[:, :m_]
    out[:, :secs(0.12)] *= np.linspace(0, 1, secs(0.12))
    out[:, -secs(0.4):] *= np.cos(np.linspace(0, np.pi / 2, secs(0.4))) ** 2
    return out


# ============================================================ main
def hits_from_film():
    src = open(os.path.join(FILM, 'film.js'), encoding='utf-8').read()
    blk = src[src.index('const HITS'):src.index('];', src.index('const HITS'))]
    return [(float(a), b, c) for a, b, c in re.findall(r"\[([\d.]+),\s*'([^']*)',\s*'([^']*)'\]", blk)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--voice', default=os.environ.get('PIPER_VOICE', ''))
    args = ap.parse_args()
    model = args.voice if args.voice and os.path.exists(args.voice) else None
    os.makedirs(os.path.join(AUDIO, 'stems'), exist_ok=True); os.makedirs(os.path.join(AUDIO, 'vo'), exist_ok=True)

    print('voice …', flush=True)
    vo, murmurs, vinfo = build_voice(model)
    print('music …', flush=True)
    mu = build_music(None)
    print('sfx …', flush=True)
    fx = build_sfx(None, murmurs)

    print('reverb …', flush=True)
    hall = make_ir(3.4, 0.03, seed=1, damp=0.5)
    room = make_ir(1.3, 0.012, seed=2, damp=0.6)
    music = mu.b + wet_segmented(mu.b, hall, MUSIC_STOPS) * 0.33
    sfx = fx.b + wet_segmented(fx.b, room, SFX_STOPS) * 0.22
    voice = vo.b
    premix = music * db(0) + sfx * db(0) + voice * db(0)
    premix = hp(premix, 22, 2)
    # stems share one gain (peak -1 dBFS over all of them), so music + sfx + vo still sum to the premix
    g_st = db(-1.0) / max(np.max(np.abs(v)) for v in (music, sfx, voice, premix))
    for name, x in [('music', music), ('sfx', sfx), ('vo', voice), ('premix', premix)]:
        write(os.path.join(AUDIO, 'stems', f'{name}.wav'), x * g_st, bits=32)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(AUDIO, 'stems', f'{name}.wav'), '-c:a', 'flac',
                        '-sample_fmt', 's32', '-compression_level', '8', os.path.join(AUDIO, 'stems', f'{name}.flac')], check=True)
    STEM_GAIN = 20 * np.log10(g_st)

    print('master …', flush=True)
    mix = codec_safe(master(premix))
    write(os.path.join(AUDIO, 'mix.wav'), mix)
    report = {'main': {'lufs_i': round(lufs(mix), 2), 'true_peak_dbtp': round(true_peak(mix), 2)},
              'stems_gain_db': round(float(STEM_GAIN), 2)}
    for k, spec in AUDIO_EDITS.items():
        cd = codec_safe(master(cutdown(premix, spec)))
        write(os.path.join(AUDIO, f'mix_{k}.wav'), cd)
        report[k] = {'lufs_i': round(lufs(cd), 2), 'true_peak_dbtp': round(true_peak(cd), 2), 'segs': spec['segs']}

    # loudness arc, 3 s windows
    S, ts = lufs(mix, short=True)
    report['short_term_lufs'] = [[round(float(t), 1), round(float(l), 1)] for t, l in zip(ts, S)][::2]
    # every hit in film.js must have a sound within 40 ms
    cue_t = np.array([c[0] for c in CUES])
    missing = [h for h in hits_from_film() if h[2] != 'cut' and not np.any(np.abs(cue_t - h[0]) < 0.04)]
    report['hits_missing'] = missing
    report['voice'] = vinfo
    report['cues'] = CUES
    json.dump(report, open(os.path.join(AUDIO, 'score_report.json'), 'w'), indent=1, ensure_ascii=False)
    if 'words' in vinfo:
        json.dump(vinfo, open(os.path.join(AUDIO, 'vo', 'whisper_words.json'), 'w'), indent=1, ensure_ascii=False)
    print(json.dumps({k: v for k, v in report.items() if k in ('main', 'teaser30', 'cut15', 'hits_missing')}, ensure_ascii=False))
    print('voice:', json.dumps(vinfo, ensure_ascii=False))


if __name__ == '__main__':
    main()
