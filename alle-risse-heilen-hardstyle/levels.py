"""Per-bus K-weighted loudness for every sub-section (mix tuning aid). Usage: python3 levels.py"""
import json, numpy as np, soundfile as sf, pyloudnorm as pyln
A = json.load(open("work/arrangement.json")); BAR, OFF = A["bar_s"], A["offset_s"]; sr = 44100
SUB = [("intro", 0, 6), ("tease", 6, 8), ("kickintro", 8, 16), ("verse1-a", 16, 22), ("verse1-b", 22, 30),
       ("break", 30, 32), ("pre1", 32, 36), ("build1", 36, 38), ("drop1", 38, 46), ("post1", 46, 50),
       ("leaddrop", 50, 58), ("verse2", 58, 66), ("pre2", 66, 70), ("build2", 70, 72), ("final", 72, 80),
       ("post2", 80, 84), ("climax", 84, 92), ("outro", 92, 100), ("end", 100, 104)]
K = ["kick", "pulse", "vbass", "sub", "sbass", "saw", "lead", "rlead", "arp", "piano", "pad", "str", "choir", "keys",
     "atmos", "vox", "chop", "shout", "perc", "fx", "rv", "rm"]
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
