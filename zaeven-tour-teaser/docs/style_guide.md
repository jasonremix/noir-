# Style Guide – ZAEVEN 2027 Tour Teaser

Referenz ist das Logo selbst (`assets/logo/zaeven_logo_source.png`, als Vektor in `assets/logo/logo.json`).
Es gibt keine Bewegungsreferenz; die Bewegung unten ist aus dem Logo abgeleitet.

## Die Idee: die Linie
ZAEVEN besteht nur aus geraden, dünnen Strichen: Z, Λ, drei Balken für das E, V, N. Daraus ist die
ganze Bildsprache gebaut. Eine Linie streicht „Jason Remix“ durch, zerschneidet den alten Namen,
und aus derselben Linie wächst das Z. Danach entsteht jeder Buchstabe Strich für Strich. Die Balken
der E werden zu Linien, die den Rest des Films gliedern: „2027“, die Städte, die Endkarte.

## Rhythmus
144 BPM, 1 Takt = 1,67 s. Alle 4–8 Beats (1,7–3,3 s) passiert etwas Neues. Große Wechsel liegen auf
Taktanfängen (b0, b32, b64, b96, b128). Im Build kommen die Buchstaben schneller, zuerst alle
8 Beats, dann alle 4, der Zoom-out am Ende läuft durch, ohne Schnitt. Vor dem Drop ist ein halber
Beat Stille, das Logo steht dann schon da, aber dunkel.

## Bewegungsvokabular
- **Signature move: der Schnitt.** Eine Linie zeichnet sich in ≤ 0,3 Beats durchs Bild (Maskenwipe
  entlang des Strichs), schneidet. Was zerschnitten ist, gleitet entlang der Schnittlinie auseinander.
- Striche zeichnen sich in ihrer Schreibrichtung (Λ von unten zur Spitze, V von oben zur Spitze,
  N: Stamm hoch, Diagonale runter, Stamm hoch). Federn: `SPRING.snappy` für Striche, `gentle` für die Kamera.
- E-Balken fahren seitlich ein, je ¼ Beat versetzt (auf den Hi-Hats).
- Kamera: Zooms nur log-linear (`s = a·(b/a)^p`), lange Fahrten ohne Schnitt. Auf jeden Kick im Drop
  ein Puls von 1–1,5 % Skalierung plus kurzer Glow, nie mehr.
- Schrift: steigt per Glyph hinter einer Grundlinien-Maske auf (Clip), keine reinen Fades.
- Abgänge: die Kamera fährt weiter oder die Elemente gleiten entlang ihrer Achse raus. Nichts blendet
  an Ort und Stelle aus.

## Komposition (9:16, 1080×1920)
Safe Area: oben 250 px, unten 430 px, links 72 px, rechts 150 px (App-Buttons). Das Logo ist 12,8×
so breit wie hoch, deshalb: Buchstaben einzeln riesig im Build (Versalhöhe ≈ 700–900 px), das ganze
Wort erst beim Rückzoom. Auf der Endkarte sitzt das Logo im oberen Drittel, wo rechts keine Buttons
liegen, mit 72 px Rand links und rechts.

## Farbe und Textur
Monochrom wie das Logo: Schwarz `#050505`, Weiß `#F2F2EE`, Grau für „noch nicht da“ `#2E2E2E`.
Weißes Licht ist der einzige Akzent: leichte Halation auf dem Logo, ein voller Blitz nur beim Drop
(b64). Seeded Film-Grain im Post, weiche Vignette.

## Schrift
- Display: **Inter Display** (Thin/ExtraLight für „JASON REMIX“ und „2027“, Light für Zeilen).
  Versalien, Laufweite 0,12–0,45 em, damit sie neben den dünnen Logo-Strichen luftig bleiben.
- UI: **Inter** Medium, Versalien, Laufweite 0,3 em, für „AUS“, „WIRD“, Städte, Daten und Ticket-Zeile.
- Das Logo wird nie mit einer Schrift nachgebaut. Es ist immer die getracte Vektorform aus `logo.json`.

## Do / Don't
- Do: jede Linie im Film hat die Strichstärke des Logos (≈ 0,12 der Versalhöhe des jeweiligen Buchstabens).
- Do: der Z-Strich, der „Jason Remix“ durchstreicht, hat exakt den Winkel der Z-Diagonale.
- Do: Endkarte mit Logo, „2027 TOUR“ und Ticket-Zeile steht ≥ 5 s.
- Don't: keine Farbe, keine Partikel, keine Lens Flares, kein Glow auf kleiner Schrift.
- Don't: kein Fade aus Schwarz auf Frame 0. Das erste Frame zeigt schon „JASON REMIX“.
- Don't: nicht bei jedem Schnitt blitzen, der Blitz gehört dem Drop.
