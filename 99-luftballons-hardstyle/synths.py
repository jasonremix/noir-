"""ZAEVEN instruments, all synthesized (no samples). Shared with the earlier ZAEVEN remixes (Magische Zeit, Wolke 7):
hardstyle kick tuned to a root, supersaw (chords, lead), bells / music box, choir, screech, reverse bass, piano.
Added for 99 Luftballons (melodic hardstyle): bowed-string pad, cinematic drone + air, radar ping, upper synth-bass
layer, soft verse pulse kick, shaker, rim."""
import numpy as np
import pedalboard as pb
from fxlib import SR, svf, zeros, to_stereo, fade, db, pbproc, env_exp

_rng = np.random.default_rng(20261202)


def mhz(m):
    return 440.0 * 2 ** ((np.asarray(m, dtype=np.float64) - 69) / 12)


def tv(n):
    return np.arange(int(n)) / SR


# ----------------------------------------------------------------------------- kick
def hardkick(root_midi, length, drive=7.0, punch=1.0, seed=0):
    """Euphoric hardstyle kick: click + pitched punch + distorted tail on the root (one beat long).

    root_midi: the tail's fundamental (E1..D#2 window). The tail keeps a slight downward bend, its
    low end stays clean (sine) while the mids carry the distortion, and a lowpass closes over the beat."""
    rng = np.random.default_rng(1000 + seed)
    n = int(length * SR)
    t = tv(n)
    f0 = float(mhz(root_midi))
    # pitch: click (fast) -> punch (~ 220 Hz) -> tail (f0, slight bend down over the beat)
    f = (f0 * (1.0 + 0.035 * np.exp(-t / 0.12)) * (1.0 - 0.025 * t / max(length, 1e-3))
         + 2600 * np.exp(-t / 0.0021) + 260 * np.exp(-t / 0.024) * punch)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sin(ph)
    # amplitude: instant attack, punch bump, sustained tail, release at the end of the beat
    rel = np.clip((length - t) / 0.035, 0, 1) ** 1.5
    amp = (1 - np.exp(-t / 0.0003)) * (0.78 + 0.22 * np.exp(-t / 0.05)) * rel
    body = s * amp
    # distortion path: asymmetric drive -> mid band (the "hoo" of the tail)
    d = np.tanh(drive * body + 0.35 * drive * body ** 2)
    mids = svf(d, 95, "hp", poles=2)[:, 0]
    mids = svf(mids, 9000 * np.exp(-t / 0.12) + 2600, "lp", q=0.9, poles=2)[:, 0]   # darker as the tail runs
    formant = svf(d, 520, "bp", q=2.2, poles=2)[:, 0] * 0.55          # tonal growl
    hard = np.sign(body) * np.abs(np.tanh(3 * drive * body)) ** 0.7
    crunch = svf(hard, 1100.0, "hp", poles=2)[:, 0]
    crunch = svf(crunch, 3400 + 2500 * np.exp(-t / 0.05), "lp", poles=2)[:, 0] * 0.22 * np.clip(t / 0.01, 0, 1)
    sub = np.sin(ph) * amp * np.clip(t / 0.004, 0, 1)                 # clean low end
    sub = svf(sub, 110, "lp", poles=2)[:, 0]
    click = svf(rng.standard_normal(n), 2500, "hp", poles=2)[:, 0] * np.exp(-t / 0.0011) * 0.5
    octave = np.tanh(2.5 * np.sin(2 * ph + 0.6) * amp) * np.clip(t / 0.006, 0, 1) * 0.42   # even harmonic: body of the tone
    x = 0.95 * sub + 0.62 * mids + formant + 2.8 * crunch + octave + click
    x = np.tanh(1.3 * x) / np.tanh(1.3)
    x *= rel
    x = fade(to_stereo(x), 0.0, 0.004)
    return x / (np.abs(x).max() + 1e-9)


# ----------------------------------------------------------------------------- saws
def supersaw(freq, n, voices=7, detune=0.16, seed=0):
    """Supersaw from a per-sample frequency curve (Hz): stereo spread, random phases (seeded)."""
    rng = np.random.default_rng(seed)
    out = zeros(n)
    freq = np.broadcast_to(np.asarray(freq, dtype=np.float64), (int(n),))
    for v in range(voices):
        d = (v - (voices - 1) / 2) / ((voices - 1) / 2) * detune
        ph = (np.cumsum(freq * 2 ** (d / 12) / SR) + rng.uniform()) % 1.0
        s = 2 * ph - 1
        pan = v / (voices - 1)
        out[:, 0] += s * (1 - 0.75 * pan)
        out[:, 1] += s * (0.25 + 0.75 * pan)
    return out / voices


