# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""FREIRAUM – The Next Chapter: original cinematic score + German voice-over placement.

    MOTION_REEL_SKILL=<skill> uv run freiraum-next-chapter/audio/score.py

60 s, designed grid 120 BPM (beat = 0.5 s, offset 0), D minor -> D major on the final pulse.
Chapters (brief): 0 silence | 7 behind the scenes | 16 development | 29 mission | 42 REVEAL | 53 final.

Reads  audio/vo/take_a.mp3 (ElevenLabs "George", multilingual v2) + take_a_words.json (whisper words)
Writes audio/music.wav, audio/vo.wav, beats.json, vo.json (phrases + words in film time)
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

HERE = Path(__file__).resolve().parent
FILM = HERE.parent
BPM = 120
BEAT = 60 / BPM
DUR = 60.0
N = int(SR * DUR)
seed(20261210)
R = np.random.default_rng(20261210)

# ---------------------------------------------------------------- voice-over: phrases -> film time
# (first word, last word, film time of the speech onset in seconds)
PHRASES = [
    (0, 4, 1.00),     # Es war eine Weile still.
    (5, 9, 8.00),     # Aber wir haben nie aufgehört.
    (10, 11, 17.00),  # Neue Ideen,
    (12, 13, 20.75),  # neue Möglichkeiten,
    (14, 16, 24.75),  # eine stärkere Vision.
    (17, 22, 30.00),  # Für alle, die einen Neuanfang brauchen.
    (23, 27, 34.00),  # Für alle, die Unterstützung brauchen.
    (28, 33, 38.00),  # Für alle, die eine Chance verdienen.
    (34, 40, 44.50),  # Wir haben nie aufgehört, daran zu glauben.
    (41, 47, 48.50),  # Wir haben nie aufgehört, daran zu bauen.
    (48, 48, 54.00),  # Freiraum.
    (49, 51, 55.00),  # Das nächste Kapitel.
    (52, 56, 56.75),  # Das ist erst der Anfang.
]


def build_vo():
    take, _ = librosa.load(HERE / "vo/take_a.mp3", sr=SR, mono=True)
    words = json.loads((HERE / "vo/take_a_words.json").read_text())
    hop = SR // 200
    rms = np.sqrt(np.convolve(take ** 2, np.ones(hop * 2) / (hop * 2), mode="same") + 1e-12)
    db = 20 * np.log10(rms / rms.max())
    speech = db > -46

    def onset_near(t, back=0.25, fwd=0.2):
        a, b = int(max(0, t - back) * SR), int(min(len(take) / SR, t + fwd) * SR)
        seg = speech[a:b]
        # first speech sample after the last silence in the window before t
        i = np.nonzero(seg)[0]
        if not len(i):
            return t
        sil = np.nonzero(~seg[: max(1, int((t - max(0, t - back)) * SR))])[0]
        start = (sil[-1] + 1) if len(sil) else i[0]
        return (a + start) / SR

    def offset_near(t, fwd=0.35):
        a, b = int(t * SR), int(min(len(take) / SR, t + fwd) * SR)
        seg = speech[a:b]
        nz = np.nonzero(~seg)[0]
        return (a + (nz[0] if len(nz) else len(seg))) / SR

    vo = np.zeros(N + SR)
    out_words, out_phr = [], []
    prev_end = -1
    for (w0, w1, at) in PHRASES:
        s = onset_near(words[w0]["s"])
        e = offset_near(words[w1]["e"] - 0.05) + 0.12          # keep the breath-out tail
        a, b = int((s - 0.10) * SR), int(e * SR)
        clip = take[max(0, a):b].copy()
        f = int(0.03 * SR)
        clip[:f] *= np.linspace(0, 1, f) ** 2
        clip[-int(0.08 * SR):] *= np.linspace(1, 0, int(0.08 * SR)) ** 2
        start = int((at - 0.10) * SR)
        vo[start:start + len(clip)] += clip
        shift = at - s
        if at < prev_end:
            print(f"OVERLAP at {at}")
        prev_end = at + (e - s)
        ws = []
        for k in range(w0, w1 + 1):
            ws.append({"w": words[k]["w"], "t0": round(words[k]["s"] + shift, 3), "t1": round(words[k]["e"] + shift, 3)})
        ws[0]["t0"] = round(at, 3)
        out_words += ws
        out_phr.append({"text": " ".join(x["w"] for x in ws), "t0": round(at, 3), "t1": round(at + (e - s), 3)})
        print(f"  {at:6.2f}-{at + e - s:6.2f}  {out_phr[-1]['text']}")
    return vo[:N], out_words, out_phr


