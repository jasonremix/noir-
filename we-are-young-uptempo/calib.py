"""Calibrate beats.json on the original's kick attacks (one per 92-BPM bar), then re-run warp.py.

measure: kick attack (low-passed drum envelope crossing 30 % of its local max) of every downbeat in the
warped drum stem vs. the remix grid. The offset per bar (outliers > 25 ms from the running median dropped,
missing bars interpolated) is converted back to original seconds and added to every beat of that bar.
"""
import sys, json
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfiltfilt, medfilt

SR = 44100
BPM = float(sys.argv[1]) if len(sys.argv) > 1 else 200.0
TAG = int(BPM)
J = json.load(open("beats.json"))
B = np.array(J["beats"])
FIRST = J["first_pinned_beat"]
RB = 2 * 60.0 / BPM
k0 = (B[FIRST + 1] - B[FIRST]) / RB
LEAD = 1.0 / k0


def offsets():
    d = sf.read(f"work/w{TAG}_drums.wav")[0].mean(1)
    k = np.abs(sosfiltfilt(butter(2, 150, "low", fs=SR, output="sos"), d))
    k = np.convolve(k, np.ones(88) / 88, "same")
    loud = np.percentile(k, 99)
    out = {}
    for n in range(72):
        t = LEAD + (72 + 4 * n - FIRST) * RB
        a, e = int((t - 0.1) * SR), int((t + 0.1) * SR)
        w = k[a:e]
        if len(w) and w.max() >= 0.3 * loud:
            out[n] = (a + np.argmax(w > 0.3 * w.max())) / SR - t
    return out


if __name__ == "__main__":
    off = offsets()
    ns = np.array(sorted(off))
    v = np.array([off[n] for n in ns])
    med = medfilt(v, 5)
    keep = np.abs(v - med) < 0.025
    ns, v = ns[keep], v[keep]
    print("bars measured:", len(ns), " offsets ms:", " ".join(f"{n}:{x * 1000:.0f}" for n, x in zip(ns, v)))
    if "--apply" in sys.argv:
        allbars = np.arange(-3, 74)
        corr = np.interp(allbars, ns, v)              # remix seconds, per 92-BPM bar (edges held)
        nb = B.copy()
        for i in range(FIRST, len(B)):
            n = (i - 72) // 4
            local_k = (B[min(i + 1, len(B) - 1)] - B[max(i - 1, 0)]) / (2 * RB)
            nb[i] = B[i] + float(np.interp(n, allbars, corr)) * local_k
        J["beats"] = [round(float(x), 5) for x in nb]
        J["note"] += " Calibrated on the kick attacks (calib.py)."
        json.dump(J, open("beats.json", "w"), indent=1)
        print("beats.json updated")
