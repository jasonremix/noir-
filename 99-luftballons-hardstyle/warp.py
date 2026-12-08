"""Warp the stems onto the rigid 150 BPM remix grid with Rubber Band (R3), no pitch change (the voice stays in E major,
at its own pitch and formants).

The original has three tempo regions, each gets its own time map (anchor = original time -> warped time):
  intro  (free, ~150 BPM rubato, 0-30.5 s): bar starts from free_grid.py -> one bar = 1.6 s. Bars are 1.42-1.88 s
         long in the original, so the voice is moved by at most +-15 % inside a bar and keeps its natural speed.
  band   (193.3 BPM, drums + bass, 29.8-184 s): every tracked beat (work/beats.npy) -> 0.4 s. Stretch 1.29.
  end    (free, closing verse, 192-224 s): bar starts from free_grid.py -> 1.6 s per bar.
Output: work/{i,b,e}_{stem}.wav and work/warp.json with the warped position of every anchor:
  intro bar k   at WARP["intro_t0"] + k * 1.6      (k = 0 is the lead-in E bar before "Hast du ...")
  band beat i   at WARP["band_t0"]  + i * 0.4      (downbeats on beats 2 + 4k; verse lines start on beats 134 + 8k)
  end bar k     at WARP["end_t0"]   + k * 1.6
"""
import json, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import soundfile as sf

SR = 44100
BPM = 150.0
BEAT = 60.0 / BPM
BAR = 4 * BEAT
FB = json.load(open("work/free_bars.json"))
BEATS = np.load("work/beats.npy")
STEMS = ["vocals", "other", "drums", "bass"]


def regions():
    out = {}
    # intro: lead-in bar + 16 bars; the last anchor is the band's first E downbeat (beat 2)
    src = list(FB["intro"])                             # 17 bar starts + the end of the last B bar (= band beat 2)
    pre = 2.0                                           # 2 s before the lead-in bar, mapped 1:1
    t0 = pre
    dst = [t0 + k * BAR for k in range(len(src))]
    out["i"] = (src[0] - pre, [src[0] - pre] + src, [0.0] + dst, t0)
    # band: every beat; 1 s lead in the warped file
    k0 = (BEATS[1] - BEATS[0]) / BEAT
    t0 = 1.0
    src = [float(BEATS[0]) - t0 * k0] + [float(b) for b in BEATS]
    dst = [0.0] + [t0 + i * BEAT for i in range(len(BEATS))]
    out["b"] = (src[0], src, dst, t0)
    # end: 18 bars (E E F#m A B ... E) + the end of the last E bar; 2 s lead, 4 s tail
    src = list(FB["end"])
    pre = 2.0
    t0 = pre
    dst = [t0 + k * BAR for k in range(len(src))]
    out["e"] = (src[0] - pre, [src[0] - pre] + src, [0.0] + dst, t0)
    return out


def warp(job):
    tag, name, (start, src, dst, t0) = job
    x, _ = sf.read(f"work/stem_{name}.wav", dtype="float32", always_2d=True)
    tail = 4.0
    rate = (dst[-1] - dst[-2]) / (src[-1] - src[-2])
    end_src = min(len(x) / SR, src[-1] + tail)
    a = int(round(start * SR))
    clip = x[max(0, a):int(round(end_src * SR))]
    if a < 0:
        clip = np.vstack([np.zeros((-a, 2), np.float32), clip])
    # Rubber Band (3.3, R3) does not honour the first key frame after "0 0": the span up to it is rendered 1:1
    # and everything after it shifts (measured with a click track: -0.58 s). A silent pre-roll mapped 1:1 takes
    # that place; with it the clicks land within +-1 ms of the grid.
    P = int(0.25 * SR)
    clip = np.vstack([np.zeros((P, 2), np.float32), clip])
    lines = ["0 0", f"{P} {P}"] + [f"{P + int(round((s - start) * SR))} {P + int(round(d * SR))}" for s, d in zip(src, dst)]
    dur = P / SR + dst[-1] + (end_src - src[-1]) * rate
    with tempfile.TemporaryDirectory() as td:
        fi, fo, mp = f"{td}/in.wav", f"{td}/out.wav", f"{td}/map.txt"
        sf.write(fi, clip, SR, subtype="FLOAT")
        open(mp, "w").write("\n".join(lines) + "\n")
        subprocess.run(["rubberband", "-3", "-q", "-D", f"{dur:.6f}", "-M", mp, fi, fo], check=True,
                       stderr=subprocess.DEVNULL)
        y, _ = sf.read(fo, dtype="float32", always_2d=True)
    y = y[P:]
    sf.write(f"work/{tag}_{name}.wav", y, SR, subtype="FLOAT")
    return tag, name, len(y) / SR


if __name__ == "__main__":
    R = regions()
    jobs = [(tag, n, R[tag]) for tag in ("i", "b", "e") for n in STEMS]
    with ThreadPoolExecutor(4) as ex:
        for tag, name, d in ex.map(warp, jobs):
            print(f"{tag}_{name}.wav  {d:.2f} s")
    json.dump({"bpm": BPM, "beat_s": BEAT, "bar_s": BAR,
               "intro_t0": R["i"][3], "intro_bars": len(FB["intro"]) - 1,
               "band_t0": R["b"][3], "band_beats": int(len(BEATS)),
               "end_t0": R["e"][3], "end_bars": len(FB["end"]) - 1},
              open("work/warp.json", "w"), indent=1)
