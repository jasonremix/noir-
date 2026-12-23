// "Ans Team schreiben" in the support chat (public/assets/js/support.js): the message goes to us by e-mail (ANFRAGE_AN),
// with the visitor's address to answer to. The bot itself runs in the browser and sends nothing here.
//
// Nothing of the message is stored on the server, only how many came in today (limit.mjs). The visitor gets no mail from
// this form, so nobody can use it to write to strangers. Whatever goes wrong, the chat names our e-mail address instead.
import crypto from "node:crypto";
import { ShopError, log } from "./deps.mjs";
import { ticketMailReady, sendMail } from "./mail.mjs";
import { normalizeEmail } from "./newsletter.mjs";
import { inquiryRecipient, esc } from "./inquiry.mjs";
import { mailTable, mailWrap } from "./production.mjs";
import { countToday } from "./limit.mjs";

export const MAX_MESSAGE = 2000; // characters, the same in support.js
const PER_ADDRESS = 4; // a day
const PER_CONNECTION = 8;
const PER_DAY = 25; // all together: the other mails of the day belong to the tickets
const ELSEWHERE = "Schreib uns bitte direkt an info@zaeven.eu.";

const oneLine = (s, max) => String(s ?? "").normalize("NFKC").replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim().slice(0, max);
const manyLines = (s, max) => String(s ?? "").normalize("NFC").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

export function supportMail(d) {
  const rows = [["Thema", d.topic], ["Nachricht", d.message], ["E-Mail", d.email], ["Seite", d.page && `zaeven.eu${d.page}`]].filter(([, v]) => v);
  const hint = `Mit „Antworten“ schreibst du direkt an ${d.email}.`;
  return {
    subject: `Support: ${d.topic} – ${d.email}`.slice(0, 200),
    text: ["Neue Nachricht aus dem Support-Chat auf zaeven.eu", "", ...rows.map(([k, v]) => `${k}: ${v}`), "", hint].join("\n"),
    html: mailWrap("Support-Chat · Neue Nachricht", `${mailTable(rows)}
<p style="margin:16px 0 0;font-size:13px;color:#4b3d50">${esc(hint)}</p>`),
  };
}

export async function writeToTeam({ id, message, email, topic, page, honeypot, ip }) {
  if (honeypot) throw new ShopError("invalid", `Das hat nicht geklappt. ${ELSEWHERE}`);
  const d = {
    message: manyLines(message, MAX_MESSAGE),
    email: normalizeEmail(email),
    topic: oneLine(topic, 80) || "Nachricht aus dem Chat",
    page: /^\/[\w./-]{0,80}$/.test(page ?? "") ? page : "",
  };
  if (d.message.length < 5) throw new ShopError("invalid", "Bitte schreib kurz, worum es geht.");
  if (!ticketMailReady()) throw new ShopError("config", `Das geht gerade nicht. ${ELSEWHERE}`, 503);

  // The same message sent twice from the same form (the answer got lost on the way) is one mail and counts once.
  const same = /^[\w-]{8,64}$/.test(id ?? "") ? crypto.createHash("sha256").update(JSON.stringify([id, d])).digest("hex").slice(0, 32) : "";
  const count = await countToday("support", { total: PER_DAY, senders: [[d.email, PER_ADDRESS], [ip && `ip:${ip}`, PER_CONNECTION]], id: same });
  if (count !== "ok") throw new ShopError(count, `Heute sind hier schon sehr viele Nachrichten angekommen. ${ELSEWHERE}`, count === "limit" ? 429 : 503);

  const sent = await sendMail({ ...supportMail(d), to: inquiryRecipient(), replyTo: d.email }, { sender: "tickets", idempotencyKey: same ? `support-${same}` : undefined })
    .catch((err) => (log("Support-Nachricht nicht verschickt", err?.message), false));
  if (!sent) throw new ShopError("mail", `Deine Nachricht ging gerade nicht raus. Versuch es gleich noch einmal, oder: ${ELSEWHERE}`, 502);
  return { sent: true };
}
