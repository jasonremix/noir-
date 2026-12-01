# Einmal um die Welt (Hardstyle Remix) – Vollversion im Kreide-Look

2:40 · 9:16 · 160 BPM. Gleicher Look wie die TikTok-Preview (`../einmal-um-die-welt/`): deren Szenen laufen hier zeitversetzt
(`inst(scene, shift, sectionMap)` in `film.js`), neu sind Intro-Verlängerung, beide Strophen (Zeichnung pro Zeile + Schlüsselwort-Etiketten),
Breakdown bei Nacht, Build mit Echo, Weltreise mit 8 Stationen (+ Rio, Tokio) und der erste Outro-Teil. Plan: `docs/shotlist.md`,
Prüfrunden: `docs/critique.md`.

Nicht im Repo (öffentlich): `audio/` (Remix-Vollversion mit Cros Gesang) und der Songtext (`lyrics.json`, `docs/lyrics.txt`).
Zum Neu-Rendern: `audio/music.wav` + `audio/stems/vocals.wav` aus der Remix-Vollversion ablegen, `docs/lyrics.txt` (Abschnitte
chop1/chop2/countin/hook1/verse1a/verse1b/pre/hook2/verse2a/verse2b/hook3/hook4/outro1/outro2) schreiben, `align.py` laufen lassen,
dann `render.mjs --film einmal-um-die-welt-full --format 9x16`.
