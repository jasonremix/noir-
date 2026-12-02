#!/usr/bin/env python3
"""Baut die beiden Storyboard-Seiten von The Other Side.

  index.html       Fassung 1 (docs/storyboard.md) mit den Hinweisen der Durchsicht,
                   Zeitstrahl umschaltbar zwischen v1 und dem Timing-Vorschlag v2
  fassung-2.html   Fassung 2 (docs/storyboard-fassung-2.md) mit dem, was neu ist,
                   Zeitstrahl umschaltbar zwischen der Lage in Fassung 1 und in Fassung 2

Weitere Quellen:
  board/keyframes.json   Schlüsselbilder, Motive, Hinweise, Änderungen (Vorschläge)
  board/template.html    Layout, Zeitstrahl und Zeichnung der Schlüsselbilder

Aufruf:  python3 the-other-side/board/build.py
Jede Seite ist eine einzelne HTML-Datei ohne lokale Abhängigkeiten.
"""
import copy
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
    """Escape, then turn **x** into <strong>x</strong> and `x` into <code>x</code>."""
    t = html.escape(text, quote=False)
    t = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", t)
    return re.sub(r"`(.+?)`", r"<code>\1</code>", t)


def parse(md):
    doc = {"meta": [], "acts": [], "scenes": [], "lists": {}}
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
            cur = {"n": int(m[1]), "title": m[2], "t": [minutes(m[3]), minutes(m[4])],
                   "act": len(doc["acts"]) - 1, "paras": []}
            doc["scenes"].append(cur)
        elif ln.startswith("## "):
            flush()
            cur = None
            m = re.match(r"## (.+?) " + TIME + r"\s*$", ln)
            if m:
                doc["acts"].append({"name": m[1], "t": [minutes(m[2]), minutes(m[3])]})
                section = None
            else:
                section = re.sub(r"^\d+\.\s*", "", ln[3:].strip())
                doc["lists"][section] = []
        elif ln.startswith("# "):
            section = "head"
        elif section == "head" and ln.startswith("|"):
            cells = [c.strip() for c in ln.strip().strip("|").split("|")]
            if len(cells) == 2 and cells[0] and not set(cells[0]) <= set("-"):
                doc["meta"].append(cells)
        elif section in doc["lists"] and ln.startswith("- "):
            doc["lists"][section].append(ln[2:].strip())
        elif ln.strip() in ("", "---"):
            flush()
        elif cur is not None:
            para.append(ln)
    flush()
    return doc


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


def check_times(scenes, key, total, label):
    errs, t = [], 0
    for a, b in sorted((s[key] for s in scenes), key=lambda x: x[0]):
        if abs(a - t) > 1e-6 or b <= a:
            errs.append(f"{label} {key}: Lücke oder Überlappung bei {fmt(a)}")
        t = b
    if abs(t - total) > 1e-6:
        errs.append(f"{label} {key}: endet bei {fmt(t)} statt {fmt(total)}")
    return errs


def vorgaben_table(vorgaben, stand):
    rows = []
    for v, (st, befund) in zip(vorgaben, stand):
        cls = {"erfüllt": " ok", "umgesetzt": " ok", "gefährdet": " bad"}.get(st, "")
        rows.append(f'<tr><td data-l="Vorgabe">{inline(v)}</td><td data-l="Stand"><span class="st{cls}">'
                    f'{html.escape(st)}</span></td><td data-l="Befund">{html.escape(befund)}</td></tr>')
    return f'''  <div class="scroll">
  <table class="stack">
   <thead><tr><th>Vorgabe</th><th>Stand</th><th>Befund</th></tr></thead>
   <tbody>
{chr(10).join(rows)}
   </tbody>
  </table>
  </div>'''


