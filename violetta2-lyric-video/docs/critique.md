# Critique log · Violetta 2 · OLE431 × JASON REMIX (ZAEVEN)

Format: 16:9 only (YouTube). Audio is the untouched original, so "sync" scores lyric-to-vocal timing and
picture accents against the song's own onsets (no SFX are added, by brief). Lyric timing: median word
start vs vocal-stem onsets −3 ms, 85 % within 60 ms (align.py + lyrics_fix.py for the "Bunker" chant).

## Round 1
| hook | read | motion | variety | brand | sync | min |
|  6   |  7   |   7    |    6    |   8   |  8   |  6  |

Evidence: 0–16 s the horizon barely changes (hook 6); lines collide in Hook B (25–27 s, both upper
right), the verse stack (47–60 s), the punch lines (61–75 s), the slit lines (76–90 s) and Bunker →
"Egal" (91.9 s) (read 7); final refrain + drop 101–123 s hold one composition for 20 s (variety 6).

Worst three (most damaging first):
1. [101–123 s] Final section static: one framing for 20 s while the song peaks. FIX: hard cut on the
   112.18 s downbeat to a medium orbit shot (CAM/RING keys, sun upper-left), light runners on the limb
   in the final refrain, the drop push reduced to 6 %.
2. [25–92 s] Line overlaps in four styles. FIX: sweep strictly alternating lower-left / upper-right;
   stack push starts 0.28 s before the next line (spring 300/30); punch and slit alternate heights
   (0.31/0.47 H, 0.40/0.60 H) with quick exits; Bunker row leaves upward 70 px in 0.16 s, "Egal" sits
   70 px lower.
3. [0–16.5 s, 31–38 s] Hook A and the instrumental too static. FIX: horizon tilts 712 → 640 px over
   Hook A, twinkling distant lights born on the horizon from 6.6 s, a bloom on every sung "Violetta";
   light runners on the limb and roll to −9° in the instrumental; Hook B trails denser and brighter.
   Also: ring faded out early in the dive (diagonal band at 45.2 s); near road dashes no longer wedge.

Checks failed: overlaps (lyrics readable), longest gap 101–112 s without a new picture event.
Verdict: ANOTHER ROUND

## Round 2
| hook | read | motion | variety | brand | sync | min |
|  7   |  8   |   8    |    7    |   9   |  8   |  7  |

Evidence: no line collisions left on the contact/phone pages (Hook B alternates, stack makes room,
punch/slit alternate heights); the cut at 112.18 s lands on the downbeat with the new orbit framing.
Hook 7: the first second is near-black before the horizon draws. Variety 7: 31–37 s and 101–112 s
still read as one held frame on the sheets; the limb runners are too faint to register.

Worst three (most damaging first):
1. [31–44 s, 101–123 s] The two high-energy sections don't move with the music. FIX: limb runners
   longer (420–940 px), brighter, with a soft glow pass; a 1.6 % zoom pulse on the measured kick
   envelope through the drop and the final refrain/drop.
2. [91.8–92.1 s] "Bunker" row and "Egal" share a baseline during the crossfade; corridor slats inside
   the closing slabs read as table cells. FIX: Bunker row at H/2 − 30 px; corridor recedes to 45 %
   while the doors close (88.9–90.5 s).
3. [113.7–120 s] Echo ripples scale about the top of the block, so a blurred "schöne Violetta" sits
   under the real one. FIX: ripples scale about the block centre, 1.0 → 1.18, alpha 0.18.
   Also: horizon starts drawing at 0.1 s, fade from black 0.5 s (frame 0.5 already shows the line).

Checks failed: longest gap without a new event 101–112 s (see 1).
Verdict: ANOTHER ROUND

## Round 3
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   9   |  8   |  8  |

Evidence: the horizon line is already drawing at 0.33 s and the Hook B downbeat (16.53 s) fires the hero
trail; every line on the phone pages reads, no collisions (Bunker row above, "Egal" below at 91.9 s);
strips: the dive (44–46.6 s) passes through the sunlit rim into the smoke, the whip at 75.0–75.5 s keeps
both worlds on screen, the one flash (101.21 s) shows the new framing on its first frame, the cut at
112.18 s lands on the downbeat; limb runners and the kick pulse keep 31–44 s and 101–123 s moving.
All 46 lines verbatim against docs/songtext_user.txt (scripted check: 0 mismatches).

Worst three (fixed after this round, checked on stills):
1. [31.25 s] The first drop had no picture accent on its downbeat. FIX: a 0.4 s sun/limb burst
   (lit +70 %, glow width +80 %) on the downbeat; no full-frame flash.
2. [111.96–112.6 s] The last refrain line hung over the cut into the orbit shot, crossing the sun
   glare. FIX: it leaves 111.98–112.20 s; the orbit shot opens clean.
3. [117.6–120.2 s] Echo ripples outlived the main line's fade. FIX: ripple alpha × (1 − ex)².

Remaining, not blocking: the outro (121–135 s) is a single slow pull-out by design (the song winds
down with no vocal); the dive's limb band (45.5 s) is a bright transition frame.
Checks failed: none.
Verdict: READY

## After delivery · lyric correction
The artist corrected the hook line to "Ich hole dich ab im Mansory." (five places, see docs/lyrics_check.md);
the five lines were re-aligned and the film re-rendered. A scripted check of every line handover (two lines
on screen at once) then found two in the final refrain that shared one position for 0.2–0.4 s
(1:44 and 1:48, present since round 3): halo lines now leave 0.12 s before their last word ends and sink
44 px toward the planet while the next line opens above. All other handovers are either at different
positions (sweep, punch, slit, drift, stamp → drift) or a 2-frame crossfade.

## Promo cuts (3 previews + out now, 9:16 and 16:9)

- `film.js` is format-aware: the world stays composed on the 16:9 stage (upright: scaled 1.1 about the centre,
  fills and bounds follow the visible stage rect), the lyrics are laid out in frame coordinates per format
  (upright: smaller sizes, up to three balanced rows, anchors inside the 9:16 safe area). Regression: 21 stills of
  the 16:9 lyric video re-rendered after the change, luma difference 0 on every one.
- Round 1 (stills, both formats): the last Hook-B line was still leaving while OUT NOW stamped in → lines are now
  gone by the card's downbeat; the upright opening label crowded the upper-right sweep lines → label set larger
  and the upper sweep anchor moved down; card fine print and "×" too small on a phone → enlarged;
  preview 1 opened on black → title shows from the first frame.
