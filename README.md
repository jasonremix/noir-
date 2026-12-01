# noir-

## Heldenzeit (Jason Remix) – Uptempo · Release-Teaser

15-Sekunden-Motion-Graphic zur Ankündigung von „Heldenzeit (Jason Remix) – Uptempo“ von WELLLO × Jason Remix
(Release 27.11.2026, https://distrokid.com/hyperfollow/welllo/heldenzeit-jason-remix-remix-uptempo-version/).

Fertige Videos liegen in `exports/`:

| Version | 9:16 (Reels, TikTok, Shorts) | 1:1 (Feed) | 16:9 (YouTube) |
|---|---|---|---|
| A · Pre-Save (bis 26.11.) | `Heldenzeit_PreSave_9x16.mp4` | `Heldenzeit_PreSave_1x1.mp4` | `Heldenzeit_PreSave_16x9.mp4` |
| B · Jetzt überall (ab 27.11.) | `Heldenzeit_OutNow_9x16.mp4` | `Heldenzeit_OutNow_1x1.mp4` | `Heldenzeit_OutNow_16x9.mp4` |

Der Film ist Code (`heldenzeit-teaser/film.js`, jedes Frame ist eine reine Funktion der Zeit) und wurde mit dem
motion-reel-Workflow gebaut: Cover in Tiefenebenen zerlegt (`assets/layers/`), Beat-Raster aus dem Song gemessen
(180 BPM, `beats.json`), Shotlist und Critique-Log in `heldenzeit-teaser/docs/`.
`heldenzeit-teaser-outnow/` ist derselbe Film mit der Endkarte „Jetzt überall“ (`film.json` → `"version": "outnow"`).

## Es schneit (ZAEVEN Remix) – Kinder-Hardstyle · Remix + TikTok-Preview

Kinder-Hardstyle-Version von „Es schneit" (Original: Rolf Zuckowski) aus dem gelieferten MP3, plus
ein 9:16-Preview-Video (26,8 s) für TikTok. Projekt: `es-schneit-hardstyle/`.

| Datei (in `exports/`, nicht im Repo) | Inhalt |
|---|---|
| `Es_schneit_Kinder_Hardstyle_ZAEVEN_Remix.mp3` | kompletter Remix, 2:46, 150 BPM, C-Dur, −9 LUFS |
| `Es_schneit_Kinder_Hardstyle_ZAEVEN_Remix_TikTok_9x16.mp4` | TikTok-Preview 1080×1920, 60 fps, −14 LUFS |
| `Es_schneit_Kinder_Hardstyle_ZAEVEN_Remix_Cover.png` | Poster-/Cover-Frame |

Wie es gebaut ist:
- **Audio** (`audio/score.py`): Demucs trennt die Vocals vom Original (`audio/tools/separate.py`),
  ein Beat-Tracker misst das handgespielte ~120-BPM-Raster (`audio/tools/track_bars.py` →
  `audio/orig_bars.json`). Die Vocals werden +3 Halbtöne verschoben und Schlag für Schlag auf ein
  starres 150-BPM-Raster gewarpt (Rubberband R3 mit Time-Map). Kick, Reverse-Bass, Clap, Hats,
  Supersaw-Lead, Glockenspiel, Schlittenglocken, Pads und FX sind im Code synthetisiert; die Lead-Hook
  ist eine eigene Melodie über F–C–G–Am. Die Bridge nutzt die Original-Band (gepitcht + gewarpt).
- **Video** (`film.js`): alles im Code gezeichnet (Schneemann-DJ, Schneekinder, Häuser auf einem
  Mini-Planeten, Schlittenfahrt). Jeder Frame ist eine reine Funktion der Zeit; Shotlist,
  Styleguide und Critique-Log in `es-schneit-hardstyle/docs/`. Schriften: Lilita One + Nunito (OFL).
- Das Original-MP3, die Stems, das Transkript und alle WAVs mit Original-Vocals bleiben lokal
  (`.gitignore`). Neu bauen: MP3 nach `audio/src/original.wav` dekodieren → `separate.py` →
  `MOTION_REEL_SKILL=<skill> uv run es-schneit-hardstyle/audio/score.py` → motion-reel `render.mjs`.

### YouTube-Musikvideo (ganzer Remix, 16:9)

`es-schneit-hardstyle-full/` – das komplette Musikvideo zum Remix (2:46, 1920×1080, 60 fps, −14 LUFS),
gleiche Welt und Figuren wie die TikTok-Preview (`lib/cast.js`), Szenen fürs Breitbild neu komponiert:
Schneeballschlacht, Schneekugel-Break, Conga, Schneemann bauen, Bridge mit Sonnenaufgang, Schlussrefrain
bei Tag. Shotlist + Critique in `es-schneit-hardstyle-full/docs/`.

| Datei (in `exports/`, nicht im Repo) | Inhalt |
|---|---|
| `Es_schneit_Kinder_Hardstyle_ZAEVEN_Remix_YouTube_16x9.mp4` | Musikvideo 1920×1080, 60 fps, −14 LUFS |
| `Es_schneit_Kinder_Hardstyle_ZAEVEN_Remix_YouTube_Thumbnail.png` | Thumbnail 1280×720 |
