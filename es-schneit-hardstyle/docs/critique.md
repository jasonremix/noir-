# Critique log – Es schneit (Kinder-Hardstyle) TikTok preview

Format: 9x16 only. No brand.json (the "brand" is the song's world, docs/style_guide.md); "brand"
below scores palette discipline (one accent), the two faces and the style guide. No SFX: the score
carries every accent, so "sync" scores the picture against the music's own onsets.

## Round 1
| hook | read | motion | variety | brand | sync | min |
|  7   |  6   |   6    |    5    |   8   |  5   |  5  |

Worst three (most damaging first):
1. [u 0/2/4, 12, 14, 60] The "SCHNEIT" stamps start 0.1 beat before the sung word, so the frame ON
   the beat shows a 2.4× smeared "CNIT" and the word only lands ~120 ms late -> the hit reads as
   lagging the vocal. FIX: start every stamp ~0.32 beat early (bouncy spring needs ~120 ms to land),
   start scale 1.9 instead of 2.4.
2. [u 44-60] One wide DJ shot for 16 beats (6.4 s); only small note flakes change, and they drift
   up into "KINDER HARDSTYLE REMIX" / "JASON REMIX". FIX: kids jump onto the cloud at u 48, camera
   cuts in closer at u 52 (spring to 1.22×), push from u 56; notes live in y 790-1150, shrink out
   after 2.2 beats.
3. [phone p2, end card] "Original: Rolf Zuckowski – Es schneit" (36 px) is unreadable at phone
   size, "KINDER HARDSTYLE REMIX" (46 px) borderline; the end card draws the title twice so the
   final slam is hidden. FIX: 44 px / 56 px, titleBlock(main:false) on the end card.

Also: u 28 cut frame is blank white (flakes start at 28) -> bloom from 27.45; sled riders too small
(scale 1.55); planet shot leaves 2/3 of the frame empty sky (zoom 1.3); cap edge zig-zag smoothed;
build crystal starts at 110 px instead of 60.

Checks failed: cut opens on a blank (u 28); a gap without a new event 44-48 (title only).
Verdict: ANOTHER ROUND

## Round 2
| hook | read | motion | variety | brand | sync | min |
|  8   |  7   |   7    |    7    |   8   |  8   |  7  |

Worst three (most damaging first):
1. [u 0/2/4, 12/14, 60, strip_tag] The bouncy spring overshoots k≈1.25, so the stamp *scale*
   undershoots to ~0.78 right on the beat: the word looks small and letter-spaced exactly when the
   vocal hits. FIX: scale on SPRING.snappy (no visible overshoot), the bounce moved into a separate
   landing squash (sx/sy = 1 ± 0.16·wobble).
2. [u 43.2-44, strip_launch] A navy rectangle rises over the sled scene and covers the riders:
   ~0.2 s of empty navy right before the hook cut. FIX: camera tilt (world translates down 700 px),
   sled drawn on top and flying up; the hook scene picks the sled up at the same screen position and
   carries it out top-right.
3. [u 35-36, strip_diveflake] The dive ends on ice-blue, then hard cut to the night sled scene: no
   colour carries. FIX: dark (night) core in the centre crystal, the dive ends inside it.

Also: note flakes covered the DJ's head (moved to the left/right of the DJ, bars alternate).
Checks failed: none hard; credit line still small on phone pages.
Verdict: ANOTHER ROUND

## Round 3
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   9   |  9   |  8  |

Evidence: frame 0 is the full night village, "ES" slides in at 0.56 s and "SCHNEIT" lands on the
sung word at 0.8 s; every title word readable on phone_p1/p2 (credit raised to 50 px); stamps land
without undershoot (strip_tag); whip, zoom-out, dives and the launch carry shape or colour across
the cut (strips); a new event at least every 4 beats (1.6 s); one accent (carrot), Lilita One +
Nunito only; sync.py: 20/21 hits within 20 ms, median 5.3 ms (door 2 at −26.7 ms is a minor accent);
mix −14.1 LUFS / −1.2 dBTP.

Remaining (not blocking): the planet section (u 21-27) is calm compared to the rest; the end flash
(u 60) is strong (one of the two allowed structural flashes, the drop is a cut).
Checks failed: none.
Verdict: READY

## Credit fix (after round 3)
The remix is by **ZAEVEN**, not Jason Remix: the hook/end-card line now reads „ZAEVEN REMIX"
(fitSize-guarded, one glyph longer). Re-rendered; layout otherwise unchanged.
