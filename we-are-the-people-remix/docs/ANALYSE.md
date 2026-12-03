# Analyse und Mix-Entscheidungen

## Original

| Messung | Wert | Methode |
|---|---|---|
| Tempo | 122,98 BPM, konstant | Gitter-Suche über die Onset-Hüllkurve (15–245 s), 0,005 BPM Auflösung |
| Takt 0 | 0,126 s | Harmonische Neuheit pro Schlagposition, eindeutig am stärksten auf Schlag 1 |
| Tonart | e-Moll (Stimmung +7 Cent) | Krumhansl-Profil, Bass-Chroma |
| Länge | 267 s, 136 Takte | |

Aufbau in Originaltakten (Takt 0 = 0,126 s, 1 Takt = 1,9515 s):

| Takte | Teil | Akkorde je Takt |
|---|---|---|
| 0–7 | Intro | Em Em D Bm C C Em Em |
| 8–23 | Verse 1 | wie Intro, dann Em Em Bm Bm C C Em B |
| 24–31 | Chorus A (Titelzeile) | Em Em Bm Bm C C A B |
| 32–47 | Verse 2 | Chorus-A-Folge ×2 |
| 48–63 | Chorus B (Falsett-Hook) | C Em D Bm C Em D D ×2 |
| 64–71 | Bridge | Chorus-A-Folge |
| 72–79 | Chorus A | |
| 80–95 | Chorus B | |
| 96–111 | Mittelteil | Chorus-A-Folge ×2 |
| 112–135 | Chorus B ×3, Ende | |

## Tempo-Umrechnung

Remix 210 BPM, Gesang half-time = 105 BPM. Faktor 105 / 122,98 = 0,8538: Rubberband verlangsamt
um 14,6 %, die Tonhöhe bleibt, die Formanten bleiben erhalten. Dadurch wird 1 Originaltakt (1,9515 s)
zu exakt 2 Remix-Takten (2,2857 s). Jeder Vocal-Abschnitt landet damit auf dem Raster, ohne zu driften.
Rubberband liefert konstant 11,6 ms zu früh (Kreuzkorrelation der Onsets an drei Stellen im Song,
überall identisch); das ist in `config.STRETCH_EARLY_S` kompensiert.

## Vocal-Schnitte

Die Auftakte sind unregelmäßig. Die Titelzeile beginnt etwa 0,4 s vor dem Takt, die Hook im dritten
Chorus etwa 1,5 s davor. Ein automatischer „leisester Punkt“-Schnitt hätte das erste Wort abgeschnitten.
Die Schnittpunkte in `config.VOCAL_CUTS` sind deshalb aus der Hüllkurve des Gesangs-Stems
(40-ms-Raster) und den Wortzeiten von Whisper abgelesen. Wenn zwei Phrasen aneinanderstoßen,
blendet das Ende der ersten in 0,25 s aus, bevor der Auftakt der nächsten singt.

## Kicks

| Sample | gemessener Grundton | Ziel | Einsatz |
|---|---|---|---|
| hard-uptempo-kick (217-BPM-Loop) | ≈ 49,5 Hz | E1 41,2 Hz | Drops, Outro, 2010-Teil (halber Schlag) |
| xtra-raw zaag | ≈ 49 Hz, Zaag-Ton ≈ 917 Hz | E1, Zaag −8 dB | Intro, Verse 1, Pre-Drop |
| distorted feedback | ≈ 59 Hz, Pfeifen ≈ 1,5 kHz | B1 61,7 Hz, Pfeifen −8 dB | Verse 2 |
| piercing peep | ≈ 43,5 Hz, Peep ≈ 870 Hz | E1, Peep −5 dB | letzte 8 Takte Final Drop |
| horns hardstyle kick | ≈ 52 Hz | B1 | Akzente auf Phrasenanfängen |
| uptempo drop loop | Kick-Schwanz auf F♯ | −2 Halbtöne auf E | Antwort am Ende von Drop 1 |

Gestimmt wird per Varispeed (Tonhöhe und Länge zusammen, wie man Kicks klassisch stimmt).
Danach wird jede Kick auf einen Schlag gegatet, und der Bass unter 120 Hz wird mono summiert.

## Mix

- Busse: Kick, Perc, Original-Synths, Original-Bass (nur Intro/Breakdowns), Pads, Lead, Vocals, FX, Sub.
- Sidechain: Pads, Lead und Synths pumpen auf der Kick.
- Vocals: HP 110 Hz, −2,5 dB bei 300 Hz, +3 dB Präsenz bei 3,2 kHz, Kompressor 3,5:1,
  Delay (punktierte Viertel) und kurzer Hall.
- Platz für die Stimme: Solange gesungen wird, verlieren Kick, Lead, Synths, Pads, Perc und FX
  im Band 700 Hz bis 6 kHz bis zu 70 %.
- Breakdowns liegen vor dem Master 3 bis 3,5 dB tiefer und steigen in den Builds wieder an.
- Master: Soft-Knee-Clipper ab 0,9, danach ein Look-ahead-Limiter (4× überabgetastete Peaks).
  Die Lautheit wird iterativ eingestellt.

Lautheit je Teil (Integrated LUFS, eigener Messer): Intro −12,4 · Verse 1 −7,6 · Breakdown 1 −8,8 ·
Drop 1 −5,1 · Verse 2 −7,0 · Breakdown 2 −9,4 · Final Drop −5,3 · 2010 −5,6 · Outro −5,2.
ffmpeg `ebur128` misst für den ganzen Track −7,2 LUFS integrated bei −0,5 dBTP.

## Verständlichkeits-Test

Whisper (medium.en) hat den fertigen Mix transkribiert, mit denselben Einstellungen wie zuvor das
Original. Die Ergebnisse über drei Iterationen:

1. Erster Mix: Die Kick lag rund 16 dB über dem Gesang. Neu balanciert.
2. Zweiter Mix: Verse 2 und die Bridge wurden kaum erkannt. Der Bridge-Teil fehlte ganz.
   Die Ursachen waren die Pfeif- und Peep-Töne zweier Kicks im Sprachband und ein Glue-Kompressor,
   der alle Teile auf dieselbe Lautheit gedrückt hat. Gegenmaßnahmen: die Töne genotcht,
   den Glue-Kompressor entfernt und die Stimmen-Tasche verbreitert.
3. Finaler Mix: Strophen, Chorus, Hook und Bridge werden ähnlich gut erkannt wie im Original.
   Die Fehler liegen an denselben Stellen wie beim Original, etwa bei der Falsett-Hook.

## Laufzeit-Hinweis

Auf dem 4-Kern-Container brauchte `htdemucs_ft` (4 Modelle) über 30 min und wurde abgebrochen.
`htdemucs` brauchte etwa 12 min. Das Stretchen der Stems kostet etwa 1,5 min, ein Mix-Durchlauf
etwa 1 min, das Video etwa 2 min.