def saw_chord(notes, length, voices=7, detune=0.17, attack=0.004, release=0.03, seed=0):
    n = int(length * SR)
    x = zeros(n)
    for j, m in enumerate(notes):
        x += supersaw(mhz(m), n, voices, detune, seed=seed * 31 + j)
    return fade(x / len(notes), attack, release)


def pluck_chord(notes, length, cutoff=5200, decay=0.16, seed=0):
    n = int(length * SR)
    t = tv(n)
    x = zeros(n)
    for j, m in enumerate(notes):
        x += supersaw(mhz(m), n, 5, 0.12, seed=seed * 17 + j)
    fc = 300 + cutoff * np.exp(-t / decay)
    x = svf(x, fc, "lp", q=1.1, poles=2) * np.exp(-t / (decay * 2.2))[:, None]
    return fade(x / len(notes), 0.001, 0.02)


# ----------------------------------------------------------------------------- winter colours
def bell(m, dur=1.4, bright=1.0, decay=0.6):
    """Glockenspiel / music box: FM tine + inharmonic bar partials (mono)."""
    n = int(dur * SR)
    t = tv(n)
    f = float(mhz(m))
    mod = bright * 1.8 * np.exp(-t / 0.08) * np.sin(2 * np.pi * f * 3.5 * t)
    x = np.sin(2 * np.pi * f * t + mod) * np.exp(-t / decay)
    x += 0.32 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.14)
    x += 0.14 * np.sin(2 * np.pi * f * 5.40 * t) * np.exp(-t / 0.05)
    x += 0.06 * np.sin(2 * np.pi * f * 8.93 * t) * np.exp(-t / 0.03)
    return x * (1 - np.exp(-t / 0.0005)) * np.clip((dur - t) / 0.05, 0, 1)


def music_box(m, dur=1.8):
    """Softer, longer comb tine (pure partials + a little detune)."""
    n = int(dur * SR)
    t = tv(n)
    f = float(mhz(m))
    x = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.9)
    x += 0.4 * np.sin(2 * np.pi * f * 1.003 * 2 * t) * np.exp(-t / 0.35)
    x += 0.12 * np.sin(2 * np.pi * f * 4.2 * t) * np.exp(-t / 0.06)
    return x * (1 - np.exp(-t / 0.0008)) * np.clip((dur - t) / 0.06, 0, 1)


def sleigh(accent=1.0, dur=0.28, k=14, seed=0):
    """Sleigh bells: a cluster of tiny jingles + a noise shake (stereo)."""
    rng = np.random.default_rng(5000 + seed)
    n = int(dur * SR)
    t = tv(n)
    x = zeros(n)
    for _ in range(k):
        t0 = abs(rng.normal(0, 0.009))
        f = rng.uniform(4200, 10500)
        m = t >= t0
        tt = t[m] - t0
        s = np.sin(2 * np.pi * f * tt + rng.uniform(0, 6)) * np.exp(-tt / rng.uniform(0.02, 0.08)) * rng.uniform(0.3, 1)
        p = rng.uniform(0.15, 0.85)
        x[m, 0] += s * (1 - p)
        x[m, 1] += s * p
    nz = svf(_rng.standard_normal((n, 2)), 6500, "hp", poles=2) * np.exp(-t / 0.02)[:, None] * 0.35
    return (x / np.sqrt(k) + nz) * accent


