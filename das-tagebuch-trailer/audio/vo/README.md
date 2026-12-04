# Flüsterstimme

`whisper_words.json` enthält die Einsätze der sieben Wörter von „Was, wenn wir niemals hätten suchen sollen?“.
`scenes/s5.js` blendet jedes Wort genau dann ein, wenn es geflüstert wird.

Der aktuelle Ton ist ein **TEMP-Flüstern** (Piper TTS, umgerechnet in ein stimmloses Flüstern, siehe `../../docs/licenses.md`).
Für die Veröffentlichung eine echte Aufnahme als `whisper.wav` hier ablegen (mono oder stereo, 48 kHz, nur der Satz,
etwa 2,2 s) und `python3 audio/score.py` laufen lassen. Die Wort-Einsätze werden dann aus der Aufnahme geschätzt; bitte im Render prüfen.
