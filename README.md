# noir-

## The Other Side – Die andere Seite · Film-Storyboard

Konzept für einen psychologischen Horrorfilm (ca. 138 min, Schauplatz Ziesar, Brandenburg) in 33 Szenen.

| Datei | Inhalt |
|---|---|
| `the-other-side/docs/storyboard.md` | Das Storyboard selbst, unverändert. Quelle für alles andere |
| `the-other-side/docs/dramaturgie.md` | Dramaturgische Durchsicht: fünf Baustellen, Regeln des Wesens, Setup und Payoff, Prüfung gegen die eigenen Vorgaben, Vorschlag für Stammbaum und Figuren, Timing v2 |
| `the-other-side/index.html` | Visuelles Storyboard: Zeitstrahl mit Akten, Szenen und Motiven (v1 und Vorschlag v2 umschaltbar), zu jeder Szene ein schematisches Schlüsselbild mit Einstellung, Kamera, Licht und Ton |
| `the-other-side/docs/storyboard-fassung-2.md` | Fassung 2: die Vorschläge der Durchsicht umgesetzt, mit Änderungsliste und offenen Entscheidungen am Ende |
| `the-other-side/fassung-2.html` | Visuelles Storyboard von Fassung 2, Zeitstrahl umschaltbar zwischen der Lage in Fassung 1 und Fassung 2 |

Nach Änderungen an einer der beiden Fassungen oder an `the-other-side/board/keyframes.json` neu bauen:
`python3 the-other-side/board/build.py`. Das Skript prüft dabei, dass die Zeiten lückenlos sind und jede Szene ein
Schlüsselbild hat.

### TikTok-Teaser (20 s, 9:16)

`exports/TheOtherSide_Teaser_TikTok_9x16.mp4` (1080 × 1920, 60 fps, −14 LUFS) und das Cover
`exports/TheOtherSide_Teaser_Cover_9x16.png`. Der Film ist Code (`the-other-side-teaser/film.js`), gebaut mit dem
motion-reel-Workflow: eigene Klangspur in `audio/score.py` (90 BPM, Raster in `beats.json`), Shotlist,
Stilleitfaden und drei Kritik-Runden in `the-other-side-teaser/docs/`. Keine Stimme, Dialog als Untertitel,
Endkarte „Bald.“, kein Credit.

## Heldenzeit (Jason Remix) – Uptempo · Release-Teaser

15-Sekunden-Motion-Graphic zur Ankündigung von „Heldenzeit (Jason Remix) – Uptempo“ von WELLLO × Jason Remix
(Release 27.11.2026, https://distrokid.com/hyperfollow/welllo/heldenzeit-jason-remix-remix-uptempo-version/).

Fertige Videos liegen in `exports/`:

| Version | 9:16 (Reels, TikTok, Shorts) | 1:1 (Feed) | 16:9 (YouTube) |
|---|---|---|---|
| A · Pre-Save (bis 26.11.) | `Heldenzeit_PreSave_9x16.mp4` | `Heldenzeit_PreSave_1x1.mp4` | `Heldenzeit_PreSave_16x9.mp4` |
| B · Jetzt überall (ab 27.11.) | `Heldenzeit_OutNow_9x16.mp4` | `Heldenzeit_OutNow_1x1.mp4` | `Heldenzeit_OutNow_16x9.mp4` |

Der Film ist Code (`heldenzeit-teaser/film.js`, jedes Frame ist eine reine Funktion der Zeit) und wurde mit dem
motion-reel-Workflow gebaut: Cover in Tiefenebenen zerlegt (`assets/layers/`), Beat-Raster aus dem Song gemessen
(180 BPM, `beats.json`), Shotlist und Critique-Log in `heldenzeit-teaser/docs/`.
`heldenzeit-teaser-outnow/` ist derselbe Film mit der Endkarte „Jetzt überall“ (`film.json` → `"version": "outnow"`).
