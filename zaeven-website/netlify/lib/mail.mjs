// Ticket e-mail via Resend (https://resend.com). Without RESEND_API_KEY no mail is sent:
// the buyer still sees the tickets on the thank-you page, and Stripe sends its own receipt.
import QRCode from "qrcode";
import { TOUR, showById, categoryById, formatDate, showNotes, formatPrice, discounted } from "../../public/assets/js/tour-data.js";
import { perksText } from "../../public/assets/js/perks.js";
import { env, http, log, now, store } from "./deps.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ------------------------------------------------------------------ sender addresses
// MAIL_FROM, NEWSLETTER_FROM and MAIL_REPLY_TO are typed by hand into the Netlify settings, often on a
// phone. Phone keyboards slip in typographic brackets (‹ › « »), a space after a dot ("zaeven. eu"),
// curly quotes or invisible characters, and Resend then rejects every mail. cleanAddress() repairs
// those slips and returns "Name <address>" (or just the address); "" if no usable address is left.
const OPEN = /[‹«＜〈⟨❮⟪]/g;
const CLOSE = /[›»＞〉⟩❯⟫]/g;
const INVISIBLE = /[\u200B-\u200D\u2060\uFEFF\u00AD]/g;
const ADDRESS = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;

export function cleanAddress(raw) {
  let s = String(raw ?? "").normalize("NFKC").replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
  if (!s) return "";
  s = s.replace(OPEN, "<").replace(CLOSE, ">");
  let name = "";
  let addr = s;
  const bracket = s.match(/^(.*?)<([^<>]*)>?\s*$/); // "Name <address>", closing bracket optional
  const plain = !bracket && s.match(/^(.*?)\s*([^\s@<>]+\s*@.+)$/); // "Name address" without brackets
  if (bracket) [, name, addr] = bracket;
  else if (plain) [, name, addr] = plain;
  addr = addr.replace(/[\s<>"“”„‚‘’]+/g, "").replace(/^mailto:/i, "").replace(/[.,;:]+$/, "");
  if (!ADDRESS.test(addr)) return "";
  const at = addr.lastIndexOf("@");
  addr = addr.slice(0, at) + addr.slice(at).toLowerCase();
  name = name.replace(/["“”„‚‘’<>]/g, "").replace(/\s+/g, " ").trim();
  if (!name) return addr;
  return /[,;:@()[\]\\]/.test(name) ? `"${name.replace(/\\/g, "")}" <${addr}>` : `${name} <${addr}>`;
}

function senderFrom(name) {
  const raw = env(name);
  const clean = cleanAddress(raw);
  if (raw && !clean) log(`${name} ist keine gültige Absenderadresse und wird ignoriert: ${JSON.stringify(raw)}`);
  return clean;
}

const ticketSender = () => senderFrom("MAIL_FROM");
// The giveaway mails (confirmation, prizes) come from the ticket sender, like the tickets themselves.
export const ticketMailReady = () => Boolean(env("RESEND_API_KEY") && ticketSender());
const newsletterSender = () => (env("NEWSLETTER_FROM") && senderFrom("NEWSLETTER_FROM")) || senderFrom("MAIL_FROM");
const replyTo = () => senderFrom("MAIL_REPLY_TO") || undefined;

// Tickets won in the Christmas Eve giveaway (order.giveaway = "ticket" | "golden") get their own wording.
function giftText(order) {
  const g = TOUR.giveaway;
  const hi = `Hi${order.name ? " " + order.name : ""},`;
  if (order.giveaway === "golden") {
    const n = order.tickets.length;
    const cat = categoryById(g.goldenCategory)?.name || "";
    const [y, m, d] = g.replyBy.split("-");
    return {
      subject: `Du hast ein Goldenes Ticket gewonnen! · ${TOUR.name}`,
      kicker: "Heiligabend-Gewinnspiel · Goldenes Ticket",
      note: "Goldenes Ticket",
      paras: [
        `${hi} frohe Weihnachten! Du hast eins der ${g.golden} Goldenen Tickets beim Heiligabend-Gewinnspiel gewonnen. Hier sind deine ${n} ${cat}-Tickets: eins für dich und eins für deine Begleitung. Jeder QR-Code hängt als Bild an dieser Mail und lässt sich auch über den Link öffnen.`,
        `Dazu holen wir euch ab, ihr trefft ${TOUR.artist} beim Meet & Greet, und das Essen geht auf uns. Damit wir alles planen können, antworte bitte bis zum ${d}.${m}.${y} auf diese Mail und schreib uns, von wo wir euch abholen sollen und wer dich begleitet. Bist du unter 18, muss deine Begleitung ein Elternteil oder eine andere sorgeberechtigte Person sein.`,
      ],
    };
  }
  return {
    subject: `Du hast gewonnen! Dein Ticket · ${TOUR.name}`,
    kicker: "Heiligabend-Gewinnspiel",
    note: "Gewinnspiel",
    paras: [
      `${hi} frohe Weihnachten! Du hast beim Heiligabend-Gewinnspiel ein Ticket für die ${TOUR.name} gewonnen. Hier ist es. Der QR-Code hängt als Bild an dieser Mail und lässt sich auch über den Link öffnen. Zeig ihn am Einlass auf dem Handy oder ausgedruckt.`,
    ],
  };
}

// "spendiert von" with the small Summer Records logo. Mail programs that block pictures show the name instead.
export const sponsorHtml = (base) =>
  `spendiert von ${base ? `<img src="${esc(base)}/assets/img/summer-records-mail.png" alt="${esc(TOUR.label)}" width="75" height="32" style="vertical-align:middle;border:0">` : esc(TOUR.label)}`;

export async function sendTicketMail({ order, origin }) {
  const key = env("RESEND_API_KEY");
  const from = ticketSender();
  if (!key || !from) {
    log("Ticket-Mail übersprungen: RESEND_API_KEY oder MAIL_FROM fehlt oder ist ungültig", order.id);
    return false;
  }
  const base = (origin || "").replace(/\/$/, "");
  const rows = [];
  const attachments = [];
  let idx = 0;
  for (const item of order.items) {
    const show = showById(item.showId);
    const cat = categoryById(item.categoryId);
    const d = formatDate(show.date);
    // with a voucher the price per ticket differs; the free tickets are the last ones of their line
    const free = (order.free || []).find((f) => f.showId === item.showId && f.categoryId === item.categoryId)?.qty || 0;
    for (let k = 0; k < item.qty; k++) {
      const code = order.tickets[idx++];
      const png = await QRCode.toBuffer(code, { width: 480, margin: 2, errorCorrectionLevel: "M" });
      attachments.push({ filename: `ZAEVEN-Ticket-${show.city.replace(/\W+/g, "-")}-${code}.png`, content: png.toString("base64") });
      const priceNote = order.giveaway
        ? giftText(order).note
        : !order.voucher ? formatPrice(order.sale ? discounted(cat.price, order.sale) : cat.price) : k >= item.qty - free ? `Freiticket (Gutschein ${order.voucher})` : `Gutschein ${order.voucher}`;
      // what a VIP ticket includes; a won Golden Ticket has its own text for that
      rows.push({ code, show, cat, d, priceNote, perks: order.giveaway ? "" : perksText(cat) });
    }
  }

  const gift = order.giveaway ? giftText(order) : null;
  const intro = gift
    ? gift.paras.map((p, i) => `<p style="margin:0 0 ${i === gift.paras.length - 1 ? 16 : 12}px;font-size:16px;line-height:1.5">${esc(p)}</p>`).join("\n")
    : `<p style="margin:0 0 16px;font-size:16px;line-height:1.5">Hi${order.name ? " " + esc(order.name) : ""},<br>danke für deine Bestellung! Hier sind deine Tickets. Jeder QR-Code hängt als Bild an dieser Mail und lässt sich auch über den Link öffnen. Zeig ihn am Einlass auf dem Handy oder ausgedruckt.</p>`;

  const html = `<!doctype html><html lang="de"><body style="margin:0;background:#ebe0db;font-family:Arial,Helvetica,sans-serif;color:#1d1320">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ebe0db;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#f4eeea;border:2px solid #1d1320">
<tr><td style="background:#22102a;color:#f4eeea;padding:22px 24px;font-size:12px;letter-spacing:4px;text-transform:uppercase">Summer Records presents</td></tr>
<tr><td style="background:#22102a;color:#ffffff;padding:0 24px 22px;font-size:34px;letter-spacing:10px;font-weight:300">ZAEVEN</td></tr>
<tr><td style="background:#7a2f8e;color:#ffffff;padding:10px 24px;font-size:18px;font-weight:bold;letter-spacing:2px;text-transform:uppercase">${esc(gift ? gift.kicker : "Tour 2027 · Deine Tickets")}</td></tr>
<tr><td style="padding:24px">
${intro}
${rows.map((r) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border:2px solid #1d1320;background:#ffffff">
<tr><td style="padding:14px 16px">
<div style="font-size:22px;font-weight:bold;text-transform:uppercase">${esc(r.show.city)}</div>
<div style="font-size:14px;margin-top:4px;text-transform:uppercase;letter-spacing:1px">${r.d.weekday} ${r.d.short}${r.show.venue ? " · " + esc(r.show.venue) : ""}${r.show.doors ? " · Einlass " + esc(r.show.doors) : ""}</div>
${showNotes(r.show).length ? `<div style="font-size:14px;margin-top:4px;font-weight:bold;color:#7a2f8e">${esc(showNotes(r.show).join(" · "))}</div>
` : ""}<div style="font-size:14px;margin-top:4px">${esc(r.cat.name)} · ${esc(r.priceNote)}</div>
${r.perks ? `<div style="font-size:14px;line-height:1.5;margin-top:8px">Mit dabei: ${esc(r.perks)}${r.cat.sponsored ? `, ${sponsorHtml(base)}` : ""}</div>` : ""}
<div style="font-size:18px;font-weight:bold;letter-spacing:3px;margin-top:10px;font-family:'Courier New',monospace">${r.code}</div>
${base ? `<a href="${base}/ticket.html?c=${encodeURIComponent(r.code)}" style="display:inline-block;margin-top:12px;background:#7a2f8e;color:#ffffff;text-decoration:none;font-weight:bold;padding:10px 16px;text-transform:uppercase;letter-spacing:1px;font-size:14px">Ticket mit QR-Code öffnen</a>` : ""}
</td></tr></table>`).join("")}
<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#4b3d50">Jeder Code gilt einmal. Poste ihn nicht öffentlich: Wer den QR-Code zuerst zeigt, kommt rein.${base ? ` Alle Infos und die Ticket-AGB findest du auf <a href="${base}" style="color:#7a2f8e">${esc(base.replace(/^https?:\/\//, ""))}</a>.` : ""}</p>
</td></tr></table>
<p style="font-size:11px;color:#4b3d50;margin:16px 0 0">${gift ? "Gewinn-Nr." : "Bestellnummer"} ${esc(order.id.slice(-12))}</p>
</td></tr></table></body></html>`;

  const text = [
    ...(gift ? [gift.paras.join("\n\n")] : [`Hi${order.name ? " " + order.name : ""},`, "danke für deine Bestellung! Deine Tickets für die ZAEVEN Tour 2027:"]),
    "",
    ...rows.map((r) => `${r.show.city} · ${r.d.weekday} ${r.d.short}${showNotes(r.show).map((n) => ` · ${n}`).join("")} · ${r.cat.name} · ${r.code}${r.perks ? `\nMit dabei: ${r.perks}${r.cat.sponsored ? `, spendiert von ${TOUR.label}` : ""}` : ""}${base ? `\n${base}/ticket.html?c=${r.code}` : ""}`),
    "",
    "Zeig den QR-Code am Einlass. Jeder Code gilt einmal.",
  ].join("\n");

  const res = await http("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": `tickets-${order.id}` },
    body: JSON.stringify({
      from,
      to: [order.email],
      reply_to: replyTo(),
      subject: gift ? gift.subject : `Deine Tickets · ${TOUR.name}`,
      html,
      text,
      attachments,
    }),
  });
  if (!res.ok) {
    log("Resend antwortet", res.status, await res.text().catch(() => ""));
    return false;
  }
  return true;
}

// ------------------------------------------------------------------ newsletter mails (Resend)
// Ready means: API key and a usable sender are set. Without them the newsletter takes no sign-ups.
// NEWSLETTER_FROM is an optional own sender for the newsletter; otherwise MAIL_FROM is used.
export const mailReady = () => Boolean(env("RESEND_API_KEY") && newsletterSender());

function resendHeaders(idempotencyKey) {
  const h = { authorization: `Bearer ${env("RESEND_API_KEY")}`, "content-type": "application/json" };
  if (idempotencyKey) h["idempotency-key"] = idempotencyKey.slice(0, 256);
  return h;
}

const payload = (m) => ({
  from: m.from || newsletterSender(),
  to: [m.to],
  reply_to: m.replyTo || replyTo(),
  subject: m.subject,
  html: m.html,
  text: m.text,
  headers: m.headers && Object.keys(m.headers).length ? m.headers : undefined,
});

// Resend's free plan ends at 100 mails a day (UTC) and says with every answer how many went out already. On a paid plan
// that number is missing. sendMail() writes it down, so that the giveaway can stop before the tickets no longer get through.
//   mails-tag/<date>   how many mails went out on that day; forgetCounts() in limit.mjs deletes it later
const FREE_PLAN = 100;
const usedKey = () => `mails-tag/${new Date(now()).toISOString().slice(0, 10)}`;
export async function mailsLeft() {
  const used = await store().get(usedKey());
  return used === null ? Infinity : FREE_PLAN - Number(used);
}
async function noteUse(res, answer) {
  const used = answer.includes("daily_quota_exceeded") ? FREE_PLAN : Number.parseInt(res.headers.get("x-resend-daily-quota"), 10);
  if (used >= 0) await store().set(usedKey(), String(used)).catch((err) => log("Mails des Tages nicht notiert", err?.message));
}

// One mail. Returns true if Resend accepted it. With sender: "tickets" it goes out from MAIL_FROM.
export async function sendMail(mail, { idempotencyKey, sender } = {}) {
  if (sender === "tickets") {
    if (!ticketMailReady()) return false;
    mail = { ...mail, from: ticketSender() };
  } else if (!mailReady()) return false;
  const res = await http("https://api.resend.com/emails", {
    method: "POST",
    headers: resendHeaders(idempotencyKey),
    body: JSON.stringify(payload(mail)),
  });
  const answer = res.ok ? "" : await res.text().catch(() => "");
  if (!res.ok) log("Resend antwortet", res.status, answer);
  await noteUse(res, answer);
  return res.ok;
}

// Up to 100 mails in one request (Resend batch API). Returns true if Resend accepted them.
export async function sendBatch(mails, { idempotencyKey } = {}) {
  if (!mailReady()) return false;
  if (mails.length > 100) throw new Error("Resend batch: höchstens 100 Mails pro Aufruf");
  const res = await http("https://api.resend.com/emails/batch", {
    method: "POST",
    headers: resendHeaders(idempotencyKey),
    body: JSON.stringify(mails.map(payload)),
  });
  if (!res.ok) log("Resend (Batch) antwortet", res.status, await res.text().catch(() => ""));
  return res.ok;
}