def render_page(tpl, page, doc, scenes, acts, kfs, total, motive):
    """scenes: list of dicts with n, title, act, paras, v1, v2. kfs: n -> keyframe dict."""
    motiv_label = dict(motive)
    facts = "\n".join(f"      <dt>{html.escape(k)}</dt><dd>{html.escape(v)}</dd>" for k, v in doc["meta"])
    nav = "\n".join(f'  <a href="#{a["id"]}">{html.escape(a["label"])}</a>' for a in acts)
    nav += f'\n  <a href="#durchsicht">{html.escape(page["review_nav"])}</a>'
    nav += f'\n  <a href="{page["other"][0]}">{html.escape(page["other"][1])}</a>'

    board = []
    for ai, a in enumerate(acts):
        sc = [s for s in scenes if s["act"] == ai]
        t = a[page["key"]]
        board.append(
            f'<section class="act" id="{a["id"]}" aria-labelledby="{a["id"]}-h">\n'
            f'<div class="acthead"><h2 id="{a["id"]}-h">{html.escape(a["label"])} '
            f'<em>{html.escape(a["title"])}</em></h2>'
            f'<p>{fmt(t[0])}–{fmt(t[1])} · {t[1] - t[0]:.0f} min · Sz. {sc[0]["n"]}–{sc[-1]["n"]}</p></div>')
        for s in sc:
            k = kfs[s["n"]]
            mot = "".join(f"<li>{html.escape(motiv_label[m])}</li>" for m in k["motive"])
            note = ""
            if page["notes"] == "hinweis" and k.get("hinweis"):
                ref = f' <span>Durchsicht {html.escape(k["ref"])}</span>' if k.get("ref") else ""
                note = f'<p class="note"><b>Hinweis:</b> {html.escape(k["hinweis"])}{ref}</p>'
            elif page["notes"] == "neu" and k.get("neu"):
                note = f'<p class="note neu"><b>Neu in Fassung 2:</b> {html.escape(k["neu"])}</p>'
            t = s[page["key"]]
            board.append(f'''<article class="sz" id="sz-{s["n"]}">
 <figure class="pic">
  <div class="frame" data-n="{s["n"]}" role="img" aria-label="Schlüsselbild Szene {s["n"]}: {html.escape(k["bild"])}"></div>
  <figcaption>{html.escape(k["bild"])}</figcaption>
  <dl class="kf"><dt>Einstellung</dt><dd>{SHOTS[k["shot"]]}</dd><dt>Kamera</dt><dd>{html.escape(k["kamera"])}</dd><dt>Licht</dt><dd>{html.escape(k["licht"])}</dd><dt>Ton</dt><dd>{html.escape(k["ton"])}</dd></dl>
 </figure>
 <div class="txt">
  <h3><span class="no">Sz. {s["n"]}</span>{html.escape(s["title"])}</h3>
  <p class="where"><span class="when" data-n="{s["n"]}">{fmt(t[0])}–{fmt(t[1])}</span> · {html.escape(k["ort"])} · {html.escape(k["zeit"])}</p>
  <div class="body">
{render_paras(s["paras"])}
  </div>
  {f'<ul class="mot" aria-label="Motive">{mot}</ul>' if mot else ""}
  {note}
 </div>
</article>''')
        board.append("</section>")

    data = {
        "T": total, "start": page["start"], "key": page["storage"], "pre": page["pre"], "motive": motive,
        "acts": [{"id": a["id"], "label": a["label"], "title": a["title"], "v1": a["v1"], "v2": a["v2"]} for a in acts],
        "scenes": [{"n": s["n"], "title": s["title"], "v1": s["v1"], "v2": s["v2"],
                    "motive": kfs[s["n"]]["motive"], "light": kfs[s["n"]]["light"],
                    "frame": kfs[s["n"]]["frame"]} for s in scenes],
    }
    js = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")

    out = (tpl.replace("{{TITLE}}", page["title"])
              .replace("{{SUB}}", html.escape(page["sub"]))
              .replace("{{BTN1}}", page["btn"][0])
              .replace("{{BTN2}}", page["btn"][1])
              .replace("{{LEGEND}}", page["legend"])
              .replace("{{FOOTER}}", page["footer"])
              .replace("{{META}}", f'    <dl class="facts">\n{facts}\n    </dl>')
              .replace("{{ACTNAV}}", nav)
              .replace("{{BOARD}}", "\n".join(board))
              .replace("{{DURCHSICHT}}", page["review"])
              .replace("/*DATA*/null", js))
    for marker in ("{{", "/*DATA*/"):
        if marker in out:
            sys.exit(f"{page['file']}: Platzhalter übrig: {marker}")
    (ROOT / page["file"]).write_text(out, encoding="utf-8")
    print(f"{page['file']}: {len(scenes)} Szenen, {len(acts)} Teile, {total:.0f} min, {len(out) // 1024} KB")


