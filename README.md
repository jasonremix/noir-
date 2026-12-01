# noir-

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

## ZAEVEN – 2027 Tour · Rebrand-Teaser

60-Sekunden-Teaser (9:16) zur Umbenennung: **Aus Jason Remix wird ZAEVEN.** 2027 kommt die erste Tournee,
die ZAEVEN 2027 TOUR. Tickets sind ab Februar vorbestellbar.

Ordner `zaeven-tour-teaser/`:
- `assets/logo/logo.json`: das Logo als Vektor, aus dem PNG nachgezeichnet (`tools/trace_logo.py`, IoU 0,994).
- `audio/score.py`: der Score, komplett im Code komponiert (Hard-Techno, 144 BPM, f-Moll, 36 Takte = 60,0 s),
  dazu `beats.json` als gemessenes Raster.
- `film.js`: der Film. Jedes Frame ist eine reine Funktion der Zeit. Städte stehen in `CITIES`, Daten können
  dort später ergänzt werden.
- `docs/`: Style Guide, Shotlist, Critique-Log (3 Runden).

Rendern (aus dem Repo-Root, mit dem motion-reel-Skill):
`render.mjs --film zaeven-tour-teaser --format 9x16 --video-only`, danach `sfx.mjs` und `mix.mjs` →
`out/zaeven-tour-teaser/final.mp4` (−14 LUFS). Das fertige MP4 liegt nicht im Repo.
