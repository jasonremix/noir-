import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { TOUR, priceAt, saleAt, saleHeadline } from "../public/assets/js/tour-data.js";
import { setDeps, ShopError, storeName } from "../netlify/lib/deps.mjs";
import * as shop from "../netlify/lib/shop.mjs";
import { berlinTime } from "../netlify/lib/vouchers.mjs";
import { priceCart } from "../public/assets/js/pricing.js";
import webhook from "../netlify/functions/stripe-webhook.mjs";
import checkoutFn from "../netlify/functions/checkout.mjs";
import availabilityFn from "../netlify/functions/availability.mjs";
import checkinFn from "../netlify/functions/checkin.mjs";
import voucherFn from "../netlify/functions/voucher.mjs";
import { memoryStore, fakeStripe } from "../tools/fakes.mjs";

const OPEN = Date.parse(TOUR.presaleStart);
// The price campaign from the tour data. Most tests switch it off and check the normal prices;
// the "price campaign" tests at the end switch it back on.
const SALE = TOUR.sale;
let clock, store, stripe, mails, envVars;

function setCapacity(showId, catId, n) {
  TOUR.shows.find((s) => s.id === showId).capacity[catId] = n;
}

beforeEach(() => {
  for (const s of TOUR.shows) s.capacity = { stehplatz: null, vip: null };
  TOUR.sale = null;
  clock = OPEN + 60_000;
  store = memoryStore();
  stripe = fakeStripe();
  mails = [];
  setDeps({
    store,
    stripe,
    now: () => clock,
    log: () => {},
    fetch: async (url, init) => {
      mails.push({ url, body: JSON.parse(init.body) });
      return new Response("{}", { status: 200 });
    },
    env: (envVars = {
      TICKET_SECRET: "test-secret",
      STRIPE_WEBHOOK_SECRET: "whsec_test",
      CHECKIN_PIN: "tor-auf-123",
      RESEND_API_KEY: "re_test",
      MAIL_FROM: "ZAEVEN <tickets@example.com>",
      URL: "https://zaeven.example",
    }),
  });
});

const buy = (items) => shop.createCheckout({ items, origin: "https://zaeven.example" });

test("cart: merges lines, rejects unknown tickets and more than the maximum", () => {
  const cart = shop.normalizeCart([
    { showId: "berlin", categoryId: "vip", qty: 2 },
    { showId: "berlin", categoryId: "vip", qty: 1 },
  ]);
  assert.deepEqual(cart, [{ showId: "berlin", categoryId: "vip", qty: 3 }]);
  assert.throws(() => shop.normalizeCart([{ showId: "paris", categoryId: "vip", qty: 1 }]), { code: "invalid" });
  assert.throws(() => shop.normalizeCart([{ showId: "berlin", categoryId: "vip", qty: 0 }]), { code: "invalid" });
  assert.throws(() => shop.normalizeCart([{ showId: "berlin", categoryId: "vip", qty: TOUR.maxPerOrder + 1 }]), { code: "too_many" });
  assert.throws(() => shop.normalizeCart([]), { code: "empty" });
});

test("checkout is closed before the presale start, even with capacity", async () => {
  setCapacity("berlin", "stehplatz", 100);
  clock = OPEN - 1000;
  await assert.rejects(buy([{ showId: "berlin", categoryId: "stehplatz", qty: 1 }]), { code: "presale", status: 403 });
  const a = await shop.availability();
  assert.equal(a.shows.berlin.stehplatz.status, "presale");
});

test("a city without a capacity is not on sale", async () => {
  await assert.rejects(buy([{ showId: "kiel", categoryId: "stehplatz", qty: 1 }]), { code: "not_on_sale" });
  const a = await shop.availability();
  assert.equal(a.shows.kiel.stehplatz.status, "soon");
});

