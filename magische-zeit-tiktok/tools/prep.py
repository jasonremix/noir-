"""Prepare the TikTok film from the remix render (run from magische-zeit-tiktok/ after ../magische-zeit-hardstyle is rendered).

The preview is cut from the remix on its own grid (158 BPM, 6 kicks per bar):
  remix bar 58 beat 5.4  ("... Weihnacht ist hier")  ->  bar 69 beat 0          the final drop + "Magische Zeit, bist du bereit?"
  + the remix's last hit (bar 80: final kick, church bells, impact, "Weihnacht" echo), 4.0 s, joined on the beat at bar 69

1. audio/music.wav          remix master, both pieces, 20 ms crossfade on the join (48 kHz, 24 bit)
   audio/stems/vocals.wav   the remix's own vocal bus, same cut (for align.py)
2. beats.json               the exact grid (u = beats; u 0 = remix bar 58 beat 0, so the film starts at u 5.4),
                            downbeats every 6 beats, kick times, sections, bar energy

Usage: python3 tools/prep.py
"""
import json
import subprocess
import numpy as np
import soundfile as sf
import soxr

REMIX = "../magische-zeit-hardstyle"
A = json.load(open(f"{REMIX}/work/arrangement.json"))
P, OFF = A["beat_s"], A["offset_s"]
SR_OUT = 48000


def T(r, b=0.0):
    return OFF + (6 * r + b) * P


START, JOIN, END_AT, TAIL = T(58, 5.4), T(69), T(80), 4.0
U0 = 5.4                                         # film starts on u 5.4
XF = 0.02


def cut(path):
    y, sr = sf.read(path, always_2d=True)
    a = y[int(round(START * sr)):int(round(JOIN * sr))]
    b = y[int(round((END_AT - XF) * sr)):int(round((END_AT + TAIL) * sr))].copy()
    n = int(XF * sr)
    w = np.linspace(0, 1, n)[:, None]
    a[-n:] = a[-n:] * (1 - w) + b[:n] * w
    out = np.vstack([a, b[n:]])
    f = int(1.2 * sr)                             # the bell rings out
    out[-f:] *= np.linspace(1, 0, f)[:, None] ** 2
    return soxr.resample(out, sr, SR_OUT, quality="VHQ")


m = cut(f"{REMIX}/out/Magische_Zeit_ZAEVEN_Remix_Winter_Hardstyle_158BPM.wav")
sf.write("audio/music.wav", m.astype(np.float32), SR_OUT, subtype="PCM_24")
v = cut(f"{REMIX}/work/bus_vocals.wav")
sf.write("audio/stems/vocals.wav", v.astype(np.float32), SR_OUT, subtype="FLOAT")
DUR = len(m) / SR_OUT

# film time of remix time x (before the join), and of the end piece
def film_t(x):
    if x < JOIN - 1e-6:
        return x - START
    return (JOIN - START) + (x - END_AT)


kicks = sorted({round(film_t(k), 4) for k in A["kick_hits"] if START - 1e-6 <= k < JOIN - 1e-6 or END_AT - 1e-6 <= k < END_AT + TAIL})
U_END = (DUR) / P + U0
mono = m.mean(1)
energy = []
for b in range(int(U_END // 6) + 1):
    a0, a1 = max(0, (6 * b - U0) * P), max(0, (6 * b + 6 - U0) * P)
    s = mono[int(a0 * SR_OUT):int(a1 * SR_OUT)]
    energy.append(float(np.sqrt(np.mean(s ** 2))) if len(s) else 0.0)
mx = max(energy)
beats = {
    "source": "magische-zeit-hardstyle render: remix bar 58 b5.4 .. bar 69, then the last hit (bar 80); exact grid",
    "bpm": round(60 / P, 3), "period": P, "offset": round(-U0 * P, 6), "beats_per_bar": 6,
    "beats": [round((u - U0) * P, 4) for u in range(6, int(U_END) + 1)],
    "downbeats": [round((u - U0) * P, 4) for u in range(6, int(U_END) + 1, 6)],
    "sections": [{"name": n, "u0": a, "u1": b} for n, a, b in
                 [("pre", U0, 12), ("drop", 12, 36), ("drop2", 36, 60), ("title", 60, 66), ("end", 66, round(U_END, 2))]],
    "kicks": kicks,
    "bar_energy": [round(e / mx, 3) for e in energy],
    "duration": round(DUR, 3),
}
json.dump(beats, open("beats.json", "w"), indent=1)
cfg = json.load(open("film.json"))
cfg["duration"] = round(DUR, 3)
json.dump(cfg, open("film.json", "w"), indent=1, ensure_ascii=False)
print(f"music.wav {DUR:.2f} s, {len(kicks)} kicks, join at film {JOIN - START:.3f} s (u {(JOIN - START) / P + U0:.2f})")
