// A preview (with a Stripe test key) can be published as the live site. Then the address counts, not the key:
// real storage, closed checkout (deps.mjs). And whoever signed up in the days before that was so comes back (carry-over.mjs).
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { TOUR } from "../public/assets/js/tour-data.js";
import { setDeps, onSite, onSchedule, storeName } from "../netlify/lib/deps.mjs";
import { christmasEve } from "../netlify/lib/giveaway-christmas.mjs";
import { PACKAGES, CONTRACT_OPTIONS } from "../netlify/lib/production.mjs";
import checkoutFn from "../netlify/functions/checkout.mjs";
import musicFn from "../netlify/functions/produktion-checkout.mjs";
import checkinFn from "../netlify/functions/checkin.mjs";
import giveawayFn from "../netlify/functions/gewinnspiel.mjs";
import newsletterFn from "../netlify/functions/newsletter.mjs";
import drawFn from "../netlify/functions/gewinnspiel-auslosung.mjs";
import weeklyFn from "../netlify/functions/newsletter-weekly.mjs";
import { memoryStore, fakeStripe } from "../tools/fakes.mjs";

const LIVE = "https://zaeven.eu";
const PREVIEW = "https://deploy-preview-18--zaeven-tour.netlify.app";
const SUNDAY = Date.parse("2026-12-20T15:00:00+01:00"); // a preview is live since Saturday, 19:31
const FIXED = Date.parse("2026-12-22T12:00:00+01:00");
const DRAW = Date.parse(TOUR.giveaway.draw);
const MINUTE = 60 * 1000;
const PUBLISHED = { deploy: { context: "deploy-preview", published: true } };
const giveawayStatus = christmasEve.status;
let clock, tick, real, other, stripe, sent, logs;

const key = (k) => setDeps({ env: { ...ENV, STRIPE_SECRET_KEY: k } });
const ENV = {
  TICKET_SECRET: "test-secret",
  CHECKIN_PIN: "123456",
  RESEND_API_KEY: "re_test",
  MAIL_FROM: "ZAEVEN Tickets <tickets@example.com>",
  NEWSLETTER_FROM: "ZAEVEN News <news@example.com>",
  URL: LIVE,
};

beforeEach(() => {
  for (const s of TOUR.shows) s.capacity = { stehplatz: 1000, vip: 1000 };
  Object.assign(TOUR.giveaway, { golden: 1, tickets: 50, goldenQty: 2 });
  clock = SUNDAY;
  tick = 0;
  real = memoryStore();
  other = memoryStore();
  stripe = fakeStripe();
  sent = [];
  logs = [];
  setDeps({
    stores: { "zaeven-tickets": real, "zaeven-tickets-test": other },
    stripe,
    now: () => (clock += tick),
    pause: async () => {},
    log: (...a) => logs.push(a.join(" ")),
    fetch: async (url, init) => {
      const body = JSON.parse(init.body);
      sent.push(...[body].flat());
      return new Response("{}", { status: 200 });
    },
  });
  key("sk_test_preview");
});

