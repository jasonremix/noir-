# DAS TAGEBUCH – Offizieller Trailer · Ein Summer Records Kinofilm

Mystery-Thriller mit romantischem Drama · ca. 135 Minuten · ab Dezember 2029 nur im Kino
Mit Jason Bürger und Laura-Sophie Ranneck · Regie und Drehbuch: Jason Bürger · Produktion: Summer Records
*„Manche Wahrheiten bleiben verborgen.“*

> **Wichtig:** Es gab für diesen Film weder Fotos der Darsteller noch Filmaufnahmen noch ein Logo. Der Trailer besteht deshalb aus
> **konzeptionellen Visualisierungen** (prozedural erzeugte Szenen, stilisierte Silhouetten statt Gesichtern) und einem
> **selbst synthetisierten Originalscore**. Er zeigt keine Aufnahmen aus dem Film. Was fehlt und wie es eingesetzt wird:
> [`docs/asset_inventory.md`](docs/asset_inventory.md).

## Fertige Dateien (`renders/`)

| Datei | Format | Länge | Codec | Größe |
|---|---|---|---|---|
| `DAS_TAGEBUCH_Trailer_3840x2160_24fps_H265.mp4` | 4K UHD 16:9 (Bild im Kinoformat 2,39:1) | 90 s | H.265, AAC 320 kbit/s | 58.2 MB |
| `DAS_TAGEBUCH_Trailer_1920x1080_24fps_H264.mp4` | Full HD 16:9 | 90 s | H.264 High, AAC 320 kbit/s | 55.5 MB |
| `DAS_TAGEBUCH_Trailer_1080x1920_9x16_24fps_H264.mp4` | 9:16 (Reels, TikTok, Shorts), eigene Bildkomposition | 90 s | H.264 High, AAC | 56.3 MB |
| `DAS_TAGEBUCH_Teaser_30s_1920x1080_H264.mp4` | Teaser 16:9 | 30 s | H.264 High, AAC | 22.6 MB |
| `DAS_TAGEBUCH_Teaser_30s_1080x1920_9x16_H264.mp4` | Teaser 9:16 | 30 s | H.264 High, AAC | 21.9 MB |
| `DAS_TAGEBUCH_Cut_15s_1920x1080_H264.mp4` | 15-s-Cut 16:9 | 15 s | H.264 High, AAC | 10.6 MB |
| `DAS_TAGEBUCH_Cut_15s_1080x1920_9x16_H264.mp4` | 15-s-Cut 9:16 | 15 s | H.264 High, AAC | 9.9 MB |
| `DAS_TAGEBUCH_Keyart_3840x2160.png` | Titelbild 16:9 | – | PNG | 7.5 MB |
| `DAS_TAGEBUCH_Keyart_9x16_2160x3840.png` | Titelbild Hochformat (Plakat, Story) | – | PNG | 8.4 MB |
| `DAS_TAGEBUCH_YouTube_Thumbnail_1280x720.jpg` | YouTube-Thumbnail (< 2 MB) | – | JPEG | 122 KB |

Alle Videos: 24 fps, yuv420p, BT.709, Ton −14 LUFS integriert, True Peak höchstens −1.3 dBTP (gemessen an den MP4-Dateien). Einzelspuren (Musik, Effekte, Stimme) als
24-bit-FLAC in `audio/stems/`.

## Was im Trailer passiert
Sieben Szenen nach dem Briefing, Zeiten, Texte und Töne in [`docs/shotlist.md`](docs/shotlist.md):
das normale Leben (Stadt, „MANCHES BEGINNT GANZ NORMAL.“) → zwei Fenster, zwei Handys, die goldene Stunde („ZWEI MENSCHEN.“ /
„EINE GESCHICHTE.“) → Dachboden, Kiste, Milas Tagebuch, „BITTE SUCHT NICHT NACH MIR.“, die Musik bricht ab → Herzschlag,
unbekannte Nummer, altes Foto, eine Tür, eine Silhouette, ein rot eingekreistes Datum („NICHT JEDE GESCHICHTE WILL ERZÄHLT WERDEN.“)
→ Höhepunkt auf 100 bpm, Türknall, totale Stille, Flüstern, Impact → Titel in Gold → Summer Records, Darsteller, Endkarte.
Die Auflösung um Mila wird nicht verraten.

