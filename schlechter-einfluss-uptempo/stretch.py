"""Time-stretch the separated stems to the remix tempo, then remove Rubber Band's timing drift.

Rubber Band (via pedalboard) quantises its hop ratio, so the stretched content runs a few hundred
ppm slow (~380 ppm at 151 -> 200 BPM: 38 ms late after 100 s - audible as kick/synth flams).
We measure the drift against an exact time-scaled reference and resample by (1 + k), which
moves the pitch by less than one cent.

Usage: python3 stretch.py [BPM]
"""
import sys
import numpy as np
import soundfile as sf
import pedalboard
import librosa
import soxr

BPM = float(sys.argv[1]) if len(sys.argv) > 1 else 200.0
TAG = int(BPM)
from fxlib import load_grid
t0, per = load_grid()
R = per / (60.0 / BPM)
STEMS = ["vocals", "other", "bass", "drums"]
print(f"stretch factor {R:.5f}")

for name in STEMS:
    x, sr = sf.read(f"work/stem_{name}.wav", dtype="float32")
    y = pedalboard.time_stretch(x.T.copy(), sr, stretch_factor=R, high_quality=True,
                                transient_mode="mixed" if name == "vocals" else "crisp",
                                preserve_formants=(name == "vocals"))
    sf.write(f"work/st{TAG}_{name}.wav", y.T, sr, subtype="FLOAT")


def flux(sig, hop=32):
    return np.maximum(0, np.diff(np.log1p(10 * np.abs(librosa.stft(sig, n_fft=512, hop_length=hop))), axis=1)).sum(0)


def measure_drift(sr=44100, hop=32):
    lags, cs = [], []
    for name in ["drums", "other", "vocals"]:
        fo = flux(sf.read(f"work/stem_{name}.wav")[0].mean(1))
        fs = flux(sf.read(f"work/st{TAG}_{name}.wav")[0].mean(1))
        fr = sr / hop
        ref = np.interp(np.arange(len(fs)) / fr * R, np.arange(len(fo)) / fr, fo)
        for c in range(8, int(len(fs) / fr) - 6, 4):
            a, b = int((c - 4) * fr), int((c + 4) * fr)
            A = ref[a:b] - ref[a:b].mean()
            sc = [np.dot(A, fs[a + L:b + L] - fs[a + L:b + L].mean()) for L in range(-100, 101)]
            j = int(np.argmax(sc))
            L = j - 100
            if 0 < j < 200:
                y0, y1, y2 = sc[j - 1], sc[j], sc[j + 1]
                L += 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2)
            lags.append(L / fr)
            cs.append(c)
    k, b = np.polyfit(np.array(cs, float), np.array(lags), 1)
    return k, b


k, b = measure_drift()
print(f"drift {k * 1e6:+.1f} ppm (offset {b * 1000:+.2f} ms) -> correcting")
for name in STEMS:
    y, sr = sf.read(f"work/st{TAG}_{name}.wav", dtype="float32")
    sf.write(f"work/st{TAG}_{name}.wav", soxr.resample(y, sr * (1 + k), sr, quality="VHQ"), sr, subtype="FLOAT")
k2, b2 = measure_drift()
print(f"residual drift {k2 * 1e6:+.1f} ppm (offset {b2 * 1000:+.2f} ms)")
