// The Silvester special (TOUR.special): a voucher code that the website announces itself.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { TOUR, priceAt, specialPhase, specialPeriodText } from "../public/assets/js/tour-data.js";
import { priceCart, describeVoucher, specialRule, specialPrice, normalizeCode, MIN_TOTAL } from "../public/assets/js/pricing.js";
import { setDeps } from "../netlify/lib/deps.mjs";
import * as shop from "../netlify/lib/shop.mjs";
import { vouchers, findVoucher } from "../netlify/lib/vouchers.mjs";
import voucherFn from "../netlify/functions/voucher.mjs";
import { memoryStore, fakeStripe } from "../tools/fakes.mjs";

const SPECIAL = TOUR.special; // as set in the tour data
const SALE = TOUR.sale;
const TEST_SPECIAL = { name: "Silvester-Special", code: "NEW YEAR 2027", percent: 70, start: "2026-12-31T00:00:00+01:00", until: "2027-01-01T23:59:59+01:00" };
const HALF_PRICE = { percent: 50, until: "2027-01-31T23:59:59+01:00" };
const DURING = Date.parse("2026-12-31T20:00:00+01:00");
const BEFORE = Date.parse("2026-12-30T23:59:59+01:00");
const AFTER = Date.parse("2027-01-02T00:00:00+01:00");
let clock, stripe, mails, envVars;

beforeEach(() => {
  for (const s of TOUR.shows) s.capacity = { stehplatz: 100, vip: 100 };
  TOUR.special = { ...TEST_SPECIAL };
  TOUR.sale = { ...HALF_PRICE };
  clock = DURING;
  stripe = fakeStripe();
  mails = [];
  setDeps({
    store: memoryStore(),
    stripe,
    now: () => clock,
    log: () => {},
    fetch: async (url, init) => { mails.push(JSON.parse(init.body)); return new Response("{}", { status: 200 }); },
    env: (envVars = { TICKET_SECRET: "test-secret", RESEND_API_KEY: "re_test", MAIL_FROM: "ZAEVEN <tickets@example.com>", URL: "https://zaeven.example" }),
  });
});

const buyWith = (items, voucher) => shop.createCheckout({ items, voucher, origin: "https://zaeven.example" });
const cart = (qty = 1, categoryId = "stehplatz") => [{ showId: "berlin", categoryId, qty }];

test("special: the settings in the tour data make sense", () => {
  if (!SPECIAL) return; // switched off
  assert.match(SPECIAL.code, /^[A-Z0-9]+( [A-Z0-9]+)*$/, "words in capital letters: they become the cut-out letters on the home page");
  assert.ok(SPECIAL.code.split(" ").every((w) => w.length <= 6) && normalizeCode(SPECIAL.code).length <= 16, "fits on the coupon on a phone");
  assert.ok(SPECIAL.percent > 0 && SPECIAL.percent <= 90);
  const start = Date.parse(SPECIAL.start);
  assert.ok(start < Date.parse(SPECIAL.until));
  TOUR.special = SPECIAL;
  TOUR.sale = SALE;
  for (const cat of TOUR.categories) {
    assert.ok(specialPrice(cat) < priceAt(cat, start), `${cat.name}: with the code it is cheaper than without`);
    assert.ok(specialPrice(cat) >= MIN_TOTAL);
  }
});

test("special: announced before, usable from the first to the last second, then over (German time)", () => {
  assert.equal(specialPhase(BEFORE), "before");
  assert.equal(specialPhase(Date.parse("2026-12-30T23:00:00Z")), "active", "midnight in Germany");
  assert.equal(specialPhase(DURING), "active");
  assert.equal(specialPhase(Date.parse("2027-01-01T23:59:59+01:00")), "active");
  assert.equal(specialPhase(AFTER), "over");
  assert.equal(specialPhase(DURING, null), null, "no special set");
  assert.equal(specialPeriodText(), "31.12.2026, 0 Uhr bis 01.01.2027, 23:59 Uhr");
});

test("special: 70 % off the normal price, it replaces the half price and is not added to it", () => {
  const rule = specialRule();
  const p = priceCart([{ showId: "berlin", categoryId: "stehplatz", qty: 2 }, { showId: "kiel", categoryId: "vip", qty: 1 }], rule, DURING);
  assert.equal(p.problem, "");
  assert.deepEqual(p.lines.map((l) => [l.regular, l.price, l.unit]), [[2990, 1495, 897], [4500, 2250, 1350]]);
  assert.equal(p.total, 2 * 897 + 1350);
  assert.equal(p.subtotal, 2 * 2990 + 4500, "the discount is counted from the normal price");
  assert.equal(p.discount, p.subtotal - p.total);
  assert.equal(p.free, null);
  assert.deepEqual(TOUR.categories.map((c) => specialPrice(c)), [897, 1350]);
  assert.equal(describeVoucher(rule), "70 % Rabatt auf den normalen Preis");

  TOUR.sale = null; // same price without the campaign
  assert.equal(priceCart(cart(), rule, DURING).total, 897);
});

