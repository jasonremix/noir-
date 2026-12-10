# Critique log

Scores 1–10: hook · readability (phone pages) · motion · variety · brand/look · sync. Sound: the track
itself (preview cut of the master), no added SFX, so "sync" = words on their sung times, hits on kicks.

## Round 1 (contact every 2 beats, 9x16)
| hook | read | motion | variety | brand | sync | min |
|  7   |  8   |   7    |    6    |   8   |  8   |  6  |

Worst three:
1. [u 96-128] The final drop reads like drop 1 (two centred/left rows of the same size): no climax.
   -> styleStack: one giant word per row (up to 230 px, each row fitted on its own), stacked
   left, the previous line scrolls away above.
2. [u 0-4] Hook: frame 0 is an empty lock screen and the pre-chorus type (104 px) is small next to the
   clock. -> pre size 120, words already rising on frame 0 ("Man" at 0.34 s), lines exit before the
   next one enters (no "heil alle Risse" overlap at u 4).
3. [u 24-56] The white cracks are hairlines on the phone pages: the drop's big idea barely reads.
   -> brighter, 0.6 px wider fracture lines, a soft glint along them on each kick.

Also: build 2 chop stack overlaps the first ALLE at u 90 (end 35.85 s); end card text fights the gold
seams (dark halo behind the title block).
Verdict: ANOTHER ROUND

## Round 2 (contact every 2 beats + strips: drop 1, player, build 2, final, end)
| hook | read | motion | variety | brand | sync | min |
|  7   |  8   |   7    |    8    |   8   |  8   |  7  |

Fixed from round 1: the final is now a giant one-word-per-row stack (clearly its own climax), cracks
read on the phone pages, pre-chorus at 120 px, build-2 chops clear before the first ALLE.
Worst three:
1. [u 96-128] Stack words enter scaled about their centre and slide from the left, so the current
   (gold) word is cut by the left edge for its first frames (contact u 98, 104, 112).
   -> anchor the entrance on the left edge (scale 1.12 -> 1 about x, slide 40 px).
2. [u 71.2-72] The post-chorus lyric hangs over the empty card while it grows into the player (strip
   "player", 28.53 s). -> fade it out over u 70.8-71.3, before the card moves.
3. [u 0-1] Hook: frame 0 is a still lock screen. -> an iOS wake: the screen starts at 55 % and
   brightens over 0.5 s while clock and widget settle from 104 % (no fade from black).
Also: build-2 "Risse" overshoots the left edge (scale 1.5 -> 1.3).
Verdict: ANOTHER ROUND

## Round 3 (contact every 2 beats + strips: wake 0-1.2 s, stack 39.9-40.9 s)
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   8   |  8   |  8  |

Fixed from round 2: frame 0 is a dimmed lock screen waking up (no black), "Man sagt," rises by 0.5 s;
stack words enter from their left edge, nothing clips; the post-chorus lyric is gone before the card
grows into the player; build-2 stack stays inside the frame.
Remaining (small, fixed in this pass without a new sheet):
- align.py put word starts a median 33 ms ahead of the vocal onsets, so the 40 ms lead showed words
  ~70 ms early -> LEAD 15 ms.
- a stack block dimmed 120 ms before the next line's first word -> dims with that word.
Known compromises: the end card (clock + title + widget + gold seams) is the busiest frame; the
widget text there sits under the seams. The lead drop holds the player 2.4 s (u 72-78) with only the
visualizer and the kick pump moving.
Verdict: READY
