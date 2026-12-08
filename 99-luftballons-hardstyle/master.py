"""Master the premixes from render.py: glue compressor, tone shelves, soft clip, limiter, true-peak ceiling at -1 dBTP.

Usage: python3 master.py [LUFS target, default -8.5]

The loudness search runs on the full version; the instrumentals go through the identical chain with the identical
pre-gain (as a mastering engineer would print them), then each is checked for true peak.
Writes to out/:
  ZAEVEN_-_99_Luftballons_Hardstyle_Remix_150BPM.wav / .mp3                     master (24 bit / 320 kbit/s)
  ZAEVEN_-_99_Luftballons_Hardstyle_Remix_150BPM_Instrumental.wav / .mp3        without the voice (chops stay)
  ZAEVEN_-_99_Luftballons_Hardstyle_Remix_150BPM_Instrumental_No_Chops.wav/.mp3 without voice and chops
  ZAEVEN_-_99_Luftballons_Hardstyle_Remix_150BPM_Premaster.wav                  the unmastered mix, -6 dBFS peak
  stems/ZAEVEN_-_99_Luftballons_Stem_{Kick,Bass,Synths,Vocals,Chops,Fx}.wav       group stems, premaster scale
  master.json                                                                    pre-gain, LUFS, true peak per file
"""
import os, sys, subprocess, json, re
import numpy as np
import soxr
import soundfile as sf
import pedalboard as pb
from fxlib import SR, db, pbproc

TARGET = float(sys.argv[1]) if len(sys.argv) > 1 else -8.5
BASE = "out/ZAEVEN_-_99_Luftballons_Hardstyle_Remix_150BPM"
TITLE = "99 Luftballons (Hardstyle Remix)"
COMMENT = "ZAEVEN Melodic Hardstyle Remix of 99 Luftballons (Nena). 150 BPM, E major."


def loudness(x):
    sf.write("work/_tmp.wav", x.astype(np.float32), SR, subtype="FLOAT")
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", "work/_tmp.wav", "-af", "ebur128=peak=true",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    I = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1])
    lra = float(re.findall(r"LRA:\s+(-?[\d.]+) LU", r)[-1])
    tp = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1])
    return I, tp, lra


def softclip(x, drive=1.0):
    return np.tanh(x * drive) / np.tanh(drive)


def chain(x, pre_gain_db):
    y = x * db(pre_gain_db)
    y = pbproc(y, pb.Pedalboard([
        pb.HighpassFilter(24),
        pb.Compressor(threshold_db=-12, ratio=2.0, attack_ms=12, release_ms=140),
        pb.LowShelfFilter(cutoff_frequency_hz=60, gain_db=0.8),
        pb.PeakFilter(cutoff_frequency_hz=300, gain_db=-0.8, q=0.8),
        pb.HighShelfFilter(cutoff_frequency_hz=11000, gain_db=1.2),
    ]))
    y = softclip(y * db(2.0), 1.4) * db(-2.0)          # shave the kick peaks before the limiter
    y = pbproc(y, pb.Pedalboard([pb.Limiter(threshold_db=-1.5, release_ms=60)]))
    # true-peak safe ceiling: soft clip at 4x oversampling, then band-limit back down
    up = soxr.resample(y, SR, 4 * SR, quality="VHQ")
    c = db(-1.3)
    up = np.where(np.abs(up) > 0.8 * c, np.sign(up) * (0.8 * c + 0.2 * c * np.tanh((np.abs(up) - 0.8 * c) / (0.2 * c))), up)
    return soxr.resample(up, 4 * SR, SR, quality="VHQ")[:len(y)]


def finish(y, last):
    y = y[:last].copy()
    n = len(y)
    y[:64] *= np.linspace(0, 1, 64)[:, None]
    tail = int(1.8 * SR)
    y[n - tail:] *= np.linspace(1, 0, tail)[:, None] ** 2
    return y


def write(y, path, title):
    sf.write(path + ".wav", y.astype(np.float32), SR, subtype="PCM_24")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", path + ".wav", "-codec:a", "libmp3lame", "-b:a", "320k",
                    "-metadata", f"title={title}", "-metadata", "artist=ZAEVEN", "-metadata", "album_artist=ZAEVEN",
                    "-metadata", "genre=Hardstyle", "-metadata", "bpm=150", "-metadata", "TKEY=E",
                    "-metadata", f"comment={COMMENT}", path + ".mp3"], check=True)


mix = np.load("work/mix.npy").astype(np.float64)
norm = 1.0 / np.abs(mix).max() * db(-6)
# premaster: the unmastered mix with -6 dBFS peak headroom (for an external mastering engineer)
env = np.abs(mix).max(1)
last = min(len(mix), int(np.nonzero(env > db(-60) / norm)[0][-1] + 0.4 * SR))
sf.write(BASE + "_Premaster.wav", (mix[:last] * norm).astype(np.float32), SR, subtype="PCM_24")
# group stems at premaster scale: they sum to the premaster (for a DJ edit or an external mix)
os.makedirs("out/stems", exist_ok=True)
for g in ["kick", "bass", "synths", "vocals", "chops", "fx"]:
    st = sf.read(f"work/bus_{g}.wav")[0][:last] * norm
    sf.write(f"out/stems/ZAEVEN_-_99_Luftballons_Stem_{g.capitalize()}.wav", st.astype(np.float32), SR, subtype="PCM_24")

x = mix * norm
lo, hi = -6.0, 16.0
best = None
for _ in range(10):
    g = (lo + hi) / 2
    y = chain(x, g)
    I, tp, lra = loudness(y)
    best = (g, I, tp, y)
    if I < TARGET:
        lo = g
    else:
        hi = g
    if abs(I - TARGET) < 0.12:
        break
g, I, tp, y = best
trim = 0.0
if tp > -1.0:
    trim = -1.0 - tp - 0.05
    y = y * db(trim)
report = {"target_lufs": TARGET, "pre_gain_db": g, "trim_db": trim}
versions = [("", "mix", TITLE), ("_Instrumental", "mix_inst", TITLE + " [Instrumental]"),
            ("_Instrumental_No_Chops", "mix_inst_nochops", TITLE + " [Instrumental, no vocal chops]")]
for suffix, src, title in versions:
    if src != "mix":
        y = chain(np.load(f"work/{src}.npy").astype(np.float64) * norm, g) * db(trim)
    y = finish(y, last)
    I, tp, lra = loudness(y)
    if tp > -1.0:                                       # never over the ceiling, whatever the version
        y *= db(-1.0 - tp - 0.05)
        I, tp, lra = loudness(y)
    write(y, BASE + suffix, title)
    report[suffix or "_Master"] = {"lufs": I, "true_peak_dbtp": tp, "lra": lra, "seconds": len(y) / SR}
    print(f"{suffix or '_Master':24s} {I:6.2f} LUFS  TP {tp:5.2f} dBTP  LRA {lra:4.1f}  {len(y) / SR:6.1f} s")
print(f"pre-gain {g:+.2f} dB, trim {trim:+.2f} dB")
json.dump(report, open("out/master.json", "w"), indent=1)
