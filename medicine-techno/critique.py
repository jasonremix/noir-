"""Objective mix check: per-section loudness and per-stem levels (dB re full mix), band balance."""
import sys, glob, os
import numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy import signal
SR = 44100; BAR = 1.92
SECTIONS = [("intro", 0, 16), ("kick-in", 16, 32), ("verse", 32, 64), ("peak", 64, 72), ("breakdown A", 72, 88),
            ("breakdown B", 88, 104), ("drop 1", 104, 136), ("break 2", 136, 152), ("drop 2", 152, 176), ("outro", 176, 200)]
mixf, stemdir = sys.argv[1], sys.argv[2]
x, _ = sf.read(mixf)
meter = pyln.Meter(SR)
stems = {os.path.basename(p)[:-4]: sf.read(p)[0] for p in sorted(glob.glob(stemdir + "/*.wav"))}
total = sum(stems.values())
def rms_db(a): return 10 * np.log10((a ** 2).mean() + 1e-12)
print(f"{'section':12s} {'LUFS':>6s} " + " ".join(f"{k[:7]:>7s}" for k in stems))
for name, a, b in SECTIONS:
    s0, s1 = int(a * BAR * SR), int(b * BAR * SR)
    L = meter.integrated_loudness(x[s0:s1])
    def lu(v):
        if np.abs(v).max() < 1e-5: return -99.0
        return meter.integrated_loudness(v)
    print(f"{name:12s} {L:6.1f} " + " ".join(f"{max(lu(v[s0:s1]) - L, -99):7.1f}" for v in stems.values()))
# vocal presence: vocal vs everything else in 1-4 kHz during vocal-active bars
sos = signal.butter(4, [1000, 4000], btype="band", fs=SR, output="sos")
v = signal.sosfilt(sos, stems["vocal"].mean(axis=1)); o = signal.sosfilt(sos, (total - stems["vocal"] - stems["vocal_fx"]).mean(axis=1))
print("\nvocal vs rest in 1-4 kHz (dB), only where vocal is active:")
for name, a, b in SECTIONS:
    s0, s1 = int(a * BAR * SR), int(b * BAR * SR)
    vv, oo = v[s0:s1], o[s0:s1]
    fr = 4410
    ev = np.array([rms_db(vv[i:i + fr]) for i in range(0, len(vv) - fr, fr)])
    eo = np.array([rms_db(oo[i:i + fr]) for i in range(0, len(oo) - fr, fr)])
    act = ev > ev.max() - 25 if len(ev) else []
    if len(ev) and act.sum() > 5:
        print(f"  {name:12s} {np.median(ev[act] - eo[act]):6.1f} dB  (active {act.mean()*100:3.0f}%)")
# spectral balance of the full mix during drops (octave bands, dB re 1 kHz band)
print("\noctave balance in drop 1 (dB re 1k):")
s0, s1 = int(104 * BAR * SR), int(136 * BAR * SR)
m = x[s0:s1].mean(axis=1)
f, P = signal.welch(m, SR, nperseg=16384)
bands = [31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
vals = {}
for c in bands:
    sel = (f >= c / np.sqrt(2)) & (f < c * np.sqrt(2))
    vals[c] = 10 * np.log10(P[sel].sum() + 1e-20)
print("  " + "  ".join(f"{c}:{vals[c] - vals[1000]:+.1f}" for c in bands))
