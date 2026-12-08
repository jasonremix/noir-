# Critique – ZAEVEN – 99 Luftballons (Lyric-Video, 16:9)

Bewertet nach `prompts/critique-pass.txt`: Hook, Lesbarkeit auf dem Handy (phone sheets), Bewegung,
Abwechslung, Treue zum Styleguide, Sync. Skala 1–10.

Textregel: Das Video zeigt den Songtext nicht. Jede gesungene Zeile erscheint als Platzhalter im
iOS-Skeleton-Stil, Wort für Wort in Wortlänge und auf dem gesungenen Wort hell (timing.json, nur Zeiten).
Ausgeschrieben steht nur der Titel („99“, „Luftballons“). Erst ein lizenziertes Textblatt
(`lyrics_licensed.json`, siehe README) ersetzt die Platzhalter durch Wörter.

## Runde 1 (Kontaktbogen alle 4 Schläge, ohne Motion Blur)

| Kriterium | Note | Befund |
|---|---|---|
| Hook | 7 | „Horizont 99°“ ist ab Frame 0 da und liest sich als Wetter-App. Die Radarringe sind fast unsichtbar. |
| Lesbarkeit | 7 | Platzhalter und Titelwörter lesen sich auch auf dem Phone Sheet. Im Finale liegen Wörter, Mitteilungen und Melodie-Ballons übereinander. |
| Bewegung | 6 | Aus Standbildern kaum zu beurteilen, die Übergänge noch nicht geprüft. |
| Abwechslung | 7 | Der Chat steht 25 s fast still, nur der Fortschrittsbalken der Sprachnachricht bewegt sich. |
| Styleguide | 6 | Zu viel Rot: Die Ballonwand der Stories und die Mini-Apps im Finale verwässern den einen Akzent. |
| Sync | 7 | Wörter sitzen auf ihren Zeiten. Die Hits sind noch nicht gegen das Raster geprüft. |

Die drei schlimmsten Probleme und ihre Fixes:
1. **Finale überladen.** Die Abdunkelung hinter den Wörtern ist jetzt stärker (0,6). Die Wörter sitzen tiefer (y 740), nur noch 3 Mitteilungen sind sichtbar, die Melodie ist während der Stimme halb transparent, und die Mini-Apps zeigen weniger rote Ballons.
2. **Stories: Die Melodie geht in der Ballonwand unter.** Die Ballons im Hintergrund nutzen ein gedämpftes Nacht-Sprite (`SPR.dim`), nur die Melodie-Ballons sind rot. Die Konturlinie ist stärker.
3. **Chat zu statisch.** Auf die Pings bei Schlag 296 und 304 kommen Ballon-Tapbacks. Die Sprachnachricht lässt jede Klaviernote als Ballon aufsteigen.

Kleinere Fixes: Die Feed-Untertitel liegen über der Icon-Spalte (y 400, max. 1100 px breit). Die Klavier-Ballons auf dem Sperrbildschirm folgen jetzt der Melodie-Logik statt einer Diagonale.

## Runde 2 (Kontaktbogen alle 2 Schläge, mit Motion Blur, Streifen über 7 Übergänge)

| Kriterium | Note | Befund |
|---|---|---|
| Hook | 7 | Wie Runde 1. |
| Lesbarkeit | 8 | Das Finale ist aufgeräumt: Wörter, Mitteilungen und Karten haben eigene Zonen. |
| Bewegung | 7 | Alle Whips zeigen beide Shots, der Kompass-Zoom auf den Ortungspfeil ist ein sauberer Match Cut. Die Aschekarte ist beim Einstieg zu klein: ein graues Rechteck im Dunkeln und unscharf beim Zoom. |
| Abwechslung | 7 | Im Chat ist jetzt mehr los. Die Ballons aus der Sprachnachricht steigen aber als schmale Kette senkrecht durch die Blasen. Zwei von fünf Feed-Videos sind fast schwarz. |
| Styleguide | 8 | Ein Akzent: Die Melodie ist rot, die Menge gedämpft. |
| Sync | 7 | Der Drop bei Schlag 200 trifft, wirkt aber schwach: Erst nach einem Takt steht genug im Bild. |

Die drei schlimmsten Probleme und ihre Fixes:
1. **Aschekarte zu klein und unscharf.** Der Snapshot ist jetzt 3600×2025 px (0,75 px pro Einheit). Der Start-Zoom 0,48 füllt das Bild, der Dive geht nur noch auf ×2.
2. **Sprachnachricht-Ballons als Kette.** Die Ballons streuen jetzt seitlich, driften nach rechts, und Steiggeschwindigkeit und Größe hängen von der Tonhöhe ab.
3. **Feed zu dunkel und Drop zu schwach.** Sternenfeld und Feuerwerk liegen auf Nachtverläufen (Blau-Violett und Pflaume) statt auf Schwarz. Am Drop zoomt das Bild um 7 % ein und federt auf 1 zurück.

## Runde 3 (Kontaktbogen alle 2 Schläge, Streifen Aschekarte und Sprachnachricht, Sync-Check)

| Kriterium | Note | Befund |
|---|---|---|
| Hook | 8 | „Horizont 99°“ steht ab Frame 0, der Header klappt auf den ersten Gesangseinsatz ein. |
| Lesbarkeit | 8 | Platzhalter, Titelwörter und UI-Texte (≥ 24 px) lesen sich auf allen Phone Sheets. |
| Bewegung | 8 | Die Aschekarte füllt das Bild und bleibt beim Dive scharf. Alle Whips und Zooms laufen im Log-Raum oder als Feder. |
| Abwechslung | 8 | Alle 2–4 s passiert etwas Neues: Karten, Zonen, Jets, Swipes, Sticker, Tapbacks, Sprachnachricht-Ballons, App-Wechsel, Mitteilungen. |
| Styleguide | 8 | Ein Akzent (Ballonrot), eine Display- und eine UI-Schrift, Glaskarten. Volle Flashes gibt es nur bei Schlag 200 und 376. |
| Sync | 9 | `sync.py`: 15 von 15 Hits liegen innerhalb von 20 ms am Onset, Median 3,1 ms. Die Wörter folgen den gemessenen Wortzeiten. |

Offen für eine nächste Runde, keine Blocker:
- Die Radarringe im Intro sind kaum zu sehen und könnten auf den Pings stärker sein.
- Der Chat startet mit einer einzigen Blase im leeren Bild. Eine angedeutete ältere Nachricht oben würde das Bild füllen.
- Die Mitteilungen im Finale liegen über den Kartenbeschriftungen. Ein eigenes Band oberhalb der Karten wäre sauberer.
