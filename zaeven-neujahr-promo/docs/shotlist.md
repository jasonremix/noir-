# ZAEVEN – Frohes neues Jahr 2027 · Shot list

20.0 s, 9:16 (1080×1920), 144 BPM (1 beat = 0.417 s), 48 beats = 12 bars. For TikTok on 01.01.2027: the
0 that the countdown film (`../zaeven-countdown-promo`) left out, and the reminder that the 70 % end
tonight at 23:59.

The night, the crowd, the sheets, the cut-out letters, the ticket, the page and the poster come from the
website itself (`tools/export_site.cjs`, local server with a set clock). The fireworks fly the way the
website's do. Phone, address bar and finger are drawn in `film.js`.

Only facts from the site: the countdown ends at midnight with fireworks that write 2027; the code
NEW YEAR 2027 takes 70 % off the normal price until 01.01.2027, 23:59; standing 8,97 € instead of 29,90 €,
VIP 13,50 € instead of 45,00 €; one tap on „Code einlösen“ puts it into the prices of the shop; 13 cities,
06.08. to 23.10.2027. What the tickets cost without the code (half price) is on the ticket and in the
picture. Partner logos are not in the picture.

Voice: „Säwen, Tour 2027“ (`audio/vo/tour_adam.mp3`) and „Säwen Punkt E-U“ (`audio/vo/fanbox_adam.mp3`),
both takes from earlier films. The rest is told by the words on screen.

| Beats | Picture | Sound |
|---|---|---|
| 0–4 | Night over the crowd. MITTERNACHT AUF ZAEVEN.EU is there from frame 0. Sheets 3, 2, 1, 0 are torn free, one per beat; the sparkler laps the calendar. Light breaks through the 0 | a kick and a rip per sheet, half a beat of silence |
| 4–8 | The 0 bursts, five shells open, sparks write 2027 into the sky (b4.5); four paper numbers slam over it (b7 to b7.75) | drop, shells, four thuds |
| 8–11.6 | FROHES (b8) NEUES JAHR! (b9), confetti out of the crowd (b8, b9.5) | stabs, shells |
| 11.6–12.5 | A torn roll of gold foil runs up over the frame | paper |
| 12.5–20 | The sheet of 1 January (b12.5): NUR NOCH (b13) HEUTE! (b14). It makes room for 70 % (b16) AUF DEN NORMALPREIS (b17) MIT DIESEM CODE: (b18.5) | stabs, impact |
| 20–23.2 | The page tears down the middle; behind it the real ticket on the phone, close. The eleven letters of the code land one by one | a scale, one note per letter |
| 23.2–27.7 | A swipe to the prices: 29,90 € is struck out, 8,97 € lands (b25); 45,00 € is struck out, 13,50 € lands (b27) | click, stroke, thud, coins, twice |
| 27.7–33 | Back to the whole phone. EINMAL TIPPEN, (b28.5), the finger taps „Code einlösen“ (b30), confetti, the page runs to the shop, RABATT IST DRIN. (b31), a pen circles 8,97 € | tap, coins |
| 33–36 | NUR BIS HEUTE, (b33) 23:59 UHR! (b34) | ticking, half a beat of silence |
| 36–48 | Night and fireworks again. The torn tour poster (b36), 13 STÄDTE · 06.08. BIS 23.10.2027 (b39), ZAEVEN.EU (b40), sticker 70 % NUR HEUTE (b42) | drop, voice b36.75 and b43.75, last stab b46 |

Safe area: everything that must be read sits between y 211 and 1498; below y 900 also left of x 930.
The logo on the poster stays uncovered.

## Render it again

1. Start the website's local server with `DEV_NOW` on 01.01.2027, then `node tools/export_site.cjs`
   (only if the site has changed; the pictures are in `assets/img/`).
2. `uv run audio/score.py` for music, voice and `beats.json`. It borrows its instruments from the
   countdown film's `audio/score.py`.
3. sfx, mix and render with the motion-reel scripts. The film is a pure function of time (`window.seek`).
