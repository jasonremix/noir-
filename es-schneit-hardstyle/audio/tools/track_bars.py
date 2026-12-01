# /// script
# requires-python = ">=3.10"
# dependencies = ["librosa>=0.10", "numpy", "scipy", "soundfile"]
# ///
"""Beat grid of the hand-played original from its stems -> audio/orig_bars.json (beats, downbeats,
per-bar chords and vocal/drum levels). Needs the motion-reel skill's dsp.py:

    SK=<motion-reel skill> uv run audio/tools/track_bars.py audio/stems audio/orig_bars.json
"""
import sys, os, json, numpy as np, librosa
sys.path.insert(0, os.environ["SK"] + "/scripts")
import dsp
S = sys.argv[1]  # stems dir
sr = 22050
ld = lambda n: librosa.load(f"{S}/{n}.wav", sr=sr, mono=True)[0]
dr, ba, ot, vo = ld("drums"), ld("bass"), ld("other"), ld("vocals")
mix = dr + ba + ot + vo
hop = 128
env = librosa.onset.onset_strength(y=dr + 0.5 * ba, sr=sr, hop_length=hop, aggregate=np.median)
_, bt = librosa.beat.beat_track(onset_envelope=env, sr=sr, hop_length=hop, start_bpm=120, tightness=300, units="time")
on = librosa.onset.onset_detect(onset_envelope=env, sr=sr, hop_length=hop, backtrack=True, units="time")
sn = np.array([on[np.argmin(abs(on - b))] if np.min(abs(on - b)) < 0.035 else b for b in bt])
print("n beats", len(sn), "first", sn[:6].round(3))
d = np.diff(sn); print("ibi min/med/max", d.min().round(3), np.median(d).round(4), d.max().round(3))
bad = np.where((d < 0.45) | (d > 0.55))[0]; print("odd ibis at", [(round(sn[i],2), round(d[i],3)) for i in bad][:30])
ph, info = dsp.downbeat_phase(mix, sr, sn); print("downbeat phase", ph, info)
# bars
db = sn[ph::4]
chroma = librosa.feature.chroma_cqt(y=ba * 1.5 + ot, sr=sr, hop_length=512); ct = librosa.times_like(chroma, sr=sr, hop_length=512)
cb = librosa.feature.chroma_cqt(y=ba, sr=sr, hop_length=512, fmin=librosa.note_to_hz("C1"), n_octaves=4)
names = "C C# D D# E F F# G G# A A# B".split()
tmpl = []
for r in range(12):
    for q, iv in (("", (0, 4, 7)), ("m", (0, 3, 7))):
        v = np.zeros(12); v[[(r + i) % 12 for i in iv]] = [1, .8, .8]; tmpl.append((names[r] + q, v / np.linalg.norm(v)))
vr = librosa.feature.rms(y=vo, hop_length=512)[0]; dr_r = librosa.feature.rms(y=dr, hop_length=512)[0]
bars = []
for i in range(len(db) - 1):
    a, b = db[i], db[i + 1]
    res = []
    for h in (0, 1):  # half bars
        s, e = a + (b - a) * h / 2, a + (b - a) * (h + 1) / 2
        m = (ct >= s) & (ct < e)
        c = chroma[:, m].mean(1); c /= np.linalg.norm(c) + 1e-9
        bc = cb[:, m].mean(1)
        best = max(tmpl, key=lambda tv: tv[1] @ c)
        res.append(f"{best[0]}/{names[int(np.argmax(bc))]}")
    m = (ct >= a) & (ct < b)
    bars.append({"bar": i, "t": round(float(a), 3), "len": round(float(b - a), 3), "chords": res,
                 "voc_db": round(float(20 * np.log10(vr[m].mean() + 1e-9)), 1), "drum_db": round(float(20 * np.log10(dr_r[m].mean() + 1e-9)), 1)})
    print(f"bar {i:3d} t={a:7.2f} len={b-a:.3f} {res[0]:>9s} {res[1]:>9s} voc {bars[-1]['voc_db']:6.1f} drums {bars[-1]['drum_db']:6.1f}")
json.dump({"beats": sn.round(4).tolist(), "phase": ph, "downbeats": db.round(4).tolist(), "bars": bars}, open(sys.argv[2], "w"), indent=1)