test("checkout builds a Stripe session with the right prices and reserves tickets", async () => {
  setCapacity("berlin", "stehplatz", 5);
  setCapacity("berlin", "vip", 5);
  const res = await buy([
    { showId: "berlin", categoryId: "stehplatz", qty: 2 },
    { showId: "berlin", categoryId: "vip", qty: 1 },
  ]);
  assert.match(res.url, /__dev\/checkout/);
  const { params } = stripe.calls[0];
  assert.equal(params.line_items[0].price_data.unit_amount, 2990);
  assert.equal(params.line_items[1].price_data.unit_amount, 4500);
  assert.equal(params.line_items[0].quantity, 2);
  assert.equal(params.success_url, "https://zaeven.example/danke.html?session_id={CHECKOUT_SESSION_ID}");
  assert.ok(params.expires_at * 1000 - clock >= 30 * 60 * 1000, "Stripe needs at least 30 minutes");
  const a = await shop.availability();
  assert.deepEqual(a.shows.berlin.stehplatz, { status: "low", remaining: 3 });
});

test("paused payment methods are left out of the Stripe checkout", async () => {
  const before = TOUR.pausedPaymentMethods;
  setCapacity("berlin", "stehplatz", 5);
  try {
    TOUR.pausedPaymentMethods = ["sepa_debit"];
    await buy([{ showId: "berlin", categoryId: "stehplatz", qty: 1 }]);
    assert.deepEqual(stripe.calls[0].params.excluded_payment_method_types, ["sepa_debit"]);
    TOUR.pausedPaymentMethods = [];
    await buy([{ showId: "berlin", categoryId: "stehplatz", qty: 1 }]);
    assert.equal("excluded_payment_method_types" in stripe.calls[1].params, false);
  } finally {
    TOUR.pausedPaymentMethods = before;
  }
});

test("sold out: the last tickets cannot be reserved twice", async () => {
  setCapacity("hamburg", "vip", 3);
  await buy([{ showId: "hamburg", categoryId: "vip", qty: 2 }]);
  await assert.rejects(buy([{ showId: "hamburg", categoryId: "vip", qty: 2 }]), (e) => e.code === "sold_out" && e.extra.remaining === 1);
  await buy([{ showId: "hamburg", categoryId: "vip", qty: 1 }]);
  const a = await shop.availability();
  assert.equal(a.shows.hamburg.vip.status, "soldout");
});

test("a failed line releases the holds of the lines before it", async () => {
  setCapacity("koeln", "stehplatz", 10);
  setCapacity("koeln", "vip", 1);
  await assert.rejects(buy([
    { showId: "koeln", categoryId: "stehplatz", qty: 4 },
    { showId: "koeln", categoryId: "vip", qty: 2 },
  ]), { code: "sold_out" });
  const a = await shop.availability();
  assert.equal(a.shows.koeln.stehplatz.remaining, 10);
});

test("parallel buyers never get more tickets than the capacity", async () => {
  setCapacity("leipzig", "stehplatz", 10);
  const results = await Promise.allSettled(
    Array.from({ length: 25 }, () => buy([{ showId: "leipzig", categoryId: "stehplatz", qty: 1 }]))
  );
  const ok = results.filter((r) => r.status === "fulfilled").length;
  const soldOut = results.filter((r) => r.status === "rejected" && r.reason.code === "sold_out").length;
  assert.equal(ok, 10);
  assert.equal(soldOut + results.filter((r) => r.status === "rejected" && r.reason.code === "busy").length, 15);
});

test("expired reservations come back", async () => {
  setCapacity("kiel", "vip", 2);
  await buy([{ showId: "kiel", categoryId: "vip", qty: 2 }]);
  assert.equal((await shop.availability()).shows.kiel.vip.status, "soldout");
  clock += 36 * 60 * 1000;
  assert.deepEqual((await shop.availability()).shows.kiel.vip, { status: "low", remaining: 2 });
});

