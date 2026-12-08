# Style guide: ZAEVEN – 99 Luftballons (Lyric Video)

Keine Video-Referenz; die Vorgabe ist „Apple-Stil, Beispiele aus Wetter, Karte, Kurzvideo-Feed, Stories und Messenger“.
Übernommen wird die **Designsprache** (iOS: Glas-Karten, große dünne Ziffern, ruhige Federbewegungen, System-Banner),
**nicht** die Apps selbst: keine App-Logos, keine App-Namen, keine 1:1 nachgebauten Oberflächen. Alle Icons sind
generische Piktogramme, im Code gezeichnet.

## Welt
Die Geschichte des Songs läuft über die Oberflächen eines Telefons, von der Dämmerung bis zum Sonnenaufgang:

- **Wetter:** die Luftballons als Vorhersage.
- **Karte:** ihr Weg zum Horizont, das Missverständnis, die Fliegerstaffel.
- **Feed:** die Eskalation im Sekundentakt.
- **Stories:** der Rausch des Feuerwerks.
- **Chat:** die Stille danach.
- **Graue Karte:** die Trümmer.
- **App-Übersicht:** alles auf einmal.
- **Sperrbildschirm:** der Morgen danach.

## Farbe
- Himmel als Verlauf, der pro Teil wandert wie der animierte Hintergrund einer Wetter-App:
  - Intro: Dämmerung (#1B2A4A → #E98A7B).
  - Strophe: Blaue Stunde.
  - Build: Alarm-Rot getönt.
  - Drop: Nacht (#05070F) mit Feuerwerk.
  - Breakdown: Graphit (#111214).
  - Build 2: Asche (#3A3A3C, entsättigt).
  - Final: Morgenröte (#2B1B3D → #FF9F6B).
  - Outro: Sonnenaufgang.
- **Ein Akzent: Luftballon-Rot #FF453A.** Ballons, das gerade gesungene Wort im Final Drop, Warnungen.
- UI-Flächen: Glas mit `rgba(255,255,255,0.14)`, 1 px Kante `rgba(255,255,255,0.22)`, Radius 28–36 px. Kein Glow.

## Schrift
Zwei Schnitte, beide frei lizenziert (OFL):

- **Display:** Inter Display Thin bis Light für große Ziffern und Lyrics, Bold für Stamps.
- **UI:** Inter Medium und SemiBold für Labels, Banner und Bubbles.

Lyrics mindestens 80 px bei 1080p, Hauptzeile meist 110–180 px.

## Bewegung
- Federn wie iOS: `SPRING.gentle` für Karten und Sheets, `snappy` für Banner, `bouncy` nur für Sticker und Reaktionen.
- Kamera: langsame Pushes in Log-Skala. Karten-Pans folgen der Route. Wischer zeigen immer beide Bilder.
- Signatur: **die Melodie als Ballons.** Jede Note der Lead-Hook lässt einen Ballon steigen, die Höhe folgt der Tonhöhe.
- Kick-Drops: Bild-Pulse über Skalierung (≤ 2 %) und Lichtschläge im Himmel, keine Vollbild-Blitze.
  Ausnahmen sind genau zwei strukturelle Momente: Drop 1 und Final Drop.

## Lyrics: ein Stil pro Teil
Der Songtext wird nicht abgebildet. Jede gesungene Zeile erscheint als Wort-Platzhalter im iOS-Skeleton-Stil:
abgerundete Balken in Wortlänge, kommende Wörter gedämpft, gesungene hell, alles auf den gemessenen Wortzeiten.
Ausgeschrieben steht nur der Titel („99“, „Luftballons“). Ein lizenziertes Textblatt ersetzt die Platzhalter
durch Wörter (README des Films); die Stile unten gelten für beide Fälle.

| Teil | Stil |
|---|---|
| Intro | Große dünne Zeile wie die Temperatur. Gesungene Wörter weiß, kommende 40 %. |
| Strophe | Navigations-Banner, Wort für Wort getippt. |
| Build | Feed-Caption: fett, weiß mit dunkler Kontur, jedes Wort ein Stamp. |
| Drop 1 | Story-Sticker: weiße, leicht gedrehte Labels, die aufploppen. |
| Breakdown | Chat-Bubbles mit Tipp-Indikator, das aktuelle Wort hervorgehoben. |
| Build 2 | Nachrichtenfeld: die Zeile wird getippt, „Senden“ auf dem letzten Wort. |
| Final Drop | Riesige Einzelwörter über der App-Übersicht, das aktuelle Wort rot. |

## Do / Don't
- Do: echte iOS-Proportionen (Statusleistenhöhe, 16-px-Raster, Systemabstände) und ruhige Hintergründe. Die Schrift trägt.
- Do: Jede Szene erzählt mit ihrer App-Logik (Vorhersage, Route, Swipe, Story-Balken, Tippen, Senden).
- Do: Wechsel auf Taktanfängen, Lyrics auf Wortzeiten (40 ms Vorlauf).
- Don't: Logos, App-Namen oder Markenfarben der echten Apps.
- Don't: Partikel-Explosionen, Glow auf UI, alles zentriert eingeblendet.
- Don't: mehr als zwei Zeilen Lyrics gleichzeitig.