def church_bell(m, dur=6.0, seed=0):
    """Tuned church bell: hum, prime, minor third, fifth, nominal + upper partials, long decays (stereo)."""
    rng = np.random.default_rng(7000 + seed)
    n = int(dur * SR)
    t = tv(n)
    f = float(mhz(m))
    parts = [(0.5, 0.3, 4.5), (1.0, 0.9, 3.2), (1.2, 0.6, 2.4), (1.5, 0.35, 1.8), (2.0, 0.75, 2.0),
             (2.5, 0.25, 1.1), (2.67, 0.2, 0.9), (3.0, 0.22, 0.8), (4.2, 0.14, 0.5), (5.4, 0.08, 0.3)]
    x = zeros(n)
    for r, a, d in parts:
        beat = rng.uniform(0.4, 1.6)                       # slow beating of the split partials
        ph = rng.uniform(0, 2 * np.pi, 2)
        x[:, 0] += a * np.sin(2 * np.pi * f * r * t + ph[0]) * np.exp(-t / d) * (1 + 0.15 * np.sin(2 * np.pi * beat * t))
        x[:, 1] += a * np.sin(2 * np.pi * f * r * 1.0007 * t + ph[1]) * np.exp(-t / d) * (1 + 0.15 * np.cos(2 * np.pi * beat * t))
    strike = svf(rng.standard_normal((n, 2)), 1800, "bp", q=0.8, poles=2) * np.exp(-t / 0.012)[:, None] * 0.6
    x = (x + strike) * (1 - np.exp(-t / 0.002))[:, None]
    return x / (np.abs(x).max() + 1e-9)


FORMANTS_A = [(800, 1.0, 6), (1150, 0.6, 7), (2900, 0.25, 9), (3900, 0.12, 10)]
FORMANTS_O = [(450, 1.0, 6), (800, 0.45, 7), (2830, 0.12, 9)]


def choir(notes, length, vowel="a", attack=0.35, release=0.6, seed=0):
    """Choir pad: vibrato saw ensemble through vowel formants (stereo)."""
    n = int(length * SR)
    t = tv(n)
    src = zeros(n)
    for j, m in enumerate(notes):
        for v in range(4):
            vib = 1 + 0.006 * np.sin(2 * np.pi * (4.6 + 0.37 * v + 0.2 * j) * t + v * 1.7)
            src += supersaw(mhz(m) * vib * 2 ** ((v - 1.5) * 0.08 / 12), n, 3, 0.05, seed=seed * 101 + j * 7 + v)
    src /= len(notes) * 2
    out = zeros(n)
    for fc, g, q in (FORMANTS_A if vowel == "a" else FORMANTS_O):
        out += g * svf(src, fc, "bp", q=q, poles=2)
    out = svf(out, 120, "hp", poles=2)
    return fade(out / (np.abs(out).max() + 1e-9), attack, release)


def wind(length, seed=0, lo=250, hi=1400):
    """Winter wind: two band-passed noise layers with slow seeded gusts (stereo)."""
    rng = np.random.default_rng(9000 + seed)
    n = int(length * SR)
    t = tv(n)
    gust = np.zeros(n)
    for k in range(4):
        gust += np.sin(2 * np.pi * rng.uniform(0.05, 0.23) * t + rng.uniform(0, 6)) / (k + 1)
    gust = (gust - gust.min()) / (gust.max() - gust.min() + 1e-9)
    fc = lo * (hi / lo) ** gust
    x = svf(rng.standard_normal((n, 2)), fc, "bp", q=3.5, poles=2)
    x += 0.5 * svf(rng.standard_normal((n, 2)), fc * 2.7, "bp", q=6.0, poles=2)
    x *= (0.35 + 0.65 * gust)[:, None]
    return x / (np.abs(x).max() + 1e-9)


def ice_shimmer(length, notes, seed=0, g0=-30, g1=-8):
    """Rising cloud of tiny high bells (ice crystals) - a winter riser."""
    rng = np.random.default_rng(11000 + seed)
    n = int(length * SR)
    x = zeros(n)
    k = int(length * 26)
    for i in range(k):
        p = (i / k) ** 0.6
        a = int(p * (n - 1))
        m = rng.choice(notes) + 12 * rng.integers(1, 3)
        b = bell(m, 0.5, 0.6, 0.15)
        pan = rng.uniform(0.1, 0.9)
        L = min(len(b), n - a)
        x[a:a + L, 0] += b[:L] * (1 - pan)
        x[a:a + L, 1] += b[:L] * pan
    x /= np.abs(x).max() + 1e-9
    return x * db(np.linspace(g0, g1, n))[:, None]


