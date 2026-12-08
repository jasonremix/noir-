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
| Länge | 3:20 (letzter Hit bei 3:16, danach Ausklang mit Fade) |
| Master | −8,6 LUFS integriert, True Peak −1,3 dBTP, LRA 5,1 LU (Drops ca. −7,5 LUFS) |
| Format | WAV 44,1 kHz / 24 Bit, MP3 320 kbit/s (Tags: ZAEVEN, 150 BPM, Key E) |

## Lieferumfang (lokal in `out/`)

| Datei | Inhalt |
|---|---|
| `ZAEVEN_-_99_Luftballons_Hardstyle_Remix_150BPM.wav` / `.mp3` | Master, voller Remix |
| `…_Instrumental.wav` / `.mp3` | ohne Gesang, Vocal-Chops bleiben drin |
| `…_Instrumental_No_Chops.wav` / `.mp3` | ohne Gesang und ohne Chops |
| `…_Premaster.wav` | ungemasterter Mix, Peak −6 dBFS, für ein externes Mastering |
| `stems/` | Gruppen-Stems: Kick, Bass, Synths, Vocals, Chops, FX (premaster, summieren sich zum Mix) |
| `master.json` | Pre-Gain, LUFS, True Peak, LRA pro Datei (WAV und dekodierte MP3) |
| `qc.json` | Messwerte der Qualitätskontrolle (`qc.py`) |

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
- **Worttimings:** faster-whisper, nur lokal. Damit wurden Schnittpunkte und Chops gefunden und geprüft.
- **Declicking:** Trennung und Stretching hinterlassen vereinzelte Einzel-Sample-Sprünge im Gesang, vier im Intro und einen im Band-Teil.
  `declick()` in `render.py` findet sie über die zweite Ableitung und blendet die ~3 ms um jeden Sprung in eine
  tiefpassgefilterte Kopie. Im fertigen Gesangsbus bleiben null Klicks.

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
  - In den Drops trägt der gestimmte Kick-Tail das Fundament (Hardstyle-typisch). Der Offbeat-Midbass sitzt darüber, damit sich unter 120 Hz nie zwei Quellen überlagern.
- **Synths:**
  - Supersaw-Akkorde mit Add9- und m7-Farben, B-Takte enden auf Bsus4, wo die Stimme das E hält.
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

1. Mono-Bass: Das Seitensignal wird unter 120 Hz phasenneutral hochpassgefiltert, damit Clubanlagen nichts auslöschen.
2. Hochpass 24 Hz.
3. Glue-Kompressor −12 dB / 2:1, Attack 12 ms, Release 140 ms.
4. EQ: Low-Shelf +0,8 dB bei 60 Hz, −0,8 dB bei 300 Hz, +1 dB breit bei 3 kHz, High-Shelf +1,2 dB ab 11 kHz.
5. Soft-Clip für die Kick-Spitzen.
6. Limiter.
7. DC-Filter bei 8 Hz.
8. True-Peak-Limiter bei 4-fachem Oversampling. Das ist eine weiche Gain-Kurve statt eines Clippers, sie erzeugt also keine Obertöne, die beim Zurückrechnen wieder überschwingen.

Ceilings:

- **WAV:** −1,3 dBTP.
- **MP3:** bekommt eine eigene kleine Gain-Reduktion, bis auch die dekodierte Datei unter −1,0 dBTP liegt (der Encoder schwingt um ca. 0,5 dB über).

Den Pre-Gain bestimmt eine Binärsuche auf −8,5 LUFS. Instrumentals laufen mit identischer Kette und identischem Pre-Gain. Jede Datei wird nach ITU-R BS.1770 (ffmpeg `ebur128`, True Peak) geprüft.

| Datei | LUFS | True Peak WAV | MP3: LUFS / True Peak (dekodiert) | LRA |
|---|---|---|---|---|
| Master | −8,6 | −1,3 dBTP | −8,9 / −1,2 dBTP | 5,1 LU |
| Instrumental | −10,7 | −1,4 dBTP | −10,9 / −1,1 dBTP | 11,9 LU |
| Instrumental ohne Chops | −10,7 | −1,4 dBTP | −11,0 / −1,2 dBTP | 11,9 LU |
| Premaster | −19,2 | Peak −6,0 dBFS | – | 6,2 LU |

Die Instrumentals sind leiser als der Master, weil ihnen die Stimme fehlt. Sie laufen bewusst mit demselben Pre-Gain,
damit sie sich 1:1 gegen den Master schneiden lassen.

## Qualitätskontrolle

Geprüft per Messung (`qc.py`, `levels.py`, `review.py`), nicht per Gehör. Vor einem Release gehört ein Hörtest auf
Studiomonitoren, Kopfhörern, Auto/Handy und einer Clubanlage dazu.

