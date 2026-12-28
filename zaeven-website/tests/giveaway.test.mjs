import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { TOUR } from "../public/assets/js/tour-data.js";
import { setDeps } from "../netlify/lib/deps.mjs";
import { ACCEPT_TEXT } from "../netlify/lib/giveaway.mjs";
import { christmasEve } from "../netlify/lib/giveaway-christmas.mjs";
import { checkIn, checkPin } from "../netlify/lib/shop.mjs";
import giveawayFn from "../netlify/functions/gewinnspiel.mjs";
import adminFn from "../netlify/functions/gewinnspiel-admin.mjs";
import { memoryStore, fakeStripe } from "../tools/fakes.mjs";

const ORIGIN = "https://zaeven.example";
const OPEN = Date.parse("2026-12-15T12:00:00+01:00");
const DRAW = Date.parse(TOUR.giveaway.draw);
const PIN = "geheim-1234";
const gw = { ACCEPT_TEXT, enter: christmasEve.enter, confirmEntry: christmasEve.confirm, runGiveaway: christmasEve.run, giveawayStatus: christmasEve.status };
let clock, tick, store, sent, failMail, envVars;

beforeEach(() => {
  for (const s of TOUR.shows) s.capacity = { stehplatz: 1000, vip: 1000 };
  Object.assign(TOUR.giveaway, { golden: 2, tickets: 3, goldenQty: 2 });
  clock = OPEN;
  tick = 0;
  store = memoryStore();
  sent = [];
  failMail = false;
  envVars = {
    TICKET_SECRET: "test-secret",
    RESEND_API_KEY: "re_test",
    MAIL_FROM: "ZAEVEN Tickets <tickets@example.com>",
    NEWSLETTER_FROM: "ZAEVEN News <news@example.com>",
    URL: ORIGIN,
    GIVEAWAY_PIN: PIN,
  };
  setDeps({
    store,
    stripe: fakeStripe(),
    now: () => (clock += tick),
    pause: async () => {},
    log: () => {},
    fetch: async (url, init) => {
      if (failMail) return new Response("nope", { status: 500 });
      const body = JSON.parse(init.body);
      for (const m of Array.isArray(body) ? body : [body]) sent.push({ url, idem: init.headers["idempotency-key"], ...m });
      return new Response("{}", { status: 200 });
    },
    env: envVars,
  });
});

