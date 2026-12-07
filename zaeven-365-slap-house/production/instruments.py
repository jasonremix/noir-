"""ZAEVEN slap house instruments: every sound in the remix is synthesized here."""
import numpy as np
from dsp import (SR, rng, stereo, osc_saw, osc_square, osc_sine, supersaw, svf, svf_st, filt, eq,
                 saturate, expdecay, adsr, mtof, make_ir, convolve_st, chorus, width)


def N(sec):
    return int(round(sec * SR))


def tail(x, ms=15.0):
    """Fade the last ms of a one-shot so a truncated decay never ends in a step (click)."""
    n = min(x.shape[0], int(ms * 1e-3 * SR))
    w = np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    x = x.copy()
    if x.ndim == 2:
        x[-n:] *= w[:, None]
    else:
        x[-n:] *= w
    return x


# ---------------------------------------------------------------------------- drums
def kick(variant=0, tune=49.0):
    """Punchy slap house kick: pitched sine body + click + saturation. ~0.38 s."""
    n = N(0.42)
    t = np.arange(n) / SR
    f = tune + (300.0 - tune) * np.exp(-t / 0.022) + 40.0 * np.exp(-t / 0.004)
    body = osc_sine(f)
    amp = np.minimum(1.0, t / 0.0006) * (0.62 * np.exp(-t / 0.13) + 0.38 * np.exp(-t / 0.035))
    amp *= np.clip((0.32 - t) / 0.06, 0, 1)  # tight tail so the bass has room
    body = body * amp
    r = rng(11 + variant)
    click = filt(r.standard_normal(n), 'hp', 2500.0) * np.exp(-t / 0.0025) * 0.35
    click += np.sin(2 * np.pi * 1800 * t) * np.exp(-t / 0.0015) * 0.25
    k = body + click
    k = saturate(k, drive=1.9, asym=0.06)
    k = eq(k, [('peak', 58.0, 1.0, 1.0), ('peak', 125.0, 1.2, 2.5), ('peak', 320.0, 1.2, -3.0),
               ('peak', 3800.0, 1.0, 3.5), ('hp', 30.0, 0.7)])
    return k / np.max(np.abs(k))


def clap(seed=3):
    n = N(0.6)
    t = np.arange(n) / SR
    r = rng(seed)
    noise = r.standard_normal(n)
    env = np.zeros(n)
    for k, off in enumerate([0.0, 0.0085, 0.0175, 0.028]):
        tt = t - off
        m = tt >= 0
        env[m] += np.exp(-tt[m] / (0.0045 if k < 3 else 0.11)) * (0.85 if k < 3 else 1.0)
    c = filt(noise * env, 'bp', 1350.0, 0.9)
    c += filt(noise * env, 'bp', 2600.0, 1.4) * 0.5
    c = filt(c, 'hp', 500.0)
    # snare body layer
    f = 185.0 + 120 * np.exp(-t / 0.01)
    body = osc_sine(f) * np.exp(-t / 0.06) * 0.55
    sn = filt(r.standard_normal(n), 'lp', 9000.0) * np.exp(-t / 0.09) * 0.35
    sn = filt(sn, 'hp', 1500.0)
    x = c * 1.2 + body + sn
    x = saturate(x, 1.5)
    x = np.stack([x, x], axis=1)
    room = convolve_st(x * 0.18, make_ir(0.7, 0.008, 0.6, 7000, width=1.0, seed=5))
    x = x + filt(room, 'hp', 400)
    return tail(x / np.max(np.abs(x)), 60)


def snare_roll_hit(seed=7):
    n = N(0.18)
    t = np.arange(n) / SR
    r = rng(seed)
    f = 210.0 + 160 * np.exp(-t / 0.008)
    body = osc_sine(f) * np.exp(-t / 0.035)
    nz = filt(r.standard_normal(n), 'bp', 3000.0, 0.6) * np.exp(-t / 0.05)
    x = body * 0.7 + nz
    return tail(x / np.max(np.abs(x)), 20)


_HAT_FREQS = np.array([205.3, 304.4, 369.6, 522.7, 540.0, 800.0]) * 1.42


