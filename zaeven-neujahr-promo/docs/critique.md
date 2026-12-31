# Critique log

One table row per round (hook, readability at phone size, motion, variety, brand, sync), then the worst
three with the fix. "b" = beat, 0.417 s each.

## Round 1 – first contact sheet
| hook | read | motion | variety | brand | sync | min |
|  8   |  7   |   6    |    7    |   8   |  -   |  6  |

Worst three:
1. [b12-16] NUR NOCH HEUTE sits in a corner of an empty frame -> it fills the frame and makes room for the
   70 % on b16.
2. [b31] The pen circles the word STEHPLATZ, not the price -> measured on the page and moved.
3. [b8-11, b36-41] Confetti flies in front of the words and the faces -> behind them.

Verdict: ANOTHER ROUND

## Round 2 – stills in full size
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   7    |    8    |   8   |  -   |  7  |

Worst three:
1. [all stamps] What comes from far away shrinks too far when it rebounds -> small rebound, whatever the
   distance.
2. [b24-27] The normal prices appear only to be struck out again -> they are on the ticket from the start,
   the code makes them fall.
3. [b12-20] "Noch" on the binding above 1 Januar says the wrong thing -> empty binding.

Verdict: ANOTHER ROUND

## Round 3 – strips over every transition
| hook | read | motion | variety | brand | sync | min |
|  8   |  8   |   7    |    9    |   8   |  8   |  7  |

Worst three:
1. [b4-4.6] The empty calendar falls so slowly that it hides the first shell -> gone before the sky writes.
2. [b4, b36] The flash is a grey veil -> light that is brightest where it comes from, behind the poster at
   b36.
3. [b7, b16] Sparks start on a straight line, like barbed wire -> thrown outwards from the edge of what
   lands.

The ticket drawn letter by letter was laid over the real page (b27.5): only the edges of the glyphs
differ, so the change to the printed page at b27.6 cannot be seen.

Verdict: ANOTHER ROUND

## Round 4 – sound against picture, phone sheet
| hook | read | motion | variety | brand | sync | min |
|  9   |  8   |   8    |    9    |   8   |  9   |  8  |

sync.py: 40/53 hits within 20 ms of an onset, median 3.4 ms (the others are whooshes, which have no hard
onset, and hits under a shell or a ringing sound).

Worst three:
1. [b20.5-23] The eleven letters cannot be heard under the music -> a mallet with the notes the score plays there.
2. [b9, b17] Two lines reach under the buttons on the right of the app -> narrower, further left.
3. [b8] The confetti starts in mid-air -> out of the crowd.

Verdict: ANOTHER ROUND

## Round 5 – frames out of the encoded file
| hook | read | motion | variety | brand | sync | min |
|  9   |  8   |   8    |    9    |   9   |  9   |  8  |

One problem left: [b4] with motion blur the flash at midnight is a dull olive haze -> a white-hot core that
turns gold and orange towards the edge. The same light stands behind the poster at b36.

Verdict: DONE

## The finished file
20.000 s, 1080×1920, 60 fps, yuv420p, AAC 48 kHz; -14.1 LUFS, peak -1.2 dBFS; no black and no frozen
stretch. Speech recognition hears „Säven. Tour 2027. Säven .eu“ in the finished mix.
