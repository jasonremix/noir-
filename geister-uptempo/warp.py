"""Warp the stems from the original's triple meter onto the 4/4 remix grid.

"Geister" runs in 6/8: a steady pulse of 149.0 BPM (0.40267 s), grouped in threes (dotted quarters,
1.208 s) and in sixes (bars, kick on pulse 0, snare on pulse 3). The remix maps every group of three
pulses onto exactly one 4/4 bar at the remix tempo; inside the bar the three pulses land on the
3-3-2 eighths (beats 0, 1.5, 3). At 200 BPM a remix bar lasts 1.2 s, so the voice keeps its original
pace (1.007x on average) and only the inner rhythm is re-timed into a straight, kick-friendly groove.

Every pulse is pinned with a Rubber Band time map (R3, formants kept). Pulse n of the original sits at
grid.json's  c + n * p ; bar k of the original starts at pulse 1 + 6k. In the warped stems, original
bar k (float) starts at  LEAD + 2k * BAR  seconds.

Usage: python3 warp.py [BPM]        (default 200)
"""
import sys
import json
import subprocess
import tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import soundfile as sf
from numba import njit

BPM = float(sys.argv[1]) if len(sys.argv) > 1 else 200.0
TAG = int(BPM)
SR = 44100
G = json.load(open("grid.json"))
P, C = G["pulse_s"], G["pulse0_s"]
BEAT = 60.0 / BPM
BAR = 4 * BEAT
POS = G["pulse_to_beat"]               # [0, 1.5, 3]: 3-3-2
LEAD = 1.0                              # remix seconds before original bar 0
STEMS = ["vocals", "other", "bass", "drums"]


def remix_time(n):
    """Remix time of original pulse n (int)."""
    g, o = divmod(n - 1, 3)            # group (dotted quarter) and pulse inside it
    return LEAD + g * BAR + POS[o] * BEAT


def warp(name, engine="-3", out_path=None, corr=None):
    """corr: dict pulse -> seconds subtracted from that pulse's target (R3 calibration)."""
    x, sr = sf.read(f"work/stem_{name}.wav", dtype="float32", always_2d=True)
    Pre = int(0.25 * SR)                # remix-side pre-roll; output starts at its end
    # pulse 0 is the song's pickup; source t=0 maps just before it at the same local rate
    t0_dst = remix_time(0) - C * (remix_time(1) - remix_time(0)) / P
    Pre_src = Pre + int(round(t0_dst * SR))  # silent pre-roll mapped 1:1 (R3 leaves the first interval unstretched)
    clip = np.vstack([np.zeros((Pre_src, 2), np.float32), x])
    n_last = int((len(x) / SR - C) / P)
    lines = ["0 0", f"{Pre_src} {Pre_src}"]
    for n in range(0, n_last + 1):
        sfr = Pre_src + int(round((C + n * P) * SR))
        tfr = Pre + int(round((remix_time(n) - (corr[n] if corr is not None and n in corr else 0.0)) * SR))
        lines.append(f"{sfr} {tfr}")
    tail_src = len(x) / SR - (C + n_last * P)
    dur = Pre / SR + remix_time(n_last) + tail_src * BAR / (3 * P)
    with tempfile.TemporaryDirectory() as td:
        src, out, mp = f"{td}/in.wav", f"{td}/out.wav", f"{td}/map.txt"
        sf.write(src, clip, SR, subtype="FLOAT")
        open(mp, "w").write("\n".join(lines) + "\n")
        subprocess.run(["rubberband"] + ([engine] if engine else []) + ["-q", "-D", f"{dur:.6f}", "-M", mp, src, out],
                       check=True, stderr=subprocess.DEVNULL)
        y, _ = sf.read(out, dtype="float32", always_2d=True)
    y = y[Pre:]
    if out_path:
        sf.write(out_path, y, SR, subtype="FLOAT")
    return y


def envelope(y):
    import librosa
    e = librosa.onset.onset_strength(y=np.asarray(y, np.float64).mean(1), sr=SR, hop_length=HOP)
    return e / (np.percentile(e, 99) + 1e-9)


HOP = 32


