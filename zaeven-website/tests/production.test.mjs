import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

// Checks the Music Production page (public/music-production.html) against the offer.
// If packages, prices or services change, change them here AND on the page.
const PACKAGES = [
  ["01", "Songwriting", "199 €", ["Individuelle Songtexte", "Songstruktur", "Refrain und Hookline", "Kreative Textentwicklung", "Individuelle Abstimmung"]],
  ["02", "Beat Production", "249 €", ["Individuelle Beatproduktion", "Instrumentalgestaltung", "Arrangement", "Soundauswahl", "Individuelle Klanggestaltung"]],
  ["03", "Mixing & Mastering", "149 €", ["Professionelles Mixing", "Mastering", "Klangoptimierung", "Lautheitsanpassung", "WAV- und MP3-Dateien"]],
  ["04", "Full Song Production", "399 €", ["Individuelles Instrumental", "Arrangement", "Sounddesign", "Mixing", "Mastering", "Zwei Korrekturrunden", "WAV- und MP3-Dateien"]],
  ["05", "Artist Production", "799 €", ["Künstlerische Betreuung", "Songkonzept", "Individuelle Musikproduktion", "Soundentwicklung", "Mixing und Mastering", "Künstlerische Beratung"]],
  ["06", "Release Package", "999 €", ["Songproduktion", "Mixing und Mastering", "Releasevorbereitung", "Coverkonzept", "Veröffentlichungsplanung", "Unterstützung bei digitaler Veröffentlichung"]],
  ["07", "Complete Artist Package", "1.499 €", ["Ganzheitliche Künstlerproduktion", "Songentwicklung", "Individuelle Musikproduktion", "Mixing und Mastering", "Künstlerbranding", "Releaseplanung", "Künstlerische Betreuung"]],
];

const read = (file) => readFileSync(new URL(`../public/${file}`, import.meta.url), "utf8");
const text = (html) => html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ").trim();
const page = read("music-production.html");
const tagOf = (name) => page.match(new RegExp(`<(?:input|select|textarea)[^>]*name="${name}"[^>]*>`))?.[0] ?? "";

test("music production: seven packages with the agreed prices and services", () => {
  const cards = page.split('<li class="package').slice(1).map((chunk) => chunk.split("</ol>")[0]);
  const found = cards.map((card) => [
    card.match(/class="package__num">(.*?)</)?.[1],
    text(card.match(/class="package__name">(.*?)</)?.[1] ?? ""),
    text(card.match(/class="package__price">(.*?)</)?.[1] ?? ""),
    [...(card.match(/class="package__list">([\s\S]*?)<\/ul>/)?.[1] ?? "").matchAll(/<li>(.*?)<\/li>/g)].map((m) => text(m[1])),
  ]);
  assert.deepEqual(found, PACKAGES);
  cards.forEach((card, i) => assert.match(card, new RegExp(`data-pick="${PACKAGES[i][0]}"`), `card ${i + 1} picks its own package`));
  assert.match(cards[3], /^ package--pick"[\s\S]*package__badge/, "04 is highlighted");
  assert.match(cards[6], /^ package--premium"[\s\S]*package__badge">Premium/, "07 is the premium card");
});

test("music production: the form offers the same seven packages, and no other prices appear", () => {
  const options = [...page.matchAll(/<option>(.*?)<\/option>/g)].map((m) => text(m[1]));
  assert.deepEqual(options, PACKAGES.map(([num, name, price]) => `${num} ${name} · ${price}`));
  const prices = new Set(PACKAGES.map(([, , price]) => price));
  const amounts = [...text(page).matchAll(/\d{1,3}(?:\.\d{3})* ?€/g)].map((m) => m[0].replace(/ ?€/, " €"));
  for (const amount of amounts) assert.ok(prices.has(amount), `unexpected price on the page: ${amount} (no invented shipping costs)`);
});

test("music production: inquiry form goes to Netlify Forms with all required fields, no payment", () => {
  assert.match(page, /<form[^>]*name="musikproduktion"[^>]*method="POST"[^>]*action="\/anfrage-danke\.html"[^>]*data-netlify="true"[^>]*netlify-honeypot="website"/);
  assert.match(page, /<input type="hidden" name="form-name" value="musikproduktion">/);
  assert.ok(existsSync(new URL("../public/anfrage-danke.html", import.meta.url)), "thank-you page exists");
  for (const name of ["vorname", "nachname", "email", "paket", "projekt", "vertrag", "alter", "bedingungen", "datenschutz"]) {
    assert.match(tagOf(name), /\srequired[\s>]/, `${name} is required`);
  }
  assert.ok(tagOf("kuenstlername"), "artist name field");
  assert.ok(tagOf("vertreter_name") && tagOf("vertreter_email"), "fields for the legal guardians");
  const contract = [...page.matchAll(/name="vertrag" value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(contract, ["Digital", "Per Post (Zusatzleistung)", "Per Post mit Rückversand des unterschriebenen Originals (Zusatzleistung)"]);
  assert.match(text(page), /noch keine verbindliche Buchung/);
  assert.doesNotMatch(page, /checkout|stripe/i, "no payment on this page");
});

test("music production: linked from the homepage menu, Summer Records logo, privacy section", () => {
  const home = read("index.html");
  assert.match(home.match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0], /href="\/music-production\.html">Music Production</);
  assert.match(home, /footer-logos__label" src="\/assets\/img\/summer-records\.webp" alt="Summer Records"/);
  assert.ok(existsSync(new URL("../public/assets/img/summer-records.webp", import.meta.url)));
  assert.match(read("datenschutz.html"), /<h2 id="produktion">/);
  assert.match(page, /href="\/datenschutz\.html#produktion"/);
});
