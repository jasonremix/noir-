"""Track the original's beats (~117.5 BPM) -> work/beats.npy (smoothed) and work/beats_raw.npy.

Onset envelope = drums stem + 0.5 * other + 0.3 * bass. librosa's DP tracker with a tight 117.5-BPM prior gives the
beat list; each beat is pulled to the strongest onset within +-35 ms, then smoothed with a running linear fit over
9 beats (tracker jitter out, slow drift kept)."""
import numpy as np, librosa, soundfile as sf

SR = 44100
st = {n: sf.read(f"work/stem_{n}.wav")[0].mean(1) for n in ["drums", "other", "bass"]}
SR2, hop = 22050, 64
fr = SR2 / hop
mix = librosa.resample(st["drums"] + 0.5 * st["other"] + 0.3 * st["bass"], orig_sr=SR, target_sr=SR2)
env = librosa.onset.onset_strength(y=mix, sr=SR2, hop_length=hop, n_fft=1024)
tempo, bf = librosa.beat.beat_track(onset_envelope=env, sr=SR2, hop_length=hop, start_bpm=117.5, tightness=400, units="frames")
raw = bf / fr
ref = raw.copy()
W = int(0.035 * fr)
for i, f in enumerate(bf):
    a, b = max(0, f - W), min(len(env), f + W + 1)
    seg = env[a:b]
    if seg.max() > 2.0 * np.median(env):
        ref[i] = (a + np.argmax(seg)) / fr
sm = ref.copy()
for i in range(len(ref)):
    a, b = max(0, i - 4), min(len(ref), i + 5)
    k, c = np.polyfit(np.arange(a, b), ref[a:b], 1)
    sm[i] = k * i + c
np.save("work/beats_raw.npy", ref)
np.save("work/beats.npy", sm)
d = np.diff(sm)
print(f"{len(sm)} beats, first {sm[0]:.3f} s, last {sm[-1]:.3f} s; tempo median {60 / np.median(d):.2f} BPM, "
      f"min {60 / d.max():.2f}, max {60 / d.min():.2f}; residual {1000 * np.std(ref - sm):.1f} ms")
# a rigid grid fit: is the original on a click?
k, c = np.polyfit(np.arange(len(ref)), ref, 1)
res = ref - (k * np.arange(len(ref)) + c)
print(f"rigid fit: period {k:.5f} s = {60 / k:.3f} BPM, t0 {c:.4f} s, residual std {1000 * res.std():.1f} ms, max {1000 * np.abs(res).max():.1f} ms")
for s in range(0, len(sm) - 16, 16):
    print(f"beat {s:4d} @ {sm[s]:7.2f} s  local {60 / np.mean(d[s:s + 16]):.2f} BPM  res {1000*res[s]:+.1f} ms")
