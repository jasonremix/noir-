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

## Julia ruf mich an! (Jason Remix) – Hardtekk- und Hardstyle-Version · TikTok-Cuts

Remix von „Julia ruf mich an!“ (luisa schweig), Fis-Dur (Original 118 BPM, E-Dur), in zwei Versionen:
Hardtekk (170 BPM, 2:35, `remix.py`, Film `julia-hardtekk/`) und Hardstyle (150 BPM, 2:51, `remix_hardstyle.py`,
Film `julia-hardstyle/`).
Fertige Dateien in `exports/` (nicht im Repo):

| Datei | Inhalt |
|---|---|
| `Julia_ruf_mich_an_Jason_Remix_Hardtekk_170bpm.mp3` | kompletter Remix, 320 kbps, -9,5 LUFS |
| `Julia_ruf_mich_an_Jason_Remix_TikTok_9x16.mp4` | 30 s TikTok-Video (1080×1920, 60 fps, -14 LUFS) |
| `Julia_ruf_mich_an_Jason_Remix_Hardstyle_150bpm.mp3` | **Hardstyle-Version**, 150 BPM, 2:51, 320 kbps, -9,5 LUFS |
| `Julia_ruf_mich_an_Jason_Remix_Hardstyle_TikTok_9x16.mp4` | 30 s TikTok-Video der Hardstyle-Version |

- **Remix** (`julia-hardtekk/remix/remix.py` + `hardsynth.py`): Vocals per Demucs aus dem Original getrennt,
  mit Rubberband auf 170 BPM / +2 Halbtöne gestreckt; Kick, Tekk-Offbeat-Bass, Hardstyle-Reverse-Bass,
  Supersaw-Lead und -Pads, Drums und FX sind in Python synthetisiert. Aufbau: Intro → Strophe → Build → Drop
  (Refrain) → Telefon-Break → Strophe 2 (Reverse Bass) → Drop 2 → Bridge → „Julia, bitte ruf mich an!“-Break →
  Finale mit Lead → Post-Drop mit Vocal-Chops → Outro. Stems, Original-Spuren und Master liegen in
  `julia-hardtekk/remix/src/` (gitignored); `python remix.py` baut alles neu.
- **TikTok-Video** (`julia-hardtekk/film.js`): Ausschnitt Remix-Takt 82–103 (115,6–145,8 s): Titelzeile, Drop ins
  Finale, Post-Drop, Stopp-Schlag. Nur das Release-Cover (4x hochskaliert), Kamerafahrten und Schnitte im Beat,
  Marker-Lyrics (nur die sicher erkannten Hook-Wörter, `lyrics.json`) und handgezeichnete Akzente.
  Shotlist, Style Guide und Critique-Log in `julia-hardtekk/docs/`.
- **Hardstyle-Version** (`julia-hardtekk/remix/remix_hardstyle.py`): gleiches Arrangement bei 150 BPM, Hardstyle-Kick
  mit verzerrtem, tonalem Tail auf dem Akkord-Grundton (die Kick ist der Bass, `hardsynth.kick_hardstyle`), Reverse Bass
  in Strophe 1, Screech-Calls in den Drops, Supersaw-Lead im Finale; Vocals liegen knapp über der Kick. Der TikTok-Cut
  (`julia-hardstyle/`) ist derselbe Film auf dem 150-BPM-Raster: Remix-Takt 82–100 (131,0–161,0 s).
