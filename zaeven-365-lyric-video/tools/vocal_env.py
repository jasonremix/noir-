# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "soundfile"]
# ///
"""Vocal loudness envelope at 100 Hz (0..1) for the dictation wave and the typing indicator.

    uv run zaeven-365-lyric-video/tools/vocal_env.py   -> zaeven-365-lyric-video/assets/vocal_env.json
"""
import json
from pathlib import Path

import numpy as np
import soundfile as sf

FILM = Path(__file__).resolve().parents[1]
y, sr = sf.read(FILM / "audio" / "stems" / "vocals.wav")
y = y.mean(axis=1) if y.ndim > 1 else y
hop = sr // 100
n = len(y) // hop
rms = np.sqrt(np.mean(y[: n * hop].reshape(n, hop) ** 2, axis=1))
db = 20 * np.log10(rms + 1e-9)
v = np.clip((db + 48) / 34, 0, 1)                     # -48 dB -> 0, -14 dB -> 1
# 30 ms attack / 120 ms release smoothing
out = np.zeros_like(v)
a, r = 1 - np.exp(-1 / 3), 1 - np.exp(-1 / 12)
for i in range(1, n):
    k = a if v[i] > out[i - 1] else r
    out[i] = out[i - 1] + k * (v[i] - out[i - 1])
(FILM / "assets" / "vocal_env.json").write_text(json.dumps({"rate": 100, "v": [round(float(x), 3) for x in out]}, separators=(",", ":")))
print(n, "frames")