def main():
    kf = json.loads((ROOT / "board/keyframes.json").read_text(encoding="utf-8"))
    tpl = (ROOT / "board/template.html").read_text(encoding="utf-8")
    d1 = parse((ROOT / "docs/storyboard.md").read_text(encoding="utf-8"))
    d2 = parse((ROOT / "docs/storyboard-fassung-2.md").read_text(encoding="utf-8"))
    motive = kf["motive"]
    errs = []

    # ---------- shared checks ----------
    kf1 = {s["n"]: s for s in kf["scenes"]}
    for doc, label in ((d1, "Fassung 1"), (d2, "Fassung 2")):
        if [s["n"] for s in doc["scenes"]] != list(range(1, len(kf["scenes"]) + 1)):
            errs.append(f"{label}: Szenennummern passen nicht zu keyframes.json")
        if len(doc["acts"]) != len(kf["acts"]):
            errs.append(f"{label}: Anzahl der Akte passt nicht")
    valid = {k for k, _ in motive}
    for s in kf["scenes"]:
        if set(s["motive"]) - valid or s["shot"] not in SHOTS:
            errs.append(f"keyframes Sz. {s['n']}: unbekanntes Motiv oder Einstellung")
    if errs:
        sys.exit("Fehler:\n- " + "\n- ".join(errs))
    total = d1["acts"][-1]["t"][1]

    # ---------- page 1: Fassung 1 + Durchsicht ----------
    acts1 = []
    for a, info, v2 in zip(d1["acts"], kf["acts"], kf["acts_v2"]):
        acts1.append({**info, "v1": a["t"], "v2": v2})
    scenes1 = [{**s, "v1": s["t"], "v2": kf1[s["n"]]["v2"]} for s in d1["scenes"]]
    errs += check_times(scenes1, "v1", total, "Fassung 1") + check_times(scenes1, "v2", total, "Fassung 1")
    vorg1 = d1["lists"].get("Dramaturgische Vorgaben", [])
    if len(vorg1) != len(kf["vorgaben_stand"]):
        errs.append("vorgaben_stand passt nicht zur Zahl der Vorgaben")

    # ---------- page 2: Fassung 2 ----------
    f2 = {e["n"]: e for e in kf["fassung2"]}
    kfs2 = {}
    for n, e in f2.items():
        k = copy.deepcopy(kf1[e["von"]])
        k.update(copy.deepcopy(e.get("over", {})))
        k["neu"] = e["neu"]
        kfs2[n] = k
    acts2 = []
    for a1, a2, info in zip(d1["acts"], d2["acts"], kf["acts"]):
        acts2.append({**info, "v1": a1["t"], "v2": a2["t"]})
    t1 = {s["n"]: s["t"] for s in d1["scenes"]}
    scenes2 = [{**s, "v1": t1[f2[s["n"]]["von"]], "v2": s["t"]} for s in d2["scenes"]]
    errs += check_times(scenes2, "v2", total, "Fassung 2")
    for s in scenes2:   # Fassung 2 must match the v2 timing proposed for page 1
        want = kf1[f2[s["n"]]["von"]]["v2"]
        if s["v2"] != want:
            errs.append(f"Fassung 2 Sz. {s['n']}: Zeit {fmt(s['v2'][0])} passt nicht zum Timing-Vorschlag {fmt(want[0])}")
    vorg2 = d2["lists"].get("Dramaturgische Vorgaben", [])
    if vorg2 != vorg1:
        errs.append("Die Vorgaben in Fassung 2 weichen von Fassung 1 ab")
    if errs:
        sys.exit("Fehler:\n- " + "\n- ".join(errs))

    # ---------- review sections ----------
    items = []
    for b in kf["baustellen"]:
        chips = "".join(f'<a class="chip" href="#sz-{n}">Sz. {n}</a>' for n in b["s"])
        items.append(f'<li><h3>{html.escape(b["t"])}</h3><p>{html.escape(b["d"])}</p>'
                     f'<div class="chips">{chips}</div></li>')
    review1 = f'''<section class="band" id="durchsicht" aria-labelledby="ds-h">
 <div class="wrap">
  <h2 id="ds-h">Durchsicht</h2>
  <p class="lede">Ausführlich, mit Setup-und-Payoff-Tabelle, Vorschlag für Stammbaum und Figuren und dem vollständigen Timing v2, im Repository unter the-other-side/docs/dramaturgie.md. Umgesetzt sind die Vorschläge in <a href="fassung-2.html">Fassung 2</a>.</p>
  <div class="ds">
  <div>
  <h2>Fünf Baustellen, nach Schaden sortiert</h2>
  <ol class="bs">
{chr(10).join(items)}
  </ol>
  </div>
  <div>
  <h2>Prüfung gegen die eigenen Vorgaben</h2>
{vorgaben_table(vorg1, kf["vorgaben_stand"])}
  </div>
  </div>
 </div>
</section>'''

    changes = d2["lists"].get("Änderungen gegenüber Fassung 1", [])
    open_q = d2["lists"].get("Offene Entscheidungen", [])
    li = lambda xs: "\n".join(f"<li><p>{inline(x)}</p></li>" for x in xs)
    review2 = f'''<section class="band" id="durchsicht" aria-labelledby="ds-h">
 <div class="wrap">
  <h2 id="ds-h">Was sich geändert hat</h2>
  <p class="lede">Fassung 1 bleibt unverändert, daneben steht sie mit allen Hinweisen der Durchsicht: <a href="index.html">Fassung 1 öffnen</a>. Im Repository: the-other-side/docs/storyboard-fassung-2.md.</p>
  <div class="ds">
  <div>
  <h2>Änderungen gegenüber Fassung 1</h2>
  <ol class="bs">
{li(changes)}
  </ol>
  <h2>Offene Entscheidungen</h2>
  <ol class="bs">
{li(open_q)}
  </ol>
  </div>
  <div>
  <h2>Prüfung gegen die eigenen Vorgaben</h2>
{vorgaben_table(vorg2, kf["vorgaben_stand_f2"])}
  </div>
  </div>
 </div>
</section>'''

    footer_common = ("    <p>Die Schlüsselbilder sind schematisch: Sie zeigen Einstellungsgröße und Bildaufbau, keine fertige "
                     "Illustration. Gestrichelte rote Figuren sind Doppelgänger.</p>")
    pages = [
        {"file": "index.html", "title": "The Other Side Storyboard", "key": "v1", "start": "v1",
         "storage": "tos-version", "sub": "Die andere Seite. Storyboard in 33 Szenen",
         "btn": ("Storyboard v1", "Vorschlag v2"), "pre": {"v1": "", "v2": "v2: "}, "notes": "hinweis", "review": review1,
         "review_nav": "Durchsicht", "other": ("fassung-2.html", "Fassung 2"),
         "legend": ("Gestrichelt: Mitte des Films (69:00) und Beginn des letzten Drittels (92:00). Ein Punkt markiert eine "
                    "Szene, in der das Motiv vorkommt. Ein Klick auf Szene oder Punkt springt zum Storyboard. „Vorschlag v2“ "
                    "zeigt das umgebaute Timing aus der Durchsicht: Akt I kürzer, Akt V länger, Szene 30 nach Szene 31."),
         "footer": ("    <p>Der Szenentext steht unverändert so im Storyboard (the-other-side/docs/storyboard.md). "
                    "Schlüsselbilder, Kamera, Licht, Ton, Motive, Hinweise und das Timing v2 sind Vorschläge aus der "
                    "dramaturgischen Durchsicht (the-other-side/docs/dramaturgie.md).</p>\n" + footer_common)},
        {"file": "fassung-2.html", "title": "The Other Side Fassung 2", "key": "v2", "start": "v2",
         "storage": "tos-f2-version", "sub": "Die andere Seite. Fassung 2, überarbeitet nach der Durchsicht",
         "btn": ("Lage in Fassung 1", "Fassung 2"), "pre": {"v1": "Fassung 1: ", "v2": ""}, "notes": "neu", "review": review2,
         "review_nav": "Änderungen", "other": ("index.html", "Fassung 1"),
         "legend": ("Gestrichelt: Mitte des Films (69:00) und Beginn des letzten Drittels (92:00). Ein Punkt markiert eine "
                    "Szene, in der das Motiv vorkommt. „Lage in Fassung 1“ zeigt, wo jede Szene vorher lag: Akt I schrumpft, "
                    "Akt V wächst, Flucht und Elizabeths Abschied tauschen die Plätze."),
         "footer": ("    <p>Fassung 2 (the-other-side/docs/storyboard-fassung-2.md) setzt die Vorschläge der Durchsicht "
                    "um. Die Entscheidungen, die noch offen sind, stehen im Abschnitt „Was sich geändert hat“.</p>\n"
                    + footer_common)},
    ]
    render_page(tpl, pages[0], d1, scenes1, acts1, kf1, total, motive)
    render_page(tpl, pages[1], d2, scenes2, acts2, kfs2, total, motive)


if __name__ == "__main__":
    main()
