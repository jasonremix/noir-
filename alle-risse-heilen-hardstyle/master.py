"""Master the premixes from render.py: mono bass below 120 Hz, glue compressor, tone shelves, soft clip, limiter,
DC filter, true-peak limiter at 4x oversampling (WAV -1.3 dBTP, so that the decoded MP3 also stays under -1.0 dBTP).

Usage: python3 master.py [LUFS target, default -8.5]

The loudness search runs on the full version; the instrumentals go through the identical chain with the identical
pre-gain (as a mastering engineer would print them), then each is checked for true peak.
Writes to out/:
  Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_150BPM.wav / .mp3                      master (24 bit / 320 kbit/s)
  Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_150BPM_Instrumental.wav / .mp3         without the voice (chops + shout stay)
  Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_150BPM_Instrumental_No_Chops.wav/.mp3  without voice, chops and shout
  Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_150BPM_Premaster.wav                   the unmastered mix, -6 dBFS peak
  stems/Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_Stem_{Kick,Bass,Synths,Vocals,Chops,Fx}.wav  group stems, premaster scale
  master.json                                                                    pre-gain, LUFS, true peak per file
"""
import os, sys, subprocess, json, re
import numpy as np
import soxr
import soundfile as sf
import pedalboard as pb
from scipy.signal import butter, sosfiltfilt
from scipy.ndimage import minimum_filter1d
from fxlib import SR, db, pbproc

TARGET = float(sys.argv[1]) if len(sys.argv) > 1 else -8.5
BASE = "out/Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_150BPM"
TITLE = "Alle Risse heilen (ZAEVEN Remix)"
COMMENT = "ZAEVEN Melodic Hardstyle Remix of Alle Risse heilen (Olson). 150 BPM, A minor."


TP_WAV = -1.3        # WAV ceiling: leaves room for the MP3 encoder's overshoot
TP_MAX = -1.0        # spec: no file (WAV or decoded MP3) above -1.0 dBTP


def loudness(x):
    sf.write("work/_tmp.wav", x.astype(np.float32), SR, subtype="FLOAT")
    return measure("work/_tmp.wav")


def measure(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    I = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1])
    lra = float(re.findall(r"LRA:\s+(-?[\d.]+) LU", r)[-1])
    tp = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1])
    return I, tp, lra


MONO_HZ = 120
SIDE_HP = butter(4, MONO_HZ, "high", fs=SR, output="sos")
DC_HP = butter(1, 8, "high", fs=SR, output="sos")


def mono_bass(x):
    """Below 120 Hz the master is mono (club systems sum the low end): the side signal is high-passed, zero-phase."""
    mid, side = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2
    side = sosfiltfilt(SIDE_HP, side)
    return np.stack([mid + side, mid - side], 1)


def softclip(x, drive=1.0):
    return np.tanh(x * drive) / np.tanh(drive)


def chain(x, pre_gain_db):
    y = mono_bass(x * db(pre_gain_db))
    y = pbproc(y, pb.Pedalboard([
        pb.HighpassFilter(24),
        pb.Compressor(threshold_db=-12, ratio=2.0, attack_ms=12, release_ms=140),
        pb.LowShelfFilter(cutoff_frequency_hz=60, gain_db=0.8),
        pb.PeakFilter(cutoff_frequency_hz=300, gain_db=-0.8, q=0.8),
        pb.PeakFilter(cutoff_frequency_hz=3000, gain_db=1.0, q=0.6),       # QC: fills a 2-4 kHz dip in the drops
        pb.HighShelfFilter(cutoff_frequency_hz=11000, gain_db=1.2),
    ]))
    y = softclip(y * db(2.0), 1.4) * db(-2.0)          # shave the kick peaks before the limiter
    y = pbproc(y, pb.Pedalboard([pb.Limiter(threshold_db=-1.5, release_ms=60)]))
    y = sosfiltfilt(DC_HP, y, axis=0)                  # the clipper leaves a little DC: take it out before the ceiling
    return tp_limit(y, TP_WAV)


