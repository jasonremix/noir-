# Lyric check: where the two models disagree

Settle each one by ear with the user, or score the candidates against the vocal:
`uv run <skill>/scripts/align.py <film> --candidates docs/candidates.txt` (see references/lyrics.md).

## part1  2.16-11.24 s  (draft from large-v3-turbo)
- large-v3-turbo: Ich schuld dich ab Menswi und schuld dich ab Menswi Bist meine schöne Violetta, du bist meine schöne Violetta
- large-v3: (nothing)
  - `Ich schuld dich ab Menswi und schuld dich ab Menswi Bist meine schöne Violetta, du bist meine schöne Violetta` vs `(nothing)`

## part2  11.48-14.10 s  (draft from large-v3-turbo)
- large-v3-turbo: Bist wieder meine schöne Violetta
- large-v3: (nothing)
  - `Bist wieder meine schöne Violetta` vs `(nothing)`

## part3  15.92-30.38 s  (draft from large-v3-turbo)
- large-v3-turbo: Bist meine schöne Violetta, wegen dir hab ich keine Liebe gefunden Du meine schöne Violetta, du hast mir wieder meine Liebe gefunden Du bist meine schöne Violetta, du bist meine schöne Violetta Ich schuld dich ab Menswi und fahr einmal um die Welt Vielen Dank.
- large-v3: Ich schuld dich ab, Mansry
  - `Bist meine schöne Violetta, wegen dir hab ich keine Liebe gefunden Du meine schöne Violetta, du hast mir wieder meine Liebe gefunden Du bist meine schöne Violetta, du bist meine schöne Violetta` vs `(nothing)`
  - `Menswi und fahr einmal um die Welt Vielen Dank.` vs `Mansry`

## part4  45.26-86.38 s  (draft from large-v3-turbo)
- large-v3-turbo: Du hast meine schöne Violetta, ich rauch wieder mal Piatella Denn mein Herz ist wieder mal gebrochen, doch ich konnte dir leider nicht mehr gehorchen Ja, ich komm aus dem Bunker, verstecke wieder alles unter nem Blunker Denn ich bin wieder mal Doch auch wieder mal Joint mit Aktivi Ja, du hast mein Herz wieder mal gebrochen Doch ich konnte dir leider nicht gehorchen Rauch fette Joints wie ein König Geh beiseite, denn ich bin wieder brenzlig Denn ich rauch fette Blue Magic Ja, das Leben ist wieder mal fantastisch Ja, es wird wieder mal komplett hektisch Denn ich seh wieder mal von weitem Fernlicht Ja, du hast mein Herz gebrochen Egal was passiert, ich konnte dir nicht gehorchen Ich rauch wieder Piatella Denn du bist meine schöne Violetta Ja, wir essen zusammen aus dem Teller Ab heute verstecke ich wieder alles in einem G-
- large-v3: Du warst meine schöne Violetta, ich rauch wieder mal Piatella Denn mein Herz ist wieder mal gebrochen, doch ich konnte dir leider nicht mehr gehorchen Ja, ich komm aus dem Bunker, verstecke wieder alles unter nem Blunker Denn ich bin wieder mal Doch auch wieder mal Joint mit Aktivi Ja, du hast mein Herz wieder mal gebrochen Doch ich konnte dir leider nicht gehorchen Rauch fette Joints wie ein König Geh beiseite, denn ich bin wieder brenzlig Denn ich rauch fette Blue Magic Ja, das Leben ist wieder mal fantastisch Ja, es wird wieder mal komplett hektisch Denn ich seh wieder mal von weitem Fernlicht Ja, du hast mein Herz gebrochen Egal was passiert, ich konnte dir nicht gehorchen Ich rauch wieder Piatella Denn du bist meine schöne Violetta Ja, wir essen zusammen aus dem Teller Heute versteck ich wieder alles in einem...
  - `hast` vs `warst`
  - `Ab` vs `(nothing)`
  - `verstecke` vs `versteck`
  - `G-` vs `(nothing)`

## part5  87.16-112.32 s  (draft from large-v3-turbo)
- large-v3-turbo: Schwester. Wenn ich will, hab ich wieder alles gebunkert. Bunkert, bunkert, bunkert, bunkert. Egal was passiert, bist meine schöne Violetta. Ich schuld dich ab, Menzvi. Fahr einmal um die Welt, nur du und ich. Bist meine schöne Violetta. Du, du, du bist meine schöne Violetta. Ich schuld dich ab, Menzvi. Und fahr einmal um die Welt. Bist meine schöne Violetta
- large-v3: Schwester, wenn ich will hab ich wieder alles gebunkert, egal was passiert, bist meine schöne Violetta, ich schuld dich ab, mens wie, fahr einmal um die Welt, nur du und ich, bist meine schöne Violetta, du bist meine schöne Violetta, ich schuld dich ab, mens wie, und fahr einmal immer um die Welt, bist meine schöne Violetta.
  - `Bunkert, bunkert, bunkert, bunkert.` vs `(nothing)`
  - `Menzvi.` vs `mens wie,`
  - `du, du` vs `(nothing)`
  - `Menzvi.` vs `mens wie,`
  - `(nothing)` vs `immer`

## Vocal with no words transcribed (vocalise? missed words?)
- 13.7-16.3 s
- 119.5-121.3 s

## Corrections from the artist (after the first delivery)
The line is **"Ich hole dich ab im Mansory."** (not "Ich schuld’ dich ab, Maserati."), in all five places:
0:03 "Ich hole dich ab im Mansory.", 0:05 "Und hole dich ab im Mansory.", 0:27 "Ich hole dich ab im Mansory.",
1:34 "Ich-Ich hole dich ab im Mansory.", 1:47 "Ich hole dich ab im Mansory." `songtext_user.txt`, `lyrics.txt` and
`lyrics.json` updated; the five lines re-aligned (all other lines unchanged, 0 ms shift). The new reading fits the
vocal far better: the line-initial "Ich" scored 0.01 before and 0.57–0.93 now, "Mansory" 0.24–0.42 against
"Maserati" 0.14–0.36. Line 0:27 now starts at 26.86 s (the old 26.44 s was the tail of the previous "Violetta").
For information only (text kept as the artist wrote it): `--candidates` over 2.7–4.5 s ranks
"ich hol dich ab im mansory" 2.00 < "ich hole dich ab im mansory" 2.20 < "ich schuld dich ab mansory" 2.53,
so the sung form may be the elided "hol’".
