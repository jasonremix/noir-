"""Bar grid of the two free-tempo parts of the original (no drums): intro verse and closing verse.

Both are played in tempo rubato around 150 BPM, one chord per bar (E F#m A B, E major). Their bar lines are found by
forced alignment of the known chord sequence: chroma of keys + bass (stem_other + 1.5 * stem_bass) every 23 ms,
cosine score against triad templates, then a Viterbi pass over "chord k starts at frame f" with a Gaussian prior on
the bar length (1.6 s +- 0.25 s). Output: work/free_bars.json  {"intro": [bar start times ...], "end": [...]}.
The bar starts become anchor points of the Rubber Band time map (warp.py): one original bar = one remix bar.
"""
import json, sys
import numpy as np, soundfile as sf, librosa

SR = 44100
HOP = 1024
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def templ(ch):
    root = NAMES.index(ch.rstrip("m"))
    iv = (0, 3, 7) if ch.endswith("m") else (0, 4, 7)
    v = np.zeros(12)
    for k, w in zip(iv, (1.0, 0.8, 0.8)):
        v[(root + k) % 12] = w
    return v / np.linalg.norm(v)


def align(t0, t1, seq, first_start, bar=1.6, sd=0.25, last_end=None):
    """Viterbi: chord seq[k] occupies [s_k, s_{k+1}); s_0 is searched near first_start (+-0.6 s)."""
    o = sf.read("work/stem_other.wav")[0].mean(1)
    b = sf.read("work/stem_bass.wav")[0].mean(1)
    x = o[int(t0 * SR):int(t1 * SR)] + 1.5 * b[int(t0 * SR):int(t1 * SR)]
    C = librosa.feature.chroma_cqt(y=x, sr=SR, hop_length=HOP, bins_per_octave=36)
    C = C / (np.linalg.norm(C, axis=0, keepdims=True) + 1e-9)
    fr = SR / HOP
    nf = C.shape[1]
    S = np.stack([templ(c) @ C for c in seq])            # (K, nf) per-frame fit
    cum = np.concatenate([np.zeros((len(seq), 1)), np.cumsum(S, 1)], 1)
    K = len(seq)
    lo, hi = int((bar - 3 * sd) * fr), int((bar + 3 * sd) * fr)
    NEG = -1e18
    D = np.full((K + 1, nf + 1), NEG)                     # D[k, f]: best score with chord k starting at frame f
    P = np.zeros((K + 1, nf + 1), dtype=int)
    f0 = int((first_start - t0) * fr)
    for f in range(max(0, f0 - int(0.6 * fr)), min(nf, f0 + int(0.6 * fr))):
        D[0, f] = 0.0
    for k in range(K):
        for f in range(nf):
            if D[k, f] <= NEG / 2:
                continue
            for L in range(lo, hi + 1):
                g = f + L
                if g > nf:
                    break
                dur = L / fr
                sc = D[k, f] + (cum[k, g] - cum[k, f]) - 0.5 * ((dur - bar) / sd) ** 2 * 3.0
                if sc > D[k + 1, g]:
                    D[k + 1, g] = sc
                    P[k + 1, g] = f
    if last_end is not None:
        g = int((last_end - t0) * fr)
        win = range(max(0, g - int(0.15 * fr)), min(nf, g + int(0.15 * fr)) + 1)
        g = max(win, key=lambda q: D[K, q])
    else:
        g = int(np.argmax(D[K]))
    starts = [g]
    for k in range(K, 0, -1):
        g = P[k, g]
        starts.append(g)
    starts = starts[::-1]
    times = [t0 + s / fr for s in starts]
    fit = [float(S[k, starts[k]:starts[k + 1]].mean()) for k in range(K)]
    return times, fit


if __name__ == "__main__":
    beats = np.load("work/beats.npy")
    # intro: lead-in E, then 4 x (E F#m A B); the band takes over on its first E downbeat (band beat 2)
    seq_i = ["E"] + ["E", "F#m", "A", "B"] * 4
    ti, fi = align(1.5, 31.5, seq_i, first_start=3.2, last_end=float(beats[2]))
    # closing verse: after the band stops (~192 s) - 4 x (E F#m A B) then the final E
    seq_e = ["E", "E", "F#m", "A", "B"] * 1 + ["E", "F#m", "A", "B"] * 3 + ["E"]
    te, fe = align(189.0, 228.6, seq_e, first_start=float(sys.argv[1]) if len(sys.argv) > 1 else 192.0)
    for name, t, f, seq in (("intro", ti, fi, seq_i), ("end", te, fe, seq_e)):
        print(name)
        for k in range(len(seq)):
            print(f"  {seq[k]:4s} {t[k]:7.2f}  len {t[k + 1] - t[k]:.2f}  fit {f[k]:.2f}")
    json.dump({"intro": ti, "intro_chords": seq_i, "end": te, "end_chords": seq_e},
              open("work/free_bars.json", "w"), indent=1)
