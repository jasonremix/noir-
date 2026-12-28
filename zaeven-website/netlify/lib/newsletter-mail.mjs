// Turns a newsletter issue (see newsletter-content.mjs) into an e-mail: HTML in the look of the ticket mail,
// a plain-text version, and the unsubscribe headers that Gmail, Outlook & co. expect.
import { TOUR } from "../../public/assets/js/tour-data.js";
import { sponsorHtml } from "./mail.mjs";
import { renderIssue } from "./newsletter-content.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const abs = (origin, href) => (/^https?:\/\//.test(href) ? href : origin + href);

const C = { paper: "#ebe0db", card: "#f4eeea", ink: "#1d1320", soft: "#4b3d50", purple: "#7a2f8e", night: "#22102a" };

function blockHtml(b, origin) {
  if (b.h) return `<h2 style="margin:0 0 12px;font-size:24px;line-height:1.2;text-transform:uppercase;letter-spacing:1px;color:${C.ink}">${esc(b.h)}</h2>`;
  if (b.p) return `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:${C.ink}">${esc(b.p)}</p>`;
  if (b.list)
    return `<ul style="margin:0 0 14px;padding:0 0 0 20px;font-size:16px;line-height:1.55;color:${C.ink}">${b.list.map((li) => `<li style="margin:0 0 4px">${esc(li)}</li>`).join("")}</ul>`;
  if (b.cards)
    return b.cards
      .map(
        (card) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;border:2px solid ${C.ink};background:#ffffff">
<tr><td style="padding:14px 16px">
<div style="font-size:20px;font-weight:bold;text-transform:uppercase;color:${C.ink}">${esc(card.title)}</div>
${card.lines.map((l) => `<div style="font-size:14px;margin-top:4px;color:${C.soft}">${esc(l)}</div>`).join("")}
${card.sponsored ? `<div style="font-size:14px;margin-top:6px;color:${C.soft}">${sponsorHtml(origin)}</div>` : ""}
</td></tr></table>`
      )
      .join("");
  if (b.button)
    return `<p style="margin:18px 0"><a href="${esc(abs(origin, b.button.href))}" style="display:inline-block;background:${C.purple};color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 18px;text-transform:uppercase;letter-spacing:1px;font-size:14px">${esc(b.button.label)}</a></p>`;
  return "";
}

export function blockText(b, origin) {
  if (b.h) return b.h.toUpperCase();
  if (b.p) return b.p;
  if (b.list) return b.list.map((li) => `- ${li}`).join("\n");
  if (b.cards) return b.cards.map((card) => [card.title.toUpperCase(), ...card.lines, ...(card.sponsored ? [`spendiert von ${TOUR.label}`] : [])].join("\n")).join("\n\n");
  if (b.button) return `${b.button.label}: ${abs(origin, b.button.href)}`;
  return "";
}

const org = TOUR.organizer || { name: TOUR.label, street: "", city: "" };
const orgLine = [org.name, org.street, org.city].filter(Boolean).join(" · ");

export function layout({ origin, preheader, kicker, blocks, footerHtml }) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:${C.paper};font-family:Arial,Helvetica,sans-serif;color:${C.ink}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader || "")}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper};padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:${C.card};border:2px solid ${C.ink}">
<tr><td style="background:${C.night};color:${C.card};padding:22px 24px;font-size:12px;letter-spacing:4px;text-transform:uppercase">${esc(TOUR.label)} presents</td></tr>
<tr><td style="background:${C.night};color:#ffffff;padding:0 24px 22px;font-size:34px;letter-spacing:10px;font-weight:300">${esc(TOUR.artist)}</td></tr>
<tr><td style="background:${C.purple};color:#ffffff;padding:10px 24px;font-size:18px;font-weight:bold;letter-spacing:2px;text-transform:uppercase">${esc(kicker)}</td></tr>
<tr><td style="padding:24px">${blocks.map((b) => blockHtml(b, origin)).join("\n")}</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td style="padding:16px 4px;font-size:12px;line-height:1.5;color:${C.soft}">
${footerHtml}
<br>${esc(orgLine)} · <a href="${esc(origin)}/impressum.html" style="color:${C.soft}">Impressum</a> · <a href="${esc(origin)}/datenschutz.html" style="color:${C.soft}">Datenschutz</a>
</td></tr></table>
</td></tr></table></body></html>`;
}

// A weekly issue (or the welcome issue) for one subscriber.
export function renderIssueMail(issue, ctx, { unsubPage, unsubOneClick }) {
  const r = renderIssue(issue, ctx);
  const host = ctx.origin.replace(/^https?:\/\//, "");
  const footerHtml = `Du bekommst diese Mail, weil du dich auf ${esc(host)} für den ${esc(TOUR.artist)} Tour-Newsletter angemeldet hast. <a href="${esc(unsubPage)}" style="color:${C.purple};font-weight:bold">Newsletter abmelden</a>`;
  const html = layout({ origin: ctx.origin, preheader: r.preheader, kicker: "Tour-Newsletter", blocks: r.blocks, footerHtml });
  const text = [
    `${TOUR.artist} · Tour-Newsletter`,
    "",
    ...r.blocks.map((b) => blockText(b, ctx.origin)).filter(Boolean).flatMap((t) => [t, ""]),
    "--",
    `Abmelden: ${unsubPage}`,
    orgLine,
    `Impressum: ${ctx.origin}/impressum.html`,
  ].join("\n");
  return {
    subject: r.subject,
    html,
    text,
    headers: {
      "List-Unsubscribe": `<${unsubOneClick}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

// The double-opt-in mail: only the confirm link, no advertising (that is the legal requirement).
export function renderConfirmMail({ origin, confirmUrl }) {
  const blocks = [
    { h: "Bitte bestätige deine Anmeldung" },
    { p: `Du hast dich für den ${TOUR.artist} Tour-Newsletter angemeldet. Damit wir sicher sind, dass die Adresse dir gehört, klick bitte auf den Button. Danach kommt sofort deine erste Ausgabe.` },
    { button: { label: "Anmeldung bestätigen", href: confirmUrl } },
    { p: "Du hast dich nicht angemeldet? Dann ignoriere diese Mail einfach. Ohne Bestätigung bekommst du nichts weiter von uns." },
  ];
  return {
    subject: `Bitte bestätigen: ${TOUR.artist} Tour-Newsletter`,
    html: layout({ origin, preheader: "Ein Klick, dann bist du dabei.", kicker: "Anmeldung bestätigen", blocks, footerHtml: "Diese Mail wurde verschickt, weil deine Adresse im Newsletter-Formular eingetragen wurde." }),
    text: [`Bitte bestätige deine Anmeldung zum ${TOUR.artist} Tour-Newsletter:`, confirmUrl, "", "Du hast dich nicht angemeldet? Dann ignoriere diese Mail einfach.", "", orgLine].join("\n"),
  };
}
