#!/usr/bin/env python3
"""Untertitel und Gegenprobe für die fertigen Selects.

1. Jeder Select (audio/selects/*.wav) wird neu transkribiert, mit Wortzeiten im Zeitraster des Selects.
2. Die gehörten Wörter werden gegen das geprüfte Transkript der Originalaufnahme ausgerichtet
   (inkl. der Korrekturen aus build_selects.CORRECTIONS, z. B. "SoundCloud").
   Der Text kommt aus dem geprüften Transkript, die Zeiten aus dem Select.
3. Ausgabe: transkripte/selects_srt/<ID>.srt, Text und Abweichungen in transkripte/selects.json.
   Abweichungen zwischen Gehörtem und geprüftem Text werden protokolliert (Gegenprobe gegen
   angeschnittene Wörter).

Aufruf (aus jason-remix-doku/):  python3 scripts/transcribe_selects.py   (nach build_selects.py)
"""
import difflib
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from faster_whisper import WhisperModel

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_selects as B  # noqa: E402

ROOT = B.ROOT


def key(t):
    return re.sub(r"[^\wäöüß]", "", t.lower())


def load(p):
    raw = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", str(p), "-f", "s16le", "-ac", "1",
                          "-ar", "16000", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0


def align(heard, source):
    """Geprüften Text (source) auf die Zeiten des Gehörten (heard) legen."""
    hk, sk = [key(w["text"]) for w in heard], [key(w["text"]) for w in source]
    ops = difflib.SequenceMatcher(a=sk, b=hk, autojunk=False).get_opcodes()
    out, notes = [], []
    for n, (op, i1, i2, j1, j2) in enumerate(ops):
        if op == "equal":
            for i, j in zip(range(i1, i2), range(j1, j2)):
                out.append({**heard[j], "text": source[i]["text"]})
        elif op == "replace":
            t0, t1 = heard[j1]["start"], heard[j2 - 1]["end"]
            k = i2 - i1
            for m, i in enumerate(range(i1, i2)):
                out.append({"start": t0 + (t1 - t0) * m / k, "end": t0 + (t1 - t0) * (m + 1) / k,
                            "text": source[i]["text"]})
            notes.append(("gehört statt geprüft", " ".join(w["text"] for w in heard[j1:j2]),
                          " ".join(w["text"] for w in source[i1:i2])))
        elif op == "delete":
            # geprüfte Wörter ohne Entsprechung: am Rand = liegen außerhalb des Selects
            if 0 < n < len(ops) - 1:
                t = out[-1]["end"] if out else 0.0
                for i in range(i1, i2):
                    out.append({"start": t, "end": t + 0.2, "text": source[i]["text"]})
                notes.append(("nicht erkannt, aus Transkript ergänzt", "",
                              " ".join(w["text"] for w in source[i1:i2])))
        elif op == "insert":
            for j in range(j1, j2):
                out.append(heard[j])
            notes.append(("nur gehört, nicht im Transkript", " ".join(w["text"] for w in heard[j1:j2]), ""))
    out.sort(key=lambda w: w["start"])
    return out, notes


def main():
    model = WhisperModel("large-v3", device="cpu", compute_type="int8", cpu_threads=4)
    data = json.load(open(ROOT / "transkripte" / "selects.json"))
    B.OUT_SRT.mkdir(parents=True, exist_ok=True)
    source_words = {k: B.words_of(k) for k in B.SOURCES}
    for s in data["selects"]:
        segs, _ = model.transcribe(load(ROOT / "audio" / "selects" / f"{s['id']}.wav"), language="de",
                                   beam_size=5, word_timestamps=True, condition_on_previous_text=False,
                                   vad_filter=False)
        heard = [{"start": w.start, "end": w.end, "text": w.word.strip()} for g in segs for w in g.words]
        window = [w for w in source_words[s["src"]] if w["end"] > s["in"] - 0.6 and w["start"] < s["out"] + 0.6]
        words, notes = align(heard, window)
        B.write_srt(B.OUT_SRT / f"{s['id']}.srt", B.cues(words))
        s["text"] = " ".join(w["text"] for w in words)
        s["gegenprobe"] = notes
        print(f"{s['id']:11s} {len(words):3d} Wörter  {notes}", flush=True)
    json.dump(data, open(ROOT / "transkripte" / "selects.json", "w"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
