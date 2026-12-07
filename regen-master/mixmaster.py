#!/usr/bin/env python3
"""Regen – Mix & Master (v2).

v2 behebt die Fehler aus v1: Stimme kam 36 ms zu spät (Pitch-Latenz), Sättigung wurde mit
+6 dBFS übersteuert, künstliche Oktav-Dopplung, schwache ffmpeg-Pitch-Engine.

Ablauf:
  1. Stimme/Instrumental vorher mit Demucs getrennt (htdemucs, --two-stems=vocals).
  2. Stimme: Formanten tiefer mit Rubber Band R3 (Tonhöhe bleibt im Key), danach per
     Kreuzkorrelation sample-genau auf das Original ausgerichtet. EQ (Brust, weniger Pappe),
     De-Esser, Kompressor, dezente Sättigung bei sicherem Pegel, zweiter Kompressor, dunkler Hall.
  3. Instrumental: dezenter EQ, Mitten weichen der Stimme leicht aus. Balance Stimme/Beat wie im
     Original (+1 dB für die Stimme).
  4. Master: sanfter Glue-Kompressor, Limiter mit 4x Oversampling, -11 LUFS / max. -1.2 dBTP.

Aufruf:  python3 mixmaster.py ORIGINAL.wav VOCALS.wav INSTRUMENTAL.wav IR.wav OUTDIR FORMANT_ST NAME
"""
import subprocess, sys, os
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve, correlate

ORIG, VOC, INST, IR, OUT, FST, NAME = sys.argv[1:8]
FST = float(FST)
os.makedirs(OUT, exist_ok=True)
SR, TARGET_LUFS, CEIL = 44100, -11.0, 0.86
TMP = f"{OUT}/_tmp_{NAME}"; os.makedirs(TMP, exist_ok=True)
meter = pyln.Meter(SR)
db = lambda x: 10 ** (x / 20)
peak_norm = lambda x, d: x * db(d) / np.max(np.abs(x))

def run(cmd): subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
def ff(args): run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args])
def read(p): return sf.read(p, dtype="float64")[0]
def write(p, x): sf.write(p, x.astype(np.float32), SR, subtype="FLOAT")

v0 = read(VOC)

# ---------- 1. Formanten tiefer (R3, zwei Durchgänge: runter mit Formanten, hoch ohne) ----------
if FST > 0:
    run(["rubberband", "-3", "--centre-focus", "-p", f"{-FST}", VOC, f"{TMP}/p1.wav"])
    run(["rubberband", "-3", "--centre-focus", "-F", "-p", f"{FST}", f"{TMP}/p1.wav", f"{TMP}/p2.wav"])
    v = read(f"{TMP}/p2.wav")
else:
    v = v0.copy()

# ---------- 2. sample-genau ausrichten ----------
sos = butter(2, [150, 3000], "band", fs=SR, output="sos")
lags = []
for t in range(30, int(len(v0) / SR) - 40, 30):
    a = sosfilt(sos, v0[t*SR:(t+10)*SR].mean(1)); b = sosfilt(sos, v[t*SR:(t+10)*SR].mean(1))
    if np.sqrt(np.mean(a**2)) < 1e-3: continue
    c = correlate(b, a, "full", method="fft"); lags.append(np.argmax(c) - (len(a) - 1))
lag = int(np.median(lags))
print(f"[{NAME}] Versatz gemessen: {lag} Samples ({1000*lag/SR:.1f} ms) -> ausgeglichen")
v = v[lag:] if lag > 0 else np.vstack([np.zeros((-lag, 2)), v])
n = len(v0)
v = np.vstack([v, np.zeros((max(0, n - len(v)), 2))])[:n]

# ---------- 3. Stimmkette ----------
write(f"{TMP}/v_in.wav", peak_norm(v, -6))
ff(["-i", f"{TMP}/v_in.wav", "-af",
    "highpass=f=80,"
    "equalizer=f=150:t=q:w=0.9:g=2.5,"       # Brust / Wucht
    "equalizer=f=400:t=q:w=1.2:g=-2.5,"      # Pappe
    "equalizer=f=3000:t=q:w=1.4:g=1,"        # Verständlichkeit
    "highshelf=f=9000:g=-1.5,"               # etwas dunkler
    "deesser=i=0.4:m=0.5:f=0.5,"
    "acompressor=threshold=-22dB:ratio=3.5:attack=5:release=90:knee=6:makeup=1",
    "-c:a", "pcm_f32le", f"{TMP}/v_a.wav"])
