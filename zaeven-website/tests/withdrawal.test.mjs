import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setDeps } from "../netlify/lib/deps.mjs";
import widerruf from "../netlify/functions/widerruf.mjs";
import { memoryStore } from "../tools/fakes.mjs";
import { SEITEN } from "../tools/seiten.mjs";

// "Vertrag widerrufen" (§ 356a BGB): public/widerruf.html, netlify/lib/withdrawal.mjs
let mails, clock;
function setup({ status = () => 200, env = {} } = {}) {
  mails = [];
  clock = Date.parse("2026-12-21T14:05:33+01:00");
  setDeps({
    store: memoryStore(), log: () => {}, now: () => clock,
    env: { TICKET_SECRET: "s", RESEND_API_KEY: "re_test", MAIL_FROM: "ZAEVEN Tickets <tickets@zaeven.eu>", NEWSLETTER_FROM: "", MAIL_REPLY_TO: "", ANFRAGE_AN: "label@example.com", ...env },
    fetch: async (url, init) => {
      const mail = { key: init.headers["idempotency-key"], ...JSON.parse(init.body) };
      mails.push(mail);
      return new Response("{}", { status: status(mail) });
    },
  });
}
const FORM = { id: "7b1f2f5e-0000-4000-8000-000000000001", vertrag: "04 Full Song Production · 399 €, gebucht am 19.12.2026", name: "Mia <Muster>", email: "Mia@Example.com", website: "" };
const send = async (change = {}) => {
  const res = await widerruf(new Request("https://x/api/widerruf", { method: "POST", body: JSON.stringify({ ...FORM, ...change }) }));
  return { status: res.status, ...(await res.json()) };
};

test("withdrawal: goes to us first, then the person gets the acknowledgment with content, date and time", async () => {
  setup();
  const r = await send();
  assert.deepEqual(r, { status: 200, received: "21.12.2026 um 14:05:33 Uhr", mailed: true });
  assert.equal(mails.length, 2);
  const [us, person] = mails;
  assert.deepEqual(us.to, ["label@example.com"]);
  assert.equal(us.reply_to, "mia@example.com");
  assert.match(us.subject, /^Widerruf: 04 Full Song Production/);
  assert.deepEqual(person.to, ["mia@example.com"]);
  assert.equal(person.subject, "Eingangsbestätigung: Dein Widerruf");
  for (const m of mails) {
    for (const part of ["Hiermit widerrufe ich", "04 Full Song Production · 399 €, gebucht am 19.12.2026", "Mia <Muster>", "mia@example.com", "21.12.2026 um 14:05:33 Uhr"]) assert.ok(m.text.includes(part), part);
    assert.match(m.html, /Mia &lt;Muster&gt;/, "typed text is escaped");
  }
});

test("withdrawal: sent twice from the same form = the same mails with the first time of receipt", async () => {
  setup();
  await send();
  clock += 3 * 60 * 1000;
  const again = await send();
  assert.equal(again.received, "21.12.2026 um 14:05:33 Uhr");
  assert.deepEqual(mails.slice(2), mails.slice(0, 2), "Resend drops them by their idempotency key");
  await send({ vertrag: "01 Songwriting" });
  assert.notEqual(mails[4].key, mails[0].key, "another contract is another withdrawal");
});

test("withdrawal: what is missing gets a clear message, nothing is swallowed without a word", async () => {
  setup();
  for (const change of [{ vertrag: " " }, { name: "" }, { email: "keine-mail" }, { vertrag: "siehe https://spam.example" }, { name: "www.spam.example" }, { website: "bot" }]) {
    const r = await send(change);
    assert.equal(r.status, 400, JSON.stringify(change));
    assert.ok(r.message.length > 10);
  }
  assert.match((await send({ website: "bot" })).message, /info@zaeven\.eu/, "names the other way even if a password manager filled the hidden field");
  assert.equal(mails.length, 0);
  assert.equal((await widerruf(new Request("https://x/api/widerruf"))).status, 405);
  setup({ env: { RESEND_API_KEY: "" } });
  const off = await send();
  assert.equal(off.status, 503);
  assert.match(off.message, /info@zaeven\.eu/);
});

test("withdrawal: if the mail to us fails, the page says so and a retry works", async () => {
  let down = true;
  setup({ status: () => (down ? 500 : 200) });
  const r = await send();
  assert.equal(r.status, 502);
  assert.match(r.message, /info@zaeven\.eu/);
  assert.equal(mails.length, 1, "no acknowledgment for something that did not arrive");
  down = false;
  assert.equal((await send()).status, 200);
});

test("withdrawal: if only the acknowledgment fails, we are asked to send it by hand", async () => {
  setup({ status: (m) => (m.to[0] === "mia@example.com" ? 422 : 200) });
  const r = await send();
  assert.equal(r.status, 200);
  assert.equal(r.mailed, false);
  assert.match(mails[2].subject, /^Bitte selbst bestätigen/);
  assert.deepEqual(mails[2].to, ["label@example.com"]);
  assert.match(mails[2].text, /21\.12\.2026 um 14:05:33 Uhr/);
});

test("withdrawal: nobody can flood an address, the next day it works again", async () => {
  setup();
  for (let i = 0; i < 5; i++) assert.equal((await send({ vertrag: `Versuch ${i}` })).status, 200);
  const r = await send({ vertrag: "Versuch 6" });
  assert.equal(r.status, 429);
  assert.match(r.message, /info@zaeven\.eu/);
  assert.equal((await send({ vertrag: "Versuch 1" })).status, 200, "a repeated click is not counted");
  assert.equal((await send({ email: "andere@example.com" })).status, 200);
  clock += 24 * 60 * 60 * 1000;
  assert.equal((await send({ vertrag: "Versuch 6" })).status, 200);
});

test("withdrawal: labels, links and texts the law asks for", () => {
  const read = (file) => readFileSync(new URL(`../public/${file}`, import.meta.url), "utf8");
  const page = read("widerruf.html");
  assert.match(page, /<h1>Vertrag widerrufen<\/h1>/);
  assert.match(page, /<button[^>]*type="submit"[^>]*>Widerruf bestätigen<\/button>/);
  for (const name of ["vertrag", "name", "email"]) assert.match(page.match(new RegExp(`<(?:input|textarea)[^>]*name="${name}"[^>]*>`))[0], /\srequired[\s>]/);
  for (const seite of SEITEN) assert.match(read(seite), /<footer[\s\S]*href="\/widerruf\.html"[^>]*>Vertrag widerrufen<[\s\S]*<\/footer>/, `${seite} links to it`);
  assert.match(read("buchung-danke.html").split("<!-- fuss -->")[0], /<main[\s\S]*href="\/widerruf\.html">Vertrag widerrufen</);
  assert.match(read("agb-produktion.html"), /auch online unter <a href="\/widerruf\.html">https:\/\/zaeven\.eu\/widerruf\.html<\/a> ausüben/);
});
