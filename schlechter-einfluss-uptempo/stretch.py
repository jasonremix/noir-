"""Time-stretch the separated stems to the remix tempo, then remove timing drift and offset.

Engines (both Rubber Band):
  r3 - pedalboard, high_quality=True ("finer" engine). Best sound, but its hop quantisation makes
       the content drift: linear at 151->200 BPM (~380 ppm), a sawtooth at 151->217 BPM (up to 19 ms
       off a straight line) - not correctable. Default for 200 BPM.
  r2 - ffmpeg's rubberband filter. Timing-exact (0 ppm, <4 ms), constant latency of a few ms.
       Use it when r3's residual check fails (e.g. 217 BPM).
After stretching we measure the lag against an exact time-scaled reference, resample by (1 + k)
(pitch change < 1 cent) and shift by the constant offset. The final check prints the worst lag.

Usage: python3 stretch.py [BPM] [r3|r2]
"""
import sys
import subprocess
import numpy as np
import soundfile as sf
import pedalboard
import librosa
import soxr
from fxlib import load_grid

BPM = float(sys.argv[1]) if len(sys.argv) > 1 else 200.0
ENGINE = sys.argv[2] if len(sys.argv) > 2 else "r3"
TAG = int(BPM)
t0, per = load_grid()
R = per / (60.0 / BPM)
STEMS = ["vocals", "other", "bass", "drums"]
print(f"stretch factor {R:.5f}, engine {ENGINE}")

for name in STEMS:
    src = f"work/stem_{name}.wav"
    dst = f"work/st{TAG}_{name}.wav"
    if ENGINE == "r3":
        x, sr = sf.read(src, dtype="float32")
        y = pedalboard.time_stretch(x.T.copy(), sr, stretch_factor=R, high_quality=True,
                                    transient_mode="mixed" if name == "vocals" else "crisp",
                                    preserve_formants=(name == "vocals"))
        sf.write(dst, y.T, sr, subtype="FLOAT")
    else:
        opts = (f"rubberband=tempo={R:.8f}:pitchq=quality:channels=together:window=standard:detector=compound:"
                + ("transients=mixed:formant=preserved" if name == "vocals" else "transients=crisp:formant=shifted"))
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-af", opts, "-c:a", "pcm_f32le", dst], check=True)


def flux(sig, hop=32):
    return np.maximum(0, np.diff(np.log1p(10 * np.abs(librosa.stft(sig, n_fft=512, hop_length=hop))), axis=1)).sum(0)


# only the stems the remix actually uses (the drum stem is discarded; its hats give noisy lags)
REF = {n: flux(sf.read(f"work/stem_{n}.wav")[0].mean(1)) for n in ["other", "vocals"]}


def measure(sr=44100, hop=32):
    lags, cs = [], []
    fr = sr / hop
    for name, fo in REF.items():
        fs = flux(sf.read(f"work/st{TAG}_{name}.wav")[0].mean(1))
        ref = np.interp(np.arange(len(fs)) / fr * R, np.arange(len(fo)) / fr, fo)
        for c in range(6, int(len(fs) / fr) - 5, 3):
            a, b = int((c - 3) * fr), int((c + 3) * fr)
            A = ref[a:b] - ref[a:b].mean()
            sc = [np.dot(A, fs[a + L:b + L] - fs[a + L:b + L].mean()) for L in range(-150, 151)]
            j = int(np.argmax(sc))
            L = j - 150
            if 0 < j < 300:
                y0, y1, y2 = sc[j - 1], sc[j], sc[j + 1]
                L += 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2)
            lags.append(L / fr)
            cs.append(c)
    cs, lags = np.array(cs, float), np.array(lags)
    k, b = np.polyfit(cs, lags, 1)
    return k, b, np.median(np.abs(lags)), np.percentile(np.abs(lags), 95)


k, b, med, p95 = measure()
print(f"before: drift {k * 1e6:+.1f} ppm, offset {b * 1000:+.2f} ms (|lag| median {med * 1000:.1f}, p95 {p95 * 1000:.1f} ms)")
for name in STEMS:
    y, sr = sf.read(f"work/st{TAG}_{name}.wav", dtype="float32")
    y = soxr.resample(y, sr * (1 + k), sr, quality="VHQ")
    n = int(round(abs(b) * sr))
    y = y[n:] if b > 0 else np.vstack([np.zeros((n, y.shape[1]), np.float32), y])
    sf.write(f"work/st{TAG}_{name}.wav", y, sr, subtype="FLOAT")
k, b, med, p95 = measure()
print(f"after:  drift {k * 1e6:+.1f} ppm, offset {b * 1000:+.2f} ms (|lag| median {med * 1000:.1f}, p95 {p95 * 1000:.1f} ms)")
if p95 > 0.004:
    print("WARNING: residual timing error > 4 ms - try the other engine")
