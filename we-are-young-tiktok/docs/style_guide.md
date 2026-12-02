# Style Guide – We Are Young (ZAEVEN Remix) · Uptempo · TikTok-Preview

Basis ist die ZAEVEN-Bildsprache aus dem Tour-Teaser (`zaeven-tour-teaser/docs/style_guide.md`):
das Logo besteht nur aus geraden, dünnen Strichen. Hier wird daraus eine Festival-Bühne bei Nacht,
gezeichnet aus denselben Strichen. Keine Fotos, keine Personen-Abbildungen, kein Original-Artwork,
keine Liedtexte im Bild.

## Die Idee: 92 → 200
Das Original läuft mit 92 BPM, der Remix mit 200. Der Film erzählt genau diesen Sprung: ein
BPM-Zähler läuft im Build von 92 auf 200 hoch, die Bühne „zündet“ auf dem Drop. Davor ist alles
ruhig und weit (eine Linie als Horizont, ein paar Lichtpunkte), danach schneiden Laserfächer im
Takt der Kick durch das Bild.

## Rhythmus
200 BPM, 1 Beat = 0,3 s, 1 Takt = 1,2 s. Alle 4–8 Takte (5–10 s) ändert sich das Bild grundlegend,
dazwischen passiert jede 1–2 Takte etwas Neues (Laser-Pattern, Schriftzug, Kamera). Große Wechsel
auf 8-Takt-Grenzen. Der volle Blitz gehört nur dem Drop.

## Bewegungsvokabular
- **Signature move: der Schnitt** (aus dem Logo): eine Linie zeichnet sich in ≤ 0,3 Beats durchs Bild,
  was zerschnitten ist, gleitet entlang der Schnittlinie auseinander.
- **Laser:** dünne Linien (Strichstärke wie das Logo), die aus Bühnen-Emittern fächern, auf jeder
  Kick ein Wechsel des Fächerwinkels. Kein Glow-Brei: ein harter Kern plus eine schmale Halation.
- **Crowd:** Silhouetten-Linie aus Köpfen und Händen am unteren Rand (seeded, instanziert), springt
  auf die Kick (kurzer Hub, keine Gummi-Physik).
- **Kick-Puls:** im Drop 1–1,5 % Skalierung pro Kick, plus kurzer Kamera-Shake nur auf Takt 1.
- Zooms nur log-linear (`s = a·(b/a)^p`). Schrift steigt per Glyph hinter einer Grundlinien-Maske auf.

## Komposition (9:16, 1080×1920)
Safe Area: oben 250 px, unten 430 px, links 72 px, rechts 150 px. Titel und Logo im oberen und
mittleren Drittel; die Crowd-Silhouette darf in die untere Safe-Zone laufen (keine Info dort).

## Farbe
Schwarz `#050505`, Weiß `#F2F2EE`, Grau `#2E2E2E` für „noch nicht da“.
Ein Akzent für diesen Release: **Glut-Orange `#FF5A1F`** (Nacht, Feuer, Festival) – nur auf Lasern
im Drop, dem BPM-Zähler bei 200 und einem Wort der Endkarte. Seeded Grain im Post, weiche Vignette.

## Schrift
- Display: **Inter Display** (Black für „WE ARE YOUNG“, ExtraLight/Light für Zeilen und Zahlen).
- UI: **Inter** Medium, Versalien, Laufweite 0,3 em.
- Das ZAEVEN-Logo ist immer die getracte Vektorform aus `assets/logo/logo.json`, nie gesetzt.

## Do / Don't
- Do: erstes Frame zeigt schon Bild (kein Fade aus Schwarz).
- Do: Endkarte mit Logo + Titel steht ≥ 4 s.
- Don't: keine Liedtexte, keine Fotos/Logos der Original-Künstler, keine Partikel-Explosionen,
  kein Blitz auf jedem Schnitt.
