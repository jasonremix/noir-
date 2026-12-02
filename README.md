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

## We Are Young (ZAEVEN Remix) – Uptempo Festival Version · Remix + TikTok-Preview

Uptempo-Festival-Remix von „We Are Young“ (fun. feat. Janelle Monáe) aus dem gelieferten MP3 und den
Kick-Samples, plus ein 9:16-Preview-Video für TikTok aus dem stärksten Teil (Build 2 → Drop 2 → Finale).

| Datei (in `exports/`, nicht im Repo) | Inhalt |
|---|---|
| `We_Are_Young_ZAEVEN_Remix_Uptempo_Festival_200BPM.mp3` | kompletter Remix, 2:43, 200 BPM, F-Dur, −7,7 LUFS |
| `We_Are_Young_ZAEVEN_Remix_TikTok_9x16.mp4` | TikTok-Preview 1080×1920, 60 fps, 1:07, −14 LUFS (Remix ab 1:36) |
| `We_Are_Young_ZAEVEN_Remix_TikTok_Poster.png` | Poster-/Cover-Frame |

- **Audio** (`we-are-young-uptempo/`): das Original wechselt das Tempo (Strophe 1 ≈ 116 BPM Shuffle,
  Refrains 92 BPM, Strophe 2 ≈ 96 BPM), deshalb wird jeder Original-Beat per Time-Map auf zwei Remix-Beats
  gepinnt (`warp.py`, Raster in `beats.json`). Kicks auf die Grundtöne gestimmt (±0,17 HT), Arrangement und
  Mix in `render.py`. Details: `we-are-young-uptempo/README.md`.
- **Video** (`we-are-young-tiktok/`): ZAEVEN-Linienwelt als Festival-Bühne bei Nacht – BPM-Zähler 92 → 200
  im Build, Laser-Drop mit geschnittenen Titelwörtern, Laser-Z und Logo, Tunnel im Raw-Teil, Endkarte.
  Keine Liedtexte im Bild. Bild-Kicks = Audio-Kicks (dieselben Listen). Shotlist, Styleguide, Critique-Log in `docs/`.
  Rendern (aus dem Repo-Root, motion-reel-Skill): `render.mjs --film we-are-young-tiktok --format 9x16 --video-only`,
  dann `mix.mjs we-are-young-tiktok`. `audio/music.wav` = Remix-Master ab 96,0 s (lokal, nicht im Repo).
