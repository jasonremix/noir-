"""Draft lyric sheet in remix time from the remix pipeline's own data (no second separation needed).

    python3 luftballons-lyricvideo/tools/draft_lyrics.py

Reads 99-luftballons-hardstyle/work/{words.json, warp.json, arrangement.json} (local, gitignored): Whisper word
times on the original, the warp maps and the vocal takes. Each sung word inside a take is moved to remix time
(take start + offset in the warped stem). Writes luftballons-lyricvideo/docs/lyrics.txt (align.py format:
'@ t0 t1 name' windows, one sung line per row; local, gitignored) and copies the dry vocal bus to
audio/stems/vocals.wav for the forced alignment. Fix the sheet by ear before align.py.
"""
import json, re, shutil
from pathlib import Path
import numpy as np

P = Path("99-luftballons-hardstyle")
F = Path("luftballons-lyricvideo")
src = (P / "warp.py").read_text().split("def warp(job)")[0]
ns = {"__file__": str(P / "warp.py")}
import os
cwd = os.getcwd(); os.chdir(P); exec(src, ns); R = ns["regions"](); os.chdir(cwd)
A = json.load(open(P / "work/arrangement.json"))
W = [w for seg in json.load(open(P / "work/words.json")) for w in seg["words"]]
NAMES = ["intro verse", "verse", "build", "drop 1", "breakdown", "build 2", "final drop a", "final drop b", "final drop c"]


def spoken(w):
    t = re.sub(r"[^\wäöüÄÖÜß']", "", w)
    if re.fullmatch(r"99", t):
        return w.strip() + "|neun_und_neunzig"
    low = t.lower()
    if re.search(r"[äöüß]", low):
        return w.strip() + "|" + low.replace("ä", "a").replace("ö", "o").replace("ü", "u").replace("ß", "ss")
    return w.strip()


out = ["# draft from Whisper word times moved through the takes into remix time; fix by ear, then align.py",
       "# spoken forms: word|spoken_form (umlauts romanized, 99 spelled out)"]
for k, (tag, s0, s1, at) in enumerate(A["takes"]):
    st, s, d, _ = R[tag]
    lo, hi = s[1] - 3, s[-1] + 3
    ws = []
    for w in W:
        if not (lo <= w["s"] <= hi):
            continue
        a, b = float(np.interp(w["s"], s, d)), float(np.interp(w["e"], s, d))
        if a >= s0 - 0.05 and b <= s1 + 0.3 and a < s1:
            ws.append((at + a - s0, at + b - s0, w["w"]))
    if not ws:
        continue
    lines, cur = [], [ws[0]]
    for prev, w in zip(ws, ws[1:]):
        if w[0] - prev[1] > 0.45 or len(cur) >= 7:
            lines.append(cur); cur = [w]
        else:
            cur.append(w)
    lines.append(cur)
    win, wt0 = [], None
    for ln in lines:                                  # windows of <= ~16 s, cut between lines
        if wt0 is None:
            wt0 = ln[0][0]
        if ln[-1][1] - wt0 > 16 and win:
            out.append(f"@ {max(0, wt0 - 0.4):.2f} {win[-1][-1][1] + 0.4:.2f} {NAMES[k]}")
            out += [" ".join(spoken(x[2]) for x in l) for l in win]
            win, wt0 = [], ln[0][0]
        win.append(ln)
    out.append(f"@ {max(0, wt0 - 0.4):.2f} {win[-1][-1][1] + 0.4:.2f} {NAMES[k]}")
    out += [" ".join(spoken(x[2]) for x in l) for l in win]
(F / "docs").mkdir(exist_ok=True)
(F / "docs/lyrics.txt").write_text("\n".join(out) + "\n")
(F / "audio/stems").mkdir(parents=True, exist_ok=True)
shutil.copy(P / "work/bus_vox.wav", F / "audio/stems/vocals.wav")
print(f"{sum(1 for l in out if l.startswith('@'))} windows, {sum(1 for l in out if l and l[0] not in '#@')} lines")