def screech(midi_curve, n, seed=0):
    """Frosty screech: hard-synced, distorted saw stack with a vowel-ish band (for the lead drop)."""
    f = mhz(midi_curve)
    x = supersaw(f, n, 5, 0.25, seed=seed) + 0.6 * supersaw(f * 2.01, n, 3, 0.3, seed=seed + 1)
    x = pbproc(x, pb.Pedalboard([pb.Distortion(drive_db=22), pb.HighpassFilter(500)]))
    x = svf(x, 2600, "bp", q=1.6, poles=2) * 1.5 + svf(x, 6000, "lp", poles=2) * 0.4
    return x / (np.abs(x).max() + 1e-9)


# ----------------------------------------------------------------------------- love hardstyle / hardtekk additions
def tekk_kick(root_midi, length=0.2, drive=5.5, seed=0):
    """Hardtekk kick: fast pitch drop into a short tuned tail, driven hard, gated short (rolling bass sits after it)."""
    rng = np.random.default_rng(3000 + seed)
    n = int(length * SR)
    t = tv(n)
    f0 = float(mhz(root_midi))
    f = f0 + 480 * np.exp(-t / 0.008) + 120 * np.exp(-t / 0.045)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * (1 - np.exp(-t / 0.0006))
    x = np.tanh(drive * body * np.exp(-t / 0.12)) / np.tanh(drive)
    x *= np.exp(-np.maximum(t - 0.6 * length, 0) / 0.02)
    click = svf(rng.standard_normal(n) * np.exp(-t / 0.0022), 1800, "hp", poles=2)[:, 0] * 0.45
    tok = np.sin(2 * np.pi * 1450 * t) * np.exp(-t / 0.005) * 0.35
    x = np.tanh(1.4 * (x + click + tok)) / np.tanh(1.4)
    x = fade(to_stereo(x), 0.0, 0.006)
    return x / (np.abs(x).max() + 1e-9)


def roll_note(m, length=0.085, cutoff=2600):
    """One 16th of a rolling tekk bass: saw + pulse, plucked low-pass, a little drive (mono -> stereo)."""
    n = int(length * SR)
    t = tv(n)
    f = float(mhz(m))
    ph = (f * t) % 1.0
    saw = 2 * ph - 1
    pulse = np.where(ph < 0.5, 1.0, -1.0)
    raw = 0.6 * saw + 0.25 * pulse
    bright = svf(raw, cutoff, "lp", poles=2)[:, 0] * np.exp(-t / 0.012)
    dark = svf(raw, 520, "lp", poles=2)[:, 0]
    env = np.clip(t / 0.0015, 0, 1) * (0.55 + 0.45 * np.exp(-t / 0.05)) * np.clip((length - t) / 0.018, 0, 1)
    x = np.tanh(2.2 * (bright * 0.8 + dark) * env) * 0.8
    return to_stereo(x)


def reverse_bass(root_midi, length, drive=6.0, seed=0):
    """Hardstyle reverse bass: a distorted tail on the root that swells up towards the next kick (offbeat)."""
    n = int(length * SR)
    t = tv(n)
    f0 = float(mhz(root_midi))
    ph = 2 * np.pi * f0 * t * (1 + 0.012 * (t / max(length, 1e-3)))
    body = np.sin(ph)
    env = (t / length) ** 1.8 * np.clip((length - t) / 0.012, 0, 1)
    d = np.tanh(drive * body * env + 0.3 * drive * (body * env) ** 2)
    mids = svf(d, 90, "hp", poles=2)[:, 0]
    mids = svf(mids, 600 + 3600 * (t / length) ** 2, "lp", q=1.1, poles=2)[:, 0]
    sub = svf(body * env, 110, "lp", poles=2)[:, 0]
    x = 0.9 * sub + 0.7 * mids
    x = fade(to_stereo(x), 0.002, 0.004)
    return x / (np.abs(x).max() + 1e-9)


