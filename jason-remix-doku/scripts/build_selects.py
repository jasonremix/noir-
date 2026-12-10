#!/usr/bin/env python3
"""Baut die O-Ton-Selects der Doku aus den drei Original-Sprachmemos.

Für jeden Select:
  1. Grenzen auf die leiseste Stelle in der Nähe gelegt (20-ms-Energiehüllkurve), damit kein Wort
     angeschnitten wird.
  2. Pausen über MAX_PAUSE innerhalb des Selects auf eine natürliche Länge gekürzt (Standard 0,55 s;
     einzelne bewusst längere Pausen siehe PAUSE_OVERRIDES). Die Atempause bleibt, nur die Leere fällt.
  3. Versprecher (DROPS) entfernt.
  4. Ausgabe: WAV 48 kHz / 24 Bit / mono, Dialogpegel -23 LUFS (EBU R128), Spitzen bei -2 dBTP begrenzt,
     Die Untertitel (SRT) erzeugt danach scripts/transcribe_selects.py direkt aus dem geschnittenen Audio.

Nichts wird umgestellt, zusammengesetzt oder umformuliert: jeder Select ist ein zusammenhängendes Stück
einer Aufnahme in Originalreihenfolge. Die Bedeutung der Aussagen bleibt unverändert.

Aufruf (aus jason-remix-doku/):  python3 scripts/build_selects.py
Benötigt: ffmpeg, numpy, die Originaldateien in audio/original/ (nicht im Repo, siehe README).
"""
import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
ORIG = ROOT / "audio" / "original"
RAW = ROOT / "transkripte" / "whisper_roh"
OUT_WAV = ROOT / "audio" / "selects"
OUT_SRT = ROOT / "transkripte" / "selects_srt"

SOURCES = {"A": "A_Anfaenge_2", "B": "B_Neue_Aufnahme", "C": "C_Veroeffentlichung"}

# Geprüfte Korrekturen der Maschinentranskription (Begründung: docs/01_audioarchiv.md, "Unsichere Stellen").
# Schlüssel: (Quelle, Wortbeginn laut Whisper) -> Text für Untertitel.
CORRECTIONS = {
    ("C", 18.70): "SoundCloud",
    ("C", 29.86): "mein", ("C", 30.02): "allererster", ("C", 30.68): "Song",
    ("C", 36.98): "Satz:", ("C", 37.52): "„Endlich", ("C", 39.60): "hören.“",
    ("C", 66.58): "Besonderes",
    ("C", 92.32): "wurde",
}
# Versprecher, die herausgeschnitten werden: (Quelle, von, bis) in Sekunden der Originaldatei.
DROPS = [("A", 56.17, 56.76)]  # "trotzdem war | war ich stolz": das erste "war" samt Stockung
# Wörter, die durch einen DROP entfallen (für die Untertitel)
DROPPED_WORDS = {("A", 56.18)}

MAX_PAUSE = 0.90     # s; längere Pausen werden gekürzt
PAUSE_TARGET = 0.55  # s; Standardlänge einer gekürzten Pause
# Bewusst länger gelassene Pausen: (Quelle, ungefährer Beginn der Pause) -> Ziellänge
PAUSE_OVERRIDES = {
    ("B", 33.2): 1.20,   # B3: Pause nach der ersten Aussage zur Kindheit, Gewicht der Aussage stehen lassen
    ("B", 40.8): 0.80,   # "zu einem Weg, ... mit diesen Gefühlen umzugehen"
    ("B", 87.7): 0.70,   # "Musik zu machen und ... genau dort begann"
}

# Selects: ID -> (Quelle, ungefährer Beginn, ungefähres Ende, Kapitel, Kurzinhalt)
SELECTS = {
    "A1": ("A", 0.00, 13.75, "03", "Kann mich an die erste Produktion nicht mehr genau erinnern"),
    "A2": ("A", 13.75, 25.40, "03", "Erst selbst gesungen, dann auf Remixe konzentriert"),
    "A3": ("A", 25.40, 42.50, "03", "Kein Equipment, keine Programme, kein Studio: alles mit dem Handy"),
    "A4": ("A", 42.50, 60.80, "03", "Klang noch nicht professionell, trotzdem stolz"),
    "A5": ("A", 60.80, 80.17, "03", "Nicht perfekt, sondern etwas Eigenes"),
    "B1": ("B", 0.00, 14.20, "02", "Die Reise begann früh: zwölf Jahre alt"),
    "B2": ("B", 14.20, 24.40, "01", "Hätte nie gedacht, dass Musik so ein großer Teil meines Lebens wird"),
    "B3": ("B", 24.40, 52.20, "02", "Kindheit; Musik als Weg, mit Gefühlen umzugehen"),
    "B4": ("B", 52.20, 68.90, "02", "Selbst inspiriert, eigener Weg"),
    "B5": ("B", 68.90, 74.10, "01", "Von Anfang an ein Name: Jason Remix"),
    "B6": ("B", 74.10, 84.50, "02", "Keine großen Erwartungen"),
    "B7": ("B", 84.50, 95.616, "01", "Einfach angefangen, dort begann eine Geschichte"),
    "C1": ("C", 0.00, 14.45, "04", "Alles begann auf TikTok"),
    "C2": ("C", 14.45, 26.30, "04", "2022 YouTube und SoundCloud, später Spotify"),
    "C3": ("C", 26.30, 34.53, "04", "Der erste Song online, die ersten Streams"),
    "C4": ("C", 34.53, 40.60, "04", "„Endlich will mich jemand hören.“"),
    "C5": ("C", 40.60, 52.08, "04", "Aus ersten Zuhörern wird eine Community"),
    "C6": ("C", 52.08, 70.90, "05", "Unterschiedliche Reaktionen, Musik löst etwas aus"),
    "C7": ("C", 70.90, 100.778, "05", "Schon in der Schulzeit klar: weitermachen, mehr als ein Hobby"),
}
# Zusätzlich je Aufnahme eine komplette, bereinigte Fassung (gleiche Regeln, ohne Aufteilung)
FULL = {"A_komplett": "A", "B_komplett": "B", "C_komplett": "C"}

