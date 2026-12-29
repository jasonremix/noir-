// The HTML pages: same header and footer everywhere, no dead links, and what the deploy build does to them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, mkdtemp, mkdir, copyFile, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { TOUR, formatDate } from "../public/assets/js/tour-data.js";
import { SEITEN, einsetzen, PUBLIC } from "../tools/seiten.mjs";
import { prepareDeploy, prepareHtml, adresse, robots, MIT_PRUEFSUMME } from "../tools/prepare-deploy.mjs";

const INTERN = ["einlass.html", "gewinnspiel-admin.html"]; // no menu on purpose
const files = (await readdir(PUBLIC)).filter((f) => f.endsWith(".html"));
const pages = Object.fromEntries(await Promise.all(files.map(async (f) => [f, await readFile(new URL(f, PUBLIC), "utf8")])));
const css = await readFile(new URL("assets/css/site.css", PUBLIC), "utf8");
const toml = await readFile(new URL("../netlify.toml", PUBLIC), "utf8");
const shortLinks = [...toml.matchAll(/^\s*from = "([^"]+)"/gm)].map((m) => m[1]);
const ids = (html) => [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);

test("pages: header and footer are up to date everywhere (otherwise: npm run seiten)", () => {
  assert.deepEqual(files.filter((f) => !INTERN.includes(f)).sort(), [...SEITEN].sort(), "every public page is in SEITEN");
  for (const f of SEITEN) assert.ok(einsetzen(pages[f], f) === pages[f], f);
});

test("pages: every internal link, picture and script exists, with its anchor", () => {
  const dead = [];
  for (const [f, html] of Object.entries(pages)) {
    for (const [, url] of html.matchAll(/\s(?:href|src|action)="([/#][^"]*)"/g)) {
      const { pathname, hash } = new URL(url, `https://zaeven.example/${f}`);
      const target = pathname === "/" ? "index.html" : decodeURIComponent(pathname.slice(1));
      if (!existsSync(new URL(target, PUBLIC))) {
        if (!shortLinks.includes(pathname)) dead.push(`${f}: ${url}`);
      } else if (hash && !url.startsWith("#logo-path") && !(pages[target] && ids(pages[target]).includes(hash.slice(1)))) {
        dead.push(`${f}: ${url} (no such anchor)`);
      }
    }
  }
  for (const [, url] of css.matchAll(/url\("([^"#)]+)"\)/g)) {
    if (!url.startsWith("data:") && !existsSync(new URL(url, new URL("assets/css/", PUBLIC)))) dead.push(`site.css: ${url}`);
  }
  assert.deepEqual(dead, []);
});

test("pages: the basics on every page", () => {
  for (const [f, html] of Object.entries(pages)) {
    assert.match(html, /^<!DOCTYPE html>\s*<html lang="de">/i, f);
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1">/, f);
    assert.match(html, /<title>[^<]{8,}<\/title>/, f);
    assert.match(html, /<h1[\s>]/, `${f}: headline`);
    assert.match(html, /<main id="main"/, `${f}: target of the skip link`);
    const all = ids(html);
    assert.deepEqual(all.filter((id, i) => all.indexOf(id) !== i), [], `${f}: every id once`);
    for (const [tag] of html.matchAll(/<img\b[^>]*>/g)) assert.match(tag, /\salt="/, `${f}: ${tag}`);
    // the Content-Security-Policy in netlify.toml only allows script files of our own
    assert.doesNotMatch(html.replace(/<script (type="module" )?src="\/assets\/js\/[\w-]+\.js"><\/script>/g, ""), /<script/i, `${f}: no inline script`);
    assert.doesNotMatch(html, /<[^>]+\son\w+="/i, `${f}: no inline event handler`);
    for (const [tag] of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) assert.match(tag, /rel="[^"]*noopener/, `${f}: ${tag}`);
  }
});

test("pages: the website icon is there for every browser, the iPhone home screen and Google (which takes no SVG)", async () => {
  const links = `
  <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
  <link rel="icon" href="/icon-192.png" type="image/png" sizes="192x192">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">
`;
  assert.deepEqual(files.filter((f) => !pages[f].includes(links)), [], "pages without these three lines");
  const ico = await readFile(new URL("favicon.ico", PUBLIC));
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2)], [0, 1], "a real ICO file");
  assert.deepEqual(Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + 16 * i]), [16, 32, 48]);
  for (const [file, size] of [["icon-192.png", 192], ["apple-touch-icon.png", 180]]) {
    const png = await readFile(new URL(file, PUBLIC));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], file);
    assert.equal(png[25], 2, `${file}: no transparency, the iPhone would fill it with black`);
  }
});

