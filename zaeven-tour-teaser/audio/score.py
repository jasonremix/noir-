# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""ZAEVEN – 2027 Tour teaser: the score, composed in code, and the beat grid it is measured on.

    MOTION_REEL_SKILL=<skill> uv run audio/score.py        (from the film folder)

144 BPM, 4/4, 144 beats = 36 bars = 60.0 s, F minor. Dark hard techno.

  b0-32    INTRO   "Jason Remix": drone, a clock ticking on every beat, a half-time heartbeat.
  b32-64   BUILD   the change: a low-passed kick that opens up, claps, a snare roll and a riser.
                   Half a beat of silence before the drop.
  b64-96   DROP    ZAEVEN: distorted kick, rolling rumble, 16th hats, off-beat stabs, the lead.
  b96-128  CITIES  the tour list: the groove keeps running, one stab per city, a fill into the end.
  b128-144 END     the end card: one impact, the groove stops, drone + heartbeat to the last frame.

Writes audio/music.wav (48 kHz stereo, peak -3 dBFS; mix.mjs masters) and beats.json (measured on the
drum stem, which has an onset on every beat from frame 0).
"""
import json
import os
import sys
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
DUR = 60.0
N = int(SR * DUR)
seed(20270201)

SECTIONS = [("intro", 0), ("build", 32), ("drop", 64), ("cities", 96), ("end", 128)]


def T(b):
    return b * BEAT


# ---------------------------------------------------------------- instruments

def hard_kick(drive=4.0):
    """Hard-techno kick: fast pitch dive into a long distorted body, plus a click on top."""
    n = int(0.38 * SR)
    t = tvec(n)
    f = 46 + 190 * np.exp(-t / 0.018) + 40 * np.exp(-t / 0.09)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22)
    click = filt(dsp.rng.standard_normal(n) * np.exp(-t / 0.0025), "bandpass", [1500, 6000]) * 0.5
    x = np.tanh(drive * (body + click)) / np.tanh(drive)
    x = filt(x, "lowpass", 9000)
    return x * (1 - np.exp(-t / 0.0007)) * np.clip((0.38 - t) / 0.02, 0, 1)


def rumble(note, length):
    """The rolling bass between the kicks: a growled low note, saturated so phones hear its harmonics."""
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = np.sin(2 * np.pi * f * t) + 0.5 * saw(f, n) + 0.3 * saw(f * 2.003, n)
    x = sweep_filter(x, 140 + 900 * np.exp(-t / 0.03), "lowpass", 1.8)
    x = np.tanh(2.6 * x)
    return filt(x, "lowpass", 1400) * adsr(n, 0.002, 0.05, 0.7, 0.02)


def tick(bright=1.0):
    """The clock: a dry metallic tick."""
    n = int(0.06 * SR)
    t = tvec(n)
    x = sum(np.sin(2 * np.pi * f * t) * a for f, a in ((3150, 0.6), (4870, 0.4), (7210, 0.25)))
    x += filt(dsp.rng.standard_normal(n), "highpass", 6000) * 0.4
    return x * np.exp(-t / (0.008 * bright))


def heartbeat(strength=1.0):
    """Lub: a soft, low thump, felt more than heard."""
    n = int(0.3 * SR)
    t = tvec(n)
    f = 42 + 40 * np.exp(-t / 0.03)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.09) * (1 - np.exp(-t / 0.004))
    return np.tanh(1.6 * x * strength)


def snare():
    n = int(0.22 * SR)
    t = tvec(n)
    x = filt(dsp.rng.standard_normal(n), "bandpass", [1200, 7000]) * np.exp(-t / 0.05)
    x += 0.6 * np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.035)
    return np.tanh(1.5 * x)


def stab(notes, length=0.32, cutoff=2600):
    """Dark detuned chord stab (stereo), the techno 'hoover' colour."""
    x = pad_chord(notes, length, (cutoff * 1.6, cutoff * 0.4), attack=0.003, release=0.08, voices=5, detune=0.22)
    return np.tanh(1.8 * x * 3) / 3


def lead(note, length, glide_from=None):
    """Mono saw lead with a short glide in, for the drop's riff."""
    n = int(length * SR)
    t = tvec(n)
    f1 = hz(note)
    f0 = hz(glide_from) if glide_from else f1
    f = f1 + (f0 - f1) * np.exp(-t / 0.04)
    ph = np.cumsum(f) / SR
    x = (2 * (ph % 1) - 1) + (2 * ((ph * 1.007) % 1) - 1)
    x = sweep_filter(x, 600 + 3200 * np.exp(-t / 0.12), "lowpass", 2.0)
    return np.tanh(1.4 * x) * adsr(n, 0.004, 0.1, 0.6, 0.06) * 0.5


