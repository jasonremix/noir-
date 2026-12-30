// New Year's Eve: the whole website in gold, the countdown from 10 to 0, and that it can be watched again afterwards.
// How it looks is checked in the browser. Here: does it happen at the right second, and is everything there for it?
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import { TOUR, isGoldTime, yearPhase } from "../public/assets/js/tour-data.js";
import { SEITEN, PUBLIC } from "../tools/seiten.mjs";

globalThis.document = { documentElement: {} };
const { numberAt, clockText } = await import("../public/assets/js/newyear.js");

const NY = TOUR.newYear;
const read = (file) => readFile(new URL(file, PUBLIC), "utf8");
const goldJs = await read("assets/js/gold.js");
const newyear = await read("assets/js/newyear.js");
const countdown = await read("assets/js/countdown.js");
const css = await read("assets/css/site.css");
const GOLD = JSON.parse(newyear.match(/const GOLD = (\[[^\]]+\])/)[1]).map((name) => `gold-${name}`);

// gold.js runs before anything can be seen. Is the page golden at this time, under this address?
function goldAt(t, search = "") {
  const classes = new Set();
  const bar = { content: "lila" };
  class Clock extends Date { static now() { return t; } }
  new Function("document", "location", "Date", goldJs)({ documentElement: { classList: classes }, querySelector: () => bar }, { search }, Clock);
  assert.equal(bar.content !== "lila", classes.has("is-gold"), "the bar of the phone has the colour of the page");
  return classes.has("is-gold");
}

test("gold: from 31.12., 0 Uhr, to 01.01., 23:59 Uhr, German time, and both files say the same", () => {
  for (const [iso, gold] of [
    ["2026-12-30T23:59:59.999+01:00", false], ["2026-12-31T00:00:00+01:00", true], ["2026-12-31T23:50:00+01:00", true],
    ["2027-01-01T00:00:00+01:00", true], ["2027-01-01T23:59:59.999+01:00", true], ["2027-01-02T00:00:00+01:00", false], ["2027-12-31T12:00:00+01:00", false],
  ]) {
    assert.equal(isGoldTime(Date.parse(iso)), gold, `tour-data.js ${iso}`);
    assert.equal(goldAt(Date.parse(iso)), gold, `gold.js ${iso}`);
  }
  assert.ok(goldJs.includes(`from = "${NY.gold}"`) && goldJs.includes(`until = "${NY.until}"`), "gold.js has the times of the tour data");
  assert.equal(isGoldTime(Date.parse(NY.gold), null), false, "newYear: null switches it off");
});

test("gold: can be looked at before under its own address, and only there", () => {
  const before = Date.parse("2026-12-30T12:00:00+01:00");
  for (const kind of ["gold", "silvester", "countdown", "mitternacht"]) {
    assert.equal(goldAt(before, `?vorschau=${kind}`), true, kind);
    assert.ok(newyear.includes(`?vorschau=${kind}`), `${kind} is explained in newyear.js`);
  }
  for (const search of ["", "?vorschau=weihnachten", "?vorschau=goldig", "?show=hamburg", "?x=vorschau=gold"]) assert.equal(goldAt(before, search), false, search);
});

test("gold: every page of the website has it from the first moment, tickets and the internal pages stay as they are", async () => {
  const pages = (await readdir(PUBLIC)).filter((f) => f.endsWith(".html"));
  for (const page of pages) {
    const head = (await read(page)).split("</head>")[0];
    const at = head.indexOf('<script src="/assets/js/gold.js"></script>');
    if (page === "ticket.html" || !SEITEN.includes(page)) { assert.equal(at, -1, page); continue; }
    assert.ok(at > 0 && at < head.indexOf('rel="stylesheet"'), `${page}: before the stylesheet, or the page is purple for a moment`);
    assert.ok(head.indexOf('name="theme-color"') < at, `${page}: gold.js changes the colour of the bar, so that has to come first`);
  }
});

