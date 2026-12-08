"""Per-bus K-weighted loudness for every sub-section (mix tuning aid). Usage: python3 levels.py"""
import json, numpy as np, soundfile as sf, pyloudnorm as pyln
A = json.load(open("work/arrangement.json")); BAR, OFF = A["bar_s"], A["offset_s"]; sr = 44100
SUB = [("intro-atmo", 0, 4), ("intro-v1", 4, 21), ("verse-a", 22, 30), ("verse-b", 30, 38), ("build-v3", 38, 46),
       ("build-chop", 46, 50), ("drop1-lead", 50, 58), ("drop1-vox", 58, 66), ("drop1-rep", 66, 70),
       ("bd-vox", 70, 74), ("bd-acap", 74, 78), ("bd-piano", 78, 86), ("build2", 86, 94), ("final-lead", 94, 102),
       ("final-vox", 102, 110), ("final-tail", 110, 114), ("outro", 114, 122)]
K = ["kick", "pulse", "vbass", "sub", "sbass", "saw", "lead", "arp", "piano", "pad", "str", "choir", "keys", "atmos",
     "vox", "chop", "perc", "fx", "rv", "rm"]
B = {k: sf.read(f"work/bus_{k}.wav")[0] for k in K}
mix = np.load("work/mix.npy")
meter = pyln.Meter(sr)
def L(x):
    return meter.integrated_loudness(x) if np.abs(x).max() > 1e-5 else -99
print(f"{'':11s}  mix  " + " ".join(f"{k[:5]:>5s}" for k in K))
for n, a, b in SUB:
    i, j = int((OFF + a * BAR) * sr), int((OFF + b * BAR) * sr)
    print(f"{n:11s} {L(mix[i:j]):5.1f} " + " ".join(f"{max(-99, L(B[k][i:j])):5.0f}" for k in K))
from scipy.signal import butter, sosfiltfilt
sos = butter(4, [1000, 5000], "band", fs=sr, output="sos")
v = sosfiltfilt(sos, B["vox"].mean(1)); rest = sosfiltfilt(sos, (mix - B["vox"] - B["rv"]).mean(1) if False else mix.mean(1) - B["vox"].mean(1) - B["rv"].mean(1))
def rms(x): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)
print("voice vs rest, 1-5 kHz, only where she sings (dB):")
for n, a, b in SUB:
    i, j = int((OFF + a * BAR) * sr), int((OFF + b * BAR) * sr)
    e = np.abs(B["vox"][i:j]).max(1)
    blk = int(0.1 * sr); nb_ = (j - i) // blk
    act = [k for k in range(nb_) if e[k * blk:(k + 1) * blk].max() > 0.05 * e.max()] if e.max() > 1e-4 else []
    if len(act) < 5:
        continue
    vv = np.concatenate([v[i + k * blk:i + (k + 1) * blk] for k in act]); rr = np.concatenate([rest[i + k * blk:i + (k + 1) * blk] for k in act])
    print(f"  {n:11s} {rms(vv) - rms(rr):+5.1f}")