| # | Prüfpunkt | Ergebnis | Behoben in diesem Durchgang |
|---|---|---|---|
| 1 | Originalgesang vollständig und verständlich | Jede Gesangsphrase beginnt und endet in einer Pause oder einem Legato-Tal; per Worttimings und Hüllkurve geprüft. Stimme gegen Rest im Präsenzband (1–5 kHz): Strophen +15 dB, Drops +6,5 bis +8 dB. Null Klicks. | Einstieg im ersten Drop lag in einem Wortende (jetzt in der Pause davor). Build-2-Einstieg auf den nächsten Wortanfang gelegt. Fünf Klicks aus Trennung und Stretching entfernt. Stimme im Final Drop +1 dB. |
| 2 | Übergänge | Build → Drop: Breath (Stille mit dem letzten Wort), Snare-Roll, Reverse-Swell, Impact. Drop 1 → Breakdown: Tape-Stop. Outro: Kick-Filter schließt, Ausklang mit Fade, kein harter Schnitt. | – |
| 3 | Erster Drop überzeugend | Hook zuerst als Lead, Chops antworten in den Pausen, dann die Stimme. | Lead spielt jetzt die aus allen Strophenzeilen transkribierte Hook statt einer pyin-Kurve mit Ausreißern. |
| 4 | Final Drop mit genug Energie | Lautester Teil (−7,4 LUFS gegen −7,8 im ersten Drop). Lead in Oktaven und Terzen, Chor, Sechzehntel-Hats. | Terzen-Layer, Stimme +1 dB. |
| 5 | Bass sauber und druckvoll | Unter 120 Hz trägt in den Drops nur die gestimmte Kick (E1/F#1/A1/B1), der Midbass sitzt auf dem Offbeat darüber. Seitensignal unter 120 Hz 18–39 dB unter der Mitte. | Mono-Bass im Master (vorher nur −11 dB im Intro). |
| 6 | Kick und Synths abgestimmt | Kick-Grundton folgt dem Akkord. Sidechain aus den echten Kick-Hits auf Bass, Saws, Pads, Arps. Kick ca. 3 dB über der Synth-Gruppe. | Saws in den Gesangsdrops +1,5 bis +2 dB. |
| 7 | Master ohne Clipping | 0 geclippte Samples. True Peak WAV ≤ −1,3 dBTP, dekodierte MP3 ≤ −1,1 dBTP. DC-Offset < 0,0001. | MP3 lag erst bei −0,9 dBTP: WAV-Ceiling −1,3, eigene MP3-Reserve. Clipper-Ceiling durch Gain-Limiter ersetzt (+0,8 dB Lautheit ohne mehr Verzerrung). DC-Filter. |
| 8 | Kopfhörer, Lautsprecher, Club | Low-End mono. In den Drops verliert die Mono-Summe nur 0,5–0,7 dB (Korrelation 0,7–0,8). Intro und Breakdown sind bewusst weit (Korrelation 0,2–0,25, Mono-Verlust ca. 2 dB); die Stimme bleibt in der Mitte. | Präsenz-Delle 2–4 kHz in den Drops mit +1 dB bei 3 kHz gefüllt. |
| 9 | Nostalgische Stimmung | Originaltonart E-Dur, Stimme ohne Pitch-Shift, Intro und Schlussstrophe im natürlichen Tempo. Piano, Music Box, Radio-Motiv, Add9- und Sus-Farben, a cappella im Breakdown. | – |
| 10 | Professionelles Ergebnis | Technisch auf Release-Niveau (Lautheit, Peaks, Mono, Klicks). Grenzen: Die Stimme stammt aus einer KI-Trennung des fertigen Masters, nicht aus einem offiziellen Vocal-Stem; leichte Artefakte und Restreverb des Originals sind möglich. Die Band-Strophen sind um 1,29 gedehnt. | Für einen Release: offiziellen Vocal-Stem einsetzen (`work/stem_vocals.wav` ersetzen und ab `warp.py` neu rendern), externes Mastering mit dem Premaster. |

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
python3 render.py         # Arrangement, Busse, Premix (~3 min)
python3 master.py -8.5    # Master, Instrumentals, Premaster, Stems, MP3s (~5 min)
python3 qc.py             # technische Qualitätskontrolle -> out/qc.json
python3 levels.py         # Lautheit pro Bus und Abschnitt
python3 review.py         # Spektrogramm + Pegel pro Takt -> work/review.png
```

## ZAEVEN-Signatur

- Die Originalstimme bleibt unangetastet: kein Pitch-Shift, keine neue Lead-Stimme.
- Melancholische Harmonik mit Add9- und Sus-Farben statt Dur-Euphorie.
- Ein Radio-Motiv (Ping, gefilterte Stimme) als Erinnerung.
- Die Drops bringen die Hook zuerst instrumental; die Stimme folgt in der zweiten Hälfte.