SR = 24000
HOP = 0.01  # s, Raster der Energiehüllkurve
FADE = 0.012
TARGET_LUFS = -23.0
TRUE_PEAK_DB = -2.0


def decode(path):
    raw = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", str(path), "-f", "s16le",
                          "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0


def envelope(x):
    n = int(HOP * SR)
    frames = len(x) // n
    rms = np.sqrt(np.mean(x[: frames * n].reshape(frames, n) ** 2, axis=1))
    return 20 * np.log10(rms + 1e-9)


def snap(env, t, radius=0.35):
    """Leiseste Stelle (Mitte eines 60-ms-Fensters) um t herum."""
    a = max(0, int((t - radius) / HOP))
    b = min(len(env) - 6, int((t + radius) / HOP))
    if b <= a:
        return t
    win = np.convolve(env, np.ones(6) / 6, mode="same")
    i = a + int(np.argmin(win[a:b]))
    return round(i * HOP, 3)


def pauses(env, a, b, thr=-50.0):
    """Stille-Abschnitte (unter thr dB) länger als MAX_PAUSE zwischen a und b."""
    out, start = [], None
    for i in range(int(a / HOP), min(len(env), int(b / HOP))):
        quiet = env[i] < thr
        if quiet and start is None:
            start = i
        elif not quiet and start is not None:
            if (i - start) * HOP > MAX_PAUSE:
                out.append((start * HOP, i * HOP))
            start = None
    return out


def trim(env, a, b, thr=-45.0, pre=0.20, post=0.40):
    """Stille am Anfang/Ende auf kurzen Vor-/Nachlauf kürzen (Atem und Ausklang bleiben)."""
    loud = [i for i in range(int(a / HOP), min(len(env), int(b / HOP))) if env[i] > thr]
    if not loud:
        return a, b
    return max(a, loud[0] * HOP - pre), min(b, (loud[-1] + 1) * HOP + post)


def keep_ranges(src, env, a, b):
    a, b = snap(env, a) if a > 0 else 0.0, snap(env, b) if b < len(env) * HOP - 0.4 else len(env) * HOP
    a, b = trim(env, a, b)
    cuts = []  # Bereiche, die entfallen
    for s, e in pauses(env, a + 0.05, b - 0.05):
        target = PAUSE_TARGET
        for (q, t0), tgt in PAUSE_OVERRIDES.items():
            if q == src and abs(t0 - s) < 0.6:
                target = tgt
        cuts.append((s + 0.45 * target, e - 0.55 * target))
    cuts += [(s, e) for q, s, e in DROPS if q == src and a < s < b]
    cuts.sort()
    ranges, cur = [], a
    for s, e in cuts:
        ranges.append((round(cur, 3), round(s, 3)))
        cur = e
    ranges.append((round(cur, 3), round(b, 3)))
    return [(s, e) for s, e in ranges if e - s > 0.05]


def render(src_path, ranges, out_path):
    parts, labels = [], []
    for i, (s, e) in enumerate(ranges):
        d = e - s
        parts.append(f"[0:a]atrim={s}:{e},asetpts=PTS-STARTPTS,afade=t=in:d={FADE},"
                     f"afade=t=out:st={d - FADE:.3f}:d={FADE}[p{i}]")
        labels.append(f"[p{i}]")
    graph = ";".join(parts) + ";" + "".join(labels) + f"concat=n={len(labels)}:v=0:a=1[cat]"
    tmp = out_path.with_suffix(".tmp.wav")
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(src_path), "-filter_complex", graph,
                    "-map", "[cat]", "-ar", "48000", "-c:a", "pcm_s24le", str(tmp)], check=True)
    meas = subprocess.run(["ffmpeg", "-nostdin", "-i", str(tmp), "-af", "ebur128", "-f", "null", "-"],
                          capture_output=True, text=True).stderr
    integrated = float(meas.rsplit("I:", 1)[1].split("LUFS")[0])
    gain = TARGET_LUFS - integrated
    lim = 10 ** (TRUE_PEAK_DB / 20)
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(tmp), "-af",
                    f"volume={gain:.2f}dB,alimiter=limit={lim:.4f}:attack=2:release=60:level=false",
                    "-ar", "48000", "-c:a", "pcm_s24le", str(out_path)], check=True)
    tmp.unlink()
    return gain


