// The fan box is only a maybe so far. The page, the bot and the newsletter must say the same about it, without a price,
// a date or contents that nobody has decided.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { TOUR } from "../public/assets/js/tour-data.js";
import { reply } from "../public/assets/js/support-answers.js";
import { ISSUES, renderIssue } from "../netlify/lib/newsletter-content.mjs";
import { PUBLIC } from "../tools/seiten.mjs";

const NAME = "ZAEVEN Fanbox 2027";
const mails = () => ["willkommen", "silvester-special-2026"].map((id) => {
  const c = { now: Date.parse("2026-12-25T17:00:00+01:00"), presaleOpen: true, presaleText: "", daysUntil: () => 200, status: () => "" };
  return renderIssue(ISSUES.find((i) => i.id === id), c).blocks.map((b) => b.p).filter(Boolean);
});
const without = (fn) => {
  const name = TOUR.fanbox;
  TOUR.fanbox = "";
  try { fn(); } finally { TOUR.fanbox = name; }
};

test("fan box: the page, the bot and the newsletter announce the same maybe, and nothing made up", async () => {
  assert.equal(TOUR.fanbox, NAME);
  const html = await readFile(new URL("index.html", PUBLIC), "utf8");
  const section = html.match(/<section class="section fanbox" id="fanbox"[^>]+data-fanbox>[\s\S]*?<\/section>/)[0];
  const page = section.replace(/<!--[\s\S]*?-->|<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  assert.ok(page.startsWith(NAME), page);
  assert.match(section, /<div class="fanbox__art" aria-hidden="true"/, "the drawing repeats the text, nobody has to listen to it twice");

  const said = [page, reply("Was ist die Fanbox?").text.join(" "), ...mails().map((texts) => texts.filter((p) => p.includes("Fanbox")).join(" "))];
  for (const text of said) {
    assert.match(text, /vielleicht gibt es bald/i);
    assert.match(text, /limitiert auf der Tour/);
    assert.doesNotMatch(text.replaceAll(NAME, ""), /\d|€/, "no price, date or number");
  }
});

test("fan box: a question about it never gets the price or the date of a ticket", () => {
  for (const question of ["Was kostet die Fanbox?", "wann kommt die fan-box", "Was kostet die Fanbox und wann kommt sie?", "was ist in der box drin", "kann ich die fanbox kaufen", "fanbocks"]) {
    assert.deepEqual(reply(question).ids, ["fanbox"], question);
  }
  assert.deepEqual(reply("Gibt es Merch?").chips, ["Was ist die Fanbox?"]);
});

test("fan box: without a name nobody announces it any more", () => without(() => {
  assert.match(reply("Was ist die Fanbox?").text.join(" "), /nicht angekündigt/);
  assert.deepEqual(reply("Gibt es Merch?").chips, []);
  for (const texts of mails()) assert.ok(!texts.some((p) => /fanbox/i.test(p)));
}));