def vo_chain(x):
    x = filt(x, "highpass", 75)
    x = peq(x, 250, -2.0, 0.9)
    x = peq(x, 3200, 2.2, 0.8)
    x = peq(x, 7500, -1.5, 1.2)              # soften sibilance
    env = env_follow(x, 0.004, 0.12)
    thr = 0.18
    g = np.where(env > thr, (thr + (env - thr) / 3) / np.maximum(env, 1e-9), 1.0)
    x = x * g
    st = np.stack([x, x])
    ir = reverb_ir(1.8, 0.45, seed_=11)
    wet = np.stack([signal.fftconvolve(st[c], ir[c])[: st.shape[1]] for c in range(2)])
    wet = np.stack([filt(ch, "highpass", 300) for ch in wet])
    return st + 0.10 * wet


# ---------------------------------------------------------------- instruments

def vib(n, rate=5.3, depth=0.0018, ph=None):
    t = tvec(n)
    ph = R.uniform(0, 2 * np.pi) if ph is None else ph
    d = np.clip(t / 0.8, 0, 1)                                      # vibrato blooms in
    return 1 + depth * d * np.sin(2 * np.pi * (rate + R.uniform(-0.4, 0.4)) * t + ph)


def env_ar(n, a, r, curve=1.6):
    t = tvec(n)
    e = np.clip(t / max(a, 1e-4), 0, 1) ** curve
    rel = np.clip((n / SR - t) / max(r, 1e-4), 0, 1)
    return e * rel


def strings(notes, length, a=0.9, r=1.2, cutoff=3200, voices=6, det=9, bright=1.0):
    """Section strings: detuned saws with vibrato, soft bow, stereo spread."""
    n = int(length * SR)
    L, Rr = np.zeros(n), np.zeros(n)
    for ni, nt in enumerate(notes):
        f = hz(nt)
        for v in range(voices):
            cents = (v - (voices - 1) / 2) / ((voices - 1) / 2) * det
            x = saw(f * 2 ** (cents / 1200) * vib(n), n, phase0=R.uniform())
            pan = 0.5 + 0.38 * np.sin(v * 2.1 + ni * 1.3)
            L += x * np.sqrt(1 - pan)
            Rr += x * np.sqrt(pan)
    out = np.stack([L, Rr]) / np.sqrt(len(notes) * voices)
    out = np.stack([filt(filt(ch, "lowpass", cutoff * bright), "highpass", 70) for ch in out])
    out = np.stack([peq(ch, 1800, -3.0, 0.7) for ch in out])        # tame the synth "buzz"
    return out * env_ar(n, a, r)


def spiccato(note, length=0.22, cutoff=1400):
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = saw(f, n, R.uniform()) + saw(f * 1.004, n, R.uniform()) + 0.5 * saw(f * 0.5, n, R.uniform())
    x = filt(x, "lowpass", cutoff)
    bow = filt(R.standard_normal(n), "bandpass", [800, 3000]) * np.exp(-t / 0.01) * 0.3
    return (x * 0.4 + bow) * (1 - np.exp(-t / 0.006)) * np.exp(-t / 0.09)


def brass(notes, length, a=0.12, r=0.9, peak=2400, rest=1100, drive=1.8):
    """Low brass / 'braam': saws through an opening filter, saturated."""
    n = int(length * SR)
    t = tvec(n)
    x = np.zeros(n)
    for nt in notes:
        f = hz(nt)
        for d in (-6, 0, 6):
            x += saw(f * 2 ** (d / 1200) * vib(n, 4.8, 0.001), n, R.uniform())
    x /= np.sqrt(len(notes) * 3)
    fc = rest + (peak - rest) * np.exp(-t / 0.35) * (1 - np.exp(-t / 0.05))
    x = sweep_filter(x, fc, "lowpass", 0.9, block=256)
    x = np.tanh(drive * x) / np.tanh(drive)
    return x * env_ar(n, a, r, 1.2)