test("paid session: tickets are issued once, mail goes out once, codes are stable", async () => {
  setCapacity("berlin", "stehplatz", 50);
  await buy([{ showId: "berlin", categoryId: "stehplatz", qty: 3 }]);
  const id = [...stripe.sessions.keys()][0];
  const paid = stripe.pay(id, { name: "Mia Muster", email: "mia@example.com" });

  const a = await shop.fulfill(paid);
  const b = await shop.fulfill(id); // second time (e.g. thank-you page and webhook)
  assert.equal(a.tickets.length, 3);
  assert.deepEqual(a.tickets, b.tickets);
  assert.match(a.tickets[0], /^BER-[0-9A-Z]{5}-[0-9A-Z]{5}$/);
  assert.equal(new Set(a.tickets).size, 3);
  assert.equal(mails.length, 1);
  assert.equal(mails[0].body.to[0], "mia@example.com");
  assert.equal(mails[0].body.attachments.length, 3);
  assert.match(mails[0].body.html, /ticket\.html\?c=BER-/);

  const inv = await store.get("inv/berlin/stehplatz", { type: "json" });
  assert.deepEqual(inv.orders, { [id]: 3 });
  assert.deepEqual(inv.holds, {});

  const view = await shop.orderView(id);
  assert.equal(view.email, "mi***@example.com");
  assert.equal(view.tickets[0].city, "Berlin");
  assert.equal(view.tickets[0].category, "Stehplatz");
});

test("unpaid sessions issue nothing", async () => {
  setCapacity("berlin", "vip", 5);
  await buy([{ showId: "berlin", categoryId: "vip", qty: 1 }]);
  const id = [...stripe.sessions.keys()][0];
  assert.deepEqual(await shop.orderView(id), { status: "pending" });
  assert.equal(mails.length, 0);
});

test("webhook: checks the signature, fulfils on completion, frees seats on expiry", async () => {
  setCapacity("muenchen", "stehplatz", 4);
  await buy([{ showId: "muenchen", categoryId: "stehplatz", qty: 2 }]);
  await buy([{ showId: "muenchen", categoryId: "stehplatz", qty: 2 }]);
  const [id1, id2] = [...stripe.sessions.keys()];

  const bad = await webhook(new Request("https://x/api/stripe-webhook", { method: "POST", headers: { "stripe-signature": "t=1,v1=nope" }, body: "{}" }));
  assert.equal(bad.status, 400);

  const done = stripe.signedEvent("checkout.session.completed", stripe.pay(id1), "whsec_test");
  const r1 = await webhook(new Request("https://x/api/stripe-webhook", { method: "POST", headers: { "stripe-signature": done.header }, body: done.payload }));
  assert.equal(r1.status, 200);
  assert.equal((await store.get(`order/${id1}`, { type: "json" })).tickets.length, 2);

  const exp = stripe.signedEvent("checkout.session.expired", stripe.expire(id2), "whsec_test");
  const r2 = await webhook(new Request("https://x/api/stripe-webhook", { method: "POST", headers: { "stripe-signature": exp.header }, body: exp.payload }));
  assert.equal(r2.status, 200);
  assert.deepEqual((await shop.availability()).shows.muenchen.stehplatz, { status: "low", remaining: 2 });
});

