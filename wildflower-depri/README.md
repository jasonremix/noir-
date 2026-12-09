# WILDFLOWER – Depri Remix (Beat + Background Vocals)

Langsamer, trauriger Half-Time-Beat um die isolierten Vocals von „WILDFLOWER“,
plus Background Vocals, die aus ihrer eigenen Stimme gebaut werden.
Alles ist Code: `render.py` synthetisiert jedes Instrument und mischt den Song.

Die Vocal-Spur liegt **nicht** im Repo (öffentliches Repo, fremdes Material).
Zum Rendern die isolierten Vocals als `src_audio/vocals.wav` (44,1 kHz) ablegen:

```bash
pip install numpy scipy librosa soundfile pyworld pedalboard pyloudnorm
python3 render.py            # kompletter Song, ~3 min beim ersten Lauf (Cache in out/cache)
python3 render.py --preview  # nur die ersten 70 s
```

Ergebnis in `out/` (nicht im Repo):

| Datei | Inhalt |
|---|---|
| `WILDFLOWER_Depri_Remix` | fertiger Mix mit Lead-Vocal |
| `WILDFLOWER_Depri_Beat_mit_Backgroundvocals` | Beat + Background Vocals, ohne Lead |
| `WILDFLOWER_Depri_Beat_Instrumental` | nur der Beat |

## Aus der Stimme gemessen

- Tempo 148,02 BPM → als **74 BPM Half-Time** gespielt (Snare auf der 3)
- Stimme ca. **+20 Cent** über A440 → alle Instrumente sind darauf gestimmt
- Tonmaterial A-Dur / **Fis-Moll**, 8-Takt-Phrasen ab 14,6 s

## Harmonien (`chart.json`, ein Eintrag pro Half-Time-Takt)

- Strophen: `F#m11 – Dmaj9 – Amaj9 – C#m7`
- Refrains: `Dmaj9 – Aadd9 – F#m7 – Bm9`
- Gänsehaut-Stellen: geliehenes **Dm → C#** (Moll-Subdominante zur Dominante von Fis-Moll)
  und `Dm(maj7)` im Post-Chorus und in der Bridge
- Ende auf `Dsus2 → F#m(add9)`

## Arrangement

| Teil | Zeit | Was passiert |
|---|---|---|
| Intro | 0:00 | Regen, Vinyl, gedämpftes Felt-Piano, das sich öffnet, wenn sie einsetzt |
| Strophe 1 | 0:15 | Piano + Arpeggio, Sub; ab 0:27 Kick und Snare mit langem Hall, „Ooh“-Chor |
| Refrain 1 / Post | 0:40 | volle Drums, 808 mit Glides, Strings, Harmonie-Stimmen; Drop vor dem Refrain und bei Dm → C# |
| Zwischenteil | 1:32 | Drums raus, Piano „unter Wasser“ |
| Strophe 2 | 1:48 | Kick + Rimshot, Snare ab der Hälfte |
| Refrain 2 / Bridge | 2:14 | alles, höhere Strings, Luft-Chor eine Oktave höher, Hi-Hat-Rolls im Höhepunkt |
| Breakdown | 3:35 | keine Stimme: Piano, Chor, traurige Vocal-Chops |
| Outro | 3:51 | Herzschlag-Kick, Piano, Harmonien, Ausklingen im Regen |

## Background Vocals

- **Harmonien**: jede gesungene Note wird mit dem WORLD-Vocoder auf einen Akkordton
  eine Terz bis Sexte darunter (doppelt, L/M) bzw. darüber (R) verschoben – notenweise,
  damit Vibrato und Slides eine stabile Stimme behalten
- **Oktav-Schatten**: die Stimme eine Oktave tiefer, leise und dunkel
- **„Ooh“-Chor**: der gehaltene Ton bei 0:10 wird gesampelt und als Chor auf die Akkorde gelegt
- **Vocal-Chops** im Breakdown, **Reverse-Swells** vor jedem Einsatz, Echo-Throws
