import sys, numpy as np, soundfile as sf, librosa, librosa.display, matplotlib
matplotlib.use("Agg"); import matplotlib.pyplot as plt
x, sr = sf.read(sys.argv[1]); m = x.mean(axis=1)
y = librosa.resample(m, orig_sr=sr, target_sr=22050)
S = librosa.power_to_db(librosa.feature.melspectrogram(y=y, sr=22050, n_mels=128, hop_length=1024, fmax=11025), ref=np.max)
fig, ax = plt.subplots(2, 1, figsize=(22, 8), sharex=True, gridspec_kw={"height_ratios": [3, 1]})
librosa.display.specshow(S, sr=22050, hop_length=1024, x_axis="time", y_axis="mel", fmax=11025, ax=ax[0], cmap="magma")
BAR = 1.92
for b, n in [(0,"intro"),(16,"kick in"),(32,"verse"),(64,"peak"),(72,"BREAKDOWN"),(104,"DROP 1"),(136,"break 2"),(152,"DROP 2"),(176,"outro")]:
    for a in ax: a.axvline(b*BAR, color="cyan", lw=0.8)
    ax[0].text(b*BAR+1, 9000, n, color="cyan", fontsize=10)
rms = librosa.feature.rms(y=y, hop_length=1024)[0]
t = librosa.times_like(rms, sr=22050, hop_length=1024)
ax[1].plot(t, 20*np.log10(rms+1e-9), lw=0.6); ax[1].set_ylabel("RMS dB")
plt.tight_layout(); plt.savefig(sys.argv[2], dpi=60)