test("stylesheet: no rule inside another one (iPhones before iOS 16.5 drop parts of such a block)", () => {
  const plain = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"[^"]*"/g, '""');
  const open = [];
  let from = 0;
  for (const { 0: sign, index } of plain.matchAll(/[{};]/g)) {
    const head = plain.slice(from, index).trim();
    from = index + 1;
    if (sign === "}") open.pop();
    if (sign !== "{") continue;
    assert.ok(open.every((outer) => outer.startsWith("@")), `${head} is inside ${open.at(-1)}`);
    open.push(head);
  }
  assert.deepEqual(open, [], "every block is closed");
});

test("pages: the menu button has a name on every phone, also where only its three bars are left", () => {
  const rules = [...css.matchAll(/([^{}]*\.nav-toggle__label[^{}]*)\{([^}]*)\}/g)];
  assert.ok(rules.length, "small phones: the word is hidden from sight");
  for (const [, selector, body] of rules) assert.doesNotMatch(body, /display:\s*none|visibility:\s*hidden/, `${selector.trim()}: screen readers would only say "button"`);
  for (const f of SEITEN) assert.match(pages[f], /<button class="nav-toggle"[^>]*>[\s\S]*?<span class="nav-toggle__label">Menü<\/span>/, f);
});

test("pages: whoever comes back from Stripe with the back button can pay again", async () => {
  // The browser then shows the page exactly as it was left, with the button still off ("Kasse wird geöffnet …").
  const dir = new URL("assets/js/", PUBLIC);
  let found = 0;
  for (const f of (await readdir(dir)).filter((f) => f.endsWith(".js"))) {
    const js = await readFile(new URL(f, dir), "utf8");
    if (!/location\.(href = url|assign\(url\))/.test(js)) continue;
    found++;
    assert.match(js, /addEventListener\("pageshow", (async )?\(e\) => \{\s*if \(!?e\.persisted/, f);
  }
  assert.equal(found, 2, "ticket shop and music packages");
});

test("pages: shop, thank-you page and booking also work where the browser stores nothing (all cookies blocked)", async () => {
  const forbidden = { get() { throw new DOMException("The operation is insecure.", "SecurityError"); }, configurable: true };
  Object.defineProperty(globalThis, "localStorage", forbidden);
  Object.defineProperty(globalThis, "sessionStorage", forbidden);
  const { local, session } = await import("../public/assets/js/storage.js?blocked");
  for (const box of [local, session]) {
    assert.equal(box.get("cart"), null);
    box.set("cart", "[1]");
    assert.equal(box.get("cart"), "[1]", "kept as long as the page is open");
    box.remove("cart");
    assert.equal(box.get("cart"), null);
  }
  const real = new Map();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k) => real.get(k) ?? null, setItem: (k, v) => real.set(k, v), removeItem: (k) => real.delete(k) } });
  const works = (await import("../public/assets/js/storage.js?works")).local;
  works.set("cart", "[2]");
  assert.equal(real.get("cart"), "[2]");
  real.delete("cart"); // bought in another tab
  assert.equal(works.get("cart"), null, "the real storage counts, not a copy");
  for (const f of ["app.js", "pages.js", "production.js"]) {
    assert.doesNotMatch(await readFile(new URL(`assets/js/${f}`, PUBLIC), "utf8"), /\b(local|session)Storage\b/, `${f}: only through storage.js`);
  }
});

// The seconds a video lasts, from its header ("mvhd": time scale and length).
function seconds(mp4) {
  const at = mp4.indexOf("mvhd") + 4;
  assert.ok(at > 4, "is an MP4 file");
  return mp4[at] === 1 ? Number(mp4.readBigUInt64BE(at + 24)) / mp4.readUInt32BE(at + 20) : mp4.readUInt32BE(at + 16) / mp4.readUInt32BE(at + 12);
}

