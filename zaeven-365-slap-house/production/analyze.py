import numpy as np, librosa, sys
y, sr = librosa.load('audio/src/original.wav', sr=22050, mono=True)
print('dur', len(y)/sr)
tempo, beats = librosa.beat.beat_track(y=y, sr=sr, units='time')
print('tempo', tempo)
print('first beats', np.round(beats[:12],3))
ibi = np.diff(beats); print('median ibi', np.median(ibi), 60/np.median(ibi))
# key via Krumhansl
chroma = librosa.feature.chroma_cqt(y=librosa.effects.harmonic(y), sr=sr)
c = chroma.mean(axis=1)
maj = np.array([6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88])
mnr = np.array([6.33,2.68,3.52,5.38,2.60,3.53,2.54,4.75,3.98,2.69,3.34,3.17])
names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B']
res=[]
for i in range(12):
    res.append((np.corrcoef(np.roll(maj,i),c)[0,1], names[i]+' major'))
    res.append((np.corrcoef(np.roll(mnr,i),c)[0,1], names[i]+' minor'))
for r in sorted(res, reverse=True)[:5]: print(r)
print('chroma', dict(zip(names, np.round(c/c.max(),2))))
# energy per 2s
rms = librosa.feature.rms(y=y, frame_length=2048, hop_length=512)[0]
t = librosa.times_like(rms, sr=sr, hop_length=512)
for s in range(0, int(len(y)/sr), 4):
    m = (t>=s)&(t<s+4)
    print(f'{s:4d}s rms {20*np.log10(rms[m].mean()+1e-9):6.1f} dB')