def tp_limit(y, ceiling_db, win_ms=4.0, passes=3):
    """True-peak limiter: at 4x oversampling a smooth gain curve (min filter + box average over the same window, so
    it never exceeds the gain a sample needs) holds every inter-sample peak under the ceiling. A gain change makes
    no out-of-band harmonics, so - unlike a clipper - it does not overshoot again when band-limited back down."""
    w = int(win_ms / 1000 * 4 * SR) | 1
    for k in range(passes):
        up = soxr.resample(y, SR, 4 * SR, quality="VHQ")
        c = db(ceiling_db - 0.05 * (k + 1))
        need = np.minimum(1.0, c / np.maximum(np.abs(up).max(1), 1e-9))
        if need.min() >= 1.0:
            break
        g = minimum_filter1d(need, w, mode="nearest")
        g = np.convolve(np.pad(g, (w // 2, w // 2), mode="edge"), np.ones(w) / w, "valid")
        y = soxr.resample(up * g[:, None], 4 * SR, SR, quality="VHQ")[:len(y)]
    return y


def finish(y, last):
    y = y[:last].copy()
    n = len(y)
    y[:64] *= np.linspace(0, 1, 64)[:, None]
    tail = int(1.8 * SR)
    y[n - tail:] *= np.linspace(1, 0, tail)[:, None] ** 2
    return y


def write_mp3(y, path, title):
    """MP3 320 from its own 24-bit source: y may carry a little less gain than the WAV (encoder overshoot)."""
    sf.write("work/_mp3src.wav", y.astype(np.float32), SR, subtype="PCM_24")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", "work/_mp3src.wav", "-codec:a", "libmp3lame", "-b:a", "320k",
                    "-metadata", f"title={title}", "-metadata", "artist=Olson", "-metadata", "album_artist=Olson", "-metadata", "remixer=ZAEVEN",
                    "-metadata", "genre=Hardstyle", "-metadata", "bpm=150", "-metadata", "TKEY=Am",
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
    sf.write(f"out/stems/Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_Stem_{g.capitalize()}.wav", st.astype(np.float32), SR, subtype="PCM_24")

x = mix * norm
lo, hi = -6.0, 16.0
best = None
for _ in range(10):
    g = (lo + hi) / 2
    y = chain(x, g)
    I, tp, lra = loudness(y)
    print(f"  search: pre-gain {g:+6.2f} dB -> {I:6.2f} LUFS, TP {tp:5.2f}", flush=True)
    if best is None or abs(I - TARGET) < abs(best[1] - TARGET):
        best = (g, I, tp, y)
    if I < TARGET:
        lo = g
    else:
        hi = g
    if abs(I - TARGET) < 0.12:
        break
g, I, tp, y = best
trim = 0.0
if tp > TP_WAV:
    trim = TP_WAV - tp - 0.05
    y = y * db(trim)
report = {"target_lufs": TARGET, "pre_gain_db": g, "trim_db": trim}
versions = [("", "mix", TITLE), ("_Instrumental", "mix_inst", TITLE + " [Instrumental]"),
            ("_Instrumental_No_Chops", "mix_inst_nochops", TITLE + " [Instrumental, no vocal chops]")]
for suffix, src, title in versions:
    if src != "mix":
        y = chain(np.load(f"work/{src}.npy").astype(np.float64) * norm, g) * db(trim)
    y = finish(y, last)
    I, tp, lra = loudness(y)
    if tp > TP_WAV:                                     # never over the ceiling, whatever the version
        y *= db(TP_WAV - tp - 0.05)
    sf.write(BASE + suffix + ".wav", y.astype(np.float32), SR, subtype="PCM_24")
    I, tp, lra = measure(BASE + suffix + ".wav")
    g_mp3 = 0.0
    for _ in range(4):                                  # the decoded MP3 must stay under -1.0 dBTP too
        write_mp3(y * db(g_mp3), BASE + suffix, title)
        Im, tpm, _ = measure(BASE + suffix + ".mp3")
        if tpm <= TP_MAX - 0.05:
            break
        g_mp3 += TP_MAX - 0.1 - tpm
    report[suffix or "_Master"] = {"lufs": I, "true_peak_dbtp": tp, "lra": lra, "mp3_lufs": Im,
                                   "mp3_true_peak_dbtp": tpm, "mp3_gain_db": g_mp3, "seconds": len(y) / SR}
    print(f"{suffix or '_Master':24s} {I:6.2f} LUFS  TP {tp:5.2f} dBTP  LRA {lra:4.1f}  {len(y) / SR:6.1f} s"
          f"  | mp3 {Im:6.2f} LUFS TP {tpm:5.2f}")
print(f"pre-gain {g:+.2f} dB, trim {trim:+.2f} dB")
json.dump(report, open("out/master.json", "w"), indent=1)
