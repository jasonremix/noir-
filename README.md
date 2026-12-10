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

## FREIRAUM – Das nächste Kapitel · TikTok-Comeback (9:16, 60 s)

Offizieller Comeback-Film für FREIRAUM: 1080×1920, 30 fps, 60 s, deutscher Sprecher + deutsche Texte,
orchestraler Score (im Code komponiert), originales FREIRAUM-Logo (weiße Buchstaben, violettes A #530AC6).

Fertiges Video: `freiraum-next-chapter/exports/FREIRAUM_Das-naechste-Kapitel_9x16.mp4`
(Poster: `freiraum-next-chapter/exports/FREIRAUM_poster.png`).

| Zeit | Kapitel | Text / Sprecher |
|---|---|---|
| 0–7 s | Die Stille | Es war eine Weile still. |
| 7–16 s | Hinter den Kulissen | Aber wir haben nie aufgehört. |
| 16–29 s | Die Entwicklung | Neue Ideen. Neue Möglichkeiten. Eine stärkere Vision. |
| 29–42 s | Unsere Mission | Für alle, die einen Neuanfang / Unterstützung brauchen / eine Chance verdienen. |
| 42–53 s | Der Reveal | Logo-Reveal · Wir haben nie aufgehört, daran zu glauben / zu bauen. |
| 53–60 s | Das Finale | Freiraum. Das nächste Kapitel. Das ist erst der Anfang. |

Aufbau: `film.js` (jedes Frame eine reine Funktion der Zeit), `audio/score.py` (Score + Platzierung der Stimme,
schreibt `music.wav`, `vo.wav`, `vo.json`, `beats.json`), Stimme: ElevenLabs „George“ (`audio/vo/take_a.mp3`),
Logo-Ebenen in `assets/logo/`, Shotlist, Styleguide und Critique-Log in `freiraum-next-chapter/docs/`.
