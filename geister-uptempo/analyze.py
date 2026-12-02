"""Measure the original's grid and form from the stems (writes nothing; grid.json holds the result).

1. pulse: drum-stem onsets, snapped to the nearest pulse of a ~149 BPM grid, then a linear fit
   (period + phase); residual and drift per 20 s are printed.
2. meter: kick / snare / hat energy per pulse modulo 6 -> where the bar starts (kick) and the backbeat.
3. form: per original bar (6 pulses) the level of every stem and a triad estimate per half bar
   (= per remix bar), plus the strongest bass pitch class.

Usage: python3 analyze.py            (needs work/stem_*.wav from sep.py)
"""
import json
import numpy as np
import soundfile as sf
import librosa
from scipy.signal import butter, sosfiltfilt

SR = 44100
APPROX = 0.4027                       # s per pulse (librosa beat tracker / autocorrelation: 1.207 s groups)
st = {k: sf.read(f"work/stem_{k}.wav")[0].mean(1) for k in ["vocals", "other", "bass", "drums"]}
d = st["drums"]

# 1) pulse fit
env = librosa.onset.onset_strength(y=d, sr=SR, hop_length=64)
on = librosa.onset.onset_detect(onset_envelope=env, sr=SR, hop_length=64, units="time", delta=0.25)
on = on[(on > 18) & (on < 118)]
n = np.round(on / APPROX)
keep = np.abs(on - n * APPROX) < 0.04
p, c = np.polyfit(n[keep], on[keep], 1)
res = on[keep] - (p * n[keep] + c)
print(f"pulse {p:.7f} s = {60 / p:.3f} BPM, pulse 0 at {c:.5f} s, residual {res.std() * 1000:.1f} ms rms ({keep.sum()} onsets)")
for a in range(18, 118, 20):
    m = (on[keep] >= a) & (on[keep] < a + 20)
    if m.any():
        print(f"  {a:3d}-{a + 20:3d} s: mean residual {res[m].mean() * 1000:+.1f} ms")


# 2) meter
def band(lo, hi):
    if lo is None:
        s = butter(2, hi, "low", fs=SR, output="sos")
    elif hi is None:
        s = butter(2, lo, "high", fs=SR, output="sos")
    else:
        s = butter(2, [lo, hi], "band", fs=SR, output="sos")
    return np.abs(sosfiltfilt(s, d))


E = {"kick": band(None, 100), "snare": band(200, 900), "hat": band(6000, None)}
acc = {k: np.zeros(6) for k in E}
for i in range(int((28 - c) / p), int((118 - c) / p)):
    a = int((c + i * p) * SR)
    for k, x in E.items():
        acc[k][i % 6] += x[a:a + int(0.05 * SR)].max()
for k, v in acc.items():
    print(f"{k:5s} energy per pulse mod 6:", " ".join(f"{x:.2f}" for x in v / v.max()))
bar0 = int(np.argmax(acc["kick"]))
print(f"bars start at pulses = {bar0} mod 6")

# 3) form
NM = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
C = librosa.feature.chroma_cqt(y=st["other"] + st["bass"], sr=SR, hop_length=512, fmin=librosa.note_to_hz("C1"), n_octaves=6)
Cb = librosa.feature.chroma_cqt(y=st["bass"], sr=SR, hop_length=512, fmin=librosa.note_to_hz("C1"), n_octaves=3)
fr = SR / 512
T = []
for r in range(12):
    for q, iv in [("", [0, 4, 7]), ("m", [0, 3, 7])]:
        v = np.zeros(12)
        v[[(r + i) % 12 for i in iv]] = 1
        T.append((NM[r] + q, v / np.linalg.norm(v)))


def chord(a, b):
    v = C[:, int(a * fr):int(b * fr)].mean(1)
    v = v / (np.linalg.norm(v) + 1e-9)
    return max(T, key=lambda t: np.dot(v, t[1]))[0]


def rms(x, a, b):
    return 20 * np.log10(np.sqrt(np.mean(x[int(a * SR):int(b * SR)] ** 2)) + 1e-9)


BAR = 6 * p
k = 0
while True:
    a = c + (bar0 + 6 * k) * p
    b, h = a + BAR, a + BAR / 2
    if b > len(d) / SR:
        break
    lv = " ".join(f"{s[0].upper()}{rms(st[s], a, b):4.0f}" for s in ["vocals", "other", "bass", "drums"])
    br = " ".join(NM[int(np.argmax(Cb[:, int(x * fr):int(y * fr)].mean(1)))] for x, y in [(a, h), (h, b)])
    print(f"bar {k:2d} {a:6.2f} s  {lv}   {chord(a, h):4s} {chord(h, b):4s}  bass {br}")
    k += 1
print("grid.json:", json.dumps({"pulse_s": round(p, 7), "pulse0_s": round(c, 5), "bar_start_pulse_mod6": bar0}))
