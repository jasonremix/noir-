# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""Violetta 2: a beat MAP (not a straight grid) + audio envelopes for the film.

    uv run violetta2-lyric-video/audio/beatmap.py

The song (a generated track) drifts in tempo by up to ~200 ms against any single straight grid,
so beats.py's linear fit lands accents late or early depending on the section. This tracks the
beats on the instrumental stem (audio/stems/no_vocals.wav, kick band) with a tight tempo prior,
then writes into beats.json:
  beatmap   [t, ...] every beat of the song in seconds (extrapolated to cover 0 .. duration)
  bar0      index of a downbeat in beatmap
and audio/env.json at 100 Hz for audio-reactive light:
  kick      low-band onset strength (0..1)
  rms       full-mix loudness (0..1)
  vocal     vocal-stem loudness (0..1)
"""
import json
from pathlib import Path

import librosa
import numpy as np

FILM = Path(__file__).resolve().parent.parent
SR = 22050
HOP = 220  # ~10 ms

inst, _ = librosa.load(FILM / "audio" / "stems" / "no_vocals.wav", sr=SR, mono=True)
mix, _ = librosa.load(FILM / "audio" / "src" / "original.wav", sr=SR, mono=True)
voc, _ = librosa.load(FILM / "audio" / "stems" / "vocals.wav", sr=SR, mono=True)
dur = len(mix) / SR

# kick-band onset envelope (mel bands below ~150 Hz)
S = librosa.feature.melspectrogram(y=inst, sr=SR, hop_length=HOP, n_mels=64, fmax=8000)
low = librosa.onset.onset_strength(S=librosa.power_to_db(S[:6]), sr=SR, hop_length=HOP)
full = librosa.onset.onset_strength(y=inst, sr=SR, hop_length=HOP)
env = low / (low.max() + 1e-9) + 0.5 * full / (full.max() + 1e-9)

tempo, bt = librosa.beat.beat_track(onset_envelope=env, sr=SR, hop_length=HOP, start_bpm=130.6, tightness=400, units="time")
bt = np.asarray(bt, float)
ibi = np.diff(bt)
print(f"tracked {len(bt)} beats, tempo {float(np.atleast_1d(tempo)[0]):.2f}, ibi median {np.median(ibi)*1000:.1f} ms, "
      f"min {ibi.min()*1000:.0f} max {ibi.max()*1000:.0f}")

# refine each beat to the nearest kick-band peak within +-40 ms (the tracker quantizes to its own grid)
times = librosa.times_like(low, sr=SR, hop_length=HOP)
ref = []
for t in bt:
    m = (times > t - 0.04) & (times < t + 0.04)
    ref.append(times[m][np.argmax(low[m])] if m.any() and low[m].max() > 0.25 * np.median(low[low > 0]) else t)
ref = np.array(ref)
# smooth: a beat that moved against both neighbours more than 25 ms goes back to the tracker's time
for i in range(1, len(ref) - 1):
    mid = (ref[i - 1] + ref[i + 1]) / 2
    if abs(ref[i] - mid) > 0.025:
        ref[i] = bt[i] if abs(bt[i] - mid) < abs(ref[i] - mid) else mid
# throw out outlier intervals (half/double beats) and re-fill with local period
p_med = np.median(np.diff(ref))
clean = [ref[0]]
for t in ref[1:]:
    d = t - clean[-1]
    if d < 0.6 * p_med:
        continue
    n = int(round(d / p_med))
    if n > 1:
        step = d / n
        for k in range(1, n):
            clean.append(clean[-1] + step)
    clean.append(t)
bm = np.array(clean)
# extrapolate to cover the whole song
p0 = np.median(np.diff(bm[:16])); p1 = np.median(np.diff(bm[-16:]))
head = []
t = bm[0] - p0
while t > -p0:
    head.insert(0, t); t -= p0
tail = []
t = bm[-1] + p1
while t < dur + p1:
    tail.append(t); t += p1
bm = np.concatenate([head, bm, tail])
print(f"beatmap {len(bm)} beats {bm[0]:.3f} .. {bm[-1]:.3f}; tracked span {clean[0]:.2f}-{clean[-1]:.2f}")

# downbeat: the phase (mod 4) whose beats carry the most low-band energy + harmonic change
chroma = librosa.feature.chroma_cqt(y=inst, sr=SR, hop_length=HOP)
cd = np.r_[0, np.linalg.norm(np.diff(chroma, axis=1), axis=0)]
def at(arr, t):
    i = int(round(t * SR / HOP)); return arr[max(0, min(len(arr) - 1, i))]
score = []
for ph in range(4):
    sel = [t for i, t in enumerate(bm) if i % 4 == ph and 0 <= t < dur]
    score.append(np.mean([at(cd, t) for t in sel]) / (cd.mean() + 1e-9) + np.mean([at(low, t) for t in sel]) / (low.mean() + 1e-9))
bar0 = int(np.argmax(score))
print("downbeat phase scores", np.round(score, 3), "-> bar0", bar0)

b = json.loads((FILM / "beats.json").read_text())
b["beatmap"] = [round(float(x), 4) for x in bm]
b["bar0"] = bar0
(FILM / "beats.json").write_text(json.dumps(b, indent=1))

def norm(x, pct=99):
    x = np.asarray(x, float); return np.clip(x / (np.percentile(x, pct) + 1e-9), 0, 1)
def rms100(y):
    h = SR // 100
    return np.sqrt(np.array([np.mean(y[i:i + h * 2] ** 2) for i in range(0, len(y) - h, h)]) + 1e-12)
n = int(dur * 100)
kick = np.interp(np.arange(n) / 100, times, low)
out = {"rate": 100,
       "kick": [round(float(v), 3) for v in norm(kick)],
       "rms": [round(float(v), 3) for v in norm(rms100(mix))[:n]],
       "vocal": [round(float(v), 3) for v in norm(rms100(voc))[:n]]}
(FILM / "audio" / "env.json").write_text(json.dumps(out))
print(f"-> beats.json (beatmap, bar0), audio/env.json ({n} frames)")
