"""Prepare the TikTok film from the remix (run from wolke-7-tiktok/ after ../wolke-7-hardstyle is rendered + preview.py ran).

The 60 s preview is cut from the master on the remix's rigid 160 BPM grid:
  preview t 0      = remix bar 38 beat 0.75 (the gap before "Dein Blick sagt alles")
  u 0              = remix bar 39 (t 1.21875), so u = remix beat - 156
  u 20             = DROP 1 on "hoch" (remix bar 44)
  u 92             = lead drop (remix bar 62), no vocal; "Auf Wolke sieben" chops at u 108.4, 124.4, 140.4
  u 154 .. 155.6   tape stop, silence + tails to 60.0 s

1. audio/music.wav          the preview (copy of ../wolke-7-hardstyle/out/..._TikTok_Preview_60s.wav)
   audio/stems/vocals.wav   the remix's vocal bus, same cut
2. beats.json               exact grid, kick times, lead-note times, chop times, sections, bar energy
3. lyrics.json              word times: whisper words of the original vocal (work/words.json) mapped through the
                            beat warp (orig beat i -> remix beat i + 30), text from the song's own lyric sheet,
                            starts snapped to the nearest vocal onset within 80 ms. (gitignored: lyrics stay local)
Usage: python3 tools/prep.py
"""
import json, shutil
import numpy as np
import soundfile as sf
from scipy.signal import stft, find_peaks

R = "../wolke-7-hardstyle"
A = json.load(open(f"{R}/work/arrangement.json"))
M = json.load(open(f"{R}/out/Wolke_7_Love_Hardstyle_Hardtekk_Remix_160BPM.json"))
PV = f"{R}/out/Wolke_7_Love_Hardstyle_Hardtekk_Remix_TikTok_Preview_60s"
P, OFF, TRIM = A["beat_s"], A["offset_s"], M["trim_s"]
RB0 = 4 * 38 + 0.75                      # remix beat at preview t 0
U0 = 156                                 # remix beat at u 0
def t_of_rb(rb): return (rb - RB0) * P   # remix beat -> preview seconds
def t_of_remix(x): return x - OFF - RB0 * P   # remix render time (pre-trim) -> preview seconds

shutil.copy(PV + ".wav", "audio/music.wav")
y, sr = sf.read("audio/music.wav", always_2d=True)
DUR = len(y) / sr
v, vsr = sf.read(f"{R}/work/bus_vocals.wav", always_2d=True)
a = int(round((OFF + RB0 * P) * vsr))
vv = v[a:a + len(y)]
sf.write("audio/stems/vocals.wav", vv.astype(np.float32), vsr, subtype="FLOAT")

# ---- grid
offset = t_of_rb(U0)
nb = int((DUR - offset) / P)
kicks = sorted({round(t_of_remix(k), 4) for k in A["kick_hits"] if 0 <= t_of_remix(k) < DUR})
lead = [[round(t_of_remix(t0), 4), d, m] for t0, d, m in A["lead1_notes"] if 0 <= t_of_remix(t0) < DUR]
mono = y.mean(1)
energy = []
for b in range(-1, nb // 4 + 1):
    s = mono[max(0, int((offset + 4 * b * P) * sr)):max(0, int((offset + 4 * (b + 1) * P) * sr))]
    energy.append(float(np.sqrt(np.mean(s ** 2))) if len(s) else 0.0)
mx = max(energy)
beats = {
    "source": "wolke-7-hardstyle master, preview cut remix bar 38 b0.75 .. bar 78 (+0.28 s tail); exact 160 BPM grid",
    "bpm": 160.0, "period": P, "offset": round(offset, 6), "beats_per_bar": 4,
    "beats": [round(offset + i * P, 5) for i in range(-3, nb + 1)],
    "downbeats": [round(offset + i * P, 5) for i in range(0, nb + 1, 4)],
    "sections": [{"name": n, "u0": a_, "u1": b_} for n, a_, b_ in
                 [("pre", -3.25, 20), ("drop", 20, 92), ("lead", 92, 154), ("tapestop", 154, 156), ("tail", 156, 157)]],
    "kicks": kicks, "lead_notes": lead,
    "chops": [[108.4, "AW7_A", [0.23, 0.5, 0.92]], [124.4, "AW7_A", [0.23, 0.5, 0.92]], [140.4, "AW7_B", [0.24, 0.72, 1.83]]],  # u, chop, word offsets (beats) of Auf / Wolke / sieben
    "bar_energy_from_bar": -1, "bar_energy": [round(e / mx, 3) for e in energy],
    "duration": round(DUR, 3),
}
json.dump(beats, open("beats.json", "w"), indent=1)

# ---- lyrics
G = json.load(open(f"{R}/grid.json")); B = np.array(G["beats_s"])
def u_of_orig(t): return float(np.interp(t, B, np.arange(len(B)))) + 30 - U0
FIX = {"wach": "was", "aufgerufen.": "aufgehoben", "aufgerufen": "aufgehoben"}
# vocal onsets (spectral flux of the cut vocal bus)
f, tt, Z = stft(vv.mean(1), vsr, nperseg=1024, noverlap=1024 - 256)
S = np.log1p(np.abs(Z) * 50)
flux = np.maximum(0, np.diff(S, axis=1)).sum(0); flux /= flux.max()
pk, _ = find_peaks(flux, height=0.25, distance=6)   # strong onsets only (the bus carries reverb)
ons = tt[1:][pk]
lines = []
for seg in json.load(open(f"{R}/work/words.json")):
    ws = []
    for w in seg["words"]:
        t0 = (OFF + (u_of_orig(w["s"]) + U0) * P) - OFF - RB0 * P
        t1 = (OFF + (u_of_orig(w["e"]) + U0) * P) - OFF - RB0 * P
        if t1 < 0 or t0 > 36.0: continue          # vocal ends with the drop at u 92 (t 35.7)
        txt = w["w"].strip()
        txt = FIX.get(txt, txt)
        if len(ons):
            j = int(np.argmin(np.abs(ons - t0)))
            if abs(ons[j] - t0) < 0.08: t0 = float(ons[j])
        ws.append({"w": txt, "t0": round(t0, 3), "t1": round(max(t1, t0 + 0.08), 3)})
    for i in range(1, len(ws) - 1):              # whisper sometimes stacks two words on one start
        if ws[i]["t0"] <= ws[i - 1]["t0"] + 0.02:
            ws[i]["t0"] = round((ws[i - 1]["t0"] + ws[i + 1]["t0"]) / 2, 3)
    if ws: lines.append({"t0": ws[0]["t0"], "t1": ws[-1]["t1"], "words": ws})
json.dump({"source": "work/words.json mapped through the warp; text per the song's lyric sheet", "lines": lines},
          open("lyrics.json", "w"), ensure_ascii=False, indent=1)
for L in lines:
    print(f"{L['t0']:6.2f}  u{(L['t0']-offset)/P:7.2f}  " + " ".join(w["w"] for w in L["words"]))
print(f"grid offset {offset:.5f}, {len(kicks)} kicks, {len(lead)} lead notes, dur {DUR:.3f}")
