# Wolke 7 (Love Hardstyle / Hardtekk Remix) – TikTok-Preview

60,0 s · 9:16 (1080×1920, 60 fps) · 160 BPM · −14 LUFS. Ausschnitt aus dem Remix (`../wolke-7-hardstyle/`,
`preview.py`): Lücke vor „Dein Blick sagt alles“ → Build „Kein Sturm der Welt …“ → Stopp „Du hebst mich“ → DROP auf
„hoch“ (0:08,7) → Refrain → Lead-Drop mit der Hook-Melodie (0:35,7) und den „Auf Wolke sieben“-Chops → Tape-Stop.

**Idee: Du hebst mich hoch – durch die Wolken.** Die Welt des Covers: Stadt bei Nacht unter einer rosa Wolkendecke,
Himmel Blau → Violett → Magenta, ein Akzent Neon-Pink `#FF3D9A`. Ein Neon-Herz zeichnet sich in den Himmel, die
Kamera steigt mit der Snare-Rolle, auf „Du hebst mich“ fällt die Stadt weg, auf „hoch“ bricht das Bild durch die
Wolken (der einzige Vollflash). Über den Wolken: Mond, Wolkenmeer, das Herz schlägt auf jeden Kick. Pro Zeile ein
Typo-Stil (Stempel, aufsteigende Wörter, Neon-„7“, zwei Herzen die auf „Herz“ verschmelzen, Karaoke, Wortring mit
„FREI“, Wörter auf einer ∞-Schleife mit Freeze auf „Moment“, brennendes Herz). Durch das Herz zoomt das Bild in den
Lead-Drop: die Hook-Melodie als Neon-Herzen (Piano-Roll → Highway → Ballons). Endkarte mit dem Cover, „WOLKE 7“
landet auf dem Chop „Auf Wolke sieben“, der Tape-Stop lässt alles absacken.

- Schrift: Unbounded (Display) + Inter (UI), beide OFL (`fonts/LICENSE-*`). Herzen, ∞ und die 7 sind gezeichnet.
- Lyrics wortgenau: Whisper-Wortzeiten der Original-Vocals durch die Beat-Warp-Abbildung des Remix
  (Original-Beat i → Remix-Beat i + 30), Text aus dem Lyric-Sheet des Songs, Anfänge auf starke Vocal-Onsets gesnappt.
- Bild-Kicks = Audio-Kicks: `beats.json` enthält das exakte Raster und alle Kick-Zeiten aus dem Render
  (Kreuzkorrelation Ausschnitt ↔ Kick-Bus: 0,0 ms Versatz).
- Planung und Prüfung: `docs/shotlist.md`, `docs/critique.md` (3 Runden, alle Werte ≥ 8).

## Neu rendern (aus dem Repo-Root, motion-reel-Skill)

Nicht im Repo (öffentlich): `audio/`, `lyrics.json` und das Cover (`assets/cover.jpg`, = `../wolke-7-hardstyle/in/cover.jpg`).

```bash
# 1. Remix + Preview rendern (../wolke-7-hardstyle/README.md, preview.py), dann Ausschnitt, Raster, Lyrics:
cp wolke-7-hardstyle/in/cover.jpg wolke-7-tiktok/assets/
cd wolke-7-tiktok && mkdir -p audio/stems && python3 tools/prep.py && cd ..
# 2. Bild, Ton, Poster
node <skill>/scripts/render.mjs --film wolke-7-tiktok --format 9x16 --video-only
node <skill>/scripts/mix.mjs wolke-7-tiktok
node <skill>/scripts/render.mjs --film wolke-7-tiktok --format 9x16 --poster 56.5
```
