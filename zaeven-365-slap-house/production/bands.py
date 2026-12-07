import sys, numpy as np
from scipy import signal as sps
z = np.load(sys.argv[1]); sr = 44100
bands = [(20,60),(60,120),(120,250),(250,500),(500,1000),(1000,2000),(2000,4000),(4000,8000),(8000,16000)]
tot = None
print('element    ' + ' '.join(f'{a:>6d}' for a,b in bands))
rows = {}
for k in z.files:
    x = z[k].astype(np.float64).mean(1)
    if np.max(np.abs(x)) < 1e-6: continue
    f, P = sps.welch(x, sr, nperseg=8192)
    v = np.array([P[(f>=a)&(f<b)].sum() for a,b in bands]); rows[k] = v
    tot = v if tot is None else tot + v
ref = 10*np.log10(tot.max())
for k, v in rows.items():
    print(f'{k:10s} ' + ' '.join(f'{10*np.log10(q+1e-20)-ref:6.1f}' for q in v))
print(f'{"SUM":10s} ' + ' '.join(f'{10*np.log10(q)-ref:6.1f}' for q in tot))
