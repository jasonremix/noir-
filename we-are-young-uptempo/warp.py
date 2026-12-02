"""Warp the stems onto the rigid remix grid: every original beat becomes exactly two remix beats.

"We Are Young" is not on one tempo: verse 1 runs at ~116 BPM in a 3-3-2 shuffle, the pre-chorus
slows down freely, the choruses and the bridge sit at 92.0 BPM and verse 2 pushes to ~96 BPM.
A single stretch factor would drift by seconds, so each beat is pinned with a Rubber Band time map
(R3 engine). The beat list is the tracked beat of the stems (work/beats_refined.npy), smoothed with a
linear fit inside each steady section (tracker jitter ~10 ms -> < 1 ms); rubato parts keep the raw
tracked beats. Result: beats.json (committed) and work/w{BPM}_{stem}.wav, where original beat i
(i >= FIRST) sits at  LEAD + (i - FIRST) * 2 * 60 / BPM  seconds.

Usage: python3 warp.py [BPM]        (default 200)
"""
import sys
import os
import json
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import soundfile as sf

BPM = float(sys.argv[1]) if len(sys.argv) > 1 else 200.0
TAG = int(BPM)
SR = 44100
FIRST = 60            # first pinned beat (start of the pre-chorus, 41.7 s); earlier beats are verse-1 shuffle
LEAD_SRC = 1.0        # seconds of material kept before beat FIRST
STEMS = ["vocals", "other", "bass", "drums"]
# steady sections (beat index ranges) that get a linear fit; everything else keeps the raw beats
STEADY = [(72, 132), (132, 164), (168, 232), (232, 296), (296, 328), (328, 360)]


def smoothed_beats():
    if os.path.exists("beats.json"):
        return np.array(json.load(open("beats.json"))["beats"])
    raw = np.load("work/beats_refined.npy")
    b = raw.copy()
    for a, e in STEADY:
        i = np.arange(a, e)
        k, c = np.polyfit(i, raw[a:e], 1)
        b[a:e] = k * i + c
    json.dump({
        "note": "beat times (s) of the original; index 72 = first downbeat of chorus 1 (49.45 s). "
                "Bars of the 92-BPM part start every 4 beats from 72. Smoothed by a linear fit per steady section.",
        "first_pinned_beat": FIRST,
        "sections_92bpm_bars": {"chorus1": [0, 16], "verse2": [16, 24], "chorus2": [24, 40], "bridge": [40, 56],
                                "breakdown": [56, 64], "chorus3": [64, 72], "outro": [72, 74]},
        "chords_per_92bpm_bar": {"chorus": "F F Dm Dm Bb Bb C C", "verse2": "F F Dm Dm Gm Gm Bb C",
                                 "bridge": "F|G Bb|C Am C|Am (x4)"},
        "key": "F major",
        "beats": [round(float(v), 5) for v in b],
    }, open("beats.json", "w"), indent=1)
    return b


BEATS = smoothed_beats()
RB = 2 * 60.0 / BPM                      # remix seconds per original beat
k0 = (BEATS[FIRST + 1] - BEATS[FIRST]) / RB
LEAD = LEAD_SRC / k0                     # remix seconds before beat FIRST


def warp(name):
    x, sr = sf.read(f"work/stem_{name}.wav", dtype="float32", always_2d=True)
    t_start = BEATS[FIRST] - LEAD_SRC
    clip = x[int(round(t_start * SR)):]
    P = int(0.25 * SR)                   # silent pre-roll mapped 1:1 (R3 leaves the first interval unstretched)
    clip = np.vstack([np.zeros((P, 2), np.float32), clip])
    lines = ["0 0", f"{P} {P}"]
    for i in range(FIRST, len(BEATS)):
        sfr = P + int(round((BEATS[i] - t_start) * SR))
        tfr = P + int(round((LEAD + (i - FIRST) * RB) * SR))
        lines.append(f"{sfr} {tfr}")
    tail_src = len(clip) - (P + int(round((BEATS[-1] - t_start) * SR)))
    dur = P / SR + LEAD + (len(BEATS) - 1 - FIRST) * RB + tail_src / SR / k0
    with tempfile.TemporaryDirectory() as td:
        src, out, mp = f"{td}/in.wav", f"{td}/out.wav", f"{td}/map.txt"
        sf.write(src, clip, SR, subtype="FLOAT")
        open(mp, "w").write("\n".join(lines) + "\n")
        subprocess.run(["rubberband", "-3", "-q", "-D", f"{dur:.6f}", "-M", mp, src, out],
                       check=True, stderr=subprocess.DEVNULL)
        y, _ = sf.read(out, dtype="float32", always_2d=True)
    sf.write(f"work/w{TAG}_{name}.wav", y[P:], SR, subtype="FLOAT")
    return name


if __name__ == "__main__":
    print(f"{BPM} BPM: {RB:.3f} s per original beat, lead {LEAD:.3f} s, {len(BEATS) - FIRST} pinned beats")
    with ThreadPoolExecutor(4) as ex:
        for n in ex.map(warp, STEMS):
            print("warped", n)
