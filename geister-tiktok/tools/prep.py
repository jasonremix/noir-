"""Prepare the TikTok film from the remix render (run from geister-tiktok/, after geister-uptempo is rendered).

1. audio/music.wav     remix master, remix bars 24-68 (28.8 s .. 81.6 s), 3.2 s fade at the end (48 kHz)
   audio/stems/vocals.wav  the remix's own vocal bus, same window (for align.py and the pitch trace)
2. beats.json          the exact grid the remix was built on (200 BPM, bar 0 = 0.0 s), sections, kicks,
                       screeches, bar energy. beats.py measures half time (100 BPM) on this track.
3. lyrics.json fix     align.py cannot place "-tern" inside the held "Geis-" (one hook lands in the
                       melisma): "-tern" sits on the "st" sibilant, about 1.15 s after "Geis-", and ends
                       on the bar line where the wordless "oh" melisma starts.
4. assets/pitch.json   the voice's pitch (pyin, MIDI) every 20 ms where it sings: drawn as the "voice line"

Usage: python3 tools/prep.py [--no-audio]
"""
import json
import subprocess
import sys
import numpy as np
import soundfile as sf
import librosa

REMIX = "../geister-uptempo"
START_BAR, BARS, BPM = 24, 44, 200.0
P = 60 / BPM
BAR = 4 * P
T0, DUR = START_BAR * BAR, BARS * BAR

if "--no-audio" not in sys.argv:
    master = f"{REMIX}/out/Geister_ZAEVEN_Remix_Emotional_Uptempo_200BPM.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{T0}", "-t", f"{DUR}", "-i", master,
                    "-af", f"afade=t=out:st={DUR - 3.2}:d=3.2:curve=qsin", "-ar", "48000", "-c:a", "pcm_s24le",
                    "audio/music.wav"], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{T0}", "-t", f"{DUR}", "-i", f"{REMIX}/work/bus_200_vocals.wav",
                    "-ar", "48000", "-c:a", "pcm_f32le", "audio/stems/vocals.wav"], check=True)

arr = json.load(open(f"{REMIX}/work/arrangement_200.json"))
kicks = [round(k - T0, 4) for k in arr["kick_hits"] if T0 - 1e-6 <= k < T0 + DUR]
y, sr = sf.read("audio/music.wav")
m = y.mean(1)
energy = [float(np.sqrt(np.mean(m[int(b * BAR * sr):int((b + 1) * BAR * sr)] ** 2))) for b in range(BARS)]
mx = max(energy)
beats = {
    "source": "geister-uptempo render, remix bars 24-68; exact grid (the remix is built on it)",
    "bpm": BPM, "period": P, "offset": 0.0,
    "beats": [round(i * P, 4) for i in range(int(DUR / P) + 1)],
    "downbeats": [round(b * BAR, 4) for b in range(BARS + 1)],
    "sections": [{"name": n, "bar0": a, "bar1": b, "u0": 4 * a, "u1": 4 * b} for n, a, b in
                 [("pre", 0, 6), ("stop", 6, 8), ("chorus", 8, 24), ("lead", 24, 40), ("end", 40, 44)]],
    "kicks": kicks,
    "screech_u": [4 * b + 2 for b in (27, 31, 35, 39)],
    "tape_stop_u": [158, 160],
    "bar_energy": [round(e / mx, 3) for e in energy],
    "duration": DUR,
}
json.dump(beats, open("beats.json", "w"), indent=1)
print(f"beats.json: {len(beats['beats'])} beats, {len(kicks)} kicks")

L = json.load(open("lyrics.json"))
for line in L["lines"]:
    ws = line["words"]
    for i, w in enumerate(ws):
        if w["w"] == "-tern" and i > 0 and ws[i - 1]["w"] == "Geis-":
            g = ws[i - 1]["t0"]
            w["t0"] = round(g + 1.15, 3)
            w["t1"] = round(np.ceil((g + 0.05) / BAR) * BAR + BAR, 3)    # end of the second held bar
            ws[i - 1]["t1"] = w["t0"]
            line["t1"] = w["t1"]
            w["fixed"] = "st sibilant"
json.dump(L, open("lyrics.json", "w"), indent=1, ensure_ascii=False)
for line in L["lines"]:
    print(f"  {line['section']:6s}", " ".join(f"{w['w']}@{w['t0']:.2f}" for w in line["words"]))

v, vsr = sf.read("audio/stems/vocals.wav")
v = librosa.resample(v.mean(1), orig_sr=vsr, target_sr=22050)
f0, vf, _ = librosa.pyin(v, fmin=90, fmax=900, sr=22050, frame_length=2048, hop_length=441)
rms = librosa.feature.rms(y=v, frame_length=2048, hop_length=441)[0][:len(f0)]
midi = np.where(vf & (rms > 0.01), librosa.hz_to_midi(np.nan_to_num(f0, nan=1.0)), np.nan)
# clean for drawing: fold octave errors toward the 1 s running median, drop lone frames, bridge gaps < 0.16 s
ok = ~np.isnan(midi)
for i in np.nonzero(ok)[0]:
    w = midi[max(0, i - 25):i + 26]
    med = np.nanmedian(w)
    while midi[i] < med - 7:
        midi[i] += 12
    while midi[i] > med + 7:
        midi[i] -= 12
ok = ~np.isnan(midi)
for i in range(1, len(midi) - 1):
    if ok[i] and not ok[i - 1] and not ok[i + 1]:
        midi[i] = np.nan
ok = ~np.isnan(midi)
idx = np.nonzero(ok)[0]
for a, b in zip(idx[:-1], idx[1:]):
    if 1 < b - a <= 8:
        midi[a + 1:b] = np.linspace(midi[a], midi[b], b - a + 1)[1:-1]
sm = midi.copy()
for i in range(2, len(midi) - 2):
    w = midi[i - 2:i + 3]
    if not np.isnan(w).any():
        sm[i] = np.median(w)
midi = sm
json.dump({"rate": 50, "midi": [None if np.isnan(x) else round(float(x), 2) for x in midi]}, open("assets/pitch.json", "w"))
print("pitch.json:", int(np.sum(~np.isnan(midi))), "voiced frames of", len(midi))