test("SEPA-Lastschrift: seats stay reserved while the bank confirms; tickets on success, seats back on failure", async () => {
  setCapacity("hamburg", "stehplatz", 3);
  await buy([{ showId: "hamburg", categoryId: "stehplatz", qty: 2 }]);
  await buy([{ showId: "hamburg", categoryId: "stehplatz", qty: 1 }]);
  const [ok, bad] = [...stripe.sessions.keys()];
  const send = async (type, obj) => {
    const ev = stripe.signedEvent(type, obj, "whsec_test");
    return webhook(new Request("https://x/api/stripe-webhook", { method: "POST", headers: { "stripe-signature": ev.header }, body: ev.payload }));
  };

  for (const id of [ok, bad]) assert.equal((await send("checkout.session.completed", stripe.processing(id))).status, 200);
  assert.equal(mails.length, 0, "no tickets before the money is there");
  assert.deepEqual(await shop.orderView(ok), { status: "processing", email: "fa***@example.com" });

  clock += 5 * 24 * 60 * 60 * 1000; // days later, long after the normal 35-minute hold
  assert.equal((await shop.availability()).shows.hamburg.stehplatz.status, "soldout");

  assert.equal((await send("checkout.session.async_payment_succeeded", stripe.pay(ok))).status, 200);
  assert.equal((await store.get(`order/${ok}`, { type: "json" })).tickets.length, 2);
  assert.equal(mails.length, 1);

  assert.equal((await send("checkout.session.async_payment_failed", structuredClone(stripe.sessions.get(bad)))).status, 200);
  assert.deepEqual((await shop.availability()).shows.hamburg.stehplatz, { status: "low", remaining: 1 });
  assert.deepEqual(await shop.orderView(bad), { status: "failed" });
  // opening the thank-you page again does not reserve the seat again
  assert.deepEqual((await shop.availability()).shows.hamburg.stehplatz, { status: "low", remaining: 1 });

  // weeks later the buyer has the Lastschrift returned: tickets are cancelled, seats go back on sale
  const order = await store.get(`order/${ok}`, { type: "json" });
  const dispute = { id: "dp_test_1", object: "dispute", payment_intent: order.paymentIntent, reason: "general" };
  assert.equal((await send("charge.dispute.created", dispute)).status, 200);
  assert.equal((await store.get(`ticket/${order.tickets[0]}`, { type: "json" })).status, "void");
  assert.equal((await store.get(`order/${ok}`, { type: "json" })).cancelReason, "dispute");
  assert.deepEqual((await shop.availability()).shows.hamburg.stehplatz, { status: "low", remaining: 3 });
});

test("door: valid once, then 'already'; wrong city; unknown code; refund voids", async () => {
  setCapacity("potsdam", "vip", 10);
  await buy([{ showId: "potsdam", categoryId: "vip", qty: 2 }]);
  const id = [...stripe.sessions.keys()][0];
  const order = await shop.fulfill(stripe.pay(id));
  const [c1, c2] = order.tickets;

  assert.equal((await shop.checkIn({ code: c1, showId: "potsdam" })).result, "ok");
  assert.equal((await shop.checkIn({ code: c1, showId: "potsdam" })).result, "already");
  assert.equal((await shop.checkIn({ code: c2, showId: "berlin" })).result, "wrong_show");
  assert.equal((await shop.checkIn({ code: "POT-AAAAA-AAAAA" })).result, "invalid");
  assert.equal((await shop.checkIn({ code: "quatsch" })).result, "invalid");

  const refund = await shop.handleRefund({ refunded: true, payment_intent: order.paymentIntent });
  assert.equal(refund.status, "refunded");
  assert.equal((await shop.checkIn({ code: c2, showId: "potsdam" })).result, "void");
  assert.equal((await shop.availability()).shows.potsdam.vip.remaining, 10);
});

test("two scanners at the same time: only one gets 'ok'", async () => {
  setCapacity("cottbus", "stehplatz", 10);
  await buy([{ showId: "cottbus", categoryId: "stehplatz", qty: 1 }]);
  const id = [...stripe.sessions.keys()][0];
  const [code] = (await shop.fulfill(stripe.pay(id))).tickets;
  const res = await Promise.all([1, 2, 3].map(() => shop.checkIn({ code, showId: "cottbus" })));
  assert.equal(res.filter((r) => r.result === "ok").length, 1);
});

test("HTTP: checkout and availability endpoints speak JSON, check-in needs the PIN", async () => {
  setCapacity("frankfurt", "stehplatz", 100);
  const r = await checkoutFn(new Request("https://zaeven.example/api/checkout", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ items: [{ showId: "frankfurt", categoryId: "stehplatz", qty: 2 }] }),
  }));
  assert.equal(r.status, 200);
  assert.ok((await r.json()).url);

  const bad = await checkoutFn(new Request("https://zaeven.example/api/checkout", { method: "POST", body: "{}" }));
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error, "empty");

  const av = await availabilityFn(new Request("https://zaeven.example/api/availability"));
  const data = await av.json();
  assert.equal(data.shows.frankfurt.stehplatz.status, "available");
  assert.equal(data.presaleStart, new Date(OPEN).toISOString());

  const wrong = await checkinFn(new Request("https://x/api/checkin", { method: "POST", body: JSON.stringify({ pin: "falsch", action: "login" }) }));
  assert.equal(wrong.status, 401);
  const right = await checkinFn(new Request("https://x/api/checkin", { method: "POST", body: JSON.stringify({ pin: "tor-auf-123", action: "stats" }) }));
  assert.equal(right.status, 200);
  assert.equal((await right.json()).rows.length, TOUR.shows.length * TOUR.categories.length);
});

