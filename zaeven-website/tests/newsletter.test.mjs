import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { TOUR } from "../public/assets/js/tour-data.js";
import { setDeps } from "../netlify/lib/deps.mjs";
import * as nl from "../netlify/lib/newsletter.mjs";
import { ISSUES } from "../netlify/lib/newsletter-content.mjs";
import newsletterFn from "../netlify/functions/newsletter.mjs";
import { memoryStore, fakeStripe } from "../tools/fakes.mjs";

const ORIGIN = "https://zaeven.example";
// Friday 11.12.2026, 18:00 Berlin = after the weekly slot (Friday 17:00)
const FRIDAY_EVENING = Date.parse("2026-12-11T18:00:00+01:00");
const WEEK = 7 * 24 * 3600 * 1000;
let clock, store, sent, failMail;

beforeEach(() => {
  for (const s of TOUR.shows) s.capacity = { stehplatz: null, vip: null };
  clock = Date.parse("2026-12-07T12:00:00+01:00"); // a Monday
  store = memoryStore();
  sent = [];
  failMail = false;
  setDeps({
    store,
    stripe: fakeStripe(),
    now: () => clock,
    log: () => {},
    fetch: async (url, init) => {
      if (failMail) return new Response("nope", { status: 500 });
      const body = JSON.parse(init.body);
      for (const m of Array.isArray(body) ? body : [body]) sent.push({ url, idem: init.headers["idempotency-key"], ...m });
      return new Response("{}", { status: 200 });
    },
    env: { TICKET_SECRET: "test-secret", RESEND_API_KEY: "re_test", MAIL_FROM: "ZAEVEN <news@example.com>", URL: ORIGIN },
  });
});

const tokenFrom = (mail, param) => decodeURIComponent(new RegExp(`${param}=([^"&\\s<]+)`).exec(mail.html)[1]);
const issueOf = (mail) => mail.subject;

async function signUp(email = "fan@example.com", extra = {}) {
  sent = [];
  await nl.subscribe({ email, consent: true, origin: ORIGIN, ...extra });
  const mail = sent.at(-1);
  sent = [];
  return tokenFrom(mail, "bestaetigen");
}

async function activeSubscriber(email, extra) {
  const token = await signUp(email, extra);
  await nl.confirm({ token, origin: ORIGIN });
  const welcome = sent.at(-1);
  sent = [];
  return { welcome, unsub: tokenFrom(welcome, "abmelden") };
}

test("sign-up: sends only the confirmation mail, right away", async () => {
  await nl.subscribe({ email: "  Fan@Example.com ", consent: true, origin: ORIGIN });
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, ["fan@example.com"]);
  assert.match(sent[0].subject, /bestätigen/i);
  assert.match(sent[0].html, /newsletter\.html\?bestaetigen=c\./);
  // nothing advertised in the confirmation mail, no unsubscribe header yet (not subscribed)
  assert.equal(sent[0].headers, undefined);
  const [{ key }] = (await store.list({ prefix: "nl/sub/" })).blobs;
  const doc = await store.get(key, { type: "json" });
  assert.equal(doc.status, "pending");
  assert.ok(!key.includes("fan"), "the key does not contain the address");
  assert.match(doc.consent.text, /einmal pro Woche/);
});

test("sign-up: needs consent and a valid address; bots get a quiet 'ok'", async () => {
  await assert.rejects(nl.subscribe({ email: "fan@example.com", consent: false, origin: ORIGIN }), { code: "consent" });
  await assert.rejects(nl.subscribe({ email: "kein-at-zeichen", consent: true, origin: ORIGIN }), { code: "email" });
  await nl.subscribe({ email: "bot@example.com", consent: true, honeypot: "http://spam", origin: ORIGIN });
  assert.equal(sent.length, 0);
  assert.equal((await store.list({ prefix: "nl/sub/" })).blobs.length, 0);
});

test("sign-up: a second request within 10 minutes sends no second mail; later it does", async () => {
  await nl.subscribe({ email: "fan@example.com", consent: true, origin: ORIGIN });
  await nl.subscribe({ email: "fan@example.com", consent: true, origin: ORIGIN });
  assert.equal(sent.length, 1);
  clock += 11 * 60 * 1000;
  await nl.subscribe({ email: "fan@example.com", consent: true, origin: ORIGIN });
  assert.equal(sent.length, 2);
  // the old link no longer works, the new one does
  const oldToken = tokenFrom(sent[0], "bestaetigen");
  await assert.rejects(nl.confirm({ token: oldToken, origin: ORIGIN }), { code: "token" });
  await nl.confirm({ token: tokenFrom(sent[1], "bestaetigen"), origin: ORIGIN });
});

