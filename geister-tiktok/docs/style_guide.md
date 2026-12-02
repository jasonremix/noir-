# Style Guide – Geister (ZAEVEN Remix) · Emotional Uptempo · TikTok

Die Basis ist die ZAEVEN-Bildsprache aus dem Tour-Teaser und „We Are Young“: das Logo besteht nur aus
geraden, dünnen Strichen. Die Welt ist Nacht, Schwarz, fast leer. Es gibt keine Fotos, keine Personen-Abbildungen
und kein Original-Artwork.

## Die Idee: Geister sind Echos
Ein Geist ist hier etwas, das gerade noch da war: jedes Element (Wort, Linie, Melodie) wirft
**Zeit-Echos** – dieselbe Zeichnung zu früheren Zeitpunkten (t − k·Δ), leiser und in Geisterlicht getönt.
Weil der Film eine reine Funktion der Zeit ist, sind die Echos exakt die Vergangenheit des Bildes.
- **Die zwei Linien:** zwei senkrechte Striche (Strichstärke wie das Logo) sind „wir zwei“. Im Stopp wird
  einer davon zum Geist. Danach tanzen sie, und auf der Endkarte verblasst der Geist.
- **Die Stimme als Linie:** In den textlosen „Oh“-Melismen zeichnet sich die gemessene Tonhöhe der
  Stimme (`assets/pitch.json`) als dünne Kurve. Die Stimme ist das Hauptinstrument und bekommt eine eigene Spur.
- **Die Melodie als Partitur:** Im Lead-Drop laufen die Noten des Leads als Lichtstriche durch das Bild.

## Rhythmus
200 BPM, 1 Beat = 0,3 s, 1 Takt = 1,2 s, u = Beats. Die Lyrics laufen auf der gesungenen Zeit
(`lyrics.json`, Forced Alignment), Schnitte und Akzente auf dem Raster (`beats.json`, inkl. aller Kick-Zeiten).
Jede Hook „Geis-tern“ dauert 4 Takte (2 Takte gehalten, 2 Takte „Oh“): jede bekommt einen eigenen Typo-Stil.
Etwa alle 2–4 s passiert etwas Neues. Der volle Blitz gehört nur dem Drop (u 32).

## Bewegungsvokabular
- **Echo:** 3–8 Kopien, Δ = ¼–1 Beat, Alpha fällt geometrisch, Farbe läuft von Weiß zu Geisterlicht.
- **Kick-Puls** in den Drops: 1–1,5 % Skalierung pro Kick, kurzer Shake nur auf Takt 1.
- **Signatur-Schnitt:** eine Linie im Winkel der Z-Diagonale des Logos teilt das Bild, die Hälften gleiten
  entlang der Schnittlinie auseinander.
- Zooms nur log-linear (`s = a·(b/a)^p`). Schrift steigt per Glyph hinter einer Grundlinien-Maske auf.
- **Tape-Stop:** Das Bild bremst mit derselben Kurve wie der Ton (die Zeit des Bildes wird umgerechnet) und sackt ab.

## Komposition (9:16, 1080×1920)
Safe Area: oben 250 px, unten 430 px, links 72 px, rechts 150 px. Lyrics im mittleren Drittel, nie in der
unteren Safe-Zone (TikTok-Caption).

## Farbe
Schwarz `#050506`, Weiß `#F2F2EE`, Grau `#3A3A3C` für „noch nicht gesungen“.
Ein Akzent: **Geisterlicht `#8FE3FF`** (kaltes Cyan) – nur für Echos, den Geist und ein Wort der Endkarte.
Seeded Grain im Post, weiche Vignette.

## Schrift
- Display: **Inter Display** – Black für GEISTERN und den Titel, Light für die Zeilen, ExtraLight für kleine Zeilen.
- UI: **Inter** Medium, Versalien, Laufweite 0,3 em (Credits).
- Das ZAEVEN-Logo ist immer die getracte Vektorform aus `assets/logo/logo.json` und wird nie gesetzt.
- Lyrics: die Hauptzeile mindestens 100 px groß, GEISTERN über die volle Breite.

## Do / Don't
- Do: Schon Frame 0 zeigt ein Bild („GEISTER“ steht bereits da).
- Do: Die Endkarte mit Logo + Titel steht ≥ 4 s.
- Don't: Kein Blitz auf jedem Schnitt, keine Partikel-Explosionen, kein Glow-Brei (harter Kern + schmale Halation).
