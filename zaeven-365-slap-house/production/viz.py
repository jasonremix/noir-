import sys, json, numpy as np, soundfile as sf
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from scipy import signal as sps
pre = sys.argv[1]; out = sys.argv[2]
t0 = float(sys.argv[3]) if len(sys.argv) > 3 else 0; t1 = float(sys.argv[4]) if len(sys.argv) > 4 else None
x, sr = sf.read(pre + '_master.wav'); ev = json.load(open(pre + '_events.json'))
a = int(t0*sr); b = int(t1*sr) if t1 else len(x); x = x[a:b]
m = x.mean(1)
fig, ax = plt.subplots(3, 1, figsize=(16, 9), sharex=True, gridspec_kw={'height_ratios': [1, 2.4, 0.8]})
t = np.arange(len(m))/sr + t0
ax[0].plot(t[::20], x[::20, 0], lw=0.3, color='#7b3fe4'); ax[0].set_ylim(-1, 1); ax[0].set_ylabel('wave L')
f, tt, S = sps.spectrogram(m, sr, nperseg=4096, noverlap=3072)
ax[1].pcolormesh(tt + t0, f, 10*np.log10(S+1e-12), vmin=-120, vmax=-30, shading='auto', cmap='magma')
ax[1].set_yscale('symlog', linthresh=200); ax[1].set_ylim(30, 18000); ax[1].set_ylabel('Hz')
hop = int(0.4*sr); import pyloudnorm as pyln; mt = pyln.Meter(sr, block_size=0.4)
st = []; ts = []
for s in range(0, len(x)-int(3*sr), hop):
    try: st.append(pyln.Meter(sr, block_size=3.0).integrated_loudness(x[s:s+int(3*sr)])); ts.append(s/sr+1.5+t0)
    except Exception: pass
ax[2].plot(ts, st, color='k'); ax[2].set_ylabel('LUFS-S'); ax[2].set_ylim(-30, -4); ax[2].grid(alpha=0.3)
for name, s0, s1 in ev['sections']:
    for k in range(3): ax[k].axvline(s0, color='c', lw=0.8, alpha=0.7)
    if t0 <= s0 < (t1 or 1e9): ax[0].text(s0 + 0.3, 0.8, name, fontsize=8)
plt.tight_layout(); plt.savefig(out, dpi=80)