const tokenFrom = (mail) => decodeURIComponent(/bestaetigen=([^"&\s<]+)/.exec(mail.html)[1]);
const keys = async (prefix) => (await store.list({ prefix })).blobs.map((b) => b.key);
const prizeMails = () => sent.filter((m) => /gewonnen/.test(m.subject));

async function signUp(email, city = "berlin", name = "Mia Muster") {
  const before = sent.length;
  await gw.enter({ name, email, city, accept: true, origin: ORIGIN });
  assert.equal(sent.length, before + 1, "one confirmation mail");
  return tokenFrom(sent.at(-1));
}

async function participant(email, city) {
  await gw.confirmEntry({ token: await signUp(email, city) });
}

async function people(n, city = "berlin") {
  for (let i = 0; i < n; i++) await participant(`fan${i}@example.com`, city);
  sent = [];
}

test("sign-up: one confirmation mail from the ticket sender, nothing counts before confirming", async () => {
  await gw.enter({ name: "  Mia   Muster ", email: " Mia@Example.com ", city: "koeln", accept: true, origin: ORIGIN });
  assert.equal(sent.length, 1);
  const mail = sent[0];
  assert.deepEqual(mail.to, ["mia@example.com"]);
  assert.equal(mail.from, "ZAEVEN Tickets <tickets@example.com>");
  assert.match(mail.subject, /bestätigen/i);
  assert.match(mail.html, /gewinnspiel\.html\?bestaetigen=g\./);
  assert.match(mail.html, /Köln/);
  assert.match(mail.text, /niemals per DM/);
  const [key] = await keys("gw/entry/");
  assert.ok(!key.includes("mia"), "the key does not contain the address");
  const doc = await store.get(key, { type: "json" });
  assert.equal(doc.status, "pending");
  assert.equal(doc.name, "Mia Muster");
  assert.equal(doc.accepted.text, gw.ACCEPT_TEXT);
  assert.deepEqual(await keys("gw/ok/"), []);
});

test("confirm: activates once, wrong links are refused", async () => {
  const token = await signUp("mia@example.com", "hamburg");
  assert.deepEqual(await gw.confirmEntry({ token }), { status: "active", city: "Hamburg" });
  assert.equal((await keys("gw/ok/")).length, 1);
  assert.equal((await gw.confirmEntry({ token })).already, true);
  const bad = token.slice(0, -2) + (token.endsWith("AA") ? "BB" : "AA");
  await assert.rejects(gw.confirmEntry({ token: bad }), { code: "token" });
  await assert.rejects(gw.confirmEntry({ token: "nonsense" }), { code: "token" });
  // a link that is confirmed only after the draw no longer counts
  const late = await signUp("late@example.com");
  clock = DRAW;
  await assert.rejects(gw.confirmEntry({ token: late }), { code: "gw_closed" });
});

test("sign-up rules: dates, checkbox, city, name, address, bots, repeats", async () => {
  const base = { name: "Mia", email: "mia@example.com", city: "berlin", accept: true, origin: ORIGIN };
  clock = Date.parse(TOUR.giveaway.start) - 1;
  await assert.rejects(gw.enter(base), { code: "gw_not_started" });
  clock = Date.parse(TOUR.giveaway.end) + 1000;
  await assert.rejects(gw.enter(base), { code: "gw_closed" });
  clock = OPEN;
  await assert.rejects(gw.enter({ ...base, accept: false }), { code: "gw_accept" });
  await assert.rejects(gw.enter({ ...base, city: "paris" }), { code: "gw_city" });
  await assert.rejects(gw.enter({ ...base, name: "M" }), { code: "gw_name" });
  await assert.rejects(gw.enter({ ...base, email: "kein-at-zeichen" }), { code: "email" });
  assert.deepEqual(await gw.enter({ ...base, honeypot: "http://spam" }), { status: "pending" });
  assert.equal(sent.length, 0, "bots get no mail");
  assert.deepEqual(await keys("gw/entry/"), []);

  await gw.enter(base);
  await gw.enter(base); // same address again within 10 minutes: same answer, no second mail
  assert.equal(sent.length, 1);
  clock += 11 * 60 * 1000;
  await gw.enter(base);
  assert.equal(sent.length, 2, "a new confirmation mail after the cooldown");
  await gw.confirmEntry({ token: tokenFrom(sent.at(-1)) });
  await gw.enter({ ...base, city: "kiel" });
  assert.equal(sent.length, 2, "already confirmed: no new mail, nothing revealed");

  envVars.MAIL_FROM = ""; // not deleted: then the real variable of the machine would count
  await assert.rejects(gw.enter({ ...base, email: "neu@example.com" }), { code: "config" });
});

test("before the draw time nothing is drawn", async () => {
  await people(3);
  clock = DRAW - 1;
  assert.deepEqual(await gw.runGiveaway({ origin: ORIGIN }), { status: "waiting" });
  assert.equal(await store.get("gw/draw"), null);
});

test("the draw: Golden Tickets first, each winner once, tickets mailed and valid at the door, the rest deleted", async () => {
  for (let i = 0; i < 8; i++) await participant(`fan${i}@example.com`, i % 2 ? "berlin" : "muenchen");
  await signUp("unbestaetigt@example.com"); // never confirmed: not in the draw
  sent = [];
  clock = DRAW;
  const res = await gw.runGiveaway({ origin: ORIGIN });
  assert.equal(res.status, "done");
  assert.deepEqual({ winners: res.winners, sent: res.sent, noSeat: res.noSeat, failed: res.failed, open: res.open }, { winners: 5, sent: 5, noSeat: 0, failed: 0, open: 0 });

  const draw = await store.get("gw/draw", { type: "json" });
  assert.equal(draw.entries, 8);
  assert.deepEqual(draw.winners.map((w) => w.prize), ["golden", "golden", "ticket", "ticket", "ticket"]);
  assert.equal(new Set(draw.winners.map((w) => w.id)).size, 5);

  const mails = prizeMails();
  assert.equal(mails.length, 5);
  assert.equal(new Set(mails.map((m) => m.to[0])).size, 5, "five different people");
  assert.ok(!mails.some((m) => m.to[0] === "unbestaetigt@example.com"));
  const golden = mails.filter((m) => /Goldenes Ticket/.test(m.subject));
  assert.equal(golden.length, 2);
  for (const m of golden) {
    assert.equal(m.attachments.length, 2, "winner + Begleitung");
    assert.match(m.html, /VIP/);
    assert.match(m.html, /10\.01\.2027/);
    assert.match(m.html, /Meet &amp; Greet/);
    assert.doesNotMatch(m.html, /45,00/);
  }
  for (const m of mails.filter((x) => !golden.includes(x))) {
    assert.equal(m.attachments.length, 1);
    assert.match(m.html, /Stehplatz · Gewinnspiel/);
    assert.doesNotMatch(m.html, /29,90/);
  }

  // the prize tickets take seats and work at the door like bought ones
  const orders = (await keys("order/gw-")).length;
  assert.equal(orders, 5);
  const inv = await store.get("inv/berlin/vip", { type: "json" });
  const inv2 = await store.get("inv/muenchen/vip", { type: "json" });
  const vipSeats = [inv, inv2].filter(Boolean).flatMap((x) => Object.values(x.orders)).reduce((a, b) => a + b, 0);
  assert.equal(vipSeats, 4);
  const code = /([A-Z]{3}-[0-9A-Z]{5}-[0-9A-Z]{5})/.exec(mails[0].text)[1];
  assert.equal((await checkIn({ code })).result, "ok");

  // only the winners' sign-ups are kept
  assert.equal((await keys("gw/entry/")).length, 5);
  assert.deepEqual(await keys("gw/ok/"), []);
});

test("running again never sends a prize twice", async () => {
  await people(6);
  clock = DRAW;
  await gw.runGiveaway({ origin: ORIGIN });
  const first = prizeMails().length;
  const codes = (await keys("ticket/")).sort();
  assert.equal((await gw.runGiveaway({ origin: ORIGIN })).status, "done");
  // even if the progress of one winner were lost, the mail marker prevents a second mail
  const draw = await store.get("gw/draw", { type: "json" });
  await store.setJSON("gw/draw", { ...draw, done: false, sentAll: false, cleaned: false });
  await store.delete(`gw/win/${draw.winners[0].id}`);
  await gw.runGiveaway({ origin: ORIGIN });
  assert.equal(prizeMails().length, first);
  assert.deepEqual((await keys("ticket/")).sort(), codes);
});

test("fewer people than prizes: everyone wins, Golden Tickets first", async () => {
  await people(3);
  clock = DRAW;
  const res = await gw.runGiveaway({ origin: ORIGIN });
  assert.equal(res.winners, 3);
  const draw = await store.get("gw/draw", { type: "json" });
  assert.deepEqual(draw.winners.map((w) => w.prize), ["golden", "golden", "ticket"]);
});

test("no seat left in the chosen city: no ticket, shown on the admin page", async () => {
  await people(5, "kiel");
  TOUR.shows.find((s) => s.id === "kiel").capacity.stehplatz = 0;
  clock = DRAW;
  const res = await gw.runGiveaway({ origin: ORIGIN });
  assert.equal(res.status, "done");
  assert.equal(res.sent, 2);
  assert.equal(res.noSeat, 3);
  assert.equal(prizeMails().length, 2);
  const st = await gw.giveawayStatus();
  assert.deepEqual(st.winners.filter((w) => w.status === "no_seat").map((w) => [w.prize, w.city]), [["ticket", "Kiel"], ["ticket", "Kiel"], ["ticket", "Kiel"]]);
  assert.ok(st.winners.every((w) => w.email.endsWith("@example.com")));
});

test("a prize mail that fails is tried again, and marked failed after 5 tries", async () => {
  await people(5);
  clock = DRAW;
  failMail = true;
  let res = await gw.runGiveaway({ origin: ORIGIN });
  assert.equal(res.status, "partial");
  assert.equal(res.open, 5);
  failMail = false;
  res = await gw.runGiveaway({ origin: ORIGIN });
  assert.equal(res.status, "done");
  assert.equal(prizeMails().length, 5);

  // a winner whose address never works
  store = memoryStore();
  setDeps({ store });
  clock = OPEN;
  await people(1);
  clock = DRAW;
  failMail = true;
  for (let i = 0; i < 4; i++) assert.equal((await gw.runGiveaway({ origin: ORIGIN })).status, "partial");
  res = await gw.runGiveaway({ origin: ORIGIN });
  assert.equal(res.status, "done");
  assert.equal(res.failed, 1);
  assert.equal((await gw.giveawayStatus()).winners[0].status, "failed");
});

test("a run stops when its time is up and the next run carries on", async () => {
  await people(5);
  clock = DRAW;
  tick = 400; // every look at the clock moves it forward
  const runs = [];
  for (let i = 0; i < 20; i++) {
    const r = await gw.runGiveaway({ origin: ORIGIN, budgetMs: 3000 });
    runs.push(r.status);
    if (r.status === "done") break;
  }
  assert.ok(runs.length > 1, `needed more than one run: ${runs}`);
  assert.equal(runs.at(-1), "done");
  assert.equal(prizeMails().length, 5);
  assert.equal(new Set(prizeMails().map((m) => m.to[0])).size, 5);
});

test("HTTP: sign-up, confirm and the admin area", async () => {
  const post = (fn, path, body) => fn(new Request(ORIGIN + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
  let r = await post(giveawayFn, "/api/gewinnspiel", { action: "enter", name: "Mia", email: "mia@example.com", city: "berlin", accept: true, website: "" });
  assert.equal(r.status, 200);
  r = await post(giveawayFn, "/api/gewinnspiel", { action: "confirm", token: tokenFrom(sent.at(-1)) });
  assert.deepEqual(await r.json(), { status: "active", city: "Berlin" });
  r = await post(giveawayFn, "/api/gewinnspiel", { action: "enter", name: "Mia", email: "mia@example.com", city: "berlin", accept: "true" });
  assert.equal(r.status, 400, "only a real true counts as the checkbox");

  r = await post(adminFn, "/api/gewinnspiel-admin", { pin: "falsch", action: "login" });
  assert.equal(r.status, 401);
  r = await post(adminFn, "/api/gewinnspiel-admin", { pin: PIN, action: "status" });
  const before = await r.json();
  assert.equal(before.drawn, false);
  assert.equal(before.signups, 1);
  assert.equal(before.confirmed, 1);

  clock = DRAW;
  sent = [];
  r = await post(adminFn, "/api/gewinnspiel-admin", { pin: PIN, action: "run" });
  const after = await r.json();
  assert.equal(after.run.status, "done");
  assert.equal(after.drawn, true);
  assert.deepEqual(after.winners.map((w) => [w.prize, w.name, w.email, w.city, w.status]), [["golden", "Mia", "mia@example.com", "Berlin", "sent"]]);

  envVars.GIVEAWAY_PIN = "";
  r = await post(adminFn, "/api/gewinnspiel-admin", { pin: PIN, action: "status" });
  assert.equal(r.status, 503);
});

test("PINs: as long as one is missing or too short nobody gets in, and the message says which of the two it is", async () => {
  const login = async (pin) => {
    const r = await adminFn(new Request(`${ORIGIN}/api/gewinnspiel-admin`, { method: "POST", body: JSON.stringify({ pin, action: "login" }) }));
    return [r.status, (await r.json()).message];
  };
  envVars.GIVEAWAY_PIN = "";
  let [status, message] = await login("");
  assert.equal(status, 503);
  assert.match(message, /^GIVEAWAY_PIN ist .*nicht angekommen/);
  envVars.GIVEAWAY_PIN = "1234567";
  [status, message] = await login("1234567");
  assert.equal(status, 503, "a short PIN could be guessed");
  assert.match(message, /^GIVEAWAY_PIN ist eingetragen, aber zu kurz.*mindestens 8 Zeichen/);
  assert.doesNotMatch(message, /1234567/);
  envVars.GIVEAWAY_PIN = `${PIN} `; // phones like to add a space when something is pasted
  assert.equal((await login(PIN))[0], 200);
  assert.equal((await login(` ${PIN}`))[0], 200);
  assert.equal((await login(PIN.toUpperCase()))[0], 401);

  envVars.CHECKIN_PIN = "12345";
  assert.throws(() => checkPin("12345"), /CHECKIN_PIN ist eingetragen, aber zu kurz.*mindestens 6 Zeichen/);
  delete envVars.CHECKIN_PIN;
  delete process.env.CHECKIN_PIN;
  assert.throws(() => checkPin(""), /CHECKIN_PIN ist .*nicht angekommen/);
});