test("ticket codes are deterministic and need the secret", () => {
  const a = shop.ticketCode("cs_test_abc", 0, "BER");
  assert.equal(a, shop.ticketCode("cs_test_abc", 0, "BER"));
  assert.notEqual(a, shop.ticketCode("cs_test_abc", 1, "BER"));
  assert.ok(shop.isTicketCode(a));
  setDeps({ env: { TICKET_SECRET: "other" } });
  assert.notEqual(a, shop.ticketCode("cs_test_abc", 0, "BER"));
});

test("presale start can be moved by environment variable (for test runs)", async () => {
  setDeps({ env: { PRESALE_START: "2026-12-01T00:00:00+01:00" } });
  clock = Date.parse("2026-12-11T12:00:00+01:00");
  setCapacity("berlin", "stehplatz", 100);
  const a = await shop.availability();
  assert.equal(a.shows.berlin.stehplatz.status, "available");
  assert.ok(ShopError);
});

test("Stripe test keys use their own storage, so test purchases never touch real seats or tickets", () => {
  const cases = { sk_live_abc: "zaeven-tickets", rk_live_abc: "zaeven-tickets", "": "zaeven-tickets", sk_test_abc: "zaeven-tickets-test", rk_test_abc: "zaeven-tickets-test" };
  for (const [key, name] of Object.entries(cases)) {
    setDeps({ env: { STRIPE_SECRET_KEY: key } });
    assert.equal(storeName(), name, key || "(no key)");
  }
});

// ------------------------------------------------------------------ vouchers (Gutscheine)
const ZAEVEN27 = { percent: 50, free: 1, from: "12.12.2026 03:00", until: "07.07.2027" };
const VALID = Date.parse("2026-12-20T12:00:00Z");
const buyWith = (items, voucher) => shop.createCheckout({ items, voucher, origin: "https://zaeven.example" });

test("voucher times are German time; a date without a time means the whole day", () => {
  assert.equal(new Date(berlinTime("12.12.2026 03:00")).toISOString(), "2026-12-12T02:00:00.000Z"); // winter: UTC+1
  assert.equal(new Date(berlinTime("07.07.2027", { endOfDay: true })).toISOString(), "2027-07-07T21:59:59.000Z"); // summer: UTC+2
  assert.equal(new Date(berlinTime("2027-07-07 23:59")).toISOString(), "2027-07-07T21:59:00.000Z");
  assert.equal(new Date(berlinTime("07.07.2027")).toISOString(), "2027-07-06T22:00:00.000Z");
  assert.ok(Number.isNaN(berlinTime("morgen")));
});