write(f"{TMP}/v_a2.wav", peak_norm(read(f"{TMP}/v_a.wav"), -3))       # sicherer Pegel vor Sättigung
ff(["-i", f"{TMP}/v_a2.wav", "-af",
    "asoftclip=type=tanh:oversample=8,"      # dezente Obertöne, Spitzen ~1 dB weicher
    "acompressor=threshold=-14dB:ratio=2:attack=15:release=160:knee=6",
    "-c:a", "pcm_f32le", f"{TMP}/v_b.wav"])
vd = read(f"{TMP}/v_b.wav")[:n]

ir = read(IR)
wet = np.stack([fftconvolve(vd.mean(1), ir[:, c])[:n] for c in range(2)], 1)
wet = sosfiltfilt(butter(2, [250, 5000], "band", fs=SR, output="sos"), wet, axis=0)
rms = lambda x: np.sqrt(np.mean(x ** 2) + 1e-12)
wet *= rms(vd) / rms(wet) * db(-17)
voc = vd + wet

# ---------- 4. Instrumental ----------
ff(["-i", INST, "-af",
    "highpass=f=25,bass=g=2:f=80:w=0.7,equalizer=f=300:t=q:w=1:g=-2,"
    "equalizer=f=3000:t=q:w=1.2:g=-1,treble=g=1.5:f=12000:w=0.5",
    "-c:a", "pcm_f32le", f"{TMP}/i.wav"])
i = read(f"{TMP}/i.wav")[:n]
env = np.convolve(np.abs(vd.mean(1)), np.ones(2205) / 2205, "same")
env /= np.percentile(env, 95) + 1e-9
g = np.convolve(db(-1.5 * np.clip(env, 0, 1)), np.ones(4410) / 4410, "same")[:, None]
lo = sosfiltfilt(butter(4, 800, "low", fs=SR, output="sos"), i, axis=0)
hi = sosfiltfilt(butter(4, 5000, "high", fs=SR, output="sos"), i, axis=0)
i = lo + (i - lo - hi) * g + hi

# ---------- 5. Balance wie im Original, Stimme +1 dB ----------
d0 = meter.integrated_loudness(v0) - meter.integrated_loudness(read(INST)[:n])
voc *= db(meter.integrated_loudness(i) + d0 + 1.0 - meter.integrated_loudness(vd))
mix = peak_norm(i + voc, -6)
write(f"{OUT}/Regen_{NAME}_Premaster.wav", mix)

# ---------- 6. Master ----------
pre = ("acompressor=threshold=-18dB:ratio=1.5:attack=30:release=300:knee=8,"
       "equalizer=f=250:t=q:w=1:g=-0.8,highshelf=f=12000:g=0.8")
def master(gain_db, out, fmt):
    ff(["-i", f"{OUT}/Regen_{NAME}_Premaster.wav", "-af",
        f"{pre},aresample=176400,volume={gain_db:.2f}dB,"
        f"alimiter=limit={CEIL}:attack=5:release=80:level=0,aresample=44100", *fmt, out])
gain = 8.0
for _ in range(5):
    master(gain, f"{TMP}/probe.wav", ["-c:a", "pcm_f32le"])
    L = meter.integrated_loudness(read(f"{TMP}/probe.wav"))
    if abs(L - TARGET_LUFS) < 0.15: break
    gain += (TARGET_LUFS - L) * 0.9
print(f"[{NAME}] Master-Gain {gain:+.2f} dB -> {L:.2f} LUFS")
wav = f"{OUT}/Regen_{NAME}_Master_24bit.wav"
master(gain, wav, ["-c:a", "pcm_s24le"])
ff(["-i", wav, "-c:a", "libmp3lame", "-b:a", "320k", "-metadata", "title=Regen", f"{OUT}/Regen_{NAME}_Master_320.mp3"])
write(f"{OUT}/Regen_{NAME}_Vocals.wav", voc * db(-6) / np.max(np.abs(i + voc)))
for f in os.listdir(TMP): os.remove(f"{TMP}/{f}")
os.rmdir(TMP)
print(f"[{NAME}] fertig")
