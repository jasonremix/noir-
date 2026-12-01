# Style guide: Lasst uns froh und munter sein – Kinder Hardtekk (TikTok teaser)

No outside reference; the look comes from the song's own world: **Nikolausabend in a snowed-in village, and
the village throws a rave.** Children's picture book in the first half, hard rave lights from the drop on.

## Rhythm
176 BPM, 0.341 s per beat. The build (beats 0-16) changes picture on every chop (every 1-2 beats), the drop
(16-56) on every sung line (8 beats), with a beat-locked pulse in between so something moves on every kick.
Words land on their sung time, about 40 ms early (the eye leads the ear).

## World + character
- Night sky with seeded stars, a moon that rises late, two snow hills, a row of village houses with warm
  windows. The windows are the village's speakers: dark in the build, flashing with the kick after the drop.
- **The boot (Nikolausstiefel)** is the character: red felt, white fur cuff, a face (eyes, cheeks, mouth).
  It hops on the chops, bounces on every kick, sings (mouth opens on each syllable) and fills with treats
  on "Lustig, lustig, tralalalala" (star, candy cane, orange, nut, gingerbread heart).
- Snow falls all the time; in the build it turns into warp streaks toward the camera.

## Motion vocabulary
- Type stamps in: overshoot spring (`SPRING.bouncy`) from 1.5-2x with a small tilt; it leaves by being
  knocked off or carried out by the camera, never by fading in place.
- Camera: log-space push into the boot during the build, spring snap back wide on the drop, frame punch
  (scale 1.035 decaying) on every kick of the drop.
- Rave beams from behind the hills (additive light), sweeping, pulsing with the kick. They exist only
  after the drop.
- Signature move: **the village wakes up** – windows light one by one through the build and all flash on the drop.

## Colour + type
- Night navy `#0B1030` (ground), sky to `#1C2B6E` at the horizon, snow `#F4F7FF`, warm window light
  `#FFC94A` (part of the world, not type). **One accent: Nikolaus red `#FF2D3F`**: the word being sung, the
  boot, the beams' red half.
- Display: **Luckiest Guy** (chunky, cartoon caps) for every lyric, white with a navy outline and a hard
  navy drop shadow (sticker look, legible over the beams). UI: **Inter SemiBold** for the small label,
  the credit and the CTA.
- 9:16 safe area: nothing important above y 250 or below y 1490; type keeps clear of the right-hand icons.

## Do / don't
- Do keep every sung word readable on the phone sheet (>= 90 px for lyric lines).
- Do let the first frame already move (the first chop is on frame 0).
- Don't flash the full frame more than twice (drop, end hit). Don't add particle bursts: treats and snow are the only particles.
