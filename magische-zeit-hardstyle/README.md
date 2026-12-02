# Magische Zeit (ZAEVEN Remix) – Winter Hardstyle

Winter-Hardstyle-Remix von „Magische Zeit“, gebaut aus dem gelieferten MP3. Alle neuen Klänge sind im Code
synthetisiert (keine Samples): Hardstyle-Kick, Supersaws, Lead, Glockenspiel, Spieluhr, Schlittenglocken,
Kirchenglocken, Chor-Pad, Wind, Eis-Riser, Frost-Screech. Audio (Original, Stems, Master) bleibt außerhalb des
Repos (`.gitignore`, das Repo ist öffentlich).

**Ergebnis:** 158 BPM, G♯-Moll, 3:11, WAV 24 bit + MP3 320 kbit/s, −8,9 LUFS, True-Peak −1,0 dBTP
(`out/Magische_Zeit_ZAEVEN_Remix_Winter_Hardstyle_158BPM.*`).

![Arrangement](docs/arrangement.png)

## Analyse des Originals (Ergebnis in `grid.json`)

| | |
|---|---|
| Takt | **6/8** auf einem festen Puls von 157,99 BPM (0,37976 s, Drum-Stem-Onsets, Rest 6 ms, keine Drift); Kick auf Puls 0, Snare/Hat auf Puls 3 |
| Tonart | G♯-Moll |
| Akkorde | Strophe 1 G♯m F♯ │ E G♯m/D♯ (halbtaktig) · Refrain **G♯m – F♯ – Fm – E** (ein Akkord pro Takt, chromatisch fallender Bass) · im Schlussrefrain ist der F♯-Takt ein F♯sus4 |
| Form (Takte) | 0–1 a cappella „Magische Zeit, bist du bereit?“ · 2–9 Strophe 1 · 10–17 Refrain „Frohe, frohe, frohe Weihnacht(en)“ · 18–25 Strophe 2 · 26–33 Refrain-Variante · 34–37 Bridge · 38–45 Strophe 3 · 46–53 Schlussrefrain · 54–61 Outro „Magische Zeit …“ |
| Hook | „Fro-he, fro-he, fro-he Weih-nacht“ steigt Fis–Gis–Ais–H–Cis–Dis (pyin), Wortzeiten per Forced Alignment |

## Vom 6/8 zum Hardstyle – ohne Time-Stretch

Der Puls des Originals liegt mit 158 BPM genau im Hardstyle-Tempo. Der Remix setzt **auf jeden Puls eine Kick**:
Ein Originaltakt (6 Pulse, 2,28 s) wird ein Remix-Takt mit sechs Kicks, Claps auf 2-4-6 (die Snare des Originals auf
Puls 4 fällt auf einen Clap). Die Stimme läuft dadurch unverändert in ihrem eigenen Tempo und Timing – kein
Rubber Band, keine Artefakte. Phrasen bleiben 8 Takte lang (= 12 Vierertakte für DJs).

## Arrangement (Remix-Takte à 6 Kicks)

