# Olson – Alle Risse heilen (ZAEVEN Remix) · Hardstyle, 150 BPM, A-Moll

Melodic-Hardstyle-Remix von Olson – „Alle Risse heilen“ (Original 116 BPM, A-Moll), gebaut in Python aus dem
Original und den drei mitgelieferten Referenz-Sounds. Credit überall: **Olson – Alle Risse heilen (ZAEVEN Remix)**.

Audio, Stems, Transkripte und Lyrics liegen **nicht** im Repo (öffentlich): `in/`, `work/` und `out/` stehen in
`.gitignore`. Hier liegen nur die Skripte, mit denen alles reproduzierbar ist.

## Ergebnis (lokal in `out/`)

| Datei | LUFS | True Peak |
|---|---|---|
| `Olson_-_Alle_Risse_heilen_ZAEVEN_Remix_150BPM.wav` (Master, 24 bit, 2:50) | −8,5 | −1,3 dBTP |
| `…150BPM.mp3` (320 kbit/s, Tags: Olson, Remixer ZAEVEN, Hardstyle, 150 BPM, Am) | −8,8 | −1,1 dBTP |
| `…150BPM_Instrumental.wav/.mp3` | −9,8 | −1,4 dBTP |
| `…150BPM_Instrumental_No_Chops.wav/.mp3` (ohne Vocal-Chops und Shout) | −9,9 | −1,4 dBTP |
| `…150BPM_Premaster.wav` (vor Limiter, für eigenes Mastering) | −21,3 | −6,0 dBFS |
| `stems/…_Stem_{Kick,Bass,Synths,Vocals,Chops,Fx}.wav` | | |
| `…_TikTok_Preview_60s.wav/.mp3` (Audio des TikTok-Videos, siehe unten) | −7,9 | −1,4 dBTP |

QC (`qc.py` → `out/qc.json`): 0 geclippte Samples, DC ≈ 3·10⁻⁵, Bass unter 120 Hz mono (Seite < −22 dB),
Stimme in den Drops ±1 dB gegen den Rest im Präsenzband, alle Vocal-Schnitte ≤ −22 dB.

## Aufbau (Remix-Takte R, 4 Beats = 1,6 s, R0 bei 0,5 s)

| Abschnitt | Takte | Zeit | Inhalt |
|---|---|---|---|
| Intro | R0–6 | 0:00–0:10 | Der Song-eigene Eröffnungs-Chorus über Pads, Piano, gefilterte Original-Keys |
| Tease | R6–8 | 0:10–0:13 | Kick-Tease |
| Kick-Intro | R8–16 | 0:13–0:26 | **Dein Lead** (−4 Halbtöne: Dm F G C), Filter öffnet über 8 Takte, gestimmte Kick + Offbeat-Bass |
| Verse 1 | R16–30 | 0:26–0:48 | Pulse-Kick + Offbeat-Sub, Hats, Hardstyle-Kick gefiltert darunter |
| Break | R30–32 | 0:48–0:52 | Kick raus, Riser |
| Pre 1 | R32–36 | 0:52–0:58 | Piano, Streicher, Snare-Roll, Saws öffnen |
| Build 1 | R36–38 | 0:58–1:01 | Kick-Roll 8tel → 16tel, Stotter-Chops, **dein Shout** „Hardstyle Energy“ |
| **Drop 1** | R38–46 | 1:01–1:14 | Chorus: gestimmte Kick (A F G E), Offbeat-Bass, Supersaws |
| Post 1 | R46–50 | 1:14–1:20 | „Alle Risse heil'n …“, Hook-Lead antwortet |
| **Lead-Drop** | R50–58 | 1:20–1:33 | Dein Lead über Dm F G C, Chops, Tape-Stop |
| Verse 2 | R58–66 | 1:33–1:46 | Breakdown: Piano, Keys, Streicher, keine Kick |
| Pre 2 | R66–70 | 1:46–1:52 | Kick-Tease, Roll, Riser |
| Build 2 | R70–72 | 1:52–1:56 | Chops, Shout, Atempause |
| **Final** | R72–84 | 1:56–2:15 | Chorus 2 + Post 2, Lead-Dopplung, Chor, 16tel-Hats |
| **Climax** | R84–92 | 2:15–2:28 | Die Chorus-Melodie als Supersaw-Lead in Oktaven + Terzen, Chor, Chops |
| Outro | R92–100 | 2:28–2:40 | Letzter Chorus, Kick-Filter schließt |
| Ende | R100–104 | 2:40–2:47 | „Alle Risse heil'n“, letzter Hit, Ausklang bis 2:50 |

## Wie die Referenzen benutzt sind

- **Kick** (`hardstyle-blast-kick.wav`): die einzige Hardstyle-Kick im Track. Tape-gestimmt pro Akkordgrundton
  (A1, F1, G1, E1, D1, C2; der Original-Tail liegt auf F1 + 23 Cent).
- **Lead** (`hardstyle-lead-melody_150bpm_C.wav`, liegt in Cis-Moll): 4 Halbtöne nach unten (Rubber Band R3,
  formanttreu) → Dm F G C; trägt Kick-Intro und Lead-Drop. Sein eigener Bass ist unter 190 Hz weggefiltert,
  den Boden macht die gestimmte Kick.
- **Vocal** (`hardstyle-vocal-hardstyle-energy.wav`, „Hardstyle Energy“): Shout im letzten Takt beider Builds.

## Pipeline

```
python3 sep.py          # Demucs htdemucs_ft: Original -> vocals / drums / bass / other
python3 transcribe.py   # faster-whisper: Wortzeiten (nur lokal, work/)
python3 measure_grid.py # Raster; das Original läuft auf Klick: 116,006 BPM, Beat 0 bei 0,327 s
python3 analyze.py      # Akkorde: ein Zwei-Takt-Zyklus Am – F | G – Em
python3 warp.py         # Stems Takt für Takt auf 150 BPM (Tonhöhe unverändert), Lead -4 HT
python3 melody.py       # Gesangsmelodie pro 16tel (für den Climax-Lead)
python3 render.py       # Arrangement, Synths, Mix -> work/bus_*.wav, mix*.npy
python3 master.py       # Mastering (-8,5 LUFS, 4x überabgetasteter True-Peak-Limiter), MP3 + Tags, Stems
python3 qc.py && python3 review.py   # Messungen + Übersichtsgrafik
python3 preview.py      # 60-s-Schnitt für TikTok -> out/ und ../alle-risse-heilen-tiktok/audio/
```
Benötigt: Python 3.11+, numpy, scipy, soundfile, soxr, librosa, pedalboard, pyloudnorm, torch + demucs,
faster-whisper, `rubberband` (CLI) und `ffmpeg`. Eingänge in `in/`: `song.wav` (Original), `ref_kick.wav`,
`ref_lead.wav`, `ref_vocal.wav`.

## Hinweise

- **Acht kurze Knackser in der Stimme** (Remix-Zeit 1,28 / 30,09 / 30,48 / 39,3 / 40,1 / 42,6 / 44,1 / 54,5 s)
  meldet `qc.py`; sie stehen identisch schon in der gelieferten MP3 des Originals (keine Folge der Bearbeitung).
  Mit der Studio-Acapella wären sie weg.
- **Rechte:** Das ist ein Remix eines fremden Songs mit der Original-Stimme. Für eine Veröffentlichung
  (Streaming, Monetarisierung) braucht es die Freigabe der Rechteinhaber von „Alle Risse heilen“.
- Die Stimme ist aus der fertigen Mischung separiert (Demucs); eine offizielle Acapella würde Drops und
  Breakdown noch sauberer machen.
