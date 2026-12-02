# Geister (ZAEVEN Remix) – TikTok-Preview

52,8 s · 9:16 (1080×1920, 60 fps) · 200 BPM · −14 LUFS. Ausschnitt aus dem Remix (`../geister-uptempo/`), Takte 24–68:
Build „Ich wünsch mir diese Zeit wieder, nur wir zwei“ → a cappella „Jetzt tanze ich mit …“ → Drop GEISTERN (0:09,6)
→ drei weitere Hooks → Lead-Drop → Tape-Stop → Endkarte (GEISTER · ZAEVEN REMIX · EMOTIONAL UPTEMPO).

**Idee: Geister sind Echos.** In der ZAEVEN-Linienwelt (nur dünne Striche, Schwarz, ein Akzent „Geisterlicht“ `#8FE3FF`)
wirft jedes Element Zeit-Echos – dieselbe Zeichnung zu früheren Zeitpunkten, blasser. Zwei senkrechte Linien sind
„wir zwei“: auf „zwei“ entstehen sie, im Stopp wird eine davon zum Geist, im Lead-Drop sind sie Jetzt-Strich und Geist,
auf der Endkarte verblasst der Geist. In den textlosen „Oh“-Melismen zeichnet sich die gemessene Tonhöhe der Stimme
live als Linie; im Lead-Drop läuft die Lead-Melodie als Licht-Partitur durch das Bild.

- Lyrics wortgenau auf der gesungenen Zeit (Forced Alignment, `align.py` des motion-reel-Skills, Median −3 ms
  gegen die Vocal-Onsets); jedes „Geistern“ (4 Takte: „Geis-“ gehalten, „-tern“ auf dem „st“) hat einen eigenen Stil:
  Breitwand mit Echos, senkrechte Säule mit Z-Schnitt, Tunnel aus Konturen, Wand aus Zeilen.
- Bild-Kicks = Audio-Kicks: `beats.json` enthält das exakte Remix-Raster und alle Kick-Zeiten aus dem Render.
- Planung und Prüfung: `docs/style_guide.md`, `docs/shotlist.md`, `docs/critique.md` (3 Runden, alle Werte ≥ 8).

## Neu rendern (aus dem Repo-Root, motion-reel-Skill)

Nicht im Repo (öffentlich): `audio/` und der Songtext (`lyrics.json`, `lipsync.json`, `docs/lyrics.txt`).

```bash
# 1. Remix rendern (../geister-uptempo/README.md), dann Audio, Raster, Tonhöhe:
cd geister-tiktok && mkdir -p audio/stems && python3 tools/prep.py && cd ..
# 2. Songtext: docs/lyrics.txt (Fenster in Sekunden des Ausschnitts) schreiben, dann
python3 <skill>/scripts/align.py geister-tiktok && (cd geister-tiktok && python3 tools/prep.py --no-audio)
# 3. Bild, Ton, Poster
node <skill>/scripts/render.mjs --film geister-tiktok --format 9x16 --video-only
node <skill>/scripts/sfx.mjs geister-tiktok && node <skill>/scripts/mix.mjs geister-tiktok
node <skill>/scripts/render.mjs --film geister-tiktok --format 9x16 --poster
```
`tools/prep.py` schneidet den Ausschnitt, schreibt `beats.json` (exaktes Raster – `beats.py` misst hier halbes Tempo),
korrigiert „-tern“ im Alignment und erzeugt `assets/pitch.json` (Tonhöhe der Stimme, oktavbereinigt).
