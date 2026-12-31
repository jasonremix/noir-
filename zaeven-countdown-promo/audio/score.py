# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""ZAEVEN – Countdown ins Jahr 2027 (20 s, 9:16): the score, the spoken address and the beat grid.

    MOTION_REEL_SKILL=<skill> uv run zaeven-countdown-promo/audio/score.py

144 BPM, 4/4, 48 beats = 12 bars, F minor, hard techno: the sound of the tour promo and the fan box.

  b0-4    HOOK     four stamps, the clock, a short riser
  b4-16   GOLD     drop: the page turns gold; groove, stabs on the words
  b16-24  NIGHT    the lights go out: everything sinks, half-time, ticking; roll and riser at the end
  b24-34  COUNT    one sheet per beat, 10 to 1: a rip, a kick and the next note of the scale. The scale stops
                   on E, the note before the last: the missing 0 is the missing F
  b34-40  WAIT     silence, tick, tock, a sparkler
  b40-48  END      the F arrives: groove, the address, an alarm clock (b44), last stab b46

Voice: "Säwen Punkt E-U", cut from the take made for the fan box promo (ElevenLabs Multilingual v2, "Adam").
Writes audio/vo.wav, audio/music.wav, beats.json and vo_phrases.json.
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
BEATS = 48
DUR = BEATS * BEAT
N = int(round(SR * DUR))
seed(20270)

SECTIONS = [("hook", 0), ("gold", 4), ("night", 16), ("count", 24), ("wait", 34), ("end", 40)]
# 10 ... 1; film.js tears one sheet per beat from b24 on. The note for the 0 would be F5.
SCALE = ["C4", "Db4", "Eb4", "F4", "G4", "Ab4", "Bb4", "C5", "Db5", "E5"]


def T(b):
    return b * BEAT


# ---------------------------------------------------------------- instruments (the tour promo's, plus paper and fire)

def hard_kick(drive=4.0):
    n = int(0.38 * SR)
    t = tvec(n)
    f = 46 + 190 * np.exp(-t / 0.018) + 40 * np.exp(-t / 0.09)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22)
    click = filt(dsp.rng.standard_normal(n) * np.exp(-t / 0.0025), "bandpass", [1500, 6000]) * 0.5
    x = np.tanh(drive * (body + click)) / np.tanh(drive)
    return filt(x, "lowpass", 9000) * (1 - np.exp(-t / 0.0007)) * np.clip((0.38 - t) / 0.02, 0, 1)


def rumble(note, length):
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = np.sin(2 * np.pi * f * t) + 0.5 * saw(f, n) + 0.3 * saw(f * 2.003, n)
    x = np.tanh(2.6 * sweep_filter(x, 140 + 900 * np.exp(-t / 0.03), "lowpass", 1.8))
    return filt(x, "lowpass", 1400) * adsr(n, 0.002, 0.05, 0.7, 0.02)


def tick(bright=1.0):
    n = int(0.06 * SR)
    t = tvec(n)
    x = sum(np.sin(2 * np.pi * f * t) * a for f, a in ((3150, 0.6), (4870, 0.4), (7210, 0.25)))
    x += filt(dsp.rng.standard_normal(n), "highpass", 6000) * 0.4
    return x * np.exp(-t / (0.008 * bright))


def snare():
    n = int(0.22 * SR)
    t = tvec(n)
    x = filt(dsp.rng.standard_normal(n), "bandpass", [1200, 7000]) * np.exp(-t / 0.05)
    return np.tanh(1.5 * (x + 0.6 * np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.035)))


