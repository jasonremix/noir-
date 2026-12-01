# Remix notes: Lasst uns froh und munter sein – Kinder Hardtekk

## Source (measured)
- Supplied recording: children's choir + playback, 1:42.7. Separated with Demucs htdemucs (4 stems) into
  `audio/stems/` (not in the repo, like the recording itself in `audio/src/`).
- Grid: **148.000 BPM**, offset 0.0546 s, 2.8 ms rms fit over 133 beats (playback is click-quantized).
- Key: **B-flat major** (chroma correlation 0.84; the bass and vocal agree).
- Form: 40-beat instrumental intro, then 5 verses of 40 beats each (five 2-bar phrases), the sung verse k
  starting on song beat 40k+1.

## Melody + harmony (verse beats w, w 0 = "Lasst")
| phrase | w | text | notes (B-flat) |
|---|---|---|---|
| P1 | 0–8 | Lasst uns froh und munter sein | F F F(1.75) G F Eb D |
| P2 | 8–16 | und uns recht von Herzen freun | Eb Eb Eb(9.75) F Eb D C |
| P3 | 16–24 | Lustig, lustig, tralalalala | Bb C D Eb (each pushed to x.75–x.8), F G F G F |
| P4 | 24–32 | bald ist Nikolausabend da | Bb(23.75) F F G F Eb D C F |
| P5 | 32–40 | bald ist Nikolausabend da | Bb(31.75) F F G F Eb D C Bb |

Chords: Bb (w0–8) · Cm (8–12) · F (12–16) · Bb (16–20) · Gm (20–24) · Bb (24–26) · F (26–28) · Bb (28–34) · F (34–38) · Bb (38–40).
The kids push the long refrain notes ahead of the beat (a 16th, landing ~40 ms after it); the lead follows them so the doubling doesn't rub.

## The remix
- **176 BPM, D-flat major**: the vocal is varispeeded by 176/148 (= +3.0 semitones, no time-stretch artefacts),
  the classic sped-up Kinder-Hardtekk voice. Vocal chain: separation-bleed gate, low cut 150 Hz, −2.5 dB at 280 Hz,
  +3.5 dB at 3.2 kHz, air +3 dB, 3:1 compression, soft saturation.
- Synthesized (`audio/remix.py`): hardtekk kick (pitch drop into a 52 Hz tail, driven, gated short), rolling tekk
  bass on the three off-16ths following the chord roots, clap+snare on 2/4, open hat on the offbeat, sleigh bells,
  supersaw lead (7 voices + square an octave up) on the melody, glockenspiel, pad, risers, snare and kick rolls,
  sub drops, hall + dotted-8th ping-pong, kick sidechain on pad/lead/bells/returns.
- Master: −9.0 LUFS integrated, −0.9 dBFS peak (true-peak-safe limiter). The teaser video is mastered to −14 LUFS.

| section | bars | remix beats | time | content |
|---|---|---|---|---|
| Intro | 1–8 | 0–32 | 0:00 | glockenspiel plays the first lines, kids enter filtered at bar 5, kick fades in |
| Verse A | 9–18 | 32–72 | 0:10.9 | verse 2 over the full groove |
| Break 1 | 19–22 | 72–88 | 0:24.5 | refrain (verse 3), no kick, pad + glock arps |
| Build 1 | 23–26 | 88–104 | 0:30.0 | "Lus-tig!" chops, "tra-la-la-la-la", stutter, kick roll, riser, half a beat of silence |
| **Drop 1** | 27–42 | 104–168 | 0:35.5 | verse 1 + refrain again, lead on the melody |
| Verse B | 43–52 | 168–208 | 0:57.3 | verse 3, groove without lead |
| Break 2 | 53–56 | 208–224 | 1:10.9 | "bald ist Nikolausabend da" ×2 (verse 4) |
| Build 2 | 57–60 | 224–240 | 1:16.4 | "Lasst uns froh und munter sein!" + chops |
| **Drop 2** | 61–76 | 240–304 | 1:21.8 | verse 4 + refrain, lead doubled an octave up |
| Outro | 77–88 | 304–352 | 1:43.6 | verse 5, beat out for the last line, final hit + glock |

Teaser (`audio/music.wav`): remix beats 88–144 (build 1 into the first 40 beats of drop 1) plus a teaser ending at
beat 144 (long kick, crash, sub drop, reverb tail): 20.99 s.

## Regenerate
```
export MOTION_REEL_SKILL=<motion-reel skill folder>
uv run froh-munter-hardtekk/audio/remix.py --teaser     # needs audio/stems/vocals.wav (Demucs of audio/src/original.mp3)
```
Writes the master, instrumental, stems, MIDI and `remix_grid.json` to `audio/remix/`, and the teaser bed +
`beats.json` for the film. Everything is seeded, so a re-run gives the same audio.