test("Kollabos: every video is a short excerpt (the repository is public), with picture, button and the right length", async () => {
  const clips = pages["index.html"].match(/<li class="clip"[\s\S]*?<\/li>/g);
  assert.ok(clips.length >= 3);
  for (const clip of clips) {
    const title = clip.match(/class="clip__title">([^<]+)</)[1];
    const length = seconds(await readFile(new URL(`.${clip.match(/<video src="([^"]+)"/)[1]}`, PUBLIC)));
    assert.ok(length <= 60, `${title}: ${length} s is too long for an excerpt`);
    const [, min, sec] = clip.match(/(\d):(\d\d)<\/p>/);
    assert.equal(Number(min) * 60 + Number(sec), Math.floor(length), `${title}: the length on the page`);
    assert.ok(existsSync(new URL(`.${clip.match(/ poster="([^"]+)"/)[1]}`, PUBLIC)), `${title}: picture`);
    assert.match(clip, /<video[^>]+ controls playsinline preload="none">/, `${title}: nothing loads before the tap, and it plays without JavaScript`);
    assert.ok(clip.includes(`<span class="sr-only">${title} abspielen</span>`), `${title}: name of the button`);
  }
});

test("Kollabos: every artist comes with the line that says what ZAEVEN did", () => {
  const artists = pages["index.html"].match(/<article class="collab"[\s\S]*?<\/article>/g);
  assert.ok(artists.length >= 1);
  for (const artist of artists) assert.match(artist, /<p class="collab__credit"><span>[^<]{4,} von<\/span> <svg[^>]+aria-label="ZAEVEN"/);
});

test("pages: every short link leads somewhere", () => {
  const links = [...toml.matchAll(/^\s*from = "([^"]+)"\s*\n\s*to = "([^"]+)"/gm)];
  assert.ok(links.some(([, from]) => from === "/tickets"), "people type zaeven.eu/tickets");
  for (const [, from, to] of links) {
    const { pathname, hash } = new URL(to, "https://zaeven.example/");
    const page = pages[pathname === "/" ? "index.html" : pathname.slice(1)];
    assert.ok(page, `${from} -> ${to}`);
    if (hash) assert.ok(ids(page).includes(hash.slice(1)), `${from} -> ${to}: no such anchor`);
  }
});

test("pages: the internal pages stay out of caches and search, with and without .html", () => {
  for (const f of INTERN) {
    for (const address of [`/${f}`, `/${f.replace(".html", "")}`]) {
      const block = toml.split("[[headers]]").find((b) => b.includes(`for = "${address}"`));
      assert.match(block ?? "", /X-Robots-Tag = "noindex, nofollow"[\s\S]*Cache-Control = "no-store"/, address);
    }
  }
});

test("pages: Google finds the right ones, each under its own address", () => {
  for (const [f, html] of Object.entries(pages)) {
    const hidden = /<meta name="robots" content="noindex/.test(html);
    assert.equal(adresse(html), hidden ? null : f === "index.html" ? "/" : `/${f}`, `${f}: either noindex or a canonical address`);
    if (!hidden) assert.match(html, /<meta name="description" content="[^"]{40,}"/, `${f}: description`);
    const og = html.match(/property="og:url" content="([^"]+)"/)?.[1];
    if (og) assert.equal(og, adresse(html), `${f}: og:url`);
  }
  for (const f of [...INTERN, "danke.html", "ticket.html", "newsletter.html", "anfrage-danke.html", "buchung-danke.html", "404.html"]) {
    assert.equal(adresse(pages[f]), null, `${f} is private or useless in a search`);
  }
});

test("pages: forms with personal data do nothing until their script runs", () => {
  // Without the script the browser would put name, e-mail or PIN into the address. Exception: the inquiry form goes
  // to Netlify Forms by POST and works without a script.
  for (const [f, html] of Object.entries(pages)) {
    for (const [form] of html.matchAll(/<form\b[\s\S]*?<\/form>/g)) {
      if (!/name="(email|name|pin)"/.test(form) || /method="post"/i.test(form)) continue;
      for (const [button] of form.matchAll(/<button\b[^>]*type="submit"[^>]*>/g)) assert.match(button, /\sdisabled/, `${f}: ${button}`);
    }
  }
});

