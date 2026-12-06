"""Vocal melody of the warped vocal (work/w_vocals.wav, already +3 st) on the remix grid:
pyin -> median pitch per 16th of an original beat -> work/melody16.npy (midi float, nan = unvoiced)."""
import json
import numpy as np, librosa, soundfile as sf

W = json.load(open("work/warp.json"))
L, RB, NB = W["lead_s"], W["beat_s"], W["n_beats"]
v = sf.read("work/w_vocals.wav")[0].mean(1)
v22 = librosa.resample(v, orig_sr=44100, target_sr=22050)
f0, vf, vp = librosa.pyin(v22, fmin=110, fmax=900, sr=22050, hop_length=128, frame_length=2048)
t = librosa.times_like(f0, sr=22050, hop_length=128)
m = librosa.hz_to_midi(f0)
rms = librosa.feature.rms(y=v22, frame_length=2048, hop_length=128)[0][:len(m)]
gate = rms > 0.12 * np.percentile(rms, 95)
out = np.full(NB * 4, np.nan)
for k in range(NB * 4):
    a, b = L + k * RB / 4, L + (k + 1) * RB / 4
    sel = (t >= a) & (t < b) & vf & gate
    if sel.sum() >= 3:
        out[k] = np.median(m[sel])
np.save("work/melody16.npy", out)
print("voiced 16ths:", int(np.isfinite(out).sum()), "of", len(out))