const post = async (fn, address, body) => {
  const res = await fn(new Request(address, { method: "POST", body: JSON.stringify(body) }));
  return { status: res.status, ...(await res.json()) };
};
const scheduled = async (fn, context = PUBLISHED) => {
  const result = await (await fn(new Request(`${LIVE}/.netlify/functions/x`, { method: "POST" }), context)).json();
  return result.heiligabend ?? result; // the draw function answers for every giveaway
};
const keys = async (store, prefix) => (await store.list({ prefix })).blobs.map((b) => b.key);
const token = (mail) => decodeURIComponent(/bestaetigen=([^"&\s<]+)/.exec(mail.html)[1]);

// Signs up like a visitor. On the preview's address with the test key everything lands in the test storage,
// just like on the live site since 19 December.
async function enter(address, email, { confirm = true, city = "berlin" } = {}) {
  await post(giveawayFn, address, { action: "enter", name: "Mia Muster", email, city, accept: true });
  const t = token(sent.at(-1));
  if (confirm) assert.equal((await post(giveawayFn, address, { action: "confirm", token: t })).status, "active");
  return t;
}
async function subscribe(address, email, { confirm = true } = {}) {
  await post(newsletterFn, address, { action: "subscribe", email, consent: true });
  const t = token(sent.at(-1));
  if (confirm) assert.equal((await post(newsletterFn, address, { action: "confirm", token: t })).status, "active");
  return t;
}
const entryOf = async (store, email) => {
  for (const k of await keys(store, "gw/entry/")) {
    const doc = await store.get(k, { type: "json" });
    if (doc.email === email) return { id: k.slice("gw/entry/".length), ...doc };
  }
  return null;
};

// ------------------------------------------------------------------ the address decides
test("a test key only means test storage on a preview's address, never on the live one", async () => {
  const at = (address) => onSite(async () => {
    await new Promise((r) => setImmediate(r)); // several visitors at once must not mix
    return storeName();
  })(new Request(address));
  const live = [LIVE, "https://www.zaeven.eu/api/x", "https://zaeven-tour.netlify.app/api/x"];
  const previews = [PREVIEW, "https://main--zaeven-tour.netlify.app/", "https://6b29b18cc09e08d04dcba097--zaeven-tour.netlify.app/", "http://localhost:8888/"];
  assert.deepEqual(await Promise.all([...live, ...previews].map(at)), [...live.map(() => "zaeven-tickets"), ...previews.map(() => "zaeven-tickets-test")]);
  key("rk_live_echt");
  assert.deepEqual([...new Set(await Promise.all([...live, ...previews].map(at)))], ["zaeven-tickets"]);
});

test("scheduled functions work on the real storage, except when started by hand for a preview", async () => {
  const run = (context) => onSchedule(async () => storeName())(new Request(LIVE), context);
  assert.equal(await run(PUBLISHED), "zaeven-tickets");
  assert.equal(await run(undefined), "zaeven-tickets");
  assert.equal(await run({ deploy: { published: false } }), "zaeven-tickets-test");
});

test("every function is wrapped", async () => {
  const dir = new URL("../netlify/functions/", import.meta.url);
  for (const f of (await fs.readdir(dir)).filter((n) => n.endsWith(".mjs"))) {
    const src = await fs.readFile(new URL(f, dir), "utf8");
    if (/config = \{ schedule/.test(src)) assert.match(src, /export default onSchedule\(async/, f);
    else if (/config = \{ path/.test(src)) assert.match(src, /export default onSite\(async/, f);
    else assert.equal(f, "submission-created.mjs"); // starts with an event, uses no storage
  }
});

test("a published preview never opens a test checkout: closed, nothing booked, no seat held", async () => {
  const items = [{ showId: "berlin", categoryId: "vip", qty: 2 }];
  const closed = await post(checkoutFn, `${LIVE}/api/checkout`, { items });
  assert.equal(closed.status, 503);
  assert.match(closed.message, /Kasse ist gerade nicht erreichbar/);
  const music = await post(musicFn, `${LIVE}/api/produktion-checkout`, {
    paket: PACKAGES[0].id, vorname: "Mia", nachname: "Muster", email: "mia@example.com", projekt: "Ein Song über den Sommer 2027",
    vertrag: CONTRACT_OPTIONS[0], volljaehrig: true, agb: true, datenschutz: true,
  });
  assert.match(music.message, /Kasse ist gerade nicht erreichbar/);
  assert.equal(stripe.calls.length, 0);
  assert.ok(logs.some((l) => /Test-Schlüssel/.test(l)), "the function log says why");
  for (const s of [real, other]) for (const k of await keys(s, "inv/")) assert.deepEqual((await s.get(k, { type: "json" })).holds, {}, k);

  // on the preview's own address the test checkout works as before, with test seats
  const open = await post(checkoutFn, `${PREVIEW}/api/checkout`, { items });
  assert.ok(open.url, JSON.stringify(open));
  assert.equal((await keys(other, "inv/")).length, 1);
  // and with the real key the live checkout is open
  key("rk_live_echt");
  assert.ok((await post(checkoutFn, `${LIVE}/api/checkout`, { items })).url);
});

test("on a published preview new sign-ups land in the real storage", async () => {
  await enter(LIVE, "neu@example.com");
  await subscribe(LIVE, "neu@example.com");
  assert.equal((await keys(real, "gw/ok/")).length, 1);
  assert.equal((await keys(real, "nl/sub/")).length, 1);
  assert.equal(other._data.size, 0);
});

// ------------------------------------------------------------------ bringing the sign-ups back
test("giveaway: sign-ups from the test storage move over, confirmed or not, and their links keep working", async () => {
  await enter(PREVIEW, "bestaetigt@example.com", { city: "kiel" });
  const open = await enter(PREVIEW, "offen@example.com", { confirm: false });
  clock = FIXED;
  key("rk_live_echt"); // the live site has its real build back
  assert.equal((await post(giveawayFn, LIVE, { action: "confirm", token: open })).error, "token", "not there yet");

  assert.equal((await scheduled(drawFn)).status, "waiting");
  assert.equal((await entryOf(real, "bestaetigt@example.com")).city, "kiel");
  assert.equal((await keys(real, "gw/ok/")).length, 1);
  assert.equal((await post(giveawayFn, LIVE, { action: "confirm", token: open })).status, "active");
  assert.equal((await giveawayStatus()).confirmed, 2);
  assert.deepEqual(await keys(other, "gw/"), [], "nothing stays behind");
});

test("giveaway: whoever is in both storages takes part once, and a confirmation is never lost", async () => {
  // before Saturday evening, in the real storage
  key("rk_live_echt");
  clock = Date.parse("2026-12-18T12:00:00+01:00");
  await enter(LIVE, "a@example.com", { city: "hamburg" });
  await enter(LIVE, "b@example.com", { confirm: false });
  const old = await enter(LIVE, "c@example.com", { confirm: false });
  // the same people again while the preview was live
  key("sk_test_preview");
  clock = SUNDAY;
  await enter(PREVIEW, "a@example.com", { confirm: false, city: "berlin" });
  await enter(PREVIEW, "b@example.com");
  const newer = await enter(PREVIEW, "c@example.com", { confirm: false });
  key("rk_live_echt");
  clock = FIXED;
  await scheduled(drawFn);

  assert.equal((await keys(real, "gw/entry/")).length, 3);
  const a = await entryOf(real, "a@example.com");
  assert.deepEqual([a.status, a.city], ["active", "hamburg"], "confirmed stays confirmed");
  assert.equal((await entryOf(real, "b@example.com")).status, "active");
  assert.equal((await post(giveawayFn, LIVE, { action: "confirm", token: old })).error, "token");
  assert.equal((await post(giveawayFn, LIVE, { action: "confirm", token: newer })).status, "active", "the link in the newer mail counts");
  assert.equal((await keys(real, "gw/ok/")).length, 3);
});

test("only sign-ups from Saturday evening on, and only until an hour after the first pass", async () => {
  clock = Date.parse("2026-12-19T19:00:00+01:00");
  await enter(PREVIEW, "echter-test@example.com");
  clock = SUNDAY;
  await enter(PREVIEW, "fan@example.com");
  key("rk_live_echt");
  clock = FIXED;
  await scheduled(drawFn);
  assert.equal(await entryOf(real, "echter-test@example.com"), null);
  assert.ok(await entryOf(real, "fan@example.com"));

  key("sk_test_preview");
  clock = FIXED + 30 * MINUTE;
  await enter(PREVIEW, "nachzuegler@example.com");
  clock = FIXED + 50 * MINUTE;
  await scheduled(drawFn);
  assert.ok(await entryOf(real, "nachzuegler@example.com"));

  clock = FIXED + 70 * MINUTE;
  await enter(PREVIEW, "spaeterer-test@example.com");
  clock = FIXED + 75 * MINUTE;
  await scheduled(drawFn);
  assert.equal(await entryOf(real, "spaeterer-test@example.com"), null, "a test on a later preview stays a test");
  assert.ok(await entryOf(other, "spaeterer-test@example.com"));
});

test("the draw has everyone in it, even on a published preview, and the prizes are valid at the door", async () => {
  key("rk_live_echt");
  clock = Date.parse("2026-12-18T12:00:00+01:00");
  await enter(LIVE, "frueh@example.com");
  key("sk_test_preview");
  clock = SUNDAY;
  await enter(PREVIEW, "sonntag@example.com");
  await enter(PREVIEW, "montag@example.com");
  sent = [];
  clock = DRAW + MINUTE;
  const run = await scheduled(drawFn);
  assert.deepEqual([run.status, run.winners, run.sent], ["done", 3, 3]);
  assert.deepEqual(sent.map((m) => m.to[0]).sort(), ["frueh@example.com", "montag@example.com", "sonntag@example.com"]);
  assert.deepEqual(await keys(other, "ticket/"), []);
  const [ticket] = await keys(real, "ticket/");
  key("rk_live_echt");
  const door = await checkinFn(new Request(`${LIVE}/api/checkin`, { method: "POST", body: JSON.stringify({ pin: "123456", code: ticket.slice("ticket/".length) }) }));
  assert.equal((await door.json()).result, "ok");
  // after the draw nobody is moved any more
  assert.equal((await scheduled(drawFn)).status, "done");
});

test("the draw waits until everyone is there, but one broken sign-up cannot stop it", async () => {
  for (let i = 0; i < 45; i++) await enter(PREVIEW, `fan${i}@example.com`);
  await other.set("gw/entry/kaputt", "{ kein json");
  const [stuck] = await keys(other, "gw/entry/");
  const { get } = other;
  other.get = async (k, o) => {
    if (k === stuck) throw new Error("503 from the storage");
    return get.call(other, k, o);
  };
  TOUR.giveaway.tickets = 2;
  key("rk_live_echt");
  sent = [];
  clock = DRAW;
  tick = 6000; // slow storage: every look at the clock takes six seconds, so one run is not enough
  assert.equal((await scheduled(drawFn)).status, "partial");
  tick = 0;
  const some = (await keys(real, "gw/entry/")).length;
  assert.ok(some > 0 && some < 45, `${some} moved`);
  assert.equal(await real.get("gw/draw"), null, "no draw before everyone is there");

  clock = DRAW + 5 * MINUTE;
  assert.equal((await scheduled(drawFn)).status, "partial");
  assert.equal((await keys(real, "gw/entry/")).length, 44, "the others moved anyway");
  assert.equal(await real.get("gw/draw"), null);
  assert.equal(sent.length, 0);

  clock = DRAW + 61 * MINUTE;
  assert.equal((await scheduled(drawFn)).status, "partial", "prizes are out, but nothing is deleted while one is missing");
  assert.equal((await real.get("gw/draw", { type: "json" })).entries, 44);
  assert.equal(sent.length, 3);
  assert.ok(await other.getWithMetadata(stuck));

  other.get = get; // the storage works again
  clock = DRAW + 70 * MINUTE;
  assert.equal((await scheduled(drawFn)).status, "done");
  assert.equal(sent.length, 3);
  assert.equal((await keys(real, "gw/entry/")).length, 3, "only the winners are kept");
  assert.deepEqual([...(await keys(real, "gw/ok/")), ...(await keys(other, "gw/"))], [], "nobody's data stays in the test storage");
});

test("the update comes after a draw on the old preview: its winners keep their prizes, now valid at the door", async () => {
  key("rk_live_echt");
  clock = Date.parse("2026-12-18T12:00:00+01:00");
  await enter(LIVE, "frueh@example.com");
  await enter(LIVE, "auchfrueh@example.com");
  key("sk_test_preview");
  clock = SUNDAY;
  await enter(PREVIEW, "sonntag@example.com");
  await enter(PREVIEW, "montag@example.com");
  sent = [];
  clock = DRAW + MINUTE;
  assert.equal((await scheduled(drawFn, { deploy: { published: false } })).status, "done"); // the old code draws in the test storage
  const told = sent.map((m) => m.to[0]).sort();
  assert.deepEqual(told, ["montag@example.com", "sonntag@example.com"]);
  const codes = await keys(other, "ticket/");
  assert.equal(codes.length, 3); // 2 VIP for the Golden Ticket, 1 ticket

  key("rk_live_echt");
  sent = [];
  clock = DRAW + 180 * MINUTE;
  const run = await scheduled(drawFn);
  assert.deepEqual([run.status, run.winners, run.sent], ["done", 4, 4]);
  assert.deepEqual(sent.map((m) => m.to[0]).sort(), ["auchfrueh@example.com", "frueh@example.com"], "nobody gets the same mail twice");
  const now = await keys(real, "ticket/");
  for (const c of codes) assert.ok(now.includes(c), "the codes from the first mail are valid");
  const draw = await real.get("gw/draw", { type: "json" });
  assert.deepEqual([draw.entries, ...draw.winners.map((w) => w.prize)], [4, "golden", "ticket", "ticket", "ticket"], "one Golden Ticket, as promised");
  assert.deepEqual(await keys(other, "gw/entry/"), []);
});

for (const [tickets, title] of [[50, "whoever was missing gets what is left"], [0, "nothing is left, the sign-up is deleted"]]) {
  test(`the update comes after the real draw: ${title}`, async () => {
    TOUR.giveaway.tickets = tickets;
    key("rk_live_echt");
    clock = Date.parse("2026-12-18T12:00:00+01:00");
    await enter(LIVE, "frueh@example.com");
    key("sk_test_preview");
    clock = SUNDAY;
    await enter(PREVIEW, "sonntag@example.com");
    await enter(PREVIEW, "offen@example.com", { confirm: false });
    // an older live build, which does not know about the test storage, draws in time
    key("rk_live_echt");
    const stores = { "zaeven-tickets": real, "zaeven-tickets-test": other };
    setDeps({ stores: undefined, store: real });
    sent = [];
    clock = DRAW + MINUTE;
    assert.equal((await scheduled(drawFn)).status, "done");
    assert.deepEqual(sent.map((m) => m.to[0]), ["frueh@example.com"]);

    setDeps({ stores, store: undefined });
    sent = [];
    clock = DRAW + 24 * 60 * MINUTE;
    const run = await scheduled(drawFn);
    assert.deepEqual([run.status, run.winners], ["done", tickets ? 2 : 1]);
    assert.deepEqual(sent.map((m) => m.to[0]), tickets ? ["sonntag@example.com"] : []);
    assert.equal((await keys(real, "gw/entry/")).length, run.winners, "only the winners are kept");
    assert.deepEqual([...(await keys(real, "gw/ok/")), ...(await keys(other, "gw/"))], []);
    const before = await real.get("gw/draw");
    assert.equal((await scheduled(drawFn)).status, "done");
    assert.equal(await real.get("gw/draw"), before, "then it is over");
  });
}

test("newsletter: subscribers move over, keep their history, and who unsubscribes stays out", async () => {
  await subscribe(PREVIEW, "leser@example.com");
  const welcome = sent.at(-1);
  await subscribe(PREVIEW, "offen@example.com", { confirm: false });
  key("rk_live_echt");
  clock = FIXED;
  await scheduled(weeklyFn);
  const docs = await Promise.all((await keys(real, "nl/sub/")).map((k) => real.get(k, { type: "json" })));
  assert.deepEqual(docs.map((d) => `${d.email} ${d.status}`).sort(), ["leser@example.com active", "offen@example.com pending"]);
  assert.equal(docs.find((d) => d.status === "active").sent.length, 1, "does not get the welcome issue twice");
  assert.deepEqual(await keys(other, "nl/sub/"), []);

  const leave = decodeURIComponent(/abmelden=([^"&\s<]+)/.exec(welcome.html)[1]);
  assert.equal((await post(newsletterFn, LIVE, { action: "unsubscribe", token: leave })).status, "removed");
  clock = FIXED + 30 * MINUTE;
  await scheduled(weeklyFn);
  assert.equal((await keys(real, "nl/sub/")).length, 1);
});

test("on a preview nothing is moved, and with a single storage nothing changes", async () => {
  await enter(PREVIEW, "test@example.com");
  await scheduled(drawFn, { deploy: { published: false } });
  assert.ok(await entryOf(other, "test@example.com"));
  assert.equal(await entryOf(real, "test@example.com"), null);
});