## Echte Assets einsetzen
- **Fotos der Darsteller:** `images/cast/README.md` (ersetzt die Silhouetten, Gesichter bleiben unverändert).
- **Logo:** PNG nach `graphics/logo/`, Dateiname in `graphics/logo/logo.json`.
- **Echte Flüster-Aufnahme:** `audio/vo/whisper.wav`, dann Ton neu bauen (unten).
- **Filmaufnahmen:** `footage/README.md`.

Danach neu rendern.

## Neu bauen
Voraussetzungen: Node mit Playwright/Chromium, ffmpeg, Python 3 mit numpy, scipy, Pillow; für die Temp-Stimme
[Piper](https://github.com/rhasspy/piper) mit der Stimme `de_DE-kerstin-low` (nicht im Repo).

```bash
# Ton (Score, Effekte, Stimme, Mix, Kurzfassungen) – aus das-tagebuch-trailer/
python3 audio/score.py --voice /pfad/zu/de_DE-kerstin-low.onnx

# Bild + Ton – aus dem Repo-Wurzelordner
R=das-tagebuch-trailer/renders; N="node das-tagebuch-trailer/project/render.mjs --film das-tagebuch-trailer"
$N --crf 18 --maxrate 7M --out $R/DAS_TAGEBUCH_Trailer_1920x1080_24fps_H264.mp4
$N --size 3840x2160 --codec x265 --preset medium --crf 20 --maxrate 7.5M --out $R/DAS_TAGEBUCH_Trailer_3840x2160_24fps_H265.mp4
$N --format 9x16 --crf 18 --maxrate 6M --out $R/DAS_TAGEBUCH_Trailer_1080x1920_9x16_24fps_H264.mp4
$N --edit teaser30 --out $R/DAS_TAGEBUCH_Teaser_30s_1920x1080_H264.mp4
$N --edit cut15 --out $R/DAS_TAGEBUCH_Cut_15s_1920x1080_H264.mp4
$N --edit keyart --size 3840x2160 --poster 0.5 --out $R/DAS_TAGEBUCH_Keyart_3840x2160.png

# Prüfen: Einzelbilder, Kontaktbogen, Ausschnitt als Video
$N --at 32.9,67.45        # Standbilder
$N --contact --every 3    # Kontaktbogen alle 1,5 s -> out/das-tagebuch-trailer/
$N --range 49:63          # Ausschnitt mit Ton
```

Die 4K-Fassung ist ein echtes 4K-Rendering (alle Ebenen werden in 3840×2160 gezeichnet, nicht hochskaliert).
Sie ist mit gedeckelter Bitrate kodiert (H.265, im Mittel 4,9 Mbit/s), damit sie in GitHub passt (< 100 MB). Für eine höhere Qualität
`--maxrate` weglassen (z. B. `--crf 16`) und die Datei außerhalb von Git weitergeben.

## Aufbau
```
film.js, film.json, index.html   der Film (jedes Frame = reine Funktion der Zeit), Metadaten, Schriften
scenes/                          Szene 1–7, gemeinsame Optik (common.js), Kurzfassungen in film.js → EDITS
lib/motion.js                    Render-Harness
graphics/                        prozedural erzeugte Plates + Metadaten; logo/ (Slot)
project/gen/                     Python-Generatoren der Plates;  project/render.mjs  Renderer
audio/                           score.py, mix*.wav, stems/*.flac, vo/ (Wort-Einsätze, Slot für die echte Stimme)
images/cast/                     Slot für die Fotos der Darsteller
footage/                         Slot für Filmaufnahmen
assets/fonts/                    Schriften (OFL) mit Lizenztexten
docs/                            Shotlist, Style Guide, Asset-Inventar, Lizenzen, QC-Bericht
renders/                         fertige Dateien
```

## Rechte
Score und Sounddesign sind in Code synthetisiert (keine Samples, keine Fremdmusik), alle Schriften stehen unter der
SIL Open Font License, alle Bilder sind selbst erzeugt. Die Flüsterstimme ist ein **Platzhalter** aus einer Text-to-Speech-Stimme
und muss vor einer Veröffentlichung durch eine echte Aufnahme ersetzt werden. Details: [`docs/licenses.md`](docs/licenses.md).
Qualitätsprüfung: [`docs/qc_report.md`](docs/qc_report.md).
