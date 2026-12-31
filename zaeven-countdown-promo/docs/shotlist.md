# ZAEVEN – Countdown ins Jahr 2027 · Shot list

20.0 s, 9:16 (1080×1920), 144 BPM (1 beat = 0.417 s), 48 beats = 12 bars. For TikTok on 31.12.2026, to
bring people to zaeven.eu at 23:50.

Everything on the phone, every sheet of the calendar, the night and the papers come from the website
itself (`tools/export_site.cjs`, local server with a set clock). The phone, the address bar and the
sparkler are drawn in `film.js`.

Only facts from the site: gold since 31.12., 0:00; the countdown starts at 23:50; it ends at midnight.
The film shows no 0 and no "2027" fireworks: they are the reason to come. The 70 % and the code stand
only on the phone and in the post. Partner logos are not in the picture.

Voice: only the address, „Säwen Punkt E-U“, cut from the fan box take (`audio/vo/fanbox_adam.mp3`,
11.43 s to the end). The rest is told by the words on screen.

| Beats | Picture | Sound |
|---|---|---|
| 0–4 | Purple. The phone with zaeven.eu lands (already there at frame 0), its clock says 23:59. GEH HEUTE (b0) UM 23:50 UHR (b1) AUF DIESE (b2) WEBSITE. (b3) | a stab per line, riser |
| 4–8 | A torn roll of gold foil runs down over phone and frame; behind it the same scene is gold, the clock says 00:00 | drop, paper, plucks |
| 8–16 | SEIT 0 UHR (b8) IST SIE KOMPLETT (b9) GOLD. (b10). The page swipes: special (b8.3), dates (b11), VIP pass (b12.5), back up (b14.5). The clock runs to noon and on to 23:49 | groove, stabs, plucks |
| 16–24 | The lights go out from the top, the clock says 23:50. UM 23:50 UHR (b16.5) WIRD SIE DUNKEL. (b17.5) UND ZÄHLT (b20) RUNTER. (b21). Then into the phone until its sheet is the film's sheet | power-down, kicks that open up, riser, half a beat of silence |
| 24–34 | Ten sheets, one per beat: 10 … 1. Each tears open from the top, its halves fly off; the sparkler makes one lap per beat | a rip, a kick and the next note of the scale per sheet |
| 34–40 | The 1 is torn off and nothing follows. On the empty sheet: DIE 0 (b35) GIBT'S ERST (b36) UM MITTERNACHT. (b37). It starts to tear, light behind it (b38.4) | silence, hiss, ticking, three soft hits, riser |
| 40–48 | Gold, paper rays. ZAEVEN.EU (b40), the sheet of 31 December (b42), HEUTE, 23:50 UHR (b43), STELL DIR DEN WECKER! (b44, the clock rings on b44 and b45), logo | drop with the note that was missing, voice b41, alarm |

Safe area: everything that must be read sits between y 211 and 1498; below y 900 also left of x 930.

## Render it again

1. Start the website's local server with `DEV_NOW` on 31.12.2026, then `node tools/export_site.cjs`
   (only if the site has changed; the pictures are in `assets/img/`).
2. `uv run audio/score.py` for music, voice and `beats.json`.
3. sfx, mix and render with the motion-reel scripts. The film is a pure function of time (`window.seek`).
