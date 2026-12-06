"""Wolke 7 remix: master the premix (work/mix.npy from render.py): glue, soft clip, limiter, loudness target. Writes WAV + MP3."""
import sys, subprocess, json, re
import numpy as np
import soxr
import soundfile as sf
import pedalboard as pb
from fxlib import SR, db, pbproc

TARGET = float(sys.argv[1]) if len(sys.argv) > 1 else -8.0
OUT = sys.argv[2] if len(sys.argv) > 2 else "out/Wolke_7_Love_Hardstyle_Hardtekk_Remix_160BPM"
# artist tag: taken over from the supplied MP3 (in/artist.txt, written by the README steps); never guessed
import os
ARTIST = open("in/artist.txt").read().strip() if os.path.exists("in/artist.txt") else ""

mix = np.load("work/mix.npy").astype(np.float64)


def loudness(x):
    sf.write("work/_tmp.wav", x.astype(np.float32), SR, subtype="FLOAT")
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", "work/_tmp.wav", "-af", "ebur128=peak=true",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    I = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1])
    tp = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1])
    return I, tp


def softclip(x, drive=1.0):
    return np.tanh(x * drive) / np.tanh(drive)


def chain(x, pre_gain_db):
    y = x * db(pre_gain_db)
    y = pbproc(y, pb.Pedalboard([
        pb.HighpassFilter(24),
        pb.Compressor(threshold_db=-12, ratio=2.0, attack_ms=12, release_ms=140),
        pb.LowShelfFilter(cutoff_frequency_hz=60, gain_db=0.8),
        pb.HighShelfFilter(cutoff_frequency_hz=11000, gain_db=1.2),
    ]))
    y = softclip(y * db(2.0), 1.4) * db(-2.0)        # shave the kick peaks before the limiter
    y = pbproc(y, pb.Pedalboard([pb.Limiter(threshold_db=-1.5, release_ms=60)]))
    # true-peak safe ceiling: clip at 4x oversampling, then band-limit back down
    up = soxr.resample(y, SR, 4 * SR, quality="VHQ")
    c = db(-1.3)
    up = np.where(np.abs(up) > 0.8 * c, np.sign(up) * (0.8 * c + 0.2 * c * np.tanh((np.abs(up) - 0.8 * c) / (0.2 * c))), up)
    y = soxr.resample(up, 4 * SR, SR, quality="VHQ")[:len(y)]
    return y


# normalise premix, then search the pre-gain that hits the loudness target
mix = mix / np.abs(mix).max() * db(-6)
lo, hi = -6.0, 14.0
best = None
for _ in range(9):
    g = (lo + hi) / 2
    y = chain(mix, g)
    I, tp = loudness(y)
    best = (g, I, tp, y)
    if I < TARGET:
        lo = g
    else:
        hi = g
    if abs(I - TARGET) < 0.15:
        break
g, I, tp, y = best
if tp > -1.0:
    y = y * db(-1.0 - tp)
    I, tp = loudness(y)
# trim trailing silence (keep the tail down to -60 dBFS + 0.4 s)
env = np.abs(y).max(1)
last = int(np.nonzero(env > db(-60))[0][-1] + 0.4 * SR)
y = y[:min(len(y), last)]
first = int(np.nonzero(env > db(-60))[0][0])        # lead-in: 0.25 s before the first sound
TRIM = max(0, first - int(0.25 * SR)) / SR
y = y[int(TRIM * SR):]
# fades: tiny fade in, end on the reverb tail
n = len(y)
y[:64] *= np.linspace(0, 1, 64)[:, None]
tail = int(1.5 * SR)
y[n - tail:] *= np.linspace(1, 0, tail)[:, None] ** 2
print(f"pre-gain {g:+.2f} dB  ->  integrated {I:.2f} LUFS, true peak {tp:.2f} dBTP")
sf.write(OUT + ".wav", y.astype(np.float32), SR, subtype="PCM_24")
COVER = ["-i", "in/cover.jpg", "-map", "0:a", "-map", "1:v", "-c:v", "copy", "-id3v2_version", "3",
         "-metadata:s:v", "title=Album cover", "-metadata:s:v", "comment=Cover (front)"] if os.path.exists("in/cover.jpg") else []
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", OUT + ".wav"] + COVER + ["-codec:a", "libmp3lame", "-b:a", "320k",
                "-metadata", "title=Wolke 7 (Love Hardstyle / Hardtekk Remix)",
                "-metadata", f"artist={ARTIST}",
                "-metadata", f"album_artist={ARTIST}",
                "-metadata", "genre=Hardstyle",
                "-metadata", "bpm=160",
                "-metadata", "comment=160 BPM, D minor",
                OUT + ".mp3"], check=True)
json.dump({"pre_gain_db": g, "lufs": I, "true_peak": tp, "trim_s": TRIM}, open(OUT + ".json", "w"))
