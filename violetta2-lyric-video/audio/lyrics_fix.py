"""Hand fixes on lyrics.json after align.py (idempotent). Run: python3 audio/lyrics_fix.py

1:30 'Bunker, Bunker, Bunker, Bunker' is a processed chant: the CTC aligner scores it ~0 and pins the
first word to the window start. The vocal stem shows two syllable bursts per word on four beats
(90.36/90.61, 90.79/91.07, 91.29/91.53, 91.72/91.89); the words take those times.
"""
import json
from pathlib import Path

p = Path(__file__).resolve().parent.parent / "lyrics.json"
d = json.loads(p.read_text())
for L in d["lines"]:
    if L["text"].startswith("Bunker, Bunker"):
        for w, (a, b) in zip(L["words"], [(90.36, 90.70), (90.79, 91.16), (91.29, 91.62), (91.72, 91.89)]):
            w["t0"], w["t1"], w["fixed"] = a, b, "vocal-stem bursts"
        L["t0"], L["t1"] = L["words"][0]["t0"], L["words"][-1]["t1"]
p.write_text(json.dumps(d, indent=1, ensure_ascii=False))
print("lyrics.json: Bunker chant re-timed")
