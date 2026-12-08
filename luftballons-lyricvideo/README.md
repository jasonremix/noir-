# ZAEVEN – 99 Luftballons (Melodic Hardstyle Remix): Lyric-Video 16:9

Ein Lyric-Video in iOS-Designsprache. Die Geschichte läuft über die Oberflächen eines Telefons, von der Abenddämmerung
bis zum Sonnenaufgang: Wetter, Karte, Kurzvideo-Feed, Stories, Chat, eine Karte in Asche, die App-Übersicht und
der Sperrbildschirm. Alle Icons sind generische Piktogramme aus Code. Es gibt keine echten App-Logos, App-Namen
oder nachgebauten Screens. Die Signatur: Jede Note der Lead-Hook lässt einen Ballon steigen, die Höhe folgt der Tonhöhe.

- Plan: [`docs/style_guide.md`](docs/style_guide.md), [`docs/shotlist.md`](docs/shotlist.md) (29 Shots auf dem Beat-Raster)
- Critique-Runden: [`docs/critique.md`](docs/critique.md)
- Film: [`film.js`](film.js), eine reine Funktion der Zeit (`window.seek(t)`), gerendert mit dem motion-reel-Renderer

## Text

Das Video zeigt den Songtext nicht. [`timing.json`](timing.json) enthält für jedes gesungene Wort nur die Zeit und
die Länge; ausgeschrieben sind nur die Titelwörter „99“ und „Luftballons“. Jedes andere Wort erscheint als
Platzhalter in Wortlänge, der auf dem gesungenen Wort aufleuchtet.

Mit einem lizenzierten Textblatt vom Verlag wird daraus das Lyric-Video mit Wörtern:

1. Textblatt nach `docs/lyrics.txt` legen (Format von `align.py` aus dem motion-reel-Skill).
2. `uv run <skill>/scripts/align.py luftballons-lyricvideo` schreibt `lyrics.json`. Danach umbenennen in
   `lyrics_licensed.json`.
3. Neu rendern. `film.js` lädt `lyrics_licensed.json`, sobald die Datei existiert, und setzt die Wörter
   an die Stelle der Platzhalter.

Textblatt und `lyrics_licensed.json` bleiben lokal (`.gitignore`).

## Daten

| Datei | Inhalt | Erzeugt von |
|---|---|---|
| `beats.json` | 150 BPM, Downbeat 0,504 s, 501 Schläge, Abschnitte | `beats.py --full` |
| `timing.json` | Wortzeiten und -längen, Story-Anker, nur Titelwörter als Text | `tools/make_timing.py` |
| `music.json` | Kicks, Crashes, Chops, Lead-, Final- und Klavier-Noten, Tape-Stop, Atempausen | `tools/music_events.py` |
| `audio/` | Remix-Master (lokal, nicht im Repo) | Remix-Pipeline |

## Rendern

Aus dem Projektordner (`<skill>` = motion-reel-Skill):

```
node <skill>/scripts/render.mjs --film luftballons-lyricvideo --contact --every 2     # Kontaktbogen
node <skill>/scripts/render.mjs --film luftballons-lyricvideo --video-only --workers 4  # Bild 1920×1080, 60 fps
ffmpeg -i out/luftballons-lyricvideo/video_16x9.mp4 -i luftballons-lyricvideo/audio/music.wav \
  -map 0:v -map 1:a -c:v copy -af volume=-1.8dB -c:a aac -b:a 320k -movflags +faststart \
  -shortest out/luftballons-lyricvideo/final.mp4
```

Der Ton ist der Remix-Master ohne zweites Mastering und ohne zusätzliche SFX. Nur der Pegel ist um 1,8 dB
abgesenkt: Ungekürzt überschwingt der AAC-Encode auf +0,7 dBTP. Mit der Absenkung misst `final.mp4`
−10,1 LUFS und −1,6 dBTP, wie beim MP3 des Remixes mit eigenem Gain.

## Rechte

Vor einer Veröffentlichung müssen die Rechte an Originalaufnahme, Komposition und Bearbeitung geklärt sein.
Für die Anzeige des Songtexts braucht es zusätzlich die Erlaubnis des Musikverlags.
