"""Sung melody of the warped voice on the remix grid: pyin -> median pitch per 16th note.

work/mel_b16.npy  band region: index 4*i + j = 16th j of original band beat i (warped: band_t0 + i*0.4 + j*0.1)
work/mel_i16.npy  intro:       index 16*k + j = 16th j of intro bar k   (intro_t0 + k*1.6 + j*0.1)
work/mel_e16.npy  closing:     index 16*k + j = 16th j of end bar k     (end_t0 + k*1.6 + j*0.1)
midi float, nan = unvoiced. Prints the band verses bar by bar (true downbeats: band beats 2 + 4k).
"""
import json
import numpy as np, librosa, soundfile as sf

W = json.load(open("work/warp.json"))
NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def track(path, t0, n16):
    v = sf.read(path)[0].mean(1)
    v22 = librosa.resample(v, orig_sr=44100, target_sr=22050)
    f0, vf, _ = librosa.pyin(v22, fmin=110, fmax=1000, sr=22050, hop_length=128, frame_length=2048)
    t = librosa.times_like(f0, sr=22050, hop_length=128)
    m = librosa.hz_to_midi(f0)
    rms = librosa.feature.rms(y=v22, frame_length=2048, hop_length=128)[0][:len(m)]
    gate = rms > 0.12 * np.percentile(rms, 95)
    out = np.full(n16, np.nan)
    for k in range(n16):
        a, b = t0 + k * 0.1, t0 + (k + 1) * 0.1
        sel = (t >= a) & (t < b) & vf & gate
        if sel.sum() >= 3:
            out[k] = np.median(m[sel])
    return out


def name(x):
    if not np.isfinite(x):
        return "--"
    n = int(round(x))
    return f"{NAMES[n % 12]}{n // 12 - 1}"


if __name__ == "__main__":
    mb = track("work/b_vocals.wav", W["band_t0"], W["band_beats"] * 4)
    mi = track("work/i_vocals.wav", W["intro_t0"] - 1.6, (W["intro_bars"] + 1) * 16)[16:]   # bar -1 dropped
    me = track("work/e_vocals.wav", W["end_t0"], W["end_bars"] * 16)
    np.save("work/mel_b16.npy", mb)
    np.save("work/mel_i16.npy", mi)
    np.save("work/mel_e16.npy", me)
    for label, arr, per in (("intro", mi, 16), ("end", me, 16)):
        print(label)
        for k in range(len(arr) // per):
            print(f"  bar {k:2d} " + " ".join(name(np.nanmedian(arr[k * per + 2 * e:k * per + 2 * e + 2])) if np.isfinite(arr[k * per + 2 * e:k * per + 2 * e + 2]).any() else "--" for e in range(8)))
    print("band (bars from beat 2 + 4k, 8ths)")
    for k in range((W["band_beats"] - 2) // 4):
        s = (2 + 4 * k) * 4
        seg = mb[s:s + 16]
        if np.isfinite(seg).sum() < 2:
            continue
        print(f"  beat {2 + 4 * k:3d} " + " ".join(name(np.nanmedian(seg[2 * e:2 * e + 2])) if np.isfinite(seg[2 * e:2 * e + 2]).any() else "--" for e in range(8)))
