# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""The Other Side, TikTok teaser: a horror score in code, on the film's beat grid.

    MOTION_REEL_SKILL=<skill> uv run the-other-side-teaser/audio/score.py

90 BPM, 30 beats = 20.0 s, centred on D. No melody: drone, room, knocks, heartbeat, glass, a riser
that cuts into silence, one impact on the title. Every cue sits on the grid in docs/shotlist.md.

Sections (beats): hook 0-6 · knock 6-8 · sign 8-12 · mirror 12-16 · montage 16-20 · silence 20-22
· title 22-26 · end 26-30.

Writes <film>/audio/music.wav and <film>/beats.json (measured on the grid stem: heartbeat, knocks
and a guide click that is not in the mix).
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
    user = Path.home() / ".claude/skills/motion-reel"
    if (user / "scripts/dsp.py").exists():
        return user
    found = sorted((Path.home() / ".claude/plugins").glob("**/skills/motion-reel/scripts/dsp.py"))
    if found:
        return found[-1].parent.parent
    sys.exit("can't find the motion-reel skill: set MOTION_REEL_SKILL to the folder that holds its SKILL.md")


SKILL = _skill_dir()
sys.path.insert(0, str(SKILL / "scripts"))
from dsp import *  # noqa: E402,F403

HERE = Path(__file__).resolve().parent
FILM = HERE.parent
BPM = 90
BEAT = 60 / BPM
N_BEATS = 30
DUR = N_BEATS * BEAT          # 20.0 s
N = int(round(SR * DUR))
seed(20261202)


def T(b):
    return b * BEAT


def S(b):
    return int(round(T(b) * SR))


# ---------------------------------------------------------------- instruments

def env_exp(n, tau, attack=0.001):
    t = tvec(n)
    return np.exp(-t / tau) * (1 - np.exp(-t / attack))


def knock(muffle=3000.0):
    """A knuckle on an old wooden door: thump, panel ring, click. Behind the door, so muffled."""
    n = int(0.5 * SR)
    t = tvec(n)
    exc = rng.standard_normal(n) * env_exp(n, 0.002, 0.0002)
    body = filt(exc, "bandpass", [150, 230]) * 9 * env_exp(n, 0.07)
    panel = filt(exc, "bandpass", [450, 620]) * 5 * env_exp(n, 0.035)
    click = filt(exc, "bandpass", [1200, 2600]) * 1.5 * env_exp(n, 0.008)
    thump = np.sin(2 * np.pi * np.cumsum(70 + 60 * np.exp(-t / 0.015)) / SR) * env_exp(n, 0.045, 0.0008)
    x = body + panel + click + thump * 0.9
    x = filt(x, "lowpass", muffle)
    return np.tanh(1.4 * x) / 1.4


def heartbeat():
    """lub-dub: two low thuds, the second softer and a touch higher."""
    def thud(f0, f1, tau, g):
        n = int(0.35 * SR)
        t = tvec(n)
        f = f1 + (f0 - f1) * np.exp(-t / 0.03)
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_exp(n, tau, 0.004)
        x += filt(rng.standard_normal(n), "lowpass", 180) * env_exp(n, 0.04, 0.003) * 0.6
        return x * g
    lub, dub = thud(78, 46, 0.09, 1.0), thud(90, 55, 0.07, 0.62)
    out = np.zeros(int(0.7 * SR))
    out[: len(lub)] += lub
    off = int(0.22 * SR)
    out[off: off + len(dub)] += dub
    return np.tanh(1.3 * out)


def glass(f=1174.66, length=3.2, attack=0.04):
    """A struck-and-bowed glass: inharmonic partials, slow beating, long decay."""
    n = int(length * SR)
    t = tvec(n)
    x = np.zeros(n)
    for k, (ratio, g, tau) in enumerate(((1.0, 1.0, 1.6), (2.76, 0.45, 0.9), (5.40, 0.22, 0.5), (8.93, 0.1, 0.3))):
        beat = 1 + 0.004 * np.sin(2 * np.pi * (0.7 + 0.3 * k) * t)
        x += g * np.sin(2 * np.pi * np.cumsum(f * ratio * beat) / SR) * np.exp(-t / tau)
    return x * (1 - np.exp(-t / attack))


def cluster_stab(length=2.0):
    """Dissonant string stab: D3 Eb3 Ab3 D4, detuned saws, filter closing."""
    n = int(length * SR)
    t = tvec(n)
    x = np.zeros(n)
    for note in ("D3", "Eb3", "Ab3", "D4", "Eb4"):
        for d in (-0.08, 0.0, 0.09):
            x += saw(hz(note) * 2 ** (d / 12), n, rng.random())
    x = sweep_filter(x, 3800 * (0.12 ** np.linspace(0, 1, n) ** 0.6), "lowpass", 0.8)
    x += filt(rng.standard_normal(n), "bandpass", [2000, 6000]) * np.exp(-t / 0.03) * 2   # bow scrape
    return x * np.exp(-t / 0.7) * (1 - np.exp(-t / 0.008)) / 6


