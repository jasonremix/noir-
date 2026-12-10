# Style guide — Violetta 2 · OLE431 × JASON REMIX (ZAEVEN)

No outside reference: the brief is the reference (MINIMALISTIC · ELEGANT · CINEMATIC · PREMIUM).
Everything below is written for this song; nothing is copied from an existing video.

## Idea: "Licht in Violett"
One night world in deep violet, lit only by thin white-lavender light. The song's own images become
the motifs, and every motif returns, so the film has one identity:

| Motif | From the lyric | Where |
|---|---|---|
| **Horizon line** — one hairline of light across the dark | the opening, "Violetta" | Hook A, bends into the planet |
| **Orbit** — a dark planet with a lavender rim, a light ring around it | "fahr’ einmal um die Welt" | instrumental, final refrain, outro, end card |
| **Light trails** — headlight streaks passing in the night | "Maserati", "Fernlicht" | Hook B, verse 2, around the orbit |
| **Smoke** — slow violet haze | "rauch’", "Piatella", "Joints" | verse 1 |
| **Corridor** — vertical light slats receding | "Bunker", "Keller" | verse 3, bridge (doors close) |
| **Two lights** — two small points circling each other | "nur du und ich" | bridge, end card (the ×) |

## Colour (Rec.709, 8-bit; grain dithers the dark gradients against banding)
| Token | Hex | Role |
|---|---|---|
| void | `#06030B` | ground, end card |
| deep | `#12071F` | haze floor |
| aubergine | `#22093A` | planet body, smoke shadows |
| violet | `#4A1A7E` | deep violet gradients |
| lila | `#7B3FC0` | elegant purple, atmosphere |
| lavender | `#B9A0F2` | THE accent: sung hero words, rim light |
| lilac | `#DCCCFF` | glows |
| white | `#F8F5FF` | lyrics, light cores |
No other hues. White light is the highlight; lavender is the single accent.

## Type
- **UI / lyrics: Manrope** (variable 200–800). Lyrics 600, white, sentence case exactly as written.
  Main line 92–104 px at 1080p (>= 80 px rule), max two rows, never reflowed while it plays.
- **Display: Cormorant Garamond Italic 500/600** — only for the hero word *Violetta* (1.6–2.4× the
  line size, lavender with a white core) and the artist names on the end card (roman caps).
- "Maserati" is set in Manrope 300 with wide tracking (a badge, not a shout).
- Line-final full stops are not shown; commas, apostrophes (’) and hyphens are kept as written.
- Every word enters on its own sung time (lyrics.json, aligned to the vocal), ~2 frames early (the eye
  leads the ear). One entrance style per section, so the type never repeats a trick:
  focus-rise (Hook A) · light-sweep reveal (Hook B) · spring stack (verse 1) · depth punch (verse 2) ·
  slit reveal (verse 3) · stamp (Bunker) · drift (bridge) · halo bloom (final) · echo (echo line).

## Motion
- 24 fps, 180° shutter (sub-frame motion blur), so movement reads as film, not as UI.
- Camera moves are slow log-space dollies and gentle tilts; speed comes only from light (trails),
  never from shaking the frame. One impact shake is allowed: the Bunker stamps.
- Exits have direction (drift up and defocus, or carried out by the camera); nothing just fades in place.
- Audio-reactive light only where it reads as the music: kick envelope on horizon / rim glow (<= 25 %).
- Full-frame flashes: exactly one, the hit into the final refrain (1:41). Cuts land on downbeats.

## Composition
Wide negative space; the type sits on thirds or centred on the horizon axis, never in corners.
No logos, watermarks or names during the song. The end card is the only place the artists appear.

## End card (verbatim from the brief)
```
OLE431
×
JASON REMIX
(ZAEVEN)

OFFICIAL LYRIC MUSIC VIDEO
```
Both names the same size, centred on one axis (symmetric), white Cormorant caps with a violet glow,
on void. Slow fade-in, hold through the song's last hit, fade to black on the track's final frame.
The video stays exactly as long as the audio (146.52 s), so the card plays over the instrumental
outro's last bars and the silent tail, after the last sung word (≈ 2:01).
