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
    assert.doesNotMatch(html.replace(/<script type="module" src="\/assets\/js\/[\w-]+\.js"><\/script>/g, ""), /<script/i, `${f}: no inline script`);
    assert.doesNotMatch(html, /<[^>]+\son\w+="/i, `${f}: no inline event handler`);
    for (const [tag] of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) assert.match(tag, /rel="[^"]*noopener/, `${f}: ${tag}`);
  }
});

test("pages: the menu button has a name on every phone, also where only its three bars are left", () => {
  const rules = [...css.matchAll(/([^{}]*\.nav-toggle__label[^{}]*)\{([^}]*)\}/g)];
  assert.ok(rules.length, "small phones: the word is hidden from sight");
  for (const [, selector, body] of rules) assert.doesNotMatch(body, /display:\s*none|visibility:\s*hidden/, `${selector.trim()}: screen readers would only say "button"`);
  for (const f of SEITEN) assert.match(pages[f], /<button class="nav-toggle"[^>]*>[\s\S]*?<span class="nav-toggle__label">Menü<\/span>/, f);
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
  assert.deepEqual(listed.sort(), files.filter((f) => adresse(pages[f])).map((f) => `https://zaeven.example${adresse(pages[f])}`).sort());
  assert.ok(listed.includes("https://zaeven.example/") && listed.includes("https://zaeven.example/music-production.html"));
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
