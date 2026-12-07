#!/usr/bin/env python3
"""Regen – Mix & Master (v3: + Autotune, Säuberung).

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

v3: Stimme vorher gesäubert (De-Click gegen Schmatzen, Entrauschen, Gate zwischen den Phrasen),
Autotune (As-Dur, schnelle Korrektur) in einem Durchgang mit der Formant-Verschiebung,
Geisterstimme aus dem Instrumental gefiltert (Wiener-Maske).

Aufruf:  python3 mixmaster.py ORIGINAL.wav VOCALS.wav INSTRUMENTAL.wav IR.wav OUTDIR FORMANT_ST NAME PITCH.npz
"""
import subprocess, sys, os
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve, correlate, stft, istft, medfilt
from scipy.ndimage import binary_dilation

ORIG, VOC, INST, IR, OUT, FST, NAME, PITCH = sys.argv[1:9]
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

# ---------- 0. Säubern: Schmatzer/Klicks raus, entrauschen ----------
ff(["-i", VOC, "-af", "adeclick=window=40:threshold=2:burst=2,afftdn=nr=12:nf=-45:tn=1",
    "-c:a", "pcm_f32le", f"{TMP}/clean.wav"])

# ---------- 1. Autotune-Kurve aus CREPE-Tonhöhe (10-ms-Raster) ----------
P = np.load(PITCH); f0, per, frms = P["f0"], P["per"], P["rms"]
HOP = 441                                   # 10 ms bei 44.1 kHz
SCALE = np.array([8, 10, 0, 1, 3, 5, 7])    # As-Dur: As B C Des Es F G
RETUNE_MS = 12                              # Glättung (ohne Verzögerung); klein = härteres Autotune
PM_DELAY = 3841                             # Rubber Band setzt Pitch-Map-Werte 87 ms zu früh um (gemessen)
voiced = (per > 0.5) & (frms > np.percentile(frms, 95) - 30)
voiced = medfilt(voiced.astype(float), 5) > 0.5
midi = 69 + 12 * np.log2(np.maximum(f0, 1) / 440)
msm = medfilt(midi, 7)
cand = np.round(msm)[:, None] + np.arange(-2, 3)[None]
ok = np.isin(cand.astype(int) % 12, SCALE)
dist = np.where(ok, np.abs(cand - msm[:, None]), 99)
target = cand[np.arange(len(msm)), dist.argmin(1)]
# kurze Zielton-Sprünge (< 60 ms) glätten
for k in range(1, len(target) - 6):
    if target[k] != target[k-1] and voiced[k] and np.any(target[k:k+6] != target[k]):
        target[k] = target[k-1]
corr = np.where(voiced, np.clip(target - midi, -1.0, 1.0), 0.0)
from scipy.ndimage import gaussian_filter1d
taper = gaussian_filter1d(voiced.astype(float), 2)                  # weich ein-/ausblenden an Phrasengrenzen
sm = gaussian_filter1d(corr, RETUNE_MS / 10 / 2.355) * taper        # zero-phase, kein Hinterherhinken
with open(f"{TMP}/pitchmap.txt", "w") as fh:
    fh.write("0 0\n"); last = 0.0
    for k, c in enumerate(sm):
        if abs(c - last) > 0.003:
            fh.write(f"{k*HOP + PM_DELAY} {c:.4f}\n"); last = c
print(f"[{NAME}] Autotune: {voiced.mean()*100:.0f}% stimmhaft, mittlere Korrektur {np.mean(np.abs(corr[voiced]))*100:.0f} Cent")

# ---------- 1b. Formanten tiefer + Autotune (R3) mit Klick-Sync-Spur für exaktes Timing ----------
cl = read(f"{TMP}/clean.wav"); n = len(v0)
clk = np.zeros(n); cpos = np.arange(SR // 4, n - SR, SR // 2); clk[cpos] = 0.5
write(f"{TMP}/in3.wav", np.column_stack([cl[:n], clk]))
run(["rubberband", "-3", "-p", f"{-FST}", f"{TMP}/in3.wav", f"{TMP}/p1.wav"])
run(["rubberband", "-3", "-F", "-p", f"{FST}", "--pitchmap", f"{TMP}/pitchmap.txt",
     f"{TMP}/p1.wav", f"{TMP}/p2.wav"])
p2 = read(f"{TMP}/p2.wav")

# ---------- 2. Timing exakt über die Klicks ausrichten ----------
c3 = np.abs(p2[:, 2])
d = np.array([np.argmax(c3[p - 3000:p + 6000]) - 3000 for p in cpos if p + 6000 < len(c3)])
lag = int(np.median(d))
print(f"[{NAME}] Latenz laut Sync-Klicks: median {lag} Samples ({1000*lag/SR:.1f} ms), Streuung {d.min()}..{d.max()} -> ausgeglichen")
v = p2[:, :2]
v = v[lag:] if lag > 0 else np.vstack([np.zeros((-lag, 2)), v])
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

# Gate: zwischen den Phrasen alles weg (Schmatzen, Atmer-Reste, Übersprechen), -45 dB
op = voiced | (frms > np.percentile(frms, 95) - 28)
op = binary_dilation(op, structure=np.ones(3)) # Lücken < 30 ms schließen
op = binary_dilation(op, structure=np.ones(25), origin=-9)   # ~30 ms vorher auf, ~150 ms halten
gfr = np.where(op, 1.0, db(-45))
gs = np.repeat(gfr, HOP)[:n]; gs = np.pad(gs, (0, max(0, n - len(gs))), constant_values=gfr[-1])
ka, kr = np.exp(-1 / (0.005 * SR)), np.exp(-1 / (0.08 * SR))
from scipy.signal import lfilter
up = lfilter([1 - ka], [1, -ka], gs); dn = lfilter([1 - kr], [1, -kr], gs)
gate = np.where(up > dn, up, dn)            # schnell auf, langsam zu
vd = vd * gate[:, None]
print(f"[{NAME}] Gate offen: {op.mean()*100:.0f}% der Zeit")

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
# Geisterstimme aus dem Instrumental filtern (wo die Original-Stimme dominiert, Instrumental max. -12 dB)
for c in range(2):
    _, _, I = stft(read(INST)[:n, c].astype(np.float32), SR, nperseg=2048, noverlap=1536)
    _, _, V = stft(v0[:n, c].astype(np.float32), SR, nperseg=2048, noverlap=1536)
    M = np.maximum(0.25, np.abs(I)**2 / (np.abs(I)**2 + np.abs(V)**2 + 1e-12))
    del I
    _, _, Ip = stft(i[:, c].astype(np.float32), SR, nperseg=2048, noverlap=1536)
    i[:, c] = istft(Ip * M, SR, nperseg=2048, noverlap=1536)[1][:n]
    del Ip, V, M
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
