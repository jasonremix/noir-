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

## ZAEVEN – 99 Luftballons (Melodic Hardstyle Remix)

Melodic-Hardstyle-Remix (150 BPM, E-Dur) mit der Originalstimme, komplett als Python-Pipeline gebaut:
Stem-Trennung, Tempo-Anpassung ohne Pitch-Shift, Arrangement, Sounddesign, Mix, Master und Qualitätskontrolle.
Details, Arrangement-Tabelle und Messwerte in [`99-luftballons-hardstyle/README.md`](99-luftballons-hardstyle/README.md).
Audio, Stems und Liedtext bleiben lokal (nicht im Repo). Vor einer kommerziellen Veröffentlichung müssen die Rechte
an Originalaufnahme, Komposition, Bearbeitung und Veröffentlichung geklärt sein.

### Lyric-Video (16:9)

Lyric-Video in iOS-Designsprache: Wetter, Karte, Feed, Stories und Chat erzählen die Geschichte von der Dämmerung bis
zum Sonnenaufgang, die Melodie steigt als Ballons. Gerendert aus Code (Canvas, 60 fps) auf dem Beat-Raster des Remixes.
Der Songtext ist nicht abgebildet: Wort-Platzhalter leuchten auf den gesungenen Wörtern auf, bis ein lizenziertes
Textblatt eingesetzt wird. Details in [`luftballons-lyricvideo/README.md`](luftballons-lyricvideo/README.md).