def lag_curve(y, ref, n_last):
    """Seconds by which y lags ref around every group start (envelope cross-correlation, +-1.2 s windows)."""
    e, r = envelope(y), envelope(ref)
    fr = SR / HOP
    M = int(0.06 * fr)
    out = {}
    for n in range(1, n_last + 1, 3):
        t = remix_time(n)
        a, b = int((t - 1.2) * fr), int((t + 1.2) * fr)
        if a - M < 0 or b + M > min(len(e), len(r)):
            continue
        rr = r[a:b]
        if rr.max() < 0.15:
            continue
        sc = [np.dot(e[a + k:b + k], rr) for k in range(-M, M + 1)]
        k = int(np.argmax(sc))
        if 0 < k < 2 * M and max(sc) > 0:          # parabolic peak interpolation
            y0, y1, y2 = sc[k - 1], sc[k], sc[k + 1]
            d = 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2 + 1e-12)
        else:
            d = 0.0
        out[n] = (k - M + d) / fr
    return out


@njit(cache=True)
def _read_at(x, pos):
    """Lanczos-4 interpolation of x (N,2) at fractional sample positions pos."""
    n = x.shape[0]
    y = np.zeros((pos.shape[0], 2), np.float32)
    for i in range(pos.shape[0]):
        p0 = pos[i]
        b = int(np.floor(p0))
        for k in range(b - 3, b + 5):
            if k < 0 or k >= n:
                continue
            d = p0 - k
            if d == 0.0:
                w = 1.0
            elif abs(d) >= 4.0:
                continue
            else:
                w = 4.0 * np.sin(np.pi * d) * np.sin(np.pi * d / 4.0) / (np.pi * np.pi * d * d)
            y[i, 0] += w * x[k, 0]
            y[i, 1] += w * x[k, 1]
    return y


def common_lag(curves, n_last, smooth_groups=3):
    """Median of the per-stem lag curves at every group, outliers dropped, smoothed (+-smooth_groups)."""
    ns = list(range(1, n_last + 1, 3))
    raw = []
    for n in ns:
        v = [c[n] for c in curves if n in c]
        raw.append(np.median(v) if v else np.nan)
    raw = np.array(raw)
    ok = ~np.isnan(raw)
    t = np.array([remix_time(n) for n in ns])
    med = np.array([np.nanmedian(raw[max(0, i - 2):i + 3]) for i in range(len(raw))])
    ok &= np.abs(np.nan_to_num(raw - med)) < 0.012
    v = np.interp(t, t[ok], raw[ok])
    k = smooth_groups
    v = np.array([v[max(0, i - k):i + k + 1].mean() for i in range(len(v))])
    return t, v


if __name__ == "__main__":
    print(f"{BPM} BPM: bar {BAR:.3f} s per dotted quarter ({3 * P:.4f} s) -> speed x{3 * P / BAR:.4f}")
    n_last = int((sf.info("work/stem_vocals.wav").frames / SR - C) / P)
    with ThreadPoolExecutor(4) as ex:
        r2 = dict(zip(STEMS, ex.map(lambda nm: warp(nm, engine=None), STEMS)))
        r3 = dict(zip(STEMS, ex.map(lambda nm: warp(nm, "-3"), STEMS)))
    # R3 sounds better but its time map drifts slowly (+-30 ms, same shape on every stem);
    # R2 is exact. Measure the drift against R2 and undo it by reading R3 slightly ahead/behind.
    curves = [lag_curve(r3[nm], r2[nm], n_last) for nm in ("vocals", "other", "drums")]
    t, lag = common_lag(curves, n_last)
    slope = np.abs(np.diff(lag) / np.diff(t)).max()
    print(f"R3 drift vs R2: {lag.min() * 1000:+.0f} .. {lag.max() * 1000:+.0f} ms, "
          f"max correction rate {slope * 100:.2f} % ({1200 * np.log2(1 + slope):.1f} cent)")
    for nm in STEMS:
        y = r3[nm].astype(np.float32)
        tt = np.arange(len(y)) / SR
        pos = (tt + np.interp(tt, t, lag)) * SR
        y = _read_at(np.ascontiguousarray(y), pos)
        sf.write(f"work/w{TAG}_{nm}.wav", y, SR, subtype="FLOAT")
        if nm in ("vocals", "other", "drums"):
            res = lag_curve(y, r2[nm], n_last)
            v = np.array(list(res.values()))
            print(f"warped {nm}: residual vs R2 {np.median(np.abs(v)) * 1000:.1f} ms median, "
                  f"{np.percentile(np.abs(v), 90) * 1000:.1f} ms p90")
        else:
            print("warped", nm)
