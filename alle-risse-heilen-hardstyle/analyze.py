"""Harmony + form of the original on its rigid 116-BPM grid (work/beats.npy).
chroma of other+bass per beat -> best chord per half bar, vocal activity per beat, vocal pitch (pyin) per 8th.
Writes work/analysis.json and prints a bar table (4 beats per bar, bar 0 = first downbeat guess DB0)."""
import json, sys
import numpy as np, librosa, soundfile as sf

SR = 44100
B = np.load("work/beats.npy")
st = {n: sf.read(f"work/stem_{n}.wav")[0].mean(1) for n in ["drums", "other", "bass", "vocals"]}
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
hop = 512
harm = st["other"] + 1.5 * st["bass"]
C = librosa.feature.chroma_cqt(y=harm, sr=SR, hop_length=hop, bins_per_octave=36)
Cb = librosa.feature.chroma_cqt(y=st["bass"], sr=SR, hop_length=hop, bins_per_octave=36)
fr = SR / hop


def beat_mean(M, a, b):
    i, j = int(a * fr), max(int(a * fr) + 1, int(b * fr))
    return M[:, i:j].mean(1)


TEMPL = {}
for r in range(12):
    for q, iv in {"": (0, 4, 7), "m": (0, 3, 7)}.items():
        v = np.zeros(12)
        for k, w in zip(iv, (1.0, 0.8, 0.8)):
            v[(r + k) % 12] = w
        TEMPL[NAMES[r] + q] = v


def best_chord(c, cb):
    c = c / (np.linalg.norm(c) + 1e-9)
    sc = {k: float(c @ (v / np.linalg.norm(v))) + 0.25 * float(cb[NAMES.index(k.rstrip("m"))] / (cb.max() + 1e-9)) for k, v in TEMPL.items()}
    k = max(sc, key=sc.get)
    return k, sc[k]


# vocal activity per beat (rms dB)
v = st["vocals"]
vact = [20 * np.log10(np.sqrt(np.mean(v[int(B[i] * SR):int(B[i + 1] * SR)] ** 2)) + 1e-9) for i in range(len(B) - 1)]
# drums/other energy per beat
eng = {n: [20 * np.log10(np.sqrt(np.mean(st[n][int(B[i] * SR):int(B[i + 1] * SR)] ** 2)) + 1e-9) for i in range(len(B) - 1)]
       for n in ["drums", "other", "bass"]}
# downbeat guess: bass onsets / chord changes are strongest on beat 1 -> phase with max bass energy
bass_on = librosa.onset.onset_strength(y=st["bass"] + st["drums"], sr=SR, hop_length=hop)
ph_score = []
for ph in range(4):
    idx = (B[ph::4] * fr).astype(int)
    ph_score.append(bass_on[idx[idx < len(bass_on)]].mean())
DB0 = int(np.argmax(ph_score)) if len(sys.argv) < 2 else int(sys.argv[1])
print("downbeat phase scores", np.round(ph_score, 2), "-> DB0", DB0)
# vocal pitch (pyin) on 22.05k
v22 = librosa.resample(v, orig_sr=SR, target_sr=22050)
f0, vf, vp = librosa.pyin(v22, fmin=80, fmax=700, sr=22050, hop_length=256, frame_length=2048)
tf = librosa.times_like(f0, sr=22050, hop_length=256)
midi = librosa.hz_to_midi(f0)
rows = []
nbar = (len(B) - 1 - DB0) // 4
for k in range(-1 if DB0 > 0 else 0, nbar):
    halves = []
    for h in (0, 2):
        i = DB0 + 4 * k + h
        if i < 0 or i + 2 >= len(B):
            continue
        ch, s = best_chord(beat_mean(C, B[i], B[i + 2]), beat_mean(Cb, B[i], B[i + 2]))
        halves.append((ch, round(s, 2)))
    i0 = DB0 + 4 * k
    if i0 < 0:
        continue
    va = np.mean(vact[i0:i0 + 4]) if i0 + 4 <= len(vact) else -99
    # sung notes per 8th
    notes = []
    for e in range(8):
        t0 = B[i0] + e * (B[min(i0 + 4, len(B) - 1)] - B[i0]) / 8
        t1 = t0 + (B[min(i0 + 4, len(B) - 1)] - B[i0]) / 8
        mm = midi[(tf >= t0) & (tf < t1)]
        mm = mm[~np.isnan(mm)]
        notes.append(int(round(np.median(mm))) if len(mm) > 3 else None)
    rows.append(dict(bar=k, t=round(float(B[i0]), 3), chords=halves, vox_db=round(float(va), 1),
                     drums=round(float(np.mean(eng["drums"][i0:i0 + 4])), 1), other=round(float(np.mean(eng["other"][i0:i0 + 4])), 1),
                     notes=notes))
    nm = " ".join(f"{NAMES[n % 12]}{n // 12 - 1}" if n else "--" for n in notes)
    print(f"bar {k:3d} {B[i0]:7.2f}s  {' | '.join(f'{c}({s})' for c, s in halves):24s} vox {va:6.1f}  dr {rows[-1]['drums']:6.1f}  oth {rows[-1]['other']:6.1f}  {nm}")
json.dump(dict(db0=DB0, rows=rows), open("work/analysis.json", "w"), indent=1)
