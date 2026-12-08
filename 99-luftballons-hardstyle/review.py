"""Review the mix: spectrogram + per-bar levels -> work/review.png, per-section loudness of every bus (K-weighted),
voice vs. everything else in the presence band (1-5 kHz), low-end check (kick vs bass layers below 120 Hz).

Usage: python3 review.py [wav]   (default: the master in out/, else the premix work/mix.npy)
"""
import json, os, sys
import numpy as np, soundfile as sf, librosa, librosa.display, matplotlib
import pyloudnorm as pyln
from scipy.signal import butter, sosfiltfilt
matplotlib.use("Agg")
import matplotlib.pyplot as plt

A = json.load(open("work/arrangement.json"))
BAR, OFF = A["bar_s"], A["offset_s"]
sr = 44100
path = sys.argv[1] if len(sys.argv) > 1 else "out/ZAEVEN_-_99_Luftballons_Hardstyle_Remix_150BPM.wav"
y = sf.read(path)[0] if os.path.exists(path) else np.load("work/mix.npy")
m = y.mean(1)
G = ["kick", "bass", "synths", "vocals", "chops", "fx"]
bus = {k: sf.read(f"work/bus_{k}.wav")[0] for k in G}
nb = int((len(m) / sr - OFF) / BAR) + 1
t = OFF + np.arange(nb) * BAR


def rms(x, a, b):
    s = x[int(a * sr):int(b * sr)]
    return 20 * np.log10(np.sqrt(np.mean(s ** 2)) + 1e-9) if len(s) else -120


fig, ax = plt.subplots(3, 1, figsize=(26, 12), gridspec_kw=dict(height_ratios=[3, 1.4, 1.2]))
S = librosa.amplitude_to_db(np.abs(librosa.stft(librosa.resample(m, orig_sr=sr, target_sr=22050), n_fft=2048,
                                                hop_length=512)), ref=np.max)
librosa.display.specshow(S, sr=22050, hop_length=512, x_axis="time", y_axis="log", ax=ax[0], cmap="magma", vmin=-70)
for k, c in zip(G, ["red", "orange", "cyan", "yellow", "white", "gray"]):
    ax[1].step(t, [rms(bus[k].mean(1), a, a + BAR) for a in t], where="post", label=k, color=c)
ax[1].set_ylim(-50, 0); ax[1].legend(loc="lower left", ncol=6); ax[1].set_facecolor("#222")
ax[2].step(t, [rms(m, a, a + BAR) for a in t], where="post", color="white"); ax[2].set_ylim(-30, 0)
ax[2].set_facecolor("#222")
for a in ax:
    for name, r0, r1 in A["sections"]:
        a.axvline(OFF + r0 * BAR, color="lime", lw=1)
    a.set_xlim(0, len(m) / sr)
for name, r0, r1 in A["sections"]:
    ax[0].text(OFF + r0 * BAR + 0.3, 9000, name, color="lime", fontsize=11, weight="bold")
plt.tight_layout(); plt.savefig("work/review.png", dpi=55)

meter = pyln.Meter(sr)


def lufs(x):
    return meter.integrated_loudness(x) if np.abs(x).max() > 1e-5 and len(x) > sr else -99


sos = butter(4, [1000, 5000], "band", fs=sr, output="sos")
low = butter(4, 120, "low", fs=sr, output="sos")
vox = bus["vocals"].mean(1)
rest = sum(bus[k] for k in G if k != "vocals").mean(1)
pv, po = sosfiltfilt(sos, vox), sosfiltfilt(sos, rest)
print("section       bars     mix LUFS | " + " ".join(f"{k:>6s}" for k in G) + " | vox-rest 1-5k | <120Hz kick bass")
for name, r0, r1 in A["sections"]:
    a, b = OFF + r0 * BAR, OFF + min(r1, nb) * BAR
    ia, ib = int(a * sr), int(b * sr)
    row = " ".join(f"{max(lufs(bus[k][ia:ib]), -99):6.1f}" for k in G)
    vr = rms(pv, a, b) - rms(po, a, b) if rms(vox, a, b) > -60 else float("nan")
    lk = rms(sosfiltfilt(low, bus["kick"].mean(1)[ia:ib]), 0, 1e9)
    lb = rms(sosfiltfilt(low, bus["bass"].mean(1)[ia:ib]), 0, 1e9)
    print(f"{name:11s} {r0:3d}-{r1:<3d}  {lufs(y[ia:ib]):6.1f}     | {row} | {vr:+6.1f}        | {lk:6.1f} {lb:6.1f}")
