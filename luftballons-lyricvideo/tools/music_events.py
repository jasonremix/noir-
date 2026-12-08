"""Musical events of the remix for the picture -> luftballons-lyricvideo/music.json (beats on the film's grid).

    python3 luftballons-lyricvideo/tools/music_events.py

Kick hits come from the render (99-luftballons-hardstyle/work/arrangement.json); crashes, impacts, radar pings,
chops and the hook melody (lead and piano) are the same placements render.py uses. Beat u = 4 * bar + beat.
No lyrics in here.
"""
import json
from pathlib import Path

A = json.load(open("99-luftballons-hardstyle/work/arrangement.json"))
OFF, BEAT = A["offset_s"], A["beat_s"]
u = lambda t: round((t - OFF) / BEAT, 3)
FS, E5, GS, CS, A5 = 78, 76, 80, 73, 81
HOOK = {"A": [(0, .5, FS), (.5, .5, FS), (1, .5, FS), (1.5, .5, E5), (2, .5, E5), (2.5, .5, FS), (3, .5, GS), (3.5, .5, GS),
              (4, .5, FS), (4.5, .5, FS), (5, .5, E5), (5.5, 1.75, CS), (7.5, .5, A5)],
        "B": [(0, .5, A5), (.5, .5, A5), (1, .5, A5), (1.5, .5, A5), (2, .5, A5), (2.5, .5, A5), (3, .5, A5), (3.5, .5, GS),
              (4, .5, A5), (4.5, .5, GS), (5, .5, GS), (5.5, .5, FS), (6, 2.0, E5)]}


def hook(r0, lines, cut=None, transpose=0, last_pickup=True):
    ev = []
    for k, ln in enumerate(lines):
        pat = HOOK[ln] if (ln == "B" or last_pickup or k < len(lines) - 1) else HOOK[ln][:-1]
        for o, L, m in pat:
            b = 4 * (r0 + 2 * k) + o
            if cut is not None and b >= cut - 0.05:
                continue
            ev.append([b, min(L, cut - b) if cut else L, m + transpose, k])
    return ev


out = {
    "kicks": [u(t) for t in A["kick_hits"]],
    "crashes": [4 * r for r in (4, 22, 30, 38, 50, 54, 58, 62, 66, 70, 78, 86, 90, 94, 98, 102, 106, 110, 114, 122)],
    "impacts": [4 * r for r in (22, 50, 70, 94, 122)],
    "pings": [0, 8, 296, 304, 480],
    "chops": [[-0.28, 5.58, "hook"], [183.72, 5.58, "hook"], [188, 2.38, "lb"], [190, 2.38, "lb"], [192, 2.38, "lb"],
              [194, 0.5, "st"], [194.5, 0.5, "st"], [195, 0.5, "st"], [195.5, 0.5, "st"],
              [196, 0.25, "st"], [196.25, 0.25, "st"], [196.5, 0.25, "st"], [196.75, 0.25, "st"], [197, 0.25, "st"],
              [197.25, 0.25, "st"], [197.5, 0.25, "st"], [197.75, 0.25, "st"], [198, 0.53, "luft"],
              [206.55, 2.38, "lb"], [222.55, 2.38, "lb"], [276, 2.0, "stutter"], [390.55, 2.38, "lb"], [398.55, 2.38, "lb"],
              [406.55, 2.38, "lb"], [472, 3.6, "von99"], [488.1, 2.38, "lb"]],
    "lead": hook(50, "ABAB", cut=4 * 57 + 3) + hook(66, "AB", cut=4 * 69 + 2),
    "lead_final": hook(94, "ABAB", cut=4 * 101 + 3.5) + hook(110, "A", cut=4 * 111 + 1.5),
    "piano": hook(0, "AB", cut=16, transpose=-12) + hook(78, "ABAB", transpose=-12)
             + hook(114, "AB", cut=4 * 117 + 3, transpose=-12) + hook(118, "A", cut=480, transpose=-12, last_pickup=False),
    "tape_stop": [278, 279.6],
    "breaths": [[196, 200], [372, 376]],
}
Path("luftballons-lyricvideo/music.json").write_text(json.dumps(out))
print({k: len(v) for k, v in out.items()})