test("ZAEVEN27: half price and one free ticket, reserved and issued like any other ticket", async () => {
  envVars.VOUCHERS = JSON.stringify({ zaeven27: ZAEVEN27 });
  clock = VALID;
  setCapacity("berlin", "stehplatz", 50);
  await buyWith([{ showId: "berlin", categoryId: "stehplatz", qty: 1 }], " zaeven27 ");
  const { params } = stripe.calls[0];
  assert.equal(params.line_items.length, 1);
  assert.equal(params.line_items[0].quantity, 1);
  assert.equal(params.line_items[0].price_data.unit_amount, 1495);
  assert.match(params.line_items[0].price_data.product_data.name, /Gutschein ZAEVEN27 \(−50 %\)/);
  assert.match(params.custom_text.submit.message, /^Gutschein ZAEVEN27: Du bekommst zusätzlich 1 Freiticket \(Berlin · Stehplatz\)/);
  assert.deepEqual(params.metadata, { rid: params.metadata.rid, cart: "berlin:stehplatz:2", voucher: "ZAEVEN27", free: "berlin:stehplatz:1" });
  assert.equal(params.payment_intent_data.metadata.voucher, "ZAEVEN27");
  assert.equal((await shop.availability()).shows.berlin.stehplatz.status, "available");
  const inv = await store.get("inv/berlin/stehplatz", { type: "json" });
  assert.equal(Object.values(inv.holds)[0].qty, 2, "the free ticket takes a seat too");

  const id = [...stripe.sessions.keys()][0];
  const order = await shop.fulfill(stripe.pay(id));
  assert.equal(order.tickets.length, 2);
  assert.equal(order.voucher, "ZAEVEN27");
  assert.equal(order.amountTotal, 1495);
  assert.match(mails[0].body.html, /Stehplatz · Gutschein ZAEVEN27</);
  assert.match(mails[0].body.html, /Stehplatz · Freiticket \(Gutschein ZAEVEN27\)</);
  assert.equal(mails[0].body.attachments.length, 2);
});

test("ZAEVEN27 with several ticket types: all half price, the free ticket is the cheapest type", () => {
  const rule = { code: "ZAEVEN27", percent: 50, free: 1, minQty: 1, categories: null };
  const p = priceCart([
    { showId: "koeln", categoryId: "vip", qty: 2 },
    { showId: "kiel", categoryId: "stehplatz", qty: 1 },
  ], rule);
  assert.deepEqual(p.lines.map((l) => l.unit), [2250, 1495]);
  assert.deepEqual(p.free, { showId: "kiel", categoryId: "stehplatz", qty: 1 });
  assert.equal(p.total, 2 * 2250 + 1495);
  assert.equal(p.discount, 2 * 4500 + 2990 - p.total);
  assert.equal(priceCart([{ showId: "kiel", categoryId: "stehplatz", qty: 1 }], null).total, 2990);
});

test("vouchers: unknown, not yet valid, expired, broken settings and unmet conditions are refused", async () => {
  setCapacity("berlin", "stehplatz", 50);
  setCapacity("berlin", "vip", 50);
  const one = [{ showId: "berlin", categoryId: "stehplatz", qty: 1 }];
  envVars.VOUCHERS = JSON.stringify({ ZAEVEN27, NURVIP: { percent: 10, categories: ["vip"] }, CLIQUE: { free: 1, minQty: 4 }, KAPUTT: { percent: 95 } });

  clock = OPEN + 60_000; // 11.12.2026, before 12.12. 03:00
  await assert.rejects(buyWith(one, "ZAEVEN27"), { code: "voucher_not_yet" });
  clock = Date.parse("2027-07-07T21:59:00Z");
  await buyWith(one, "ZAEVEN27"); // 07.07.2027 23:59 German time: still valid
  clock = Date.parse("2027-07-07T22:00:01Z");
  await assert.rejects(buyWith(one, "ZAEVEN27"), { code: "voucher_expired" });

  clock = VALID;
  await assert.rejects(buyWith(one, "GIBTSNICHT"), { code: "voucher_invalid" });
  await assert.rejects(buyWith(one, "KAPUTT"), { code: "voucher_invalid" }, "more than 90 % is not accepted");
  await assert.rejects(buyWith(one, "NURVIP"), { code: "voucher_conditions", message: "Der Gutschein NURVIP gilt nur für VIP." });
  await assert.rejects(buyWith(one, "CLIQUE"), { code: "voucher_conditions", message: "Der Gutschein CLIQUE gilt ab 4 Tickets." });
  const inv = await store.get("inv/berlin/stehplatz", { type: "json" });
  assert.equal(Object.keys(inv.holds).length, 1, "refused vouchers reserve nothing");

  envVars.VOUCHERS = "{kein json";
  await assert.rejects(buyWith(one, "ZAEVEN27"), { code: "voucher_invalid" });
  envVars.VOUCHERS = "";
  await buyWith(one, ""); // no code: normal price
  assert.equal(stripe.calls.at(-1).params.line_items[0].price_data.unit_amount, 2990);
  assert.equal("voucher" in stripe.calls.at(-1).params.metadata, false);
});