def drone(length, root="D1", dark=1.0):
    """Low drone: root + fifth + a quiet minor second on top, slow beating, breathing filter."""
    n = int(length * SR)
    t = tvec(n)
    x = np.zeros(n)
    for note, g in ((root, 1.0), ("A1", 0.5), ("D2", 0.4), ("Eb2", 0.12 * dark)):
        f = hz(note)
        x += g * (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * (f * 1.003) * t + 1.0))
        x += g * 0.25 * saw(f * 0.998, n, rng.random())
    cut = 180 + 140 * (0.5 + 0.5 * np.sin(2 * np.pi * 0.11 * t - 1.2))
    return sweep_filter(x, cut, "lowpass", 0.7) * 0.5


def room(length):
    """Air in an old house: lowpassed noise with a slow swell."""
    n = int(length * SR)
    x = filt(rng.standard_normal(n), "bandpass", [60, 900]) * 0.25
    return x * (0.8 + 0.2 * np.sin(2 * np.pi * 0.07 * tvec(n)))


def breath(length=0.9):
    """An inhale: bandpassed noise rising and stopping."""
    n = int(length * SR)
    p = np.linspace(0, 1, n)
    x = sweep_filter(rng.standard_normal(n), 700 * (2.2 ** p), "bandpass", 1.6)
    return x * p ** 1.5 * (1 - np.exp(-(1 - p) * length / 0.03))


def reverse_swell(length):
    """A reversed reverb tail on noise: grows into the hit, stops dead on it."""
    n = int(length * SR)
    t = tvec(n)
    x = filt(rng.standard_normal(n), "bandpass", [300, 5000]) * np.exp(-t / (length * 0.35))
    return x[::-1]


def boom():
    """The title impact: sub drop + low distorted hit + noise burst."""
    sub = sub_drop(3.0, 85, 26)
    n = len(sub)
    t = tvec(n)
    hit = filt(rng.standard_normal(n), "lowpass", 380) * env_exp(n, 0.18, 0.001) * 3
    crack = filt(rng.standard_normal(n), "bandpass", [900, 5000]) * env_exp(n, 0.03, 0.0005)
    return np.tanh(1.6 * (sub * 1.1 + hit + crack * 0.6))


def low_bell(f=146.83, length=4.0):
    n = int(length * SR)
    t = tvec(n)
    x = sum(g * np.sin(2 * np.pi * f * r * t) * np.exp(-t / tau)
            for r, g, tau in ((1, 1, 2.2), (2.01, 0.35, 1.2), (3.02, 0.12, 0.6)))
    strike = filt(rng.standard_normal(n), "bandpass", [1500, 6000]) * np.exp(-t / 0.004) * 0.6
    return (x + strike) * (1 - np.exp(-t / 0.002))


def creak(length=0.55, f0=210, f1=150):
    """A floorboard under weight: a stick-slip buzz, pitch sagging."""
    n = int(length * SR)
    t = tvec(n)
    p = np.linspace(0, 1, n)
    f = f0 + (f1 - f0) * p
    rate = 38 + 20 * np.sin(2 * np.pi * 3 * t)
    pulses = (np.sin(2 * np.pi * np.cumsum(rate) / SR) > 0.9).astype(float)
    x = filt(pulses * rng.standard_normal(n), "bandpass", [300, 1800])
    x += np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.4 * pulses
    return x * np.sin(np.pi * p) ** 0.6 * 0.8


def buzz(length=0.6):
    """A phone vibrating on wood: 170 Hz rattle in bursts."""
    n = int(length * SR)
    t = tvec(n)
    gate = ((t % 0.17) < 0.12).astype(float)
    gate = np.convolve(gate, np.ones(200) / 200, mode="same")
    x = np.sign(np.sin(2 * np.pi * 170 * t)) * 0.5 + np.sin(2 * np.pi * 340 * t) * 0.3
    return filt(x, "lowpass", 1400) * gate


def guide_click():
    n = int(0.03 * SR)
    return np.sin(2 * np.pi * 1000 * tvec(n)) * env_exp(n, 0.004, 0.0003)


# ---------------------------------------------------------------- arrangement

