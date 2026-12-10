"""Sung melody of the warped voice on the remix grid: pyin -> median pitch per 16th note.

work/mel16.npy: index 16*k + j = 16th j of original bar k (warped: t0 + k*1.6 + j*0.1), midi float, nan = unvoiced.
Prints every bar in 16ths (the chorus hook for the lead is read from here)."""
import json
import numpy as np, librosa, soundfile as sf

W = json.load(open("work/warp.json"))
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def name(x):
    if not np.isfinite(x):
        return "--"
    n = int(round(x))
    return f"{NAMES[n % 12]}{n // 12 - 1}"


v = sf.read("work/w_vocals.wav")[0].mean(1)
v22 = librosa.resample(v, orig_sr=44100, target_sr=22050)
f0, vf, _ = librosa.pyin(v22, fmin=80, fmax=800, sr=22050, hop_length=128, frame_length=2048)
t = librosa.times_like(f0, sr=22050, hop_length=128)
m = librosa.hz_to_midi(f0)
rms = librosa.feature.rms(y=v22, frame_length=2048, hop_length=128)[0][:len(m)]
gate = rms > 0.12 * np.percentile(rms, 95)
nb = int((len(v) / 44100 - W["t0"]) / 1.6)
out = np.full(nb * 16, np.nan)
for k in range(nb * 16):
    a, b = W["t0"] + k * 0.1, W["t0"] + (k + 1) * 0.1
    sel = (t >= a) & (t < b) & vf & gate
    if sel.sum() >= 3:
        out[k] = np.median(m[sel])
np.save("work/mel16.npy", out)
if __name__ == "__main__":
    for k in range(nb):
        print(f"bar {k:2d} " + " ".join(name(x) for x in out[16 * k:16 * k + 16]))
