# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""ZAEVEN – Fanbox 2027 promo (18.33 s, 9:16): the score, the voice-over edit and the beat grid.

    MOTION_REEL_SKILL=<skill> uv run zaeven-fanbox-promo/audio/score.py

144 BPM, 4/4, 44 beats = 11 bars, F minor, hard techno: the sound of the tour promo, plus the box itself
as an instrument (knocks from inside, a pluck for every note that drops in).

  b0-4    HOOK     knock-knock (b0 b0.5), the question, knock-knock (b3 b3.5)
  b4-8    BUILD    filtered kick opens, roll, riser; half a beat of silence before the drop
  b8-16   DROP     groove; stab on "Säwen" (b9), six plucks for the six letters (b10-11.25), stab b12
  b16-24  TOUR     groove; stabs b17 b18.5; a pluck on every eighth for the twelve dates (b18-23.5)
  b24-36  OPEN     half-time and air; a pluck per note that falls in (b29-35.5); roll back up
  b36-44  END      lid slams, groove to b42, final stab, knock-knock (b43 b43.5) -> loops into b0

Voice-over: ElevenLabs Multilingual v2 (via Composio), voice "Adam", take audio/vo/take_adam.mp3; the name
is written „Säwen“ as it is pronounced, the year written out. Cut at the silences, every phrase's speech
onset placed on the grid. Writes audio/vo.wav, audio/music.wav, beats.json and vo_phrases.json.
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
BEATS = 44
DUR = BEATS * BEAT
N = int(round(SR * DUR))
seed(20271)

SECTIONS = [("hook", 0), ("build", 4), ("drop", 8), ("tour", 16), ("open", 24), ("end", 36)]
KNOCKS = [(0, 1.0), (0.5, 0.8), (3, 0.9), (3.5, 0.75), (43, 0.9), (43.5, 0.75)]
# notes that drop into the box: (beat, pitch); film.js reads the same beats
NOTES = [(29, "F4"), (30, "Ab4"), (31, "C5"), (32, "Bb4"), (32.5, "Ab4"), (33, "C5"), (33.5, "Eb5"), (34, "F5"),
         (34.25, "C5"), (34.5, "Eb5"), (34.75, "F5"), (35, "Ab5"), (35.25, "F5"), (35.5, "C6")]


def T(b):
    return b * BEAT


# ---------------------------------------------------------------- instruments (the tour promo's, plus the box)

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


def knock(hard=1.0):
    """Someone knocks from inside: a dull cardboard body, a knuckle on top, the lid rattling after it."""
    n = int(0.42 * SR)
    t = tvec(n)
    f = 92 + 70 * np.exp(-t / 0.012)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.07)
    card = sum(np.sin(2 * np.pi * fr * t + p) * np.exp(-t / d) * a
               for fr, d, a, p in ((214, 0.035, 0.6, 0.3), (347, 0.022, 0.45, 1.1), (561, 0.014, 0.3, 2.0)))
    knuckle = filt(dsp.rng.standard_normal(n) * np.exp(-t / 0.006), "bandpass", [500, 3200]) * 0.9
    x = body + card + knuckle * hard
    # the lid falls back: three quick, lighter taps
    for dt, g in ((0.155, 0.42), (0.215, 0.24), (0.255, 0.12)):
        i = int(dt * SR)
        m = n - i
        tt = tvec(m)
        x[i:] += g * (filt(dsp.rng.standard_normal(m) * np.exp(-tt / 0.008), "bandpass", [700, 4200]) * 1.3
                      + np.sin(2 * np.pi * 260 * tt) * np.exp(-tt / 0.02))
    return np.tanh(1.7 * x) * (1 - np.exp(-t / 0.0006))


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

TAKE = "take_adam"
# (source start, source end, beat of the speech onset, label). Windows sit in the silences between phrases.
PHRASES = [
    (0.00, 0.98, 1.0, "Was ist da drin?"),
    (1.14, 2.29, 4.5, "Vielleicht schon bald:"),
    (2.555, 5.515, 8.38, "Die Säwen Fanbox 2027."),       # "Säwen" is 0.26 s in: b9
    (5.755, 7.02, 17.0, "Limitiert auf der Tour."),
    (7.24, 8.06, 24.5, "Was drin ist?"),
    (8.16, 9.08, 26.5, "Noch offen."),
    (9.32, 10.62, 29.0, "Was würdest du reinpacken?"),
    (10.88, 13.00, 37.0, "Mehr auf Säwen Punkt E-U."),
]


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

