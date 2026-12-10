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

## Violetta 2 – OLE431 × JASON REMIX (ZAEVEN) · Official Lyric Music Video

Vollständiges Lyric-Video zum Song (2:26, 16:9, 1920×1080, 24 fps, H.264, Rec.709) in `violetta2-lyric-video/`.
Der Film ist Code (`film.js`, jedes Frame eine reine Funktion der Zeit, motion-reel-Workflow):

- Tonspur: ausschließlich die Original-WAV, unverändert (kein Mastering, keine SFX). Die WAV, ihre normalisierte
  Kopie und die Vocal-Stems liegen nicht im Repo (`.gitignore`); zum Neu-Rendern nach `audio/src/original.wav` legen.
- Text: wortgenau nach `docs/songtext_user.txt`, jedes Wort auf seinen gesungenen Zeitpunkt aligned (`lyrics.json`,
  Vocal-Stem + Forced Alignment; Abgleich mit Whisper in `docs/lyrics_check.md`).
- Takt: getracktes Beat-Raster (`beats.json`, `audio/beatmap.py`), Songstruktur, Style Guide, Shotlist und
  Critique-Log in `docs/`.
- Endkarte: OLE431 × JASON REMIX (ZAEVEN) · OFFICIAL LYRIC MUSIC VIDEO.

Exporte (lokal in `exports/`, wegen 190–210 MB und des vollständigen Songs nicht im Repo):
`Violetta2_OLE431_x_JASON_REMIX_ZAEVEN_Official_Lyric_Video_16x9.mp4` (H.264 + AAC 320 kbit/s) und
`…_PCM-Master.mov` (H.264 + Original-PCM, bitgenau). Vorschaubild: `exports/Violetta2_Poster_1920x1080.png`.
Neu rendern: `render.mjs --film violetta2-lyric-video --fps 24 --video-only`, dann die Original-WAV ohne Bearbeitung
dazumuxen (`ffmpeg -i video_16x9.mp4 -i audio/src/original.wav -c:v copy -c:a copy …mov`).
