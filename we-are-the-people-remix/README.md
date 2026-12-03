# We Are The People (ZAEVEN Remix): Uptempo, 210 BPM

Inoffizieller Festival-Remix (Bootleg) von „We Are The People“ (Empire of the Sun, 2008, groß 2010).
Uptempo mit 210 BPM. Der Gesang läuft in Half-Time (105 BPM) in Originaltonhöhe und ist nur um
14,6 % verlangsamt. Jeder Satz bleibt so über den Kicks verständlich.

Die Audiodateien liegen nur lokal in `exports/` (per `.gitignore` aus dem öffentlichen Repo
herausgehalten, siehe „Rechte“):

| Datei | Inhalt |
|---|---|
| `We_Are_The_People_ZAEVEN_Remix.mp3` | voller Track, 4:17, 320 kbps, ID3-Tags, −7,2 LUFS, −0,5 dBTP |
| `We_Are_The_People_ZAEVEN_Remix_TikTok_Preview_60s.mp3` | 60 s ab „We are the people“ (0:54–1:54) |
| `We_Are_The_People_ZAEVEN_Remix_TikTok_Preview_60s.mp4` | dasselbe als 9:16-Video (1080×1920) mit Titel, Lyrics-Untertiteln und Spektrum |

## Aufbau

| Zeit | Takte (210 BPM) | Teil | Kick |
|---|---|---|---|
| 0:00 | 0–16 | Intro: Original-Synths von 2008 (half-time), Filter öffnet sich, Riser | xtra-raw zaag (gefiltert), horns-Akzent |
| 0:18 | 16–48 | Verse 1 | xtra-raw zaag |
| 0:55 | 48–64 | Breakdown 1: Titelzeile, Supersaw-Anthem-Lead, Snare-Roll | – |
| 1:13 | 64–96 | Drop 1: Chorus über Kicks, Hoover- und Supersaw-Lead aus der Gesangsmelodie, am Ende Antwort des Drop-Loops | hard uptempo (217-BPM-Loop), uptempo drop loop |
| 1:50 | 96–128 | Verse 2 | distorted feedback, dann hard uptempo |
| 2:26 | 128–160 | Breakdown 2: Falsett-Hook, euphorischer 2010-Supersaw, Reverse Bass im Build | xtra-raw (gefiltert) |
| 3:03 | 160–192 | Final Drop | hard uptempo, horns-Akzente, piercing peep |
| 3:39 | 192–208 | 2010 Throwback: Bridge über Kick und Reverse Bass im Offbeat (Hardstyle-Pattern von 2010) | hard uptempo, halber Schlag |
| 3:58 | 208–224 | Outro: Chorus, Filter schließt | hard uptempo |

Alle sechs mitgelieferten Kick-Samples sind verwendet und auf die Tonart gestimmt:
Grundton E1 = 41,2 Hz, feedback und horns auf die Quinte B1. Pfeif- und Peep-Anteile im
Sprachband sind herausgenotcht.

## Was gemessen wurde (Details in `docs/ANALYSE.md`)

- Original: **122,98 BPM**, Takt 0 bei 0,126 s, **e-Moll**. Akkorde je Takt aus Bass- und Harmonie-Chroma
  (Chorus A: Em–Bm–C–A–B; Hook: C–Em–D–Bm).
- Stems mit Demucs (`htdemucs`) getrennt. Time-Stretch mit Rubberband (Formanten erhalten);
  dessen Latenz von 11,6 ms ist kompensiert.
- Die Lead-Melodien sind mit pYIN aus dem Gesangs-Stem transkribiert und auf e-Moll quantisiert.
- Verständlichkeit wurde mit Spracherkennung (Whisper) auf dem fertigen Mix gegen das Original geprüft.
  Strophen, Chorus und Bridge werden ähnlich gut erkannt wie im Original.

![Mix-Übersicht](docs/mix_overview.png)

## Neu bauen

```bash
python -m venv venv && . venv/bin/activate
pip install numpy scipy soundfile librosa numba demucs torch pillow
python -m demucs -n htdemucs -o stems song.wav                 # ~12 min auf 4 CPU-Kernen
cd src
python melody.py ../stems/htdemucs/song                         # -> melodies.json (lokal)
python build.py ../stems/htdemucs/song <kick-samples> <work> <out>   # Mix + Master -> <out>/master.wav
python export.py <out> "ZAEVEN"                                  # MP3s + TikTok-MP4
```

`config.py` enthält alles, was gemessen oder entschieden wurde: Tempo, Tonart, Akkorde, Kick-Stimmung,
Vocal-Schnittpunkte, Bus-Pegel und Lautheitsziel. `arrangement.py` ist der Ablauf Takt für Takt.
Die Untertitel für das Video stehen in `src/captions.json`. Die Datei liegt nur lokal, weil der Songtext
nicht ins öffentliche Repo gehört.

## Rechte

Song, Gesang und Text gehören Empire of the Sun bzw. ihrem Label und Verlag. Das hier ist ein Bootleg.
In DJ-Sets auf Festivals ist das üblich (die Aufführung läuft über die Veranstalter-Lizenz, z. B. GEMA).
Für einen Release auf Spotify, Beatport usw. braucht es eine Remix-Freigabe. Auf TikTok kann ein Bootleg
per Content-ID stummgeschaltet oder dem Original zugeordnet werden. Deshalb bleiben die Audiodateien,
die Stems, der Text und die Melodie-Transkription aus diesem öffentlichen Repo heraus.
Die Kick-Samples stammen aus Sample-Packs; ihre Lizenz erlaubt die Nutzung im Track,
meist aber nicht die Weitergabe der Rohdateien.