def main():
    drums, bass, music, fx, box, grid_bus = (Bus(DUR, BPM) for _ in range(6))
    Fm, Db, Ab, Eb = ["F2", "C3", "Ab3", "C4"], ["Db2", "Ab2", "F3", "Ab3"], ["Ab2", "Eb3", "C4", "Eb4"], ["Eb2", "Bb2", "G3", "Bb3"]
    bars = [Fm, Fm, Db, Eb]
    up = lambda ch: [nn[:-1] + str(int(nn[-1]) + 1) for nn in ch]
    kicks = []

    for b, g in KNOCKS:
        box.add(knock(g), b, 0.95 * g, pan=0.06)

    # ---- HOOK b0-4: knocks, a low drone, the clock
    drums.add(crash(2.0), 0, 0.22)
    bass.add(sub_drop(1.3, 74, 30), 0, 0.75)
    bass.add(sub_drop(0.8, 66, 34), 3, 0.4)
    music.add(drone(Fm[:3], T(7.6), (260, 1500), attack=0.25, release=0.05), 0, 0.5)
    for k in range(0, 15):
        drums.add(tick(1.3 if k % 2 == 0 else 0.9), k * 0.5, 0.06 + 0.006 * k, pan=0.28 if k % 2 else -0.28)

    # ---- BUILD b4-7.5: the kick comes in low-passed and opens; a roll and a riser; then nothing
    kb = Bus(DUR, BPM)
    for b in (4, 5, 6, 7):
        kb.add(hard_kick(3.0), b, 0.9)
        kicks.append(T(b))
    seg = slice(int(T(4) * SR), int(T(7.5) * SR))
    fc = np.geomspace(260, 8000, seg.stop - seg.start)
    for c in range(2):
        kb.x[c, seg] = sweep_filter(kb.x[c, seg], fc, "lowpass", 0.9)
    drums.x += kb.x
    snare_roll(5, 7.5, drums, 0.06, 0.42)
    fx.add(riser(T(3.4)), 4.1, 0.32)

    # ---- DROP b8-16 and TOUR b16-24: the groove
    for b in range(8, 24):
        drums.add(hard_kick(4.0), b, 1.0)
        kicks.append(T(b))
        if b % 2 == 1:
            drums.add(clap(tight=True), b, 0.33, pan=-0.05)
        for s16 in (0.25, 0.5, 0.75):
            drums.add(hat(), b + s16, 0.17 if s16 == 0.5 else 0.1, pan=0.3 if s16 == 0.75 else -0.15)
        root = bars[((b - 8) // 4) % 4][0].replace("2", "1")
        for s16, g in ((0.25, 0.5), (0.5, 0.62), (0.75, 0.5)):
            bass.add(rumble(root, T(0.22)), b + s16, g)
    drums.add(crash(2.6), 8, 0.36)
    bass.add(sub_drop(1.4, 82, 30), 8, 0.85)
    music.add(stab(up(Fm), 0.5, 3400), 8, 0.5)
    music.add(stab(up(Fm), 0.42, 4200), 9, 0.72, pan=0.08)
    for k, nt in enumerate(["F4", "Ab4", "C5", "F5", "Ab5", "C6"]):                 # six letters
        music.add(ks_pluck(hz(nt), 0.5, bright=0.85, buzz=0.16), 10 + k * 0.25, 0.56, pan=-0.3 + 0.12 * k)
    drums.add(crash(1.8), 12, 0.2)
    music.add(stab(up(Fm), 0.6, 3800), 12, 0.6)
    for nt, off, ln in (("F4", 13, 0.5), ("Ab4", 13.75, 0.5), ("C5", 14.5, 0.75)):
        music.add(lead(nt, T(ln)), off, 0.34, pan=0.1)
    drums.add(crash(2.0), 16, 0.24)
    music.add(stab(up(Db), 0.42, 3400), 16, 0.45, pan=-0.1)
    music.add(stab(up(Db), 0.42, 3600), 17, 0.5, pan=0.1)
    music.add(stab(up(Db), 0.42, 3600), 18.5, 0.5, pan=-0.1)
    dates = ["F4", "Ab4", "Db5", "F5", "Eb4", "G4", "Bb4", "Eb5", "G4", "Bb4", "Eb5", "G5"]     # twelve dates, one per eighth
    for k, nt in enumerate(dates):
        music.add(ks_pluck(hz(nt), 0.42, bright=0.8, buzz=0.1), 18 + k * 0.5, 0.3 + 0.008 * k, pan=0.35 if k % 2 else -0.35)
    music.add(stab(up(Eb), 0.5, 3000), 23, 0.4)

    # ---- OPEN b24-36: half-time, room for the question
    music.add(drone(["Db2", "Ab2", "F3"], T(5.2), (420, 1300), attack=0.3, release=0.6), 24, 0.42)
    music.add(drone(["F2", "C3", "Ab3"], T(6.6), (420, 2600), attack=0.3, release=0.1), 29, 0.4)
    drums.add(hard_kick(3.4), 24, 0.85)
    kicks.append(T(24))
    drums.add(hard_kick(4.2), 26.5, 0.95)
    kicks.append(T(26.5))
    drums.add(crash(1.8), 26.5, 0.17)
    music.add(stab(up(Db), 0.7, 3200), 26.5, 0.5)
    for k in range(0, 23):                                                         # the clock keeps going
        b = 24.5 + k * 0.5
        drums.add(tick(1.2 if k % 2 else 0.9), b, 0.07 + 0.002 * k, pan=0.28 if k % 2 else -0.28)
    for b in (28, 29, 30, 31):
        drums.add(hard_kick(2.6), b, 0.5)
        kicks.append(T(b))
    for i, (b, nt) in enumerate(NOTES):
        g = 0.48 + 0.012 * i
        music.add(ks_pluck(hz(nt), 0.7, bright=0.7, buzz=0.12), b, g, pan=0.3 * np.sin(i * 2.4))
        music.add(ks_pluck(hz(nt) / 2, 0.6, bright=0.45, buzz=0.05), b, g * 0.5)
    ko = Bus(DUR, BPM)
    for b in (32, 33, 34, 35):
        ko.add(hard_kick(3.4), b, 0.9)
        kicks.append(T(b))
    seg = slice(int(T(32) * SR), int(T(35.75) * SR))
    fc = np.geomspace(500, 9000, seg.stop - seg.start)
    for c in range(2):
        ko.x[c, seg] = sweep_filter(ko.x[c, seg], fc, "lowpass", 0.9)
    drums.x += ko.x
    snare_roll(33, 35.6, drums, 0.05, 0.42)
    fx.add(riser(T(3.4)), 32.2, 0.26)

    # ---- END b36-44: the lid slams; groove to b42; the last stab; knocks again
    drums.add(hard_kick(5.0), 36, 1.0)
    drums.add(crash(2.8), 36, 0.38)
    bass.add(sub_drop(1.8, 74, 29), 36, 0.9)
    music.add(stab(up(Fm), 0.9, 3600), 36, 0.55)
    for b in range(37, 42):
        drums.add(hard_kick(3.6), b, 0.86)
        kicks.append(T(b))
        if b % 2 == 1:
            drums.add(clap(tight=True), b, 0.25, pan=-0.05)
        drums.add(hat(), b + 0.5, 0.13, pan=0.2)
        root = bars[((b - 36) // 4) % 4][0].replace("2", "1")
        for s16, g in ((0.25, 0.4), (0.5, 0.5), (0.75, 0.4)):
            bass.add(rumble(root, T(0.22)), b + s16, g)
    music.add(stab(up(Fm), 0.4, 3400), 38.5, 0.34, pan=0.1)
    music.add(stab(up(Fm), 0.4, 4000), 40, 0.5, pan=-0.1)
    drums.add(hard_kick(5.0), 42, 1.0)
    drums.add(crash(1.8), 42, 0.26)
    bass.add(sub_drop(0.8, 70, 30), 42, 0.75)
    music.add(stab(["F3", "C4", "Ab4", "C5"], 0.5, 2400), 42, 0.55)
    for k in range(4):
        drums.add(tick(1.0), 42 + k * 0.5, 0.07, pan=0.28 if k % 2 else -0.28)
    for b in range(0, BEATS):
        grid_bus.add(tick(), b, 1.0)

    # ---- mix the bed
    pump = sidechain(kicks + [T(36), T(42)], bass.x.shape[1], 0.6, 0.09)
    pump_soft = sidechain(kicks, music.x.shape[1], 0.32, 0.12)
    ir = reverb_ir(2.0, 0.6)
    wet_src = music.x * 0.45 + fx.x * 0.3 + drums.x * 0.04 + box.x * 0.16
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[: wet_src.shape[1]] for c in range(2)])
    # the room stops with everything else in the half beat before the drop
    gate = np.ones(wet.shape[1])
    a, b = int(T(7.5) * SR), int(T(8) * SR)
    gate[a:b] = np.linspace(1, 0, b - a) ** 3
    wet *= gate
    bed = drums.x * 0.9 + bass.x * pump * 0.85 + music.x * pump_soft * 0.7 + fx.x * 0.7 + box.x * 1.0 + wet * 0.35
    bed = np.stack([filt(ch, "highpass", 26) for ch in bed])[:, :N]
    hush = slice(int(T(7.52) * SR), int(T(8) * SR))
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
        "source": "zaeven-fanbox-promo/audio/score.py, measured on the beat-tick stem",
    })
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print(f"beats: {grid['bpm']} bpm, offset {grid['offset'] * 1000:.1f} ms, "
          f"{grid['fit_inliers']}/{len(grid['detected'])} inliers, fit rms {grid['fit_residual_ms']} ms")
    print("bar energy:", " ".join(f"{e:.2f}" for e in grid["bar_energy"]))


if __name__ == "__main__":
    main()
