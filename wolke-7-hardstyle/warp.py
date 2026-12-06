"""Warp the stems onto the rigid remix grid with Rubber Band (R3): original beat i -> remix time LEAD + i * RB,
then pitched up PITCH semitones in a second pass (the sped-up hardtekk voice; B minor -> D minor).

The original (Suno) drifts between ~130 and ~135 BPM, so a fixed stretch factor would drift by up to a beat:
every tracked beat (work/beats.npy, smoothed) is pinned with a Rubber Band time map instead.
Output: work/w_{stem}.wav  (original beat i sits at LEAD + i * 60 / BPM seconds).

Usage: python3 warp.py [BPM] [PITCH]        (default 160, +3)
"""
import sys, json, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import soundfile as sf

BPM = float(sys.argv[1]) if len(sys.argv) > 1 else 160.0
PITCH = float(sys.argv[2]) if len(sys.argv) > 2 else 3.0
SR = 44100
RB = 60.0 / BPM
BEATS = np.load("work/beats.npy")
k0 = (BEATS[1] - BEATS[0]) / RB
LEAD = BEATS[0] / k0                     # remix seconds before beat 0 (the guitar intro pickup)
json.dump({"bpm": BPM, "pitch": PITCH, "lead_s": LEAD, "beat_s": RB, "n_beats": int(len(BEATS))},
          open("work/warp.json", "w"), indent=1)


def warp(name):
    x, sr = sf.read(f"work/stem_{name}.wav", dtype="float32", always_2d=True)
    P = int(0.25 * SR)                   # silent pre-roll mapped 1:1
    clip = np.vstack([np.zeros((P, 2), np.float32), x])
    lines = ["0 0", f"{P} {P}"]
    for i in range(len(BEATS)):
        lines.append(f"{P + int(round(BEATS[i] * SR))} {P + int(round((LEAD + i * RB) * SR))}")
    tail = len(x) / SR - BEATS[-1]
    dur = P / SR + LEAD + (len(BEATS) - 1) * RB + tail / k0
    with tempfile.TemporaryDirectory() as td:
        src, out, mp = f"{td}/in.wav", f"{td}/out.wav", f"{td}/map.txt"
        sf.write(src, clip, SR, subtype="FLOAT")
        open(mp, "w").write("\n".join(lines) + "\n")
        # Rubber Band ignores -p when a time map is given, so the pitch shift is a second pass
        subprocess.run(["rubberband", "-3", "-q", "-D", f"{dur:.6f}", "-M", mp, src, out],
                       check=True, stderr=subprocess.DEVNULL)
        out2 = f"{td}/out2.wav"
        subprocess.run(["rubberband", "-3", "-q", "-p", f"{PITCH}", out, out2], check=True, stderr=subprocess.DEVNULL)
        y, _ = sf.read(out2, dtype="float32", always_2d=True)
    y = y[P:]
    sf.write(f"work/w_{name}.wav", y, SR, subtype="FLOAT")
    return name, len(y) / SR


with ThreadPoolExecutor(4) as ex:
    for name, d in ex.map(warp, ["vocals", "other", "drums", "bass"]):
        print(f"w_{name}.wav  {d:.2f} s")
print(f"grid: beat 0 at {LEAD:.3f} s, {RB:.4f} s per beat ({BPM} BPM), pitch {PITCH:+.1f} st")