test("special: never makes a ticket more expensive than the campaign", () => {
  TOUR.sale = { percent: 80, until: HALF_PRICE.until };
  const p = priceCart(cart(2), specialRule(), DURING);
  assert.equal(p.total, 2 * 598, "the campaign price stays");
  assert.equal(p.discount, 0);
  assert.equal(p.problem, "Die Tickets sind gerade schon günstiger als mit dem Code NEW YEAR 2027.");
});

test("special: the code works in every spelling, but only in its period", () => {
  for (const typed of ["NEW YEAR 2027", "NEWYEAR2027", "new Year 2027", " New  Year 2027 ", "newyear2027"]) {
    assert.equal(findVoucher(typed, DURING).code, "NEW YEAR 2027", typed);
  }
  assert.throws(() => findVoucher("NEWYEAR2027", BEFORE), { code: "voucher_not_yet", message: "Der Gutschein NEW YEAR 2027 gilt erst ab 31. Dezember 2026 um 00:00 Uhr." });
  assert.throws(() => findVoucher("NEWYEAR2027", AFTER), { code: "voucher_expired" });
  TOUR.special = null;
  assert.throws(() => findVoucher("NEWYEAR2027", DURING), { code: "voucher_invalid" });
});

test("special: works next to the codes in Netlify, whatever is set there", () => {
  envVars.VOUCHERS = "{kein json";
  assert.deepEqual([...vouchers().keys()], ["NEWYEAR2027"]);
  envVars.VOUCHERS = JSON.stringify({ "new year 2027": { percent: 10 }, ANDERER: { percent: 20 } });
  assert.equal(findVoucher("NEWYEAR2027", DURING).percent, 70, "what the website promises wins");
  assert.equal(findVoucher("ANDERER", DURING).base, undefined, "other codes still come off the campaign price");
  assert.equal(priceCart(cart(), findVoucher("ANDERER", DURING), DURING).total, 1196);
});

test("special: the checkout charges 8,97 € and names the code, not the half price", async () => {
  await assert.rejects(async () => { clock = BEFORE; await buyWith(cart(), "NEWYEAR2027"); }, { code: "voucher_not_yet" });
  await assert.rejects(async () => { clock = AFTER; await buyWith(cart(), "NEWYEAR2027"); }, { code: "voucher_expired" });
  clock = DURING;
  const { id } = await buyWith([...cart(2), { showId: "kiel", categoryId: "vip", qty: 1 }], "new year 2027");
  const { params } = stripe.calls.at(-1);
  assert.deepEqual(params.line_items.map((l) => [l.quantity, l.price_data.unit_amount, l.price_data.product_data.name]), [
    [2, 897, "ZAEVEN Tour 2027 · Berlin · Stehplatz · Gutschein NEW YEAR 2027 (−70 %)"],
    [1, 1350, "ZAEVEN Tour 2027 · Kiel · VIP · Gutschein NEW YEAR 2027 (−70 %)"],
  ]);
  assert.equal(params.metadata.voucher, "NEW YEAR 2027");
  assert.equal("free" in params.metadata, false);

  stripe.pay(id);
  const order = await shop.fulfill(id);
  assert.equal(order.voucher, "NEW YEAR 2027");
  assert.equal(order.tickets.length, 3);
  assert.equal(mails.length, 1);
  assert.match(mails[0].html, /Stehplatz · Gutschein NEW YEAR 2027/);
  assert.doesNotMatch(mails[0].html, /14,95/, "no price in the mail that was not paid");
});

test("special: without the code the half price stays", async () => {
  await buyWith(cart(), "");
  const [line] = stripe.calls.at(-1).params.line_items;
  assert.equal(line.price_data.unit_amount, 1495);
  assert.match(line.price_data.product_data.name, /Aktionspreis \(−50 %\)$/);
});

test("HTTP: /api/voucher tells the cart that the percent comes off the normal price", async () => {
  const res = await voucherFn(new Request("https://x/api/voucher", { method: "POST", body: JSON.stringify({ code: "new Year 2027" }) }));
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).voucher, {
    code: "NEW YEAR 2027", percent: 70, free: 0, minQty: 1, categories: null, until: "2027-01-01T22:59:59.000Z", base: "regular",
  });
});
