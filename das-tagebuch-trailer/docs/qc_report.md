# DAS TAGEBUCH – Qualitätskontrolle

Geprüft an den finalen Encodes in `renders/` (nicht nur an Einzelbildern aus dem Browser).

## Checkliste aus dem Briefing

| Punkt | Ergebnis | Wie geprüft |
|---|---|---|
| Namen | ✔ „Jason Bürger“, „Laura-Sophie Ranneck“ (mit Bindestrich und Umlaut) in Abspann, Endkarte, Key Art | Alle Texte aus dem Code extrahiert, Ausschnitte in voller Auflösung angesehen |
| Filmtitel | ✔ „DAS TAGEBUCH“, Gold-Didone, ein- (16:9) bzw. zweizeilig (9:16) | Standbilder 16:9 und 9:16 |
| Veröffentlichungstext | ✔ „AB DEZEMBER 2029“ / „NUR IM KINO“ (Endkarte), „AB DEZEMBER 2029 IM KINO“ (Thumbnail) | Standbilder |
| Rechtschreibung | ✔ alle Texttafeln, Tagebuchseiten, Handy-Texte, Billing-Block, Flüstersatz | Liste aller Strings aus `scenes/*.js` gegengelesen |
| Audio-Synchronität | ✔ Impact-Blitz 67.458 s ↔ Ton 67.450 s; erster Braam 49.000 ↔ 49.000; Blackout 42.667 ↔ 42.656; Endkarte 86.300 ↔ 86.300 (alle innerhalb eines Frames) | Helligkeit pro Frame und Ton-Einsatz aus der fertigen MP4 gemessen |
| Übergänge | ✔ jeder Schnitt zeigt im ersten Frame das neue Bild, ein einziger Vollbild-Blitz (Impact) | Kontaktbögen alle 1,5 s, Strips an den Schnitten |
| Schwarze oder beschädigte Frames | ✔ keine Decodierfehler; Schwarzphasen nur dort, wo geplant (Texttafeln, Stille 63.4–64.6, Abspann) | `ffmpeg -v error`, `blackdetect`, `silencedetect` |
| Konsistenz | ✔ eine Display-Schrift, eine Credit-Schrift, Palette nach Style Guide, Korn und Letterbox durchgehend | Kontaktbögen |
| Verständlichkeit | ✔ Texte bleiben je 2,5–4 s stehen; Handschrift und Handy-Texte auf Phone-Größe lesbar | Phone-Kontaktbögen (halbe Größe) |
| Rechte | ✔ Score und Effekte selbst synthetisiert, Schriften OFL, keine Fremdbilder; ⚠ Flüsterstimme ist TEMP (siehe `licenses.md`) | `docs/licenses.md` |
| Vollständigkeit | ✔ alle 7 Szenen mit allen Texten; ⚠ fehlende Assets (Fotos, Footage, Logo, echte Stimme) sind gekennzeichnet | `docs/asset_inventory.md` |

## Ton
- Gemessen an den fertigen MP4-Dateien (AAC 320 kbit/s, `ffmpeg ebur128`): Trailer **−14.1 LUFS / −1.3 dBTP**,
  Teaser 30 s und Cut 15 s **−14.0 LUFS / −1.6 dBTP**. Lautheitsumfang des Trailers 17.5 LU (kinoartig dynamisch).
- AAC überschwang am Impact (67.45 s, harter Einsatz aus der Stille) zunächst auf +0.1 dBTP. Seitdem kodiert `score.py`
  jeden Mix testweise nach AAC, misst die Überschwinger und senkt den Pegel nur dort lokal ab (`codec_safe()`).
- Harte Stopps: 32.9 s (Musik und Hall brechen ab, nur Raumton bleibt) und 63.4–64.6 s (digitale Stille, auch in der fertigen MP4 gemessen).
- Jeder Eintrag der `HITS`-Liste in `film.js` hat einen Klang innerhalb von 40 ms (`audio/score_report.json` → `hits_missing: []`).

## Kritikrunden (Kontaktbögen, Standbilder, Encodes)

**Runde 1 (16:9-Standbilder aller Szenen):** Stadt wirkte wie ein Spiel → dunklere Fassaden, Kräne, Turmspitze,
Unschärfe im Vordergrund, Flussspiegelung. Silhouetten wirkten wie Clipart → Kopfproportionen, weicher Haarrand,
gerichtetes Streiflicht. Holzmaserung „Zebra“ → feine Spätholzlinien. Leuchtröhre auf dem Boden (Indexfehler) behoben.

**Runde 2 (Detailbilder):** Bildrand zeigte Reste der vorigen Szene → jede Kamera wird auf die Plate begrenzt, jedes Frame
beginnt schwarz. Handy-Texte zu klein → größere Schrift, Banner bricht um. Handschatten wirkte wie ein Fleck → reduziert.
Goldener Lichtstreif zu dominant → reduziert.

**Runde 3 (9:16, Cutdowns, Key Art):** Handschrift lief rechts aus dem Bild → bricht im Hochformat um. Thumbnail: Titel
wurde von der Tür verdeckt → Tür kürzer, dunkles Band unter dem Titel. 9:16-Key-Art: Handschrift links abgeschnitten → neu gesetzt.

**Runde 4 (Ton):** Lautheitskurve zu flach, Hall lief nach den harten Stopps weiter, Flüstern zu laut → Hall wird an jedem
Stopp mit abgeschnitten, Strophen leiser, Flüstern −9 dB, Soft-Clipper vor dem Limiter (Gain Reduction im Höhepunkt von 9,5 auf 2,7 dB).
Flüster-Wörter: automatische Wortgrenzen lagen falsch → Wörter einzeln erzeugt, Texteinblendung liest die echten Einsätze.
Stems wurden beim Schreiben bei 1.0 abgeschnitten → gemeinsame Headroom-Verstärkung (−7.7 dB), Summe bleibt der Premix.

**Runde 5 (fertige Encodes):** True Peak nach AAC über −1 dBTP → codec-sicherer Pegelschutz (siehe oben).
Frame-Paare an jedem Schnitt aus der MP4 gezogen: jeder erste Frame zeigt das neue Bild. Schnittzeiten, die zwischen zwei Frames
liegen (z. B. 0,3-s-Schnitte bei 24 fps), wechseln auf dem nächsten Frame; der Ton läuft dann höchstens 41 ms voraus (unter der Wahrnehmungsschwelle).

### Bewertung nach Runde 4 (1–10)
| Kriterium | Note | Anmerkung |
|---|---|---|
| Hook (erste 5 s) | 8 | schwarze Tafel + Wind + tiefer Klavierton, dann die Stadt |
| Lesbarkeit auf Phone-Größe | 8 | Billing-Block ist klein, wie im Kino üblich |
| Bewegung | 8 | langsame Pushes, Handheld, Höhepunkt auf dem Beat |
| Abwechslung | 8 | etwa alle 2–3 s ein neues Bild |
| Markentreue (Briefing) | 9 | alle Texte, Farben, Typografie wie gefordert |
| Ton-Sync | 9 | innerhalb eines Frames |
| Realismus der Bilder | 6 | prozedurale Visualisierung, kein Filmmaterial – größter Hebel: echte Fotos/Footage |

## Bekannte Grenzen
- Die Bilder sind stilisierte Visualisierungen; sie ersetzen kein gedrehtes Material und sind nicht als Filmszenen ausgegeben.
- Die Flüsterstimme ist synthetisch (TEMP) und muss vor Veröffentlichung durch eine echte Aufnahme ersetzt werden.
- Das Summer-Records-Logo ist ein typografischer Platzhalter.
