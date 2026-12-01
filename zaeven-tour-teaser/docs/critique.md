# Critique log – ZAEVEN 2027 Tour Teaser (9:16)

## Round 1
| hook | read | motion | variety | brand | sync | min |
|  8   |  6   |   7    |    7    |   8   |  7   |  6  |

Evidence: hook b0–4 (JASON REMIX steht ab Frame 0, Strich b2, Schnitt b4) trägt. Lesbarkeit: AUS/WIRD 58 px,
DIE ERSTE TOURNEE 44 px, Städte 50 px, Ticket-Zeile 52 px sind auf den Phone-Seiten grenzwertig. Sync: 44/49
Hits < 20 ms, aber b130/b132/b132.5 haben keinen hörbaren Einsatz (die Crash-Fahne vom b128-Impact schluckt sie).

Worst three (most damaging first):
1. [b64–68] Der Drop ist der größte Moment der Musik und das kleinste Bild des Films: ZAEVEN mit 75 px
   Versalhöhe allein auf Schwarz. -> Payoff verpufft. -> FIX: auf jedem Kick b64–67 blitzen Echo-Kopien
   ±1/±2 Reihen über/unter dem Logo auf und klingen ab (Vorgriff auf den Echo-Stapel b68), Bloom-Spike bleibt.
2. [ganzer Film] Kleine Schrift: AUS 58, WIRD 58, DIE ERSTE TOURNEE 44, Städte 50, Tickets 52 px. -> Am
   Handy muss man hinschauen. -> FIX: AUS 76 px; WIRD als Display Light 150 px mittig unter der Linie;
   DIE ERSTE TOURNEE 58 px; Städte so groß, dass FRANKFURT AM MAIN genau 788 px füllt (≤ 64 px), Reihen 100 px;
   Ticket-Zeile 64 px, „2027 TOUR“ auf der Endkarte 116 px.
3. [b13–16, b73–80, b93–96] Leerlauf: 3 Beats nur die Linie, 7 Beats nur drei Linien, 3 Beats nur eine Linie.
   -> Das Tempo sackt genau zwischen den Kapiteln ab. -> FIX: WIRD schon auf b14; Linien spreizen auf b74,
   „2027“ steigt Ziffer für Ziffer auf b76/77/78/79 (grau) und leuchtet auf b80 komplett weiß auf;
   Lockup geht erst b93 raus, die Listen-Linie ist b95,5 oben.

Checks failed: keine Lücke > 4 s, aber b73–80 (2,9 s) ist fast leer; Endkarten-Hits ohne Sound.
Verdict: ANOTHER ROUND

## Round 2
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   9   |  7   |  7  |

Evidence: Drop b65–67 hat jetzt Echo-Kopien auf jedem Kick, „2027“ baut sich b76–79 Ziffer für Ziffer auf,
Städte in 62 px, Ticket-Zeile 64 px. Sync: 50/53 Hits < 20 ms. Es fehlen b0 (+22 ms, das Sub hat einen
weichen Einsatz), b2 (+124 ms, der Whoosh hat seinen Peak spät) und b130 (Klick geht in der Crash-Fahne unter).

Worst three (most damaging first):
1. [b0, b2, b130] Drei Akzente ohne hörbaren Einsatz auf dem Frame. -> Der Schnitt bei b2 ist der Hook und
   klingt zu weich. -> FIX: b0 thud+sub, b2 click+whoosh, b130 click+blip mit Gain 0,5.
2. [b88–89] „DIE ERSTE TOURNEE“ fiel ins Leere statt hinter die Linie. -> wirkt unsauber. -> FIX: Clip an die
   untere Linie gekoppelt, die gerade nach unten fährt, Fallweg 140 px (erledigt in dieser Runde).
3. [b133–144] Endkarte 4,6 s völlig starr bis auf den Herzschlag. -> Das Bild wirkt eingefroren. -> FIX:
   langsamer Log-Push 1,000 → 1,035 über die ganze Endkarte. Lockup erst b94 raus, Linie per snappy-Feder
   b94,3 nach oben: nur noch ≈ 0,5 s fast leeres Bild vor BERLIN.

Checks failed: none (längste Strecke ohne neues Ereignis außerhalb der Endkarte: 4 Beats = 1,7 s).
Verdict: ANOTHER ROUND

## Round 3
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   9   |  9   |  8  |

Evidence: Hook b0–4 (der schwere alte Name, auf b2 schneidet der Z-Strich durch, auf b4 zerfällt er) trägt
auf den Phone-Seiten. Jeder Text ist auf halber Größe lesbar (Städte 62 px, Tickets 64 px). Sync: 52/53
Hits < 20 ms, Median 3,0 ms. b0 liegt bei +21,7 ms, das ist Frame 0 am Dateianfang (Onset-Bias, 1,3 Frames).
Loudness −14,1 LUFS / −1,1 dBTP.

Worst three (most damaging first, für die nächste Fassung):
1. [b64–68] Beim Drop steht das Logo nur 75 px hoch (Spaltenbreite 936 px bei 12,45:1). Die Echos helfen,
   trotzdem bleibt es das kleinste Hauptbild. -> Nächste Fassung: beim Drop ein Push von 1,0 auf 1,12, sodass
   Z und N kurz über den Rand laufen, und Rückzug auf b68.
2. [b128–144] Die untere Bildhälfte der Endkarte bleibt leer, weil unten die App-UI liegt. Wenn die Daten
   feststehen, passen sie als zweite Zeile unter „VORBESTELLBAR“ (z. B. Link oder Ticket-Plattform).
3. [b96–120] Die Städte stehen ohne Daten. Wenn die Termine fest sind, kommt rechts eine Datumsspalte dazu
   (`CITIES` in film.js), das Layout hat dafür Platz.

Checks failed: none.
Verdict: READY
