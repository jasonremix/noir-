# Critique log – Es schneit (ZAEVEN Remix), full music video, YouTube 16:9

Format 16x9 only (YouTube). 165.8 s, 415 beats; contact sheets every 2 beats (6 pages). The first
60 beats re-use the TikTok preview's scenes, re-composed for the wide frame; everything else is new.
No SFX: the score carries every accent; "sync" scores the picture against the music's own onsets.

## Round 1
| hook | read | motion | variety | brand | sync | min |
|  7   |  7   |   6    |    6    |   8   |  –   |  6  |

Worst three (most damaging first):
1. [u 12-16, 44-60, 108-172, end card] The DJ stage sits so low that the ice-block desk is cut by
   the bottom edge; the hero character reads as cropped by mistake in every party shot. FIX: base
   990→860 (drop), 900→810 (hook), 930→840 (party), end card 960→880; clouds and kids follow.
2. [u 60-76, 124-140] The snowball fight is one static wide shot for 16 beats with 26 px balls,
   the conga is tiny figures on the bottom quarter of the frame: two dead stretches. FIX: camera
   springs wide → left fort → right fort → wide (u 60/63.6/67.6/71.6), balls 36 px, kids 70 px;
   conga figures 80-88 px, rink larger, slow dolly.
3. [u 250-266] Bridge: "aus Laut wird leis" and "die Welt wird zugedeckt" are invisible at this
   scale (windows 40 px, blanket below the houses), so 16 beats look like a still. FIX: story camera
   (push through the fog, 1.85× onto the windows going dark, wide for the blanket + sunrise),
   blanket rises to y 800, falling flake 90 px before it lands on the nose.

Also: u 76 cut frame fully white (splat wipe now opens on the beat), snow globe camera goes into
the little village for "kommt alle aus dem Haus" and back out for the stamps; day sky was grey-
lilac (brighter mix of dusk/ice/snow); end card + intro credit type enlarged for 1920 px; sled 1.55×.

Checks failed: cropped hero (1), blank on a cut (u 76), dead stretches > 4 s (2).
Verdict: ANOTHER ROUND

## Round 2
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   7    |    8    |   9   |  8   |  7  |

Worst three (most damaging first):
1. [u 281-288, strip_nose] The big flake used an outCubic fall, so it had nearly landed while the
   camera was still tilted up at the empty sky: the "Guck mal da oben!" shot shows nothing. FIX:
   inOutSine fall, the flake is high in frame during the tilt and lands on the carrot at u 288.2.
2. [u 250-257] The window close-up pushed onto the snowman, who stands in front of the houses, so
   the lights going out were hidden. FIX: focus on the left houses (1.85× at x 420).
3. [u 75-76, strip_splat] The incoming snowball is small until the last frames; acceptable now that
   the wipe opens on the beat (half the globe visible on u 76), kept.

Checks failed: none hard.
Verdict: ANOTHER ROUND

## Round 3
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   9   |  8   |  8  |

Evidence: frame 0 is the night sky, the camera sinks onto the village with the music-box notes as
sparkling flakes and the "ZAEVEN REMIX" credit by 1.5 s; "SCHNEIT" lands on every sung word
(tag, refrains, break arc, tag 2, chops); a new event at least every 4 beats in every section
(contact p1-p6); the DJ and desk sit fully in frame; every cut opens on its new image (strips);
title/credits readable on the phone pages; one accent (carrot: nose, scarf, beanies, sun);
sync.py: 36/42 within 20 ms, median 2.7 ms — the six outside are the soft sung "sch" in the
beatless break/bridge where the stamps follow the vocal, not a drum; mix −14.0 LUFS.

Remaining (not blocking): refrains 1/3/final re-use one scene sequence (varied by the friend,
navy flakes, daylight); the conga and the snowball fight are the simplest animations.
Checks failed: none.
Verdict: READY