def hat(decay=0.035, seed=0, bright=1.0):
    n = N(decay * 7 + 0.01)
    t = np.arange(n) / SR
    r = rng(100 + seed)
    m = np.zeros(n)
    for f in _HAT_FREQS:
        m += osc_square(np.full(n, f), r.random(), 0.5, SR)
    x = filt(m, 'bp', 10500.0 * bright, 0.8) * 0.6 + filt(r.standard_normal(n), 'hp', 8000.0) * 0.6
    x = filt(x, 'hp', 7000.0)
    env = np.minimum(1, t / 0.0005) * np.exp(-t / decay)
    x *= env
    return x / np.max(np.abs(x))


def shaker(seed=0):
    n = N(0.09)
    t = np.arange(n) / SR
    r = rng(200 + seed)
    x = filt(r.standard_normal(n), 'bp', 6500.0, 1.0)
    env = np.minimum(1, t / 0.006) * np.exp(-t / 0.022)
    x *= env
    return x / np.max(np.abs(x))


def perc_blip(freq=740.0, seed=0):
    """Short FM percussion (electronic accent)."""
    n = N(0.12)
    t = np.arange(n) / SR
    mod = np.sin(2 * np.pi * freq * 1.47 * t) * 3.0 * np.exp(-t / 0.01)
    x = np.sin(2 * np.pi * freq * t + mod) * np.exp(-t / 0.035)
    return tail(x / np.max(np.abs(x)), 20)


def rim(seed=0):
    n = N(0.08)
    t = np.arange(n) / SR
    r = rng(300 + seed)
    x = osc_sine(np.full(n, 1650.0)) * np.exp(-t / 0.008) + filt(r.standard_normal(n), 'bp', 4000, 2) * np.exp(-t / 0.006)
    return x / np.max(np.abs(x))


def crash(length=2.8, seed=0):
    n = N(length)
    t = np.arange(n) / SR
    r = rng(400 + seed)
    m = np.zeros(n)
    for f in _HAT_FREQS * 0.73:
        m += osc_square(np.full(n, f), r.random(), 0.5, SR)
    nz = r.standard_normal((n, 2))
    x = filt(nz, 'hp', 4000.0) * 0.8 + filt(np.stack([m, m], 1), 'bp', 7000.0, 0.5) * 0.4
    env = np.minimum(1, t / 0.002) * (0.6 * np.exp(-t / 0.25) + 0.4 * np.exp(-t / (length / 3.5)))
    x *= env[:, None]
    x = filt(x, 'lp', 14000.0)
    return tail(x / np.max(np.abs(x)), 300)


# ---------------------------------------------------------------------------- FX
def noise_riser(length, f0=250.0, f1=11000.0, seed=0, res=0.45):
    n = N(length)
    p = np.linspace(0, 1, n)
    r = rng(500 + seed)
    nz = r.standard_normal((n, 2))
    cut = f0 * (f1 / f0) ** (p ** 1.6)
    x = svf_st(nz, cut, res, 1)
    x = filt(x, 'hp', 150.0)
    env = p ** 2.2
    x *= env[:, None]
    return tail(x / np.max(np.abs(x)), 12)


def pitch_riser(length, m0=55, m1=91, seed=0):
    n = N(length)
    p = np.linspace(0, 1, n)
    f = mtof(m0 + (m1 - m0) * p ** 1.8)
    x = supersaw(f, voices=5, detune=0.3, seed=600 + seed)
    x = svf_st(x, 800 + 9000 * p ** 2, 0.2, 0)
    x = filt(x, 'hp', 250.0)
    x *= (p ** 2.5)[:, None]
    return tail(x / np.max(np.abs(x)), 12)


def reverse_crash(length=1.9, seed=0):
    c = crash(length * 1.3, seed)[: N(length)]
    c = c[::-1].copy()
    p = np.linspace(0, 1, c.shape[0])
    c *= (p ** 1.5)[:, None]
    return tail(c / np.max(np.abs(c)), 6)


def downlifter(length=3.0, seed=0):
    n = N(length)
    p = np.linspace(0, 1, n)
    r = rng(700 + seed)
    nz = r.standard_normal((n, 2))
    cut = 9000.0 * (200 / 9000.0) ** p
    x = svf_st(nz, cut, 0.4, 1)
    x *= ((1 - p) ** 1.5 * np.minimum(1, p / 0.01))[:, None]
    return x / np.max(np.abs(x))


