# Critique log

## Round 1
| hook | read | motion | variety | brand | sync | min |
|  5   |  5   |   6    |    8    |   7   |  7   |  5  |

sync.py: 15/24 hits within 20 ms, median 6.7 ms. Misses: the silent captions (b2, b4, b9, b14, b23, by design),
b8 (cut to the sign has no transient), b12.5 (head tilt is silent), b25 (bell buried). Mix -14.0 LUFS / -1.3 dBTP.

Worst three (most damaging first):
1. [b0-6] Noah is 220 px of 1920 and the caption is a thin 74 px italic: the first 2 s are a dark corridor
   on a phone -> start tighter (zoom 1.6 -> 2.05), add Ethan's shoulder over-the-shoulder in the foreground,
   captions 92 px italic 600, the third line ends on the first knock (b6) instead of over the floor glow.
2. [all figures, b12-16] the inner rim stroke draws the arm/torso construction and a collar at the neck;
   the mirror glass reads as TV static; moon window + floor patch read as grey boxes -> outer halo
   (shadowBlur) instead of the inner stroke, darker glass, smudges 0.06, moon light as soft gradients.
3. [b8, b12.5, b25] no transient on the cut to the sign, silent head tilt, buried bell -> thud sfx on b8,
   a floorboard creak at b12.5 and a phone buzz at b18 in score.py, bell +6 dB with a brighter strike.

Checks failed: readability on phone pages (captions, "Die andere Seite").
Verdict: ANOTHER ROUND

## Round 2
| hook | read | motion | variety | brand | sync | min |
|  7   |  7   |   6    |    8    |   8   |  8   |  6  |

sync.py: 17/24 within 20 ms, median 5.3 ms; the misses are the silent captions (by design) and the creak
(+32 ms, slow attack). Mix -14.1 LUFS / -1.3 dBTP.
Fixed since round 1: tighter hook with Ethan's shoulder, 92 px captions, halo silhouettes, darker glass.

Worst three:
1. [b12.5-14] The lag, the film's signature, can't be seen: rotating an ellipse head barely changes the
   outline, and 8 frames on a small move is invisible -> mirror lag 0.5 beat, head tilt 0.42 rad with the
   profile edge (turn), the reflection snaps after Ethan has already stopped; its move is silent.
2. [b8-12] The headlight cones are hard grey wedges ("W" at the bottom on the phone page) -> three
   feathered passes per cone, origin 500 px below the frame, lower alpha.
3. [b17, b4, b20.5] The watch strap is a slab across the frame; "Nein. Der andere / Ethan." breaks after
   "andere"; the silence line is small (96 px) -> watch on the kitchen table with curved straps under a
   blurred wall clock; manual line breaks ('|'); silence line 112 px.

Checks failed: none hard (shot 4 does not yet deliver the promised lag).
Verdict: ANOTHER ROUND

## Round 3
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   8   |  8   |  8  |

sync.py: 18/25 within 20 ms, median 5.3 ms. Misses: the silent captions (b2, b4, b9, b14, b23) and the
reflection's move (b12.9), both silent on purpose; creak a hair late (slow attack). Mix -14.1 LUFS / -1.3 dBTP.
Fixed since round 2: the lag is now a raised hand (the reflection's arm still hangs while Ethan's is up,
strip 8.15-9.15 s); feathered headlights; the watch lies on the kitchen table; one-line hook captions;
all figure subpaths wind the same way (the neck "collar" and shoulder holes were winding cancellation).

Remaining (minor, fixed before the final render):
1. [b14-16] the mirror lines wrap to two lines and the first sits on the mirror frame -> 80 px, one line.
2. [b8] the cut lands with the sign still in shadow on its left -> beam starts closer (sign half-lit on b8).
3. [b22] the slam's first frames run past the left edge (scale 1.09) -> acceptable: 3 frames, motion-blurred.

Checks: no banned defaults; longest gap b25-b27 (1.33 s); structural blacks only at b20 (silence) and none
at the title (it cuts on a black frame that already holds grain + fog); one accent; end card holds 5.3 s.
Verdict: READY