test("a voucher with a limit: uses are reserved while paying, come back on expiry and refund", async () => {
  envVars.VOUCHERS = JSON.stringify({ NUR2: { percent: 20, max: 2 } });
  clock = VALID;
  setCapacity("hamburg", "stehplatz", 50);
  const one = [{ showId: "hamburg", categoryId: "stehplatz", qty: 1 }];
  await buyWith(one, "NUR2");
  await buyWith(one, "NUR2");
  await assert.rejects(buyWith(one, "NUR2"), { code: "voucher_used_up" });
  const inv = await store.get("inv/hamburg/stehplatz", { type: "json" });
  assert.equal(Object.keys(inv.holds).length, 2, "the refused order holds no seat");

  const [id1, id2] = [...stripe.sessions.keys()];
  await shop.releaseSession(stripe.expire(id2));
  await buyWith(one, "NUR2"); // the expired one is free again
  const order = await shop.fulfill(stripe.pay(id1));
  assert.deepEqual((await store.get("voucher/NUR2", { type: "json" })).orders, { [id1]: 1 });
  await assert.rejects(buyWith(one, "NUR2"), { code: "voucher_used_up" });

  await shop.handleRefund({ refunded: true, payment_intent: order.paymentIntent });
  assert.deepEqual((await store.get("voucher/NUR2", { type: "json" })).orders, {});
  await buyWith(one, "NUR2");
});

test("HTTP: /api/voucher describes a code without its limit; checkout passes the code on", async () => {
  envVars.VOUCHERS = JSON.stringify({ ZAEVEN27, NUR2: { percent: 20, max: 2 } });
  clock = VALID;
  const ask = (code) => voucherFn(new Request("https://x/api/voucher", { method: "POST", body: JSON.stringify({ code }) }));
  const ok = await ask("zaeven27");
  assert.equal(ok.status, 200);
  assert.deepEqual((await ok.json()).voucher, { code: "ZAEVEN27", percent: 50, free: 1, minQty: 1, categories: null, until: "2027-07-07T21:59:59.000Z" });
  assert.equal("max" in (await (await ask("NUR2")).json()).voucher, false);
  const bad = await ask("NOPE");
  assert.equal(bad.status, 404);
  assert.match((await bad.json()).message, /gibt es nicht/);

  setCapacity("leipzig", "vip", 10);
  const res = await checkoutFn(new Request("https://zaeven.example/api/checkout", {
    method: "POST",
    body: JSON.stringify({ items: [{ showId: "leipzig", categoryId: "vip", qty: 1 }], voucher: "ZAEVEN27" }),
  }));
  assert.equal(res.status, 200);
  assert.equal(stripe.calls.at(-1).params.line_items[0].price_data.unit_amount, 2250);
});

// ------------------------------------------------------------------ price campaign (Preisaktion)
const SALE_END = Date.parse("2027-01-31T23:59:59+01:00");
const stehplatz = () => TOUR.categories.find((c) => c.id === "stehplatz");
const vip = () => TOUR.categories.find((c) => c.id === "vip");

test("price campaign: all prices are halved until 31.01.2027 23:59 German time, then normal again", () => {
  assert.deepEqual(SALE, { percent: 50, until: "2027-01-31T23:59:59+01:00" });
  TOUR.sale = SALE;
  assert.equal(priceAt(stehplatz(), OPEN), 1495);
  assert.equal(priceAt(vip(), OPEN), 2250);
  assert.equal(priceAt(stehplatz(), SALE_END), 1495, "the whole 31st still counts");
  assert.equal(priceAt(stehplatz(), SALE_END + 1000), 2990);
  assert.equal(priceAt(vip(), SALE_END + 1000), 4500);
  assert.equal(saleAt(SALE_END + 1000), null);
  assert.equal(saleHeadline(), "Alle Preise bis 31.01.2027 halbiert");
  assert.equal(saleAt(OPEN, { percent: 50, start: "2027-01-01T00:00:00+01:00", until: SALE.until }), null, "a campaign with a start waits for it");
  TOUR.sale = null;
  assert.equal(priceAt(stehplatz(), OPEN), 2990);
});

