# JASON REMIX – DIE GESCHICHTE HINTER DER MUSIK
### *Bevor ZAEVEN kam* · Nocturne Pictures · Dokumentarfilm, Ziel 38–40 min, 4K, 24 fps, Deutsch

**Stand 10.12.2026: Vorproduktion, Phase 1 abgeschlossen.** Das gelieferte Material ist gesichtet,
transkribiert, geprüft, geschnitten und den Kapiteln zugeordnet. Es reicht für **4:08 min** O-Ton.
Für den Film werden etwa **17:30 min** gebraucht. Darum gibt es, wie im Auftrag für diesen Fall
vorgesehen, zuerst einen Fehlbericht und noch keinen Filmexport.

## Dokumente (in dieser Reihenfolge lesen)

| | Datei | Inhalt |
|---|---|---|
| 00 | [`docs/00_bestandsaufnahme.md`](docs/00_bestandsaufnahme.md) | Was da ist, was im Repo schon existiert, was fehlt |
| 01 | [`docs/01_audioarchiv.md`](docs/01_audioarchiv.md) | Alle Aufnahmen: Metadaten, Qualität, wortgetreue Transkripte, Selects, unsichere Stellen, Wiederholungen, Abgleich mit dem Auftrag |
| 02 | [`docs/02_schnittstruktur.md`](docs/02_schnittstruktur.md) | Papierschnitt 00:00–40:00, jede Sequenz mit O-Ton/Bild/Status, Szene „Endlich will mich jemand hören“ |
| 03 | [`docs/03_voiceover_konzept.md`](docs/03_voiceover_konzept.md) | Künstler und Erzähler, Casting, Textregeln, Erzählertexte mit Quellen |
| 04 | [`docs/04_fehlbericht.md`](docs/04_fehlbericht.md) | Laufzeitrechnung, fehlende Interviews und Archivmaterial, Prüfung der Wrapped-Zahlen, Rechte, Interview-Empfehlung |
| 05 | [`docs/05_offene_fragen.md`](docs/05_offene_fragen.md) | Fakten- und Entscheidungsfragen (F-01–F-20) und Interviewleitfaden (I-01–I-11) |

## Dateien

```
transkripte/
  A_Anfaenge_2.txt, B_Neue_Aufnahme.txt, C_Veroeffentlichung.txt   wortgetreu, geprüft
  selects.json            alle Selects: Schnittbereiche, Länge, Pegel, Text, Gegenprobe
  selects_srt/*.srt       Untertitel je Select
  whisper_roh/*.json      ungeprüfte Maschinentranskription (Wortzeiten, Wahrscheinlichkeiten)
scripts/
  transcribe.py           Transkription (faster-whisper large-v3)
  snippets.py             unsichere Stellen isoliert mit mehreren Modellen neu hören
  score_candidates.py     alternative Lesarten per erzwungener Ausrichtung bewerten
  build_selects.py        Selects schneiden: Pausen kürzen, Versprecher entfernen, −23 LUFS, WAV 48k/24
  transcribe_selects.py   Gegenprobe gegen angeschnittene Wörter und Untertitel aus dem geschnittenen Audio
  make_transcripts.py     wortgetreue Transkripte mit Zeitmarken und Pausen
audio/                    NICHT im Repo (siehe unten)
  original/               die drei Sprachmemos
  selects/                19 Selects + 3 bereinigte Komplettfassungen (WAV)
```

## Was (noch) nicht im Repository liegt

Das Repository ist öffentlich. Deshalb liegen hier vorerst **nur die Skripte**:
- `audio/` (Sprachaufnahmen, Selects) bleibt grundsätzlich draußen, wie beim Heldenzeit-Projekt der volle Master.
- `docs/`, `transkripte/` und `scripts/score_candidates.py` enthalten persönliche Aussagen aus den
  Sprachmemos. Sie bleiben lokal (`.gitignore`), bis der Künstler entschieden hat, ob sie in dieses
  öffentliche Repo dürfen. Der Künstler hat sie als Zip-Pakete erhalten.

Die Selects lassen sich aus den drei Original-Sprachmemos jederzeit identisch neu erzeugen
(dafür werden auch `transkripte/whisper_roh/` und `transkripte/selects.json` aus dem Zip-Paket gebraucht):

```bash
pip install faster-whisper numpy      # ffmpeg muss installiert sein
# Originale nach audio/original/ legen: A_Anfaenge_2.m4a, B_Neue_Aufnahme.m4a, C_Veroeffentlichung.m4a
python3 scripts/build_selects.py      # -> audio/selects/*.wav, transkripte/selects.json
python3 scripts/transcribe_selects.py # -> Gegenprobe + transkripte/selects_srt/*.srt
```

## Arbeitsregeln dieser Produktion

- Die Stimme des Künstlers hat Vorrang. Der Erzähler spricht nie in Ich-Form, und es gibt keine
  KI-Kopie der Künstlerstimme.
- Nichts wird erfunden: keine Ereignisse, Zitate, Zahlen, Presseberichte oder Archivbilder.
  Gestaltete Bilder sind als solche erkennbar.
- O-Töne werden nur gekürzt (Pausen, Versprecher), nie umgestellt oder umformuliert.
- Laufzeit nur aus echtem Material, ohne Wiederholungen und ohne Füllsequenzen.
- Historischer Name: **Jason Remix**. Aktueller Name: **ZAEVEN**. Bücher behalten Originalcover und
  Autorennamen.
