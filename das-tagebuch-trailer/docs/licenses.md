# DAS TAGEBUCH – Rechte und Lizenzen

## Musik und Ton
- **Score, Sounddesign, Effekte:** vollständig in `audio/score.py` aus Oszillatoren, gefiltertem Rauschen und
  einfachen physikalischen Modellen synthetisiert. Keine Samples, keine Library-Musik, keine Fremdaufnahmen,
  kein kommerzieller Filmsoundtrack. Das Ergebnis ist eine Eigenproduktion dieses Projekts.
- **Flüsterstimme und Flüster-Murmeln (TEMP):** erzeugt mit [Piper](https://github.com/rhasspy/piper) und der Stimme
  `de_DE-kerstin-low`. Laut Model Card ist der Trainingsdatensatz ([dataset-voice-kerstin](https://github.com/rhasspy/dataset-voice-kerstin))
  CC0. Das Modell ist von einer englischen Piper-Stimme (Ryan) feinjustiert; deren Lizenzkette ist hier **nicht abschließend geprüft**.
  Die Stimme wird nie stimmhaft gehört: `score.py` ersetzt die Anregung durch Rauschen (LPC-Flüstern), die Murmeln sind zusätzlich rückwärts und unverständlich.
  **Vor einer Veröffentlichung durch eine echte, freigegebene Aufnahme ersetzen** (`audio/vo/whisper.wav`).
  Das Piper-Modell selbst liegt nicht im Repository.

## Schriften (alle SIL Open Font License 1.1, Lizenztexte in `assets/fonts/`)
| Schrift | Einsatz | Lizenz |
|---|---|---|
| Bodoni Moda (Indestructible Type) | Titel, Texttafeln | OFL 1.1, `OFL_bodonimoda.txt` |
| Oswald (Vernon Adams u. a.) | Credits, Endkarte | OFL 1.1, `OFL_oswald.txt` |
| Nothing You Could Do (Kimberly Geswein) | Handschrift im Tagebuch | OFL 1.1, `OFL_nothingyoucoulddo.txt` |
| Inter (Rasmus Andersson) | Handy-Oberfläche | OFL 1.1, `OFL_inter.txt` |

## Bilder
Alle Bilder sind in diesem Projekt prozedural erzeugt (`project/gen/*.py`, numpy/PIL/scipy). Keine Stockfotos,
keine Fremdbilder, keine KI-Bildgeneratoren. Die Silhouetten sind stilisierte Visualisierungen, keine Abbildungen der Darsteller.

## Marken und Personen
- „Summer Records“ erscheint nur als Text. Ein Logo wurde nicht erfunden; der Slot wartet auf das Original.
- Die Namen der Darsteller und die Credits stammen wörtlich aus dem Briefing. Keine weiteren Credits wurden ergänzt.
- Die Handy-Oberfläche ist generisch und zeigt keine echte App (TikTok wird weder gezeigt noch nachgeahmt).

## Kennzeichnung
Der Trailer besteht aus konzeptionellen Visualisierungen. Er zeigt keine Aufnahmen aus dem Film und sollte
nicht als solche beworben werden, bis echtes Filmmaterial eingesetzt ist.
