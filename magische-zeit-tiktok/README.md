# Magische Zeit (ZAEVEN Remix) – TikTok-Preview

27,0 s · 9:16 (1080×1920, 60 fps) · 158 BPM · −14 LUFS. Ausschnitt aus dem Remix (`../magische-zeit-hardstyle/`):
Stopp „Weihnacht ist hier“ → Final-Drop „Frohe, frohe, frohe Weihnacht“ (0:02,5) → „Spürst du das in der Luft?“ →
„Magische Zeit, bist du bereit?“ → der letzte Schlag des Remix (Final-Kick + Kirchenglocken) unter der Endkarte
(MAGISCHE ZEIT · ZAEVEN REMIX · WINTER HARDSTYLE).

**Idee: Die Uhr schlägt Weihnachten.** In der ZAEVEN-Linienwelt (dünne Striche, Schwarz, ein Akzent „Kerzenlicht“
`#FFC66B`) läuft eine Uhr auf Mitternacht zu – jede Kick der Build-Rolle lässt Minutenstriche aufleuchten. Auf „Fro-“
springen die Zeiger auf 12, die Kamera fliegt durch das Zifferblatt in den Schneesturm. Sechs Hooks, sechs Typo-Stile
(Treppe, Lichterkette, Kristall, Säule, Uhr, Sturm); „Spürst du das in der Luft?“ löst sich in Schneeflocken auf bzw.
steht als Bogenschrift auf dem Zifferblatt. Auf dem letzten Kick schlägt die Uhr noch einmal, Glockenringe laufen aus.

- Lyrics wortgenau auf der gesungenen Zeit (Forced Alignment, `align.py` des motion-reel-Skills, Median −5 ms gegen
  die Vocal-Onsets). Unsichere Wörter (die zwei vor „Weihnacht ist hier“) werden nicht gezeigt.
- Bild-Kicks = Audio-Kicks: `beats.json` enthält das exakte Remix-Raster und alle Kick-Zeiten aus dem Render
  (gemessen: Audio-Kick-Onsets im Median +6,5 ms neben dem Bild-Raster).
- Planung und Prüfung: `docs/style_guide.md`, `docs/shotlist.md`, `docs/critique.md` (3 Runden, alle Werte ≥ 8),
  Caption-Vorschläge in `docs/tiktok.md`.

## Neu rendern (aus dem Repo-Root, motion-reel-Skill)

Nicht im Repo (öffentlich): `audio/` und der Songtext (`lyrics.json`, `lipsync.json`, `docs/lyrics.txt`).

```bash
# 1. Remix rendern (../magische-zeit-hardstyle/README.md), dann Ausschnitt + Raster:
cd magische-zeit-tiktok && mkdir -p audio/stems && python3 tools/prep.py && cd ..
# 2. Songtext: docs/lyrics.txt (Fenster in Sekunden des Ausschnitts) schreiben, dann
python3 <skill>/scripts/align.py magische-zeit-tiktok
# 3. Bild, Ton, Poster
node <skill>/scripts/render.mjs --film magische-zeit-tiktok --format 9x16 --video-only
node <skill>/scripts/mix.mjs magische-zeit-tiktok
node <skill>/scripts/render.mjs --film magische-zeit-tiktok --format 9x16 --poster 25
```