def drone(notes, length, cutoff):
    return pad_chord(notes, length, cutoff, attack=1.2, release=1.5, voices=5, detune=0.08)


def snare_roll(b0, b1, bus, g0=0.15, g1=0.7):
    """Accelerating roll: 8ths, then 16ths, then 32nds in the last bar."""
    b = b0
    while b < b1 - 1e-6:
        p = (b - b0) / (b1 - b0)
        step = 0.5 if p < 0.5 else (0.25 if p < 0.875 else 0.125)
        bus.add(snare(), b, g0 + (g1 - g0) * p ** 1.5, pan=0.08 * np.sin(b * 7))
        b += step


# ---------------------------------------------------------------- arrangement

def main():
    drums, bass, music, fx, grid_bus = (Bus(DUR, BPM) for _ in range(5))

    Fm, Db, Ab, Eb = ["F2", "C3", "Ab3", "C4"], ["Db2", "Ab2", "F3", "Ab3"], ["Ab2", "Eb3", "C4", "Eb4"], ["Eb2", "Bb2", "G3", "Bb3"]
    prog_bars = [Fm, Fm, Db, Eb]            # one chord per bar in the drop, 4-bar loop

    # ---- INTRO b0-32: drone, clock, heartbeat (half time: lub on 0, dub on 0.5, every 2 beats)
    music.add(drone(Fm[:3], T(34), (220, 900)), 0, 0.55)
    bass.add(np.sin(2 * np.pi * hz("F1") * tvec(int(T(32) * SR))) * adsr(int(T(32) * SR), 1.5, 0.5, 1.0, 0.5), 0, 0.22)
    for b in range(0, 32):
        g = 0.20 if b % 4 == 0 else 0.11
        drums.add(tick(1.4 if b % 4 == 0 else 1.0), b, g, pan=0.25 if b % 2 else -0.25)
        grid_bus.add(tick(), b, 1.0)
    for b in range(0, 32, 2):
        drums.add(heartbeat(1.0), b, 0.7)
        drums.add(heartbeat(0.7), b + 0.5, 0.45)
    # a sparse pluck motif that asks a question (the old name), bars 2 and 6
    for nt, b in (("C5", 8), ("Ab4", 9), ("F4", 10), ("G4", 11.5), ("C5", 24), ("Ab4", 25), ("F4", 26), ("E4", 27.5)):
        music.add(ks_pluck(hz(nt), 1.6, bright=0.45, buzz=0.1), b, 0.32, pan=0.2)
    # the hook slash at b2 and the turn at b16 get a reversed swell so the intro breathes
    fx.add(whoosh(T(2), 300, 6000, peak=0.9), 14, 0.18)

    # ---- BUILD b32-64: kick enters low-passed and opens; claps from b40; roll + riser into the drop
    kick_build = Bus(DUR, BPM)
    for b in range(32, 64):
        if b >= 63:                          # half a beat of air before the drop: last kick on b62
            break
        kick_build.add(hard_kick(2.5), b, 0.85)
        grid_bus.add(tick(), b, 1.0)
        if b >= 40 and b % 2 == 1:
            drums.add(clap(), b, 0.32, pan=0.05)
        if b >= 48:
            drums.add(hat(), b + 0.5, 0.16, pan=0.2)
    # the filter opens over the build: 180 Hz -> 9 kHz (exponential)
    seg = slice(int(T(32) * SR), int(T(64) * SR))
    fc = np.geomspace(180, 9000, seg.stop - seg.start)
    for c in range(2):
        kick_build.x[c, seg] = sweep_filter(kick_build.x[c, seg], fc, "lowpass", 0.9)
    drums.x += kick_build.x
    snare_roll(48, 63.5, drums, 0.08, 0.55)
    fx.add(riser(T(15.5)), 48, 0.35)
    music.add(drone(Fm, T(32), (400, 5000)), 32, 0.42)
    bass.add(np.sin(2 * np.pi * hz("F1") * tvec(int(T(31.5) * SR))) * adsr(int(T(31.5) * SR), 0.5, 0.5, 1.0, 0.05), 32, 0.25)
    for nt, b in (("C5", 40), ("Ab4", 41), ("F4", 42), ("G4", 43.5), ("C5", 52), ("Db5", 53), ("Eb5", 54), ("F5", 55.5)):
        music.add(ks_pluck(hz(nt), 1.2, bright=0.6, buzz=0.15), b, 0.26, pan=-0.2)

    # ---- DROP b64-128 (the cities section b96-128 keeps the groove, lighter on top)
    kicks = []
    for b in range(64, 128):
        drums.add(hard_kick(4.0), b, 1.0)
        kicks.append(T(b))
        grid_bus.add(tick(), b, 1.0)
        if b % 2 == 1:
            drums.add(clap(tight=True), b, 0.38, pan=-0.05)
        for s16 in (0.25, 0.5, 0.75):
            drums.add(hat(), b + s16, 0.13 if s16 != 0.5 else 0.2, pan=0.3 if s16 == 0.75 else -0.15)
        if b % 2 == 0 and not (96 <= b < 104):
            drums.add(hat(open_=True), b + 0.5, 0.12, pan=0.1)
        # rumble on the three 16ths after every kick, following the bar's chord root
        root = prog_bars[((b - 64) // 4) % 4][0].replace("2", "1")
        for s16, g in ((0.25, 0.55), (0.5, 0.7), (0.75, 0.55)):
            bass.add(rumble(root, T(0.22)), b + s16, g)
    snare_roll(124, 127.75, drums, 0.08, 0.5)
    drums.add(crash(2.4), 64, 0.35)
    drums.add(crash(2.0), 96, 0.22)
    bass.add(sub_drop(1.4, 80, 32), 64, 0.8)

    # stabs: syncopated, on 1.5 and 3 of each bar in the drop. In the cities section a stab lands on
    # every second beat, b96-118: twelve stabs, one per city; b120 one long stab (the whole list lit),
    # then only the roll into the end card.
    for bar in range(16, 32):
        b0 = bar * 4
        ch = prog_bars[(bar - 16) % 4]
        up = [nn[:-1] + str(int(nn[-1]) + 1) for nn in ch]
        if bar < 24:
            music.add(stab(up, 0.3), b0 + 1.5, 0.5, pan=-0.15)
            music.add(stab(up, 0.22), b0 + 3.0, 0.42, pan=0.15)
        elif b0 < 120:
            music.add(stab(up, 0.42, 3400), b0, 0.55, pan=-0.1)
            music.add(stab(up, 0.42, 3000), b0 + 2, 0.5, pan=0.1)
        elif b0 == 120:
            music.add(stab(up, 1.1, 3800), b0, 0.6)
    # the lead: a four-note dark riff, b80-96 (under "2027 TOUR")
    riff = [("F4", 0, 0.5, None), ("Ab4", 0.75, 0.5, "F4"), ("C5", 1.5, 0.75, "Ab4"), ("Db5", 2.5, 1.2, "C5")]
    for rep, b0 in enumerate(range(80, 96, 4)):
        last = ("Eb5", "Ab4") if rep % 2 else ("C5", "F4")
        for nt, off, ln, gl in riff[:3]:
            music.add(lead(nt, T(ln)), b0 + off, 0.5, pan=0.1)
        music.add(lead(last[0] if rep < 3 else "F5", T(1.2), last[1]), b0 + 2.5, 0.5, pan=0.1)
    music.add(drone(Fm, T(64), (900, 1600)), 64, 0.22)

    # ---- END b128-144: one hit, then the drone and the heartbeat to the last frame
    drums.add(hard_kick(5.0), 128, 1.0)
    drums.add(crash(4.0), 128, 0.4)
    bass.add(sub_drop(2.4, 70, 30), 128, 0.85)
    music.add(stab(["F3", "C4", "Ab4", "C5"], 1.6, 2200), 128, 0.55)
    music.add(drone(Fm[:3], T(16), (1400, 260)), 128, 0.5)
    for b in range(128, 144):
        grid_bus.add(tick(), b, 1.0)
        drums.add(tick(0.8), b, 0.07 if b < 140 else 0.04, pan=0.25 if b % 2 else -0.25)
    for b in (132, 136, 140):
        drums.add(heartbeat(0.9), b, 0.6)
        drums.add(heartbeat(0.6), b + 0.5, 0.4)

    # ---- mix the bed: kick pump on bass + music from the drop on, reverb on the tonal parts
    pump = sidechain(kicks + [T(128)], bass.x.shape[1], 0.6, 0.09)
    pump_soft = sidechain(kicks, music.x.shape[1], 0.35, 0.12)
    ir = reverb_ir(2.6, 0.7)
    wet_src = music.x * 0.5 + fx.x * 0.3 + drums.x * 0.04
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[: wet_src.shape[1]] for c in range(2)])
    bed = drums.x * 0.9 + bass.x * pump * 0.85 + music.x * pump_soft * 0.7 + fx.x * 0.7 + wet * 0.35
    bed = np.stack([filt(ch, "highpass", 26) for ch in bed])[:, :N]
    # half a beat of near-silence before the drop: only the reverb tail survives
    a, b = int(T(63.5) * SR), int(T(64) * SR)
    bed[:, a:b] *= np.linspace(0.25, 0.05, b - a)
    bed /= np.abs(bed).max() + 1e-9
    bed *= 10 ** (-3 / 20)
    fade = int(0.6 * SR)
    bed[:, -fade:] *= np.linspace(1, 0, fade) ** 2
    sf.write(HERE / "music.wav", bed.T, SR, subtype="PCM_24")

    # ---- the grid, measured on the stem that has an onset on every beat
    grid_src = grid_bus.x[:, :N].mean(axis=0)
    grid = measure_beats(grid_src, SR, BPM, n_beats=145)
    mono = bed.mean(axis=0)
    bar_s = 4 * grid["period"]
    grid.update({
        "designed_bpm": BPM,
        "downbeats": grid["beats"][::4],
        "sections": [{"name": nm, "beat": b} for nm, b in SECTIONS],
        "bar_energy": [round(float(np.sqrt(np.mean(mono[max(0, int((grid["offset"] + i * bar_s) * SR)):int((grid["offset"] + (i + 1) * bar_s) * SR)] ** 2) + 1e-12)), 4)
                       for i in range(36)],
        "source": "zaeven-tour-teaser/audio/score.py, measured on the beat-tick stem (librosa beat_track + onsets, linear fit)",
    })
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print(f"beats: {grid['bpm']} bpm, offset {grid['offset'] * 1000:.1f} ms, "
          f"{grid['fit_inliers']}/{len(grid['detected'])} inliers, fit rms {grid['fit_residual_ms']} ms")
    print("bar energy:", " ".join(f"{e:.2f}" for e in grid["bar_energy"]))


if __name__ == "__main__":
    main()
