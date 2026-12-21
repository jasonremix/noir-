// What a VIP ticket includes (perks in tour-data.js) has to read the same everywhere: on the start page, in the checkout,
// in the ticket mail and in the newsletter. "Spendiert von" comes with the small Summer Records logo.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { TOUR, categoryById } from "../public/assets/js/tour-data.js";
import { perksText, perkList, sponsorHtml } from "../public/assets/js/perks.js";
import { setDeps } from "../netlify/lib/deps.mjs";
import * as shop from "../netlify/lib/shop.mjs";
import { sendTicketMail } from "../netlify/lib/mail.mjs";
import { ISSUES } from "../netlify/lib/newsletter-content.mjs";
import { renderIssueMail } from "../netlify/lib/newsletter-mail.mjs";
import { memoryStore, fakeStripe } from "../tools/fakes.mjs";

const SITE = "https://zaeven.example";
const LOGO = `<img src="${SITE}/assets/img/summer-records-mail.png" alt="Summer Records"`;
const vip = categoryById("vip");
const inHtml = (s) => s.replace(/&/g, "&amp;");
const count = (text, part) => text.split(part).length - 1;
let stripe, mails;

beforeEach(() => {
  for (const s of TOUR.shows) s.capacity = { stehplatz: 5, vip: 5 };
  stripe = fakeStripe();
  mails = [];
  setDeps({
    store: memoryStore(),
    stripe,
    now: () => Date.parse(TOUR.presaleStart) + 60_000,
    log: () => {},
    fetch: async (_url, init) => {
      mails.push(JSON.parse(init.body));
      return new Response("{}", { status: 200 });
    },
    env: { TICKET_SECRET: "test-secret", RESEND_API_KEY: "re_test", MAIL_FROM: "ZAEVEN <tickets@example.com>", URL: SITE },
  });
});

const both = [{ showId: "berlin", categoryId: "vip", qty: 1 }, { showId: "berlin", categoryId: "stehplatz", qty: 1 }];

test("VIP: the extras as a sentence and as a list, nothing for the Stehplatz", () => {
  assert.equal(perksText(vip), "Meet & Greet mit ZAEVEN, kostenloses Essen und kostenlose Anfahrt oder Abholung mit Chauffeur");
  assert.deepEqual(perkList(vip), ["Meet & Greet mit ZAEVEN", "Kostenloses Essen", "Kostenlose Anfahrt oder Abholung mit Chauffeur"]);
  assert.match(sponsorHtml(vip), /spendiert von <img [^>]*summer-records\.webp" alt="Summer Records"/);
  const standing = categoryById("stehplatz");
  assert.deepEqual([perksText(standing), perkList(standing), sponsorHtml(standing)], ["", [], ""]);
});

test("VIP: section and FAQ on the start page say the same as the tour data", async () => {
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const list = html.match(/<ul class="vip__perks">([\s\S]*?)<\/ul>/)[1];
  assert.deepEqual([...list.matchAll(/<span>([^<]+)<\/span>/g)].map((m) => m[1]), perkList(vip).map(inHtml));
  assert.ok(html.includes(inHtml(perksText(vip))), "the answer in the FAQ");
  assert.equal(count(html, "spendiert von <img"), 2, "section and FAQ show the logo");
  assert.doesNotMatch(html, /spendiert von Summer/);
});

test("VIP: the checkout names the extras on the VIP line only", async () => {
  await shop.createCheckout({ items: both, origin: SITE });
  const [one, two] = stripe.calls[0].params.line_items.map((l) => l.price_data.product_data);
  assert.match(one.name, /· VIP/);
  assert.ok(one.description.endsWith(`Mit dabei: ${perksText(vip)}`), one.description);
  assert.doesNotMatch(two.description, /Mit dabei/);
});

test("VIP: the ticket mail names the extras with the small logo, once for the VIP ticket", async () => {
  await shop.createCheckout({ items: both, origin: SITE });
  await shop.fulfill(stripe.pay([...stripe.sessions.keys()][0]));
  const [mail] = mails;
  assert.ok(mail.html.includes(`Mit dabei: ${inHtml(perksText(vip))}, spendiert von ${LOGO}`), mail.html);
  assert.equal(count(mail.html, "Mit dabei:"), 1);
  assert.equal(count(mail.text, `Mit dabei: ${perksText(vip)}, spendiert von Summer Records`), 1);

  const png = await readFile(new URL("../public/assets/img/summer-records-mail.png", import.meta.url));
  assert.equal(png.subarray(1, 4).toString(), "PNG", "mail programs do not show WebP reliably");
});

test("VIP: without the address of the website the mail shows the name instead of a broken picture", async () => {
  const order = { id: "cs_1", email: "mia@example.com", name: "Mia", items: [both[0]], tickets: ["ZVN-AAAA-0001"] };
  await sendTicketMail({ order, origin: "" });
  assert.match(mails[0].html, /spendiert von Summer Records</);
  assert.doesNotMatch(mails[0].html, /<img[^>]*summer-records/);
});

test("VIP: a won Golden Ticket keeps its own text", async () => {
  const order = { id: "gw_1", email: "mia@example.com", name: "Mia", giveaway: "golden", items: [{ ...both[0], qty: 2 }], tickets: ["ZVN-AAAA-0001", "ZVN-AAAA-0002"] };
  await sendTicketMail({ order, origin: SITE });
  assert.match(mails[0].html, /Goldenes Ticket/);
  assert.doesNotMatch(mails[0].html + mails[0].text, /Mit dabei/);
});

test("VIP: the newsletter lists the extras under the VIP price, with the logo", () => {
  const issue = ISSUES.find((i) => i.id === "stehplatz-oder-vip");
  const mail = renderIssueMail(issue, { now: Date.parse(TOUR.presaleStart), origin: SITE }, { unsubPage: SITE, unsubOneClick: SITE });
  for (const perk of perkList(vip)) assert.ok(mail.html.includes(`>${inHtml(perk)}<`), perk);
  assert.equal(count(mail.html, `spendiert von ${LOGO}`), 1);
  assert.match(mail.text, /VIP[^\n]*\nMeet & Greet mit ZAEVEN\nKostenloses Essen\n[^\n]+Chauffeur\nspendiert von Summer Records\n/);
});
