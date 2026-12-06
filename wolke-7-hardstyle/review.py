"""Review the master: spectrogram + bus levels per remix bar -> work/review.png; K-weighted loudness per bus and section."""
import json
import numpy as np, soundfile as sf, librosa, librosa.display, matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pyloudnorm as pyln

A = json.load(open("work/arrangement.json"))
OUTN = "out/Wolke_7_Love_Hardstyle_Hardtekk_Remix_160BPM"
BAR, OFF = A["bar_s"], A["offset_s"]
y, sr = sf.read(OUTN + ".wav")
TRIM = json.load(open(OUTN + ".json")).get("trim_s", 0.0)        # master trims the lead-in: realign to the buses
y = np.vstack([np.zeros((int(round(TRIM * sr)), 2)), y])
m = y.mean(1)
bus = {k: sf.read(f"work/bus_{k}.wav")[0] for k in ["kick", "music", "vocals", "love", "fx"]}
nb = int((len(m) / sr - OFF) / BAR) + 1
t = OFF + np.arange(nb) * BAR


def rms(x, a, b):
    s = x[int(a * sr):int(b * sr)]
    return 20 * np.log10(np.sqrt(np.mean(s ** 2)) + 1e-9) if len(s) else -120


fig, ax = plt.subplots(3, 1, figsize=(26, 12), gridspec_kw=dict(height_ratios=[3, 1.4, 1.2]))
S = librosa.amplitude_to_db(np.abs(librosa.stft(librosa.resample(m, orig_sr=sr, target_sr=22050), n_fft=2048, hop_length=512)), ref=np.max)
librosa.display.specshow(S, sr=22050, hop_length=512, x_axis="time", y_axis="log", ax=ax[0], cmap="magma", vmin=-70)
for k, c in zip(bus, ["red", "cyan", "yellow", "pink", "gray"]):
    ax[1].step(t, [rms(bus[k].mean(1), a, a + BAR) for a in t], where="post", label=k, color=c)
ax[1].set_ylim(-50, 0); ax[1].legend(loc="lower left", ncol=5); ax[1].set_facecolor("#222")
ax[2].step(t, [rms(m, a, a + BAR) for a in t], where="post", color="white"); ax[2].set_ylim(-30, 0); ax[2].set_facecolor("#222")
for a in ax:
    for name, r0, r1, src in A["sections"]:
        a.axvline(OFF + r0 * BAR, color="lime", lw=1)
    a.set_xlim(0, len(m) / sr)
for name, r0, r1, src in A["sections"]:
    ax[0].text(OFF + r0 * BAR + 0.3, 9000, name, color="lime", fontsize=11, weight="bold")
plt.tight_layout(); plt.savefig("work/review.png", dpi=50)

meter = pyln.Meter(sr)
keys = ["kickonly", "tekk", "rbass", "vocals", "saw", "lead", "gtr", "piano", "pad", "choir", "pluck", "perc", "spark"]
Bk = {k: sf.read(f"work/bus_{k}.wav")[0] for k in keys}
print("LUFS     master " + " ".join(f"{k[:6]:>6s}" for k in keys))
for name, r0, r1, src in A["sections"]:
    a, b = int((OFF + r0 * BAR) * sr), int((OFF + min(r1, nb) * BAR) * sr)
    row = []
    for k in keys:
        x = Bk[k][a:b]
        v = meter.integrated_loudness(x) if len(x) > sr and np.abs(x).max() > 1e-5 else -99
        row.append(f"{max(v, -99):6.1f}")
    mm = meter.integrated_loudness(y[a:b]) if b - a > sr else -99
    print(f"{name:8s} {mm:6.1f} " + " ".join(row))
