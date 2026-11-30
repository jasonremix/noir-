# Medicine (Jason Remix) – Melodic Techno

Emotionaler Melodic-Techno-Rework von „Medicine“ (Daughter). 125 BPM, Cm / Es-Dur, 6:34 min,
gemastert auf −9 LUFS integriert, True Peak −2,5 dBTP.

Daughter haben „Medicine“ auf einen Click mit 62,5 BPM eingespielt (über den ganzen Song < 10 ms Abweichung).
Bei 125 BPM entspricht jeder Original-Takt genau zwei Techno-Takten. Stimme und Gitarre liegen deshalb
**ohne Time-Stretching** im Raster, die Stimme bleibt unangetastet. Die Harmonik übernimmt die Akkordfolge des
Originals (Cm – Ab – Es – B, vi–IV–I–V), je zwei Takte pro Akkord.

![Spektrogramm](analysis/spectrogram.png)

## Aufbau

| Takt | Zeit | Teil | Was passiert |
|---|---|---|---|
| 1–16 | 0:00 | Intro | Supersaw-Pads, Original-Gitarre im Hall, Felt-Piano, Vocal-Choir. „Pick it up … and start again“ |
| 17–32 | 0:31 | Kick-in | Kick blendet gefiltert ein, Rumble, Hats, Arp, „second chance … irrelevant“ |
| 33–64 | 1:01 | Groove / Verse | Rolling Bass, Clap, Percs. „You could still be what you want to“, „warm heart, beautiful brain“, „from all the medicine“ |
| 65–72 | 2:03 | Peak | Ride, treibender 16tel-Bass, „medicine“-Calls mit Delay-Throws |
| 73–104 | 2:18 | **Breakdown** | Drums raus. Piano, Gitarre, Choir, die großen Zeilen im 9-Sekunden-Hall, Snare-Roll und Riser, eine halbe Taktlänge nur die Stimme: der Drop landet mitten in „disintegrating“ |
| 105–136 | 3:20 | **Drop 1** | Lead spielt die B–G–Es-Figur aus der Gesangsmelodie, „from all the medicine“ ×3 |
| 137–152 | 4:21 | Break 2 | „…when you met me“, Stotter-Build auf „me-me-me-medicine“, Atempause |
| 153–176 | 4:52 | **Drop 2** | „…when I met you“, „you, you, you“, Lead zum Schluss eine Oktave höher |
| 177–200 | 5:38 | Outro | „Pick it up … start again“, „warm heart …“, die letzten Worte „from all the medicine“ im Hall |

## Fertige Dateien

`exports/` (nicht im Repo, siehe unten):

- `Medicine (Jason Remix) - Melodic Techno.wav` – 24 bit / 44,1 kHz Master
- `Medicine (Jason Remix) - Melodic Techno.mp3` – 320 kbit/s
- `Preview - Breakdown into Drop.mp3` – 1 Minute, Takt 89–120

## Pipeline (reproduzierbar)

Alles ist Code: Jeder Klang außer den Original-Stems wird in `engine.py` und `instruments.py` synthetisiert
(numpy/numba: PolyBLEP-Oszillatoren, Supersaw, TPT-State-Variable-Filter, Faltungshall, Ping-Pong-Delay,
Sidechain, Limiter).

```bash
ffmpeg -i Medicine.mp3 -vn -ar 44100 -ac 2 -c:a pcm_f32le src/medicine.wav
python3 sep_mdx.py src/medicine.wav Kim_Vocal_2.onnx stems_fast/vocals.wav stems_fast/instrumental.wav  # UVR MDX-Net
python3 analyze.py stems_fast/instrumental.wav stems_fast/vocals.wav   # Tempo, Akkorde, Phrasen -> analysis/analysis.json
python3 transcribe.py stems_fast/vocals.wav small                       # Wort-Zeitstempel (faster-whisper)
python3 render.py --out out/final.wav --stems out/stems                 # Arrangement + Mix + Master
python3 critique.py out/final.wav out/stems                             # Lautheit pro Teil, Vocal-Präsenz, Spektralbalance
python3 spectro.py out/final.wav analysis/spectrogram.png
```

- `analysis/plan.json`: das Arrangement der Stimme. Jeder Clip ist `[Original-Takt von, bis, Verschiebung, Gain]`.
  Eine Verschiebung um ein Vielfaches von 8 Takten hält die Zeile über ihrem Original-Akkord.
- `render.py`: Arrangement-Map (welches Element in welchem Takt), Automationen (Filter, Gains, Makrodynamik), Mix und Master.

## Rechte

„Medicine“ ist ein Song von Daughter (Elena Tonra, Igor Haefeli, Remi Aguilella). Der Remix verwendet die
Original-Gesangsspur. Für eine Veröffentlichung (DistroKid, Spotify, SoundCloud usw.) braucht es eine Freigabe der
Rechteinhaber (Label/Verlag). Ohne Freigabe ist der Track für private Zwecke und DJ-Sets gedacht. Original-Audio,
Stems und der fertige Mix liegen deshalb nicht im Repo (`.gitignore`), nur der Code und die Analyse.
