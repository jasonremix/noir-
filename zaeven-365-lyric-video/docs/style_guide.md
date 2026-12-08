# Style Guide: iOS Karten + Nachrichten (Dunkelmodus)

Referenz: die Apps **Karten** und **Nachrichten** auf dem iPhone im Dunkelmodus (Wunsch des Users:
„Apple Style, nimm dir Apple Karten und den Messenger als Beispiel, animiere alles sauber").
Wir übernehmen die Designsprache (Materialien, Farben, Abstände, Bewegung), nicht die Marke:
kein Apple-Logo, kein „Apple"-Schriftzug, keine SF-Symbole (Icons sind eigene Vektorpfade),
keine Gerätehardware (kein iPhone-Rahmen, keine Dynamic Island). Die Karte ist echtes
OpenStreetMap-Material (Berlin, Spree um die Oberbaumbrücke), unten links steht „© OpenStreetMap".

## Raster
Alles im iOS-Punktsystem: der Bildschirm ist 393 pt breit. 9:16 → 1080 px breit = 2,748 px/pt
(Retina @3x-Gefühl), 16:9 → der Bildschirm ist eine schwebende Scheibe mit 1,43 px/pt, die Karte
läuft dahinter randlos über die ganze Breite.

Ränder 16 pt, Abstand zwischen Blasen derselben Person 2 pt, zwischen Personen 10 pt,
Nachrichten-Text in „Dynamic Type AX1" (29 pt, damit jede gesungene Zeile auf dem Handy ≥ 80 px hoch ist).

## Farbe (iOS Dunkelmodus, System-Farben)
| Rolle | Wert |
|---|---|
| Hintergrund Nachrichten | #000000 |
| Gesendete Blase (Akzent, *die eine Farbe*) | Systemblau, Verlauf #2E8BFF → #0A6CFF (oben → unten) |
| Empfangene Blase | #26252A, Text #FFFFFF |
| Sekundärtext (Zeit, „Zugestellt") | #8E8E93 |
| Trennlinien | #FFFFFF @ 12 % |
| Materialien (Kopf-/Eingabeleiste, Karten-Karten) | dunkles Glas: #1C1C1E @ 72 % + 30 px Hintergrund-Unschärfe |
| Karte: Land | #1D2125 · Gebäude #2A2F35 (3-D: Dach #343A41, Wand #23272C) |
| Karte: Straßen | Wohnstraße #343941, Hauptstraße #4A4F57, Schnellstraße #5A5F68 |
| Karte: Wasser | #0F2236 · Grün #1A2B22 · Gleise #3B3F46 |
| Route | Systemblau #0A84FF mit dunklerem Rand #0A4FB0, 7 pt |
| Standort | Blau #0A84FF, weißer Ring 3 pt, Puls-Halo Blau @ 20 % |
| Herz-Tapback (einziger Zweitakzent, nur einmal) | Systemrot #FF375F |

Schwarz und Glas tragen das Bild; Blau ist das einzige, was leuchtet.

## Schrift
Inter (variabel, `opsz` + `wght`, SIL OFL) als Ersatz für San Francisco: Großtitel in 700 mit
optischer Größe „Display", Fließtext 400/500, Statusleiste 600. Laufweite wie iOS: Großtitel
-0,02 em, Fließtext 0. Kein Kursiv, keine zweite Familie.

## Bewegung (das Wichtigste)
iOS bewegt sich mit **gedämpften Federn ohne sichtbares Nachschwingen** bei Interface-Elementen
und **einem Hauch Überschwingen** nur bei Dingen, die „ankommen" (Blase gesendet, Tapback, Pin).
- Blase senden: die Blase steigt aus dem Eingabefeld (Startgröße = Feldtext), skaliert auf
  Blasengröße, Feder `stiffness 260 / damping 26` (~0,35 s, 2–3 % Überschwingen); die alten Blasen
  rutschen mit derselben Feder nach oben (alles ist eine Liste, nichts blendet einfach ein).
- Blase empfangen: kommt von links aus 92 % Größe, Ursprung = Schwanz der Blase, Feder wie oben.
- Tippen-Indikator: drei Punkte, je 0,8-fach → 1,0-fach und 45 % → 100 % Deckkraft, Phasenversatz
  0,15 s, Periode = 2 Beats (auf den Song gelegt).
- Karte: Kamerafahrten immer in Log-Zoom (konstante Dolly-Geschwindigkeit), Rotation und Neigung
  mit weicher Feder, nie linear. Die Route zeichnet sich mit `easeInOutCubic` vom Start zum Ziel.
- Sheets (Karten-Karte unten): steigen mit `stiffness 200 / damping 24`, der Greifer zuerst.
- Bildschirmwechsel App ↔ App: gemeinsames Element zoomt (Standort-Blase in Nachrichten wird zur
  Vollbildkarte), nie ein Schnitt auf Schwarz, nie ein Weißblitz.
- Effekte aus Nachrichten („Mit Effekt senden") sind die Drop-Momente: *Slam*, *Laut*, *Echo*,
  *Laser*, *Unsichtbare Tinte*. Jeder höchstens einmal.

## Komposition
9:16: Vollbild-UI wie auf dem Telefon, Statusleiste oben (Uhrzeit 23:41 → läuft mit), keine
Elemente unter 430 px vom unteren Rand, die wichtig sind (TikTok-/Reels-UI). Lyrics sitzen im
oberen und mittleren Drittel. 16:9: Telefonbildschirm als schwebende Scheibe (Radius 55 pt,
weicher Schatten) links der Mitte, die Karte randlos dahinter; in reinen Kartenszenen ist die Karte
das Bild und die Karten-Karte schwebt links wie auf dem iPad.

## Lyrics im Bild
Gesungene Worte erscheinen auf ihrer gesungenen Zeit (lyrics.json, 40 ms Vorlauf), nie früher.
Pro Abschnitt eine Technik, keine wiederholt sich:
1. Vocal-Intro: Wort für Wort im Eingabefeld getippt, Zeilenende = Senden.
2. Build-up: Zahl 1 → 365 rollt (Tage), Wörter als kurze Benachrichtigungen.
3. Drop 1: „Mit Effekt senden" (Slam, Laut, Echo, Laser).
4. Strophe: Gespräch mit Antworten, Standort-Freigabe, Fahrt auf der Karte, Tippen-Indikator.
5. Build-up 2: Zeilen als Karten-Hinweise (Navigationsbanner oben).
6. Main Drop: 3-D-Karte, Zeile als großes Sheet, Herz-Tapback.
7. Outro: Zeilen verblassen als „Gelesen", Sperrbildschirm, Ende.
Stellen, die das Transkript als [undeutlich] markiert, zeigen wir als *Unsichtbare Tinte* (Funkeln
statt erfundener Worte).

## Do / Don't
- Do: echte iOS-Maße (Blasenradius 18 pt, Schwanz, 2-pt-Abstände), Glas mit Unschärfe, Federn.
- Do: Karte mit echten Straßen, echter Fahrt auf echten Straßen, Labels sparsam.
- Do: jede Bewegung hat einen Ursprung (aus dem Feld, aus dem Pin, aus der Blase).
- Don't: Blitze, Glühen, Partikelwolken, Neon, Farbverläufe als Hintergrund.
- Don't: Text, der einfach einblendet. Kein Element ohne Richtung.
- Don't: Marken (Apple-Logo, Uber-Logo), Gerätefotos, erfundene Worte für unklare Stellen.
