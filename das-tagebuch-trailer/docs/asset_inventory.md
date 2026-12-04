# DAS TAGEBUCH – Asset-Inventar

Stand der Projektanalyse: Im Repository lagen für diesen Film **keine** Fotos der Darsteller, **kein** Filmmaterial,
**kein** Summer-Records-Logo, **keine** Musik und **keine** Storyboards. Alles im Trailer ist entweder aus dem Briefing
(Texte, Namen, Daten) oder in diesem Projekt neu erzeugt. Fehlendes ist unten markiert und hat einen Slot,
in den das echte Material ohne Umbau eingesetzt werden kann.

## Vorhanden / erzeugt

| Asset | Datei(en) | Herkunft |
|---|---|---|
| Texte, Namen, Credits, Datum, Tagline | `film.json`, `scenes/*.js` | Briefing, wörtlich |
| Stadt bei Nacht (4 Ebenen + Lichter) | `graphics/city_*.{jpg,webp}`, `city_lights.json` | prozedural, `project/gen/city.py` |
| Hausfassaden, Fenster | `graphics/facades.jpg`, `facade_win_*.webp` | prozedural, `project/gen/facades.py` |
| Silhouetten (stilisiert, **nicht** die Darsteller) | `graphics/sil_*.webp`, `golden_bg.jpg` | prozedural, `project/gen/silhouettes.py` |
| Dachboden, Kiste, Deckel, Tagebuch, Flur, Schreibtisch, Tür, Figur, Foto, Tisch, Samt | `graphics/*.jpg/.webp`, `meta_*.json` | prozedural, `project/gen/interiors.py` |
| Handy-Oberfläche | gezeichnet in `scenes/common.js` → `phone()` | generisch, keine App-Marke |
| Schriften | `assets/fonts/` | Google Fonts, SIL Open Font License 1.1 (Lizenzen liegen bei) |
| Originalscore, Sounddesign | `audio/score.py` → `audio/stems/`, `audio/mix*.wav` | in Code synthetisiert |
| Flüsterstimme (**TEMP**) | `audio/score.py` → `audio/stems/vo.*` | Piper TTS `de_DE-kerstin-low` (Datensatz CC0), in ein stimmloses Flüstern umgerechnet |

## Fehlt – kenntlich gemacht, mit Slot

| Fehlendes Asset | Was der Trailer stattdessen zeigt | Slot / so wird es eingesetzt |
|---|---|---|
| **Fotos von Jason Bürger und Laura-Sophie Ranneck** | stilisierte Silhouetten (keine Gesichter, keine erfundenen Merkmale) | Dateien nach `images/cast/`, in `images/cast/cast.json` eintragen (siehe `images/cast/README.md`) |
| **Filmaufnahmen** | konzeptionelle, prozedural erzeugte Szenen (erkennbar keine Filmaufnahmen) | `footage/` (siehe `footage/README.md`); echte Shots ersetzen die Plates szenenweise |
| **Summer-Records-Logo** | typografischer Platzhalter „SUMMER RECORDS“ in Oswald | PNG nach `graphics/logo/`, Dateiname in `graphics/logo/logo.json` eintragen |
| **Echte Flüster-Aufnahme** | TEMP-Flüstern aus Piper TTS | `audio/vo/whisper.wav` ablegen, `python3 audio/score.py` neu laufen lassen |
| **Lizenzierte Musik** | Originalscore aus Code | nicht nötig; ein Komponist kann die Stems in `audio/stems/` als Temp-Track nutzen |
| **Storyboards / Moodboard** | `docs/shotlist.md`, `docs/style_guide.md` | – |

## Was eine menschliche Freigabe oder ein kostenpflichtiges Werkzeug bräuchte

- **Fotorealistische Bewegtbilder der Darsteller:** nur mit echtem Dreh oder einem kostenpflichtigen KI-Video-Dienst
  (in dieser Umgebung wäre z. B. videoslash verbunden). Nicht genutzt: kostenpflichtig, und es würde Szenen erzeugen,
  die man für Filmaufnahmen halten könnte. Braucht die ausdrückliche Freigabe der Darsteller und der Produktion.
- **Logo:** nur das Original von Summer Records. Es wurde bewusst kein Logo entworfen.
- **Finale Stimme:** eine echte Aufnahme (Sprecherin oder Darstellerin) mit Freigabe.