test("sign-up without mail setup is refused instead of silently swallowed", async () => {
  setDeps({ env: { TICKET_SECRET: "test-secret", RESEND_API_KEY: "", MAIL_FROM: "" } });
  await assert.rejects(nl.subscribe({ email: "fan@example.com", consent: true, origin: ORIGIN }), { code: "config", status: 503 });
});

test("confirm: welcome issue goes out immediately, once, with one-click unsubscribe", async () => {
  const token = await signUp();
  const [a, b] = await Promise.all([nl.confirm({ token, origin: ORIGIN }), nl.confirm({ token, origin: ORIGIN })]);
  assert.equal(sent.length, 1, "double click sends one welcome mail");
  assert.ok([a.status, b.status].every((s) => s === "active"));
  const w = sent[0];
  assert.equal(w.subject, "Willkommen im ZAEVEN Tour-Newsletter");
  for (const s of TOUR.shows) assert.ok(w.html.includes(s.city), `welcome lists ${s.city}`);
  assert.match(w.html, /Stehplatz: 14,95\s€ statt 29,90\s€ · VIP: 22,50\s€ statt 45,00\s€/, "price campaign until 31.01.2027");
  assert.match(w.html, /Alle Preise bis 31\.01\.2027 halbiert!/);
  assert.match(w.html, /Freitag, 11\.12\.2026 um 16:00 Uhr/);
  assert.match(w.headers["List-Unsubscribe"], /^<https:\/\/zaeven\.example\/api\/newsletter\/abmelden\?t=u\./);
  assert.equal(w.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.match(w.text, /Abmelden: https:\/\/zaeven\.example\/newsletter\.html\?abmelden=u\./);
  assert.match(w.html, /Clara-Zetkin-Straße 37/);
  await assert.rejects(nl.confirm({ token: token.slice(0, -2) + "xx", origin: ORIGIN }), { code: "token" });
});

test("weekly: nothing before Friday 17:00, then one new issue per week, never the same twice", async () => {
  await activeSubscriber("fan@example.com"); // Monday 07.12., welcome mail right away
  clock = Date.parse("2026-12-08T09:00:00+01:00"); // Tuesday: hourly call, still last Friday's week
  assert.equal(nl.currentSlot(clock), "2026-12-04");
  let r = await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(r.sent, 0, "just got the welcome mail: waits (3-day gap)");
  assert.equal(r.waiting, 1);
  clock = Date.parse("2026-12-11T16:30:00+01:00"); // Friday, half an hour before the slot
  assert.equal(nl.currentSlot(clock), "2026-12-04");
  r = await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(sent.length, 0, "last week's run is done; nothing before 17:00");

  clock = FRIDAY_EVENING;
  assert.equal(nl.currentSlot(clock), "2026-12-11");
  r = await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(r.status, "done");
  assert.equal(sent.length, 1);
  const subjects = [issueOf(sent[0])];
  assert.equal(subjects[0], "Die erste Tournee");

  r = await nl.weeklyRun({ origin: ORIGIN }); // hourly call again in the same week
  assert.equal(sent.length, 1, "no second mail in the same week");

  for (let w = 1; w <= 6; w++) {
    clock = FRIDAY_EVENING + w * WEEK;
    await nl.weeklyRun({ origin: ORIGIN });
    assert.equal(sent.length, w + 1, `week ${w}: exactly one mail`);
    subjects.push(issueOf(sent.at(-1)));
  }
  assert.equal(new Set(subjects).size, subjects.length, "every week a different issue");
  // Friday 25.12.2026 belongs to the Silvester special
  assert.deepEqual(subjects.slice(0, 5), ["Die erste Tournee", "So kommst du an deine Tickets", "70 % auf alle Tickets: das Silvester-Special", "Stehplatz oder VIP?", "Tour-Stopp 01/13: Berlin"]);
});

const CHRISTMAS_FRIDAY = Date.parse("2026-12-25T17:05:00+01:00");

test("special: on Friday 25.12.2026 it goes to everybody first, even before the stop in their own city", async () => {
  await activeSubscriber("fan@example.com");
  await activeSubscriber("koeln-fan@example.com", { city: "koeln" });
  clock = CHRISTMAS_FRIDAY;
  const r = await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(r.sent, 2);
  for (const m of sent) {
    assert.equal(m.subject, "70 % auf alle Tickets: das Silvester-Special");
    assert.match(m.html, /Frohe Weihnachten!/);
    assert.match(m.html, /NEW YEAR 2027/);
    assert.match(m.html, /31\.12\.2026, 0 Uhr bis 01\.01\.2027, 23:59 Uhr/);
    assert.match(m.html, /Stehplatz: 8,97\s€ statt 29,90\s€/);
    assert.match(m.html, /VIP: 13,50\s€ statt 45,00\s€/);
    assert.match(m.html, /statt der Halbpreis-Aktion, nicht zusätzlich/);
    assert.match(m.html, /href="https:\/\/zaeven\.example\/#silvester"/);
    assert.match(m.text, /Zum Silvester-Special: https:\/\/zaeven\.example\/#silvester/);
  }

  // a week later, Friday 01.01.2027: the next issue in line, with a reminder that it ends today
  sent = [];
  clock += WEEK;
  await nl.weeklyRun({ origin: ORIGIN });
  assert.deepEqual(sent.map((m) => m.subject).sort(), ["Die erste Tournee", "Tour-Stopp 08/13: Köln"]);
  for (const m of sent) assert.match(m.html, /Nur noch heute bis 23:59 Uhr mit dem Code NEW YEAR 2027/);

  // and after that nobody hears of it again
  sent = [];
  clock += WEEK;
  await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(sent.length, 2);
  for (const m of sent) assert.doesNotMatch(m.html, /NEW YEAR|Silvester/);
});

test("special: who signs up shortly before Christmas reads it in the welcome mail, and on 01.01. that it ends today", async () => {
  clock = Date.parse("2026-12-23T20:00:00+01:00");
  const { welcome } = await activeSubscriber("spaet@example.com");
  assert.match(welcome.html, /Silvester-Special: 70 %/);
  assert.match(welcome.html, /Mit dem Code NEW YEAR 2027 vom 31\.12\.2026, 0 Uhr bis 01\.01\.2027, 23:59 Uhr/);
  clock = CHRISTMAS_FRIDAY;
  assert.equal((await nl.weeklyRun({ origin: ORIGIN })).waiting, 1, "a mail two days ago: none on Friday");
  clock += WEEK;
  await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, "Nur noch heute: 70 % auf alle Tickets");
  assert.doesNotMatch(sent[0].html, /Frohe Weihnachten|nicht so lange warten/);
});

test("special: not before its time, and without a special nothing of it is left", async () => {
  const { welcome } = await activeSubscriber("frueh@example.com"); // 07.12.: more than three weeks before
  assert.doesNotMatch(welcome.html, /NEW YEAR|Silvester/);
  const special = TOUR.special;
  TOUR.special = null;
  try {
    clock = CHRISTMAS_FRIDAY;
    await nl.weeklyRun({ origin: ORIGIN });
    assert.equal(sent[0].subject, "Die erste Tournee");
    assert.doesNotMatch(sent[0].html, /NEW YEAR|Silvester/);
  } finally {
    TOUR.special = special;
  }
});

test("weekly: the subscriber's own city comes first; unconfirmed sign-ups get nothing and expire", async () => {
  await activeSubscriber("koeln-fan@example.com", { city: "koeln" });
  await signUp("unbestaetigt@example.com");
  clock = FRIDAY_EVENING;
  const r = await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(r.sent, 1);
  assert.deepEqual(sent[0].to, ["koeln-fan@example.com"]);
  assert.equal(sent[0].subject, "Tour-Stopp 08/13: Köln");
  assert.match(sent[0].html, /\?show=koeln#tickets/);
  assert.equal((await store.list({ prefix: "nl/sub/" })).blobs.length, 2);
  clock += 15 * 24 * 3600 * 1000;
  await nl.weeklyRun({ origin: ORIGIN });
  assert.equal((await store.list({ prefix: "nl/sub/" })).blobs.length, 1, "unconfirmed sign-up deleted after 14 days");
});

test("weekly: past shows are skipped; after all issues a weekly update with the next dates; nothing after the tour", async () => {
  await activeSubscriber("fan@example.com");
  clock = Date.parse("2027-10-08T18:00:00+02:00"); // Friday of the Frankfurt show
  const doc = (await store.list({ prefix: "nl/sub/" })).blobs[0].key;
  const sub = await store.get(doc, { type: "json" });
  sub.sent = ISSUES.filter((i) => !["stopp-frankfurt", "stopp-potsdam", "stopp-berlin"].includes(i.id)).map((i) => i.id);
  sub.lastSentAt = 0;
  await store.setJSON(doc, sub);

  await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(sent.at(-1).subject, "Tour-Stopp 10/13: Frankfurt am Main", "Berlin is over, Frankfurt is today");
  assert.match(sent.at(-1).html, /Heute ist es so weit!/);
  clock += WEEK;
  await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(sent.at(-1).subject, "Tour-Stopp 12/13: Potsdam");
  clock += WEEK;
  await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(sent.at(-1).subject, "Tour-Update: Potsdam, Brandenburg an der Havel", "fallback: the next dates");
  assert.match(sent.at(-1).html, /Morgen ist es so weit!|Noch \d+ Tage|Heute!/);
  const before = sent.length;
  clock += 2 * WEEK; // tour is over
  await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(sent.length, before, "no mail after the last show");
});

test("weekly: ticket status in the mail follows the shop", async () => {
  await activeSubscriber("fan@example.com", { city: "hamburg" });
  setDeps({ env: { TICKET_SECRET: "test-secret", RESEND_API_KEY: "re_test", MAIL_FROM: "ZAEVEN <news@example.com>", PRESALE_START: "2026-12-01T10:00:00+01:00" } });
  TOUR.shows.find((s) => s.id === "hamburg").capacity = { stehplatz: 500, vip: 50 };
  clock = FRIDAY_EVENING;
  await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(sent[0].subject, "Tour-Stopp 04/13: Hamburg");
  assert.match(sent[0].html, /Tickets: Tickets verfügbar/);
});

test("weekly: many subscribers go out in batches of at most 100, and a timeout continues next hour", async () => {
  for (let i = 0; i < 230; i++) {
    const id = `${String(i).padStart(4, "0")}`.padEnd(32, "a");
    await store.setJSON(`nl/sub/${id}`, { email: `fan${i}@example.com`, status: "active", sent: ["willkommen"], lastSentAt: 0, lastRun: "", confirmSentAt: 0 });
  }
  const batches = [];
  setDeps({
    fetch: async (url, init) => {
      const body = JSON.parse(init.body);
      batches.push(body.length);
      return new Response("{}", { status: 200 });
    },
  });
  clock = FRIDAY_EVENING;
  let r = await nl.weeklyRun({ origin: ORIGIN, budgetMs: -1 }); // out of time before the first batch
  assert.equal(r.status, "partial");
  assert.equal(batches.length, 0);
  r = await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(r.status, "done");
  assert.deepEqual(batches, [100, 100, 30]);
  r = await nl.weeklyRun({ origin: ORIGIN });
  assert.deepEqual(batches, [100, 100, 30], "nobody gets the issue twice");
});

test("weekly: a failed send is retried on the next call, not lost", async () => {
  await activeSubscriber("fan@example.com");
  clock = FRIDAY_EVENING;
  failMail = true;
  let r = await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(r.status, "error");
  failMail = false;
  clock += 60 * 60 * 1000;
  r = await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(r.status, "done");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, "Die erste Tournee");
});

test("unsubscribe: page button and one-click both delete the subscriber; no more mails", async () => {
  const a = await activeSubscriber("a@example.com");
  const b = await activeSubscriber("b@example.com");
  await nl.unsubscribe({ token: a.unsub });
  const res = await newsletterFn(new Request(`${ORIGIN}/api/newsletter/abmelden?t=${b.unsub}`, { method: "POST", body: "List-Unsubscribe=One-Click", headers: { "content-type": "application/x-www-form-urlencoded" } }));
  assert.equal(res.status, 200);
  assert.equal((await store.list({ prefix: "nl/sub/" })).blobs.length, 0);
  clock = FRIDAY_EVENING;
  await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(sent.length, 0);
  await assert.rejects(nl.unsubscribe({ token: "u." + "0".repeat(32) + ".AAAAAAAAAAAAAAAAAAAAAA" }), { code: "token" });
});

test("HTTP: subscribe and confirm speak JSON; GET on the one-click link shows the page", async () => {
  const post = (body) => newsletterFn(new Request(`${ORIGIN}/api/newsletter`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  let res = await post({ action: "subscribe", email: "fan@example.com", city: "berlin", consent: true, website: "" });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "pending" });
  const token = tokenFrom(sent[0], "bestaetigen");
  res = await post({ action: "confirm", token });
  assert.deepEqual(await res.json(), { status: "active" });
  res = await post({ action: "subscribe", email: "x", consent: true });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error, "email");
  const unsub = tokenFrom(sent.at(-1), "abmelden");
  res = await newsletterFn(new Request(`${ORIGIN}/api/newsletter/abmelden?t=${unsub}`));
  assert.equal(res.status, 303);
  assert.equal(res.headers.get("location"), `/newsletter.html?abmelden=${unsub}`);
});

test("confirm: if the welcome mail fails, the subscription stays and the welcome comes with the next weekly run", async () => {
  const token = await signUp();
  failMail = true;
  const r = await nl.confirm({ token, origin: ORIGIN });
  assert.equal(r.status, "active");
  failMail = false;
  clock = FRIDAY_EVENING;
  await nl.weeklyRun({ origin: ORIGIN });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, "Willkommen im ZAEVEN Tour-Newsletter");
});
