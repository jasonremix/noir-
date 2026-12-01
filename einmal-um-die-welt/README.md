# Einmal um die Welt (Hardstyle Remix) – TikTok-Preview im Kreide-Look

60 s · 9:16 · 160 BPM. Kreidetafel mit Handlettering: Globus, Karaoke-Hook, Handschrift-Strophe, Wort-Stempel im zweiten Drop,
Weltreise im Lead-Drop (Paris, London, New York, L.A., Dubai, Kairo), Endkarte.

Der Film ist Code: `film.js` (Szenen), `chalk.js` (Tafel, Kreidestriche, Kreidestaub, Schrift), `drawings.js` (Globus, Flugzeug,
Wahrzeichen …). Jedes Frame ist eine reine Funktion der Zeit (motion-reel-Workflow, `lib/motion.js`).
Schriften: Anton + Caveat (SIL OFL, Lizenzen in `fonts/`), `assets/anton_glyphs.json` sind die Anton-Umrisse für das Nachzeichnen.

Nicht im Repo (öffentlich): `audio/` (die Remix-Preview mit Cros Gesang) und der Songtext (`lyrics.json`, `docs/lyrics.txt`).
Zum Neu-Rendern: `audio/music.wav` + `audio/stems/vocals.wav` aus der Remix-Preview ablegen, `docs/lyrics.txt` schreiben und
`align.py` laufen lassen (motion-reel), dann `render.mjs --film einmal-um-die-welt --format 9x16`.