test("pages: fixed texts agree with the tour data", () => {
  const home = pages["index.html"];
  const prices = [...home.matchAll(/data-price="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(prices)].sort(), TOUR.categories.map((c) => c.id).sort(), "a price for every ticket type");
  const dates = TOUR.shows.map((s) => s.date).sort();
  const span = `${formatDate(dates[0]).short.slice(0, 6)} bis ${formatDate(dates.at(-1)).short}`;
  const head = home.slice(0, home.indexOf("</head>"));
  assert.ok(head.includes(`${TOUR.shows.length} Städte`) && head.includes(span), `"${TOUR.shows.length} Städte … ${span}" in the description`);
  for (const [f, html] of Object.entries(pages)) {
    if (f === "datenschutz.html") continue; // says that it is over and what happens to the data
    assert.doesNotMatch(html, /Ticket-Alarm/, `${f}: the ticket alarm ended with the start of the presale`);
  }
});

test("deploy build: full addresses, versioned stylesheet, sitemap; running it twice changes nothing more", async (t) => {
  const tmp = await mkdtemp(path.join(tmpdir(), "zaeven-"));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  for (const f of [...files, "robots.txt", ...MIT_PRUEFSUMME.map((d) => d.slice(1))]) {
    await mkdir(path.dirname(path.join(tmp, f)), { recursive: true });
    await copyFile(new URL(f, PUBLIC), path.join(tmp, f));
  }
  const dir = pathToFileURL(`${tmp}/`);
  const read = async () => Object.fromEntries(await Promise.all([...files, "sitemap.xml", "robots.txt"].map(async (f) => [f, await readFile(path.join(tmp, f), "utf8")])));

  await prepareDeploy(dir, "https://zaeven.example");
  const out = await read();
  for (const f of files) {
    assert.match(out[f], /<link rel="stylesheet" href="\/assets\/css\/site\.css\?v=[0-9a-f]{10}">/, `${f}: returning visitors get the new stylesheet`);
    assert.doesNotMatch(out[f], /(og:image"|og:url"|twitter:image") content="\/|rel="canonical" href="\//, `${f}: no short address left`);
  }
  assert.match(out["index.html"], /property="og:image" content="https:\/\/zaeven\.example\/assets\/img\/og\.jpg\?v=[0-9a-f]{10}"/);
  const listed = [...out["sitemap.xml"].matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(listed.sort(), files.filter((f) => adresse(pages[f])).map((f) => `https://zaeven.example${adresse(pages[f]).replace(/\.html$/, "")}`).sort());
  assert.ok(listed.includes("https://zaeven.example/") && listed.includes("https://zaeven.example/music-production"));
  assert.match(out["robots.txt"], /^Sitemap: https:\/\/zaeven\.example\/sitemap\.xml$/m);

  await prepareDeploy(dir, "https://zaeven.example");
  assert.deepEqual(await read(), out);
});

test("deploy build: a changed stylesheet gets a new address", () => {
  const html = '<link rel="stylesheet" href="/assets/css/site.css">';
  const v = (s) => prepareHtml(html, { site: "https://x.example", versionen: { "/assets/css/site.css": s } });
  assert.equal(v("aaa"), '<link rel="stylesheet" href="/assets/css/site.css?v=aaa">');
  assert.equal(prepareHtml(v("aaa"), { site: "https://x.example", versionen: { "/assets/css/site.css": "bbb" } }), v("bbb"));
  assert.equal(robots("User-agent: *\nAllow: /\n", "https://x.example"), "User-agent: *\nAllow: /\n\nSitemap: https://x.example/sitemap.xml\n");
});

test("entrance page: names and scanned codes never become HTML", async () => {
  // A forged QR code or ticket name could otherwise paint a green "Gültig" on the door phone.
  const js = await readFile(new URL("assets/js/einlass.js", PUBLIC), "utf8");
  for (const [line] of js.matchAll(/.*(?:innerHTML|insertAdjacentHTML|outerHTML).*/g)) {
    assert.doesNotMatch(line, /\b(detail|code|name|message|title)\b/, line.trim());
  }
  assert.match(js, /box\.replaceChildren\(line\("strong", title\), line\("span", detail\)\)/);
});