def piano(m, dur=2.0, vel=1.0, seed=0):
    """Soft piano-ish tone: inharmonic partials with per-partial decay, hammer thump, slight stereo detune."""
    rng = np.random.default_rng(13000 + seed)
    n = int(dur * SR)
    t = tv(n)
    f = float(mhz(m))
    B = 0.0004
    x = zeros(n)
    bright = 0.6 + 0.4 * vel
    for k in range(1, 13):
        fk = f * k * np.sqrt(1 + B * k * k)
        if fk > 16000:
            break
        a = (1.0 / k ** 1.1) * (bright ** (k - 1))
        dec = 2.6 / (1 + 0.45 * (k - 1)) * (1.0 if m < 72 else 0.7)
        ph = rng.uniform(0, 2 * np.pi, 2)
        e = np.exp(-t / dec) * (0.75 + 0.25 * np.exp(-t / 0.25))
        x[:, 0] += a * np.sin(2 * np.pi * fk * t + ph[0]) * e
        x[:, 1] += a * np.sin(2 * np.pi * fk * 1.0006 * t + ph[1]) * e
    ham = svf(rng.standard_normal((n, 2)), 2200, "bp", q=0.7, poles=2) * np.exp(-t / 0.006)[:, None] * 0.25
    x = (x + ham) * (1 - np.exp(-t / 0.0015))[:, None] * np.clip((dur - t) / 0.08, 0, 1)[:, None]
    return x / (np.abs(x).max() + 1e-9) * vel


def heartbeat(length=0.9, f0=48.0):
    """Heartbeat 'lub-dub': two soft low thumps (intro / love colour)."""
    n = int(length * SR)
    t = tv(n)
    x = np.zeros(n)
    for t0, g in ((0.0, 1.0), (0.24, 0.7)):
        tt = np.clip(t - t0, 0, None)
        on = t >= t0
        f = f0 * (1 + 0.8 * np.exp(-tt / 0.02))
        s = np.sin(2 * np.pi * np.cumsum(f * on) / SR) * np.exp(-tt / 0.09) * on * g
        x += s
    x = svf(np.tanh(1.8 * x), 180, "lp", poles=2)[:, 0]
    return to_stereo(x / (np.abs(x).max() + 1e-9))


def sparkle(length, notes, seed=0, density=18, g0=-30, g1=-8):
    """Cloud of soft high bell tones rising in density - an airy 'Wolke' riser."""
    rng = np.random.default_rng(15000 + seed)
    n = int(length * SR)
    x = zeros(n)
    k = int(length * density)
    for i in range(k):
        p = (i / max(1, k)) ** 0.7
        a = int(p * (n - 1))
        mm = rng.choice(notes) + 12 * rng.integers(1, 3)
        b = bell(mm, 0.6, 0.5, 0.18)
        pan = rng.uniform(0.1, 0.9)
        L = min(len(b), n - a)
        x[a:a + L, 0] += b[:L] * (1 - pan)
        x[a:a + L, 1] += b[:L] * pan
    x /= np.abs(x).max() + 1e-9
    return x * db(np.linspace(g0, g1, n))[:, None]


# ----------------------------------------------------------------------------- 99 Luftballons: melodic / cinematic
def strings(notes, length, attack=0.6, release=0.9, bright=2600, seed=0):
    """Bowed-string ensemble pad: per note 6 slightly detuned saws with individual slow vibrato, a soft bow-noise
    layer, a body resonance around 450 Hz and a gentle lowpass (stereo)."""
    rng = np.random.default_rng(17000 + seed)
    n = int(length * SR)
    t = tv(n)
    x = zeros(n)
    for j, m in enumerate(notes):
        f = float(mhz(m))
        for v in range(6):
            rate = rng.uniform(4.4, 5.6)
            vib = 1 + 0.0045 * np.sin(2 * np.pi * rate * t + rng.uniform(0, 6)) * np.clip(t / 0.8, 0, 1)
            det = 2 ** (rng.uniform(-0.09, 0.09) / 12)
            ph = (np.cumsum(f * det * vib / SR) + rng.uniform()) % 1.0
            s = 2 * ph - 1
            p = rng.uniform(0.1, 0.9)
            x[:, 0] += s * (1 - p)
            x[:, 1] += s * p
    x /= max(1, len(notes) * 6)
    bow = svf(rng.standard_normal((n, 2)), 3500, "bp", q=0.8, poles=2) * 0.035
    x = svf(x + bow, bright, "lp", q=0.6, poles=4)
    x = x + 0.35 * svf(x, 450, "bp", q=1.2, poles=2)
    x = svf(x, 110, "hp", poles=2)
    return fade(x / (np.abs(x).max() + 1e-9), attack, release)


