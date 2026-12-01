# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""ZAEVEN – 2027 Tour (YouTube film): the full-length score, composed in code, and its beat grid.

    MOTION_REEL_SKILL=<skill> uv run audio/score.py        (from the film folder)

144 BPM, 4/4, 864 beats = 216 bars = 360.0 s (6:00), F minor. Dark hard techno, the teaser's motifs
(clock, heartbeat, pluck question, stabs, the four-note riff) grown into a full arrangement.

  b0-96     INTRO     "Jason Remix": drone, clock on every beat, half-time heartbeat, the pluck question.
  b96-128   BUILD 1   the stroke becomes the Z: a muffled kick under the drone.
  b128-256  BUILD 2   the letters: the kick opens up, claps, hats, then roll + riser, two beats of silence.
  b256-384  DROP 1    ZAEVEN: distorted kick, rumble, 16th hats, stabs; the riff from b320.
  b384-448  BREAK     2027: no kick, pads Fm-Db-Ab-Eb, the riff slowed to a melody, heartbeat, riser.
  b448-640  TOUR      twelve cities, one every 16 beats: a big stab on each arrival, fills every 64 beats.
  b640-704  OVERVIEW  all twelve: kick filtered down, pads, roll + riser, half a beat of silence.
  b704-800  FINALE    everything at once, the riff throughout.
  b800-864  END       one impact, then drone + heartbeat to the last frame.

