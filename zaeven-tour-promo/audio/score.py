# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""ZAEVEN – Tour 2027 promo (20 s, 9:16): the score, the voice-over edit and the beat grid.

    MOTION_REEL_SKILL=<skill> uv run audio/score.py        (from the film folder)

144 BPM, 4/4, 48 beats = 12 bars = 20.0 s, F minor, hard techno (the sound of the first ZAEVEN teaser).

  b0-12   COLLAGE  impact on b0, "Säwen" on b1.5 (band slam), filtered kick opens b4-12, roll into the drop
  b12-24  CITIES   full groove; a stab per named city (b12 14 16 18), 8 ticks for the other cities b20-23.5
  b24-32  PRESALE  groove, lighter top; half a beat of air before b32
  b32-48  END      impact on "Tickets", zaeven.eu; groove to b44, final stab, drone tail

Voice-over: ElevenLabs Multilingual v2 (via Composio), voice "Adam", take audio/vo/take_adam.mp3 (the name is written
„Säwen“ in the script, as the user pronounces it). Cut into phrases at silences (cut points checked by
transcribing each phrase), each phrase's speech onset placed on a beat. Writes audio/vo.wav,
audio/music.wav (peak -3 dBFS; mix.mjs masters and ducks the music under the voice), beats.json and
vo_phrases.json (placed phrase times, for the supers).
"""
import json
import os
import sys
from pathlib import Path

import librosa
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
DUR = 20.0
N = int(SR * DUR)
seed(20270201)

SECTIONS = [("collage", 0), ("cities", 12), ("presale", 24), ("end", 32)]


def T(b):
    return b * BEAT


# ---------------------------------------------------------------- instruments (from the first teaser)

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



# ---------------------------------------------------------------- voice-over edit

TAKE = "take_adam"
# (source start, source end, onset beat, label). Source windows sit in the silences between phrases.
PHRASES = [
    (0.00, 0.80, 1.5, "Säwen"),
    (1.15, 3.20, 4, "Tour 2027"),
    (3.62, 4.68, 9, "Die erste Tournee"),
    (4.90, 5.56, 12, "Berlin"),
    (5.70, 6.30, 14, "München"),
    (6.34, 6.97, 16, "Hamburg"),
    (7.17, 7.82, 18, "Köln"),
    (7.98, 9.58, 20, "und acht weitere Städte"),
    (10.19, 12.22, 24, "Vorverkauf ab ersten Februar"),
    (12.36, 13.25, 29, "zehn Uhr"),
    (13.42, 15.80, 32, "Tickets auf Säwen Punkt E-U"),
]


def compress(x, thresh_db=-22, ratio=3.0, attack=0.004, release=0.08, makeup_db=4):
    e = env_follow(x, attack, release)
    over = np.maximum(20 * np.log10(e + 1e-9) - thresh_db, 0)
    return x * 10 ** ((-over * (1 - 1 / ratio) + makeup_db) / 20)


def vo_chain(x):
    x = filt(x, "highpass", 80, 2)
    x = peq(x, 240, -2.0, 1.0)       # less boxy
    x = peq(x, 3000, 3.0, 0.9)       # presence: the words cut through the techno
    x = peq(x, 9000, 1.5, 0.7)       # air
    return compress(x)


def build_vo():
    y, _ = librosa.load(HERE / "vo" / f"{TAKE}.mp3", sr=SR, mono=True)
    hop = int(SR * 0.005)
    rms = librosa.feature.rms(y=y, frame_length=hop * 4, hop_length=hop)[0]
    db = 20 * np.log10(rms + 1e-9) - 20 * np.log10(rms.max())
    vo = np.zeros(N + SR)
    placed = []
    for a, b, beat, label in PHRASES:
        i0, i1 = int(a / 0.005), int(b / 0.005)
        loud = np.nonzero(db[i0:i1] > -32)[0]
        on = a + loud[0] * 0.005 - 0.015
        off = a + loud[-1] * 0.005 + 0.03
        shift = T(beat) - on
        seg = y[int(a * SR):int(b * SR)].copy()
        fi, fo = int(0.004 * SR), int(0.02 * SR)
        seg[:fi] *= np.linspace(0, 1, fi)
        seg[-fo:] *= np.linspace(1, 0, fo)
        s = int(round((a + shift) * SR))
        vo[s:s + len(seg)] += seg
        placed.append({"label": label, "beat": beat, "t0": round(on + shift, 3), "t1": round(off + shift, 3)})
    print("VO edit:")
    for p, q in zip(placed, placed[1:] + [{"t0": DUR}]):
        gap = q["t0"] - p["t1"]
        print(f"  {p['label']:30s} b{p['beat']:<4} {p['t0']:6.3f}-{p['t1']:6.3f}  gap {gap * 1000:+5.0f} ms" + ("  OVERLAP" if gap < 0 else ""))
    x = vo_chain(vo[:N])
    x = x / (np.abs(x).max() + 1e-9) * 10 ** (-3 / 20)
    return x, placed


# ---------------------------------------------------------------- arrangement

def main():
    drums, bass, music, fx, grid_bus = (Bus(DUR, BPM) for _ in range(5))
    Fm, Db, Ab, Eb = ["F2", "C3", "Ab3", "C4"], ["Db2", "Ab2", "F3", "Ab3"], ["Ab2", "Eb3", "C4", "Eb4"], ["Eb2", "Bb2", "G3", "Bb3"]
    prog_bars = [Fm, Fm, Db, Eb]
    up = lambda ch: [nn[:-1] + str(int(nn[-1]) + 1) for nn in ch]
    kicks = []

    # ---- COLLAGE b0-12
    drums.add(hard_kick(5.0), 0, 0.9)
    drums.add(crash(2.4), 0, 0.3)
    bass.add(sub_drop(1.2, 75, 30), 0, 0.7)
    music.add(drone(Fm[:3], T(13), (300, 2400)), 0, 0.5)
    for b in range(0, 4):
        drums.add(tick(1.4 if b % 2 == 0 else 1.0), b, 0.12, pan=0.25 if b % 2 else -0.25)
    drums.add(heartbeat(1.0), 0.5, 0.5)
    drums.add(heartbeat(0.7), 1.0, 0.35)
    # "Säwen" on b1.5: the band slams
    drums.add(hard_kick(4.5), 1.5, 0.95)
    music.add(stab(up(Fm), 0.5, 3000), 1.5, 0.5)
    drums.add(crash(1.6), 1.5, 0.18)
    # b4-12: the kick comes in low-passed and opens; claps from b8; a roll into the drop
    kick_build = Bus(DUR, BPM)
    for b in range(4, 12):
        if b < 11 or True:
            kick_build.add(hard_kick(2.8), b, 0.85)
        if b >= 8 and b % 2 == 1:
            drums.add(clap(), b, 0.3, pan=0.05)
        drums.add(hat(), b + 0.5, 0.1 + 0.01 * (b - 4), pan=0.2)
    seg = slice(int(T(4) * SR), int(T(12) * SR))
    fc = np.geomspace(220, 9000, seg.stop - seg.start)
    for c in range(2):
        kick_build.x[c, seg] = sweep_filter(kick_build.x[c, seg], fc, "lowpass", 0.9)
    drums.x += kick_build.x
    kicks += [T(b) for b in range(4, 12)]
    snare_roll(10, 11.75, drums, 0.08, 0.45)
    fx.add(riser(T(3.75)), 8, 0.3)

    # ---- CITIES b12-24 and PRESALE b24-32: the groove
    for b in range(12, 32):
        if b == 31:
            drums.add(hard_kick(4.0), b, 0.9)   # last kick, then half a beat of air before b32
        else:
            drums.add(hard_kick(4.0), b, 1.0)
        kicks.append(T(b))
        if b % 2 == 1:
            drums.add(clap(tight=True), b, 0.34, pan=-0.05)
        for s16 in (0.25, 0.5, 0.75):
            g = (0.11 if s16 != 0.5 else 0.18) * (0.75 if b >= 24 else 1.0)
            drums.add(hat(), b + s16, g, pan=0.3 if s16 == 0.75 else -0.15)
        if b < 31:
            root = prog_bars[((b - 12) // 4) % 4][0].replace("2", "1")
            for s16, g in ((0.25, 0.5), (0.5, 0.62), (0.75, 0.5)):
                bass.add(rumble(root, T(0.22)), b + s16, g * (0.8 if b >= 24 else 1.0))
    drums.add(crash(2.4), 12, 0.32)
    bass.add(sub_drop(1.2, 80, 32), 12, 0.7)
    # one stab per named city
    for b in (12, 14, 16, 18):
        ch = prog_bars[((b - 12) // 4) % 4]
        music.add(stab(up(ch), 0.42, 3400), b, 0.55, pan=-0.1 if b % 4 else 0.1)
    # eight short plucks for "und acht weitere Städte" (one per city on screen)
    for k, nt in enumerate(["C5", "Ab4", "F4", "Ab4", "C5", "Db5", "C5", "Ab4"]):
        music.add(ks_pluck(hz(nt), 0.5, bright=0.7, buzz=0.12), 20 + k * 0.5, 0.3, pan=0.25 if k % 2 else -0.25)
    # presale: a held chord under the date, a stab on "zehn Uhr"
    music.add(drone(Db, T(5), (900, 2600)), 24, 0.32)
    music.add(stab(up(Db), 0.5, 3000), 24, 0.45)
    music.add(stab(up(Eb), 0.5, 3200), 29, 0.5)
    snare_roll(30, 31.5, drums, 0.06, 0.4)
    fx.add(riser(T(3.5)), 28, 0.25)

    # ---- END b32-48: the hit on "Tickets", groove to b44, then the tail
    drums.add(hard_kick(5.0), 32, 1.0)
    drums.add(crash(3.0), 32, 0.38)
    bass.add(sub_drop(2.0, 72, 30), 32, 0.8)
    music.add(stab(up(Fm), 1.0, 3600), 32, 0.55)
    for b in range(33, 44):
        drums.add(hard_kick(3.6), b, 0.85)
        kicks.append(T(b))
        if b % 2 == 1:
            drums.add(clap(tight=True), b, 0.26, pan=-0.05)
        drums.add(hat(), b + 0.5, 0.13, pan=0.2)
        root = prog_bars[((b - 32) // 4) % 4][0].replace("2", "1")
        for s16, g in ((0.25, 0.4), (0.5, 0.5), (0.75, 0.4)):
            bass.add(rumble(root, T(0.22)), b + s16, g)
    # a quiet lead riff under the end card (after the voice is done)
    riff = [("F4", 0, 0.5), ("Ab4", 0.75, 0.5), ("C5", 1.5, 0.75), ("Db5", 2.5, 1.2)]
    for b0 in (36, 40):
        for nt, off, ln in riff:
            music.add(lead(nt, T(ln)), b0 + off, 0.32 if b0 == 36 else 0.4, pan=0.1)
    drums.add(hard_kick(5.0), 44, 1.0)
    drums.add(crash(3.0), 44, 0.3)
    bass.add(sub_drop(2.0, 70, 28), 44, 0.8)
    music.add(stab(["F3", "C4", "Ab4", "C5"], 1.6, 2200), 44, 0.55)
    music.add(drone(Fm[:3], T(16), (1600, 300)), 32, 0.4)
    for b in range(44, 48):
        drums.add(tick(0.8), b, 0.06, pan=0.25 if b % 2 else -0.25)
    for b in range(0, 48):
        grid_bus.add(tick(), b, 1.0)

    # ---- mix the bed
    pump = sidechain(kicks + [T(32), T(44)], bass.x.shape[1], 0.6, 0.09)
    pump_soft = sidechain(kicks, music.x.shape[1], 0.35, 0.12)
    ir = reverb_ir(2.4, 0.7)
    wet_src = music.x * 0.5 + fx.x * 0.3 + drums.x * 0.04
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[: wet_src.shape[1]] for c in range(2)])
    bed = drums.x * 0.9 + bass.x * pump * 0.85 + music.x * pump_soft * 0.7 + fx.x * 0.7 + wet * 0.35
    bed = np.stack([filt(ch, "highpass", 26) for ch in bed])[:, :N]
    a, b = int(T(31.5) * SR), int(T(32) * SR)
    bed[:, a:b] *= np.linspace(0.3, 0.06, b - a)
    bed /= np.abs(bed).max() + 1e-9
    bed *= 10 ** (-3 / 20)
    fade = int(0.8 * SR)
    bed[:, -fade:] *= np.linspace(1, 0, fade) ** 2
    sf.write(HERE / "music.wav", bed.T, SR, subtype="PCM_24")

    vo, placed = build_vo()
    sf.write(HERE / "vo.wav", np.stack([vo, vo]).T, SR, subtype="PCM_24")
    (FILM / "vo_phrases.json").write_text(json.dumps(placed, indent=1, ensure_ascii=False))

    grid_src = grid_bus.x[:, :N].mean(axis=0)
    grid = measure_beats(grid_src, SR, BPM, n_beats=49)
    mono = bed.mean(axis=0)
    bar_s = 4 * grid["period"]
    grid.update({
        "designed_bpm": BPM,
        "downbeats": grid["beats"][::4],
        "sections": [{"name": nm, "beat": b} for nm, b in SECTIONS],
        "bar_energy": [round(float(np.sqrt(np.mean(mono[max(0, int((grid["offset"] + i * bar_s) * SR)):int((grid["offset"] + (i + 1) * bar_s) * SR)] ** 2) + 1e-12)), 4)
                       for i in range(12)],
        "source": "zaeven-tour-promo/audio/score.py, measured on the beat-tick stem",
    })
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print(f"beats: {grid['bpm']} bpm, offset {grid['offset'] * 1000:.1f} ms, "
          f"{grid['fit_inliers']}/{len(grid['detected'])} inliers, fit rms {grid['fit_residual_ms']} ms")
    print("bar energy:", " ".join(f"{e:.2f}" for e in grid["bar_energy"]))


if __name__ == "__main__":
    main()
