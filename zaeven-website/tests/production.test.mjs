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
const inquiry = page.slice(page.indexOf('name="musikproduktion"'));
const booking = page.slice(page.indexOf("data-book-form"), page.indexOf('name="musikproduktion"'));
const tagOf = (name, html = inquiry) => html.match(new RegExp(`<(?:input|select|textarea)[^>]*name="${name}"[^>]*>`))?.[0] ?? "";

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

test("music production: inquiry form goes to Netlify Forms with all required fields, no payment in it", () => {
  assert.match(page, /<form[^>]*name="musikproduktion"[^>]*method="POST"[^>]*action="\/anfrage-danke\.html"[^>]*data-netlify="true"[^>]*netlify-honeypot="website"/);
  assert.match(page, /<input type="hidden" name="form-name" value="musikproduktion">/);
  assert.ok(existsSync(new URL("../public/anfrage-danke.html", import.meta.url)), "thank-you page exists");
  for (const name of ["vorname", "nachname", "email", "paket", "projekt", "vertrag", "alter", "bedingungen", "datenschutz"]) {
    assert.match(tagOf(name), /\srequired[\s>]/, `${name} is required`);
  }
  assert.ok(tagOf("kuenstlername"), "artist name field");
  assert.ok(tagOf("vertreter_name") && tagOf("vertreter_email"), "fields for the legal guardians");
  const contract = [...inquiry.matchAll(/name="vertrag" value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(contract, ["Digital", "Per Post (Zusatzleistung)", "Per Post mit Rückversand des unterschriebenen Originals (Zusatzleistung)"]);
  assert.match(text(page), /noch keine verbindliche Buchung/);
  assert.doesNotMatch(inquiry.split("</form>")[0], /checkout|stripe/i, "the inquiry itself costs nothing");
});

test("music production: linked from the homepage menu, Summer Records logo, privacy section", () => {
  const home = read("index.html");
  assert.match(home.match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0], /href="\/music-production\.html">Music Production</);
  assert.match(home, /footer-logos__label" src="\/assets\/img\/summer-records\.webp" alt="Summer Records"/);
  assert.ok(existsSync(new URL("../public/assets/img/summer-records.webp", import.meta.url)));
  assert.match(read("datenschutz.html"), /<h2 id="produktion">/);
  assert.match(page, /href="\/datenschutz\.html#produktion"/);
});

// ---- inquiry mail via Resend (netlify/functions/submission-created.mjs)
import { setDeps } from "../netlify/lib/deps.mjs";
import { handler as submissionCreated } from "../netlify/functions/submission-created.mjs";

const SUBMISSION = {
  id: "sub1",
  form_name: "musikproduktion",
  data: {
    "form-name": "musikproduktion", kuenstlername: "MC <Test>", vorname: "Mia", nachname: "Muster", email: "mia@example.com",
    paket: "04 Full Song Production · 399 €", projekt: "Hardstyle-Song\n<b>Demo</b> folgt", vertrag: "Digital",
    alter: "unter 18", vertreter_name: "Eva Muster", vertreter_email: "eva@example.com", bedingungen: "ja", datenschutz: "ja",
  },
};
function captureMails(env) {
  const sent = [];
  setDeps({
    env: { RESEND_API_KEY: "re_test", MAIL_FROM: "ZAEVEN Tickets <tickets@zaeven.eu>", NEWSLETTER_FROM: "", MAIL_REPLY_TO: "", ANFRAGE_AN: "", ...env },
    fetch: async (url, init) => { sent.push({ url, headers: init.headers, body: JSON.parse(init.body) }); return new Response("{}", { status: 200 }); },
    log: () => {},
  });
  return sent;
}
const submit = (payload) => submissionCreated({ body: JSON.stringify({ payload }) });

test("inquiry mail: every inquiry goes to ANFRAGE_AN via Resend, a reply goes to the person asking", async () => {
  const sent = captureMails({ ANFRAGE_AN: "Studio <studio@zaeven.eu>", MAIL_REPLY_TO: "info@zaeven.eu" });
  assert.equal((await submit(SUBMISSION)).statusCode, 200);
  assert.equal(sent.length, 1);
  const { url, headers, body: m } = sent[0];
  assert.equal(url, "https://api.resend.com/emails");
  assert.equal(headers["idempotency-key"], "anfrage-sub1", "a repeated event does not send the mail twice");
  assert.deepEqual(m.to, ["Studio <studio@zaeven.eu>"]);
  assert.equal(m.from, "ZAEVEN Tickets <tickets@zaeven.eu>");
  assert.equal(m.reply_to, "mia@example.com");
  assert.equal(m.subject, "Neue Anfrage: 04 Full Song Production · 399 € – MC <Test> (Mia Muster) – unter 18");
  assert.match(m.html, /MC &lt;Test&gt;/);
  assert.doesNotMatch(m.html, /<b>Demo/, "form input is escaped");
  for (const v of ["Paket: 04 Full Song Production", "Vertragsabschluss: Digital", "Gesetzliche Vertreter: Eva Muster", "E-Mail der Vertreter: eva@example.com", "Musikprojekt: Hardstyle-Song", "Unter 18:"]) {
    assert.ok(m.text.includes(v), `text contains "${v}"`);
  }
});

test("inquiry mail: other forms are ignored; fallback recipients; no key = no mail, no error", async () => {
  let sent = captureMails({ MAIL_REPLY_TO: "Support <support@zaeven.eu>" });
  await submit({ id: "a1", form_name: "ticket-alarm", data: { email: "fan@example.com" } });
  assert.equal(sent.length, 0, "Ticket-Alarm sign-ups are not mailed");
  await submit(SUBMISSION);
  assert.deepEqual(sent[0].body.to, ["Support <support@zaeven.eu>"]);
  sent = captureMails({});
  await submit(SUBMISSION);
  assert.deepEqual(sent[0].body.to, ["info@zaeven.eu"]);
  sent = captureMails({ RESEND_API_KEY: "" });
  assert.equal((await submit(SUBMISSION)).statusCode, 200);
  assert.equal((await submissionCreated({ body: "kein json" })).statusCode, 200);
  assert.equal(sent.length, 0);
});

// ---- booking via Stripe (netlify/functions/produktion-checkout.mjs, production.mjs, stripe-webhook.mjs)
import { PACKAGES as SERVER, CONTRACT_OPTIONS, WIDERRUF, WIDERRUF_FORM, packageLabel } from "../netlify/lib/production.mjs";
import produktionCheckout from "../netlify/functions/produktion-checkout.mjs";
import webhook from "../netlify/functions/stripe-webhook.mjs";
import { memoryStore, fakeStripe } from "../tools/fakes.mjs";
import { TOUR } from "../public/assets/js/tour-data.js";

test("booking form: same packages and prices as the server, required consents, AGB with Widerrufsbelehrung", () => {
  assert.deepEqual(SERVER.map(packageLabel), PACKAGES.map(([num, name, price]) => `${num} ${name} · ${price}`), "server prices = page prices");
  const options = [...booking.matchAll(/<option value="(\d\d)">(.*?)<\/option>/g)].map((m) => [m[1], text(m[2])]);
  assert.deepEqual(options, SERVER.map((p) => [p.id, packageLabel(p)]));
  for (const name of ["paket", "vorname", "nachname", "email", "projekt", "vertrag", "volljaehrig", "agb", "datenschutz"]) {
    assert.match(tagOf(name, booking), /\srequired[\s>]/, `${name} is required for a booking`);
  }
  assert.doesNotMatch(tagOf("start", booking), /required/, "starting early is voluntary");
  assert.match(tagOf("projekt", booking), /maxlength="500"/, "fits into Stripe metadata");
  assert.deepEqual([...booking.matchAll(/name="vertrag" value="([^"]+)"/g)].map((m) => m[1]), CONTRACT_OPTIONS);
  assert.equal((page.match(/href="#buchen" data-pick="\d\d">Jetzt buchen</g) || []).length, 7, "every card can be booked");
  assert.match(booking, /href="\/agb-produktion\.html#widerruf"/);
  const agb = text(read("agb-produktion.html"));
  for (const line of [...WIDERRUF, ...WIDERRUF_FORM.slice(1)]) assert.ok(agb.includes(line), `AGB page shows: ${line.slice(0, 60)}`);
  assert.ok(existsSync(new URL("../public/buchung-danke.html", import.meta.url)), "page after payment exists");
});

let stripe, mails, store;
function bookingDeps({ resendStatus = 200 } = {}) {
  stripe = fakeStripe();
  store = memoryStore();
  mails = [];
  setDeps({
    store, stripe, log: () => {}, now: () => Date.parse("2026-12-19T12:00:00Z"),
    env: { RESEND_API_KEY: "re_test", MAIL_FROM: "ZAEVEN Tickets <tickets@zaeven.eu>", NEWSLETTER_FROM: "", MAIL_REPLY_TO: "", ANFRAGE_AN: "label@example.com", STRIPE_WEBHOOK_SECRET: "whsec_test" },
    fetch: async (url, init) => { mails.push({ headers: init.headers, body: JSON.parse(init.body) }); return new Response("{}", { status: resendStatus }); },
  });
}
const BOOKING = {
  paket: "04", kuenstlername: "MC Mia", vorname: "Mia", nachname: "Muster", email: "mia@example.com",
  projekt: "Hardstyle-Song mit Hook, Demo folgt per Link", vertrag: "Digital", volljaehrig: true, agb: true, start: true, datenschutz: true,
  price: 1, unit_amount: 1,
};
const BOOKED = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" }).format(new Date());
const book = (body) => produktionCheckout(new Request("https://zaeven.example/api/produktion-checkout", { method: "POST", body: JSON.stringify(body) }));
const hook = (type, obj) => {
  const e = stripe.signedEvent(type, obj, "whsec_test");
  return webhook(new Request("https://x/api/stripe-webhook", { method: "POST", headers: { "stripe-signature": e.header }, body: e.payload }));
};

test("booking checkout: the price comes from the server, 18+ and consents are required", async () => {
  bookingDeps();
  const res = await book(BOOKING);
  assert.equal(res.status, 200);
  assert.ok((await res.json()).url);
  const { params } = stripe.calls[0];
  assert.equal(params.line_items.length, 1);
  assert.equal(params.line_items[0].quantity, 1);
  assert.equal(params.line_items[0].price_data.unit_amount, 39900, "399 € from the server, not from the browser");
  assert.equal(params.customer_email, "mia@example.com");
  assert.equal(params.metadata.kind, "produktion");
  assert.equal(params.metadata.paket, "04 Full Song Production · 399 €");
  assert.equal(params.metadata.start, "sofort");
  assert.equal(params.success_url, "https://zaeven.example/buchung-danke.html");
  assert.match(params.cancel_url, /music-production\.html\?abgebrochen=1#buchen$/);
  assert.deepEqual(params.excluded_payment_method_types, TOUR.pausedPaymentMethods?.length ? [...TOUR.pausedPaymentMethods] : undefined);
  assert.ok(!("discounts" in params) && !("allow_promotion_codes" in params), "no vouchers for packages");
  for (const v of Object.values(params.metadata)) assert.ok(String(v).length <= 500, "Stripe metadata limit");

  for (const [change, code] of [[{ volljaehrig: false }, "adult"], [{ paket: "99" }, "invalid"], [{ agb: false }, "consent"], [{ datenschutz: undefined }, "consent"], [{ projekt: "kurz" }, "invalid"], [{ email: "keine-mail" }, "invalid"], [{ vertrag: "Fax" }, "invalid"]]) {
    const r = await book({ ...BOOKING, ...change });
    assert.equal(r.status, 400, JSON.stringify(change));
    assert.equal((await r.json()).error, code, JSON.stringify(change));
  }
  assert.equal(stripe.calls.length, 1, "no Stripe session for an invalid booking");
});

test("booking webhook: paid booking mails the buyer (with Widerrufsbelehrung) and ANFRAGE_AN once, no tickets", async () => {
  bookingDeps();
  await book(BOOKING);
  const [id] = [...stripe.sessions.keys()];
  assert.equal((await hook("checkout.session.completed", stripe.processing(id, { email: "mia@example.com" }))).status, 200);
  assert.equal(mails.length, 0, "not paid yet: no mail");

  assert.equal((await hook("checkout.session.async_payment_succeeded", stripe.pay(id, { email: "mia@example.com" }))).status, 200);
  assert.equal(mails.length, 2);
  const [buyer, us] = mails;
  assert.ok(JSON.stringify(buyer.body.to).includes("mia@example.com"));
  assert.equal(buyer.body.subject, "Deine Buchung: 04 Full Song Production · 399 €");
  for (const part of ["Bezahlt: 399 €", "Widerrufsrecht", "Muster-Widerrufsformular", "vor Ablauf der Widerrufsfrist anfangen", "agb-produktion.html", `Gebucht am: ${BOOKED}`, "Vertrag widerrufen: https://zaeven.eu/widerruf.html?buchung=04%20Full%20Song%20Production"]) assert.ok(buyer.body.text.includes(part), part);
  assert.match(buyer.body.html, /<a href="https:\/\/zaeven\.eu\/widerruf\.html\?buchung=[^"]+"[^>]*>Vertrag widerrufen<\/a>/);
  assert.equal(buyer.headers["idempotency-key"], `buchung-${id}`);
  assert.equal(us.body.subject, "Neue Buchung (bezahlt): 04 Full Song Production · 399 € – MC Mia (Mia Muster)");
  assert.equal(us.body.reply_to, "mia@example.com");
  assert.equal(us.headers["idempotency-key"], `buchung-intern-${id}`);
  assert.ok(JSON.stringify(us.body.to).includes("label@example.com"));
  assert.ok(await store.get(`produktion/${id}`, { type: "json" }), "marker stored");
  assert.equal(await store.get(`order/${id}`, { type: "json" }), null, "no ticket order");

  assert.equal((await hook("checkout.session.completed", stripe.pay(id, { email: "mia@example.com" }))).status, 200);
  assert.equal(mails.length, 2, "a repeated event sends nothing");
  assert.equal((await hook("checkout.session.expired", stripe.expire(id))).status, 200);
  assert.equal(mails.length, 2);
});

test("booking webhook: if Resend fails, Stripe gets a 500 and retries later", async () => {
  bookingDeps({ resendStatus: 500 });
  await book(BOOKING);
  const [id] = [...stripe.sessions.keys()];
  assert.equal((await hook("checkout.session.completed", stripe.pay(id))).status, 500);
  assert.equal(await store.get(`produktion/${id}`, { type: "json" }), null, "no marker, so the retry sends the mails");
});