def main():
    bed = Bus(DUR, BPM)     # drone + room
    fx = Bus(DUR, BPM)      # knocks, glass, stab, boom
    pulse = Bus(DUR, BPM)   # heartbeat
    rise = Bus(DUR, BPM)    # riser (cut hard at b20)
    grid = Bus(DUR, BPM)    # measurement only

    # drone + room: already sounding on frame 0, cut at b20, back darker on the title
    bed.add(drone(T(20) + 0.5), 0, 1.0)
    bed.add(room(DUR + 1), 0, 0.5)
    bed.add(drone(T(8) + 1, "D1", 1.8), 22, 1.1)
    fx.add(sub_drop(1.6, 60, 28), 0, 0.55)                    # weight under frame 0

    # knocks behind the cellar door
    for b in (6, 6.5, 7):
        fx.add(knock(2800), b, 0.95, pan=-0.05)
    for b in (27, 27.5, 28):                                  # the motif, quieter and further away
        fx.add(knock(1600), b, 0.55, pan=0.08)

    # the sign: a car passing in the fog, weight on the cut
    fx.add(whoosh(1.2, 180, 1400, peak=0.62), 0, 0.5, at=T(8) - 0.75)
    fx.add(sub_drop(1.2, 70, 30), 8, 0.6)

    # heartbeat: quarters from b8, eighths in the montage
    for b in range(8, 16):
        pulse.add(heartbeat(), b, 0.45 + 0.04 * (b - 8))
    for b in np.arange(16, 20, 0.5):
        pulse.add(heartbeat(), b, 0.75)

    # the mirror: a glass tone, and the same tone again 8 frames late (the lag, heard)
    g = glass()
    fx.add(g, 12, 0.32, pan=-0.35)
    fx.add(filt(g, "lowpass", 2500), 0, 0.22, pan=0.35, at=T(12) + 8 / 60)
    fx.add(cluster_stab(), 15, 0.9)                           # "ersetzen"

    # the riser into the silence
    rise.add(riser(T(4)), 16, 0.6)

    # silence: an inhale, then the reversed swell into the title
    fx.add(breath(0.8), 0, 0.25, at=T(20.4))
    fx.add(reverse_swell(T(1.5)), 0, 0.35, at=T(22) - T(1.5))
    fx.add(boom(), 22, 1.0)
    fx.add(low_bell(), 25, 0.6)                               # "Bald."
    fx.add(creak(), 12.5, 0.35, pan=-0.2)                     # the head tilt
    fx.add(buzz(0.62), 18, 0.3, pan=0.1)                      # the phone

    # guide click on every beat for the grid measurement (not in the mix)
    for b in range(N_BEATS + 1):
        grid.add(guide_click(), b, 1.0)

    # ---- mix
    a20, a22 = S(20), S(22)
    x = bed.x * 0.55 + pulse.x * 0.8 + rise.x * 0.7
    # hard cut into silence at b20; the room alone (very low) carries the two beats to the title
    gate = np.ones(x.shape[1])
    gate[a20:a22] = 0.0
    x *= gate
    x[:, a20:a22] += bed.x[:, a20:a22] * 0.02
    # the knocks duck the drone a little, so they read
    ir = reverb_ir(2.2, 0.55)
    wet_src = fx.x * 0.6 + pulse.x * 0.08
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[: wet_src.shape[1]] for c in range(2)])
    wet[:, a20:a22 - int(0.05 * SR)] *= 0.15                 # keep the silence silent
    x = x + fx.x * 0.85 + wet * 0.45
    x = np.stack([filt(ch, "highpass", 24) for ch in x])[:, :N]
    x /= np.abs(x).max() + 1e-9
    x *= 0.6
    fade = int(0.6 * SR)
    x[:, -fade:] *= np.linspace(1, 0, fade) ** 2
    sf.write(HERE / "music.wav", x.T, SR, subtype="PCM_24")

    gsrc = grid.x[:, :N].mean(axis=0)
    gm = measure_beats(gsrc, SR, BPM, n_beats=N_BEATS + 1)
    gm.update({"designed_bpm": BPM, "downbeats": gm["beats"][::4],
               "sections": {"hook": [0, 6], "knock": [6, 8], "sign": [8, 12], "mirror": [12, 16],
                            "montage": [16, 20], "silence": [20, 22], "title": [22, 26], "end": [26, 30]},
               "source": "the-other-side-teaser/audio/score.py guide click on the designed grid, librosa + linear fit"})
    (FILM / "beats.json").write_text(json.dumps(gm, indent=1))
    print(f"beats: {gm['bpm']} bpm, offset {gm['offset'] * 1000:.1f} ms, period {gm['period']:.4f} s, "
          f"{gm['fit_inliers']}/{len(gm['detected'])} inliers, fit rms {gm['fit_residual_ms']} ms")
    print(f"music.wav: {DUR:.2f} s, peak {20 * np.log10(np.abs(x).max()):.1f} dBFS")


if __name__ == "__main__":
    main()