def impact(length=3.5, seed=0):
    n = N(length)
    t = np.arange(n) / SR
    f = 32.0 + 90 * np.exp(-t / 0.06)
    boom = osc_sine(f) * np.exp(-t / 0.9) * np.minimum(1, t / 0.002)
    boom = saturate(boom, 1.6)
    r = rng(800 + seed)
    nz = filt(r.standard_normal((n, 2)), 'lp', 3500.0) * np.exp(-t / 0.18)[:, None] * 0.5
    x = stereo(boom) * 0.7 + nz
    rv = convolve_st(x * 0.3, make_ir(3.0, 0.01, 1.4, 5000, width=1.2, seed=9))
    x = x + filt(rv, 'hp', 120.0)
    return tail(x / np.max(np.abs(x)), 400)


def sub_drop(length=1.6):
    n = N(length)
    t = np.arange(n) / SR
    f = 98.0 * (24.5 / 98.0) ** (t / length)
    x = osc_sine(f) * np.minimum(1, t / 0.003) * np.exp(-t / (length * 0.45))
    return tail(saturate(x, 1.3), 200)


# ---------------------------------------------------------------------------- bass
def freq_track(notes, total, glide=0.018):
    """notes: list of (start_s, dur_s, midi, slide_from_midi_or_None, bend). Returns per-sample freq
    (holding last note) used by mono synths."""
    f = np.full(total, mtof(notes[0][2]) if notes else 100.0)
    for (s, d, m, slide, bend) in notes:
        a = N(s); b = min(total, N(s + d) + N(0.2))
        if a >= total:
            continue
        tt = np.arange(b - a) / SR
        semis = np.full(b - a, float(m))
        if slide is not None:
            semis += (slide - m) * np.exp(-tt / glide)
        if bend:
            # pitch dive at the end of the note (slap house "wobble down")
            dd = d * 0.55
            k = tt > dd
            semis[k] += bend * np.clip((tt[k] - dd) / (d - dd + 1e-6), 0, 1) ** 1.5
        f[a:b] = mtof(semis)
    return f


def slap_bass_note(midi, dur, slide=None, bend=0.0, seed=0, bright=1.0):
    """One slap bass note (mid layer, no sub). Pitch blip, FM metal, filter pluck, drive."""
    tail = 0.06
    n = N(dur + tail)
    t = np.arange(n) / SR
    semis = np.full(n, float(midi))
    semis += 12.0 * np.exp(-t / 0.010)  # the "slap": fast octave blip into the note
    if slide is not None:
        semis += (slide - midi) * np.exp(-t / 0.03)
    if bend:
        dd = dur * 0.5
        k = t > dd
        semis[k] += bend * np.clip((t[k] - dd) / (dur - dd), 0, 1) ** 1.6
    f = mtof(semis)
    r = rng(900 + seed)
    saw = osc_saw(f, r.random(), SR)
    sq = osc_square(f * 2.0, r.random(), 0.42, SR)
    idx = 2.2 * np.exp(-t / 0.06) + 0.5
    ph_m = 2 * np.pi * np.cumsum(f) / SR
    fm = np.sin(2 * ph_m * 1.0 + idx * np.sin(ph_m))
    x = 0.55 * saw + 0.30 * sq + 0.45 * fm
    cut = (500.0 + 5200.0 * bright * np.exp(-t / 0.075)) * (1 + 0.0 * t)
    x = svf(x, cut, 0.38, 0, SR)
    gate = np.clip((dur - t) / 0.012, 0, 1)
    amp = np.minimum(1, t / 0.0015) * (0.7 + 0.3 * np.exp(-t / 0.12)) * gate
    x *= amp
    x = saturate(x, 3.2, asym=0.1)
    x = filt(x, 'lp', 8500.0)
    x = filt(x, 'hp', 70.0)
    return x


def sub_line(notes, total):
    """Clean sine sub following the bass notes (one octave below the slap layer), mono."""
    out = np.zeros(total)
    for (s, d, m, slide, bend) in notes:
        a = N(s)
        n = N(d + 0.03)
        if a >= total:
            continue
        n = min(n, total - a)
        t = np.arange(n) / SR
        semis = np.full(n, float(m - 12))
        if slide is not None:
            semis += (slide - m) * np.exp(-t / 0.03)
        if bend:
            dd = d * 0.5
            k = t > dd
            semis[k] += bend * np.clip((t[k] - dd) / (d - dd), 0, 1) ** 1.6
        f = mtof(semis)
        ph0 = 0.0
        x = np.sin(ph0 + 2 * np.pi * np.cumsum(f) / SR)
        env = np.minimum(1, t / 0.004) * np.clip((d - t) / 0.015, 0, 1)
        out[a:a + n] += x * env
    out = saturate(out, 1.25)
    return filt(out, 'lp', 160.0, 0.6)


