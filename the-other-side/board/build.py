#!/usr/bin/env python3
"""Baut the-other-side/index.html.

Quellen:
  docs/storyboard.md     Szenentext, Akte, Zeiten, Vorgaben (die Fassung des Storyboards)
  board/keyframes.json   Schlüsselbilder, Motive, Hinweise, v2-Timing (Vorschläge)
  board/template.html    Layout, Zeitstrahl und Zeichnung der Schlüsselbilder

Aufruf:  python3 the-other-side/board/build.py
Das Ergebnis ist eine einzelne HTML-Datei ohne lokale Abhängigkeiten.
"""
import html
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
TIME = r"\((\d+:\d\d)[–-](\d+:\d\d)\)"
SHOTS = {"T": "Totale", "HT": "Halbtotale", "A": "Amerikanisch", "HN": "Halbnah",
         "N": "Nah", "G": "Groß", "D": "Detail / Insert"}


def minutes(t):
    m, s = t.split(":")
    return int(m) + int(s) / 60


def fmt(m):
    return f"{int(round(m)):02d}:00"


def inline(text):
    """Escape, then turn **x** into <strong>x</strong>."""
    t = html.escape(text, quote=False)
    return re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)


def parse(md):
    meta, acts, scenes, vorgaben = [], [], [], []
    cur, section, para = None, None, []

    def flush():
        if para and cur is not None:
            cur["paras"].append(list(para))
        para.clear()

    for ln in md.splitlines():
        if ln.startswith("### "):
            flush()
            m = re.match(r"### Szene (\d+) – (.+?) " + TIME + r"\s*$", ln)
            if not m:
                sys.exit(f"Szenenkopf nicht lesbar: {ln}")
            cur = {"n": int(m[1]), "title": m[2], "v1": [minutes(m[3]), minutes(m[4])],
                   "act": len(acts) - 1, "paras": []}
            scenes.append(cur)
        elif ln.startswith("## "):
            flush()
            cur = None
            m = re.match(r"## (.+?) " + TIME + r"\s*$", ln)
            if m:
                acts.append({"name": m[1], "v1": [minutes(m[2]), minutes(m[3])]})
                section = "act"
            else:
                section = "vorgaben" if "Vorgaben" in ln else None
        elif ln.startswith("# "):
            section = "head"
        elif section == "head" and ln.startswith("|"):
            cells = [c.strip() for c in ln.strip().strip("|").split("|")]
            if len(cells) == 2 and cells[0] and not set(cells[0]) <= set("-"):
                meta.append(cells)
        elif section == "vorgaben" and ln.startswith("- "):
            vorgaben.append(ln[2:].strip())
        elif ln.strip() in ("", "---"):
            flush()
        elif cur is not None:
            para.append(ln)
    flush()
    return meta, acts, scenes, vorgaben


def render_paras(paras):
    out = []
    for p in paras:
        if p[0].startswith(">"):
            for raw in p:
                t = raw[1:].strip()
                if not t:
                    continue
                m = re.match(r"\*\*(.+?):\*\*\s*(.+)$", t)
                if m:
                    out.append(f'<p class="dl"><span class="who">{html.escape(m[1])}</span>'
                               f'<span class="line">{inline(m[2])}</span></p>')
                else:
                    out.append(f'<p class="dl"><span class="line">{inline(t)}</span></p>')
        else:
            out.append(f"<p>{inline(' '.join(x.strip() for x in p))}</p>")
    return "\n".join(out)


