"""Measure the original's beat grid from the separated drum stem -> work/grid.npy = [t0, period].

t0 is the attack of beat 0; the first downbeat is t0 + period (bars start on beats 1, 5, 9, ...).
Approximate tempo comes from the command line (default 92.3 BPM for "We Are Young").
"""
import numpy as np
import soundfile as sf
import librosa
import sys

APPROX = float(sys.argv[1]) if len(sys.argv) > 1 else 92.3
A, B = (float(v) for v in (sys.argv[2], sys.argv[3])) if len(sys.argv) > 3 else (50.0, 230.0)
P0 = 60.0 / APPROX
from scipy.signal import butter, sosfiltfilt

SR = 44100
d = sf.read("work/stem_drums.wav")[0].mean(1)

# 1) tempo: 16-beat autocorrelation of the onset envelope (precise period)
hop = 64
fr = SR / hop
env = librosa.onset.onset_strength(y=d, sr=SR, hop_length=hop)
seg = env[int(A * fr):int(B * fr)] - env.mean()
ac = np.correlate(seg, seg, "full")[len(seg) - 1:]
lo, hi = int(16 * 0.985 * P0 * fr), int(16 * 1.015 * P0 * fr)
period = (lo + np.argmax(ac[lo:hi])) / fr / 16

# 2) phase: kick attacks (low-passed envelope crossing 30 % of the local max), then a linear fit
k = np.abs(sosfiltfilt(butter(2, 200, "low", fs=SR, output="sos"), d))
k = np.convolve(k, np.ones(88) / 88, "same")
phases = np.linspace(0, period, 64, endpoint=False)
score = [k[(np.arange(int(A / period), int(B / period)) * period * SR + p * SR).astype(int)].mean() for p in phases]
guess = phases[int(np.argmax(score))] - 0.03          # just before the envelope peak
loud = np.percentile(k, 99)
for _ in range(2):                                   # refit once with the improved grid
    ts, bs = [], []
    for b in range(int(A / period), int(B / period)):
        a = int((guess + (b - 0.33) * period) * SR)
        e = int((guess + (b + 0.27) * period) * SR)
        w = k[a:e]
        if len(w) == 0 or w.max() < 0.35 * loud:     # only full-drum sections give clean attacks
            continue
        ts.append((a + np.argmax(w > 0.3 * w.max())) / SR)
        bs.append(b)
    bs, ts = np.array(bs, float), np.array(ts)
    period, guess = np.polyfit(bs, ts, 1)
t0 = guess
t0 = t0 % period
print(f"period {period:.6f} s = {60 / period:.2f} BPM, beat-0 attack {t0:.4f} s")
np.save("work/grid.npy", np.array([t0, period]))
