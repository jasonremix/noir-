"""Vocal edit + vocal chain for 365 (ZAEVEN Slap House Remix).

Source: Demucs (htdemucs_ft) vocal stem of the supplied original, time-stretched 140 -> 126 BPM with
Rubber Band R3 (pitch and formants untouched). Only original sung words are used, in original order
within each block; nothing is re-sung, re-pitched or invented.
"""
import numpy as np
import soundfile as sf
from scipy import signal as sps
from dsp import SR, filt, eq, compress, saturate, lr_split, db, make_ir, convolve_st, pingpong, fade

ORIG_PER = 60.0 / 140.0
ORIG_C0 = 0.1105 + 6 * ORIG_PER          # first downbeat of a 2-bar harmonic cycle in the original
ORIG_CYC = 8 * ORIG_PER
STRETCH = 140.0 / 126.0

STEM_STRETCHED = 'audio/src/vocals_126.wav'


def orig_cycle(k):
    return ORIG_C0 + k * ORIG_CYC


def load_stretched():
    v, sr = sf.read(STEM_STRETCHED, always_2d=True)
    assert sr == SR
    return v.astype(np.float64)


def find_cut(env_t, env_db, t_guess, win=0.18):
    """Quietest point of the vocal envelope near t_guess (original seconds)."""
    m = (env_t > t_guess - win) & (env_t < t_guess + win)
    idx = np.where(m)[0]
    return float(env_t[idx[np.argmin(env_db[idx])]])


def envelope(v_orig_time_mono):
    hop = int(0.005 * SR)
    x = v_orig_time_mono
    n = len(x) // hop
    e = np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12)
    e = np.convolve(e, np.ones(4) / 4, mode='same')
    return np.arange(n) * hop / SR, 20 * np.log10(e)


def spectral_gate(x, floor_db=-14.0, thresh_mult=2.2):
    """Mild STFT noise gate: removes separation hiss/bleed between and under phrases."""
    out = np.zeros_like(x)
    for c in range(x.shape[1]):
        f, t, Z = sps.stft(x[:, c], SR, nperseg=2048, noverlap=1536)
        mag = np.abs(Z)
        fe = mag.sum(axis=0)
        active = fe > fe.max() * 1e-3          # frames that actually hold vocal material
        noise = np.percentile(mag[:, active], 12, axis=1, keepdims=True) + 1e-9
        ratio = mag / (noise * thresh_mult)
        g = np.clip((ratio - 0.6) / 0.8, 0, 1)
        g = sps.convolve2d(g, np.ones((3, 5)) / 15.0, mode='same', boundary='symm')
        floor = db(floor_db)
        g = floor + (1 - floor) * g
        _, y = sps.istft(Z * g, SR, nperseg=2048, noverlap=1536)
        out[:, c] = y[: x.shape[0]] if len(y) >= x.shape[0] else np.pad(y, (0, x.shape[0] - len(y)))
    return out


def deess(x, f_split=5200.0, thresh_db=-30.0, ratio=5.0):
    lo, hi = lr_split(x, f_split)
    sc = filt(filt(x, 'hp', 5500.0), 'lp', 10000.0)
    hi = compress(hi, thresh_db, ratio, att=0.0008, rel=0.05, knee_db=4.0, sidechain=sc)
    return lo + hi


def chain(x):
    """Lead vocal chain: clean-up EQ, de-ess, two-stage compression, tone EQ, gentle drive."""
    x = filt(x, 'hp', 95.0, 0.707, order=2)
    x = eq(x, [('peak', 260.0, 1.0, -2.5), ('peak', 520.0, 1.4, -1.2), ('peak', 1100.0, 2.0, -0.8)])
    x = deess(x)
    x = compress(x, -20.0, 4.0, att=0.002, rel=0.06, knee_db=6.0)        # catch peaks
    x = compress(x, -22.0, 2.2, att=0.015, rel=0.22, knee_db=8.0, rms=True)  # level ride
    x = eq(x, [('peak', 3200.0, 0.9, 2.2), ('highshelf', 11000.0, 0.7, 2.8), ('peak', 7200.0, 3.0, -1.5)])
    x = deess(x, 6000.0, -33.0, 4.0)
    x = saturate(x * 0.9, 1.15) / 0.9
    return x


def doubler(x, ms=(16.0, 23.0), depth_ms=1.6, rate=(0.31, 0.37)):
    """Wide double from the same take: slowly modulated short delays (a few cents of drift-free
    pitch movement), opposite sides, high-passed. No new performance."""
    from dsp import _mod_delay
    m = x.mean(axis=1).copy()
    l = _mod_delay(m, ms[0] * 1e-3, depth_ms * 1e-3, rate[0], 0.0, SR)
    r = _mod_delay(m, ms[1] * 1e-3, depth_ms * 1e-3, rate[1], 1.7, SR)
    out = np.stack([l, r], axis=1)
    return filt(filt(out, 'hp', 220.0), 'lp', 9000.0)
