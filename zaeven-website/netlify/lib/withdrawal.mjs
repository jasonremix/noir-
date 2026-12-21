// "Vertrag widerrufen" (§ 356a BGB): whoever booked a music package online can withdraw from the contract on
// widerruf.html. "Widerruf bestätigen" posts to /api/widerruf. The declaration first goes to us (ANFRAGE_AN);
// only when that mail is out does the page say that it arrived. Then the person gets the acknowledgment the law
// asks for by e-mail: the content of the declaration with date and time of receipt.
//
// A declaration must never get lost without a word: whatever goes wrong, the page names the e-mail address as another way.
//
// Storage (Netlify Blobs):
//   widerruf/<id>          time of receipt only. A second click on the same form sends exactly the same mails, which
//                          Resend then drops as duplicates. <id> is a hash, nobody can read names from it.
//   widerruf-tag/<date>    how many declarations came in that day, in total and per (hashed) address, against abuse
import crypto from "node:crypto";
import { ShopError, store, now, log } from "./deps.mjs";
import { ticketMailReady, sendMail } from "./mail.mjs";
import { normalizeEmail } from "./newsletter.mjs";
import { inquiryRecipient, esc } from "./inquiry.mjs";
import { SITE, mailTable, mailWrap } from "./production.mjs";
import { ticketSecret } from "./shop.mjs";

const MAX_PER_ADDRESS = 5; // per day
const MAX_PER_DAY = 100;
const ELSEWHERE = "Bitte schick deinen Widerruf per E-Mail an info@zaeven.eu.";

const hash = (s) => crypto.createHmac("sha256", ticketSecret()).update(`widerruf:${s}`).digest("hex").slice(0, 32);
const berlin = (ms, options) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", ...options }).format(new Date(ms));
export const receivedText = (ms) => `${berlin(ms, { day: "2-digit", month: "2-digit", year: "numeric" })} um ${berlin(ms, { hour: "2-digit", minute: "2-digit", second: "2-digit" })} Uhr`;

