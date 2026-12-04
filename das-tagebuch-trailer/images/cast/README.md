# Fotos der Darsteller (fehlen noch)

Hier gehören die authentischen Fotos von Jason Bürger und Laura-Sophie Ranneck hin. Solange keine da sind,
zeigt der Trailer stilisierte Silhouetten, nie erfundene Gesichter.

1. Fotos hier ablegen (JPG/PNG, mindestens 2000 px an der langen Seite, Hochformat für die Porträts).
2. In `cast.json` eintragen:

```json
{
  "memories": ["kennenlernen_1.jpg", "kennenlernen_2.jpg"],
  "jason": "jason_portrait.jpg",
  "laura": "laura_portrait.jpg"
}
```

- `jason`: ersetzt die blaue Silhouette mit dem Handy (34.4–36.4 s und im Höhepunkt). Nur Farbstimmung, kein Eingriff ins Gesicht.
- `laura`: ersetzt die unscharfe Silhouette am Bildrand, während das alte Foto gezeigt wird (36.4–38.4 s und im Höhepunkt).
- `memories`: 1–4 gemeinsame Fotos (die echte Geschichte, TikTok-Kennenlernen) laufen in Szene 2 vor der goldenen Stunde (14.4–16.8 s).

Danach die Renders neu erzeugen (siehe `../../README.md`). Gesichter werden nicht verändert; nur Ausschnitt, Bewegung,
Farbgrading und Unschärfe werden angewendet.