def drone(root_midi, length, seed=0):
    """Cinematic low drone: root + fifth + octave, slowly beating saws through a breathing lowpass (stereo)."""
    rng = np.random.default_rng(19000 + seed)
    n = int(length * SR)
    t = tv(n)
    x = zeros(n)
    for iv, a in ((0, 1.0), (7, 0.55), (12, 0.45), (19, 0.18)):
        x += a * supersaw(mhz(root_midi + iv), n, 3, 0.06, seed=seed * 7 + iv)
    lfo = 0.5 + 0.5 * np.sin(2 * np.pi * rng.uniform(0.05, 0.09) * t + rng.uniform(0, 6))
    x = svf(x, 180 + 520 * lfo, "lp", q=0.9, poles=4)
    sub = np.sin(2 * np.pi * float(mhz(root_midi)) * t)
    x = x + 0.5 * to_stereo(sub)
    return fade(x / (np.abs(x).max() + 1e-9), 2.0, 2.5)


def air(length, seed=0, lo=900, hi=5200):
    """High filtered 'air' noise with slow movement - the space around the intro and the breakdown (stereo)."""
    rng = np.random.default_rng(21000 + seed)
    n = int(length * SR)
    t = tv(n)
    g = np.zeros(n)
    for k in range(3):
        g += np.sin(2 * np.pi * rng.uniform(0.04, 0.15) * t + rng.uniform(0, 6)) / (k + 1)
    g = (g - g.min()) / (g.max() - g.min() + 1e-9)
    x = svf(rng.standard_normal((n, 2)), lo * (hi / lo) ** g, "bp", q=1.4, poles=2)
    x *= (0.5 + 0.5 * g)[:, None]
    return fade(x / (np.abs(x).max() + 1e-9), 1.5, 1.5)


def radar_ping(m=88, dur=2.4):
    """Sonar / radar ping: a pure tone with a soft attack and a long, slightly falling decay (mono)."""
    n = int(dur * SR)
    t = tv(n)
    f = float(mhz(m)) * (1 - 0.004 * t)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.45) * (1 - np.exp(-t / 0.004))
    x += 0.25 * np.sin(2 * np.pi * np.cumsum(2.01 * f) / SR) * np.exp(-t / 0.12)
    return x / (np.abs(x).max() + 1e-9)


def synth_bass(root_midi, length, cutoff=1800, seed=0):
    """Upper synth-bass layer for the drops: detuned saws one octave over the kick root, highpassed at 180 Hz so the
    low end stays with the kick (stereo, wide)."""
    n = int(length * SR)
    t = tv(n)
    f = mhz(root_midi + 12)
    x = supersaw(f, n, 5, 0.22, seed=seed) + 0.6 * supersaw(f * 2, n, 3, 0.18, seed=seed + 5)
    x = svf(x, cutoff * (0.55 + 0.45 * np.exp(-t / 0.18)), "lp", q=1.0, poles=2)
    x = svf(x, 180, "hp", poles=2)
    x = np.tanh(1.8 * x / (np.abs(x).max() + 1e-9))
    return fade(x, 0.003, 0.02)


def pulse_kick(length=0.35, f0=52.0):
    """Soft verse pulse: a short round low thump without distortion (stereo)."""
    n = int(length * SR)
    t = tv(n)
    f = f0 * (1 + 2.2 * np.exp(-t / 0.018))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.11) * (1 - np.exp(-t / 0.0008))
    x += 0.15 * svf(_rng.standard_normal(n), 3000, "hp", poles=2)[:, 0] * np.exp(-t / 0.002)
    x = np.tanh(1.4 * x)
    return fade(to_stereo(x / (np.abs(x).max() + 1e-9)), 0, 0.02)


def shaker(length=0.07, seed=0):
    rng = np.random.default_rng(23000 + seed)
    n = int(length * SR)
    t = tv(n)
    x = svf(rng.standard_normal((n, 2)), 6500, "hp", poles=4) * (np.clip(t / 0.012, 0, 1) * np.exp(-t / 0.025))[:, None]
    return x / (np.abs(x).max() + 1e-9)


def rim(length=0.08):
    n = int(length * SR)
    t = tv(n)
    x = np.sin(2 * np.pi * 1750 * t) * np.exp(-t / 0.008) + 0.6 * np.sin(2 * np.pi * 820 * t) * np.exp(-t / 0.012)
    x += 0.4 * svf(_rng.standard_normal(n), 2500, "bp", q=1.0, poles=2)[:, 0] * np.exp(-t / 0.006)
    return to_stereo(x / (np.abs(x).max() + 1e-9))
