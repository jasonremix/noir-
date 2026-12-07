"""Cut the TikTok excerpt (Build-up 1 + Drop 1 + final downbeat) and export visual sync data."""
import json, sys, numpy as np, soundfile as sf
from scipy import signal as sps
sys.path.insert(0, 'production'); import dsp as D
FILM = '../zaeven-365-tiktok'
BPM = 126.0; BEAT = 60 / BPM; BAR = 4 * BEAT
T0 = 16 * BAR; DUR = 24.8; FPS = 60
x, sr = sf.read('build/preview_master.wav')
seg = x[int(T0 * sr): int((T0 + DUR) * sr)].copy()
seg = D.fade(seg, 0.004, 1.1)
sf.write(f'{FILM}/audio/music.wav', seg.astype(np.float32), sr, subtype='FLOAT')
ev = json.load(open('build/preview_events.json'))
rel = lambda t: round(t - T0, 4)
inwin = lambda t: -0.5 <= t - T0 <= DUR
out = {k: [rel(t) for t in ev[k] if inwin(t)] for k in ('kick', 'clap', 'hat', 'openhat', 'snare', 'perc', 'crash', 'impact')}
out['bass'] = [[rel(b[0]), b[1], b[2], b[3]] for b in ev['bass'] if inwin(b[0])]
out['riser'] = [[rel(a), rel(b)] for a, b in ev['riser'] if inwin(a)]
out['vocal'] = [[rel(b['remix'][0]), rel(b['remix'][1])] for b in ev['vocal_blocks'] if inwin(b['remix'][0])]
out['ending'] = rel(ev['ending'])
out['drop'] = rel(20 * BAR)
# per-frame features from the buses of the full render (same arrangement up to bar 28)
nf = int(DUR * FPS)
def env(path, lo=None, hi=None, att=0.004, rel_=0.09):
    b, _ = sf.read(path); b = b[int(T0 * sr): int((T0 + DUR) * sr)].mean(1)
    if lo: b = D.filt(b, 'hp', lo, 0.7, order=2)
    if hi: b = D.filt(b, 'lp', hi, 0.7, order=2)
    e = D._env_follow(np.abs(b), att, rel_, sr)
    fr = e[(np.arange(nf) / FPS * sr).astype(int).clip(0, len(e) - 1)]
    return fr / (np.percentile(fr, 99.5) + 1e-9)
feat = {
    'bass': env('build/bus_bass.wav', 70, 900, 0.003, 0.07),
    'sub': env('build/bus_bass.wav', None, 90, 0.004, 0.12),
    'vocal': env('build/bus_vocals.wav', 200, 6000, 0.01, 0.15),
    'high': env('build/bus_drums.wav', 6000, None, 0.002, 0.06),
    'music': env('build/bus_music.wav', 200, None, 0.02, 0.2),
}
# the ending (after bar 28) only exists in the preview render: use the master for it
m = seg.mean(1)
em = D._env_follow(np.abs(m), 0.005, 0.15, sr); em = em[(np.arange(nf) / FPS * sr).astype(int).clip(0, len(em) - 1)]
feat['master'] = em / (np.percentile(em, 99.5) + 1e-9)
cut = int((out['ending']) * FPS)
for k in ('bass', 'sub', 'vocal', 'high', 'music'):
    feat[k][cut:] = feat['master'][cut:] * (0.6 if k in ('bass', 'sub') else 0.2)
# 40-band log spectrum per frame of the excerpt (the frequency wave)
f, t, Z = sps.stft(m, sr, nperseg=4096, noverlap=4096 - int(sr / FPS))
mag = np.abs(Z)
edges = np.geomspace(35, 14000, 41)
spec = np.zeros((nf, 40))
for i in range(40):
    sel = (f >= edges[i]) & (f < edges[i + 1])
    col = mag[sel].mean(0) if sel.any() else np.zeros(mag.shape[1])
    v = 20 * np.log10(col + 1e-9)
    idx = (np.arange(nf) * (len(t) - 1) / max(1, nf - 1)).astype(int)
    spec[:, i] = v[idx]
spec = spec - np.percentile(spec, 99, axis=0, keepdims=True)
spec = np.clip((spec + 42) / 42, 0, 1)
out['fps'] = FPS
out['feat'] = {k: [round(float(v), 3) for v in a] for k, a in feat.items()}
out['spec'] = [[int(round(v * 99)) for v in row] for row in spec]
json.dump(out, open(f'{FILM}/data.json', 'w'), separators=(',', ':'))
beats = [round(i * BEAT, 5) for i in range(int(DUR / BEAT) + 1)]
json.dump({'bpm': BPM, 'period': round(BEAT, 6), 'offset': 0.0, 'beats': beats,
           'sections': [['Build-up', 0, 16], ['Drop', 16, 48], ['Ending', 48, 52.1]]}, open(f'{FILM}/beats.json', 'w'), indent=1)
print('excerpt', DUR, 's  kicks', len(out['kick']), ' bass notes', len(out['bass']), ' snare', len(out['snare']))
