# Wolke 7 – Love Hardstyle / Hardtekk Remix

Love-Hardstyle-/Hardtekk-Version von „Wolke 7", gebaut aus dem gelieferten MP3 (akustische Gitarre + Gesang).
Alle neuen Klänge sind im Code synthetisiert (keine Samples): Hardstyle-Kick auf den Akkord-Grundtönen,
Reverse Bass, Hardtekk-Kick + Rolling Bass, Supersaws, Lead, Piano, Pads, Chor, Herzschlag, „Wolken"-Glitzer,
Riser, Snare-Rolls. Audio (Original, Stems, Master), Songtext und Wort-Zeitstempel bleiben außerhalb des Repos
(`.gitignore`, das Repo ist öffentlich).

**Ergebnis:** 160 BPM, d-Moll, 3:52, MP3 320 kbit/s (+ WAV 24 bit), −9,3 LUFS, True-Peak −1,0 dBTP
(`out/Wolke_7_Love_Hardstyle_Hardtekk_Remix_160BPM.*`). Artist-Tag und Cover werden aus dem gelieferten MP3 übernommen.

## Analyse des Originals (`grid.json`)

| | |
|---|---|
| Tempo | **nicht konstant**: 130–135 BPM (Suno), 480 Beats getrackt (Drums- + Gitarren-Stem), Rest 9 ms |
| Tonart | h-Moll, Stimmung ≈ A440 (+4…7 Cent) |
| Akkorde | Grundton pro Beat aus dem Bass-Chroma (H G D A E F♯); Refrain ≈ D – A – Hm – G, Strophe Hm – G (– Em) |
| Takte | unregelmäßig: Strophe 1 / Refrain 1 / Strophe 2 mit Downbeats auf Beat 2+4k, Refrain 2 / Bridge / Refrain 3 / Outro auf 3+4k |
| Form | Intro · Strophe 1 · Refrain 1 · Strophe 2 · Refrain 2 · Bridge · Refrain 3 · Outro (Zeilen per Whisper-Wortzeiten verortet) |
| Drop-Punkte | jeder Refrain läuft auf „Du hebst mich **hoch**" zu – „hoch" liegt auf Beat 146, 295, 383 |

## Vom Original zum Remix

- **Beat-für-Beat-Warp** (`warp.py`): jeder getrackte Beat wird per Rubber-Band-Time-Map (R3) auf das starre
  160-BPM-Raster gepinnt (1 Original-Beat = 1 Remix-Beat), danach +3 Halbtöne in einem zweiten Durchgang
  (Rubber Band ignoriert `-p` zusammen mit einer Time-Map). Ergebnis gemessen: alle Onsets ±0 ms Drift über den Song.
- **+3 Halbtöne** = die typische „sped-up" Hardtekk-Stimme, h-Moll → d-Moll.
- Abschnitte werden an ihren eigenen Downbeats geschnitten und auf Remix-Takte gelegt; die Stimme läuft in zwei
  durchgehenden Takes (Strophe 1 – Drop 1, Strophe 2 – Final), dazwischen eingefügt: Lead-Drop und Climax.
- **Synths folgen der gemessenen Harmonie** des Originals; Akkordtöne, die einen Halbton neben einem gehaltenen
  Gesangston liegen, werden aus den Voicings genommen (gesungene Vorhalte). Ein F♯ im Bass trägt D/F♯ → F/A.
- **Lead-Melodie aus der Stimme**: pyin pro 16tel, Oktavsprung-Korrektur, auf d-Moll gerastet, Achtelraster.

## Arrangement (Remix-Takte à 4 Beats = 1,5 s)

| Takte | Teil | Quelle (Original-Beat) | Was passiert |
|---|---|---|---|
| 0–7 | Intro | Akkorde von 419–451 | Herzschlag, Piano spielt die Hook, gefilterte Original-Gitarre, „Auf Wolke sieben" von fern, Kick-Tease |
| 8–18 | Strophe 1a | 2–46 | **Love-Hardstyle-Groove**: kurze Kick + Offbeat-Reverse-Bass, Gitarre, Piano, Plucks |
| 19–34 | Strophe 1b | 46–110 | **Hardtekk-Groove**: Tekk-Kick + Rolling Bass in 16teln, Hats |
| 35–43 | Pre 1 | 110–146 | ohne Kick: Piano, Pad, Gitarre; Snare-Roll, Kick-Roll, Stopp auf „Du hebst mich" |
| 44–61 | **DROP 1** | 146–218 | Drop auf „hoch": gestimmte Kicks, Supersaws, Claps, Piano-Arpeggien |
| 62–77 | **LEAD-DROP** | Melodie/Akkorde 383–447 | Supersaw-Lead spielt die Schlussrefrain-Melodie, Chops, Screech, Tape-Stop |
| 78–88 | Break | 219–263 | Strophe 2: Gitarre, Piano, Chor, Herzschlag, keine Kick |
| 89–96 | Pre 2 | 263–295 | Tekk-Groove → Build → Stopp auf „Du hebst mich" |
| 97–109 | **DROP 2** | 295–347 | Refrain 2 |
| 110–118 | Bridge | 347–383 | Piano, Chor, Gitarre; Build; Stopp auf „Denn du hebst mich" |
| 119–135 | **FINAL** | 383–451 | Schlussrefrain: Oktav-Saws, Chor, Lead-Double, 16tel-Hats |
| 136–143 | **CLIMAX** | Melodie/Akkorde 419–451 | Lead: „Kein Ende … wo unsere Liebe brennt", Chops |
| 144–150 | Outro | 451–479 | Original-Gitarren-Outro, Kick-Filter schließt, Piano, Herzschlag |
| 151 | Ende | – | letzte Kick mit Ausklang, Impact, „Auf Wolke sieben" im Hall |

Pegel (K-gewichtet, Busse vor dem Master): Stimme in den Drops 0–1 LU an der Kick, Supersaws 6–9 LU darunter.

## Neu rendern

```bash
pip install -r requirements.txt && apt-get install rubberband-cli
mkdir -p in work out
ffmpeg -i <Wolke_7>.mp3 -map 0:a -ar 44100 in/song.wav
ffmpeg -i <Wolke_7>.mp3 -an -c:v copy in/cover.jpg
ffprobe -v error -show_entries format_tags=artist -of default=nw=1:nk=1 <Wolke_7>.mp3 > in/artist.txt
python3 sep.py              # Stems (Demucs htdemucs_ft, ~8 min CPU)
python3 measure_grid.py     # getrackte Beats -> work/beats.npy (grid.json enthält das eingefrorene Ergebnis)
python3 warp.py             # Stems auf 160 BPM, +3 HT -> work/w_*.wav
python3 melody.py           # Gesangsmelodie pro 16tel -> work/melody16.npy
python3 render.py           # Arrangement, Synths, FX, Mix -> work/mix.npy (+ Busse, arrangement.json)
python3 master.py -8.5      # Master + MP3 (mit Cover) -> out/
python3 review.py           # Spektrogramm, Pegel je Takt, LUFS je Bus und Teil -> work/review.png
```

`analyze.py` und `transcribe.py` sind die Analysewerkzeuge (Akkord-/Formtabelle, Wortzeiten des Gesangs).