Writes audio/music.wav (48 kHz stereo, peak -3 dBFS; mix.mjs masters) and beats.json (measured on a
tick stem with an onset on every beat).
"""
import json
import os
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal


def _skill_dir():
    if os.environ.get("MOTION_REEL_SKILL"):
        return Path(os.environ["MOTION_REEL_SKILL"])
    found = sorted((Path.home() / ".claude/plugins").glob("**/skills/motion-reel/scripts/dsp.py"))
    if found:
        return found[-1].parent.parent
    sys.exit("set MOTION_REEL_SKILL to the folder that holds the motion-reel SKILL.md")


sys.path.insert(0, str(_skill_dir() / "scripts"))
from dsp import *  # noqa: E402,F403
import dsp  # noqa: E402

HERE = Path(__file__).resolve().parent
FILM = HERE.parent
BPM = 144
BEAT = 60 / BPM
TOTAL = 864
DUR = TOTAL * BEAT
N = int(round(SR * DUR))
seed(20270202)

SECTIONS = [("intro", 0), ("build1", 96), ("build2", 128), ("drop1", 256), ("break", 384), ("tour", 448),
            ("overview", 640), ("finale", 704), ("end", 800)]


def T(b):
    return b * BEAT


# ---------------------------------------------------------------- instruments (the teaser's, cached)

@lru_cache(maxsize=None)
def hard_kick(drive=4.0):
    n = int(0.38 * SR)
    t = tvec(n)
    f = 46 + 190 * np.exp(-t / 0.018) + 40 * np.exp(-t / 0.09)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22)
    click = filt(dsp.rng.standard_normal(n) * np.exp(-t / 0.0025), "bandpass", [1500, 6000]) * 0.5
    x = np.tanh(drive * (body + click)) / np.tanh(drive)
    x = filt(x, "lowpass", 9000)
    return x * (1 - np.exp(-t / 0.0007)) * np.clip((0.38 - t) / 0.02, 0, 1)


@lru_cache(maxsize=None)
def rumble(note, length=0.09):
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = np.sin(2 * np.pi * f * t) + 0.5 * saw(f, n) + 0.3 * saw(f * 2.003, n)
    x = sweep_filter(x, 140 + 900 * np.exp(-t / 0.03), "lowpass", 1.8)
    x = np.tanh(2.6 * x)
    return filt(x, "lowpass", 1400) * adsr(n, 0.002, 0.05, 0.7, 0.02)


@lru_cache(maxsize=None)
def tick(bright=1.0):
    n = int(0.06 * SR)
    t = tvec(n)
    x = sum(np.sin(2 * np.pi * f * t) * a for f, a in ((3150, 0.6), (4870, 0.4), (7210, 0.25)))
    x += filt(dsp.rng.standard_normal(n), "highpass", 6000) * 0.4
    return x * np.exp(-t / (0.008 * bright))


@lru_cache(maxsize=None)
def heartbeat(strength=1.0):
    n = int(0.3 * SR)
    t = tvec(n)
    f = 42 + 40 * np.exp(-t / 0.03)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.09) * (1 - np.exp(-t / 0.004))
    return np.tanh(1.6 * x * strength)


@lru_cache(maxsize=None)
def snare(v=0):
    n = int(0.22 * SR)
    t = tvec(n)
    x = filt(dsp.rng.standard_normal(n), "bandpass", [1200, 7000]) * np.exp(-t / 0.05)
    x += 0.6 * np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.035)
    return np.tanh(1.5 * x)


@lru_cache(maxsize=None)
def hat_c(v=0):
    return hat()


@lru_cache(maxsize=None)
def hat_o(v=0):
    return hat(open_=True)


@lru_cache(maxsize=None)
def clap_c(v=0):
    return clap(tight=True)


@lru_cache(maxsize=None)
def stab(notes, length=0.32, cutoff=2600):
    x = pad_chord(list(notes), length, (cutoff * 1.6, cutoff * 0.4), attack=0.003, release=0.08, voices=5, detune=0.22)
    return np.tanh(1.8 * x * 3) / 3


@lru_cache(maxsize=None)
def lead(note, length, glide_from=None, bright=1.0):
    n = int(length * SR)
    t = tvec(n)
    f1 = hz(note)
    f0 = hz(glide_from) if glide_from else f1
    f = f1 + (f0 - f1) * np.exp(-t / 0.04)
    ph = np.cumsum(f) / SR
    x = (2 * (ph % 1) - 1) + (2 * ((ph * 1.007) % 1) - 1)
    x = sweep_filter(x, 600 * bright + 3200 * bright * np.exp(-t / 0.12), "lowpass", 2.0)
    return np.tanh(1.4 * x) * adsr(n, 0.004, 0.1, 0.6, 0.06) * 0.5


def drone(notes, length, cutoff, attack=1.2):
    return pad_chord(notes, length, cutoff, attack=attack, release=1.5, voices=5, detune=0.08)


def pad(notes, length, cutoff):
    return pad_chord(notes, length, cutoff, attack=0.6, release=0.9, voices=5, detune=0.14)   # pad_chord pans assume 5 voices


def sine(note, length, a=0.5, r=0.5):
    n = int(length * SR)
    return np.sin(2 * np.pi * hz(note) * tvec(n)) * adsr(n, a, 0.5, 1.0, r)


def snare_roll(b0, b1, bus, g0=0.15, g1=0.7):
    b = b0
    while b < b1 - 1e-6:
        p = (b - b0) / (b1 - b0)
        step = 0.5 if p < 0.5 else (0.25 if p < 0.875 else 0.125)
        bus.add(snare(int(b * 8) % 3), b, g0 + (g1 - g0) * p ** 1.5, pan=0.08 * np.sin(b * 7))
        b += step


def fast_sidechain(hits, n, depth, release, win=0.6):
    """Kick pump, computed only in a window after each hit (dsp.sidechain is O(n * hits))."""
    g = np.ones(n)
    L = int(win * SR)
    env = 1 - depth * np.exp(-np.arange(L) / SR / release)
    for kt in hits:
        i0 = int(kt * SR)
        if i0 >= n:
            continue
        i1 = min(n, i0 + L)
        g[i0:i1] = np.minimum(g[i0:i1], env[: i1 - i0])
    return g


def lowpass_sweep(bus, b0, b1, f0, f1):
    seg = slice(int(T(b0) * SR), int(T(b1) * SR))
    fc = np.geomspace(f0, f1, seg.stop - seg.start)
    for c in range(2):
        bus.x[c, seg] = sweep_filter(bus.x[c, seg], fc, "lowpass", 0.9)


# ---------------------------------------------------------------- harmony
Fm, Db, Ab, Eb = ("F2", "C3", "Ab3", "C4"), ("Db2", "Ab2", "F3", "Ab3"), ("Ab2", "Eb3", "C4", "Eb4"), ("Eb2", "Bb2", "G3", "Bb3")
LOOP = [Fm, Fm, Db, Eb]                    # one chord per bar in the grooves
up = lambda ch: tuple(nn[:-1] + str(int(nn[-1]) + 1) for nn in ch)
root1 = lambda ch: ch[0].replace("2", "1")
RIFF = [("F4", 0, 0.5, None), ("Ab4", 0.75, 0.5, "F4"), ("C5", 1.5, 0.75, "Ab4")]


def main():
    drums, bass, music, fx, grid_bus = (Bus(DUR, BPM) for _ in range(5))
    kicks = []

    def groove(b0, b1, *, rumble_on=True, hats=True, open_hats=True, claps=True, kick_gain=1.0, kbus=None):
        for b in range(b0, b1):
            (kbus or drums).add(hard_kick(4.0), b, kick_gain)
            kicks.append(T(b))
            if claps and b % 2 == 1:
                drums.add(clap_c(b % 2), b, 0.36, pan=-0.05)
            if hats:
                for s16 in (0.25, 0.5, 0.75):
                    drums.add(hat_c(int(b * 4 + s16 * 4) % 4), b + s16, 0.13 if s16 != 0.5 else 0.2, pan=0.3 if s16 == 0.75 else -0.15)
            if open_hats and b % 2 == 0:
                drums.add(hat_o(b % 3), b + 0.5, 0.12, pan=0.1)
            if rumble_on:
                ch = LOOP[(b // 4) % 4]
                for s16, g in ((0.25, 0.55), (0.5, 0.7), (0.75, 0.55)):
                    bass.add(rumble(root1(ch)), b + s16, g)

    def riff(b0, b1, gain=0.5, bright=1.0):
        for rep, s in enumerate(range(b0, b1, 4)):
            last = ("Eb5", "Ab4") if rep % 2 else ("C5", "F4")
            for nt, off, ln, gl in RIFF:
                music.add(lead(nt, T(ln), gl, bright), s + off, gain, pan=0.1)
            music.add(lead(last[0] if rep % 4 != 3 else "F5", T(1.2), last[1], bright), s + 2.5, gain, pan=0.1)

    def pluck_q(b, bright=0.45, gain=0.32, pan=0.2):
        for nt, o in (("C5", 0), ("Ab4", 1), ("F4", 2), ("G4", 3.5)):
            music.add(ks_pluck(hz(nt), 1.6, bright=bright, buzz=0.1), b + o, gain, pan=pan)

    # ---- every beat gets a tick on the grid stem (the grid is measured, not assumed)
    for b in range(TOTAL):
        grid_bus.add(tick(), b, 1.0)

    # ---- INTRO b0-96
    music.add(drone(list(Fm[:3]), T(100), (200, 1100)), 0, 0.55)
    bass.add(sine("F1", T(96), 2.0, 0.5), 0, 0.22)
    for b in range(0, 96):
        drums.add(tick(1.4 if b % 4 == 0 else 1.0), b, 0.2 if b % 4 == 0 else 0.11, pan=0.25 if b % 2 else -0.25)
    for b in range(16, 96, 2):
        drums.add(heartbeat(1.0), b, 0.7)
        drums.add(heartbeat(0.7), b + 0.5, 0.45)
    for b in (8, 24, 40, 64, 80):
        pluck_q(b)
    fx.add(whoosh(T(2), 300, 6000, peak=0.9), 70, 0.16)
    fx.add(riser(T(8)), 88, 0.18)

    # ---- BUILD 1 b96-128: a muffled kick under the drone, the pluck brighter
    kb = Bus(DUR, BPM)
    for b in range(96, 128):
        kb.add(hard_kick(2.5), b, 0.85)
    lowpass_sweep(kb, 96, 128, 140, 520)
    drums.x += kb.x
    music.add(drone(list(Fm), T(34), (500, 1600)), 96, 0.42)
    bass.add(sine("F1", T(32), 0.3, 0.2), 96, 0.24)
    for b in range(96, 128):
        drums.add(tick(1.0), b + 0.5, 0.07, pan=0.3)
    pluck_q(104, 0.55, 0.3, -0.2)
    pluck_q(120, 0.6, 0.3, 0.2)

    # ---- BUILD 2 b128-256: the kick opens up, claps, hats, stabs; roll + riser; two beats of silence
    kb = Bus(DUR, BPM)
    for b in range(128, 254):
        kb.add(hard_kick(3.0), b, 0.9)
        if b >= 144 and b % 2 == 1:
            drums.add(clap_c(0), b, 0.3, pan=0.05)
        if b >= 160:
            drums.add(hat_c(b % 4), b + 0.5, 0.16, pan=0.2)
        if b >= 192:
            drums.add(hat_c((b + 1) % 4), b + 0.25, 0.08, pan=-0.2)
            drums.add(hat_c((b + 2) % 4), b + 0.75, 0.08, pan=0.3)
    lowpass_sweep(kb, 128, 254, 520, 9000)
    drums.x += kb.x
    music.add(drone(list(Fm), T(128), (800, 6000)), 128, 0.36)
    bass.add(sine("F1", T(126), 0.3, 0.05), 128, 0.26)
    for bar in range(44, 63, 2):              # filtered stab every second bar from b176
        music.add(stab(up(LOOP[bar % 4]), 0.25, 900 + 120 * (bar - 44)), bar * 4 + 1.5, 0.35)
    for b in (136, 152, 168, 184, 200, 216):
        pluck_q(b, 0.7, 0.24, 0.2 if b % 32 else -0.2)
    snare_roll(224, 253.5, drums, 0.06, 0.55)
    fx.add(riser(T(30)), 224, 0.36)

    # ---- DROP 1 b256-384
    groove(256, 384)
    drums.add(crash(2.4), 256, 0.36)
    drums.add(crash(2.0), 320, 0.26)
    bass.add(sub_drop(1.4, 80, 32), 256, 0.85)
    for bar in range(64, 96):
        ch = up(LOOP[bar % 4])
        music.add(stab(ch, 0.3), bar * 4 + 1.5, 0.5, pan=-0.15)
        music.add(stab(ch, 0.22), bar * 4 + 3.0, 0.42, pan=0.15)
    riff(320, 384)
    snare_roll(316, 320, drums, 0.08, 0.4)
    snare_roll(376, 384, drums, 0.08, 0.5)
    music.add(drone(list(Fm), T(128), (900, 1600)), 256, 0.2)

    # ---- BREAK b384-448: pads, the riff as a slow melody, heartbeat, riser into the tour
    drums.add(crash(3.0), 384, 0.3)
    bass.add(sub_drop(2.0, 70, 30), 384, 0.7)
    for i, ch in enumerate([Fm, Db, Ab, Eb, Fm, Db, Ab, Eb]):
        b = 384 + i * 8
        music.add(pad(list(ch), T(8.5), (500 + 260 * i, 900 + 400 * i)), b, 0.5)
        bass.add(sine(ch[0].replace("2", "1"), T(8), 0.2, 0.3), b, 0.26)
    for nt, b, ln in (("F4", 392, 3), ("Ab4", 395, 1), ("C5", 396, 4), ("Db5", 404, 4), ("C5", 408, 3), ("Ab4", 411, 1),
                      ("F4", 412, 4), ("Eb4", 420, 4), ("F4", 424, 3), ("Ab4", 427, 1), ("C5", 428, 4), ("Eb5", 436, 2), ("F5", 438, 2)):
        music.add(lead(nt, T(ln), None, 0.6), b, 0.32, pan=-0.1)
    for b in range(392, 440, 2):
        drums.add(heartbeat(0.9), b, 0.55)
        drums.add(heartbeat(0.6), b + 0.5, 0.35)
    for b in range(384, 448):
        drums.add(tick(1.0), b, 0.08, pan=0.25 if b % 2 else -0.25)
    snare_roll(440, 448, drums, 0.06, 0.5)
    fx.add(riser(T(16)), 432, 0.34)

    # ---- TOUR b448-640: one city every 16 beats, a big stab on each arrival
    groove(448, 640)
    drums.add(crash(2.4), 448, 0.34)
    bass.add(sub_drop(1.2, 80, 34), 448, 0.7)
    for i in range(12):
        b = 448 + 16 * i
        ch = up(LOOP[(b // 4) % 4])
        music.add(stab(ch, 0.7, 3600), b, 0.6)
        music.add(stab(ch, 0.22), b + 6.5, 0.3, pan=0.2)
        music.add(stab(ch, 0.22), b + 10.5, 0.3, pan=-0.2)
        music.add(stab(ch, 0.3), b + 14, 0.34)
    for b in (508, 572):
        snare_roll(b, b + 4, drums, 0.08, 0.45)
    drums.add(crash(2.0), 512, 0.22)
    drums.add(crash(2.0), 576, 0.26)
    riff(576, 640, 0.42, 0.85)
    snare_roll(636, 640, drums, 0.08, 0.5)

    # ---- OVERVIEW b640-704: the kick filtered down, pads, roll + riser, half a beat of silence
    kb = Bus(DUR, BPM)
    for b in range(640, 703):
        kb.add(hard_kick(3.5), b, 0.9)
        kicks.append(T(b))
        drums.add(hat_c(b % 4), b + 0.5, 0.14, pan=0.2)
    lowpass_sweep(kb, 640, 703, 700, 220)
    drums.x += kb.x
    for i, ch in enumerate([Fm, Db, Ab, Eb, Fm, Db, Ab, Eb]):
        music.add(pad(list(ch), T(8.5), (700, 1400 + 300 * i)), 640 + 8 * i, 0.42)
        bass.add(sine(ch[0].replace("2", "1"), T(8), 0.1, 0.2), 640 + 8 * i, 0.3)
    for b in range(640, 688, 4):
        music.add(stab(up(Fm), 0.18, 1600), b + 2.5, 0.22, pan=0.25)
    snare_roll(688, 703.5, drums, 0.06, 0.55)
    fx.add(riser(T(15.5)), 688, 0.36)

    # ---- FINALE b704-800: everything, the riff throughout
    groove(704, 800)
    drums.add(crash(2.6), 704, 0.38)
    drums.add(crash(2.0), 736, 0.26)
    drums.add(crash(2.0), 768, 0.26)
    bass.add(sub_drop(1.4, 80, 32), 704, 0.85)
    for bar in range(176, 200):
        ch = up(LOOP[bar % 4])
        music.add(stab(ch, 0.3), bar * 4 + 1.5, 0.48, pan=-0.15)
        music.add(stab(ch, 0.22), bar * 4 + 3.0, 0.4, pan=0.15)
    riff(704, 800, 0.5, 1.1)
    music.add(drone(list(Fm), T(96), (1200, 2400)), 704, 0.18)
    snare_roll(764, 768, drums, 0.08, 0.45)
    snare_roll(792, 800, drums, 0.08, 0.55)

    # ---- END b800-864
    drums.add(hard_kick(5.0), 800, 1.0)
    kicks.append(T(800))
    drums.add(crash(4.0), 800, 0.42)
    bass.add(sub_drop(2.6, 70, 30), 800, 0.9)
    music.add(stab(("F3", "C4", "Ab4", "C5"), 1.8, 2200), 800, 0.55)
    music.add(drone(list(Fm[:3]), T(64), (1500, 220)), 800, 0.5)
    for b in range(800, 864):
        drums.add(tick(0.8), b, 0.06 if b < 848 else 0.035, pan=0.25 if b % 2 else -0.25)
    for b in range(808, 856, 8):
        g = 0.62 - 0.06 * ((b - 808) / 8)
        drums.add(heartbeat(0.9), b, g)
        drums.add(heartbeat(0.6), b + 0.5, g * 0.65)
    pluck_q(832, 0.4, 0.22)

    # ---- mix
    n_all = bass.x.shape[1]
    pump = fast_sidechain(kicks, n_all, 0.6, 0.09)
    pump_soft = fast_sidechain(kicks, n_all, 0.35, 0.12)
    ir = reverb_ir(2.6, 0.7)
    wet_src = music.x * 0.5 + fx.x * 0.3 + drums.x * 0.04
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[: wet_src.shape[1]] for c in range(2)])
    bed = drums.x * 0.9 + bass.x * pump * 0.85 + music.x * pump_soft * 0.7 + fx.x * 0.7 + wet * 0.35
    bed = np.stack([filt(ch, "highpass", 26) for ch in bed])[:, :N]
    for sb, eb, g0 in ((254, 256, 0.18), (703.5, 704, 0.22)):        # the silences before the drops
        a, b = int(T(sb) * SR), int(T(eb) * SR)
        bed[:, a:b] *= np.linspace(g0, 0.04, b - a)
    bed /= np.abs(bed).max() + 1e-9
    bed *= 10 ** (-3 / 20)
    fade = int(1.5 * SR)
    bed[:, -fade:] *= np.linspace(1, 0, fade) ** 2
    sf.write(HERE / "music.wav", bed.T.astype(np.float32), SR, subtype="PCM_24")

    # ---- the grid: free the stems first (6 min of stereo float64 buses is several GB), then measure the
    # tick stem at half rate (the ticks sit at 3-7 kHz, well inside 12 kHz)
    import gc
    mono = bed.mean(axis=0)
    grid_src = signal.resample_poly(grid_bus.x[:, :N].mean(axis=0), 1, 2)
    del drums, bass, music, fx, grid_bus, wet, wet_src, pump, pump_soft, bed
    gc.collect()
    grid = measure_beats(grid_src, SR // 2, BPM, n_beats=TOTAL + 1)
    bar_s = 4 * grid["period"]
    grid.update({
        "designed_bpm": BPM,
        "downbeats": grid["beats"][::4],
        "sections": [{"name": nm, "beat": b} for nm, b in SECTIONS],
        "bar_energy": [round(float(np.sqrt(np.mean(mono[max(0, int((grid["offset"] + i * bar_s) * SR)):int((grid["offset"] + (i + 1) * bar_s) * SR)] ** 2) + 1e-12)), 4)
                       for i in range(TOTAL // 4)],
        "source": "zaeven-tour-film/audio/score.py, measured on the beat-tick stem (librosa beat_track + onsets, linear fit)",
    })
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print(f"beats: {grid['bpm']} bpm, offset {grid['offset'] * 1000:.1f} ms, "
          f"{grid['fit_inliers']}/{len(grid['detected'])} inliers, fit rms {grid['fit_residual_ms']} ms")
    e = grid["bar_energy"]
    for nm, b in SECTIONS:
        print(f"  {nm:9s} b{b:4d}  bar energy {np.mean(e[b // 4:b // 4 + 8]):.3f}")


if __name__ == "__main__":
    main()