test("price campaign: the checkout charges half price and the ticket mail shows the price that was paid", async () => {
  TOUR.sale = SALE;
  setCapacity("berlin", "stehplatz", 5);
  setCapacity("berlin", "vip", 5);
  clock = SALE_END - 60_000;
  await buy([
    { showId: "berlin", categoryId: "stehplatz", qty: 2 },
    { showId: "berlin", categoryId: "vip", qty: 1 },
  ]);
  const { params } = stripe.calls[0];
  assert.deepEqual(params.line_items.map((l) => l.price_data.unit_amount), [1495, 2250]);
  assert.match(params.line_items[0].price_data.product_data.name, /Berlin · Stehplatz · Aktionspreis \(−50 %\)$/);
  assert.equal(params.metadata.sale, "50");

  clock = SALE_END + 60_000; // paid a little after the end: the price of the checkout stays
  const id = [...stripe.sessions.keys()][0];
  const order = await shop.fulfill(stripe.pay(id));
  assert.equal(order.amountTotal, 2 * 1495 + 2250);
  assert.equal(order.sale, 50);
  assert.match(mails[0].body.html, /Stehplatz · 14,95\s€</);
  assert.match(mails[0].body.html, /VIP · 22,50\s€</);
  assert.doesNotMatch(mails[0].body.html, /29,90|45,00/);
});

test("price campaign: after 31.01.2027 the checkout charges the normal price again", async () => {
  TOUR.sale = SALE;
  setCapacity("berlin", "stehplatz", 5);
  clock = SALE_END + 1000;
  await buy([{ showId: "berlin", categoryId: "stehplatz", qty: 1 }]);
  const { params } = stripe.calls[0];
  assert.equal(params.line_items[0].price_data.unit_amount, 2990);
  assert.doesNotMatch(params.line_items[0].price_data.product_data.name, /Aktion/);
  assert.equal("sale" in params.metadata, false);
  const order = await shop.fulfill(stripe.pay([...stripe.sessions.keys()][0]));
  assert.equal("sale" in order, false);
  assert.match(mails[0].body.html, /Stehplatz · 29,90\s€</);
});

test("price campaign: a voucher comes off the campaign price, the free ticket stays", async () => {
  TOUR.sale = SALE;
  const rule = { code: "ZAEVEN27", percent: 50, free: 1, minQty: 1, categories: null };
  const p = priceCart([
    { showId: "koeln", categoryId: "vip", qty: 2 },
    { showId: "kiel", categoryId: "stehplatz", qty: 1 },
  ], rule, VALID);
  assert.deepEqual(p.lines.map((l) => [l.regular, l.price, l.unit]), [[4500, 2250, 1125], [2990, 1495, 747]]);
  assert.equal(p.subtotal, 2 * 2250 + 1495);
  assert.equal(p.total, 2 * 1125 + 747);
  assert.equal(p.discount, p.subtotal - p.total, "the voucher line shows only what the voucher takes off");
  assert.deepEqual(p.free, { showId: "kiel", categoryId: "stehplatz", qty: 1 });

  envVars.VOUCHERS = JSON.stringify({ ZAEVEN27 });
  setCapacity("berlin", "stehplatz", 50);
  clock = VALID;
  await buyWith([{ showId: "berlin", categoryId: "stehplatz", qty: 1 }], "ZAEVEN27");
  const { params } = stripe.calls[0];
  assert.equal(params.line_items[0].price_data.unit_amount, 747);
  assert.match(params.line_items[0].price_data.product_data.name, /Stehplatz · Aktionspreis \(−50 %\) · Gutschein ZAEVEN27 \(−50 %\)$/);
  assert.equal(params.metadata.sale, "50");
  assert.equal(params.metadata.free, "berlin:stehplatz:1");
});
