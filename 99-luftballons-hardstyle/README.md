# ZAEVEN – 99 Luftballons (Melodic Hardstyle Remix)

Melodic-Hardstyle-Remix des Originals von Nena, mit der Originalstimme aus der Aufnahme.
Das Projekt ist reiner Code: jede Spur entsteht beim Rendern aus der Originalaufnahme und aus Synthesizern in Python.
Es gibt keine DAW-Session.

**Rechte:** Die Remix-Bearbeitung setzt voraus, dass die Originalaufnahme rechtmäßig vorliegt und zur Bearbeitung
freigegeben ist. Vor einer kommerziellen Veröffentlichung müssen die Rechte an Master, Komposition und Text sowie an der
Bearbeitung und Veröffentlichung geklärt sein: Label bzw. Masterrechte, Verlag/GEMA und die Bearbeitungsgenehmigung.
Audio, Stems, Liedtext und Worttimings liegen deshalb nur lokal (`in/`, `work/`, `out/` sind in `.gitignore`).

| | |
|---|---|
| Tempo | **150 BPM**, 4/4 |
| Tonart | **E-Dur** (Originaltonart, Stimme nicht transponiert) |
| Harmonik | E – F#m – A – B (I – ii – IV – V), ein Akkord pro Takt; zweite Hälfte jedes B-Takts als Bsus4 |
| Länge | ca. 3:17 (Ausklang mit Fade) |
| Master | __MASTER_LUFS__ LUFS integriert, True Peak __MASTER_TP__ dBTP, LRA __MASTER_LRA__ LU |
| Format | WAV 44,1 kHz / 24 Bit, MP3 320 kbit/s (Tags: ZAEVEN, 150 BPM, Key E) |

## Lieferumfang (lokal in `out/`)

| Datei | Inhalt |
|---|---|
| `ZAEVEN_-_99_Luftballons_Hardstyle_Remix_150BPM.wav` / `.mp3` | Master, voller Remix |
| `…_Instrumental.wav` / `.mp3` | ohne Gesang, Vocal-Chops bleiben drin |
| `…_Instrumental_No_Chops.wav` / `.mp3` | ohne Gesang und ohne Chops |
| `…_Premaster.wav` | ungemasterter Mix, Peak −6 dBFS, für ein externes Mastering |
| `stems/` | Gruppen-Stems: Kick, Bass, Synths, Vocals, Chops, FX (premaster, summieren sich zum Mix) |
| `master.json` | Pre-Gain, LUFS, True Peak, LRA pro Datei |

## Analyse des Originals

- **Stems:** Demucs `htdemucs_ft` trennt die Aufnahme in Vocals, Drums, Bass und Other (`sep.py`).
- **Tempo:** Das Original hat drei Tempo-Regionen:
  - Intro-Strophe: frei gespielt, etwa 150 BPM.
  - Band-Teil: etwa 193 BPM, mit leichter Drift.
  - Schlussstrophe: wieder frei.
- **Beat-Raster:** Den Band-Teil misst `measure_grid.py` mit librosa-Beat-Tracking, Prior 193 BPM, Onset-Verfeinerung und Glättung.
- **Takte in den freien Teilen:** Für Intro und Schlussstrophe richtet `free_grid.py` die bekannte Akkordfolge per Viterbi auf das Chroma von Other und Bass aus. Das ergibt eine Taktgrenze pro Akkordwechsel.
- **Tonart:** E-Dur. Bestätigt über Chroma, Akkordtabelle (`analyze.py`) und die gesungene Melodie.
- **Melodie:** pyin pro Sechzehntel auf dem gewarpten Gesang (`melody.py`). Daraus folgen:
  - Kollisionsprüfung für die Akkord-Voicings.
  - Die Lead-Melodie, nach Konsens über alle zwölf Zeilen der Band-Strophen transkribiert (`HOOK_A`, `HOOK_B` in `render.py`).
- **Worttimings:** faster-whisper, nur lokal. Damit wurden Schnittpunkte und Chops gefunden.

## Tempo-Anpassung ohne Tonhöhenänderung

`warp.py` legt jede Region per Rubber Band R3 und Time-Map auf das 150-BPM-Raster:

- **Band-Teil:** ein Originalbeat wird zu einem Remixbeat, das ist eine Dehnung um 1,29.
- **Intro und Schlussstrophe:** ein Originaltakt wird zu einem Remixtakt. Die Stimme bleibt dort fast in natürlichem Tempo.

Die Tonhöhe bleibt überall unverändert, es gibt keinen Pitch-Shift.
Gemessen auf Klick-Tests liegt der Versatz bei ±3 ms.

Ein Rubber-Band-Fehler ignoriert den ersten Keyframe nach `0 0`. Ein stilles Pre-roll von 0,25 s, das 1:1 gemappt und danach wieder abgeschnitten wird, umgeht ihn.

## Arrangement

Takt R0 beginnt bei 0,5 s; ein Takt dauert 1,6 s.

| Teil | Takte | Zeit | Inhalt |
|---|---|---|---|
| Intro | R0–21 | 0:00–0:34 | Drone, Air, Radar-Pings; Piano und ein „Radio“-Chop der Stimme deuten die Hook an. Danach die Intro-Strophe im natürlichen Tempo über den gefilterten Original-Keys. Keine Kick. |
| Strophe | R22–38 | 0:35–1:01 | Erste Band-Strophe, stimmzentriert. Pulse-Kick, Offbeat-Sub, Achtel/Sechzehntel-Arps, Hats, Rim, Shaker. |
| Build | R38–50 | 1:01–1:20 | Dritte Band-Strophe (Zeilen 1–4). Kick-Tease mit Lowpass, Snare-Roll, Chops und Stutter, Riser, Saws öffnen sich. Am Ende ein Breath mit dem letzten Wort allein. |
| **Main Drop** | R50–70 | 1:20–1:52 | Getunte Hardstyle-Kick, Sub und Offbeat-Midbass. R50–58 spielt der Lead die Hook (Supersaw + Oktave), Chops antworten in den Pausen. R58–66: Stimme (vierte Strophe, Zeilen 5–8) über Saws und Arps. R66–70: Reprise, Screech, Tape-Stop. |
| Breakdown | R70–86 | 1:52–2:18 | Kick raus. Schlussstrophe Takte 1–8, ab Takt 5 a cappella über einer Drone. Dann Piano-Hook, Strings, Chor. |
| Final Build | R86–94 | 2:18–2:31 | Schlussstrophe Takte 9–16. Saws öffnen, Snare-Roll, Reverse-Reverb-Swell; vor dem Drop klingt das letzte Wort allein. |
| **Final Drop** | R94–114 | 2:31–3:03 | Größter Teil. R94–102: Lead in Oktaven und Terzen, Chor. R102–110: Stimme (erste Strophe, Zeilen 1–2 und 7–8), vom Lead leise gedoppelt. R110–114: Lead und die wiederholte Titelzeile. Sechzehntel-Hats. |
| Outro | R114–122 | 3:03–3:16 | Kick-Filter schließt, Piano-Hook, die Titelworte aus dem Intro weit weg, letzter langer Hit bei R122, Ausklang. |

## Sounddesign

- **Kick:** Hardstyle-Kick, synthetisiert (Punch, Distortion-Tail). Pro Akkord auf den Grundton gestimmt: E1, F#1, A1, B1. Der Tail ist auf den Takt geschnitten. Die Fills (END4/END8) sitzen am Ende jeder 8-Takt-Phrase.
- **Bass:** drei Schichten mit getrennten Aufgaben.
  - Sub (Sinus, Grundton).
  - Offbeat-Midbass mit Sidechain auf die Kick.
  - Breite obere Synth-Bass-Schicht ab 180 Hz.
  - In der Strophe ersetzen Pulse-Kick und Offbeat-Sub die Hardstyle-Kick.
- **Synths:**
  - Supersaw-Akkorde mit Add9- und m7-Farben.
  - Supersaw-Lead mit Oktave, im Final Drop zusätzlich Terzen.
  - Pluck-Arps, Pads, gestrichene Strings.
  - Chor („o“/„a“), Piano, Music Box.
  - Cineastische Drone und Air, Radar-Ping als wiederkehrendes Motiv.
  - Die Voicings lassen Töne weg, die einen Halbton neben einem gehaltenen Gesangston liegen.
