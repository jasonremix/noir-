# Geister (ZAEVEN Remix) – Emotional Uptempo

Emotionaler Uptempo-Remix von „Geister“, gebaut aus dem gelieferten Song und den Kick-Samples
(Uptempo-Kick-Loop 217 BPM, Horns-Feedback-Kick, Xtra-Raw-Zaag-Kick, Piercing-Peep-Kick, Distorted-Feedback-Kick
als Screech). Der Remix ist Code: Arrangement, Synths, Effekte und Kick-Stimmung stehen in `render.py`.
Audio (Original, Stems, Master) bleibt außerhalb des Repos (`.gitignore`).

**Ergebnis:** 200 BPM, Es-Moll, 2:35, WAV 24 bit + MP3 320 kbit/s, −7,9 LUFS, True-Peak −1,0 dBTP
(`out/Geister_ZAEVEN_Remix_Emotional_Uptempo_200BPM.*`).

![Arrangement](docs/arrangement_200bpm.png)

## Analyse des Originals (`analyze.py`, Ergebnis in `grid.json`)

| | |
|---|---|
| Takt | **6/8**: Puls (Achtel) 149,00 BPM = 0,40267 s, konstant (Rest 2,8 ms, keine Drift); Kick auf Puls 0, Snare auf Puls 3 |
| Tonart | Es-Moll (A440, Bass exakt gestimmt) |
| Akkorde (je halber 6/8-Takt) | Strophe Es-m · B-m (· Gis-m) · Pre Es-m B-m │ H Des │ Es-m B-m · Refrain **Es-m – B-m – H – Des** (i – v – VI – VII) |
| Form (6/8-Takte) | Auftakt „Viel“ · Strophe 1 0–7 · Pre 8–10 · Stopp 11 („Jetzt tanze ich mit …“) · Refrain 1 12–19 · Strophe 2 20–27 · Pre 28–30 · Stopp 31 · Refrain 2 32–47 · Ende 48 |
| Hook | „Jetzt tanz ich mit **Geistern**“ – „Geistern“ (Fis4 → F4) landet auf dem Downbeat; danach „mit Geistern“ H3 – Cis4 – Dis4 |

## Vom 6/8 zum Uptempo-4/4 (`warp.py`)

- Jede punktierte Viertel des Originals (3 Pulse, 1,208 s) wird **genau ein Remix-Takt** (1,2 s bei 200 BPM).
  Die Stimme läuft dadurch praktisch in Originalgeschwindigkeit (×1,007) – sie bleibt kräftig und natürlich,
  während die Kick auf 200 BPM rennt. Ein 6/8-Takt = zwei Remix-Takte, die Refrain-Akkorde wechseln pro Remix-Takt.
- Innerhalb des Takts liegen die drei Pulse auf den Achteln **3-3-2** (Schlag 1, 2½, 4): aus dem Walzer-Feeling
  wird ein gerader, Kick-tauglicher Groove ohne 3-gegen-4-Schwimmen.
- Jeder Puls ist per Rubber-Band-Time-Map gepinnt. R3 klingt am besten, driftet hier aber langsam (±29 ms,
  Welle über ~50 s, auf allen Stems gleich); R2 ist zeitgenau. `warp.py` misst die R3-Drift gegen R2
  (Onset-Kreuzkorrelation je Takt), glättet sie und liest R3 entsprechend vor/zurück (Lanczos-Interpolation,
  max. 0,5 % ≈ 9 Cent). Rest: 2–3 ms Median gegen R2, Drums ±4 ms auf dem Raster.

## Arrangement (200 BPM, 1 Takt = 1,2 s)

| Takte | Zeit | Teil | Quelle (6/8-Takte) | Was passiert |
|---|---|---|---|---|
| 0–7 | 0:00 | Intro | Refrain-Musik 12–15 | Low-Pass öffnet 300 Hz → 5 kHz, weiches Pad, ferne Hook „Jetzt tanz ich mit Geistern“ mit viel Hall, gefilterte Kick ab Takt 4 |
| 8–15 | 0:10 | Strophe 1a | 0–3 | nur Stimme, Klavier/Musik, Pad – **keine Kick**, die Stimme trägt allein |
| 16–23 | 0:19 | Strophe 1b | 4–7 | Uptempo-Kick setzt ein (Filter öffnet), Offbeat-Hats |
| 24–29 | 0:29 | Pre 1 | 8–10 | „Ich wünsch mir diese Zeit wieder …“: Kick-Roll, Snare-Roll, Riser, HP-Sweep |
| 30–31 | 0:36 | Stopp | 11 | „Jetzt tanze ich mit …“ fast a cappella, Pad-Swell, Reverse-Reverb |
| 32–47 | 0:38 | **REFRAIN 1** | 12–19 | Vocal-Drop: Horns-Kick auf Es–B–H–Des, Supersaw-Akkorde (Sidechain), Stimme oben drauf |
| 48–63 | 0:58 | **LEAD-DROP** | Musik 12–19 | Supersaw-Lead spielt die „Geistern“-Melodie, Chops (Radio/Crush), Peep-Akzente, Screeches, Zaag-Kick ab 56, Tape-Stop |
| 64–79 | 1:17 | Break | 20–27 | Strophe 2 ohne Kick: Musik, Streicher-Pad, Bass, Stimme im großen Raum; Kick-Tease ab 76 |
| 80–85 | 1:36 | Pre 2 | 28–30 | Build: Kick-Roll, Snare-Roll, Riser |
| 86–87 | 1:43 | Stopp | 31 | „Jetzt tanz ich mit …“ a cappella, Atempause vor dem Drop |
| 88–119 | 1:46 | **FINALE** | 32–47 | Refrain 2 (doppelt so lang): Horns-Kick, volle Supersaws, ab 104 Lead-Doppelung, 1/16-Hats, Peep-Akzente |
| 120–123 | 2:24 | Outro | Musik 12–13 | Filter schließt, „mit Geistern“-Echo, Tape-Stop |
| 124 | 2:29 | Ende | – | letzte Horns-Kick mit vollem Ausklang, Impact, „Geistern“ im Hall |