| Takte | Zeit | Teil | Quelle | Was passiert |
|---|---|---|---|---|
| 0–3 | 0:01 | Intro | Takt 0–1 | Wind, Kirchenglocke, „Magische Zeit, bist du bereit?“ a cappella, Spieluhr spielt die Hook |
| 4–7 | 0:10 | Intro-Kick | – | gefilterte Kick öffnet, Offbeat-Plucks, Chor, „Magische Zeit“ aus der Ferne, Eis-Riser |
| 8–11 | 0:19 | Strophe 1a | 2–5 | Stimme + Keys, keine Kick; Kirchenglocken auf „ding, ding, ding“ (gesungen H–Ais–Gis, genau auf den Schlägen 3-4-5) |
| 12–15 | 0:28 | Strophe 1b | 6–9 | Kick, Claps, Schlittenglocken in Achteln; Takt 15 Build: Kick-Rolle, Snare-Rolle, Riser, „Weih-“-Stotterer |
| 16–23 | 0:38 | **DROP 1** | 10–17 | „Frohe, frohe, frohe Weihnachten“: gestimmte Kicks (G♯1 F♯1 F1 E1), Supersaws (Sidechain), Glockenspiel-Arpeggien, 1/16-Schlittenglocken, Kirchenglocke |
| 24–30 | 0:56 | **LEAD-DROP** | Musik 10–16 | Supersaw-Lead spielt die Refrain-Melodie (aus der Stimme gemessen), Glockenspiel verdoppelt, „Weihnacht“-Chops, Frost-Screech, Tape-Stop |
| 31 | 1:12 | a cappella | 17 | „Spürst du, wenn Hände wieder Brücken bauen“ |
| 32–39 | 1:14 | Break | 18–25 | ohne Kick: Keys, Chor, Pad, Wind, Stimme im großen Raum; Kick-Tease ab 38 |
| 40–47 | 1:32 | Mid | 26–33 | Kick kommt zurück (Filter öffnet), Plucks |
| 48–51 | 1:51 | Bridge | 34–37 | „Und dass tausend kleine Wunder …“ – Pad, Chor, keine Kick |
| 52–59 | 2:00 | Build | 38–45 | Strophe 3: Kick-Tease → volle Kick → Rolle, Snare-Rolle, Riser, Kirchenglocken; Stopp auf „Weihnacht ist hier“ |
| 60–67 | 2:18 | **FINAL DROP** | 46–53 | Schlussrefrain, volle Supersaws, 1/16-Hats |
| 68–75 | 2:36 | **CLIMAX** | 54–61 | „Magische Zeit, bist du bereit?“ – Oktav-Saws, Chor, Lead-Echo |
| 76–79 | 2:54 | Outro | – | Kick-Filter schließt, Spieluhr spielt die Hook, Wind, „Magische Zeit“-Echo |
| 80 | 3:03 | Ende | – | letzte Kick mit Ausklang, Impact, Kirchenglocken, „Weihnacht“ im Hall |

## Sound-Entscheidungen

- **Kick** (`synths.hardkick`): Klick + Punch-Sweep + verzerrter Tail auf dem Akkord-Grundton (Fenster E1…D♯2),
  sauberer Sub unter 110 Hz, Mitten verzerrt, Tiefpass schließt über den Schlag. Tonhöhe nachgemessen (±0,1 HT).
- **Stimme vorne:** HP, De-Esser, zwei Kompressoren, Präsenz +3 dB @ 3,2 kHz, parallele Sättigung über 700 Hz;
  vocal-gesteuerter Dynamic-EQ senkt Musik, Saws, Pads und Kick um 2,2–2,4 kHz, sobald gesungen wird.
  Gemessen (K-gewichtet): Stimme in den Drops 0,4–1,4 LU unter der Kick, im Präsenzband +2,5 … +4,8 dB über allem anderen.
- **Harmonie-Check:** Chroma der Synth-Busse gegen die Original-Musik pro halbem Takt; daraus F♯sus4 im Schlussrefrain
  und „kein Synth-Akkord“ im Übergangstakt 37.
- **Winter-Farben:** Kirchenglocken (gestimmte Teiltöne: Hum, Prime, Mollterz, Quinte, Nominal), Schlittenglocken
  (Jingle-Cluster), Glockenspiel/Spieluhr (FM), Chor („o“/„a“-Formanten), Wind (gefiltertes Rauschen mit Böen),
  Eis-Riser (Wolke hoher Glöckchen).
- **Master:** Glue-Kompressor, Soft-Clip vor dem Limiter, True-Peak-Ceiling per 4×-Oversampling.

## Neu rendern

```bash
pip install -r requirements.txt
mkdir -p in work out
ffmpeg -i <Magische_Zeit>.mp3 -ar 44100 in/song.wav
python3 sep.py              # Stems (Demucs htdemucs_ft, ~4 min CPU)
python3 render.py           # Arrangement, Synths, FX, Mix -> work/mix.npy (+ Busse, arrangement.json)
python3 master.py -8        # Master + MP3 -> out/
python3 review.py           # Spektrogramm, Pegel je Takt, LUFS je Bus und Teil -> work/review.png
```
