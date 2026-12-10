"""Warp the four stems onto the 150 BPM remix grid with Rubber Band R3, pitch untouched (the voice stays in A minor,
at its own pitch and formants).

The original runs on a rigid click: 116.006 BPM (beat period 0.517213 s, measured from 131 kicks, residual 4.4 ms),
beat 0 at 0.3274 s, bar k (4 beats) at 0.3274 + k * 2.06885 s; bar 0 is the first sung downbeat ("Ich lieb' ...").
One original beat becomes one remix beat (0.4 s): a constant time ratio of 0.77338. The time map pins every
original bar, so the warped stems keep the grid to the sample.

Output: work/w_{stem}.wav and work/warp.json; original bar k starts at WARP["t0"] + k * 1.6 s in every w_ file\n(t0 = 0.257 s: the file starts 1.0 remix-s before bar 0, clipped at the original's first sample).
Also renders the user's reference lead (C# minor) a major third down into A minor: work/ref_lead_am.wav (same tempo).
"""
import json, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import soundfile as sf

SR = 44100
P_ORIG = 0.517213
B0 = 0.327397                 # original beat 0 (bar 0, beat 1)
BEAT = 0.4
BAR = 4 * BEAT
PRE = 1.0                     # warped files start 1 s before original bar 0
STEMS = ["vocals", "other", "drums", "bass"]
LATENCY = 0.0038              # click test: 300 clicks through warp() land 3.8 ms late, std 0.4 ms


def warp(name):
    x, _ = sf.read(f"work/stem_{name}.wav", dtype="float32", always_2d=True)
    n_src = len(x) / SR
    nb = int((n_src - B0) / (4 * P_ORIG))
    src = [max(0.0, B0 - PRE * P_ORIG / BEAT)] + [B0 + k * 4 * P_ORIG for k in range(nb + 1)]
    dst = [PRE - (B0 - src[0]) * BEAT / P_ORIG] + [PRE + k * BAR for k in range(nb + 1)]
    off = dst[0]
    dst = [d - off for d in dst]
    a = int(round(src[0] * SR))
    clip = x[a:]
    P = int(0.25 * SR)        # Rubber Band 3.3 skips the first key frame after "0 0": a silent 1:1 pre-roll takes it
    clip = np.vstack([np.zeros((P, 2), np.float32), clip])
    lines = ["0 0", f"{P} {P}"] + [f"{P + int(round((s - src[0]) * SR))} {P + int(round(d * SR))}" for s, d in zip(src[1:], dst[1:])]
    rate = BEAT / P_ORIG
    dur = P / SR + dst[-1] + (n_src - src[-1]) * rate
    with tempfile.TemporaryDirectory() as td:
        fi, fo, mp = f"{td}/in.wav", f"{td}/out.wav", f"{td}/map.txt"
        sf.write(fi, clip, SR, subtype="FLOAT")
        open(mp, "w").write("\n".join(lines) + "\n")
        subprocess.run(["rubberband", "-3", "-q", "-D", f"{dur:.6f}", "-M", mp, fi, fo], check=True, stderr=subprocess.DEVNULL)
        y, _ = sf.read(fo, dtype="float32", always_2d=True)
    y = y[P:]
    sf.write(f"work/w_{name}.wav", y, SR, subtype="FLOAT")
    return name, len(y) / SR, off


def ref_lead():
    """The reference lead (150 BPM, F#m-A-B-E in C# minor) four semitones down: Dm-F-G-C, inside A minor."""
    subprocess.run(["rubberband", "-3", "-q", "-p", "-4", "in/ref_lead.wav", "work/ref_lead_am.wav"], check=True,
                   stderr=subprocess.DEVNULL)


if __name__ == "__main__":
    with ThreadPoolExecutor(5) as ex:
        fl = ex.submit(ref_lead)
        res = list(ex.map(warp, STEMS))
        fl.result()
    for name, d, off in res:
        print(f"w_{name}.wav  {d:.2f} s")
    # bar 0 lands at PRE - off; a click track through the same map arrives 3.8 ms later (Rubber Band latency)
    json.dump({"bpm": 150.0, "beat_s": BEAT, "bar_s": BAR, "t0": PRE - res[0][2] + LATENCY, "orig_period_s": P_ORIG,
               "orig_beat0_s": B0}, open("work/warp.json", "w"), indent=1)
