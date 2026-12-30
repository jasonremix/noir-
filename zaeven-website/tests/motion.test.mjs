// The animations: when it is Christmas on the website, and that everything that moves can be stopped.
// How it looks is checked in the browser. Here motion.js only gets as much of a page as it needs to load.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { TOUR } from "../public/assets/js/tour-data.js";

Object.assign(globalThis, { document: { documentElement: {} }, matchMedia: () => ({ matches: false }) });
const { christmasAt } = await import("../public/assets/js/motion.js");

const read = (file) => readFile(new URL(`../public/${file}`, import.meta.url), "utf8");
const css = (await read("assets/css/site.css")).replace(/\/\*[\s\S]*?\*\//g, "");
const motion = await read("assets/js/motion.js");

// all rules as [selector, declarations, @media around them]
function rules(text, media = "") {
  const out = [];
  for (let i = 0; i < text.length; ) {
    const open = text.indexOf("{", i);
    if (open < 0) break;
    let depth = 1;
    let end = open + 1;
    for (; depth; end++) depth += { "{": 1, "}": -1 }[text[end]] || 0;
    const head = text.slice(i, open).split(";").pop().trim();
    const body = text.slice(open + 1, end - 1);
    if (/^@(media|supports|container)/.test(head)) out.push(...rules(body, `${media} ${head}`));
    else if (!head.startsWith("@")) out.push([head, body, media]);
    i = end;
  }
  return out;
}
const RULES = rules(css);

test("Christmas: from its first to its last second, German time, and over before the Silvester special", () => {
  assert.equal(christmasAt(Date.parse(TOUR.christmas.start) - 1), false);
  assert.equal(christmasAt(Date.parse(TOUR.christmas.start)), true);
  assert.equal(christmasAt(Date.parse("2026-12-24T18:00:00+01:00")), true);
  assert.equal(christmasAt(Date.parse("2026-12-26T23:59:59+01:00")), true);
  assert.equal(christmasAt(Date.parse("2026-12-27T00:00:00+01:00")), false);
  assert.equal(christmasAt(Date.now(), null), false, "christmas: null switches it off");
  assert.ok(Date.parse(TOUR.christmas.until) < Date.parse(TOUR.special.start), "snow and fireworks never at the same time");
});

test("animations: the choice made with the switch counts, and without one the setting of the device", async () => {
  const moves = async ({ calm, chosen }) => {
    globalThis.matchMedia = () => ({ matches: calm });
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: () => chosen } });
    return (await import(`../public/assets/js/motion.js?calm=${calm}&chosen=${chosen}`)).moving();
  };
  assert.equal(await moves({ calm: false, chosen: null }), true);
  assert.equal(await moves({ calm: true, chosen: null }), false, "the device asks for less motion");
  assert.equal(await moves({ calm: true, chosen: "an" }), true, "but this person tapped on \"Animationen abspielen\"");
  assert.equal(await moves({ calm: false, chosen: "aus" }), false);
  assert.equal(await moves({ calm: true, chosen: "aus" }), false);
});

test("animations: snow and fireworks at the top of the page wait until it has loaded", async () => {
  const { later } = await import("../public/assets/js/motion.js");
  const pause = () => new Promise((r) => setTimeout(r, 260));
  let loaded;
  let ran = 0;
  Object.assign(globalThis, { window: {}, addEventListener: (type, fn) => type === "load" && (loaded = fn) });
  document.readyState = "interactive";
  later(() => ran++);
  await pause();
  assert.equal(ran, 0);
  loaded();
  await pause();
  assert.equal(ran, 1);
  document.readyState = "complete";
  later(() => ran++);
  await pause();
  assert.equal(ran, 2, "already loaded: nothing to wait for");
  assert.match(motion, /later\(\(\) => snow\(/);
  assert.match(await read("assets/js/app.js"), /once\("fireworks", \(\) => later\(/);
});

test("animations: whatever runs without end stops with the switch and with reduced motion", () => {
  const endless = RULES.filter(([, body]) => /animation[^;]*\binfinite\b/.test(body));
  assert.ok(endless.length > 4);
  for (const [selector, , media] of endless) {
    if (selector === ".spinner") continue; // shows that something is loading; slower with reduced motion
    const parts = selector.split(/,(?![^(]*\))/);
    assert.ok(parts.every((s) => s.trim().startsWith(".is-moving ")), `${media} ${selector}`);
  }
});

test("animations: nothing starts by itself for people who asked their device for less motion", () => {
  for (const [selector, body, media] of RULES) {
    if (!/(^|[;\s])animation(-name)?:/.test(body) || selector === ".spinner") continue;
    assert.ok(/\.is-moving|\.is-new/.test(selector) || /prefers-reduced-motion: no-preference/.test(media), selector);
  }
});

test("animations: what flies past the edge of the window is cut off there and never widens the page", () => {
  for (const box of [".hero", ".vip", ".special__sky", ".gw", ".nye"]) {
    assert.ok(RULES.some(([selector, body]) => selector === box && /overflow(-x)?: (clip|hidden)/.test(body)), box);
  }
});

test("animations: every one that is used exists, and no selector the browser throws away", () => {
  const known = new Set([...css.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]));
  for (const [selector, body] of RULES) {
    assert.doesNotMatch(selector, /:is\([^)]*::/, "::before and ::after are not allowed inside :is()");
    for (const [, value] of body.matchAll(/(?:^|[;\s])animation:\s*([^;]+)/g)) {
      for (const one of value.split(/,(?![^(]*\))/)) assert.ok(one.trim() === "none" || one.trim().split(/\s+/).some((w) => known.has(w)), `${selector} { animation: ${value} }`);
    }
  }
});

test("the fireworks can write every word of the midnight shows: a sign without strokes would just be missing", async () => {
  const strokes = motion.slice(motion.indexOf("const STROKES = {"), motion.indexOf("const GAP"));
  const known = new Set([...strokes.matchAll(/^  "?(.)"?: \[/gm)].map((m) => m[1]));
  const app = await read("assets/js/app.js");
  assert.match(app, /String\(TOUR\.birthday\.age\)\][\s\S]*`\$\{special\.percent\} %`/, "the words below are the ones of the shows");
  assert.match(await read("assets/js/countdown.js"), /text: String\(year\)/, "and the one of the countdown");
  for (const word of [String(TOUR.newYear.year), String(TOUR.birthday.age), `${TOUR.special.percent} %`]) {
    for (const sign of word.replaceAll(" ", "")) assert.ok(known.has(sign), `„${word}“: ${sign}`);
  }
});

test("animations: start page and giveaway have the switch, and it only shows when the script can use it", async () => {
  for (const file of ["index.html", "gewinnspiel.html"]) {
    const html = await read(file);
    assert.match(html, /<button class="motion-switch" type="button" data-motion-switch hidden>Animationen anhalten<\/button>/, file);
  }
  const key = motion.match(/KEY = "([^"]+)"/)[1];
  assert.equal(key, "zaeven-animationen");
  assert.match(await read("datenschutz.html"), /Animationen anhältst/, "the privacy notice says that the browser remembers this");
});
