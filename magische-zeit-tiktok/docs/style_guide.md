# Style Guide – Magische Zeit (ZAEVEN Remix) · Winter Hardstyle · TikTok

Basis ist die ZAEVEN-Bildsprache aus Tour-Teaser, „We Are Young“ und „Geister“: das Logo besteht nur aus
geraden, dünnen Strichen; die Welt ist Nacht, Schwarz, fast leer. Keine Fotos, keine Personen, kein Original-Artwork.

## Die Idee: Die Uhr schlägt Weihnachten
„Magische Zeit“ wird wörtlich genommen: Eine Uhr aus dünnen Strichen läuft auf Mitternacht zu. Jede Kick der
Build-Rolle lässt einen Strich des Zifferblatts aufleuchten, im A-cappella-Moment „Weihnacht ist hier“ stehen die
Zeiger auf 11:59 – auf „Frohe“ springen sie auf 12, und die Kamera fliegt durch das Zifferblatt in den Schneesturm.
Am Ende schlägt die Uhr noch einmal: auf dem letzten Kick mit Kirchenglocke steht die Endkarte.
- **Schnee** ist die Zeit des Films: Er fällt langsam vor dem Drop und rast im Drop an der Kamera vorbei
  (die Kamera fliegt nach oben – die Sub-Frame-Bewegungsunschärfe macht aus Flocken Striche). Nahe Flocken sind
  sechsstrahlige Kristalle aus Logo-dünnen Strichen.
- **Die Melodie steigt** (Fis–Gis–Ais–H–Cis–Dis auf „Fro-he, fro-he, fro-he“): Die Hooks steigen mit ihr.
- **Gold ist Licht** (Lichterkette, Zeiger, das gesungene Wort) – es gibt kein zweites Akzent-Licht.

## Rhythmus
158 BPM, 1 Beat = 0,380 s = eine Kick, 1 Takt = 6 Kicks (2,28 s), u = Beats (u 0 = Remix-Takt 58).
Lyrics auf der gesungenen Zeit (`lyrics.json`), Akzente auf dem Raster (`beats.json` inkl. aller Kick-Zeiten).
Jede der sechs Hooks „Frohe, frohe, frohe Weihnacht“ dauert einen Takt und hat einen eigenen Stil (Treppe,
Lichterkette, Kristall, Säule, Uhr, Sturm). Der volle Blitz gehört nur dem Drop (u 12) und dem letzten Schlag (u 66).

## Bewegungsvokabular
- **Kick-Puls** in den Drops: 1,2 % Skalierung pro Kick, Shake nur auf der Eins.
- Wörter steigen per Glyph hinter einer Grundlinien-Maske auf (Feder), das gesungene Wort ist Gold, gesungene Wörter Weiß.
- Zooms nur log-linear. Übergänge: Durchflug (Skalierung in Log-Raum) und vertikaler Schnee-Wisch.

## Komposition (9:16, 1080×1920)
Safe Area: oben 250 px, unten 430 px, links 72 px, rechts 150 px. Lyrics im mittleren Drittel, nie in der unteren
Safe-Zone (TikTok-Caption). Hauptzeile ≥ 110 px, WEIHNACHT über die volle Safe-Breite.

## Farbe
Nacht `#050506`, Schnee `#F2F2EE`, Grau `#3A3A3C` für Linien im Hintergrund, Akzent **Kerzenlicht `#FFC66B`**.
Seeded Grain im Post, weiche Vignette.

## Schrift
- Display: **Inter Display** – Black für Hooks und Titel, Light/ExtraLight für „Spürst du das in der Luft?“.
- UI: **Inter** Medium, Versalien, Laufweite 0,3 em (Credits).
- Das ZAEVEN-Logo ist immer die getracte Vektorform aus `assets/logo/logo.json`.

## Do / Don't
- Do: Frame 0 zeigt schon ein Bild (Uhr auf 11:58 im Schneefall).
- Do: Die Endkarte (Titel + Logo + WINTER HARDSTYLE) steht ≥ 4 s.
- Don't: kein Blitz auf jedem Schnitt, keine Partikel-Explosionen, kein Glow-Brei (harter Kern + schmale Halation).
