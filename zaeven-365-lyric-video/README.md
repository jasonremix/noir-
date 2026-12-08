# 365 (ZAEVEN Slap House Remix) – Lyric Video

Volle Länge (2:44,5), 9:16 (Shorts / Reels / TikTok) und 16:9 (YouTube), im Stil von iOS **Karten**
und **Nachrichten** im Dunkelmodus. Der Film ist Code: jedes Bild ist `window.seek(t)` in `film.js`,
gerendert bildgenau mit 60 fps und Bewegungsunschärfe.

- Bild-für-Bild-Plan: `docs/shotlist.md` (Szenen A–M auf dem 126-BPM-Raster)
- Gestaltungsregeln: `docs/style_guide.md`
- Kritik-Runden mit Noten: `docs/critique.md`

## Was im Film passiert
Karten zeigt Berlin bei Nacht (echte OpenStreetMap-Daten, Spree und Oberbaumbrücke), die Ortskarte
„365“ steigt, „Nachricht“ wird gedrückt. In Nachrichten wird jede Zeile des Vocal-Intros Wort für Wort
getippt und auf dem Zeilenende gesendet; „365 Tage“ rollt als Zahl hoch. Build-up 1 ist eine
Navigation mit der Zeile als Abbiege-Hinweis, Drop 1 sind die iOS-Effekte Slam, Echo, Laser und Laut.
Die Standort-Blase zoomt in einen 3-D-Flug über die Spree, die Strophe ist diktiert, ihre Fahrt kommt
auf der Karte an, Build-up 2 sind Karten-Callouts, der Main Drop schwebt als Blasen über der 3-D-Stadt
mit einem Herz-Tapback auf „lieb’“ genau auf dem Downbeat. Am Ende: Rückblick durch den ganzen
Verlauf, ihr Tippen-Indikator, Sperrbildschirm mit **365**, Display aus.

## Aufbau
```
film.js              die Szenen (Regie, Kameras, Nachrichten-Verlauf, Effekte)
lib/ios.js           iOS-Bausteine in Punkten (393 pt Breite): Blasen, Tastatur, Glas, Statusleiste, Icons
lib/map.js           Kartenrenderer: Draufsicht + Perspektive mit extrudierten Gebäuden, Route, Labels
lib/motion.js        Render-Harness (seek, Federn, Easing, Unschärfe)
beats.json           exaktes 126-BPM-Raster, Takt 1 = 0,000 s, Abschnitte
lyrics.json          Zeilen mit Wortzeiten (aus der getrennten Gesangsspur ausgerichtet)
assets/map/city.json Berlin-Ausschnitt (OSM, ODbL) + Route Boxhagener Platz → Wrangelkiez
assets/vocal_env.json Lautstärke der Stimme (100 Hz) für Diktat-Welle
fonts/               Inter (SIL OFL) als Ersatz für San Francisco
tools/               grid126.py, separate.py, align_de.py, osm_extract.py, vocal_env.py
```

## Neu bauen
Aus dem Repo-Ordner (`<skill>` = motion-reel-Skill):
```
node <skill>/scripts/render.mjs --film zaeven-365-lyric-video --format 9x16 --video-only
node <skill>/scripts/render.mjs --film zaeven-365-lyric-video --format 16x9 --video-only
ffmpeg -i out/zaeven-365-lyric-video/video_9x16.mp4 -i zaeven-365-lyric-video/audio/src/song.mp3 \
  -map 0:v -map 1:a -c:v copy -c:a aac -b:a 320k -shortest out/zaeven-365-lyric-video/final_9x16.mp4
```
Der Ton ist der gelieferte Master, nicht bearbeitet (keine SFX, kein Nachmastern; für MP4 nur nach
AAC 320 kb/s umkodiert). Der Master und alles,
was aus der Stimme gewonnen wurde (`audio/src`, `audio/stems`, `audio/music.wav`), liegt nicht im Repo.

Wortzeiten neu ausrichten: `uv run tools/separate.py` (Demucs-Gesangsspur), dann
`uv run tools/align_de.py align <wav2vec2-de-Modell>` gegen `docs/lyrics.txt`.

## Text
Der Text folgt dem gelieferten Transkript, an drei Stellen korrigiert nach dem, was gesungen wird:
„Du weißt es eigentlich“ (30,7 s) statt „Du sagst, es lohnt sich“; nach „mein Kopf,“ (80 s) und bei
„Dass ich ▒▒, das lohnt sich“ (98,6 s) stehen unklare Stellen als **Unsichtbare Tinte** statt erfundener
Worte. Die Chops bei 60 s und 136 s („Dreihundertfünfundsechzig Tage“) sind als ETA-Karte gezeigt.

## Rechte
Karte © OpenStreetMap-Mitwirkende (ODbL), im Bild vermerkt. Schrift Inter (SIL OFL, `fonts/OFL.txt`).
Gestaltung nach iOS-Designsprache, aber ohne Marken: kein Apple-Logo, keine SF Symbols (eigene
Vektor-Icons), kein Gerät, kein Uber-Logo. Für Song und Gesang braucht die Veröffentlichung die Freigabe
der Rechteinhaber.
