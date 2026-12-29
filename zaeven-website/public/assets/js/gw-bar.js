// The giveaway strip at the very top of the home page. This little script stands right behind it and runs while the page
// is still being built, so that nothing below the strip jumps. app.js does the rest, with the clock of the server.
(() => {
  const bar = document.currentScript.previousElementSibling;
  const t = Date.now();
  // outside of the giveaway the strip is gone before anything below it is painted
  bar.hidden = t < Date.parse(bar.dataset.from) || t >= Date.parse(bar.dataset.until);
  // the spare font is wider: until the real one is there, the text stays on its lines
  bar.classList.add("is-loading");
  document.fonts.load('700 1em "Barlow Condensed"').finally(() => bar.classList.remove("is-loading"));
})();
