// Kollabos on the home page: excerpts of lyric videos. Each one has a big play button; after a tap the browser's own
// controls take over (pause, volume, full screen). Only one plays at a time, and nothing is loaded before the tap.
// Without this script the browser's controls are there from the start.
const clips = [...document.querySelectorAll("[data-clip]")].map((el) => ({
  media: el.querySelector("video"),
  button: el.querySelector("button"),
}));

function rest({ media, button }) {
  media.pause();
  media.controls = false;
  button.hidden = false;
}

for (const clip of clips) {
  const { media, button } = clip;
  rest(clip);
  button.addEventListener("click", () => {
    button.hidden = true;
    media.controls = true;
    media.focus({ preventScroll: true });
    media.play().catch(() => rest(clip)); // no connection: the button comes back
  });
  media.addEventListener("play", () => clips.forEach((other) => other !== clip && !other.media.paused && rest(other)));
  media.addEventListener("ended", () => {
    const focused = document.activeElement === media;
    rest(clip);
    media.load(); // back to the picture it started with
    if (focused) button.focus({ preventScroll: true });
  });
}