def choir(notes, length, a=1.4, r=1.6, vowel=(760, 1150, 2650)):
    n = int(length * SR)
    L, Rr = np.zeros(n), np.zeros(n)
    for ni, nt in enumerate(notes):
        for v in range(4):
            x = saw(hz(nt) * 2 ** ((v - 1.5) * 6 / 1200) * vib(n, 5.6, 0.003), n, R.uniform())
            y = sum(g * filt(x, "bandpass", [fc * 0.88, fc * 1.12]) for fc, g in zip(vowel, (1.0, 0.55, 0.22)))
            pan = 0.5 + 0.4 * np.sin(v * 1.7 + ni)
            L += y * np.sqrt(1 - pan)
            Rr += y * np.sqrt(pan)
    return np.stack([L, Rr]) / np.sqrt(len(notes) * 4) * env_ar(n, a, r)


def piano(note, length=3.5, vel=0.8):
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    B = 0.00035
    x = np.zeros(n)
    for k in range(1, 13):
        fk = k * f * np.sqrt(1 + B * k * k)
        if fk > SR * 0.45:
            break
        tau = 2.8 / (k ** 0.75) * (220 / max(f, 110)) ** 0.3
        amp = (1 / k ** 1.15) * (vel ** (0.6 + 0.12 * k))
        for det in (1.0, 1.0007):
            x += amp * np.sin(2 * np.pi * fk * det * t + R.uniform(0, 6.28)) * np.exp(-t / tau)
    ham = filt(R.standard_normal(n), "bandpass", [1500, 6000]) * np.exp(-t / 0.004) * 0.08
    x = (x / 2 + ham) * (1 - np.exp(-t / 0.002))
    return x * np.clip((length - t) / 0.3, 0, 1)


def bell(note, length=3.0):
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = sum(g * np.sin(2 * np.pi * f * m * t) * np.exp(-t / d)
            for m, g, d in ((1, 1, 2.2), (2.0, 0.35, 1.4), (3.01, 0.22, 0.8), (4.17, 0.14, 0.5), (5.43, 0.08, 0.3)))
    return x * (1 - np.exp(-t / 0.001))


def taiko(pitch=1.0, gain=1.0, length=1.4):
    n = int(length * SR)
    t = tvec(n)
    f = (48 + 46 * np.exp(-t / 0.035)) * pitch
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.42)
    body += 0.4 * np.sin(2 * np.pi * np.cumsum(f * 1.6) / SR) * np.exp(-t / 0.12)
    skin = filt(R.standard_normal(n), "bandpass", [90, 700]) * np.exp(-t / 0.05) * 0.8
    slap = filt(R.standard_normal(n), "bandpass", [1200, 5000]) * np.exp(-t / 0.007) * 0.35
    return np.tanh(1.5 * (body + skin + slap) * gain) * (1 - np.exp(-t / 0.0007))


def cymbal(length=3.0, bright=1.0):
    n = int(length * SR)
    t = tvec(n)
    x = filt(R.standard_normal(n), "highpass", 3500 * bright)
    x += 0.4 * filt(R.standard_normal(n), "bandpass", [5500, 11000])
    return x * np.exp(-t / (length / 3.2)) * (1 - np.exp(-t / 0.002)) * 0.5


def swell(length=2.0):
    """Reversed cymbal: ends ON the hit."""
    x = cymbal(length * 1.2)[::-1][-int(length * SR):] * 1.2
    return x * np.linspace(0, 1, len(x)) ** 2.5


def sub(length=2.5, f0=62, f1=31):
    n = int(length * SR)
    t = tvec(n)
    f = f1 + (f0 - f1) * np.exp(-t / 0.35)
    return np.tanh(1.6 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t / 0.9) * (1 - np.exp(-t / 0.004))