function clean(value, max, message) {
  const s = String(value ?? "").normalize("NFKC").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  if (s.length < 2) throw new ShopError("invalid", message);
  // The acknowledgment repeats what was typed in, so nobody can use it to mail links to strangers.
  if (/https?:|www\.|\/\//i.test(s)) throw new ShopError("invalid", "Bitte schreib keine Links in das Formular.");
  return s.slice(0, max);
}

async function countToday(address, t) {
  const key = `widerruf-tag/${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(t))}`;
  const who = hash(address);
  for (let i = 0; i < 8; i++) {
    const cur = await store().getWithMetadata(key, { type: "json" });
    const doc = cur?.data ?? { total: 0, by: {} };
    if (doc.total >= MAX_PER_DAY || (doc.by[who] ?? 0) >= MAX_PER_ADDRESS) throw new ShopError("limit", `Hier sind heute schon zu viele Widerrufe eingegangen. ${ELSEWHERE}`, 429);
    const next = { total: doc.total + 1, by: { ...doc.by, [who]: (doc.by[who] ?? 0) + 1 } };
    const res = await store().setJSON(key, next, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (res.modified) return;
  }
  throw new ShopError("busy", `Gerade ist sehr viel los. ${ELSEWHERE}`, 503);
}

const rows = (d) => [
  ["Erklärung", "Hiermit widerrufe ich den folgenden Vertrag."],
  ["Vertrag", d.contract],
  ["Name", d.name],
  ["E-Mail", d.email],
  ["Eingegangen am", receivedText(d.at)],
];
const lines = (d) => rows(d).map(([k, v]) => `${k}: ${v}`);
const p = (text) => `<p style="margin:16px 0;font-size:15px;line-height:1.5">${esc(text)}</p>`;

export function receiptMail(d) {
  const hello = `Hallo ${d.name}, wir haben deinen Widerruf bekommen. Diese E-Mail ist deine Eingangsbestätigung.`;
  const next = "Wir prüfen deinen Widerruf und melden uns per E-Mail bei dir. Fragen? Antworte einfach auf diese E-Mail.";
  const link = `${SITE}/agb-produktion.html#widerruf`;
  return {
    subject: "Eingangsbestätigung: Dein Widerruf",
    text: [hello, "", ...lines(d), "", next, "", `Welche Folgen ein Widerruf hat, steht in der Widerrufsbelehrung: ${link}`, "", "Summer Records"].join("\n"),
    html: mailWrap("Vertrag widerrufen · Eingangsbestätigung", `${p(hello)}
${mailTable(rows(d))}
${p(next)}
<p style="margin:0;font-size:15px;line-height:1.5">Welche Folgen ein Widerruf hat, steht in der <a href="${link}" style="color:#7a2f8e">Widerrufsbelehrung</a>.</p>
${p("Summer Records")}`),
  };
}

export function noticeMail(d) {
  const hint = "Bitte prüfe den Widerruf und antworte der Person (mit „Antworten“). Ist er wirksam, muss das Geld spätestens 14 Tage nach dem Eingang zurück sein, abzüglich schon erbrachter Leistungen, falls ein früher Start gewünscht war. Erstatten kannst du in Stripe bei der Zahlung.";
  return {
    subject: `Widerruf: ${d.contract} – ${d.name}`.slice(0, 200),
    text: ["Widerruf über zaeven.eu", "", ...lines(d), "", hint].join("\n"),
    html: mailWrap("Vertrag widerrufen", `${mailTable(rows(d))}
${p(hint)}`),
  };
}

export async function withdraw({ id, name, email, contract, honeypot }) {
  if (honeypot) throw new ShopError("invalid", `Das hat nicht geklappt. ${ELSEWHERE}`);
  const d = {
    contract: clean(contract, 300, "Bitte schreib dazu, welchen Vertrag du widerrufst, zum Beispiel das Paket und den Tag der Buchung."),
    name: clean(name, 120, "Bitte gib deinen Namen an."),
    email: normalizeEmail(email),
  };
  if (!ticketMailReady()) throw new ShopError("config", `Diese Funktion ist gerade nicht erreichbar. ${ELSEWHERE}`, 503);

  const form = hash([/^[\w-]{8,64}$/.test(id ?? "") ? id : crypto.randomUUID(), d.contract, d.name, d.email].join("\n"));
  d.at = (await store().get(`widerruf/${form}`, { type: "json" }))?.at;
  if (!d.at) {
    d.at = now();
    await countToday(d.email, d.at);
    await store().setJSON(`widerruf/${form}`, { at: d.at });
  }
  const arrived = await sendMail({ ...noticeMail(d), to: inquiryRecipient(), replyTo: d.email }, { sender: "tickets", idempotencyKey: `widerruf-${form}` });
  if (!arrived) throw new ShopError("mail", `Dein Widerruf ist gerade nicht durchgegangen. Versuch es gleich noch einmal, oder: ${ELSEWHERE}`, 502);
  const mailed = await sendMail({ ...receiptMail(d), to: d.email, replyTo: inquiryRecipient() }, { sender: "tickets", idempotencyKey: `widerruf-eingang-${form}` });
  if (!mailed) {
    log("Eingangsbestätigung für einen Widerruf nicht verschickt", form);
    const text = `Die Eingangsbestätigung an ${d.email} ging nicht raus. Bitte schick der Person diese Angaben sofort selbst:`;
    await sendMail(
      { to: inquiryRecipient(), subject: `Bitte selbst bestätigen: Widerruf von ${d.name}`.slice(0, 200), text: [text, "", ...lines(d)].join("\n"), html: mailWrap("Vertrag widerrufen", p(text) + mailTable(rows(d))) },
      { sender: "tickets", idempotencyKey: `widerruf-offen-${form}` },
    );
  }
  return { received: receivedText(d.at), mailed };
}
