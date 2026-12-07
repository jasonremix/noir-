"""Objective QC of a render: per-bus levels, per-section loudness, spectral balance, peaks, phase."""
import sys, json, numpy as np, soundfile as sf, pyloudnorm as pyln
from scipy import signal as sps
sys.path.insert(0, 'production')
import dsp as D
pre = sys.argv[1] if len(sys.argv) > 1 else 'build/full'
m, sr = sf.read(pre + '_master.wav')
ev = json.load(open(pre + '_events.json'))
meter = pyln.Meter(sr)
bands = [(20, 60), (60, 120), (120, 250), (250, 500), (500, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 16000)]
def bandlev(x):
    f, P = sps.welch(x.mean(1), sr, nperseg=8192)
    return [10*np.log10(P[(f>=a)&(f<b)].sum()+1e-20) for a,b in bands]
print('integrated LUFS %.2f  TP %.2f dBTP  peak %.2f dBFS' % (meter.integrated_loudness(m), D.true_peak_db(m), D.to_db(np.max(np.abs(m)))))
print('section            LUFS   corr   ' + ' '.join(f'{a:>5d}' for a,b in bands))
for name, a, b in ev['sections']:
    seg = m[int(a*sr):int(b*sr)]
    L = meter.integrated_loudness(seg)
    c = np.corrcoef(seg[:,0], seg[:,1])[0,1]
    bl = bandlev(seg); ref = max(bl)
    print(f'{name:18s} {L:6.2f}  {c:5.2f}  ' + ' '.join(f'{v-ref:5.1f}' for v in bl))
# buses
import os
if os.path.exists('build/bus_vocals.wav'):
    print('\nbus RMS/peak in Drop 1 and Main Drop II (dBFS, pre-master):')
    for bn in ['drums','bass','music','fx','vocals']:
        x,_ = sf.read(f'build/bus_{bn}.wav')
        for name,a,b in ev['sections']:
            if name in ('Drop 1','Main Drop II','Emotional Break'):
                s = x[int(a*sr):int(b*sr)]
                print(f'  {bn:7s} {name:15s} rms {D.to_db(np.sqrt(np.mean(s**2))):6.1f}  peak {D.to_db(np.max(np.abs(s))):6.1f}')