def blip(note, length=0.14, cutoff=4000):
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = np.sin(2 * np.pi * f * t) + 0.3 * np.sign(np.sin(2 * np.pi * f * t))
    return filt(x, "lowpass", cutoff) * np.exp(-t / 0.045) * (1 - np.exp(-t / 0.002))


def drone(note, length, a=3.0, r=2.0):
    n = int(length * SR)
    t = tvec(n)
    f = hz(note)
    x = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t + 1) + 0.1 * np.sin(2 * np.pi * 3 * f * t)
    x *= 1 + 0.15 * np.sin(2 * np.pi * 0.21 * t)
    return x * env_ar(n, a, r)


def air(length, a=2.0, r=2.0, lo=2500, hi=9000):
    n = int(length * SR)
    x = np.stack([filt(R.standard_normal(n), "bandpass", [lo, hi]) for _ in range(2)])
    return x * env_ar(n, a, r) * 0.25


def delay_pingpong(x, d=0.375, fb=0.45, mix=0.5, taps=6):
    out = x.copy()
    k = int(d * SR)
    for i in range(1, taps + 1):
        g = mix * fb ** (i - 1)
        ch = i % 2
        sh = np.zeros_like(x[ch])
        sh[k * i:] = x[(ch + 1) % 2][: len(sh) - k * i] if k * i < len(sh) else 0
        out[ch] += g * filt(sh, "lowpass", 5000)
    return out


# ---------------------------------------------------------------- harmony (D minor)
CH = {
    "Dm": (["D2"], ["D3", "A3", "D4", "F4", "A4"]),
    "Bb": (["Bb1"], ["F3", "Bb3", "D4", "F4", "Bb4"]),
    "F":  (["F2"], ["F3", "A3", "C4", "F4", "A4"]),
    "C":  (["C2"], ["G3", "C4", "E4", "G4", "C5"]),
    "Gm": (["G1"], ["G3", "Bb3", "D4", "G4", "Bb4"]),
    "A":  (["A1"], ["E3", "A3", "C#4", "E4", "A4"]),
    "Asus": (["A1"], ["E3", "A3", "D4", "E4", "A4"]),
    "D":  (["D2"], ["D3", "A3", "D4", "F#4", "A4"]),
}


