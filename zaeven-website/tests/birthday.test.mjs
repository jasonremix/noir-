// The birthday giveaway: sign-up, limits, draw, the mails to the winners and the list for the team.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { TOUR, giveawayPhase, prizesText } from "../public/assets/js/tour-data.js";
import { PACKAGES } from "../public/assets/js/packages.js";
import { setDeps } from "../netlify/lib/deps.mjs";
import { birthday, winNumber } from "../netlify/lib/giveaway-birthday.mjs";
import { GIVEAWAYS } from "../netlify/lib/giveaways.mjs";
import { forgetCounts } from "../netlify/lib/limit.mjs";
import giveawayFn from "../netlify/functions/gewinnspiel.mjs";
import adminFn from "../netlify/functions/gewinnspiel-admin.mjs";
import drawFn, { config as drawConfig } from "../netlify/functions/gewinnspiel-auslosung.mjs";
import { memoryStore, fakeStripe } from "../tools/fakes.mjs";

const ORIGIN = "https://zaeven.example";
const B = TOUR.birthday;
const PRIZES = structuredClone(B.prizes);
const OPEN = Date.parse("2027-01-05T12:00:00+01:00");
const DRAW = Date.parse(B.draw);
const [MINUTE, HOUR, DAY] = [60_000, 3_600_000, 86_400_000];
const PIN = "geheim-1234";
let clock, tick, store, sent, answer, envVars;

beforeEach(() => {
  B.prizes = structuredClone(PRIZES);
  clock = OPEN;
  tick = 0;
  store = memoryStore();
  sent = [];
  answer = () => new Response("{}", { status: 200 });
  envVars = {
    TICKET_SECRET: "test-secret",
    RESEND_API_KEY: "re_test",
    MAIL_FROM: "ZAEVEN Tickets <tickets@example.com>",
    MAIL_REPLY_TO: "post@example.com",
    ANFRAGE_AN: "team@example.com",
    URL: ORIGIN,
    GIVEAWAY_PIN: PIN,
  };
  setDeps({
    store, stripe: fakeStripe(), env: envVars, log: () => {},
    now: () => (clock += tick),
    pause: async () => {},
    fetch: async (url, init) => {
      const mail = JSON.parse(init.body);
      const res = answer(mail);
      if (res.ok) sent.push({ idem: init.headers["idempotency-key"], ...mail });
      return res;
    },
  });
});

