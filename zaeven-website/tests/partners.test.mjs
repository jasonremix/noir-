// The section "Partner" on the start page. The logos belong to other companies: they are shown exactly as they came.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (f) => readFile(new URL(`../public/${f}`, import.meta.url), "utf8");
const section = (await read("index.html")).match(/<section[^>]*id="partner"[\s\S]*?<\/section>/)?.[0] ?? "";
const cards = [...section.matchAll(/<a class="partner"[\s\S]*?<\/a>/g)].map((m) => m[0]);

test("partners: every logo has a name, lies on our own server and leads to the company in a new tab", () => {
  assert.deepEqual(cards.map((c) => c.match(/ alt="([^"]+)"/)?.[1]), ["NordVPN", "pick’em"]);
  for (const c of cards) {
    // "sponsored" tells search engines that it is not an ordinary recommendation
    assert.match(c, /^<a class="partner" href="https:\/\/[^"]+" target="_blank" rel="noopener sponsored">/);
    assert.match(c, /<img [^>]*src="\/assets\/img\/partner-[\w-]+\.webp" [^>]*width="\d+" height="\d+" loading="lazy">/);
    assert.match(c, /\(neuer Tab\)/);
  }
});

test("partners: paper and tape may be crooked, the logos stand straight and keep their colours (rule of NordVPN)", async () => {
  const rules = [...(await read("assets/css/site.css")).matchAll(/([^{}]*\.partner[^{}]*)\{([^{}]*)\}/g)];
  assert.ok(rules.length);
  for (const [, selector, body] of rules.filter(([, s]) => !/::(before|after)/.test(s))) {
    assert.doesNotMatch(body, /rotate|skew|matrix|hue|grayscale|invert|sepia|blend/, selector.trim());
  }
});
