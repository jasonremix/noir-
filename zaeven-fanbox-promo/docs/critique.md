# Critique log

One table row per round (hook, readability at phone size, motion, variety, brand, sync), then the worst
three with the fix. "b" = beat, 0.417 s each.

## Round 1 – first contact sheet
| hook | read | motion | variety | brand | sync | min |
|  7   |  4   |   7    |    8    |   7   |  -   |  4  |

Worst three:
1. [b0-4, b29-36] Words collide: DA DRIN sticks together, WAS WÜRDEST overlaps -> every line is laid out
   from the measured widths of its words (`row`).
2. [b9-16, b36-44] ZAEVEN runs out of its band, MEHR AUF sits behind the box, white letters stand on the
   gaps of the brush stroke, paper bits cross the title -> band and word scaled together, new end card,
   stroke drawn twice (mirrored), type above the bits.
3. [b0-8, b16-24] Light beams lie in front of the lid; some cities never leave the cover of the box ->
   beams behind the box plus a light edge under the lid; the 12 dates run as an endless roll and every
   city stands alone in the gap once.

Verdict: ANOTHER ROUND

## Round 2 – second contact sheet, strips over every cut
| hook | read | motion | variety | brand | sync | min |
|  8   |  7   |   7    |    8    |   9   |  7   |  7  |

sync.py: 42/60 hits within 20 ms of an onset, median 3.6 ms.

Worst three:
1. [b35.3] The slam painted an empty box over the scene, so all notes and the tape vanished one beat too
   early -> the slam draws the lid alone until it lands (`lidOnly`).
2. [b30-35] Notes fall behind WAS WÜRDEST and lower its contrast -> they are thrown in from both sides,
   below the headline; the camera goes nearly overhead for the question, so the scene is a new picture.
3. [b4, b9, b12, b18.5, b24, b40] Accents sink under the voice -> thuds instead of soft whooshes, louder
   plucks for the letters, dates and notes.

Verdict: ANOTHER ROUND

## Round 3 – third contact sheet, accents measured, first full render looked at in the encoded file
| hook | read | motion | variety | brand | sync | min |
|  8   |  7   |   8    |    9    |   8   |  8   |  7  |

sync.py: 47/62 hits within 20 ms of an onset, median 3.9 ms. The rest are soft whooshes and small plucks right
after a louder accent or under a spoken word; the sounds themselves are placed to the sample on the beat grid.
Speech recognition on the finished mix gets every word, the year and the address.

Worst three:
1. [b12-16, cover] Purple paper bits sink behind 2027 in the same purple; the second 2 reads like an R on the
   cover -> every bit gets a throw whose path stays clear of the words (`FREE`).
2. [b9-15, b38-42] Bits cross the ZAEVEN logo and the ribbon on the box -> same rule for the name on the box.
3. [b32] Straight apostrophe in SCHREIB'S -> typographic one (all three fonts have it).

Verdict: ANOTHER ROUND

## Round 4 – final file (`out/zaeven-fanbox-promo/final.mp4`)
| hook | read | motion | variety | brand | sync | min |
|  8   |  9   |   8    |    9    |   9   |  8   |  8  |

Looked at in the encoded file: title and cover free of paper bits, no bit over the name on the box, both sides
of every joint. 18.33 s, 1100 frames, 60 fps, 1080×1920, yuv420p, AAC; -14.2 LUFS, -1.1 dBFS peak; no black or
frozen stretch.

Only frames 200-401 and 652-1099 were rendered again and joined at key frames without re-encoding (every frame
compared with its source by checksum). The film is a pure function of time, so a full render paints the same frames.

What would come next:
1. A second version for the day the contents are known: the notes fall in as the real things.
2. A hook that starts on the hand that knocks, to test against this one.

Verdict: READY
