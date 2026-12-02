# Critique log – Geister (ZAEVEN Remix) · TikTok

Scores 1–10: hook · readability at phone size · motion quality · variety · brand accuracy · sound sync.

## Round 1 (first full contact sheet, every 2 beats)
Scores: 6 · 6 · 6 · 6 · 7 · 7
1. Lead drop (u 96–158, 19 s) looks the same throughout: dense laser fans dominate, the score is small in the upper third.
   → The score becomes the hero (notes 14–22 px, note-on rings), the two lines return as the "now" line and its ghost,
   lasers reduced to 3 per side; four cycles, four looks (plain / echoes + radio chop / zaag + tilt / echo storm),
   slow dolly per cycle, reset on its downbeat.
2. Hook 3 tunnel reads as a blur (all planes at nearly the same scale); echo outlines in the drop show "TERN" before it
   is sung. → Planes recede to a vanishing point (scale 1/z^0.9) and fly past on each kick; drop echoes only stroke
   glyphs that are already sung.
3. The two lines cut through the lyric block on "zwei" and through "Jetzt" in the stop; the end card's first frame
   is black. → Lines start below the block and grow to full height as the text leaves; in the stop they slide to the
   right third; end-card glyphs are already rising on u 160.
Also: pitch trace had octave errors (fragments at the bottom edge) → `tools/prep.py` folds octaves to the running
median, bridges gaps < 0.16 s and median-smooths; voice line 8 px; end card reads GEISTER / [ZAEVEN] REMIX.

## Round 2
Scores: 7 · 7 · 7 · 8 · 8 · 9
1. The cut into the lead drop (u 96) showed the new scene at 4 % size: a near-black downbeat frame. → Opens from 78 %.
2. Chop words sat at 0.78 H, inside TikTok's caption zone (bottom 430 px). → 0.73 H.
3. The plane that flies past in hook 3 covered "mit". → Passing plane at 30 % alpha.
Also: the title credit line 26 → 30 px; the one full flash (u 32) 0.6 → 0.75.

## Round 3 (contact every 4 beats with motion blur, phone sheets)
Scores: 8 · 8 · 8 · 8 · 9 · 9
Sync (`sync.py`): 17/21 hits within 20 ms of an audio onset, median 2.7 ms. The four outside are on purpose:
frame 0, "zwei" and "Jetzt" (sung times, not kicks) and "-tern" (a sibilant, no onset).
Remaining, for a next pass:
- The first frames of each "oh" melisma are sparse (two lines and the pen dot) until the voice line has drawn ~0.3 s.
- In the lead drop the lower 40 % of the frame stays empty outside the zaag and chop moments (TikTok's caption
  covers part of it, but a floor element would help).
- The stop's swell ghosts are pushed off the left edge; they read as smudges rather than echoes on the phone sheet.
