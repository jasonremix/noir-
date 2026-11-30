"""Analyse the separated stems: tempo grid, chords per beat, vocal phrases, vocal pitch.
Writes analysis/analysis.json."""
import json
import sys
import numpy as np
import librosa

names = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']


def chord_templates():
    T, L = [], []
    for r in range(12):
        for q, iv in [("", (0, 4, 7)), ("m", (0, 3, 7))]:
            v = np.zeros(12)
            for i in iv:
                v[(r + i) % 12] = 1
            v[r] += 0.3
            T.append(v / np.linalg.norm(v)); L.append(names[r] + q)
    return np.array(T), L


def main(inst_path, voc_path):
    sr = 22050
    yi, _ = librosa.load(inst_path, sr=sr, mono=True)
    yv, _ = librosa.load(voc_path, sr=sr, mono=True)
    hop = 256
    oenv = librosa.onset.onset_strength(y=yi, sr=sr, hop_length=hop)
    res = {}
    for start_bpm in (68, 125, 136):
        tempo, beats = librosa.beat.beat_track(onset_envelope=oenv, sr=sr, hop_length=hop, start_bpm=start_bpm, units="time")
        bt = np.asarray(beats)
        ibi = np.diff(bt)
        res[start_bpm] = (float(np.atleast_1d(tempo)[0]), bt)
        print(f"start {start_bpm}: tempo {float(np.atleast_1d(tempo)[0]):.2f}  beats {len(bt)}  ibi med {np.median(ibi):.4f}  ibi std {ibi.std()*1000:.1f}ms")
    # onsets of the instrumental (guitar notes)
    on = librosa.onset.onset_detect(onset_envelope=oenv, sr=sr, hop_length=hop, units="time", backtrack=False)
    print("first 40 onsets:", np.round(on[:40], 3).tolist())
    # inter-onset histogram
    ioi = np.diff(on)
    h, e = np.histogram(ioi, bins=np.arange(0.05, 1.5, 0.01))
    top = np.argsort(h)[::-1][:10]
    print("IOI peaks:", [(round(e[i] + 0.005, 3), int(h[i])) for i in top])

    # chroma on instrumental, beat-synchronous with the 125-ish grid
    chroma = librosa.feature.chroma_cqt(y=yi, sr=sr, hop_length=hop)
    T, L = chord_templates()
    times = librosa.frames_to_time(np.arange(chroma.shape[1]), sr=sr, hop_length=hop)
    # 2-second windows chord labels
    seg = []
    for s in np.arange(0, times[-1], 1.0):
        m = (times >= s) & (times < s + 1.0)
        c = chroma[:, m].mean(axis=1)
        if c.sum() < 1e-3:
            seg.append("-"); continue
        c = c / (np.linalg.norm(c) + 1e-9)
        seg.append(L[int(np.argmax(T @ c))])
    print("chords per 1s:")
    for i in range(0, len(seg), 16):
        print(f"{i:4d}s  " + " ".join(f"{x:4s}" for x in seg[i:i + 16]))

    # vocal phrases
    rms = librosa.feature.rms(y=yv, hop_length=hop, frame_length=2048)[0]
    rdb = 20 * np.log10(rms + 1e-9)
    thr = np.percentile(rdb, 95) - 30
    act = rdb > thr
    rt = librosa.frames_to_time(np.arange(len(rms)), sr=sr, hop_length=hop)
    phrases = []
    i = 0
    while i < len(act):
        if act[i]:
            j = i
            while j < len(act):
                # gap tolerance 0.35 s
                k = j
                while k < len(act) and not act[k]:
                    k += 1
                if k < len(act) and (k - j) * hop / sr < 0.35 and k > j:
                    j = k
                elif act[j]:
                    j += 1
                else:
                    break
            if rt[min(j, len(rt) - 1)] - rt[i] > 0.25:
                phrases.append((round(float(rt[i]), 3), round(float(rt[min(j, len(rt) - 1)]), 3)))
            i = j + 1
        else:
            i += 1
    print("vocal phrases:", len(phrases))
    for p in phrases:
        print("  ", p, round(p[1] - p[0], 2))

    # vocal pitch histogram
    f0, vf, _ = librosa.pyin(yv, fmin=150, fmax=900, sr=sr, hop_length=512)
    midi = librosa.hz_to_midi(f0[vf & ~np.isnan(f0)])
    pc = np.bincount(np.round(midi).astype(int) % 12, minlength=12)
    print("vocal pitch classes:", {names[i]: int(pc[i]) for i in np.argsort(pc)[::-1]})
    print("vocal midi range:", np.percentile(midi, [5, 50, 95]))
    json.dump({"phrases": phrases, "chords_1s": seg, "onsets": on.tolist(),
               "beats": {str(k): v[1].tolist() for k, v in res.items()}},
              open("analysis/analysis.json", "w"), indent=1)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
