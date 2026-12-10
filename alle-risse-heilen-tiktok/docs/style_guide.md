# Style Guide: Olson – Alle Risse heilen (ZAEVEN Remix) · TikTok Preview

Brief (Antwort des Users): **Lyric-Edit mit großem Text** im Stil der „Liebeskummer“-Edits auf TikTok:
große weiße Lyrics auf dem Beat, langsame Zooms; Apple-iOS-Elemente nur als Rahmen (Statusleiste,
Musik-Player). Keine Referenzdatei, daher kein reference.mjs-Schritt.

## Welt
Nachts, 02:47, Sperrbildschirm. Hinter dem Glas eine verregnete Stadt als Bokeh, Tropfen auf der
Scheibe. Das Display bekommt beim Drop **Risse**, und im Post-Chorus („Alle Risse heil'n mit der Zeit“)
füllen sich die Risse mit **Gold** (Kintsugi): der Titel des Songs als Bild. Beim Final-Drop reißt das
Glas noch einmal, am Ende ist alles golden verheilt.

## Farben (ein Akzent)
| Rolle | Hex |
|---|---|
| Grund, Nachtblau → Schwarz | `#05070D` / `#0B1222` |
| Text, UI | `#FFFFFF` (Nebentext 62 % weiß) |
| Akzent: Gold (aktuelles Wort, Kintsugi-Nähte, Fortschritt) | `#F2C46D` |
| Bokeh (nur Hintergrund, entsättigt) | kaltes Weiß `#CFE0FF`, Bernstein `#FFB46A` |

## Schrift
Zwei Rollen, eine Familie: **Inter** (OFL) – `Display` = 800–900 für die Lyrics, `UI` = 400–600 für
die iOS-Teile (statt SF Pro, keine Apple-Schrift). Umlaute/ß/’/–/· sind im Latin-Subset geprüft.

## iOS-Rahmen (eigene Vektoren, keine Apple-Marken/-Icons)
Statusleiste (02:47, Netz, WLAN, Akku), Dynamic Island (wird beim Shout zur Live-Activity mit
Wellenform), Sperrbildschirm-Uhr + Datum, Now-Playing-Glaskarte (eigenes Kintsugi-Cover, Titel,
Künstler, Scrubber, Play/Skip-Glyphen), Vollbild-Player im Lead-Drop, Home-Indikator.
Glas = abgedunkelter, weichgezeichneter Hintergrund + 10 % weiße Kante.

## Bewegung
- Hintergrund: Zoom immer log-linear (`s = a·(b/a)^p`), 4–8 % pro Abschnitt, Bokeh pulsiert mit der Kick.
- Wörter: erscheinen 15 ms vor ihrem gesungenen Start (das Alignment liegt schon ~33 ms früh); aktuelles Wort gold, gesungene weiß.
- Ein Lyric-Stil pro Abschnitt: Pre = sanftes Aufsteigen; Drop 1 = Stempel; Post 1 = Karaoke-Wipe;
  Final = Wortstapel links; Post 2 = Tippen mit goldenem Cursor; Build 1 = Dynamic Island; Build 2 = Vollbild-Slam.
- Volle Blitze nur zweimal: Drop 1 (u 24) und Final-Drop (u 96).
- TikTok-Safe-Area 9:16: Text und Player bleiben in x 72–930, y 250–1490.