def words_of(src):
    d = json.load(open(RAW / f"{SOURCES[src]}.json"))
    out = []
    for seg in d["segments"]:
        for w in seg["words"]:
            key = (src, round(w["start"], 2))
            if key in DROPPED_WORDS:
                continue
            text = CORRECTIONS.get(key, w["word"].strip())
            if text.startswith("-") and out:  # "Streaming" + "-Plattformen" -> ein Wort
                out[-1]["text"] += text
                out[-1]["end"] = w["end"]
                continue
            out.append({"start": w["start"], "end": w["end"], "text": text})
    return out


LINE = 42
CONJ = {"und", "aber", "oder", "sondern", "denn", "dass", "weil", "als"}


def two_lines(text):
    """Bestmöglicher Umbruch in höchstens zwei Zeilen à LINE Zeichen, sonst None."""
    if len(text) <= LINE:
        return text
    spaces = [k for k, c in enumerate(text) if c == " "]
    ok = [k for k in spaces if k <= LINE and len(text) - k - 1 <= LINE]
    if not ok:
        return None
    after_comma = [k for k in ok if text[k - 1] == ","]
    k = min(after_comma or ok, key=lambda p: abs(p - len(text) / 2))
    return text[:k] + "\n" + text[k + 1:]


def cues(words, max_dur=7.0):
    """Untertitel-Blöcke: max. 2 Zeilen à 42 Zeichen, max. 7 s; Trennung bevorzugt an Satzende,
    sonst nach einem Komma oder vor einer Konjunktion in der zweiten Blockhälfte."""
    blocks, cur = [], []
    for w in words:
        text = " ".join(x["text"] for x in cur + [w])
        if cur and (two_lines(text) is None or w["end"] - cur[0]["start"] > max_dur):
            half = len(cur) // 2
            commas = [k + 1 for k, x in enumerate(cur) if x["text"].endswith(",") and k >= half]
            conj = [k for k, x in enumerate(cur) if x["text"].lower() in CONJ and k > half]
            cut = commas[-1] if commas else (conj[-1] if conj else len(cur))
            blocks.append(cur[:cut])
            cur = cur[cut:]
        cur.append(w)
        if w["text"][-1] in ".!?:“" and len(" ".join(x["text"] for x in cur)) > 20:
            blocks.append(cur)
            cur = []
    if cur:
        blocks.append(cur)
    out = []
    for i, b in enumerate(blocks):
        start = b[0]["start"]
        # Standzeit: bis kurz vor den nächsten Untertitel, höchstens 1 s über das letzte Wort hinaus
        end = max(b[-1]["end"] + 1.0, start + 1.0)
        if i + 1 < len(blocks):
            end = min(end, blocks[i + 1][0]["start"] - 0.08)
        end = min(end, start + max_dur)
        text = " ".join(x["text"] for x in b)
        out.append((start, end, two_lines(text) or text))
    return out


def ts(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def write_srt(path, items):
    with open(path, "w") as f:
        for i, (s, e, t) in enumerate(items, 1):
            f.write(f"{i}\n{ts(s)} --> {ts(e)}\n{t}\n\n")


def tc(t):
    return f"{int(t // 60)}:{t % 60:05.2f}"


def main():
    OUT_WAV.mkdir(parents=True, exist_ok=True)
    cache = {k: decode(ORIG / f"{v}.m4a") for k, v in SOURCES.items()}
    envs = {k: envelope(x) for k, x in cache.items()}
    jobs = dict(SELECTS)
    for name, src in FULL.items():
        jobs[name] = (src, 0.0, len(cache[src]) / SR, "-", "komplette Aufnahme, bereinigt")
    report = []
    for sid, (src, a, b, chap, label) in jobs.items():
        ranges = keep_ranges(src, envs[src], a, b)
        gain = render(ORIG / f"{SOURCES[src]}.m4a", ranges, OUT_WAV / f"{sid}.wav")
        dur = sum(e - s for s, e in ranges)
        report.append({"id": sid, "src": src, "source": SOURCES[src] + ".m4a", "in": ranges[0][0],
                       "out": ranges[-1][1], "source_span": round(ranges[-1][1] - ranges[0][0], 2),
                       "duration": round(dur, 2), "removed": round(ranges[-1][1] - ranges[0][0] - dur, 2),
                       "keep": ranges, "chapter": chap, "label": label, "gain_db": round(gain, 1)})
        print(f"{sid:11s} {tc(ranges[0][0])}–{tc(ranges[-1][1])}  {dur:6.2f} s  "
              f"(-{report[-1]['removed']:.2f} s)  Kap {chap}")
    json.dump({"selects": report}, open(ROOT / "transkripte" / "selects.json", "w"),
              ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
