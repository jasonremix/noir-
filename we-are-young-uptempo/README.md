# We Are Young (ZAEVEN Remix) – Uptempo Festival Version

Uptempo-Festival-Version von „We Are Young“ (fun. feat. Janelle Monáe), gebaut aus dem gelieferten MP3 und den
Kick-Samples (Uptempo-Kick-Loop 217 BPM, Horns-Feedback-Kick, Xtra-Raw-Zaag-Kick, Piercing-Peep-Kick,
Distorted-Feedback-Kick als Screech). Der Remix ist Code: Arrangement, Effekte und Kick-Stimmung stehen in
`render.py`. Audio (Original, Stems, Master) bleibt außerhalb des Repos (`.gitignore`).

**Ergebnis:** 200 BPM, F-Dur, 2:43, WAV 24 bit + MP3 320 kbit/s, −7,7 LUFS, True-Peak −1,0 dBTP
(`out/We_Are_Young_ZAEVEN_Remix_Uptempo_Festival_200BPM.*`). Die TikTok-Preview dazu: `../we-are-young-tiktok/`.

## Analyse des Originals

| | |
|---|---|
| Tempo | **nicht konstant**: Strophe 1 ≈ 116 BPM im 3-3-2-Shuffle, Pre-Chorus frei verzögert, Refrains/Bridge 92,0 BPM, Strophe 2 ≈ 96 BPM |
| Tonart | F-Dur |
| Akkorde (je Original-Takt) | Refrain F F Dm Dm B♭ B♭ C C · Strophe 2 F F Dm Dm Gm Gm B♭ C · Bridge F/G B♭/C Am C/Am |
| Form (Original-Takte ab Refrain 1, 49,45 s) | Refrain 1 0–15 · Strophe 2 16–23 · Refrain 2 24–39 · Bridge 40–55 · Breakdown 56–63 · Refrain 3 64–71 · Outro 72–73 |
| Auftakt | jeder Refrain-Gesang beginnt einen halben Original-Beat vor dem Downbeat |

## Arrangement (200 BPM, 1 Takt = 1,2 s, 1 Original-Takt = 2 Remix-Takte)

| Takte | Zeit | Teil | Quelle | Was passiert |
|---|---|---|---|---|
| 0–15 | 0:00 | Intro | Refrain-1-Akkorde (nur Music-Stem), zweite Hälfte zuerst | Low-Pass-Sweep, Chorus/Weite, ferne Hook-Zeile über ihrem eigenen Akkord, gefilterte Kick ab Takt 8, Riser, Reverse-Crash |
| 16–23 | 0:19 | Strophe | Strophe 2 | Uptempo-Kick auf den Bass-Grundtönen, Offbeat-Hats |
| 24–31 | 0:29 | Build 1 | Rest von Strophe 2 | Snare-Roll ¼ → 1/32, Noise- + Supersaw-Riser, HP-Sweep, Kick-Roll mit öffnendem Filter, Lücke vor dem Hook-Auftakt |
| 32–63 | 0:38 | **DROP 1** | Refrain 2 | Horns-Kick, Drive auf der Musik, Peep-Kicks als Antwort jedes 4. Takts, Screech in Takt 55/63, Tape-Stop |
| 64–79 | 1:17 | Break | Bridge (Chant) | keine Kick, Bass + Power-Chord-Supersaw-Pad, Impact + Downlifter; ab Takt 72 Kick-Tease |
| 80–95 | 1:36 | Build 2 | Rest der Bridge | Uptempo-Kick, Snare-Roll, Riser, Kick-Roll, Lücke + Reverse-Reverb vor dem Auftakt |
| 96–111 | 1:55 | **DROP 2** | Breakdown-Gesang über den Refrain-1-Akkorden | Horns-Kick, Screech Takt 103 |
| 112–127 | 2:14 | **DROP 2b** | Refrain 3 | Xtra-Raw-Zaag-Kick, 1/16-Hats + Phaser ab Takt 120, Screech Takt 119/127 |
| 128–131 | 2:34 | Outro | Outro-Gesang | Kick mit schließendem Filter, Tape-Stop |
| 132 | 2:38 | Ende | – | letzte Horns-Kick mit vollem Ausklang, Crash, Impact, Hook-Echo mit Hall |

## Sound-Entscheidungen

- **Beat-für-Beat-Warp statt fester Stretch-Faktor** (`warp.py`): wegen der Tempowechsel wird jeder Original-Beat per
  Rubber-Band-Time-Map (R3) auf genau zwei Remix-Beats gepinnt. Das Beat-Raster (`beats.json`) ist getrackt,
  pro stabilem Abschnitt linear geglättet und auf die Kick-Anschläge des Originals kalibriert (`calib.py`):
  Restabweichung ±4 ms.
- **Kicks folgen den Grundtönen** (Fenster E1 … D♯2: F1 G1 A1 B♭1 C2 D2), per Resampling gestimmt und im tatsächlichen
  Abspielfenster nachgemessen: alle innerhalb ±0,17 Halbtöne. Uptempo-Kick für die Vocal-Teile (4,5 dB leiser),
  Horns-Kick für Drop 1/2, Zaag-Kick für Drop 2b, Peep-Kick als Akzent. Screech: Feedback-Kick −1 HT → F6.
- **Original-Drums raus** (Demucs htdemucs_ft), damit die Kick den Bass macht; Bass-Stem nur ohne Kick (Intro, Break).
- Das Uptempo-Drop-Sample (210 BPM, C-Dur) ist nicht im Remix: es passt nicht zu F-Dur, und +5/−7 HT
  zerstört die Kick.
- **Master:** Glue-Kompressor, Soft-Clip vor dem Limiter, Ceiling per 4×-Oversampling.

## Neu rendern

```bash
pip install -r requirements.txt && apt-get install rubberband-cli
mkdir -p in work out
ffmpeg -i <Original>.mp3 -map 0:a -ar 44100 in/song.wav
cp <uptempo-kick-loop 217bpm>.wav in/uptempo_loop.wav;  cp <horns-kick>.wav in/horns_kick.wav
cp <feedback-kick>.wav in/feedback_kick.wav;           cp <xtra-raw-zaag-kick>.wav in/zaag_kick.wav
cp <piercing-peep-kick>.wav in/peep_kick.wav

python3 sep.py              # Stems (Demucs, ~4 min CPU)
python3 warp.py 200         # Beat-für-Beat-Warp auf 200 BPM (nutzt das committete beats.json)
python3 render.py 200       # Arrangement, Kicks, FX, Mix -> work/mix_200.npy
python3 master.py 200 -7    # Master + MP3 -> out/
python3 review.py 200       # Spektrogramm + Pegel je Takt -> work/review_200.png
```

`measure_grid.py` und `calib.py` haben das Raster erzeugt; für diesen Song gilt das committete `beats.json`.
