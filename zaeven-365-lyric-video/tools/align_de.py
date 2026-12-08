# /// script
# requires-python = ">=3.10,<3.13"
# dependencies = ["torch==2.5.1", "torchaudio==2.5.1", "transformers==4.46.3", "soundfile", "numpy<2", "scipy"]
# [[tool.uv.index]]
# name = "pytorch-cpu"
# url = "https://download.pytorch.org/whl/cpu"
# explicit = true
# [tool.uv.sources]
# torch = { index = "pytorch-cpu" }
# torchaudio = { index = "pytorch-cpu" }
# ///
"""German word timing for the lyric sheet (stands in for the skill's align.py, whose MMS model is
romanised: it drops ä/ö/ü/ß, and its download host is not reachable from the build container).

Acoustic model: jonatasgrosman/wav2vec2-large-xlsr-53-german (CTC, 20 ms frames, a-z äöü), local
folder MODEL. Vocal: audio/stems/vocals.wav from tools/separate.py.

    uv run tools/align_de.py survey MODEL [t0 t1]   greedy transcript per 6 s window (what is sung where)
    uv run tools/align_de.py align MODEL             docs/lyrics.txt -> lyrics.json (+ check printout)
    uv run tools/align_de.py cand MODEL FILE         rank alternative readings ('@ t0 t1' + one per row)

lyrics.txt: '@ t0 t1 name' opens a window (5-20 s); one sung line per row; 'word|spoken form' for
a word whose spelling the model can't read (underscores = spaces).
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
import torchaudio.functional as AF
from scipy.signal import resample_poly
from transformers import Wav2Vec2ForCTC

FILM = Path(__file__).resolve().parents[1]
mode, MODEL = sys.argv[1], sys.argv[2]
vocab = json.loads((Path(MODEL) / "vocab.json").read_text())
inv = {v: k for k, v in vocab.items()}
model = Wav2Vec2ForCTC.from_pretrained(MODEL).eval()
torch.set_num_threads(4)

y, sr = sf.read(FILM / "audio" / "stems" / "vocals.wav")
y = y.mean(axis=1) if y.ndim > 1 else y
v16 = resample_poly(y, 160, sr // 100).astype(np.float32)
FR = 0.02


def emission(a, b):
    seg = v16[int(a * 16000):int(b * 16000)]
    seg = (seg - seg.mean()) / (seg.std() + 1e-7)
    with torch.inference_mode():
        lg = model(torch.from_numpy(seg)[None]).logits
    return torch.log_softmax(lg, dim=-1)[0]


def spoken(word):
    if "|" in word:
        word = word.split("|", 1)[1].replace("_", " ")
    w = word.lower().replace("ß", "ss").replace("’", "'")
    w = re.sub(r"[^a-zäöü' ]", " ", w)
    return [x.strip("'") for x in w.split() if x.strip("'")]


def greedy(em, a):
    ids = em.argmax(-1).tolist()
    out, prev, start = [], None, None
    words, cur = [], ""
    for i, k in enumerate(ids):
        if k != prev and k not in (0, 1, 2, 3):
            ch = inv[k]
            if ch == "|":
                if cur:
                    words.append((round(start, 2), cur)); cur = ""
            else:
                if not cur:
                    start = a + i * FR
                cur += ch
        prev = k
    if cur:
        words.append((round(start, 2), cur))
    return words


def survey():
    t0 = float(sys.argv[3]) if len(sys.argv) > 3 else 0.0
    t1 = float(sys.argv[4]) if len(sys.argv) > 4 else len(v16) / 16000
    a = t0
    while a < t1:
        b = min(a + 6.0, t1)
        seg = v16[int(a * 16000):int(b * 16000)]
        rms = float(np.sqrt(np.mean(seg ** 2))) if len(seg) else 0
        ws = greedy(emission(max(0, a - 0.5), b + 0.5), max(0, a - 0.5))
        ws = [w for w in ws if a <= w[0] < b]
        print(f"{a:6.1f}-{b:6.1f} rms {rms:.3f} | " + " ".join(f"{w}@{s:.1f}" for s, w in ws))
        a = b


def tokens(words):
    toks, owner = [], []
    for wi, w in enumerate(words):
        for part in spoken(w):
            if toks:
                toks.append(vocab["|"]); owner.append(-1)
            for ch in part:
                if ch in vocab:
                    toks.append(vocab[ch]); owner.append(wi)
    return toks, owner


def align_window(a, b, lines):
    em = emission(a, b)
    words = [w for ln in lines for w in ln.split()]
    toks, owner = tokens(words)
    tgt = torch.tensor([toks], dtype=torch.int32)
    ali, scores = AF.forced_align(em[None], tgt, blank=0)
    ali, scores = ali[0].tolist(), scores[0].exp().tolist()
    # token index per frame: walk the path
    spans = {}
    ti = -1
    prev = 0
    for f, k in enumerate(ali):
        if k != 0 and (k != prev or prev == 0):
            ti += 1
        if k != 0:
            wi = owner[ti]
            if wi >= 0:
                s = spans.setdefault(wi, [f, f, []])
                s[1] = f; s[2].append(scores[f])
        prev = k
    out, wi = [], 0
    for ln in lines:
        ws = []
        for w in ln.split():
            s = spans.get(wi)
            if s:
                ws.append({"w": w, "t0": round(a + s[0] * FR, 3), "t1": round(a + (s[1] + 1) * FR, 3),
                           "score": round(float(np.mean(s[2])), 3)})
            else:
                ws.append({"w": w, "t0": None, "t1": None, "score": 0})
            wi += 1
        out.append(ws)
    loss = -float(np.mean(np.log(np.maximum(1e-9, [x for x in scores]))))
    return out, loss


def read_sheet(path):
    blocks, cur = [], None
    for raw in Path(path).read_text().splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("@"):
            p = line[1:].split()
            cur = [float(p[0]), float(p[1]), " ".join(p[2:]), []]
            blocks.append(cur)
        else:
            cur[3].append(line)
    return blocks


def align():
    out = []
    for a, b, name, lines in read_sheet(FILM / "docs" / "lyrics.txt"):
        res, loss = align_window(a, b, lines)
        for ln, ws in zip(lines, res):
            for k, w in enumerate(ws):                # punctuation-only words ("—") ride on their neighbour
                if w["t0"] is None:
                    ref = ws[k - 1] if k else next(x for x in ws if x["t0"] is not None)
                    w["t0"] = w["t1"] = ref["t1"] if k else ref["t0"]
            ok = [w for w in ws if w["t0"] is not None]
            txt = " ".join(w["w"].split("|")[0] for w in ws)
            for w in ws:
                w["w"] = w["w"].split("|")[0]
            out.append({"text": txt, "section": name, "t0": ok[0]["t0"] if ok else None,
                        "t1": ok[-1]["t1"] if ok else None, "words": ws})
            short = [w["w"] for w in ws if w["t0"] is not None and w["t1"] - w["t0"] < 0.06]
            print(f"{name:10s} {out[-1]['t0']:7.2f}-{out[-1]['t1']:7.2f} loss {loss:.2f} "
                  f"min score {min([w['score'] for w in ws]):.2f}  {txt}" + (f"   CRUSHED: {short}" if short else ""))
    (FILM / "lyrics.json").write_text(json.dumps(
        {"source": "docs/lyrics.txt aligned to audio/stems/vocals.wav (wav2vec2-large-xlsr-53-german, CTC forced alignment)",
         "lines": out}, indent=1, ensure_ascii=False))
    print("->", FILM / "lyrics.json")


def cand():
    a = b = None
    rows = []
    for raw in Path(sys.argv[3]).read_text().splitlines():
        line = raw.strip()
        if line.startswith("@"):
            p = line[1:].split(); a, b = float(p[0]), float(p[1])
        elif line:
            rows.append(line)
    em = emission(a, b)
    res = []
    for r in rows:
        toks, _ = tokens(r.split())
        ali, sc = AF.forced_align(em[None], torch.tensor([toks], dtype=torch.int32), blank=0)
        lp = sc[0][ali[0] != 0]
        res.append((-float(lp.mean()), r))
    for l, r in sorted(res):
        print(f"{l:.3f}  {r}")


{"survey": survey, "align": align, "cand": cand}[mode]()