- **Drums und FX:** Claps, Snares, Open/Closed Hats, Rim, Shaker, Crashes und Reverse-Crashes, Snare-Rolls, Noise- und Saw-Riser, Downlifter, Impacts, Reverse-Reverb-Swells aus der Stimme, Tape-Stop.
- **Vocal-Chops:** nur aus der Originalstimme. Titelzeile, letztes Wort, erste Silbe, als „Radio“, „dry“ und „far“. Stutter vor den Drops.

## Mixing

- **Stimme:**
  - Bleed-Gate, De-Esser bei 6,8 kHz, Hochpass 105 Hz.
  - Kompressor −24 dB / 3:1.
  - EQ: −2,5 dB bei 300 Hz, +3 dB bei 3,1 kHz, +2 dB Shelf ab 10 kHz.
  - Zweiter Kompressor −14 dB / 2:1, dazu parallele Sättigung.
  - Eigener Hall- und Delay-Send mit Throws an Zeilenenden.
  - Pegel-Automation pro Teil: intim im Intro, in den Drops präsent.
- **Kick und Bass:** Sidechain-Kurven aus den echten Kick-Hits auf Sub, Midbass, Saws, Pads und Arps. Die Kick bleibt allein auf dem Downbeat, der Bass sitzt auf dem Offbeat. Die Kick-Grundtöne folgen den Akkorden, damit nichts schwebt.
- **Maskierung:** Ein dynamischer EQ auf ca. 2,4 kHz senkt Saws, Leads, Arps und Pads nur dann, wenn die Stimme singt. Das gilt nur im vollen Mix; die Instrumentals bekommen die ungeduckten Busse.
- **Sends:** Hall und Delay laufen getrennt für Stimme, Chops und Musik. So bleiben die Instrumentals frei von Gesangsfahnen.
- **Kontrolle:**
  - Lautheit pro Bus und Teil (`levels.py`, K-gewichtet).
  - Präsenzband 1–5 kHz Stimme gegen Rest.
  - Low-End unter 120 Hz Kick gegen Bass (`review.py`).
  - Spektrogramm und Pegel pro Takt (`work/review.png`).

## Mastering (`master.py`)

Die Kette, in dieser Reihenfolge:

1. Hochpass 24 Hz.
2. Glue-Kompressor −12 dB / 2:1, Attack 12 ms, Release 140 ms.
3. Low-Shelf +0,8 dB bei 60 Hz, −0,8 dB bei 300 Hz, High-Shelf +1,2 dB ab 11 kHz.
4. Soft-Clip für die Kick-Spitzen.
5. Limiter.
6. Soft-Clip-Ceiling bei 4-fachem Oversampling, damit der True Peak sicher bleibt.

Den Pre-Gain bestimmt eine Binärsuche auf das Lautheitsziel. Instrumentals laufen mit identischer Kette und identischem Pre-Gain. Jede Datei wird nach ITU-R BS.1770 (ffmpeg `ebur128`, True Peak) geprüft.

__MASTER_TABLE__

## Qualitätskontrolle

__QC_TABLE__

## Neu rendern

```bash
pip install demucs librosa soundfile pyloudnorm pedalboard numba soxr faster-whisper matplotlib
apt-get install rubberband-cli ffmpeg
# Original nach in/99_Luftballons.mp3 legen
python3 sep.py            # Stems (Demucs htdemucs_ft)
python3 measure_grid.py   # Beat-Raster Band-Teil
python3 analyze.py        # Akkordtabelle
python3 free_grid.py      # Takte in Intro und Schlussstrophe
python3 transcribe.py     # Worttimings (lokal)
python3 warp.py           # alle Stems auf 150 BPM
python3 melody.py         # gesungene Melodie pro 16tel
python3 render.py         # Arrangement, Busse, Premix (~2 min)
python3 master.py -8.5    # Master, Instrumentals, Premaster, MP3s
python3 review.py         # Spektrogramm + Lautheit pro Teil
```

## ZAEVEN-Signatur

- Die Originalstimme bleibt unangetastet: kein Pitch-Shift, keine neue Lead-Stimme.
- Melancholische Harmonik mit Add9- und Sus-Farben statt Dur-Euphorie.
- Ein Radio-Motiv (Ping, gefilterte Stimme) als Erinnerung.
- Die Drops bringen die Hook zuerst instrumental; die Stimme folgt in der zweiten Hälfte.
