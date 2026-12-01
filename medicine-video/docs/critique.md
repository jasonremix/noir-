# Critique log

## Round 1 (36 stills across all chapters)
Scores: hook 7 · readability 7 · motion 8 · variety 8 · brand 8 · sound sync 8 (by eye)
Worst three:
1. Serif lyric rows (B, C, A) too small and jammed against the top edge in 16:9. -> 128-140 px, baselines lower (0.22-0.25 H).
2. Style E (one huge word at a time): the previous word lingered 0.6 s and overlapped the new one ("could"/"still"). -> previous word clears in 0.3 s and lifts further.
3. Verse capsules and "from all the" too small to read as the new motif. -> pills 64 -> 82 px type, words 96 -> 118 px.
Also: frozen pills in the second breath dimmed to 12 % so "medicine" stands alone.

## Round 2 (contact every 4 beats, 205 frames, phone sheets p1-p6)
Scores: hook 6 · readability 7 · motion 7 · variety 7 · brand 8 · sound sync 8
Worst three:
1. Hook: the first 23 s are a bare flatline with a 30 px credit — nothing a viewer would stay for. -> opening title "Medicine" over the flatline (rises in at beat 8, lifts out at 33-37), and the guitar/piano onsets now make the flatline flicker (a faint pulse).
2. Two long stretches with only traces: 47-61 s (kick-in, instrumental) and 325-338 s (merged wall). -> camera choreography through the kick-in (push into the head, pull, pan the history), the octave-up lead drawn as a white melody line over the merged trace.
3. Wall lyrics too small over a busy grid. -> 150 px rows (two rows for long lines) on an ink band.
Also: style E words still overlapped -> previous word clears in 0.14 s; melody line now holds and glides between notes instead of dropping to zero; echo pills spread wider.

## Round 3 (strips across verse downbeat, both drops, the merge, the end; sync.py)
Scores: hook 8 · readability 8 · motion 8 · variety 8 · brand 8 · sound sync 8
Fixed: verse downbeat now cuts to a close-up of both curves and pulls out (it was a soft continuation);
melody line taller (230 px) in drop 1 and over the merged wall; the choir glow starts when G2 ends, so the
gap before H1 isn't empty.
sync.py: 13/19 visual hits within 20 ms of an onset, median 5.3 ms. The others are expected: frame 0 and the
kick stopping (silence, no onset), the first heartbeat (the kick is high-passed to 1 kHz there, so its onset
reads late), the breakdown impact (a reverse crash leads into it).
Still open: breakdown I (138-160 s) is sparse by design (one line, slow heart, huge single words); the
end card holds ~16 s while the master fades.
