"""Drum + synth voices. Each function returns a mono or stereo numpy array for one hit / one note."""
import numpy as np
from engine import (SR, RNG, osc, supersaw, svf, sos_filter, pan, stereo, adsr, soft_clip, midi_hz, db)


def _t(sec):
    return np.arange(int(sec * SR)) / SR


# ------------------------------------------------------------------ drums
def kick(tune_hz=49.0, length=0.48, punch=1.0, drive=1.9):
    t = _t(length)
    f = tune_hz + (230 - tune_hz) * np.exp(-t / 0.010) + (95 - tune_hz) * np.exp(-t / 0.055) * 0.55
    ph = np.cumsum(f) / SR
    body = np.sin(2 * np.pi * ph)
    amp = np.where(t < 0.06, 1.0, np.exp(-(t - 0.06) / 0.20))
    amp *= np.clip((length - t) / 0.03, 0, 1)  # de-click end
    k = np.tanh(drive * body * amp) / np.tanh(drive)
    click = sos_filter(RNG.standard_normal(len(t)), "bandpass", [1800, 9000], 2) * np.exp(-t / 0.0025) * 0.35 * punch
    k = k + click
    return k * 0.95


def clap(length=0.45):
    t = _t(length)
    n = RNG.standard_normal(len(t))
    env = np.zeros(len(t))
    for i, d in enumerate([0.0, 0.009, 0.019, 0.031]):
        tt = t - d
        env += np.where(tt >= 0, np.exp(-np.maximum(tt, 0) / (0.0045 if i < 3 else 0.11)), 0) * (0.8 if i < 3 else 1.0)
    x = sos_filter(n, "bandpass", [900, 3200], 2) * env
    x += sos_filter(n, "highpass", 5000, 2) * env * 0.25
    return soft_clip(x * 1.4, 1.5) * 0.6


def snare(length=0.3, tone=190.0):
    t = _t(length)
    body = np.sin(2 * np.pi * np.cumsum(tone * (1 + 0.6 * np.exp(-t / 0.01))) / SR) * np.exp(-t / 0.06)
    nz = sos_filter(RNG.standard_normal(len(t)), "bandpass", [1500, 9000], 2) * np.exp(-t / 0.09)
    return soft_clip(body * 0.6 + nz * 0.8, 1.3) * 0.55


_METAL = np.array([205.3, 304.4, 369.6, 522.7, 540.0, 800.0]) * 1.7


def hat(length=0.06, decay=0.035, bright=1.0):
    t = _t(length)
    metal = sum(np.sign(np.sin(2 * np.pi * f * t + RNG.random() * 6.28)) for f in _METAL)
    nz = RNG.standard_normal(len(t))
    x = sos_filter(metal * 0.5 + nz * 0.8, "bandpass", [7000, 16000], 2)
    x = sos_filter(x, "highpass", 6500 * bright, 2)
    env = np.exp(-t / decay) * np.clip((length - t) / 0.005, 0, 1)
    return x * env * 0.35


def open_hat(length=0.32):
    return hat(length, decay=0.11) * 0.9


def ride(length=1.2):
    t = _t(length)
    metal = sum(np.sin(2 * np.pi * f * 2.3 * t * (1 + 0.002 * i) + RNG.random() * 6.28) for i, f in enumerate(_METAL))
    nz = RNG.standard_normal(len(t))
    x = sos_filter(metal * 0.6 + nz * 0.5, "bandpass", [4000, 15000], 2)
    env = np.exp(-t / 0.35) * 0.9 + np.exp(-t / 0.01) * 0.6
    return x * env * 0.12


def shaker(length=0.05):
    t = _t(length)
    nz = sos_filter(RNG.standard_normal(len(t)), "bandpass", [5000, 11000], 2)
    env = (1 - np.exp(-t / 0.004)) * np.exp(-t / 0.018)
    return nz * env * 0.3


def perc(freq=420.0, length=0.18, decay=0.05):
    t = _t(length)
    f = freq * (1 + 0.5 * np.exp(-t / 0.006))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / decay)
    x += sos_filter(RNG.standard_normal(len(t)), "bandpass", [freq * 3, freq * 8], 2) * np.exp(-t / 0.004) * 0.3
    return x * 0.4


def crash(length=3.5):
    t = _t(length)
    nz = RNG.standard_normal((len(t), 2))
    metal = sum(np.sin(2 * np.pi * f * 3.1 * t + RNG.random() * 6.28) for f in _METAL)
    x = sos_filter(nz + metal[:, None] * 0.25, "highpass", 3500, 2)
    x = sos_filter(x, "lowpass", 14000, 2)
    env = np.exp(-t / 1.1) * (1 - np.exp(-t / 0.002))
    return x * env[:, None] * 0.22


def impact(length=4.0):
    """sub drop + filtered noise boom for the drop downbeat"""
    t = _t(length)
    f = 32 + 48 * np.exp(-t / 0.35)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 1.1) * np.clip(t / 0.004, 0, 1)
    boom = sos_filter(RNG.standard_normal(len(t)), "lowpass", 400, 2) * np.exp(-t / 0.6) * 0.5
    return stereo(np.tanh(1.5 * (sub + boom)) * 0.7)


