# 365 (ZAEVEN Slap House Remix)

Slap-House-/Commercial-Dance-Remix von „365“ (Sampagne) für das Projekt ZAEVEN.
126 BPM (Original 140 BPM) · g-Moll · Loop Gm – Gsus4 – F – E♭maj7 · Länge 2:44 (84 Takte + Ausklang).

## Rechte (vor jeder Veröffentlichung lesen)

Der Remix verwendet die **Original-Lead-Vocals** aus der gelieferten Aufnahme (mit Demucs isoliert, auf 126 BPM
gestreckt, Tonhöhe und Formanten unverändert). Es wurde keine Zeile neu gesungen, umgedichtet oder per KI imitiert,
und es kam auch kein zusätzliches Autotune dazu. Alle anderen Sounds (Drums, Slap-Bass, Sub, Pads, Plucks, Lead, Piano,
FX) sind neu und in `production/instruments.py` synthetisiert. Aus dem Original-Instrumental wird nichts verwendet.

Für die Veröffentlichung (Streaming, Social, DJ-Promo) braucht es eine Freigabe der Rechteinhaber von „365“:
**Master** (Label/Interpret, wegen der Vocal-Aufnahme) und **Publishing** (Autoren/Verlag, wegen Melodie und Text,
als Remix-/Bearbeitungsfreigabe). Ohne diese Freigabe ist der Remix nur für den privaten Gebrauch und für
Pitch-Zwecke bestimmt.

Dieses Repo ist öffentlich. Deshalb sind Original, Stems, Build-Renders, die fertigen Exporte, der Preview-Ausschnitt
und das Transkript in `.gitignore` und nur lokal vorhanden. Im Repo stehen Code, Doku und abgeleitete Daten.

## Arrangement

| Teil | Takte | Zeit |
|---|---|---|
| Atmospheric Intro | 1–4 | 0:00.0–0:07.6 |
| Vocal Intro (Filterfahrt 4,2 → 19,5 kHz) | 5–12 | 0:07.6–0:22.9 |
| Build Passage | 13–16 | 0:22.9–0:30.5 |
| Build-up 1 | 17–20 | 0:30.5–0:38.1 |
| **Drop 1** | 21–28 | 0:38.1–0:53.3 |
| Bass Instrumental | 29–36 | 0:53.3–1:08.6 |
| Emotional Break | 37–48 | 1:08.6–1:31.4 |
| Build-up 2 | 49–56 | 1:31.4–1:46.7 |
| **Main Drop** | 57–64 | 1:46.7–2:01.9 |
| **Main Drop II** | 65–72 | 2:01.9–2:17.1 |
| Final Instrumental | 73–80 | 2:17.1–2:32.4 |
| Outro + Ausklang | 81–84 | 2:32.4–2:44.5 |

Die Signatur ist der Slap-Bass: ein Oktav-Pitch-Blip (+12 Halbtöne, τ 10 ms), Saw + Square + FM, Pluck-Filter,
Drive. Darunter läuft ein Mono-Sub auf den Akkord-Grundtönen. Die Main Drops spielen eine dichtere Bass-Figur
(`PAT_A2`) und ein Supersaw-Lead-Hook (`MELODY_A/B`). Sidechain-Ducking wird aus den exakten Kick-Zeiten berechnet.

## Pipeline

Aufrufen aus `zaeven-365-slap-house/`:

1. `audio/src/original.mp3` → `original.wav`. Stems mit Demucs `htdemucs_ft` → `audio/src/stems/`.
2. `python production/analyze.py`: Tempo/Beat-Raster (140,000 BPM, Phase 0,1105 s) und Tonart.
3. `python production/transcribe.py <vocals.wav> docs/lyrics_raw.json`: Wort-Zeitstempel für die Vocal-Schnitte.
4. Vocal-Stem mit Rubber Band R3 auf 126 BPM strecken (Faktor 140/126) → `audio/src/vocals_126.wav`.
5. `python production/remix.py full`: Arrangement, Mix, Master, Instrumental, Busse → `build/`.
   `python production/remix.py preview`: dieselbe Fassung bis zum Downbeat von Takt 28 für das TikTok-Video.
6. `python production/qc.py build/full`: Lautheit pro Teil, Bandbalance, Peaks, Phase.
7. `python production/preview_prep.py`: Ausschnitt und Sync-Daten für `../zaeven-365-tiktok/`.

`dsp.py` ist die DSP-Bibliothek (Oszillatoren, SVF, Kompressor, True-Peak-Limiter mit Lookahead, Reverb, Delay, LUFS),
`vocals.py` die Vocal-Kette (Spectral Gate, De-Esser, zweistufige Kompression, EQ, Doubler aus derselben Aufnahme).

## Exporte (lokal in `exports/`)

| Datei | Format | Lautheit | True Peak |
|---|---|---|---|
| `ZAEVEN_365_Slap_House_Remix_MASTER.wav` | WAV 24 bit, 44,1 kHz, Stereo | −9,5 LUFS | −1,0 dBTP |
| `ZAEVEN_365_Slap_House_Remix_INSTRUMENTAL.wav` | WAV 24 bit, 44,1 kHz, Stereo | −10,3 LUFS | −1,0 dBTP |
| `ZAEVEN_365_Slap_House_Remix.mp3` | MP3 320 kbps CBR, 44,1 kHz, Stereo | −10,2 LUFS | −1,1 dBTP (dekodiert) |
| `ZAEVEN_365_TikTok_Preview.mp4` | H.264 1080×1920, 60 fps, AAC 320 kbps 48 kHz, 24,8 s | −10,8 LUFS | ≤ −1 dBTP |

Die MP3 ist aus dem Master mit −0,7 dB kodiert, weil der Encoder sonst auf −0,4 dBTP überschwingt. Aus demselben
Grund hat die AAC-Spur des Videos −2,2 dB Headroom.

QC-Master: 0 geclippte Samples, LRA ≈ 4,9 LU, PLR ≈ 8,5 dB, Bass unter 150 Hz mono (Korrelation ≈ 1,0).
Klick-Kandidaten liegen nur auf gewollten Transienten.

## TikTok-Preview

Der Film liegt in `../zaeven-365-tiktok/` (motion-reel, `film.js`, jedes Frame ist eine reine Funktion der Zeit).
Ton: Takte 17–28 des Remix (Build-up 1 → Drop 1) plus der ausklingende Downbeat. Motiv: ein Ring aus 365 Ticks,
der sich im Build-up füllt und im Drop zum Spektrum-Analyser wird. Keine Texte, kein Logo, das letzte Frame ist
reines Schwarz (#000). Shotlist und Critique-Log stehen in `../zaeven-365-tiktok/docs/`.
