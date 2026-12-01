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

## Lasst uns froh und munter sein (Jason Remix) – Kinder Hardtekk · Remix + TikTok-Teaser

Kinder-Hardtekk-Version des Kinderlieds: 176 BPM, Des-Dur, 2:03. Kindergesang aus der gelieferten Aufnahme
(per Demucs getrennt, +3 Halbtöne / 176÷148 beschleunigt), alles andere im Code synthetisiert
(`froh-munter-hardtekk/audio/remix.py`): Hardtekk-Kick, Rolling Bass, Supersaw-Lead auf der Melodie,
Glockenspiel, Schellen. Melodie, Akkorde und Strophenraster wurden aus der Aufnahme gemessen
(`froh-munter-hardtekk/docs/remix_notes.md`).

Fertige Dateien in `exports/`:

| Datei | Inhalt |
|---|---|
| `Lasst_uns_froh_und_munter_sein_Kinder_Hardtekk_Teaser_9x16.mp4` | TikTok-Teaser, 21 s, 1080×1920, 60 fps, −14 LUFS |
| `Lasst_uns_froh_und_munter_sein_Kinder_Hardtekk_Remix.mp3` / `.flac` | voller Track, −9 LUFS |
| `Lasst_uns_froh_und_munter_sein_Kinder_Hardtekk_Remix_Instrumental.mp3` / `.flac` | ohne Gesang |
| `Lasst_uns_froh_und_munter_sein_Kinder_Hardtekk_Remix.mid` | Lead, Glockenspiel, Bass, Pad als MIDI (176 BPM) |
| `Lasst_uns_froh_und_munter_sein_Kinder_Hardtekk_Teaser_Poster.png` | Standbild der Endkarte |

Der Teaser ist Code (`froh-munter-hardtekk/film.js`, motion-reel-Workflow): Build 1 („Lus-tig! Lus-tig!“) in
Drop 1, Liedtext wortgenau auf dem Gesang, ein Nikolausstiefel als Figur, der sich mit Leckereien füllt.
Shotlist und Critique-Log in `froh-munter-hardtekk/docs/`.