## Die Stimme vorne

- Kette: HP 90 Hz → De-Esser (7 kHz, dynamisch) → Kompressor 3,5:1 → −2 dB @ 320 Hz, +3 dB @ 3 kHz,
  +2 dB Air → zweiter Kompressor → parallele Sättigung (nur über 600 Hz). Kaum Sidechain auf der Stimme (8 %).
- **Vocal-gesteuerter Dynamic-EQ:** sobald gesungen wird, werden Musik und Supersaws um ~9–10 dB, Pad/Streicher
  um ~4 dB und sogar die Kick um ~8 dB im Band um 2,2–2,4 kHz abgesenkt – der Bass-Druck der Kick bleibt.
- Gemessen (K-gewichtet, Pre-Master): Stimme in den Refrains 0,5–2 dB unter der Kick und 7–8 dB über der Musik;
  im Präsenzband 1–5 kHz liegt sie +3,9 (Refrain 1) bzw. +4,5 dB (Finale) über allem anderen zusammen,
  in den kicklosen Teilen (Strophe 1a, Break) +11 bis +12 dB.
- Risers und Snare-Rolls unter den a-cappella-Stopps sind leiser gehalten, damit „Jetzt tanz ich mit …“ frei steht.

## Sound-Entscheidungen

- **Kicks folgen den Grundtönen** (Fenster E1 … D♯2: Gis1 Ais1 H1 Cis2 Dis2), per Resampling gestimmt und im
  Abspielfenster nachgemessen (alle ±0,17 HT). Uptempo-Kick für Strophe/Builds, Horns-Kick für Refrains,
  Zaag-Kick für die zweite Hälfte des Lead-Drops, Peep-Kick als Akzent.
- **Screech:** Feedback-Kick nativ Fis6 (Mollterz von Es-m, Quinte von H), über B-m/Des einen Halbton tiefer (F6);
  nur dort, wo die Stimme pausiert (Lead-Drop).
- **Synths (neu):** Supersaw-Akkorde mit harter Sidechain in den Drops, weiches Pad (Intro, Strophe 1, Break,
  Stopps), Streicher mit Vibrato im Break, Supersaw-Lead mit Portamento – Melodie per pyin aus der Stimme
  gemessen und auf Es-Moll bereinigt (`MELODY` in `render.py`).
- **Original-Drums raus** (Demucs htdemucs_ft); Bass-Stem nur ohne Kick (Intro, Break).
- Das Uptempo-Drop-Sample (210 BPM, C-Dur) ist nicht im Remix: C-Dur passt nicht zu Es-Moll, ±6 HT zerstören es.
- **Master:** Glue-Kompressor, Soft-Clip vor dem Limiter, Ceiling per 4×-Oversampling.

## Neu rendern

```bash
pip install -r requirements.txt && apt-get install rubberband-cli
mkdir -p in work out
ffmpeg -i <Original>.m4a -map 0:a -ar 44100 in/song.wav
cp <uptempo-kick-loop 217bpm>.wav in/uptempo_loop.wav;  cp <horns-kick>.wav in/horns_kick.wav
cp <feedback-kick>.wav in/feedback_kick.wav;           cp <xtra-raw-zaag-kick>.wav in/zaag_kick.wav
cp <piercing-peep-kick>.wav in/peep_kick.wav

python3 sep.py              # Stems (Demucs, ~4 min CPU)
python3 analyze.py          # optional: Raster, Taktart, Form, Akkorde (Ergebnis steht in grid.json)
python3 warp.py 200         # 6/8 -> 4/4 (3-3-2), R3 mit Drift-Korrektur gegen R2
python3 render.py 200       # Arrangement, Kicks, Synths, FX, Mix -> work/mix_200.npy
python3 master.py 200 -7    # Master + MP3 -> out/
python3 review.py 200       # Spektrogramm + Pegel je Takt -> work/review_200.png
```
