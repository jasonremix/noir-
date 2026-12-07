#!/usr/bin/env python3
"""Regen – Mix & Master.

Ablauf:
  1. Stimme/Instrumental sind vorher mit Demucs (htdemucs, --two-stems=vocals) getrennt.
  2. Stimme: Formanten 3 Halbtöne tiefer (Tonhöhe bleibt im Key), Oktav-Dopplung darunter,
     Brust-EQ, De-Esser, 2-stufige Kompression, leichte Sättigung, dunkler Plate-Hall.
  3. Instrumental: Bass/Sub-Shelf, Mulm raus, Luft oben, Platz für die Stimme (Mitten ducken,
     wenn die Stimme singt).
  4. Master: Glue-Kompressor, Limiter mit 4x Oversampling, Ziel ca. -10 LUFS / max. -1 dBTP.

Aufruf:  python3 mixmaster.py VOCALS.wav INSTRUMENTAL.wav IR.wav OUTDIR
"""
import subprocess, sys, os
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy.signal import butter, sosfiltfilt, fftconvolve

VOC, INST, IR, OUT = sys.argv[1:5]
os.makedirs(OUT, exist_ok=True)
SR = 44100
FORMANT_ST = 3.0          # wie viel tiefer/dunkler die Stimmfarbe wird
TARGET_LUFS = -10.0
CEIL = 0.85               # Limiter-Decke (linear, bei 4x Oversampling) ~ -1.4 dBFS

def ff(args):
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *args], check=True)

def db(x): return 10 ** (x / 20)

# ---------- 1. Stimme (trocken) ----------
down, up = 2 ** (-FORMANT_ST / 12), 2 ** (FORMANT_ST / 12)
vchain = (
    f"[0:a]highpass=f=75,"
    f"rubberband=pitch={down:.6f}:formant=shifted:pitchq=quality,"      # alles tiefer inkl. Formanten
    f"rubberband=pitch={up:.6f}:formant=preserved:pitchq=quality,"      # Tonhöhe zurück, Formanten bleiben tief
    f"asplit=2[vf][vo];"
    f"[vo]rubberband=pitch=0.5:formant=preserved:pitchq=quality,"       # Oktave tiefer, unterlegt
    f"lowpass=f=1800,highpass=f=55,volume=-13dB[oct];"
    f"[vf][oct]amix=inputs=2:normalize=0,"
    f"equalizer=f=140:t=q:w=0.9:g=3,"         # Brust / Wucht
    f"equalizer=f=420:t=q:w=1.2:g=-3,"        # Pappe / Mulm
    f"equalizer=f=3000:t=q:w=1.4:g=1.5,"      # Verständlichkeit
    f"highshelf=f=8500:g=-2,"                 # dunkler oben
    f"deesser=i=0.5:m=0.5:f=0.5,"
    f"acompressor=threshold=-24dB:ratio=4:attack=3:release=80:knee=4:makeup=6,"
    f"volume=3dB,asoftclip=type=tanh:oversample=4,volume=-3dB,"     # leichte Sättigung
    f"acompressor=threshold=-16dB:ratio=3:attack=10:release=150:knee=4:makeup=2"
)
ff(["-i", VOC, "-filter_complex", vchain, "-ar", str(SR), "-c:a", "pcm_f32le", f"{OUT}/_voc_dry.wav"])

# ---------- 2. Instrumental ----------
ichain = ("highpass=f=28,bass=g=3:f=70:w=0.7,equalizer=f=300:t=q:w=1:g=-2.5,"
          "equalizer=f=2800:t=q:w=1.2:g=-1.5,treble=g=1.5:f=11000:w=0.5")
ff(["-i", INST, "-af", ichain, "-ar", str(SR), "-c:a", "pcm_f32le", f"{OUT}/_inst.wav"])

# ---------- 3. Mix in Python ----------
v, _ = sf.read(f"{OUT}/_voc_dry.wav", dtype="float64")
i, _ = sf.read(f"{OUT}/_inst.wav", dtype="float64")
n = min(len(v), len(i)); v, i = v[:n], i[:n]
ir, _ = sf.read(IR, dtype="float64")

# dunkler Hall (Send)
wet = np.stack([fftconvolve(v.mean(1), ir[:, c])[:n] for c in range(2)], 1)
wet = sosfiltfilt(butter(2, 5000, "low", fs=SR, output="sos"), wet, axis=0)
rms = lambda x: np.sqrt(np.mean(x ** 2) + 1e-12)
wet *= rms(v) / rms(wet) * db(-14)

# Mitten des Instrumentals ducken, wenn die Stimme da ist (max. -2.5 dB)
env = np.convolve(np.abs(v.mean(1)), np.ones(2205) / 2205, "same")
env = env / (np.percentile(env, 95) + 1e-9)
g = db(-2.5 * np.clip(env, 0, 1))
g = np.convolve(g, np.ones(4410) / 4410, "same")[:, None]   # weich
lo = sosfiltfilt(butter(4, 800, "low", fs=SR, output="sos"), i, axis=0)
hi = sosfiltfilt(butter(4, 5000, "high", fs=SR, output="sos"), i, axis=0)
mid = i - lo - hi
i = lo + mid * g + hi

# Pegel: Stimme ca. 1.5 dB über dem Instrumental (Loudness)
meter = pyln.Meter(SR)
li, lv = meter.integrated_loudness(i), meter.integrated_loudness(v)
v_gain = db((li + 1.5) - lv)
mix = i + (v + wet) * v_gain
mix *= db(-6) / np.max(np.abs(mix))       # Headroom fürs Mastering
sf.write(f"{OUT}/Regen_Premaster.wav", mix.astype(np.float32), SR, subtype="FLOAT")
sf.write(f"{OUT}/Regen_Vocals_processed.wav", ((v + wet) * v_gain * db(-6) / np.max(np.abs(mix))).astype(np.float32), SR, subtype="FLOAT")

# ---------- 4. Master ----------
pre = ("acompressor=threshold=-20dB:ratio=2:attack=25:release=250:knee=6,"
       "equalizer=f=55:t=q:w=1:g=1.5,equalizer=f=250:t=q:w=1:g=-1,highshelf=f=12000:g=1")
def master(gain_db, out, fmt):
    af = (f"{pre},aresample=176400,volume={gain_db:.2f}dB,"
          f"alimiter=limit={CEIL}:attack=3:release=60:level=0,aresample=44100")
    ff(["-i", f"{OUT}/Regen_Premaster.wav", "-af", af, *fmt, out])

def lufs(path):
    x, _ = sf.read(path); return meter.integrated_loudness(x)

gain = 6.0
for _ in range(4):                          # Gain iterieren bis Ziel-Lautheit
    master(gain, f"{OUT}/_probe.wav", ["-c:a", "pcm_f32le"])
    L = lufs(f"{OUT}/_probe.wav"); print(f"gain {gain:+.2f} dB -> {L:.2f} LUFS")
    if abs(L - TARGET_LUFS) < 0.2: break
    gain += (TARGET_LUFS - L) * 0.9
master(gain, f"{OUT}/Regen_Master_24bit_44k.wav", ["-c:a", "pcm_s24le"])
ff(["-i", f"{OUT}/Regen_Master_24bit_44k.wav", "-c:a", "libmp3lame", "-b:a", "320k",
    "-metadata", "title=Regen", f"{OUT}/Regen_Master_320.mp3"])
for f in ("_voc_dry.wav", "_inst.wav", "_probe.wav"): os.remove(f"{OUT}/{f}")
print("fertig")
