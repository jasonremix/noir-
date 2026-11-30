# LEZA – Schlechter Einfluss (Uptempo Festival Remix)

Uptempo-Festival-Version von „Schlechter Einfluss“ (LEZA), gebaut aus dem Original-Song und drei Kick-Samples
(Uptempo-Kick-Loop 217 BPM, Horns-Feedback-Hardstyle-Kick in C-Moll, Distorted-Feedback-Kick).
Der Remix ist Code: jede Stelle im Arrangement, jeder Effekt und jede Kick-Stimmung steht in `render.py`.
Audio (Original, Stems, Master) bleibt außerhalb des Repos (`.gitignore`).

**Ergebnis:** 200 BPM · F-Moll · 2:19 · −7,7 LUFS integriert · −1,0 dBTP · WAV 24 bit + MP3 320 kbit/s

![Arrangement](docs/arrangement_200bpm.png)

## Analyse des Originals

| | |
|---|---|
| Tempo | 150,99 BPM (konstant, kein Drift), erster Downbeat bei 0,646 s (`grid.json`) |
| Tonart | F-Moll |
| Akkorde | ein Akkord pro Takt, 4-Takt-Zyklus **As – C – Fm – Des** (Rap-Teil: As – Des/H – Ges/F – Des) |
| Hook | „Deine Eltern sagen über mich, dass ich nur ein **schlechter Einfluss** bin“ – „Einfluss“ landet auf dem Downbeat |
| Form (Takte) | Intro 0–3 · Hook 4–19 · Break 20–21 · Instrumental 22–27 · Hook 28–43 · Rap 44–51 · Bridge 52–59 · Hook 60–75 · Instrumental 76–83 · Outro 84–91 |

## Arrangement (200 BPM, 1 Takt = 1,2 s)

| Takte | Zeit | Teil | Quelle (Original-Takte) | Was passiert |
|---|---|---|---|---|
| 0–7 | 0:00 | Intro | Synths 52–59 + Bass | Low-Pass-Sweep 350 Hz → 9 kHz, Chorus/Weite, ferne Hook-Zeile mit Hall + Delay, gedämpfte Kick ab Takt 4, Noise-Riser, Reverse-Crash |
| 8–15 | 0:10 | Kick-Intro | Instrumental-Hook 20–27 | Uptempo-Kick auf Grundton, Melodie gefiltert (LP öffnet), Chop „schlechter EINFLUSS“, Offbeat-Hats, Kick-Rolls |
| 16–31 | 0:19 | Hook 1 | Vocals + Synths 4–19 | Uptempo-Kick, Sidechain, Delay-Throw auf „…bin“ |
| 32–39 | 0:38 | Rap | Vocals 44–51 | Uptempo-Kick folgt der Rap-Basslinie, Power-Chord-Supersaw-Pad (Original hatte dort nur 808) |
| 40–47 | 0:48 | Break | Vocals, Synths, Bass 52–59 | keine Kicks, Impact + Downlifter, viel Raum |
| 48–55 | 0:58 | Build-up | Vocals + Synths 60–67 | Snare-Roll ¼ → ⅛ → 1/16 → 1/32 mit steigender Tonhöhe, Noise- + Supersaw-Riser, HP-Sweep, Kick-Roll mit öffnendem Filter, Vocal-Stutter, Gap mit Reverse-Reverb + „schlechter…“ |
| 56–71 | 1:07 | **DROP 1** | Instrumental 76–83 (2×) | Horns-Hardstyle-Kick auf As–C–F–Des, Drive auf der Hook-Melodie, Vocal-Chops (dry / Radio-Filter), Feedback-Screech in Takt 62/70, Tape-Stop am Ende |
| 72–87 | 1:26 | Hook 2 | Vocals + Synths 28–43 | Horns-Kick unter der Hook, Mini-Build mit Kick-Roll + Snare-Roll, Gap |
| 88–103 | 1:46 | **DROP 2** | Instrumental 76–83 (2×) | wie Drop 1 + Bitcrush-Chops, Screech in Takt 94/102, zweite Hälfte mit 1/16-Hats und Phaser |
| 104–111 | 2:05 | Outro | Vocals + Synths 84–91 | Uptempo-Kick bis Takt 109, dann LP-Sweep runter, Delay-Throw, Tape-Stop |
| 112 | 2:14 | Final | – | letzte Horns-Kick mit vollem Ausklang, Crash, Impact, „schlechter EINFLUSS“ mit Hall |

## Sound-Entscheidungen

- **Kicks folgen den Akkord-Grundtönen** (F1 … E2). Die Kicks werden per Resampling gestimmt (wie Tape/Sampler);
  die Uptempo-Kick hat einen „wobbelnden“ Körper (62 → 46 → 51 Hz), deshalb misst `render.py` jede Variante im
  tatsächlichen Abspielfenster (Harmonic-Salience) und wählt die Stimmung mittig in einem stabilen Bereich.
  Verifiziert: alle Kicks innerhalb ±10 Cent.
- **Uptempo-Kick** (Loop, 217 BPM) für die Vocal-Teile, **Horns-Kick** für Drops und Hook 2 (2 dB lauter).
  **Feedback-Kick** +1,95 HT als Screech: das Pfeifen (Fis6 → As6) ist Terz von Fm.
- **Original-Drums und 808 raus** (Demucs htdemucs_ft), damit die Kick den Bass macht; Bass-Stem nur dort, wo keine Kick läuft (Intro, Break, Anfang Build-up).
- **Time-Stretch** 151 → 200 BPM mit Rubber Band (Formanten erhalten). Rubber Band driftet hier um ~380 ppm
  (nach 100 s ≈ 38 ms zu spät = Flams zwischen Kick und Synths). `stretch.py` misst den Drift und korrigiert ihn
  per Resampling um (1 + k) – Rest-Drift < 1 ppm, Tonhöhenänderung < 1 Cent.
- **Master:** Glue-Kompressor, Soft-Clip vor dem Limiter, Ceiling per 4×-Oversampling → True-Peak −1,0 dBTP.

## Neu rendern

```bash
pip install -r requirements.txt
mkdir -p in work out
cp <Original>.mp3 in/ && ffmpeg -i in/<Original>.mp3 -map 0:a -ar 44100 in/song.wav
cp <uptempo-kick-loop 217bpm>.wav in/uptempo_loop.wav
cp <horns-kick C-Moll>.wav        in/horns_kick.wav
cp <feedback-kick one-shot>.wav   in/feedback_kick.wav

python3 sep.py              # Stems (Demucs, ~4 min CPU)
python3 stretch.py 200      # Stretch + Drift-Korrektur
python3 render.py 200       # Arrangement, Kicks, FX, Mix -> work/mix_200.npy (+ Bus-Stems)
python3 master.py 200 -7    # Master + MP3 -> out/
python3 review.py 200       # Spektrogramm + Pegel je Takt -> work/review_200.png
```

Anderes Tempo (z. B. 180 wie „Heldenzeit“, oder 217 wie der Kick-Loop): `stretch.py 180`, `render.py 180`,
`master.py 180 -7`. Das Arrangement ist in Takten definiert und skaliert mit.
`measure_grid.py` misst das Beat-Raster neu; für diesen Song gilt das validierte Raster in `grid.json`.