def riser(length, f0=250.0, f1=9000.0, curve=2.5):
    """noise riser: bandpass sweep + volume swell, stereo"""
    n = int(length * SR)
    x = np.linspace(0, 1, n)
    cut = f0 * (f1 / f0) ** (x ** curve)
    nz = RNG.standard_normal((n, 2))
    y = svf(nz, cut, 0.55, "bp")
    y += svf(nz, cut * 1.5, 0.2, "hp") * 0.25
    env = x ** 2.2
    return y * env[:, None] * 0.35


def reverse_crash(length):
    c = crash(length + 0.5)[: int(length * SR)]
    return c[::-1] * 1.2


# ------------------------------------------------------------------ tonal voices
def bass_note(midi, length, cutoff=380.0, env_amt=1400.0, decay=0.07, sub=0.9, drive=1.6):
    n = int(length * SR)
    f = float(midi_hz(midi))
    saw = osc("saw", f, n)
    sq = osc("square", f * 0.5, n, pw=0.5) * 0.25
    t = np.arange(n) / SR
    cut = cutoff + env_amt * np.exp(-t / decay)
    y = svf(saw + sq, cut, 0.35, "lp")
    s = osc("sine", f * 0.5 if f > 70 else f, n) * sub
    amp = (1 - np.exp(-t / 0.002)) * np.exp(-t / (length * 0.9 + 0.02))
    amp *= np.clip((length - t) / 0.004, 0, 1)
    return soft_clip((y + s) * amp, drive) * 0.5


def pluck(midi, length, cutoff=1200.0, env_amt=3500.0, decay=0.09, res=0.45, wave="saw"):
    n = int(length * SR)
    f = float(midi_hz(midi))
    a = osc(wave, f, n)
    b = osc("saw", f * 1.005, n) * 0.6
    t = np.arange(n) / SR
    cut = np.asarray(cutoff) + env_amt * np.exp(-t / decay)
    y = svf(a + b, cut, res, "lp")
    amp = (1 - np.exp(-t / 0.001)) * np.exp(-t / (decay * 2.6))
    amp *= np.clip((length - t) / 0.004, 0, 1)
    return y * amp * 0.35


def pad_chord(midis, length, attack=1.6, release=2.5, cutoff=2400.0, detune=0.22, sub_oct=True, bright_mod=None):
    """supersaw pad chord; length = gate in seconds, tail adds release"""
    total = length + release
    n = int(total * SR)
    out = np.zeros((n, 2))
    for m in midis:
        f = float(midi_hz(m))
        out += supersaw(f, n, detune=detune)
        if sub_oct:
            out += stereo(osc("sine", f * 0.5, n) * 0.18)
    t = np.arange(n) / SR
    cut = np.full(n, cutoff) if bright_mod is None else bright_mod[:n]
    cut = cut * (1 + 0.12 * np.sin(2 * np.pi * 0.11 * t + RNG.random() * 6.28))
    out = svf(out, cut, 0.18, "lp")
    env = adsr(n, attack, 1.0, 1.0, release, gate_len=length)
    return out * env[:, None] / max(len(midis), 1) * 0.9


def felt_piano(midi, length, vel=1.0):
    """soft additive piano / music-box tone"""
    n = int((length + 2.5) * SR)
    f = float(midi_hz(midi))
    t = np.arange(n) / SR
    y = np.zeros(n)
    B = 0.00025
    for k in range(1, 13):
        fk = k * f * np.sqrt(1 + B * k * k)
        if fk > 16000:
            break
        amp = 1.0 / k ** 1.4
        dec = 2.8 / (1 + 0.35 * (k - 1)) * (220 / max(f, 110)) ** 0.3
        y += amp * np.sin(2 * np.pi * fk * t + RNG.random() * 6.28) * np.exp(-t / dec)
    hammer = sos_filter(RNG.standard_normal(n), "bandpass", [f * 2, min(f * 12, 15000)], 2) * np.exp(-t / 0.006) * 0.05
    y += hammer
    att = 1 - np.exp(-t / 0.004)
    rel = np.where(t < length, 1.0, np.exp(-(t - length) / 0.35))
    y = sos_filter(y * att * rel, "lowpass", 3800, 2)
    return y * 0.25 * vel


def lead_note(midi, length, glide_from=None, glide_t=0.06, vib=0.0, attack=0.02, release=0.25, cutoff=5200.0):
    n = int((length + release) * SR)
    f = float(midi_hz(midi))
    t = np.arange(n) / SR
    if glide_from is not None:
        f0 = float(midi_hz(glide_from))
        freq = f + (f0 - f) * np.exp(-t / glide_t)
    else:
        freq = np.full(n, f)
    if vib > 0:
        freq = freq * (1 + vib * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.25) / 0.4, 0, 1))
    y = supersaw(freq, n, detune=0.25)
    y += stereo(osc("square", freq, n, pw=0.42) * 0.3)
    y = svf(y, cutoff, 0.15, "lp")
    env = adsr(n, attack, 0.4, 0.8, release, gate_len=length)
    return y * env[:, None] * 0.35
