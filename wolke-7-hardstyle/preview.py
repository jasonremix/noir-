"""TikTok preview (exactly 60.0 s) cut from the master: remix bar 38 beat 0.75 -> bar 78 (160 BPM), ends on the tape stop.

  R38.75   starts in the gap before the line "Dein Blick sagt alles" (piano, pad, guitar)
  R39-43   build: "Kein Sturm der Welt ...", kick tease + snare roll, stop on "Du hebst mich"
  R44-61   DROP 1 on "hoch"
  R62-77   lead drop (the hook melody), tape stop into silence (+ reverb tails), padded to 60.0 s Same loudness as the master; MP3 320 kbit/s with the master's tags + cover.
"""
import json, os, subprocess
import numpy as np, soundfile as sf

NAME = "out/Wolke_7_Love_Hardstyle_Hardtekk_Remix_160BPM"
A = json.load(open("work/arrangement.json"))
M = json.load(open(NAME + ".json"))
OFF, BEAT = A["offset_s"], A["beat_s"]
y, sr = sf.read(NAME + ".wav")


def T(r, b=0.0):
    return OFF + (4 * r + b) * BEAT - M["trim_s"]          # master time (the master trims its lead-in)


START, END = (38, 0.75), (78, 0.0)
a, b = int(round(T(*START) * sr)), int(round(T(*END) * sr))
x = y[a:b].copy()
x[:int(0.03 * sr)] *= np.linspace(0, 1, int(0.03 * sr))[:, None]
x = np.vstack([x, np.zeros((int(round(60.0 * sr)) - len(x), 2))])  # pad the tail to exactly 60.0 s
n = int(0.4 * sr)
x[-n:] *= (np.linspace(1, 0, n) ** 2)[:, None]
out = "out/Wolke_7_Love_Hardstyle_Hardtekk_Remix_TikTok_Preview_60s"
sf.write(out + ".wav", x.astype(np.float32), sr, subtype="PCM_24")
artist = open("in/artist.txt").read().strip() if os.path.exists("in/artist.txt") else ""
cover = ["-i", "in/cover.jpg", "-map", "0:a", "-map", "1:v", "-c:v", "copy", "-id3v2_version", "3",
         "-metadata:s:v", "title=Album cover", "-metadata:s:v", "comment=Cover (front)"] if os.path.exists("in/cover.jpg") else []
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", out + ".wav"] + cover + ["-codec:a", "libmp3lame", "-b:a", "320k",
                "-metadata", "title=Wolke 7 (Love Hardstyle / Hardtekk Remix) - TikTok Preview",
                "-metadata", f"artist={artist}", "-metadata", "genre=Hardstyle", "-metadata", "bpm=160",
                out + ".mp3"], check=True)
print(f"{len(x) / sr:.2f} s  ({T(*START):.2f}-{T(*END):.2f} s of the master) -> {out}.mp3")
json.dump({"start_master_s": T(*START), "start_bar": START, "end_bar": END, "dur_s": len(x) / sr}, open(out + ".json", "w"))
