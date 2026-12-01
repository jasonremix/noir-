# Critique log – ZAEVEN 2027 Tour (YouTube-Film, 16:9, 6:00)

## Round 1
| hook | read | motion | variety | brand | sync | min |
|  9   |  6   |   8    |    7    |   9   |  –   |  6  |

Evidence: Der Hook (b0–32: riesige Ausschnitte aus „JASON REMIX“, harte Schnitte alle 8 Beats) ist stark, der
Schnitt b48–52 ist klar. Drop, Splitter, Linienfeld, Makro-Schnitte und Lockup tragen. Sync wird erst gemessen,
wenn die SFX stehen.

Worst three (most damaging first):
1. [b448–640] Alle Städte haben dieselbe Schriftgröße, nämlich die, bei der GELSENKIRCHEN gerade passt. KIEL und
   KÖLN stehen dadurch klein im halbleeren Bild, 80 s lang sieht jedes Kapitel gleich groß aus. -> FIX: Jede Stadt
   bekommt ihre eigene Größe (bis 340 px, nach Spaltenbreite). Die Nummer „01 / 12“ wird 48 px und heller.
2. [b800–864] Die Endkarte ist zu klein: Logo mit 58 px Versalhöhe, Ticket-Zeile 56 px, die linke Hälfte
   wirkt verloren. -> FIX: Logo 74 px, „2027 TOUR“ 120 px, Tickets 66 px, Block vertikal zentriert. Die rechte Hälfte
   bleibt für den YouTube-Endbildschirm frei.
3. [b404, b664] Kleine Zeilen: DIE ERSTE TOURNEE 64 px, TERMINE FOLGEN 46 px. -> FIX: 72 px bzw. 52 px.

Checks failed: Sync noch offen.
Verdict: ANOTHER ROUND

## Round 2
| hook | read | motion | variety | brand | sync | min |
|  9   |  8   |   7    |    8    |   9   |  7   |  7  |

Evidence: Städte jetzt in eigener Größe (KIEL/KÖLN 340 px, GELSENKIRCHEN spaltenbreit), Endkarte größer.
Sync 120/132 < 20 ms. Mehrere Whoosh/Swell-Akzente haben keinen Einsatz (b72, b88, b112, b432, b692), b388/b418
gehen in Crash bzw. Impact unter.

Worst three (most damaging first):
1. [b464–470, b608–614] Beim Diagonal-Reveal (ent 1) endete der Sweep zu früh. Die schräge Kante lag rechts noch
   im Bild und schnitt MÜNCHEN und COTTBUS ab („MÜNCHE“). -> FIX: Der Sweep läuft bis W + 1900 px, sodass die schräge
   Kante das Bild ganz verlässt (Strip geprüft).
2. [b72, b88, b112, b388, b418, b432, b640, b692, b804.5, b806] Akzente ohne hörbaren Einsatz. -> FIX: click auf
   jeden Whoosh/Swell-Akzent, Ziffern als click+blip, TOUR als click+thud, Gains auf der Endkarte hoch.
3. [b448–640] Die Städte-Kapitel sind gleich gebaut (Nummer, Name, Linie). Die Abwechslung kommt nur aus den 4
   Motiven und 3 Auftritten. -> Akzeptiert: Die Tour-Linie unten ist die rote Linie durch das Kapitel. Mit den
   eigenen Größen pro Stadt ist das Kapitel jetzt abwechslungsreich genug.

Verdict: ANOTHER ROUND

## Round 3
| hook | read | motion | variety | brand | sync | min |
|  9   |  8   |   8    |    8    |   9   |  9   |  8  |

Evidence: Contact (alle 4 Beats, 6 Seiten) ohne abgeschnittene Namen. Sync 129/131 < 20 ms, Median 2,1 ms. b0 ist
Frame 0 am Dateianfang (Onset-Bias), b112 ist der weiche Ghost-Whoosh (+209 ms) über dem Kick. Loudness −14,1 LUFS / −1,1 dBTP.

Next (nicht blockierend):
1. Die Endkarte steht 26 s. Für den YouTube-Endbildschirm ist das richtig, ohne Endbildschirm-Elemente wirkt es lang.
2. Wenn die Termine feststehen, bekommt jede Stadt ihr Datum unter den Namen (`CITIES` in film.js).
3. Der Splitter (b288, b768) könnte die Teile beim Einrasten kurz aufblitzen lassen.

Verdict: READY
