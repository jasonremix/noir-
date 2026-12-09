# Egoist – emotionaler Piano-Beat + Songtext

| | |
|---|---|
| Tempo | 75 BPM (Half-Time-Feel, im DAW auch als 150 BPM nutzbar) |
| Tonart | F-Moll |
| Länge | 3:47 (68 Takte + Schlussakkord) |
| Master | ca. −10 LUFS integriert, True Peak −1,4 dBTP |

## Dateien

| Datei | Inhalt |
|---|---|
| `exports/Egoist_Beat_75BPM_Fm.wav` | Master, 44,1 kHz / 16 Bit, zum Aufnehmen |
| `exports/Egoist_Beat_75BPM_Fm.mp3` | 320 kbps zum Anhören |
| `exports/Egoist_Arrangement.mid` | alle Spuren als MIDI (Piano, Streicher, Chor, 808, Drums nach GM-Belegung) mit Abschnitts-Markern |
| `exports/Egoist_Piano.mid` | nur das Piano, um es mit einem eigenen Piano-Plugin neu zu spielen |
| `Songtext.md` | Text mit Zeitmarken und Tipps für die Aufnahme |
| `arrangement.json` | Abschnitte mit Start- und Endzeit (Sekunden) |
| `render_beat.py` | erzeugt alles oben reproduzierbar |

## Aufbau

| Abschnitt | Start | Takte | Was passiert |
|---|---|---|---|
| Intro | 0:00 | 4 | Piano mit Vinyl-Knistern, Filter öffnet sich, Reverse-Crash |
| Hook | 0:13 | 8 | Drums, 808, Piano-Motiv, leise Streicher |
| Part 1 | 0:38 | 16 | Piano-Arpeggien, Hi-Hats erst in Achteln, ab Takt 9 mit Rolls; Break in Takt 8 und vor der Hook |
| Hook | 1:30 | 8 | wie oben |
| Part 2 | 1:55 | 16 | 2 Takte ohne Hats, dann dichtere Rolls; ab Takt 9 Streicher und hohe Gegenstimme |
| Bridge | 2:46 | 4 | Drums aus, Melodie eine Oktave höher, Streicher und Chor, Riser und Snare-Wirbel |
| Hook | 2:59 | 8 | volle Besetzung, Melodie in zwei Oktaven, Chor |
| Outro | 3:25 | 4 | 808-Boom, dann Piano allein, Filter schließt sich, Schlussakkord bei 3:38 |

Akkord-Loop über 4 Takte: **Fm9 | D♭maj9 | A♭maj7 – E♭/G | B♭m9 – C7sus4 – C7♭9**.
Das C7♭9 am Ende (mit E statt E♭) zieht jedes Mal zurück nach F-Moll.

## Neu rendern

```bash
sudo apt-get install fluidsynth fluid-soundfont-gm ffmpeg
pip install numpy scipy mido
python3 render_beat.py            # exports/ + arrangement.json
python3 render_beat.py --stems    # zusätzlich Einzelspuren (Piano, Streicher, Chor, 808, Drums, FX, Vinyl) nach out/stems/
```

Piano, Streicher und Chor kommen aus dem frei lizenzierten Soundfont FluidR3_GM (MIT-Lizenz).
808, Kick, Snare/Clap, Hi-Hats, Crash, Riser und Vinyl-Knistern werden im Skript synthetisiert, es gibt also keine fremden Samples.
Der Zufall (Humanizing, Hat-Varianten) hängt an einem festen Seed, jeder Lauf ergibt denselben Beat.
