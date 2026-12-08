# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "soundfile"]
# ///
"""Replace beats.py's free fit with the remix's own grid.

The remix was built in code at exactly 126 BPM with bar 1 on 0:00.0 (see the arrangement table in
zaeven-365-slap-house/README.md on the production branch). beats.py fitted 125.3 BPM because the
detector locks to the off-beat slap bass in the drops (residual 66 ms). Against the detected onsets an
exact 126 grid fits with a MAD of 5 ms, alternating between phase 0 (kick) and half a beat (bass).

    uv run zaeven-365-lyric-video/tools/grid126.py
"""
import json
from pathlib import Path

import numpy as np
import soundfile as sf

FILM = Path(__file__).resolve().parents[1]
BPM = 126.0
P = 60 / BPM
# bars (1-based, inclusive start) from the production README
SECTIONS = [
    (1, "intro"), (5, "vocal_intro"), (13, "build_passage"), (17, "buildup_1"), (21, "drop_1"),
    (29, "bass_instrumental"), (37, "break"), (49, "buildup_2"), (57, "main_drop"), (65, "main_drop_2"),
    (73, "final_instrumental"), (81, "outro"),
]

b = json.loads((FILM / "beats.json").read_text())
y, sr = sf.read(FILM / "audio" / "music.wav")
y = y.mean(axis=1) if y.ndim > 1 else y
dur = len(y) / sr
n = int(dur / P) + 1
beats = [round(k * P, 5) for k in range(n) if k * P < dur]
bars = [beats[i] for i in range(0, len(beats), 4)]
energy = []
for i, t0 in enumerate(bars):
    a, z = int(t0 * sr), int(min(dur, t0 + 4 * P) * sr)
    energy.append(round(float(np.sqrt(np.mean(y[a:z] ** 2))), 4))
secs = []
for i, (bar, name) in enumerate(SECTIONS):
    nxt = SECTIONS[i + 1][0] if i + 1 < len(SECTIONS) else len(bars) + 1
    secs.append({"name": name, "bar0": bar - 1, "bar1": nxt - 1, "u0": (bar - 1) * 4, "u1": (nxt - 1) * 4,
                 "t0": round((bar - 1) * 4 * P, 3), "t1": round(min(dur, (nxt - 1) * 4 * P), 3)})
b.update({"bpm": BPM, "period": round(P, 6), "offset": 0.0, "beats": beats, "downbeats": bars,
          "bar_energy": energy, "sections": secs,
          "grid_note": "exact 126 BPM, bar 1 at 0.000 s (remix built in code); beats.py free fit was 125.305 BPM"})
(FILM / "beats.json").write_text(json.dumps(b, indent=1))
print(f"{len(beats)} beats, {len(bars)} bars, {dur:.2f} s")
for s in secs:
    print(f"  {s['name']:20s} u {s['u0']:3d}-{s['u1']:3d}  {s['t0']:7.2f}-{s['t1']:7.2f}  energy {np.mean(energy[s['bar0']:s['bar1']]):.3f}")