# ---------------------------------------------------------------------------- melodic
def pad_chord(midis, dur, seed=0, bright=2600.0, attack=0.35, release=0.9):
    n = N(dur + release)
    out = np.zeros((n, 2))
    for k, m in enumerate(midis):
        f = np.full(n, mtof(m))
        out += supersaw(f, voices=7, detune=0.14, seed=1000 + seed * 13 + k, spread=0.9)
    t = np.arange(n) / SR
    env = adsr(n, attack, 0.8, 0.85, release, gate=dur)
    out *= env[:, None] / np.sqrt(len(midis))
    lfo = 1 + 0.15 * np.sin(2 * np.pi * 0.25 * t + seed)
    out = svf_st(out, bright * lfo, 0.15, 0)
    out = filt(out, 'hp', 180.0)
    return out


def pluck(midi, dur, seed=0, bright=1.0, decay=0.28):
    n = N(max(min(dur, 0.6) + 0.35, decay * 6.0))
    t = np.arange(n) / SR
    f = np.full(n, mtof(midi))
    r = rng(1100 + seed)
    x = 0.6 * osc_saw(f * 1.003, r.random(), SR) + 0.6 * osc_saw(f * 0.997, r.random(), SR) + 0.35 * osc_square(f * 2, r.random(), 0.3, SR)
    cut = 450 + 6500 * bright * np.exp(-t / 0.07)
    x = svf(x, cut, 0.3, 0, SR)
    x *= np.minimum(1, t / 0.002) * np.exp(-t / decay)
    x = filt(x, 'hp', 220.0)
    return tail(x, 20)


def lead_note(midi, dur, seed=0, voices=9):
    rel = 0.18
    n = N(dur + rel)
    t = np.arange(n) / SR
    vib = 1 + 0.003 * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.25) / 0.3, 0, 1)
    f = mtof(midi) * vib
    x = supersaw(f, voices=voices, detune=0.24, seed=1200 + seed, spread=1.0)
    x += supersaw(f * 2, voices=5, detune=0.18, seed=1300 + seed, spread=0.8) * 0.35
    env = adsr(n, 0.006, 0.35, 0.75, rel, gate=dur)
    cut = 4800 + 6000 * np.exp(-t / 0.18)
    x = svf_st(x, cut, 0.12, 0)
    x *= env[:, None]
    x = filt(x, 'hp', 300.0)
    return x


def epiano_note(midi, dur, vel=1.0, seed=0):
    """Soft piano: additive partials with slight inharmonicity, hammer noise, per-partial decay."""
    f0 = mtof(midi)
    length = min(3.6, dur + 1.2)
    n = N(length)
    t = np.arange(n) / SR
    x = np.zeros(n)
    B = 0.00035
    r = rng(1400 + seed)
    for k in range(1, 14):
        fk = f0 * k * np.sqrt(1 + B * k * k)
        if fk > 16000:
            break
        a = (1.0 / k ** 1.15) * (0.55 + 0.45 * vel)
        tau = 2.2 / (1 + 0.55 * (k - 1)) * (220.0 / f0) ** 0.35
        x += a * np.sin(2 * np.pi * fk * t + r.random() * 6.28) * (0.75 * np.exp(-t / tau) + 0.25 * np.exp(-t / (tau * 4)))
    hammer = filt(r.standard_normal(n), 'bp', 2400, 0.8) * np.exp(-t / 0.004) * 0.08
    x = x + hammer
    damp = np.clip((dur + 0.25 - t) / 0.25, 0, 1) * 0.85 + 0.15
    x *= np.minimum(1, t / 0.002) * damp * np.clip((length - t) / 0.2, 0, 1)
    return x


def vocal_chop_pad(x):
    """Wide, airy treatment for a vocal fragment used as texture (no new words)."""
    return chorus(width(x, 1.4), 3.0, 14.0, 0.4, 0.5)
