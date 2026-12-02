"""Review the master: spectrogram, bus levels per remix bar, vocal vs. rest in the presence band -> work/review.png"""
import json
import numpy as np, soundfile as sf, librosa, librosa.display, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from scipy.signal import butter, sosfiltfilt

A = json.load(open("work/arrangement.json"))
BAR, OFF = A["bar_s"], A["offset_s"]
y, sr = sf.read("out/Magische_Zeit_ZAEVEN_Remix_Winter_Hardstyle_158BPM.wav")
m = y.mean(1)
bus = {k: sf.read(f"work/bus_{k}.wav")[0].mean(1) for k in ["kick", "music", "vocals", "winter", "fx"]}
nb = int((len(m) / sr - OFF) / BAR) + 1
t = OFF + np.arange(nb) * BAR


def rms(x, a, b):
    s = x[int(a * sr):int(b * sr)]
    return 20 * np.log10(np.sqrt(np.mean(s ** 2)) + 1e-9) if len(s) else -120


fig, ax = plt.subplots(3, 1, figsize=(24, 12), gridspec_kw=dict(height_ratios=[3, 1.4, 1.2]))
S = librosa.amplitude_to_db(np.abs(librosa.stft(librosa.resample(m, orig_sr=sr, target_sr=22050), n_fft=2048, hop_length=512)), ref=np.max)
librosa.display.specshow(S, sr=22050, hop_length=512, x_axis="time", y_axis="log", ax=ax[0], cmap="magma", vmin=-70)
for k, c in zip(bus, ["red", "cyan", "yellow", "white", "gray"]):
    ax[1].step(t, [rms(bus[k], a, a + BAR) for a in t], where="post", label=k, color=c)
ax[1].set_ylim(-50, 0); ax[1].legend(loc="lower left", ncol=5); ax[1].set_facecolor("#222")
st = [rms(m, a, a + BAR) for a in t]
ax[2].step(t, st, where="post", color="white"); ax[2].set_ylim(-30, 0); ax[2].set_facecolor("#222")
for a in ax:
    for name, r0, r1, src in A["sections"]:
        a.axvline(OFF + r0 * BAR, color="lime", lw=1)
    a.set_xlim(0, len(m) / sr)
for name, r0, r1, src in A["sections"]:
    ax[0].text(OFF + r0 * BAR + 0.3, 9000, name, color="lime", fontsize=11, weight="bold")
plt.tight_layout(); plt.savefig("work/review.png", dpi=55)

# presence band (1-5 kHz): voice vs everything else, per section
sos = butter(4, [1000, 5000], "band", fs=sr, output="sos")
pv = sosfiltfilt(sos, bus["vocals"])
po = sosfiltfilt(sos, bus["kick"] + bus["music"] + bus["winter"] + bus["fx"])
print("section      bars   master  kick  music vocal winter fx  | vox-vs-rest 1-5k")
for name, r0, r1, src in A["sections"]:
    a, b = OFF + r0 * BAR, OFF + min(r1, nb) * BAR
    print(f"{name:10s} {r0:3d}-{r1:<3d} {rms(m, a, b):6.1f} " + " ".join(f"{rms(bus[k], a, b):5.1f}" for k in bus)
          + f"  | {rms(pv, a, b) - rms(po, a, b):+5.1f}")

# K-weighted loudness per bus and section (short-term style: whole section, gated at -70)
import pyloudnorm as pyln
meter = pyln.Meter(sr)
keys = ["kick", "vocals", "saw", "lead", "mus", "glock", "sleigh", "bells", "wind", "perc", "choir", "pad", "pluck"]
B = {k: sf.read(f"work/bus_{k}.wav")[0] for k in keys}
print("\nLUFS per section: " + " ".join(f"{k[:6]:>6s}" for k in keys))
for name, r0, r1, src in A["sections"]:
    a, b = int((OFF + r0 * BAR) * sr), int((OFF + min(r1, nb) * BAR) * sr)
    row = []
    for k in keys:
        x = B[k][a:b]
        v = meter.integrated_loudness(x) if np.abs(x).max() > 1e-5 else -99
        row.append(f"{max(v, -99):6.1f}")
    print(f"{name:10s}        " + " ".join(row))