const keys = async (prefix) => (await store.list({ prefix })).blobs.map((b) => b.key);
const tokenFrom = (mail) => decodeURIComponent(/bestaetigen=([^"&\s<]+)/.exec(mail.html)[1]);
const form = (email, more) => ({ name: "Mia Muster", email, accept: true, origin: ORIGIN, ...more });
const winnerMails = () => sent.filter((m) => /gewonnen/.test(m.html) && m.to[0] !== "team@example.com");
const teamMails = () => sent.filter((m) => m.to[0] === "team@example.com");
const small = (geld, iphone, gutschein) => (B.prizes = PRIZES.map((p) => ({ ...p, count: { geld, iphone, gutschein }[p.id] })));

async function people(n, from = 0) {
  for (let i = from; i < from + n; i++) {
    await birthday.enter(form(`fan${i}@example.com`, { name: `Fan ${i}` }));
    await birthday.confirm({ token: tokenFrom(sent.at(-1)) });
  }
  sent = [];
}

test("sign-up: name and e-mail are enough, one confirmation mail, kept apart from the Christmas Eve giveaway", async () => {
  assert.deepEqual(await birthday.enter(form(" Mia@Example.com ")), { status: "pending" });
  assert.equal(sent.length, 1);
  const [mail] = sent;
  assert.deepEqual(mail.to, ["mia@example.com"]);
  assert.equal(mail.from, "ZAEVEN Tickets <tickets@example.com>");
  assert.match(mail.subject, /bestätigen.*Geburtstagsgewinnspiel/i);
  assert.match(mail.html, /gewinnspiel\.html\?bestaetigen=b\./);
  assert.match(mail.html, /22\.01\.2027/);
  assert.match(mail.text, /niemals per DM/);
  assert.doesNotMatch(mail.html, /Heiligabend|24\.12/);
  assert.deepEqual(await keys("gw/"), [], "nothing in the storage of the other giveaway");
  const [key] = await keys("geb/entry/");
  assert.ok(!key.includes("mia"), "the key does not contain the address");
  assert.deepEqual(await keys("geb/ok/"), [], "nothing counts before confirming");
  assert.deepEqual(await birthday.confirm({ token: tokenFrom(mail) }), { status: "active" });
  assert.equal((await keys("geb/ok/")).length, 1);
});

test("sign-up rules: dates, checkbox, name, address, bots", async () => {
  for (const [time, code] of [[Date.parse(B.start) - 1, "gw_not_started"], [Date.parse(B.end) + 1000, "gw_closed"], [DRAW, "gw_closed"]]) {
    clock = time;
    await assert.rejects(birthday.enter(form("mia@example.com")), { code });
  }
  clock = OPEN;
  await assert.rejects(birthday.enter(form("mia@example.com", { accept: false })), { code: "gw_accept" });
  await assert.rejects(birthday.enter(form("mia@example.com", { name: "M" })), { code: "gw_name" });
  await assert.rejects(birthday.enter(form("kein-at-zeichen")), { code: "email" });
  assert.deepEqual(await birthday.enter(form("bot@example.com", { honeypot: "http://spam" })), { status: "pending" });
  assert.equal(sent.length, 0);
  assert.deepEqual(await keys("geb/entry/"), []);
});

test("one mailbox is one sign-up, however the address is written", async () => {
  await birthday.enter(form("mia.muster@gmail.com"));
  await birthday.confirm({ token: tokenFrom(sent.at(-1)) });
  for (const same of ["miamuster@gmail.com", "m.i.a.muster+iphone@gmail.com", "MiaMuster@googlemail.com"]) {
    assert.deepEqual(await birthday.enter(form(same)), { status: "pending" }, "the answer does not tell");
  }
  assert.equal(sent.length, 1, "no new mail");
  await birthday.enter(form("tom+gewinn@gmx.de"));
  await birthday.enter(form("tom@gmx.de"));
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[1].to, ["tom+gewinn@gmx.de"], "the mail goes to the address as it was typed");
  await birthday.enter(form("mia.muster@gmx.de"));
  await birthday.enter(form("miamuster@gmx.de"));
  assert.equal(sent.length, 4, "elsewhere a dot makes another address");
});

test("one connection cannot sign up without end: enough for a family or a school class, not for a script", async () => {
  const ip = "203.0.113.7";
  let n = 0;
  await assert.rejects(async () => { for (; n < 100; n++) await birthday.enter(form(`a${n}@example.com`, { ip })); }, { code: "limit", status: 429 });
  assert.ok(n >= 20 && n <= 40, `${n} a day`);
  assert.equal(sent.length, n);
  await birthday.enter(form("andere@example.com", { ip: "203.0.113.8" }));
  const counters = await keys("gewinnspiel-tag/");
  assert.equal(counters.length, 2);
  assert.ok(counters.every((k) => !k.includes("203.0")), "no address is stored");
  clock += DAY;
  await birthday.enter(form("morgen@example.com", { ip }));
  await forgetCounts();
  assert.equal((await keys("gewinnspiel-tag/")).length, 1, "the counters of yesterday are gone");
});

test("Resend's free plan: the giveaway stops early enough, so that the ticket mails still get through", async () => {
  const used = (n) => () => new Response("{}", { status: 200, headers: { "x-resend-daily-quota": String(n) } });
  answer = used(60);
  await birthday.enter(form("a@example.com"));
  answer = used(85);
  await birthday.enter(form("b@example.com"));
  await assert.rejects(birthday.enter(form("c@example.com")), (err) => err.code === "mail_limit" && /morgen/.test(err.message));
  assert.equal(sent.length, 2);
  assert.equal((await keys("geb/entry/")).length, 2, "nothing is kept of a sign-up that got no mail");
  clock += DAY;
  answer = () => new Response("{}", { status: 200 }); // a paid plan does not send the number
  await birthday.enter(form("c@example.com"));
  assert.equal(sent.length, 3);
  answer = () => new Response(JSON.stringify({ name: "daily_quota_exceeded" }), { status: 429 });
  await assert.rejects(birthday.enter(form("d@example.com")), { code: "mail_limit" });
  await assert.rejects(birthday.enter(form("e@example.com")), { code: "mail_limit" });
});

test("before the draw time nothing happens", async () => {
  await people(3);
  clock = DRAW - 1;
  assert.deepEqual(await birthday.run({ origin: ORIGIN }), { status: "waiting" });
  assert.equal(await store.get("geb/draw"), null);
});

test("the draw: 3 × money, 4 × iPhone, 15 vouchers, nobody wins twice, the others are deleted, the team gets the list", async () => {
  await people(30);
  await birthday.enter(form("unbestaetigt@example.com"));
  sent = [];
  clock = DRAW;
  const run = await birthday.run({ origin: ORIGIN, budgetMs: 60_000 });
  assert.equal(run.status, "done");
  assert.equal(run.sent, 22);
  const { winners, entries } = await store.get("geb/draw", { type: "json" });
  assert.equal(entries, 30);
  assert.deepEqual(winners.map((w) => w.prize), [...Array(3).fill("geld"), ...Array(4).fill("iphone"), ...Array(15).fill("gutschein")]);
  assert.equal(new Set(winners.map((w) => w.id)).size, 22);
  assert.equal(new Set(winnerMails().map((m) => m.to[0])).size, 22, "one mail each");
  assert.equal(sent.length, 23, "and one to the team, nobody else gets a mail");
  assert.equal((await keys("geb/entry/")).length, 22, "only the winners are still stored");
  assert.deepEqual(await keys("geb/ok/"), []);

  const { winners: rows } = await birthday.status();
  const [list] = teamMails();
  for (const r of rows) {
    assert.match(r.number, /^[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    const mail = winnerMails().find((m) => m.to[0] === r.email);
    assert.ok(mail.html.includes(r.number) && mail.text.includes(r.number), "the winner knows the number");
    assert.ok(list.html.includes(r.number) && list.html.includes(r.email) && list.html.includes(r.name), "so does the team");
  }
  assert.equal(new Set(rows.map((r) => r.number)).size, 22);
  sent = [];
  assert.equal((await birthday.run({ origin: ORIGIN })).status, "done");
  assert.equal(sent.length, 0, "drawn once, sent once");
});

test("the mails to the winners: what to answer, until when, and what we never ask for", async () => {
  small(1, 1, 1);
  await people(3);
  clock = DRAW;
  await birthday.run({ origin: ORIGIN });
  const rows = (await birthday.status()).winners;
  const mail = (prize) => winnerMails().find((m) => m.to[0] === rows.find((r) => r.prize === prize).email);
  for (const id of ["geld", "iphone", "gutschein"]) {
    const m = mail(id);
    assert.equal(m.reply_to, "post@example.com", "an answer arrives where somebody reads it");
    assert.match(m.text, /05\.02\.2027/, id);
    assert.match(m.text, /nie nach Passwörtern, PIN, TAN oder Kartennummern/, id);
    assert.match(m.text, /nie etwas bezahlen/, id);
    assert.match(m.text, /unter 18/, id);
    assert.match(m.html, /geburtstag-bedingungen\.html/, id);
    assert.match(m.subject, /ZAEVEN/, id);
  }
  assert.match(mail("geld").text, /3\.000 €[\s\S]*IBAN/);
  assert.match(mail("iphone").text, /Adresse in Deutschland[\s\S]*iPhone 18/);
  assert.match(mail("gutschein").subject + mail("gutschein").text, /Du hast einen Gutschein über 350 € gewonnen![\s\S]*Für Music Production bei Summer Records/i);
  assert.match(mail("gutschein").text, /zaeven\.example\/music-production\.html ein Paket aus und schreib uns bis zum 31\.12\.2027 per E-Mail[\s\S]*nicht selbst in der Kasse[\s\S]*nur den Unterschied[\s\S]*Schreib uns einfach, wer ihn bekommt/, "how to use it: the shop does not know these vouchers");
  for (const id of ["geld", "iphone"]) assert.doesNotMatch(mail(id).text, /Gutschein|Paket /, `${id}: nothing about the vouchers`);
  for (const id of ["iphone", "gutschein"]) assert.doesNotMatch(mail(id).text, /IBAN|Konto/, `${id}: no bank details`);
});

test("without MAIL_REPLY_TO an answer goes to the address of the website, never into the void", async () => {
  small(1, 0, 0);
  envVars.MAIL_REPLY_TO = "";
  await people(1);
  clock = DRAW;
  await birthday.run({ origin: ORIGIN });
  assert.equal(winnerMails()[0].reply_to, "info@zaeven.eu");
});

test("fewer people than prizes: everyone wins, the biggest prizes first", async () => {
  await people(5);
  clock = DRAW;
  assert.equal((await birthday.run({ origin: ORIGIN })).status, "done");
  assert.deepEqual((await birthday.status()).winners.map((w) => w.prize), ["geld", "geld", "geld", "iphone", "iphone"]);
});

test("no mail gets through on the birthday: it is tried again all day, nobody loses the prize, nobody gets two mails", async () => {
  small(1, 1, 1);
  await people(6);
  clock = DRAW;
  answer = () => new Response("{}", { status: 429 });
  for (let i = 0; i < 40; i++, clock += 5 * MINUTE) assert.equal((await birthday.run({ origin: ORIGIN })).status, "partial");
  assert.ok((await keys("geb/entry/")).length === 6, "nothing is deleted while a winner does not know");
  const before = (await store.get("geb/draw", { type: "json" })).winners;
  clock += 14 * HOUR;
  answer = () => new Response("{}", { status: 200 });
  assert.equal((await birthday.run({ origin: ORIGIN })).status, "done");
  assert.deepEqual((await store.get("geb/draw", { type: "json" })).winners, before, "still the same winners");
  assert.equal(winnerMails().length, 3);
  assert.equal(teamMails().length, 1);
});

test("the list for the team is sent again until it arrives", async () => {
  small(1, 0, 0);
  await people(2);
  clock = DRAW;
  answer = (mail) => new Response("{}", { status: mail.to[0] === "team@example.com" ? 500 : 200 });
  assert.equal((await birthday.run({ origin: ORIGIN })).status, "partial");
  answer = () => new Response("{}", { status: 200 });
  assert.equal((await birthday.run({ origin: ORIGIN })).status, "done");
  assert.deepEqual([winnerMails().length, teamMails().length], [1, 1]);
});

test("a winner's number cannot be guessed from the outside and never changes", () => {
  assert.equal(winNumber("a".repeat(32)), winNumber("a".repeat(32)));
  const one = winNumber("a".repeat(32));
  envVars.TICKET_SECRET = "another-secret";
  assert.notEqual(winNumber("a".repeat(32)), one, "it needs the secret of the shop");
});

test("in January 2028 the website forgets the winners, as the privacy page says", async () => {
  small(1, 1, 0);
  await people(3);
  clock = DRAW;
  await birthday.run({ origin: ORIGIN });
  clock = Date.parse(B.forget) - 1;
  await birthday.run({ origin: ORIGIN });
  assert.equal((await keys("geb/entry/")).length, 2);
  clock = Date.parse(B.forget);
  assert.equal((await birthday.run({ origin: ORIGIN })).status, "done");
  assert.deepEqual([...(await keys("geb/entry/")), ...(await keys("geb/win/"))], []);
  const status = await birthday.status();
  assert.equal(status.drawn, true);
  assert.deepEqual(status.winners, []);
  sent = [];
  assert.equal((await birthday.run({ origin: ORIGIN })).status, "done");
  assert.equal(sent.length, 0);
});

test("HTTP: the page names the giveaway, a link finds its own one, the admin page shows each", async () => {
  const post = async (fn, path, body, context) => {
    const r = await fn(new Request(ORIGIN + path, { method: "POST", body: JSON.stringify(body) }), context);
    return { code: r.status, ...(await r.json()) };
  };
  const api = (body) => post(giveawayFn, "/api/gewinnspiel", body, { ip: "203.0.113.9" });
  assert.equal((await api({ action: "enter", giveaway: "geburtstag", name: "Mia", email: "mia@example.com", accept: true, website: "" })).status, "pending");
  const token = tokenFrom(sent.at(-1));
  assert.equal((await keys("gewinnspiel-tag/")).length, 1, "the function passes the connection on");
  assert.deepEqual(await api({ action: "confirm", token }), { code: 200, status: "active" });
  assert.equal((await api({ action: "confirm", token: token.replace(/^b/, "g") })).error, "token", "a link belongs to one giveaway");
  const old = await api({ action: "enter", name: "Mia", email: "mia@example.com", city: "berlin", accept: true });
  assert.equal(old.error, "gw_closed", "a tab that was still open from Christmas");
  assert.equal((await api({ action: "enter", giveaway: "toString", name: "Mia", email: "mia@example.com", accept: true })).code, 400);

  const admin = (body) => post(adminFn, "/api/gewinnspiel-admin", { pin: PIN, ...body });
  const now = await admin({ action: "status", giveaway: "geburtstag" });
  assert.deepEqual([now.drawn, now.signups, now.confirmed], [false, 1, 1]);
  assert.deepEqual(now.prizes.map((p) => [p.count, p.name]), PRIZES.map((p) => [p.count, p.name]));
  assert.equal((await admin({ action: "status" })).signups, 0, "without a name: Christmas Eve");
  assert.equal((await admin({ action: "status", giveaway: "geburtstag", pin: "falsch" })).code, 401);
  clock = DRAW;
  const after = await admin({ action: "run", giveaway: "geburtstag" });
  assert.equal(after.run.status, "done");
  assert.deepEqual(after.winners.map((w) => [w.prize, w.name, w.email, w.status]), [["geld", "Mia", "mia@example.com", "sent"]]);
});

test("the schedule: one run serves every giveaway, in the months of all draws and of the clean-up", async () => {
  await people(2);
  clock = DRAW;
  const res = await drawFn(new Request(`${ORIGIN}/.netlify/functions/x`, { method: "POST" }), { deploy: { published: true } });
  assert.equal(res.status, 200);
  assert.equal((await birthday.status()).done, true);
  assert.equal((await GIVEAWAYS.heiligabend.status()).drawn, true, "the other one had its turn as well");
  const months = drawConfig.schedule.split(" ")[3].split(",").map(Number);
  for (const time of [TOUR.giveaway.draw, B.draw, B.forget]) assert.ok(months.includes(Number(time.slice(5, 7))), time);
});

// ------------------------------------------------------------------ the pages say what the settings say
const read = (file) => readFile(new URL(`../${file}`, import.meta.url), "utf8");
const words = (html) => html.replace(/<(svg|script)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, "").replace(/&nbsp;|\s+/g, " ").replaceAll("&shy;", "").replaceAll("&amp;", "&");
const day = (iso) => iso.slice(0, 10).split("-").reverse().join(".");
const time = (iso) => iso.slice(11, 16);

test("terms, giveaway page, privacy page and start page name the dates and prizes from the settings", async () => {
  const [terms, page, privacy, start] = (await Promise.all(["geburtstag-bedingungen", "gewinnspiel", "datenschutz", "index"].map((f) => read(`public/${f}.html`))));
  const total = B.prizes.reduce((n, p) => n + p.count, 0);
  const has = (html, part) => assert.ok(words(html).includes(part), part);
  for (const p of B.prizes) for (const html of [terms, page]) has(html, p.many ? `${p.count} ${p.many}` : `${p.count} × ${p.name}`);
  has(terms, `insgesamt ${total} Gewinne`);
  has(terms, `vom ${day(B.start)} bis zum ${day(B.end)}, ${time(B.end)} Uhr`);
  has(terms, `Am ${day(B.draw)} ab ${time(B.draw)} Uhr lost die Website automatisch aus`);
  has(terms, `Antworte bis zum ${day(B.replyBy)} auf diese E-Mail`);
  has(terms, `Kommt bis zum ${day(B.replyBy)} keine Antwort`);
  has(page, `${TOUR.artist} wird ${B.age}`);
  has(page, `${total} Gewinne am ${day(B.draw).slice(0, 6)}`);
  has(page, `Mitmachen bis ${day(B.end).slice(0, 6)}, ${time(B.end)} Uhr`);
  has(page, `Auslosung ${day(B.draw).slice(0, 6)}, ${time(B.draw)} Uhr`);
  has(page, `antworte bis zum ${day(B.replyBy)}`);
  assert.equal(page.split(`${B.age} und verlost ${words(prizesText())}. Kostenlos mitmachen bis ${day(B.end)}.`).length, 3, "both descriptions, for Google and for shared links");
  has(start, words(prizesText()));
  has(privacy, `nach der Auslosung am ${day(B.draw)}`);
  has(privacy, `spätestens im ${new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "Europe/Berlin" }).format(new Date(B.forget))}`);
  assert.doesNotMatch(words(prizesText()), /\d(,| und) \d/, "„iPhone 18 und 15 Gutscheine“ would be misread");
});

test("start page: outside of the giveaway the strip at the very top is gone before the page below it is painted", async () => {
  const [start, script] = await Promise.all(["index.html", "assets/js/gw-bar.js"].map((f) => read(`public/${f}`)));
  // the script stands right behind the strip and without type="module": modules only run when the whole page is there
  const [, tag, content] = start.match(/<main id="main">\s*(?:<!--(?:(?!-->)[\s\S])*-->\s*)?(<a class="gw-bar"[^>]*>)([\s\S]*?)<\/a>\s*<script src="\/assets\/js\/gw-bar\.js"><\/script>/);
  assert.doesNotMatch(tag, /\shidden/, "visible without a script: then nothing moves while the giveaway is running");
  assert.ok(words(content).includes(words(prizesText()).replace(" und ", ", ")), "the prizes");
  const at = async (t) => {
    const names = new Set();
    const bar = { dataset: { from: tag.match(/data-from="([^"]+)"/)[1], until: tag.match(/data-until="([^"]+)"/)[1] }, classList: { add: (c) => names.add(c), remove: (c) => names.delete(c) } };
    const page = { currentScript: { previousElementSibling: bar }, fonts: { load: () => Promise.reject(new Error("no font")).catch(() => {}) } };
    new Function("document", "Date", script)(page, { now: () => t, parse: Date.parse });
    assert.equal(names.size, 1);
    await new Promise(setImmediate);
    assert.equal(names.size, 0, "the text may wrap again, even if the font did not come");
    return bar.hidden;
  };
  for (const t of [B.start, B.end, B.draw].flatMap((d) => [-1000, 0, 1000].map((ms) => Date.parse(d) + ms))) {
    assert.equal(await at(t), !["open", "closed"].includes(giveawayPhase(t, B)), new Date(t).toISOString());
  }
});

test("the vouchers: every page says the same about what they are worth, what they are for and until when", async () => {
  const v = B.prizes.find((p) => p.id === "gutschein");
  const worth = Number(v.name.match(/(\d+) €/)[1]);
  const until = v.until.split("-").reverse().join(".");
  const files = ["public/geburtstag-bedingungen.html", "public/gewinnspiel.html", "public/agb-produktion.html", "public/assets/js/gewinnspiel-admin.js"];
  const [terms, page, production, admin] = (await Promise.all(files.map(read))).map(words);
  assert.equal(v.each, `über je ${worth} €`);
  for (const text of [terms, page]) assert.ok(text.includes(`${v.count} ${v.many} ${v.each}`) && text.toLowerCase().includes(v.detail.toLowerCase()), v.detail);
  assert.ok(terms.includes(`mehr als ${worth} €, zahlst du den Unterschied`) && terms.includes(`gelten bis zum ${until}`));
  assert.match(await read("public/gewinnspiel.html"), new RegExp(`class="voucher__sum"[^>]*>${worth} €<`), "the drawing shows the same value");
  assert.ok(admin.includes(`Gutschein über ${worth} €`) && admin.includes(`bis zum ${until}`));
  assert.match(production, /Gutschein für Music Production aus unserem Geburtstagsgewinnspiel löst du per E-Mail ein, nicht in der Kasse/);
  // "Beat, Songwriting oder Mixing & Mastering sind damit bezahlt"
  const named = page.match(/([^.]*) sind damit bezahlt/)[1].trim().split(/, | oder /);
  assert.equal(named.length, 3);
  for (const name of named) assert.ok(PACKAGES.find((p) => p.name.startsWith(name))?.price <= worth * 100, name);
  assert.ok(PACKAGES.some((p) => p.price > worth * 100), "for the others somebody pays the difference");
  assert.ok(Date.parse(B.forget) > Date.parse(`${v.until}T23:59:59+01:00`), "the list of the winners is there as long as a voucher can be used");
});

test("one page, two giveaways: Christmas Eve is over, its rules stay and point to the new ones", async () => {
  const [page, old, script, netlify, admin, adminScript] = await Promise.all(["public/gewinnspiel.html", "public/gewinnspiel-bedingungen.html", "public/assets/js/gewinnspiel.js", "netlify.toml", "public/gewinnspiel-admin.html", "public/assets/js/gewinnspiel-admin.js"].map(read));
  assert.deepEqual(words(page).match(/[^.]*(Heiligabend|Weihnacht|Golden|24\.12)[^.]*\./g)?.map((s) => s.trim()), ["Das Heiligabend-Gewinnspiel ist vorbei."]);
  assert.match(page, /href="\/geburtstag-bedingungen\.html"/);
  assert.match(script, /action: "enter", giveaway: "geburtstag"/);
  assert.match(words(old), /Heiligabend-Gewinnspiel der ZAEVEN Tour 2027\. Es ist vorbei\./);
  assert.match(old, /href="\/geburtstag-bedingungen\.html"/);
  assert.match(netlify, /from = "\/geburtstag"\s+to = "\/gewinnspiel\.html"/);
  assert.deepEqual([...admin.matchAll(/data-giveaway="(\w+)"/g)].map((m) => m[1]).sort(), Object.keys(GIVEAWAYS).sort(), "the admin page offers every giveaway");
  for (const key of Object.keys(GIVEAWAYS)) assert.match(adminScript, new RegExp(`^  ${key}: \\{`, "m"));
  for (const p of B.prizes) assert.match(adminScript, new RegExp(`^  ${p.id}: "`, "m"), "and says how to hand over each prize");
});