def check(acts, scenes, kf):
    errs = []
    if [s["n"] for s in scenes] != list(range(1, len(scenes) + 1)):
        errs.append("Szenennummern nicht fortlaufend")
    if [s["n"] for s in kf["scenes"]] != [s["n"] for s in scenes]:
        errs.append("keyframes.json passt nicht zu den Szenen im Storyboard")
    if len(kf["acts"]) != len(acts) or len(kf["acts_v2"]) != len(acts):
        errs.append("Anzahl der Akte passt nicht")
    for key in ("v1", "v2"):
        spans = sorted((s[key] for s in scenes), key=lambda x: x[0])
        t = 0
        for a, b in spans:
            if abs(a - t) > 1e-6 or b <= a:
                errs.append(f"{key}: Lücke oder Überlappung bei {fmt(a)}")
            t = b
        if abs(t - scenes[-1]["v1"][1]) > 1e-6 and key == "v1":
            errs.append("v1 endet nicht mit der letzten Szene")
    motive = {k for k, _ in kf["motive"]}
    for s in kf["scenes"]:
        bad = set(s["motive"]) - motive
        if bad:
            errs.append(f"Sz. {s['n']}: unbekannte Motive {sorted(bad)}")
        if s["shot"] not in SHOTS:
            errs.append(f"Sz. {s['n']}: unbekannte Einstellung {s['shot']}")
    return errs


