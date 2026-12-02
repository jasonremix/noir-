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

## Magische Zeit (ZAEVEN Remix) – Winter Hardstyle · Remix + TikTok-Preview

Winter-Hardstyle-Remix von „Magische Zeit“ aus dem gelieferten MP3 (158 BPM, G♯-Moll, 3:11, −8,9 LUFS) plus eine
27-s-Preview für TikTok (9:16). Remix-Pipeline in `magische-zeit-hardstyle/` (6/8-Original, Kick auf jedem Puls, Stimme
ohne Time-Stretch; Kick, Synths, Glocken, Chor, Wind im Code synthetisiert), Film in `magische-zeit-tiktok/`
(Uhr auf Mitternacht, Schnee, sechs Hook-Stile, Lyrics wortgenau). Audio und Songtext bleiben außerhalb des Repos.

| Datei (in `exports/`, nicht im Repo) | Inhalt |
|---|---|
| `Magische_Zeit_ZAEVEN_Remix_Winter_Hardstyle_158BPM.mp3` / `.wav` | kompletter Remix, MP3 320 kbit/s bzw. WAV 24 bit |
| `Magische_Zeit_ZAEVEN_Remix_Winter_Hardstyle_TikTok_9x16.mp4` | TikTok-Preview 1080×1920, 60 fps, −14 LUFS, 27 s |
| `Magische_Zeit_ZAEVEN_Remix_Winter_Hardstyle_Cover_9x16.png` | Endkarte als Cover-/Poster-Frame |
