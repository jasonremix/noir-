"""TikTok preview: exactly 60.0 s cut from the master on the 150 BPM grid (37.5 bars, 150 beats, the grid runs on
across every join), plus the same edit of the dry vocal bus and the grid for the film.

  p  0.0-33.6   R32-53   pre 1 "Man sagt, alle Risse heil'n ..." -> build 1 (shout) -> DROP 1 -> post 1 -> lead drop
                         bars 1-3 (Dm F G)
  p 33.6-35.2   R57      the lead drop's last bar (C, "mit der Zeit", tape stop): same chord as bar 4, so the
                         phrase stays Dm F G C
  p 35.2-57.6   R70-84   build 2 (chops, shout) -> FINAL drop (chorus 2) -> post 2 "Alle Risse heil'n"
  p 57.6-60.0   R100     the last hit with "alle Risse heil'n" ringing out, faded to the end

Writes out/Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_TikTok_Preview_60s.{wav,mp3,json} and, for the film,
../alle-risse-heilen-tiktok/audio/music.wav, audio/stems/vocals.wav (local only) and beats.json.
"""
import json, os, subprocess
import numpy as np, soundfile as sf

A = json.load(open("work/arrangement.json"))
OFF, BEAT, BAR = A["offset_s"], A["beat_s"], A["bar_s"]
MASTER = "out/Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_150BPM.wav"
OUT = "out/Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_TikTok_Preview_60s"
FILM = "../alle-risse-heilen-tiktok"


def T(r, b=0.0):
    return OFF + (4 * r + b) * BEAT


EDIT = [(T(32), T(53)), (T(57), T(58)), (T(70), T(84)), (T(100), T(100) + 2.4)]
XF = 0.008                                         # 8 ms crossfade at each join (all joins sit on a kick downbeat)


def cut(y, sr):
    parts = []
    for a, b in EDIT:
        parts.append(y[int(round(a * sr)):int(round(b * sr))].copy())
    n = int(XF * sr)
    out = parts[0]
    for p in parts[1:]:
        # equal-length butt splice with a short crossfade into the next part's first samples
        w = np.linspace(0, 1, n)[:, None]
        tail = out[-n:] * (1 - w)
        head = p[:n] * w
        out = np.vstack([out[:-n], tail + head, p[n:]])
    total = int(round(60.0 * sr))
    out = out[:total] if len(out) >= total else np.vstack([out, np.zeros((total - len(out), 2))])
    k = int(0.03 * sr)
    out[:k] *= np.linspace(0, 1, k)[:, None]
    f = int(0.5 * sr)
    out[-f:] *= (np.linspace(1, 0, f) ** 2)[:, None]
    return out


y, sr = sf.read(MASTER)
x = cut(y, sr)
sf.write(OUT + ".wav", x.astype(np.float32), sr, subtype="PCM_24")
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", OUT + ".wav", "-codec:a", "libmp3lame", "-b:a", "320k",
                "-metadata", "title=Alle Risse heilen (ZAEVEN Remix) - TikTok Preview", "-metadata", "artist=Olson",
                "-metadata", "remixer=ZAEVEN", "-metadata", "genre=Hardstyle", "-metadata", "bpm=150",
                OUT + ".mp3"], check=True)
os.makedirs(f"{FILM}/audio/stems", exist_ok=True)
sf.write(f"{FILM}/audio/music.wav", x.astype(np.float32), sr, subtype="PCM_24")
v = sf.read("work/bus_vox.wav")[0]
sf.write(f"{FILM}/audio/stems/vocals.wav", cut(v, sr).astype(np.float32), sr, subtype="FLOAT")

# film grid: beat 0 = p 0.0 (R32 downbeat); every join is a bar line, so the grid never breaks
segs = []
p = 0.0
for (a, b), name in zip(EDIT, ["R32-53", "R57", "R70-84", "R100"]):
    segs.append(dict(name=name, p0=round(p, 3), p1=round(p + b - a, 3), master0=round(a, 3)))
    p += b - a
beats = [round(i * BEAT, 5) for i in range(151)]
sections = [["pre1", 0, 16], ["build1", 16, 24], ["drop1", 24, 56], ["post1", 56, 72], ["leaddrop", 72, 88],
            ["build2", 88, 96], ["final", 96, 128], ["post2", 128, 144], ["end", 144, 150]]
json.dump({"bpm": 150.0, "period": BEAT, "offset": 0.0, "beats": beats, "downbeats": beats[::4],
           "sections": sections, "edit": segs, "source": os.path.basename(MASTER)},
          open(f"{FILM}/beats.json", "w"), indent=1)
json.dump({"edit": segs}, open(OUT + ".json", "w"), indent=1)
r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", OUT + ".wav", "-af", "ebur128=peak=true", "-f", "null", "-"],
                   capture_output=True, text=True).stderr
s = r[r.rfind("Summary"):]
print(f"{len(x) / sr:.3f} s -> {OUT}.wav/.mp3;", " ".join(s.split()))
