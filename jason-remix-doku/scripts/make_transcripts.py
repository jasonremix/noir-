#!/usr/bin/env python3
"""Wortgetreue Transkripte der drei Originalaufnahmen (Zeitmarken = Originaldatei).

Schreibt transkripte/<Aufnahme>.txt: ein Satz pro Zeile mit Zeitmarke, Pausen ab 0,8 s als
"(Pause x,x s)", Versprecher und geprüfte unsichere Stellen in eckigen Klammern.
Zeitmarken stammen aus den Whisper-Wortzeiten (Genauigkeit etwa ±0,3 s); exakte Schnittpunkte
stehen in transkripte/selects.json.

Aufruf (aus jason-remix-doku/):  python3 scripts/make_transcripts.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_selects as B  # noqa: E402

# Wortgetreue Fassung: Korrekturen mit Kennzeichnung (Begründung im Audioarchiv)
VERBATIM = {
    ("A", 56.18): "war [Versprecher: Wort doppelt]",
    ("B", 33.10): "und",
    ("C", 18.70): "SoundCloud [geprüft; Maschine hörte „TikTok“]",
    ("C", 29.86): "mein", ("C", 30.02): "allererster",
    ("C", 30.68): "Song [geprüft, wahrscheinlich; Alternative „Single“]",
    ("C", 66.58): "Besonderes",
    ("C", 92.32): "wurden [sic]",
}


def tc(t):
    return f"{int(t // 60)}:{t % 60:04.1f}"


def main():
    for src, name in B.SOURCES.items():
        env = B.envelope(B.decode(B.ORIG / f"{name}.m4a"))
        # Pausen ab 0,8 s (pauses() nutzt MAX_PAUSE als Mindestlänge; hier vorübergehend feiner)
        old = B.MAX_PAUSE
        B.MAX_PAUSE = 0.8
        quiet = B.pauses(env, 0.3, len(env) * B.HOP - 0.3)
        B.MAX_PAUSE = old
        d = json.load(open(B.RAW / f"{name}.json"))
        words = []
        for seg in d["segments"]:
            for w in seg["words"]:
                text = VERBATIM.get((src, round(w["start"], 2)), w["word"].strip())
                if text.startswith("-") and words:
                    words[-1]["text"] += text
                    continue
                words.append({"start": w["start"], "end": w["end"], "text": text})
        lines, cur, cur_start = [], [], None
        pi = 0
        for i, w in enumerate(words):
            # Pause vor diesem Wort?
            while pi < len(quiet) and quiet[pi][1] <= w["end"] and (not cur or quiet[pi][0] >= cur[-1]["start"]):
                s, e = quiet[pi]
                if cur:
                    cur.append({"text": f"(Pause {e - s:.1f} s)".replace(".", ",")})
                pi += 1
            if not cur:
                cur_start = max(w["start"], quiet[pi - 1][1] if pi else 0.0)
            cur.append(w)
            if w["text"].endswith((".", "?", "!")):
                lines.append((cur_start, " ".join(x["text"] for x in cur)))
                cur = []
        if cur:
            lines.append((cur_start, " ".join(x["text"] for x in cur)))
        out = B.ROOT / "transkripte" / f"{name}.txt"
        with open(out, "w") as f:
            f.write(f"{name}.m4a – wortgetreues Transkript (geprüft)\n\n")
            for t, text in lines:
                f.write(f"[{tc(t)}] {text}\n")
        print(out.read_text())


if __name__ == "__main__":
    main()
