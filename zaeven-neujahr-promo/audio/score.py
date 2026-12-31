# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""ZAEVEN – Frohes neues Jahr 2027 (20 s, 9:16): the score, the spoken lines and the beat grid.

    MOTION_REEL_SKILL=<skill> uv run zaeven-neujahr-promo/audio/score.py

144 BPM, 4/4, 48 beats = 12 bars. The second half of the countdown film: its instruments come from
../../zaeven-countdown-promo/audio/score.py, and its scale goes on where it stopped there.

  b0-4    COUNT    3, 2, 1 on C, Db, E; the 0 is the F that was missing. Half a beat of nothing
  b4-12   SKY      drop: fireworks, the tune (Db Ab Eb Fm), 2027 on b7, the wish on b8
  b12-20  OFFER    the paper comes up, NUR NOCH b13, HEUTE b14, a roll, 70 % b16
  b20-28  TICKET   one note per letter of the code (b20.5-b23), the prices b24/b25 and b26/b27
  b28-36  PHONE    the kick behind a door, a clock; the tap on b30; roll, riser, half a beat of nothing
  b36-48  TOUR     the tune again, the voice, last stab b46, crackling

Voice (ElevenLabs Multilingual v2, "Adam"), cut from two takes made before: "Säwen", "Tour 2027" from the tour
promo, "Säwen Punkt E-U" from the fan box promo.
Writes audio/vo.wav, audio/music.wav, beats.json and vo_phrases.json.
"""
import importlib.util
import json
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf
from scipy import signal

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True                       # the countdown film's folder stays as it is
FILM = HERE.parent
_spec = importlib.util.spec_from_file_location("countdown_score", FILM.parent / "zaeven-countdown-promo/audio/score.py")
C = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(C)
from dsp import *  # noqa: E402,F403  (the countdown score has put it on the path)
import dsp  # noqa: E402

BPM, BEAT = C.BPM, C.BEAT
BEATS = 48
DUR = BEATS * BEAT
N = int(round(SR * DUR))
C.DUR, C.N = DUR, N
seed(20271)
T = C.T
SECTIONS = [("count", 0), ("sky", 4), ("offer", 12), ("ticket", 20), ("phone", 28), ("tour", 36)]
CODE_AT, CODE_STEP = 20.5, 0.25                      # film.js: one letter of NEW YEAR 2027 per 16th


# ---------------------------------------------------------------- fireworks

def whistle(length):
    """A rocket on its way up."""
    n = int(length * SR)
    t = tvec(n)
    p = t / length
    f = 700 + 1900 * p ** 0.7 + 30 * np.sin(2 * np.pi * 31 * t)
    x = 0.5 * np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.5 * sweep_filter(dsp.rng.standard_normal(n), f * 1.4, "bandpass", 4.0)
    return x * np.minimum(p / 0.3, 1) * (1 - p ** 8) * 0.6


def bang(size=1.0):
    """The burst: a blow in the chest, the slap in front of it and a tail that rolls away."""
    n = int((0.7 + 0.5 * size) * SR)
    t = tvec(n)
    f = 38 + 85 * np.exp(-t / 0.045)
    low = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / (0.12 + 0.08 * size))
    noise = dsp.rng.standard_normal(n)
    slap = filt(noise, "bandpass", [500, 3800]) * np.exp(-t / 0.018)
    tail = sweep_filter(noise, 260 + 1500 * np.exp(-t / 0.09), "lowpass", 0.8) * np.exp(-t / (0.16 + 0.12 * size))
    return np.tanh(1.8 * (0.95 * low + 0.5 * slap + 1.1 * tail)) * np.clip((t[-1] - t) / 0.1, 0, 1)


def crackle(length, dense=0.011):
    """Gold that burns out: hundreds of tiny snaps that thin out."""
    n = int(length * SR)
    x = np.zeros(n)
    at = 0.0
    while at < length - 0.02:
        p = at / length
        i, m = int(at * SR), int(0.01 * SR)
        x[i:i + m] += dsp.rng.standard_normal(m) * np.exp(-tvec(m) / dsp.rng.uniform(0.0006, 0.0022)) * dsp.rng.uniform(0.2, 1.0) * (1 - p) ** 1.2
        at += dsp.rng.exponential(dense * (1 + 2.5 * p))
    return filt(x, "highpass", 2400) * 0.8


def roar(length):
    """Many people, far away: no voices, only the rush of them."""
    n = int(length * SR)
    t = tvec(n)
    x = sum(filt(dsp.rng.standard_normal(n), "bandpass", [f * 0.86, f * 1.16]) * a * (0.7 + 0.3 * np.sin(2 * np.pi * r * t + r * 9)) for f, a, r in ((620, 1.0, 0.9), (1050, 0.9, 1.3), (1750, 0.5, 0.7), (2700, 0.3, 1.9)))
    return x * np.minimum(t / 0.25, 1) * np.clip((length - t) / (length * 0.5), 0, 1) ** 1.3 * 0.5


# ---------------------------------------------------------------- voice

# (take, source start, source end, beat of the onset, label)
PHRASES = [("tour_adam", 0.00, 0.80, 36.75, "Säwen"), ("tour_adam", 1.15, 3.20, 38.6, "Tour 2027"), ("fanbox_adam", 11.43, 13.00, 43.75, "Säwen Punkt E-U.")]


def build_vo():
    takes = {k: librosa.load(HERE / "vo" / f"{k}.mp3", sr=SR, mono=True)[0] for k in {p[0] for p in PHRASES}}
    vo, placed = np.zeros(N + SR), []
    for take, a, b, beat, label in PHRASES:
        y = takes[take]
        seg = y[int(a * SR):int(b * SR)].copy()
        hop = int(SR * 0.005)
        db = librosa.amplitude_to_db(librosa.feature.rms(y=seg, frame_length=hop * 4, hop_length=hop)[0], ref=np.abs(y).max())
        loud = np.nonzero(db > db.max() - 28)[0]
        on, off = loud[0] * 0.005 - 0.015, loud[-1] * 0.005 + 0.03
        seg /= np.sqrt(np.mean(seg[int(max(0, on) * SR):int(off * SR)] ** 2)) + 1e-9          # two takes, one loudness
        fi, fo = int(0.004 * SR), int(0.02 * SR)
        seg[:fi] *= np.linspace(0, 1, fi)
        seg[-fo:] *= np.linspace(1, 0, fo)
        s = max(0, int(round((T(beat) - on) * SR)))
        vo[s:s + len(seg)] += seg * 0.1
        placed.append({"label": label, "beat": beat, "end": round((T(beat) + off - on) / BEAT, 2), "t0": round(T(beat), 3), "t1": round(T(beat) + off - on, 3)})
    print("VO edit:")
    for p, q in zip(placed, placed[1:] + [{"t0": DUR}]):
        gap = q["t0"] - p["t1"]
        print(f"  {p['label']:18s} b{p['beat']:<6}-b{p['end']:<6} {p['t0']:6.3f}-{p['t1']:6.3f}  gap {gap * 1000:+5.0f} ms" + ("  OVERLAP" if gap < 0 else ""))
    x = C.vo_chain(vo[:N])
    return x / (np.abs(x).max() + 1e-9) * 10 ** (-3 / 20), placed


# ---------------------------------------------------------------- arrangement

CHORDS = {"Db": ("Db1", ["Db3", "Ab3", "F4", "Ab4"]), "Ab": ("Ab1", ["Ab3", "C4", "Eb4", "Ab4"]), "Eb": ("Eb1", ["Eb3", "Bb3", "G4", "Bb4"]), "Fm": ("F1", ["F3", "C4", "F4", "Ab4"])}
TUNE = [(0, "F5", 0.75), (0.75, "Ab5", 0.75), (1.5, "C6", 0.5), (2, "C6", 0.75), (2.75, "Bb5", 0.75), (3.5, "Ab5", 0.5),
        (4, "Bb5", 0.75), (4.75, "G5", 0.75), (5.5, "Eb5", 0.5), (6, "F5", 1.4)]


def octave(note, by):
    return note[:-1] + str(int(note[-1]) + by)


def party(buses, kicks, b0, prog, g=1.0):
    """Kick on every beat, the bass between them, one wide chord per two beats."""
    drums, bass, music = buses
    for k, name in enumerate(prog):
        root, notes = CHORDS[name]
        at = b0 + 2 * k
        music.add(pad_chord(notes + [octave(notes[-1], 1)], T(1.98), (1500, 5200), attack=0.004, release=0.05, voices=5, detune=0.18), at, 0.62 * g)
        for b in range(at, at + 2):
            drums.add(C.hard_kick(4.2), b, g)
            kicks.append(T(b))
            if b % 2 == 1:
                drums.add(clap(tight=True), b, 0.34 * g, pan=-0.05)
            for s16 in (0.25, 0.5, 0.75):
                drums.add(hat(), b + s16, (0.2 if s16 == 0.5 else 0.1) * g, pan=0.3 if s16 == 0.75 else -0.15)
                bass.add(C.rumble(root, T(0.22)), b + s16, (0.62 if s16 == 0.5 else 0.5) * g)


def tune(music, b0, g, notes=TUNE):
    for off, nt, ln in notes:
        music.add(C.lead(nt, T(ln) * 0.96), b0 + off, g, pan=0.08)
        music.add(C.lead(octave(nt, -1), T(ln) * 0.96), b0 + off, g * 0.7, pan=-0.1)


# (beat, size): the same bursts as SKY in film.js
BURSTS = [(4, 1.6), (4.5, 0.9), (5.5, 0.6), (6.25, 0.7), (8, 1.2), (9, 0.9), (9.75, 0.6), (10.5, 0.8), (11, 0.6),
          (36, 1.6), (37.5, 0.6), (39, 0.7), (40, 0.9), (41.5, 0.6), (42.5, 0.7), (44, 0.8), (45, 0.6), (46, 1.3), (46.75, 0.7), (47.25, 0.6)]


def main():
    drums, bass, music, fx, paper, sky, grid_bus = (Bus(DUR, BPM) for _ in range(7))
    kicks = []

    # ---- COUNT b0-4: one sheet per beat; the 0 is the note that was missing
    C.groove(drums, bass, kicks, 0, 3, ["C1"], g=1.0, clap_g=0.36)
    drums.add(crash(1.6), 0, 0.3)
    for i, nt in enumerate(["C5", "Db5", "E5"]):
        paper.add(C.rip(0.28, 1.05 + 0.05 * i), i, 0.78, pan=0.12 if i % 2 else -0.12)
        music.add(C.stab([nt, octave(nt, 1)], 0.36, 4300 + 400 * i), i, 0.72, pan=0.06 if i % 2 else -0.06)
        music.add(ks_pluck(hz(nt) * 2, 0.4, bright=0.9, buzz=0.12), i, 0.5)
    C.snare_roll(1, 3, drums, 0.12, 0.5)
    fx.add(riser(T(2.9)), 0.05, 0.36)
    for k in range(7):
        sky.add(whistle(T(0.8 + 0.05 * (k % 3))), 2.15 + 0.05 * (k % 3), 0.16, pan=-0.75 + 0.25 * k)
    paper.add(C.rip(0.42, 0.9), 3, 0.8)
    drums.add(C.hard_kick(5.0), 3, 1.0)
    kicks.append(T(3))
    drums.add(crash(1.4), 3, 0.34)
    music.add(C.stab(["F4", "C5", "F5", "Ab5"], T(0.62), 6000), 3, 0.9)
    music.add(ks_pluck(hz("F6"), 0.6, bright=0.95, buzz=0.04), 3, 0.6)
    for k in range(5):
        sky.add(bang(0.5), 3 + 0.03 * k, 0.24, pan=-0.6 + 0.3 * k)
    sky.add(crackle(T(0.7)), 3.05, 0.4)

    # ---- SKY b4-12 and TOUR b36-48: the same tune, first alone, then around the voice
    for b0 in (4, 36):
        drums.add(crash(3.0), b0, 0.42)
        bass.add(sub_drop(1.6, 86, 28), b0, 1.0)
        party((drums, bass, music), kicks, b0, ["Db", "Ab", "Eb", "Fm"])
    tune(music, 4, 0.36)
    tune(music, 36, 0.17, [n for n in TUNE if n[0] < 0.7 or n[0] >= 6])
    party((drums, bass, music), kicks, 44, ["Db"])
    for b, size in BURSTS:
        sky.add(bang(size), b, 0.4 + 0.3 * size, pan=0.7 * np.sin(b * 2.3))
        sky.add(crackle(0.55 + 0.5 * size), b + 0.35, 0.2 + 0.16 * size, pan=0.7 * np.sin(b * 2.3))
        if b % 1 == 0 and b not in (4, 36):
            sky.add(whistle(T(0.7)), b - 0.72, 0.1, pan=0.7 * np.sin(b * 2.3))
    fx.add(roar(T(7.6)), 4.1, 0.5)
    fx.add(roar(T(9.0)), 36.2, 0.34)
    for k in range(4):                                                             # 2 0 2 7 as paper, b7
        music.add(ks_pluck(hz(["F5", "Ab5", "C6", "F6"][k]), 0.7, bright=0.95, buzz=0.08), 7 + 0.25 * k, 0.55, pan=-0.45 + 0.3 * k)
        drums.add(C.snare(), 7 + 0.25 * k, 0.34)
    drums.add(crash(2.2), 8, 0.32)

    # ---- OFFER b12-20
    C.groove(drums, bass, kicks, 12, 28, ["Db1", "Eb1", "F1", "Eb1"], g=0.96)
    paper.add(C.rip(0.55, 0.75), 11.6, 0.6)
    drums.add(crash(1.8), 12, 0.3)
    bass.add(sub_drop(1.0, 78, 32), 12, 0.7)
    paper.add(C.rip(0.16, 1.0), 12.5, 0.4)
    music.add(C.stab(["Db4", "F4", "Ab4", "Db5"], 0.4, 3000), 12, 0.45)
    music.add(C.stab(["Db4", "F4", "Ab4", "Db5"], 0.4, 3400), 13, 0.55)
    music.add(C.stab(["Db4", "F4", "Ab4", "Db5"], 0.5, 4200), 14, 0.7)
    C.snare_roll(14.75, 16, drums, 0.12, 0.6)
    fx.add(riser(T(1.9)), 14.05, 0.26)
    music.add(C.stab(["Eb4", "G4", "Bb4", "Eb5"], T(0.95), 5600), 16, 1.0)
    drums.add(crash(2.4), 16, 0.42)
    bass.add(sub_drop(1.4, 84, 29), 16, 0.95)
    for k, nt in enumerate(["Eb5", "G5", "Bb5", "Eb6", "G6", "Bb6"]):
        music.add(ks_pluck(hz(nt), 0.7, bright=0.95, buzz=0.05), 16 + k * 0.125, 0.42, pan=0.45 - 0.15 * k)
    music.add(C.stab(["Eb4", "G4", "Bb4", "Eb5"], 0.35, 3400), 17, 0.5)
    music.add(C.stab(["Eb4", "G4", "Bb4", "Eb5"], 0.35, 3800), 18.5, 0.55)

    # ---- TICKET b20-28: the page is torn away, one note per letter, then two prices
    paper.add(C.rip(0.5, 0.85), 20, 0.9)
    drums.add(crash(1.6), 20, 0.24)
    music.add(C.stab(["F4", "Ab4", "C5", "F5"], 0.4, 3200), 20, 0.6)
    for k, nt in enumerate(["F4", "Ab4", "Bb4", "C5", "Eb5", "F5", "Ab5", "Bb5", "C6", "Eb6", "F6"]):
        at = CODE_AT + CODE_STEP * k
        music.add(ks_pluck(hz(nt), 0.55, bright=0.95, buzz=0.14), at, 0.62, pan=-0.4 + 0.08 * k)
        drums.add(C.tick(1.0), at, 0.14, pan=0.2)
    for b in (24, 26):
        ch = ["Eb4", "G4", "Bb4"]
        music.add(C.stab(ch, 0.3, 2400), b, 0.42, pan=-0.1)
        music.add(C.stab([octave(n, 1) for n in ch] + ["Eb6"], T(0.8), 5200), b + 1, 0.7, pan=0.1)
        for k, nt in enumerate(["Bb5", "Eb6", "G6"]):
            music.add(ks_pluck(hz(nt), 0.6, bright=0.95, buzz=0.05), b + 1 + k * 0.125, 0.4, pan=0.2 * k - 0.2)
    fx.add(riser(T(3.8)), 24.1, 0.2)

    # ---- PHONE b28-36: the kick behind a door, the clock, the tap on b30
    drums.add(crash(1.6), 28, 0.26)
    bass.add(sub_drop(1.2, 74, 30), 28, 0.75)
    C.opening(28, 35.5, 420, 9000, 3.4, drums, kicks, 0.9)
    music.add(C.drone(["Db3", "Ab3", "F4"], T(4.0), (500, 1500), attack=0.05, release=0.2), 28, 0.5)
    music.add(C.drone(["Eb3", "Bb3", "G4"], T(3.45), (900, 4200), attack=0.05, release=0.05), 32, 0.55)
    for k in range(15):
        drums.add(C.tick(1.7 if k % 2 == 0 else 1.0), 28 + 0.5 * k, 0.2 if k % 2 == 0 else 0.12, pan=0.25 if k % 2 else -0.25)
    for k, nt in enumerate(["F5", "C6", "F6"]):
        music.add(ks_pluck(hz(nt), 0.8, bright=0.95, buzz=0.05), 30 + 0.125 * k, 0.5, pan=0.2 * k - 0.2)
    music.add(C.stab(["Db4", "F4", "Ab4", "Db5"], 0.5, 4200), 31, 0.6)
    for b, c in ((33, 3600), (34, 5000)):
        music.add(C.stab(["Eb4", "G4", "Bb4", "Eb5"], 0.45, c), b, 0.65)
    C.snare_roll(33.5, 35.5, drums, 0.08, 0.55)
    fx.add(riser(T(3.4)), 32.1, 0.4)

    # ---- the last stab, and gold that burns out
    drums.add(C.hard_kick(5.2), 46, 1.0)
    kicks.append(T(46))
    drums.add(crash(1.8), 46, 0.34)
    bass.add(sub_drop(0.9, 74, 30), 46, 0.8)
    music.add(C.stab(["F4", "Ab4", "C5", "F5"], 0.6, 4600), 46, 0.8)
    for b in range(0, BEATS):
        grid_bus.add(C.tick(), b, 1.0)

    # ---- mix the bed
    pump = sidechain(kicks, bass.x.shape[1], 0.6, 0.09)
    pump_soft = sidechain(kicks, music.x.shape[1], 0.45, 0.12)
    ir = reverb_ir(2.2, 0.55)
    wet_src = music.x * 0.42 + fx.x * 0.3 + drums.x * 0.04 + paper.x * 0.12 + sky.x * 0.4
    wet = np.stack([signal.fftconvolve(wet_src[c], ir[c])[: wet_src.shape[1]] for c in range(2)])
    bed = drums.x * 0.9 + bass.x * pump * 0.85 + music.x * pump_soft * 0.66 + fx.x * 0.62 + paper.x * 0.85 + sky.x * 0.62 + wet * 0.35
    bed = np.stack([filt(ch, "highpass", 26) for ch in bed])[:, :N]
    for b0, b1, deep in ((3.55, 4, 0.12), (35.5, 36, 0.0)):                         # hold your breath
        a, b = int(T(b0) * SR), int(T(b1) * SR)
        f = int(0.03 * SR)
        bed[:, a:b] *= np.concatenate([np.linspace(1, deep, f), np.full(b - a - f, deep)])
    bed /= np.abs(bed).max() + 1e-9
    bed *= 10 ** (-3 / 20)
    edge = int(0.012 * SR)
    bed[:, -edge:] *= np.linspace(1, 0, edge)
    sf.write(HERE / "music.wav", bed.T, SR, subtype="PCM_24")

    vo, placed = build_vo()
    sf.write(HERE / "vo.wav", np.stack([vo, vo]).T, SR, subtype="PCM_24")
    (FILM / "vo_phrases.json").write_text(json.dumps(placed, indent=1, ensure_ascii=False))

    grid = measure_beats(grid_bus.x[:, :N].mean(axis=0), SR, BPM, n_beats=BEATS + 1)
    if abs(grid["offset"]) < 0.002:
        grid["offset"] = 0.0
        grid["beats"] = [round(i * grid["period"], 5) for i in range(BEATS)]
    mono = bed.mean(axis=0)
    bar_s = 4 * grid["period"]
    grid.update({
        "designed_bpm": BPM,
        "downbeats": grid["beats"][::4],
        "sections": [{"name": nm, "beat": b} for nm, b in SECTIONS],
        "bar_energy": [round(float(np.sqrt(np.mean(mono[int(i * bar_s * SR):int((i + 1) * bar_s * SR)] ** 2) + 1e-12)), 4) for i in range(BEATS // 4)],
    })
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))
    print("grid", {k: grid[k] for k in ("bpm", "offset", "period")}, "\nbars", grid["bar_energy"])


if __name__ == "__main__":
    main()
