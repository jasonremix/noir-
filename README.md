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

## Medicine (Jason Remix) – Melodic Techno

Emotionaler 125-BPM-Rework von „Medicine“ (Daughter), komplett aus Code gebaut: Stems getrennt, Tempo und Akkorde
gemessen, alle Synths und Drums synthetisiert. Details, Aufbau und Pipeline in [`medicine-techno/`](medicine-techno/README.md).

### TikTok-Preview-Video

`medicine-reel/`: 61-Sekunden-Video (9:16) zur Preview (Breakdown → Drop 1), gebaut mit dem motion-reel-Workflow.
Eine rote EKG-Linie schlägt mit der Musik: langsam im Breakdown, rasend im Snare-Roll, Nulllinie in der
Atempause, 125 BPM ab dem Drop. Jedes Wort steht auf seiner gesungenen Silbe. Shotlist und Critique-Log in
`medicine-reel/docs/`. Das Video liegt in `out/medicine-reel/final.mp4` (nicht im Repo, wie der Ton).

### Musikvideo (16:9, ganzer Song)

`medicine-video/`: das komplette Musikvideo (6:34, 1920×1080, 60 fps) in derselben Herzmonitor-Welt, erzählt über
den ganzen Song: Nulllinie im Intro, Wiederbelebung auf „start again“, wenn die Kick einsetzt, Kapseln und
Monitore in den Grooves, der TikTok-Teil im Breakdown, eine Wand aus neun Monitoren im Drop 2, am Ende wieder die
Nulllinie. Shotlist und Critique-Log in `medicine-video/docs/`. Das Video liegt in `out/medicine-video/final.mp4`
(nicht im Repo).
