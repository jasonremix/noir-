# Critique log – FREIRAUM · Das nächste Kapitel (9:16, 60 s)

Each round: contact + phone sheets (one frame per second), strips across the chapter cuts,
`sync.py` against the mix. Scores 1–10.

## Round 1
| hook | read | motion | variety | brand | sync | min |
|  7   |  6   |   6    |    7    |   8   |  5   |  5  |

- Hook 7: frame 0 is a lone violet point on black; nothing happens until the first word at 1.0 s.
- Read 6: on the phone pages the small UI lines (S4 56 px, S5 50 px, S6 46 px) are near-unreadable; „MÖGLICHKEITEN.“ shrinks to half of „NEUE“.
- Motion 6: downbeat frames 7.0 (lavender blob, no lattice yet), 29.0 (black) and 42.0 (full flash) show no new image; S5→S6 jumps the logo from 946 px to 820 px on the same subject.
- Variety 7: 42–53 holds one composition for 11 s, only the text changes.
- Brand 8: original wordmark, white knockout, #530AC6 A, now legible after the per-letter glow fix; two faces.
- Sync 5: 8/20 hits within 20 ms. The 42.0 impact is not detected at all (riser + roll keep the bed at −18 dB, the hit only adds 6 dB); chapter cuts 7.0 / 16.0 / 29.0 / 53.0 have no transient.

Worst three (most damaging first):
1. [42.0, 7.0, 16.0, 29.0, 53.0] The cuts don't land in the sound → the reveal feels soft, the chapters blur together →
   `score.py`: a 0.10–0.26 s breath (bed ducked to 5–25 %) before every chapter cut, plus a taiko/sub/bell or brass accent on 7.0, 16.0, 29.0, 53.0.
2. [30–60 s] Small lines unreadable on a phone → LAY: UI lines 64–84 px, S5 phrase split into 3 lines (WIR HABEN NIE / AUFGEHÖRT, DARAN ZU / GLAUBEN.), S6 into DAS NÄCHSTE / KAPITEL. and DAS IST ERST DER / ANFANG.; S3 rebuilt as small UI line + 150 px key word.
3. [7.0, 29.0, 42.0, 53.0] Downbeat frames without a new image and the logo jump → lattice build starts at 6.55 so struts exist on 7.0; the fold lands on a line at H−120 and the wave rises from it on 29.0; the scan starts at 41.92 under a 0.78 flash; S6 springs the logo from S5's size/position. Also: ignition streak + ring on frame 0; lens streaks through the A at 44/48/52.

Checks failed: downbeat frames 7.0/29.0; readability on phone pages.
Verdict: ANOTHER ROUND

## Round 2
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   8   |  7   |  7  |

- Hook 8: frame 0 shows the ignited point with a full-width lens streak and a ring of light; the horizon rises in the first 1.6 s; first word at 1.0 s.
- Read 8: every line ≥ ~60 px at 1080 wide; S5/S6 split into short lines; the key word of each line is Lexend Exa 118–150 px.
- Motion 8: strips show a new image on every cut (7.07 lattice forming out of the light, 29.0 the folded line, 42.07 „FREI“ under the flash, 53 the logo settling from its S5 size).
- Variety 8: an event every ≤ 2.6 s (longest: 12.4–15.0 lattice only, camera keeps pushing and building).
- Brand 8: original wordmark (white knockout, #530AC6 A with lavender rim), one display + one UI face.
- Sync 7: 13/20 within 20 ms, every chapter cut and the 42.0 impact land within 8 ms; „Freiraum“ shine 90 ms late; shines at 46/50 have no clear transient.

Worst three:
1. [53.9–54.0] The logo shine trails the spoken „Freiraum“ by 90 ms → shine and hit moved to 53.9.
2. [46.0, 50.0] The two logo shines are silent in the onset track → `score.py`: a bell (A6 / F6) on each shine.
3. [29.0–29.3] The folded line sits still for ~0.3 s before the wave leaves (inOutCubic) → `s4`: the first wave launches with outCubic on the 29.0 hit.

Checks failed: none.
Verdict: ANOTHER ROUND (round 2 of ≥ 3)

## Round 3
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   8    |    8    |   8   |  8   |  8  |

- Hook 8: frame 0 = ignited point, lens streak, ring; bell + sub on frame 0; first word at 1.0 s.
- Read 8: every line legible on the phone pages, inside x 120–960 / y 600–1330.
- Motion 8: cut strips 7.0 / 16.0 / 29.0 / 42.0 / 53.0 each open on the new image; the S3→S4 line now launches upward on the 29.0 hit (strip cut3).
- Variety 8: lattice → terrain + three holograms → light wave + rays → logo reveal with orbit, streaks, shines → end card with pulse; longest hold without a new event 2.6 s (12.4–15.0).
- Brand 8: original wordmark unchanged (white knockout on black, A in #530AC6), palette black/violet/lavender, two faces.
- Sync 8: 14/20 hits within 20 ms, median 8 ms; all chapter cuts, the 42.0 impact, both key-word shines and the final pulse land. The six outside 20 ms are by design: two pre-cut whooshes (their sweep peaks on the cut), frame 0 (no onset can be measured before the file starts), VO word onsets (consonant pre-roll, ≤ 90 ms).
- Mix: −14.0 LUFS integrated, −1.3 dBTP.

Remaining (not blocking): the 42.0 flash lifts the blacks for ~4 frames (structural flash 1 of 2); „MÖGLICHKEITEN.“ is the one key word that must shrink to ~72 px to fit the width.

Checks failed: none.
Verdict: READY
