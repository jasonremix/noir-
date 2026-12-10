"""Visualizer data for the film: 16 log-spaced bands (40 Hz - 12 kHz) of audio/music.wav at 30 fps,
each band in 0..1 (dB, -42 dB below its own 99th percentile -> 0). Writes assets/spectrum.json.
The kick drives the low band, so the player's bars and the bokeh pulse with the real track."""
import json, sys
import numpy as np, soundfile as sf

y, sr = sf.read(sys.argv[1] if len(sys.argv) > 1 else "audio/music.wav")
y = y.mean(1)
FPS, N = 30, 4096
hop = sr / FPS
edges = np.geomspace(40, 12000, 17)
f = np.fft.rfftfreq(N, 1 / sr)
win = np.hanning(N)
n = int(len(y) / hop)
out = np.zeros((n, 16))
pad = np.concatenate([np.zeros(N // 2), y, np.zeros(N)])
for i in range(n):
    c = int(i * hop)
    X = np.abs(np.fft.rfft(pad[c:c + N] * win)) ** 2
    for b in range(16):
        m = (f >= edges[b]) & (f < edges[b + 1])
        out[i, b] = 10 * np.log10(X[m].mean() + 1e-12)
ref = np.percentile(out, 99, axis=0)
v = np.clip((out - ref + 42) / 42, 0, 1)
json.dump({"fps": FPS, "bands": 16, "edges_hz": [round(e) for e in edges],
           "frames": [[round(float(x), 2) for x in row] for row in v]}, open("assets/spectrum.json", "w"), separators=(",", ":"))
print(n, "frames")