def main():
    S = lambda: Bus(DUR, BPM)   # noqa: E731
    strg, low, brs, cho, pno, perc, elec, fx, subb = S(), S(), S(), S(), S(), S(), S(), S(), S()
    add = lambda bus, sig, t, g=1.0, pan=0.0: bus.add(sig, 0, g, pan, at=t)  # noqa: E731

    # ================= 0-7  THE SILENCE: one light, one note
    add(subb, sub(3.0, 50, 30), 0.0, 0.45)
    add(pno, bell("D6", 5.0), 0.0, 0.32, 0.1)                          # the light point appears
    add(pno, bell("A6", 4.0), 0.06, 0.10, -0.2)
    add(strg, drone("D2", 7.6, 2.5, 1.5), 0.0, 0.30)
    add(strg, strings(["D4", "A4"], 7.6, 2.2, 1.6, 1600, 5), 0.3, 0.35)
    add(fx, air(7.5, 3.0, 2.0), 0.0, 0.5)
    for tt, nt, v in ((2.75, "F5", 0.45), (3.25, "E5", 0.35), (4.0, "D5", 0.5), (5.5, "A4", 0.35)):
        add(pno, piano(nt, 4.0, v), tt, 0.42, 0.15)
    add(fx, swell(1.6), 7.0 - 1.6, 0.30)
    add(subb, sub(2.0, 55, 32), 7.0, 0.5)
    add(perc, taiko(0.9, 1.0, 1.6), 7.0, 0.45)                          # the cut into the lattice
    add(pno, bell("D6", 4.0), 7.0, 0.16, -0.1)

    # ================= 7-16  BEHIND THE SCENES: the structures form
    for t0, ln, ch in ((7.0, 4.0, "Dm"), (11.0, 3.0, "Bb"), (14.0, 2.0, "F")):
        b, up = CH[ch]
        add(strg, strings(up[:4], ln + 1.2, 0.8, 1.2, 2200, 6), t0, 0.55)
        add(low, strings([b[0][:-1] + str(int(b[0][-1]) + 1)], ln + 1.0, 0.6, 1.0, 900, 4), t0, 0.40)
    # pulse: soft 8th spiccato on the root, swelling in
    for i in range(int((16.0 - 9.0) / 0.25)):
        tt = 9.0 + i * 0.25
        root = "D3" if tt < 11 else ("Bb2" if tt < 14 else "F2")
        g = 0.16 + 0.18 * (tt - 9) / 7
        add(low, spiccato(root if i % 2 == 0 else root[:-1] + str(int(root[-1]) + 1)), tt, g, -0.1)
    # digital texture: 16th blips from the chord, ping-pong
    arp_notes = {"Dm": ["D6", "A5", "F6", "A5"], "Bb": ["D6", "F5", "Bb5", "F5"], "F": ["C6", "A5", "F6", "A5"]}
    e = Bus(DUR, BPM)
    for i in range(int((16.0 - 9.5) / 0.125)):
        tt = 9.5 + i * 0.125
        ch = "Dm" if tt < 11 else ("Bb" if tt < 14 else "F")
        if (i * 7) % 5 in (1, 3):
            continue
        e.add(blip(arp_notes[ch][i % 4]), 0, 0.10 + 0.05 * ((i % 4) == 0), 0.0, at=tt)
    elec.x += delay_pingpong(e.x, 0.375, 0.5, 0.55)
    add(pno, piano("A5", 3.0, 0.4), 9.75, 0.25)
    add(fx, swell(1.5), 16.0 - 1.5, 0.35)
    add(subb, sub(2.0, 58, 30), 16.0, 0.5)                              # the cut onto the terrain
    add(brs, brass(["D2", "A2", "D3"], 2.0, 0.02, 1.2, 2200, 800), 16.0, 0.30)

    # ================= 16-29  THE DEVELOPMENT: ostinato, taiko on every bar
    prog = [(16.0, "Dm"), (20.0, "Bb"), (24.0, "F"), (27.0, "C"), (29.0, None)]
    for (t0, ch), (t1, _) in zip(prog[:-1], prog[1:]):
        b, up = CH[ch]
        add(strg, strings(up, t1 - t0 + 1.0, 0.5, 1.0, 2800, 6), t0, 0.60)
        add(low, strings(b + [b[0][:-1] + str(int(b[0][-1]) + 1)], t1 - t0 + 0.6, 0.2, 0.6, 700, 4), t0, 0.55)
        for k in range(int((t1 - t0) / 0.25)):
            tt = t0 + k * 0.25
            r_ = b[0][:-1] + str(int(b[0][-1]) + (2 if k % 2 else 1))
            add(low, spiccato(r_, 0.2, 1600), tt, 0.30 if k % 4 == 0 else 0.22, 0.12)
    for tt in np.arange(16.0, 29.0, 2.0):
        add(perc, taiko(1.0, 1.0), tt, 0.55)
        add(perc, taiko(1.35, 0.6), tt + 1.5, 0.25, 0.3)
    for tt in (17.0, 20.75, 24.75):                                     # each new word: a lift
        add(brs, brass(["D3", "A3"], 1.6, 0.05, 1.0, 1800, 700), tt - 0.02, 0.22)
        add(perc, taiko(0.85, 1.2), tt, 0.55, -0.1)
    e = Bus(DUR, BPM)
    arp = {"Dm": ["D5", "F5", "A5", "D6"], "Bb": ["D5", "F5", "Bb5", "D6"], "F": ["C5", "F5", "A5", "C6"], "C": ["C5", "E5", "G5", "C6"]}
    for i in range(int((29.0 - 16.0) / 0.125)):
        tt = 16.0 + i * 0.125
        ch = [c for (t0, c) in prog[:-1] if t0 <= tt][-1]
        e.add(blip(arp[ch][(i * 3) % 4], 0.12, 5000), 0, 0.08 if i % 2 else 0.12, 0.0, at=tt)
    elec.x += delay_pingpong(e.x, 0.375, 0.45, 0.45)
    add(fx, riser(2.0), 27.0, 0.18)
    add(fx, swell(1.8), 29.0 - 1.8, 0.4)
    add(perc, taiko(0.8, 1.4, 2.0), 29.0, 0.7)                          # the light wave
    add(subb, sub(2.5, 60, 30), 29.0, 0.6)
    add(pno, bell("A5", 4.0), 29.0, 0.18, 0.1)

    # ================= 29-42  OUR MISSION: the light wave, strings open up
    prog = [(29.0, "Bb"), (33.0, "F"), (37.0, "C"), (40.0, "Asus"), (41.0, "A"), (42.0, None)]
    for (t0, ch), (t1, _) in zip(prog[:-1], prog[1:]):
        b, up = CH[ch]
        add(strg, strings(up + [up[2][:-1] + str(int(up[2][-1]) + 1)], t1 - t0 + 1.0, 0.6, 1.0, 3600, 7), t0, 0.58)
        add(low, strings(b + [b[0][:-1] + str(int(b[0][-1]) + 1)], t1 - t0 + 0.6, 0.3, 0.6, 800, 5), t0, 0.52)
        add(cho, choir([up[1], up[3]], t1 - t0 + 1.2, 1.0, 1.2), t0, 0.30)
        for k in range(int((t1 - t0) / 0.25)):
            tt = t0 + k * 0.25
            r_ = b[0][:-1] + str(int(b[0][-1]) + (2 if k % 2 else 1))
            add(low, spiccato(r_, 0.2, 1900), tt, 0.32 if k % 4 == 0 else 0.24, 0.12)
    # violin line, an octave over the chords
    mel = [(29.0, "D5", 2.0), (31.0, "F5", 2.0), (33.0, "E5", 1.5), (34.5, "C5", 2.5), (37.0, "G5", 2.0),
           (39.0, "E5", 1.0), (40.0, "D5", 1.0), (41.0, "C#5", 1.0)]
    for tt, nt, ln in mel:
        add(strg, strings([nt, nt[:-1] + str(int(nt[-1]) + 1)], ln + 0.6, 0.35, 0.6, 4800, 5, 6), tt, 0.42, 0.05)
    for tt in np.arange(29.0, 41.0, 1.0):
        add(perc, taiko(1.0, 1.0), tt, 0.42 if tt % 2 == 1 else 0.32)
        if tt >= 35:
            add(perc, taiko(1.3, 0.6), tt + 0.5, 0.25, 0.25)
    for tt in np.arange(39.0, 41.75, 0.125):                              # roll into the reveal
        g = 0.10 + 0.35 * ((tt - 39.0) / 2.75) ** 1.5
        add(perc, taiko(1.5, 0.5, 0.4), tt, g, 0.2 * np.sin(tt * 9))
    for tt in (30.0, 34.0, 38.0):
        add(pno, piano("A5", 3.0, 0.45), tt + 1.75, 0.22, 0.2)
    add(fx, riser(4.0), 38.0, 0.32)
    add(fx, swell(2.5), 42.0 - 2.5, 0.55)

    # ================= 42  THE REVEAL: the impact
    add(subb, sub(3.5, 70, 28), 42.0, 1.0)
    add(perc, taiko(0.8, 1.6, 2.2), 42.0, 1.0)
    add(perc, taiko(1.0, 1.4, 2.0), 42.0, 0.7, 0.3)
    add(perc, taiko(1.2, 1.2, 2.0), 42.0, 0.6, -0.3)
    add(fx, cymbal(5.0, 0.8), 42.0, 0.55)
    add(brs, brass(["D1", "D2", "A2", "D3", "F3"], 4.0, 0.02, 2.4, 2600, 1200, 2.2), 42.0, 0.62)
    add(pno, bell("D6", 5.0), 42.0, 0.25)

    # 42-53: full orchestra, hopeful turn (Dm -> Bb -> F -> C -> Dm -> Bb)
    prog = [(42.0, "Dm"), (44.0, "Bb"), (46.0, "F"), (48.0, "C"), (50.0, "Gm"), (51.5, "Asus"), (53.0, None)]
    for (t0, ch), (t1, _) in zip(prog[:-1], prog[1:]):
        b, up = CH[ch]
        add(strg, strings(up + [up[3][:-1] + str(int(up[3][-1]) + 1)], t1 - t0 + 1.2, 0.25, 1.2, 4200, 7), t0, 0.75)
        add(low, strings(b + [b[0][:-1] + str(int(b[0][-1]) + 1)], t1 - t0 + 0.8, 0.1, 0.8, 900, 5), t0, 0.70)
        add(cho, choir([up[1], up[2], up[3]], t1 - t0 + 1.4, 0.5, 1.4), t0, 0.45)
        add(brs, brass([b[0][:-1] + str(int(b[0][-1]) + 1), up[1]], t1 - t0 + 0.4, 0.3, 0.8, 1600, 900, 1.4), t0, 0.22)
        for k in range(int((t1 - t0) / 0.25)):
            tt = t0 + k * 0.25
            r_ = b[0][:-1] + str(int(b[0][-1]) + (2 if k % 2 else 1))
            add(low, spiccato(r_, 0.2, 2000), tt, 0.30 if k % 4 == 0 else 0.22, 0.12)
    mel = [(44.0, "F5", 2.0), (46.0, "A5", 2.0), (48.0, "G5", 1.5), (49.5, "E5", 0.5), (50.0, "D5", 1.5), (51.5, "E5", 1.5)]
    for tt, nt, ln in mel:
        add(strg, strings([nt, nt[:-1] + str(int(nt[-1]) + 1)], ln + 0.6, 0.3, 0.6, 5200, 5, 6), tt, 0.40, 0.05)
    for tt in np.arange(43.0, 53.0, 0.5):
        k = int(round((tt - 42) / 0.5))
        if k % 4 == 0:
            add(perc, taiko(0.9, 1.2), tt, 0.62)
        elif k % 4 == 3:
            add(perc, taiko(1.25, 0.8), tt, 0.32, 0.25)
        elif k % 8 == 5:
            add(perc, taiko(1.1, 0.9), tt, 0.4, -0.25)
    add(fx, cymbal(3.0, 1.0), 46.0, 0.18)
    add(fx, cymbal(3.0, 1.0), 50.0, 0.18)
    add(pno, bell("A6", 3.0), 46.32, 0.12, 0.25)                        # the shine on the key word has a sound
    add(pno, bell("F6", 3.0), 50.22, 0.12, -0.25)
    add(fx, swell(1.4), 53.0 - 1.4, 0.35)

    # ================= 53-60  THE FINAL: breathe, then the last pulse in D major
    add(subb, sub(2.5, 55, 30), 53.0, 0.55)
    add(pno, bell("D6", 4.0), 53.0, 0.2, 0.1)                           # the collapse lands
    add(perc, taiko(0.95, 0.9, 1.6), 53.0, 0.4)
    add(strg, strings(["D3", "A3", "D4", "F4"], 5.8, 0.4, 1.6, 2400, 6), 53.0, 0.45)
    add(cho, choir(["A3", "D4"], 5.8, 1.0, 1.6), 53.0, 0.25)
    add(strg, drone("D2", 7.0, 0.3, 2.0), 53.0, 0.30)
    for tt, nt, v in ((53.0, "D5", 0.55), (55.75, "A4", 0.4), (56.25, "F5", 0.45)):
        add(pno, piano(nt, 4.5, v), tt, 0.40, 0.12)
    add(fx, swell(1.3), 58.6 - 1.3, 0.40)
    add(subb, sub(3.0, 60, 30), 58.6, 0.75)
    add(perc, taiko(0.85, 1.3, 2.0), 58.6, 0.6)
    add(fx, cymbal(3.5, 0.9), 58.6, 0.3)
    add(strg, strings(["D3", "A3", "D4", "F#4", "A4", "D5"], 3.2, 0.05, 1.5, 4200, 7), 58.6, 0.70)
    add(cho, choir(["F#4", "A4", "D5"], 3.0, 0.1, 1.4), 58.6, 0.40)
    add(pno, bell("D6", 4.0), 58.6, 0.28)
    add(pno, bell("F#6", 3.5), 58.65, 0.14, -0.3)
    add(pno, piano("D4", 4.0, 0.7), 58.6, 0.35)

    # ---------------- mix: concert hall
    hall = reverb_ir(3.6, 1.05, seed_=7)
    room = reverb_ir(1.6, 0.35, seed_=5)
    def wet(x, ir):
        return np.stack([signal.fftconvolve(x[c], ir[c])[: x.shape[1]] for c in range(2)])
    send_hall = strg.x * 0.55 + cho.x * 0.7 + brs.x * 0.35 + pno.x * 0.6 + low.x * 0.25 + elec.x * 0.4 + perc.x * 0.22 + fx.x * 0.3
    send_room = perc.x * 0.3 + low.x * 0.2
    bed = (strg.x * 0.85 + low.x * 0.85 + brs.x * 0.9 + cho.x * 0.8 + pno.x * 0.8 + perc.x * 0.9 + elec.x * 0.7
           + fx.x * 0.8 + subb.x * 0.9 + wet(send_hall, hall) * 0.55 + wet(send_room, room) * 0.3)
    bed = np.stack([filt(ch, "highpass", 24) for ch in bed])[:, :N]
    # a breath before every chapter cut: the bed drops out just before the downbeat, the hit lands in the gap
    for tc, pre, depth in ((7.0, 0.10, 0.25), (16.0, 0.10, 0.2), (29.0, 0.12, 0.2), (42.0, 0.26, 0.05), (53.0, 0.12, 0.25)):
        a, b = int((tc - pre) * SR), int(tc * SR)
        fd = int(0.03 * SR)
        env = np.full(b - a, depth)
        env[:fd] = depth + (1 - depth) * (1 - np.linspace(0, 1, fd)) ** 2
        env[-int(0.003 * SR):] = np.linspace(depth, 1, int(0.003 * SR))
        bed[:, a:b] *= env
    # glue: gentle bus compression
    envb = env_follow(bed.mean(axis=0), 0.01, 0.25)
    thr = np.percentile(envb, 92)
    g = np.where(envb > thr, (thr + (envb - thr) / 2.5) / np.maximum(envb, 1e-9), 1.0)
    bed *= g
    bed /= np.abs(bed).max() + 1e-9
    bed *= 0.6
    bed[:, -int(0.25 * SR):] *= np.linspace(1, 0, int(0.25 * SR)) ** 2
    sf.write(HERE / "music.wav", bed.T, SR, subtype="PCM_24")
    print("music.wav written")

    # ---------------- grid: designed (the score is placed on it sample-exactly)
    n_beats = int(DUR / BEAT) + 1
    grid = {"bpm": BPM, "period": BEAT, "offset": 0.0, "beats": [round(i * BEAT, 5) for i in range(n_beats)],
            "downbeats": [round(i * BEAT * 4, 5) for i in range(n_beats // 4 + 1)], "designed_bpm": BPM,
            "sections": {"silence": [0, 14], "behind": [14, 32], "development": [32, 58], "mission": [58, 84],
                         "reveal": [84, 106], "final": [106, 120]},
            "source": "designed grid: audio/score.py places every note on it"}
    (FILM / "beats.json").write_text(json.dumps(grid, indent=1))

    # ---------------- voice-over
    vo, words, phrases = build_vo()
    v = vo_chain(vo)
    v = v / (np.abs(v).max() + 1e-9) * 0.7
    sf.write(HERE / "vo.wav", v.T, SR, subtype="PCM_24")
    (FILM / "vo.json").write_text(json.dumps({"words": words, "phrases": phrases}, ensure_ascii=False, indent=1))
    print(f"vo.wav + vo.json: {len(phrases)} phrases, {len(words)} words")


if __name__ == "__main__":
    main()
