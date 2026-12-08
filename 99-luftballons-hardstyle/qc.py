"""Technical QC of the finished exports -> printed table + out/qc.json.

Usage: python3 qc.py    (after render.py and master.py)

Checks: loudness, true peak and sample peak of every export (WAV and decoded MP3), clipped samples, DC offset,
low end mono-compatible (side vs. mid below 120 Hz), L/R correlation and mono-sum loss per section,
voice vs. rest in the presence band where she sings, clicks in the vocal bus, the level of the voice at every cut
point of a take (start and end must sit in a pause or a legato valley, not inside a word), loudness per section.
"""
import json, re, subprocess, glob
import numpy as np
import soundfile as sf
import pyloudnorm as pyln
from scipy.signal import butter, sosfiltfilt

SR = 44100
A = json.load(open("work/arrangement.json"))
BAR, OFF = A["bar_s"], A["offset_s"]
MASTER = "out/ZAEVEN_-_99_Luftballons_Hardstyle_Remix_150BPM.wav"
Q = {}


def dbr(x):
    return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)


def ebur(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true+sample",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    s = r[r.rfind("Summary"):]
    return dict(lufs=float(re.findall(r"I:\s+(-?[\d.]+) LUFS", s)[0]), lra=float(re.findall(r"LRA:\s+(-?[\d.]+) LU", s)[0]),
                sample_peak=float(re.findall(r"Sample peak:\s+Peak:\s+(-?[\d.]+)", s)[0]),
                true_peak=float(re.findall(r"True peak:\s+Peak:\s+(-?[\d.]+)", s)[0]))


print("file                                                     LUFS   LRA  sample pk  true pk")
Q["files"] = {}
for p in sorted(glob.glob("out/*.wav") + glob.glob("out/*.mp3")):
    e = ebur(p)
    Q["files"][p] = e
    flag = "" if "Premaster" in p or e["true_peak"] <= -1.0 else "  << over -1 dBTP"
    print(f"{p[4:]:56s} {e['lufs']:6.1f} {e['lra']:5.1f} {e['sample_peak']:8.1f} {e['true_peak']:8.1f}{flag}")

y = sf.read(MASTER)[0]
Q["clipped_samples"] = int((np.abs(y) >= 0.999).sum())
Q["dc_offset"] = [float(y[:, 0].mean()), float(y[:, 1].mean())]
print(f"\nclipped samples {Q['clipped_samples']}, DC offset L {Q['dc_offset'][0]:+.1e} R {Q['dc_offset'][1]:+.1e}")

mid, side = (y[:, 0] + y[:, 1]) / 2, (y[:, 0] - y[:, 1]) / 2
lo = butter(4, 120, "low", fs=SR, output="sos")
ml, sl = sosfiltfilt(lo, mid), sosfiltfilt(lo, side)
meter = pyln.Meter(SR)
bus = {k: sf.read(f"work/bus_{k}.wav")[0] for k in ["vocals", "kick", "bass", "synths", "chops", "fx"]}
pres = butter(4, [1000, 5000], "band", fs=SR, output="sos")
vox = bus["vocals"].mean(1)
rest = sum(bus[k] for k in bus if k != "vocals").mean(1)
pv, po = sosfiltfilt(pres, vox), sosfiltfilt(pres, rest)
sing = np.convolve(np.abs(vox) > 10 ** (-40 / 20), np.ones(4410) / 4410, "same") > 0.3   # where she sings
print("\nsection      LUFS  corr  mono-sum  side/mid<120Hz  voice-rest 1-5k (sung parts)")
Q["sections"] = {}
for name, r0, r1 in A["sections"]:
    a, b = int((OFF + r0 * BAR) * SR), int(min(len(y), (OFF + r1 * BAR) * SR))
    if b - a < SR:
        continue
    L, R = y[a:b, 0], y[a:b, 1]
    s = sing[a:b]
    vr = dbr(pv[a:b][s]) - dbr(po[a:b][s]) if s.mean() > 0.1 else float("nan")
    row = dict(lufs=meter.integrated_loudness(y[a:b]), corr=float(np.corrcoef(L, R)[0, 1]),
               mono_loss_db=dbr(mid[a:b]) - dbr(np.concatenate([L, R])), low_side_db=dbr(sl[a:b]) - dbr(ml[a:b]),
               voice_vs_rest_db=vr)
    Q["sections"][name] = row
    print(f"{name:10s} {row['lufs']:6.1f} {row['corr']:5.2f} {row['mono_loss_db']:7.1f} {row['low_side_db']:12.1f}"
          f" {vr:14.1f}")

hp = sosfiltfilt(butter(2, 8000, "high", fs=SR, output="sos"), vox)
loc = np.sqrt(np.convolve(hp ** 2, np.ones(2205) / 2205, "same")) + 1e-6
d1 = np.abs(np.diff(vox))
loc1 = np.convolve(d1, np.ones(4096) / 4096, "same") + 1e-9
clicks = np.where((np.abs(hp[1:]) > 8 * loc[1:]) & (d1 > 8 * loc1))[0]
Q["vocal_clicks"] = sorted({round(float(c) / SR, 2) for c in clicks})
print(f"\nvocal clicks (single-sample steps): {len(Q['vocal_clicks'])} {Q['vocal_clicks'][:10]}")

X = {t: sf.read(f"work/{t}_vocals.wav")[0].mean(1) for t in "ibe"}
print("take cut points: stem level in 40 ms at the cut, relative to the take's median (dB)")
Q["takes"] = []
for tag, s0, s1, at in A["takes"]:
    x = X[tag]
    med = np.median([dbr(x[int(q * SR):int((q + .05) * SR)]) for q in np.arange(s0, s1 - .05, .05)])
    st, en = dbr(x[int(s0 * SR):int((s0 + .04) * SR)]) - med, dbr(x[int((s1 - .04) * SR):int(s1 * SR)]) - med
    Q["takes"].append(dict(tag=tag, at=at, start_db=st, end_db=en))
    print(f"  {tag} at {at:7.2f} s  start {st:+6.1f}  end {en:+6.1f}")
json.dump(Q, open("out/qc.json", "w"), indent=1, default=float)