def main():
    md = (ROOT / "docs/storyboard.md").read_text(encoding="utf-8")
    kf = json.loads((ROOT / "board/keyframes.json").read_text(encoding="utf-8"))
    tpl = (ROOT / "board/template.html").read_text(encoding="utf-8")
    meta, acts, scenes, vorgaben = parse(md)

    by_n = {s["n"]: s for s in kf["scenes"]}
    for s in scenes:
        s["v2"] = by_n[s["n"]]["v2"]
    for a, info, v2 in zip(acts, kf["acts"], kf["acts_v2"]):
        a.update(info)
        a["v2"] = v2
    total = acts[-1]["v1"][1]

    errs = check(acts, scenes, kf)
    if len(kf["vorgaben_stand"]) != len(vorgaben):
        errs.append("vorgaben_stand passt nicht zur Zahl der Vorgaben")
    if errs:
        sys.exit("Fehler:\n- " + "\n- ".join(errs))

    motiv_label = dict(kf["motive"])

    # header facts
    facts = "\n".join(f"      <dt>{html.escape(k)}</dt><dd>{html.escape(v)}</dd>" for k, v in meta)
    meta_html = f'    <dl class="facts">\n{facts}\n    </dl>'

    # section links
    nav = "\n".join(f'  <a href="#{a["id"]}">{html.escape(a["label"])}</a>' for a in acts)
    nav += '\n  <a href="#durchsicht">Durchsicht</a>'

    # storyboard rows
    board = []
    for ai, a in enumerate(acts):
        sc = [s for s in scenes if s["act"] == ai]
        length = a["v1"][1] - a["v1"][0]
        board.append(
            f'<section class="act" id="{a["id"]}" aria-labelledby="{a["id"]}-h">\n'
            f'<div class="acthead"><h2 id="{a["id"]}-h">{html.escape(a["label"])} '
            f'<em>{html.escape(a["title"])}</em></h2>'
            f'<p>{fmt(a["v1"][0])}–{fmt(a["v1"][1])} · {length:.0f} min · Sz. {sc[0]["n"]}–{sc[-1]["n"]}</p></div>')
        for s in sc:
            k = by_n[s["n"]]
            mot = "".join(f"<li>{html.escape(motiv_label[m])}</li>" for m in k["motive"])
            note = ""
            if k.get("hinweis"):
                ref = f' <span>Durchsicht {html.escape(k["ref"])}</span>' if k.get("ref") else ""
                note = f'<p class="note"><b>Hinweis:</b> {html.escape(k["hinweis"])}{ref}</p>'
            board.append(f'''<article class="sz" id="sz-{s["n"]}">
 <figure class="pic">
  <div class="frame" data-n="{s["n"]}" role="img" aria-label="Schlüsselbild Szene {s["n"]}: {html.escape(k["bild"])}"></div>
  <figcaption>{html.escape(k["bild"])}</figcaption>
  <dl class="kf"><dt>Einstellung</dt><dd>{SHOTS[k["shot"]]}</dd><dt>Kamera</dt><dd>{html.escape(k["kamera"])}</dd><dt>Licht</dt><dd>{html.escape(k["licht"])}</dd><dt>Ton</dt><dd>{html.escape(k["ton"])}</dd></dl>
 </figure>
 <div class="txt">
  <h3><span class="no">Sz. {s["n"]}</span>{html.escape(s["title"])}</h3>
  <p class="where"><span class="when" data-n="{s["n"]}">{fmt(s["v1"][0])}–{fmt(s["v1"][1])}</span> · {html.escape(k["ort"])} · {html.escape(k["zeit"])}</p>
  <div class="body">
{render_paras(s["paras"])}
  </div>
  {f'<ul class="mot" aria-label="Motive">{mot}</ul>' if mot else ""}
  {note}
 </div>
</article>''')
        board.append("</section>")

    # review section
    items = []
    for b in kf["baustellen"]:
        chips = "".join(f'<a class="chip" href="#sz-{n}">Sz. {n}</a>' for n in b["s"])
        items.append(f'<li><h3>{html.escape(b["t"])}</h3><p>{html.escape(b["d"])}</p>'
                     f'<div class="chips">{chips}</div></li>')
    rows = []
    for v, (stand, befund) in zip(vorgaben, kf["vorgaben_stand"]):
        cls = {"erfüllt": " ok", "gefährdet": " bad"}.get(stand, "")
        rows.append(f'<tr><td data-l="Vorgabe">{inline(v)}</td><td data-l="Stand"><span class="st{cls}">{html.escape(stand)}</span></td>'
                    f'<td data-l="Befund">{html.escape(befund)}</td></tr>')
    durchsicht = f'''<section class="band" id="durchsicht" aria-labelledby="ds-h">
 <div class="wrap">
  <h2 id="ds-h">Durchsicht</h2>
  <p class="lede">Ausführlich, mit Setup-und-Payoff-Tabelle, Vorschlag für Stammbaum und Figuren und dem vollständigen Timing v2, im Repository unter the-other-side/docs/dramaturgie.md.</p>
  <div class="ds">
  <div>
  <h2>Fünf Baustellen, nach Schaden sortiert</h2>
  <ol class="bs">
{chr(10).join(items)}
  </ol>
  </div>
  <div>
  <h2>Prüfung gegen die eigenen Vorgaben</h2>
  <div class="scroll">
  <table class="stack">
   <thead><tr><th>Vorgabe</th><th>Stand</th><th>Befund</th></tr></thead>
   <tbody>
{chr(10).join(rows)}
   </tbody>
  </table>
  </div>
  </div>
  </div>
 </div>
</section>'''

    data = {
        "T": total,
        "motive": kf["motive"],
        "acts": [{"id": a["id"], "label": a["label"], "title": a["title"], "v1": a["v1"], "v2": a["v2"]} for a in acts],
        "scenes": [{"n": s["n"], "title": s["title"], "v1": s["v1"], "v2": s["v2"],
                    "motive": by_n[s["n"]]["motive"], "light": by_n[s["n"]]["light"],
                    "frame": by_n[s["n"]]["frame"]} for s in scenes],
    }
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    out = (tpl.replace("{{META}}", meta_html)
              .replace("{{ACTNAV}}", nav)
              .replace("{{BOARD}}", "\n".join(board))
              .replace("{{DURCHSICHT}}", durchsicht)
              .replace("/*DATA*/null", js))
    for marker in ("{{", "/*DATA*/"):
        if marker in out:
            sys.exit(f"Platzhalter übrig: {marker}")
    (ROOT / "index.html").write_text(out, encoding="utf-8")
    print(f"index.html: {len(scenes)} Szenen, {len(acts)} Teile, {total:.0f} min, {len(out) // 1024} KB")


if __name__ == "__main__":
    main()
