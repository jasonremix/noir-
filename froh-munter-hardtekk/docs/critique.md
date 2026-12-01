# Critique log

Scores 1-10: hook · readability (phone sheet) · motion · variety · world/brand · sound sync.

## Round 1 (first contact sheet)
6 · 6 · 7 · 7 · 8 · –
1. Drop lyrics one size per block, limited by the longest row ("MUNTER SEIN!" ≈ 110 px): too small for a phone.
2. Stamps start at 1.75-2.1x and collide ("NI" over "BALD IST", "ABEND" over "NIKOLAUS"; "LUS-" clipped at the frame edge on frame 0).
3. End card: the CTA ribbon covered the boot's face; the risen moon sat behind the title.
Fixes: per-row sizes (each row as big as fits, block scaled to a 600-650 px budget), stamp overshoot 1.45-1.6x,
type centred on the safe area (clear of the right-hand icons), moon low beside the boot, ribbon across the foot,
treats 1.3x, drop flash 0.55.

## Round 2
8 · 7 · 8 · 8 · 8 · 7
1. Gingerbread heart at "HERZEN" invisible (drawn with destination-over behind the opaque sky).
2. Sync: pushed syllables ("Lus-", "bald", "froh", "recht") shown at x.75, the kids land ~40 ms later (vocal stem onsets); treats landing on x.75 sat between kicks (sync.py: ±75-80 ms).
3. "LASST" appeared 0.1 beat before the drop frame, over the near-black build frame.
Fixes: heart drawn before the word, right of it; pushed syllables at x.8; treats land on the kicks/8ths (32, 33, 34, 35, 36, 36.5, 37, 37.5, 38); first word of a block never lands before the block starts.

## Round 3
8 · 8 · 8 · 8 · 8 · 8
Drop + end hit within 3 ms of the track; word times within ~40 ms ahead of the sung onset (eye leads ear).
Remaining (not blocking): the third karaoke row "TRALALALALA!" is the smallest lyric (~110 px); the end card shows
no lyric for the last "bald ist Nikolausabend da".