test("gold: every golden picture exists and is loaded before the page changes its look", async () => {
  for (const name of GOLD) assert.ok(existsSync(new URL(`assets/img/${name}`, PUBLIC)), name);
  const used = [...css.matchAll(/url\("\.\.\/img\/(gold-[^"]+)"\)/g)].map((m) => m[1]);
  assert.ok(used.length > 10);
  for (const page of SEITEN) {
    const html = await read(page);
    for (const [tag, url] of html.matchAll(/<\w+[^>]*\sdata-gold="([^"]*)"[^>]*>/g)) {
      assert.match(url, /^\/assets\/img\/gold-/, tag);
      assert.match(tag, /\s(src|href)="\/assets\/img\//, `${page}: ${tag} has a picture to swap`);
      used.push(url.split("/").pop());
    }
  }
  assert.deepEqual([...new Set(used)].filter((name) => !GOLD.includes(name)), [], "missing in GOLD in newyear.js");
  assert.deepEqual(GOLD.filter((name) => !used.includes(name)), [], "nobody needs these");
});

test("countdown: the last ten minutes of the year, while the website is golden", () => {
  const [gold, start, midnight, until] = [NY.gold, NY.countdown, NY.midnight, NY.until].map(Date.parse);
  assert.equal(midnight, Date.parse(`${NY.year}-01-01T00:00:00+01:00`), "midnight in Germany");
  assert.equal(midnight - start, 10 * 6e4, "it counts from 10 to 0");
  assert.ok(gold < start && midnight < until);
  assert.equal(yearPhase(start - 1), "before");
  assert.equal(yearPhase(start), "count");
  assert.equal(yearPhase(midnight - 1), "count");
  assert.equal(yearPhase(midnight), "over");
  assert.equal(yearPhase(Date.parse("2028-06-01T12:00:00+02:00")), "over", "it can be watched again for good");
  assert.equal(yearPhase(midnight, null), "off");
});

test("countdown: one sheet a minute from 10 to 1, then one a second from 10 to 0", () => {
  const seen = [];
  for (let left = 600; left >= 0; left--) {
    const n = numberAt(left * 1000);
    if (seen.at(-1)?.n === n) seen.at(-1).seconds += 1;
    else seen.push({ n, seconds: 1 });
  }
  assert.deepEqual(seen.map((s) => s.n), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  assert.deepEqual(seen.map((s) => s.seconds), [60, 60, 60, 60, 60, 60, 60, 60, 60, 50, ...Array(11).fill(1)]);
  assert.equal(numberAt(1), 1, "0 is not shown a moment too early");
  assert.equal(numberAt(0), 0);
  assert.equal(numberAt(-5000), 0);
  assert.deepEqual([600e3, 599_999, 60e3, 59_000, 10e3, 1, 0, -1].map(clockText), ["10:00", "10:00", "1:00", "0:59", "0:10", "0:01", "0:00", "0:00"]);
});

test("countdown: there is a sheet for every number, and each has its look in the stylesheet", () => {
  const sheets = JSON.parse(countdown.match(/const SHEETS = (\[\[[\s\S]*?\]\]);/)[1]);
  assert.equal(sheets.length, 11);
  for (const [paper, letters] of sheets) {
    assert.ok(css.includes(`.nye__num--${letters} {`), letters);
    assert.ok(paper === "cream" || css.includes(`.nye__sheet--${paper} .nye__face {`), paper); // cream is the paper of the sheet itself
  }
  assert.equal(new Set(sheets.map(String)).size, 11, "no two are the same");
});

test("countdown and chat: the page behind them stands still, and its header stays at the top", () => {
  // The body has overflow-x: hidden. If the html element gets an overflow of its own, the body turns into a scroll area of
  // its own, and the sticky header lets go: on a scrolled page it is gone. So the body is what gets locked.
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const locked = rules.filter(([, , body]) => /overflow:\s*hidden/.test(body)).map(([, sel]) => sel.trim());
  assert.deepEqual(locked.filter((sel) => /^(html|:root|body|\.has-chat|\.is-gold$)/.test(sel)), [".has-chat body", "body:has(> .nye[open])"]);
});

test("countdown: announced before, and afterwards every page leads to it", async () => {
  const home = await read("index.html");
  for (const part of ["data-nye-when", "data-nye-text", "data-nye-open", "data-nye-photo"]) assert.ok(home.includes(part), part);
  for (const [tag] of home.matchAll(/<[^>]*\sdata-nye(?:-open)?(?=[\s>])[^>]*>/g)) assert.match(tag, /\shidden/, `${tag}: only appears when the script knows what time it is`);
  assert.match(home, /<section [^>]*id="countdown"[^>]*data-nye hidden>/);
  for (const page of SEITEN) assert.match(await read(page), /<li data-nye-link hidden><a href="\/?#countdown">Silvester-Countdown<\/a><\/li>/, page);
  assert.match(await readFile(new URL("../netlify.toml", PUBLIC), "utf8"), /from = "\/countdown"\s+to = "\/#countdown"\s+status = 302/);
  for (const text of home.matchAll(/Countdown (?:ins Jahr )?(20\d\d)/g)) assert.equal(text[1], String(NY.year), text[0]);
});
