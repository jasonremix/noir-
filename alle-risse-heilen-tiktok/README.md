# Olson – Alle Risse heilen (ZAEVEN Remix) · TikTok-Preview (60 s, 9:16)

Sad-Lyric-Edit im „Liebeskummer“-Stil: große weiße Lyrics auf dem Beat, langsame Zooms, iOS-Elemente nur als
Rahmen (Statusleiste, Dynamic Island, Sperrbildschirm, Now-Playing, Vollbild-Player). Nachts um 02:47 im Regen –
beim Drop reißt das Display, im Post-Chorus „Alle Risse heil'n mit der Zeit“ verheilen die Risse zu Gold-Nähten
(Kintsugi). Beim Final-Drop reißt das Glas noch einmal, am Ende ist alles golden.

## Ablauf (Audio = 60,0-s-Schnitt aus dem Remix-Master, `../alle-risse-heilen-hardstyle/preview.py`)

| Zeit | Abschnitt | Bild | Lyric-Stil |
|---|---|---|---|
| 0,0–6,4 | Pre-Chorus | Sperrbildschirm wacht auf, Uhr, Now-Playing | Wörter steigen sanft auf |
| 6,4–9,6 | Build 1 | Dynamic Island wird zur Live-Activity „HARDSTYLE ENERGY“, Stotter-„ALLE“ | Island + Echo-Stapel |
| 9,6–22,4 | **Drop 1** | Das Glas reißt (Blitz 1) | Stempel, zweizeilig |
| 22,4–28,8 | Post 1 | Risse füllen sich gold, Sperrbildschirm zurück | Karaoke-Wipe |
| 28,8–35,2 | Lead-Drop | Vollbild-Player, Visualizer aus dem echten Spektrum, Tape-Stop = Pause | Chop-Wörter auf dem Cover |
| 35,2–38,4 | Build 2 | Vollbild-Slam „ALLE“, „HARDSTYLE / ENERGY“ | Slam |
| 38,4–51,2 | **Final** | Zweiter Riss (Blitz 2) | Riesiger Wortstapel links |
| 51,2–57,6 | Post 2 | Alles verheilt gold | Tippen mit goldenem Cursor |
| 57,6–60,0 | Ende | „Alle Risse heilen“ / „Olson · ZAEVEN Remix“, Wörter leuchten mit dem letzten Gesang | Endkarte |

Details: `docs/shotlist.md`, `docs/style_guide.md`, drei Kritikrunden in `docs/critique.md`.

## Fertige Dateien (lokal in `out/alle-risse-heilen-tiktok/`, nicht im Repo)

- `Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_TikTok_Preview_9x16.mp4` – 1080×1920, 60 fps, H.264 yuv420p,
  AAC 320 kbit/s, 60,0 s, Ton −8,5 LUFS / −1,4 dBTP (Remix-Lautstärke, kein −14-LUFS-Remaster)
- `poster_9x16.png` – Endkarte als Cover-Bild (59,25 s)

## Technik

Der Film ist Code: `film.js` + `lib/` (motion-reel-Harness `lib/motion.js`, `lib/ios.js` für die iOS-Teile als
eigene Vektoren ohne Apple-Grafiken, `lib/cracks.js` für Riss/Gold), Schrift Inter (OFL). Jedes Frame ist eine
reine Funktion der Zeit. Wortzeiten: Forced Alignment (torchaudio MMS_FA) des Lyric-Sheets gegen die Vocals des
Preview-Schnitts. Kick-Zeiten (`assets/kicks.json`) und Spektrum (`assets/spectrum.json`, `tools/spectrum.py`)
kommen aus dem Remix.

Nicht im Repo (öffentlich): `audio/` (Musik + Vocal-Stem), `lyrics.json`, `lipsync.json`, `docs/lyrics.txt`.
Neu erzeugen: `python3 ../alle-risse-heilen-hardstyle/preview.py` (braucht den Remix-Master), Lyric-Sheet nach
`docs/lyrics.txt`, dann `uv run <motion-reel>/scripts/align.py alle-risse-heilen-tiktok`.

```
node <motion-reel>/scripts/render.mjs --film alle-risse-heilen-tiktok --format 9x16 --video-only
ffmpeg -i out/alle-risse-heilen-tiktok/video_9x16.mp4 -i alle-risse-heilen-tiktok/audio/music.wav \
  -map 0:v -map 1:a -c:v copy -af volume=-0.5dB -c:a aac -b:a 320k -shortest -movflags +faststart \
  out/alle-risse-heilen-tiktok/Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_TikTok_Preview_9x16.mp4
```

## Bitte prüfen

Die Lyrics stammen aus zwei Whisper-Durchläufen + Audio-Scoring. Unsicher (nach Sinn entschieden):
- Pre-Chorus, 3. Zeile: „Ja, ich weiß das“ (oder „Ja, ich weiß, doch“)
- Chorus, letzte Zeile: „und dann noch mal“ (oder „und dann auch mal“)
- Chorus 2, 4. Zeile: „ist doch 'ne gute Story mehr“ (beide Whisper-Modelle hören dort „… Story, gell“)

Rechte: Das Video nutzt den Remix mit der Original-Stimme von Olson; vor dem Posten die Freigabe klären.