def rip(length=0.3, bright=1.0):
    """A sheet of paper torn from top to bottom: fibres that give way one after the other, faster and brighter."""
    n = int(length * SR)
    t = tvec(n)
    p = t / length
    x = np.zeros(n)
    at = 0.0
    while at < length * 0.92:                                                    # single fibres
        i, m = int(at * SR), int(0.006 * SR)
        x[i:i + m] += (dsp.rng.standard_normal(m) * np.exp(-tvec(m) / 0.0012))[: max(0, n - i)] * dsp.rng.uniform(0.5, 1.3)
        at += dsp.rng.uniform(0.0012, 0.0052) * (1.25 - 0.8 * at / length)
    x += 0.35 * dsp.rng.standard_normal(n) * (0.5 + 0.5 * np.abs(np.sin(2 * np.pi * (38 * t + 40 * t * t))))
    x = sweep_filter(x, (1500 + 4200 * p) * bright, "bandpass", 0.7) + 0.5 * filt(x, "highpass", 5200)
    env = np.minimum(t / 0.004, 1) * (1 - p) ** 0.55 * (0.75 + 0.5 * p)
    return np.tanh(1.6 * x * env)


def sparkler_hiss(length):
    """Fire on a wire: a thin hiss with crackles in it."""
    n = int(length * SR)
    x = filt(dsp.rng.standard_normal(n), "highpass", 5200) * 0.22 * (0.8 + 0.2 * np.sin(2 * np.pi * 7.3 * tvec(n)))
    at = 0.0
    while at < length - 0.02:
        i, m = int(at * SR), int(0.012 * SR)
        x[i:i + m] += filt(dsp.rng.standard_normal(m) * np.exp(-tvec(m) / 0.0016), "highpass", 2600) * dsp.rng.uniform(0.2, 1.1)
        at += dsp.rng.exponential(0.021)
    f = min(int(0.05 * SR), n // 3)
    x[:f] *= np.linspace(0, 1, f)
    x[-f:] *= np.linspace(1, 0, f)
    return x * 0.6


def alarm(length=0.36):
    """An alarm clock: a small hammer between two bells."""
    n = int(length * SR)
    t = tvec(n)
    bells = sum(np.sin(2 * np.pi * f * t + p) * a for f, a, p in ((2093, 0.5, 0), (2637, 0.42, 1), (4186, 0.25, 2), (5587, 0.16, 0.5)))
    hammer = 0.35 + 0.65 * np.abs(signal.sawtooth(2 * np.pi * 27 * t, 0.06))
    return bells * hammer * np.minimum(t / 0.002, 1) * np.clip((length - t) / 0.05, 0, 1)


def lights_out(length):
    """The power goes: a chord that runs down."""
    n = int(length * SR)
    t = tvec(n)
    bend = np.exp(-t / (length * 0.33))
    x = np.zeros(n)
    for nt, a in (("F3", 1.0), ("C4", 0.7), ("Ab4", 0.5)):
        ph = np.cumsum(hz(nt) * (0.12 + 0.88 * bend)) / SR
        x += a * (2 * (ph % 1) - 1)
    return np.tanh(0.9 * sweep_filter(x, 180 + 3600 * bend, "lowpass", 1.2)) * np.minimum(t / 0.004, 1) * np.clip((length - t) / 0.2, 0, 1)


def stab(notes, length=0.32, cutoff=2600):
    x = pad_chord(notes, length, (cutoff * 1.6, cutoff * 0.4), attack=0.003, release=0.08, voices=5, detune=0.22)
    return np.tanh(1.8 * x * 3) / 3


def lead(note, length, glide_from=None):
    n = int(length * SR)
    t = tvec(n)
    f1 = hz(note)
    f0 = hz(glide_from) if glide_from else f1
    ph = np.cumsum(f1 + (f0 - f1) * np.exp(-t / 0.04)) / SR
    x = (2 * (ph % 1) - 1) + (2 * ((ph * 1.007) % 1) - 1)
    x = sweep_filter(x, 600 + 3200 * np.exp(-t / 0.12), "lowpass", 2.0)
    return np.tanh(1.4 * x) * adsr(n, 0.004, 0.1, 0.6, 0.06) * 0.5


def drone(notes, length, cutoff, attack=1.2, release=1.5):
    return pad_chord(notes, length, cutoff, attack=attack, release=release, voices=5, detune=0.08)


def snare_roll(b0, b1, bus, g0=0.15, g1=0.7):
    b = b0
    while b < b1 - 1e-6:
        p = (b - b0) / (b1 - b0)
        bus.add(snare(), b, g0 + (g1 - g0) * p ** 1.5, pan=0.08 * np.sin(b * 7))
        b += 0.5 if p < 0.4 else (0.25 if p < 0.8 else 0.125)


# ---------------------------------------------------------------- voice-over edit

TAKE = "fanbox_adam"
# (source start, source end, beat of the speech onset, label). "Mehr auf" stays out: the cut sits in the 34 dB dip before the S.
PHRASES = [(11.43, 13.00, 41.0, "Säwen Punkt E-U.")]


def compress(x, thresh_db=-22, ratio=3.0, attack=0.004, release=0.08, makeup_db=4):
    e = env_follow(x, attack, release)
    over = np.maximum(20 * np.log10(e + 1e-9) - thresh_db, 0)
    return x * 10 ** ((-over * (1 - 1 / ratio) + makeup_db) / 20)


def vo_chain(x):
    x = filt(x, "highpass", 80, 2)
    x = peq(x, 240, -2.0, 1.0)
    x = peq(x, 3000, 3.0, 0.9)
    x = peq(x, 9000, 1.5, 0.7)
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
        loud = np.nonzero(db[i0:i1] > -30)[0]
        on = a + loud[0] * 0.005 - 0.015
        off = a + loud[-1] * 0.005 + 0.03
        shift = T(beat) - on
        seg = y[int(a * SR):int(b * SR)].copy()
        fi, fo = int(0.004 * SR), int(0.02 * SR)
        seg[:fi] *= np.linspace(0, 1, fi)
        seg[-fo:] *= np.linspace(1, 0, fo)
        s = max(0, int(round((a + shift) * SR)))
        vo[s:s + len(seg)] += seg
        placed.append({"label": label, "beat": beat, "end": round((off + shift) / BEAT, 2), "t0": round(on + shift, 3), "t1": round(off + shift, 3)})
    print("VO edit:")
    for p, q in zip(placed, placed[1:] + [{"t0": DUR}]):
        gap = q["t0"] - p["t1"]
        print(f"  {p['label']:28s} b{p['beat']:<5}-b{p['end']:<6} {p['t0']:6.3f}-{p['t1']:6.3f}  gap {gap * 1000:+5.0f} ms" + ("  OVERLAP" if gap < 0 else ""))
    x = vo_chain(vo[:N])
    return x / (np.abs(x).max() + 1e-9) * 10 ** (-3 / 20), placed


# ---------------------------------------------------------------- arrangement

def groove(drums, bass, kicks, b0, b1, roots, g=1.0, clap_g=0.33):
    for b in range(b0, b1):
        drums.add(hard_kick(4.0), b, g)
        kicks.append(T(b))
        if b % 2 == 1:
            drums.add(clap(tight=True), b, clap_g, pan=-0.05)
        for s16 in (0.25, 0.5, 0.75):
            drums.add(hat(), b + s16, (0.17 if s16 == 0.5 else 0.1) * g, pan=0.3 if s16 == 0.75 else -0.15)
        for s16, v in ((0.25, 0.5), (0.5, 0.62), (0.75, 0.5)):
            bass.add(rumble(roots[(b - b0) // 4 % len(roots)], T(0.22)), b + s16, v * g)


def opening(b0, b1, lo, hi, drive, drums, kicks, g=0.9):
    """Kicks behind a door that opens."""
    kb = Bus(DUR, BPM)
    for b in range(int(b0), int(np.ceil(b1))):
        kb.add(hard_kick(drive), b, g)
        kicks.append(T(b))
    seg = slice(int(T(b0) * SR), int(T(b1) * SR))
    fc = np.geomspace(lo, hi, seg.stop - seg.start)
    for c in range(2):
        kb.x[c, seg] = sweep_filter(kb.x[c, seg], fc, "lowpass", 0.9)
    drums.x += kb.x


def main():
    drums, bass, music, fx, paper, grid_bus = (Bus(DUR, BPM) for _ in range(6))
    Fm, Db, Ab, Eb = ["F2", "C3", "Ab3", "C4"], ["Db2", "Ab2", "F3", "Ab3"], ["Ab2", "Eb3", "C4", "Eb4"], ["Eb2", "Bb2", "G3", "Bb3"]
    up = lambda ch: [nn[:-1] + str(int(nn[-1]) + 1) for nn in ch]
    kicks = []

    # ---- HOOK b0-4: GEH HEUTE / UM 23:50 UHR / AUF DIESE / WEBSITE
    drums.add(crash(1.8), 0, 0.26)
    bass.add(sub_drop(1.1, 78, 32), 0, 0.8)
    opening(0, 4, 900, 9000, 3.6, drums, kicks, 0.95)
    for b, ch, g in ((0, Fm, 0.62), (1, Fm, 0.7), (2, Db, 0.5), (3, Eb, 0.62)):
        music.add(stab(up(ch), 0.4, 2600 + 500 * b), b, g, pan=0.08 if b % 2 else -0.08)
    for b in (1, 3):
        drums.add(clap(tight=True), b, 0.26, pan=-0.05)
    for k in range(8):
        drums.add(tick(1.3 if k % 2 == 0 else 0.9), k * 0.5, 0.1 + 0.008 * k, pan=0.28 if k % 2 else -0.28)
    fx.add(riser(T(2.6)), 1.4, 0.3)
    snare_roll(3, 4, drums, 0.12, 0.4)

    # ---- GOLD b4-16: the wave, the groove, a glitter of plucks; SEIT 0 UHR b8, KOMPLETT b9, GOLD b10
    groove(drums, bass, kicks, 4, 16, ["F1", "Db1", "Eb1"])
    drums.add(crash(2.6), 4, 0.36)
    bass.add(sub_drop(1.4, 82, 30), 4, 0.85)
    paper.add(rip(0.5, 0.8), 4, 0.5)
    music.add(stab(up(Fm), 0.5, 3600), 4, 0.62)
    for k, nt in enumerate(["F4", "Ab4", "C5", "F5", "Ab5", "C6", "F6", "Ab6"]):
        music.add(ks_pluck(hz(nt), 0.6, bright=0.9, buzz=0.1), 4 + k * 0.125, 0.4, pan=-0.5 + 0.14 * k)
    for off, nt, ln in ((5, "F4", 0.5), (5.75, "Ab4", 0.5), (6.5, "C5", 0.75), (7.25, "Eb5", 0.6)):
        music.add(lead(nt, T(ln)), off, 0.32, pan=0.1)
    drums.add(crash(1.8), 8, 0.2)
    music.add(stab(up(Db), 0.42, 3400), 8, 0.55, pan=-0.1)
    music.add(stab(up(Db), 0.42, 3600), 9, 0.5, pan=0.1)
    music.add(stab(up(Db), 0.7, 4400), 10, 0.75)
    for k, nt in enumerate(["Db5", "F5", "Ab5", "Db6", "F6", "Ab6"]):              # GOLD glitters
        music.add(ks_pluck(hz(nt), 0.7, bright=0.95, buzz=0.05), 10 + k * 0.125, 0.4, pan=0.45 - 0.15 * k)
    arp = ["Eb4", "G4", "Bb4", "Eb5", "G4", "Bb4", "Eb5", "G5"]                    # the page flies past
    for k in range(8):
        music.add(ks_pluck(hz(arp[k]), 0.42, bright=0.8, buzz=0.1), 12 + k * 0.5, 0.3, pan=0.35 if k % 2 else -0.35)
    music.add(stab(up(Eb), 0.42, 3200), 12, 0.42)
    music.add(stab(up(Eb), 0.42, 3600), 14, 0.42)

    # ---- NIGHT b16-23.5: the lights go out, half-time, the clock; then the door opens again
    drums.add(hard_kick(4.6), 16, 1.0)
    kicks.append(T(16))
    fx.add(lights_out(T(3.2)), 16, 0.5)
    bass.add(sub_drop(1.9, 70, 26), 16, 0.95)
    music.add(drone(["F2", "C3", "Ab3"], T(7.4), (300, 1700), attack=0.4, release=0.06), 16.1, 0.5)
    fx.add(sparkler_hiss(T(6.3)), 17, 0.16)
    for b in (17.5, 18, 19.5):                                                     # a heart
        drums.add(hard_kick(2.4), b, 0.55 if b % 1 == 0 else 0.4)
        kicks.append(T(b))
    music.add(stab(up(Db), 0.6, 2200), 17.5, 0.34)
    for k in range(0, 15):
        drums.add(tick(1.4 if k % 2 == 0 else 0.9), 16.5 + k * 0.5, 0.1 + 0.004 * k, pan=0.28 if k % 2 else -0.28)
    opening(20, 23.5, 260, 8000, 3.2, drums, kicks)
    snare_roll(20.5, 23.5, drums, 0.05, 0.44)
    fx.add(riser(T(3.4)), 20.1, 0.34)

    # ---- COUNT b24-34: one sheet per beat, the scale climbs, nothing resolves
    groove(drums, bass, kicks, 24, 34, ["F1", "Db1", "C1"], g=1.0, clap_g=0.36)
    drums.add(crash(2.4), 24, 0.36)
    bass.add(sub_drop(1.2, 80, 30), 24, 0.8)
    for i, nt in enumerate(SCALE):
        b = 24 + i
        g = 0.5 + 0.03 * i
        if i:
            paper.add(rip(0.26 + 0.004 * i, 0.9 + 0.03 * i), b, 0.62 + 0.03 * i, pan=0.12 if i % 2 else -0.12)
        music.add(stab([nt, nt[:-1] + str(int(nt[-1]) + 1)], 0.34, 2600 + 260 * i), b, g, pan=0.06 if i % 2 else -0.06)
        music.add(ks_pluck(hz(nt) * 2, 0.4, bright=0.9, buzz=0.12), b, 0.34 + 0.02 * i)
    snare_roll(28, 34, drums, 0.04, 0.46)
    fx.add(riser(T(9.9)), 24.1, 0.34)

    # ---- WAIT b34-40: the sheet with the 1 is gone, the 0 is not there. DIE 0 b35 / GIBT'S ERST b36 / UM MITTERNACHT b37
    paper.add(rip(0.42, 0.8), 34, 0.85)
    fx.add(sparkler_hiss(T(5.9)), 34.05, 0.3)
    for b, g in ((35, 0.8), (36, 0.8), (37, 1.0)):
        drums.add(hard_kick(2.2), b, 0.6 * g)
        bass.add(sub_drop(0.5, 62, 36), b, 0.4 * g)
    for k, b in enumerate((34.5, 35, 35.5, 36, 36.5, 37, 37.5, 38, 38.5, 39, 39.5)):
        drums.add(tick(1.8 if b % 1 == 0 else 1.0), b, 0.24 if b % 1 == 0 else 0.13, pan=0.2 if k % 2 else -0.2)
    snare_roll(39, 40, drums, 0.06, 0.4)
    fx.add(riser(T(1.8)), 38.2, 0.3)

    # ---- END b40-48: there it is. Voice b41-44.7, alarm b44, last stab b46, the clock runs on into the start
    paper.add(rip(0.5, 0.9), 40, 0.6)
    drums.add(crash(3.0), 40, 0.4)
    bass.add(sub_drop(1.6, 84, 29), 40, 0.95)
    music.add(stab(["F4", "Ab4", "C5", "F5"], 1.0, 4200), 40, 0.75)
    for k, nt in enumerate(["F5", "Ab5", "C6", "F6", "Ab6", "C7"]):
        music.add(ks_pluck(hz(nt), 0.8, bright=0.95, buzz=0.06), 40 + k * 0.125, 0.4, pan=-0.4 + 0.16 * k)
    groove(drums, bass, kicks, 40, 46, ["F1", "Db1"], g=0.92, clap_g=0.28)
    for off, nt, ln in ((42, "C5", 0.4), (42.5, "Eb5", 0.4), (43, "F5", 0.9)):
        music.add(lead(nt, T(ln)), off, 0.2, pan=0.12)
    music.add(stab(up(Db), 0.42, 3400), 44, 0.42, pan=-0.1)
    fx.add(alarm(0.34), 44, 0.5, pan=0.15)
    fx.add(alarm(0.34), 45, 0.5, pan=0.15)
    drums.add(hard_kick(5.0), 46, 1.0)
    kicks.append(T(46))
    drums.add(crash(1.6), 46, 0.26)
    bass.add(sub_drop(0.8, 70, 30), 46, 0.75)
    music.add(stab(["F4", "Ab4", "C5", "F5"], 0.5, 2800), 46, 0.6)
    for k in range(4):
        drums.add(tick(1.2), 46 + k * 0.5, 0.12, pan=0.28 if k % 2 else -0.28)
    for b in range(0, BEATS):
        grid_bus.add(tick(), b, 1.0)

    # ---- mix the bed
    pump = sidechain(kicks, bass.x.shape[1], 0.6, 0.09)
    pump_soft = sidechain(kicks, music.x.shape[1], 0.32, 0.12)
    ir = reverb_ir(2.0, 0.6)
    wet_src = music.x * 0.45 + fx.x * 0.3 + drums.x * 0.04 + paper.x * 0.12
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[: wet_src.shape[1]] for c in range(2)])
    # the room stops with everything else: in the half beat before the count, and when the last sheet is torn off
    gate = np.ones(wet.shape[1])
    for b0, b1 in ((23.5, 24), (34, 34.6)):
        a, b = int(T(b0) * SR), int(T(b1) * SR)
        gate[a:b] = np.linspace(1, 0, b - a) ** 3
    gate[int(T(34.6) * SR):int(T(34.9) * SR)] = 0
    wet *= gate
    bed = drums.x * 0.9 + bass.x * pump * 0.85 + music.x * pump_soft * 0.7 + fx.x * 0.7 + paper.x * 0.9 + wet * 0.35
    bed = np.stack([filt(ch, "highpass", 26) for ch in bed])[:, :N]
    hush = slice(int(T(23.52) * SR), int(T(24) * SR))
    bed[:, hush] *= np.linspace(0.25, 0.0, hush.stop - hush.start) ** 1.5
    bed /= np.abs(bed).max() + 1e-9
    bed *= 10 ** (-3 / 20)
    edge = int(0.012 * SR)                       # only enough to avoid a click: the film loops
    bed[:, -edge:] *= np.linspace(1, 0, edge)
    sf.write(HERE / "music.wav", bed.T, SR, subtype="PCM_24")

    vo, placed = build_vo()
    sf.write(HERE / "vo.wav", np.stack([vo, vo]).T, SR, subtype="PCM_24")
    (FILM / "vo_phrases.json").write_text(json.dumps(placed, indent=1, ensure_ascii=False))

    grid = measure_beats(grid_bus.x[:, :N].mean(axis=0), SR, BPM, n_beats=BEATS + 1)
    if abs(grid["offset"]) < 0.002:              # the score starts on beat 0; what is left is measuring noise
        grid["offset"] = 0.0
        grid["beats"] = [round(i * grid["period"], 5) for i in range(BEATS)]
    mono = bed.mean(axis=0)
    bar_s = 4 * grid["period"]
    grid.update({
        "designed_bpm": BPM,
        "downbeats": grid["beats"][::4],
        "sections": [{"name": nm, "beat": b} for nm, b in SECTIONS],
        "bar_energy": [round(float(np.sqrt(np.mean(mono[max(0, int((grid["offset"] + i * bar_s) * SR)):int((grid["offset"] + (i + 1) * bar_s) * SR)] ** 2) + 1e-12)), 4)
                       for i in range(BEATS // 4)],
        "source": "zaeven-countdown-promo/audio/score.py, measured on the beat-tick stem",
    })
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print(f"beats: {grid['bpm']} bpm, offset {grid['offset'] * 1000:.1f} ms, "
          f"{grid['fit_inliers']}/{len(grid['detected'])} inliers, fit rms {grid['fit_residual_ms']} ms")
    print("bar energy:", " ".join(f"{e:.2f}" for e in grid["bar_energy"]))


if __name__ == "__main__":
    main()
