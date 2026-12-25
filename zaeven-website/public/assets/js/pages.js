// danke.html and ticket.html: show the issued tickets with their QR codes.
import qrcode from "../vendor/qrcode.mjs";
import { call } from "./api.js";
import { local } from "./storage.js";
import { TOUR } from "./tour-data.js";
import { perksText, sponsorHtml } from "./perks.js";
import { initMotion, confetti } from "./motion.js";

const $ = (s, r = document) => r.querySelector(s);
const params = new URLSearchParams(location.search);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function qrSvg(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true, alt: `QR-Code ${text}` });
}

const STATUS = {
  valid: "",
  void: "Storniert – nicht gültig",
};

function ticketCard(t) {
  const meta = [...(t.notes || []), t.venue, t.doors && `Einlass ${t.doors}`, t.start && `Beginn ${t.start}`].filter(Boolean).join(" · ");
  const checked = t.checkedInAt
    ? `Eingecheckt ${new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(t.checkedInAt))}`
    : "";
  const status = STATUS[t.status] || checked;
  const cat = TOUR.categories.find((c) => c.name === t.category);
  return `<article class="eticket${t.status === "void" ? " eticket--void" : ""}">
    <div>
      <svg class="eticket__logo" viewBox="0 0 12.4504 1" aria-hidden="true"><use href="#logo-path"/></svg>
      <p class="eticket__city">${esc(t.city)}</p>
      <p class="eticket__line">${esc(t.weekday)} ${esc(t.date)} · ZAEVEN Tour 2027</p>
      ${meta ? `<p class="eticket__line">${esc(meta)}</p>` : ""}
      <p class="eticket__line">${esc(t.category)}${t.name ? ` · ${esc(t.name)}` : ""}</p>
      ${perksText(cat) ? `<p class="eticket__perks">Mit dabei: ${esc(perksText(cat))}${cat.sponsored ? `, ${sponsorHtml(cat)}` : ""}</p>` : ""}
      <p class="eticket__code">${esc(t.code)}</p>
      ${status ? `<p class="eticket__status">${esc(status)}</p>` : ""}
      <p class="no-print"><a href="/ticket.html?c=${encodeURIComponent(t.code)}">Einzeln öffnen</a></p>
    </div>
    <div class="eticket__qr">${t.status === "void" ? "" : qrSvg(t.code)}</div>
  </article>`;
}

document.addEventListener("click", (e) => { if (e.target.closest("[data-print]")) window.print(); });

async function danke() {
  const id = params.get("session_id") || "";
  // the last word on the order: text, new headline if "Danke!" does not fit, and the way back to the shop
  const say = (text, title, shop = Boolean(title)) => {
    $(".spinner").hidden = true;
    $("[data-order-status]").textContent = text;
    if (title) $("[data-order-title]").textContent = title;
    $("[data-order-shop]").hidden = !shop;
  };
  if (!id) return say("Zu diesem Link gehört keine Bestellung. Deine Tickets findest du in der E-Mail, die nach der Bezahlung bei dir ankommt.", "Keine Bestellung gefunden");
  local.remove("zaeven-cart-v1");
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const data = await call(`/api/order?session_id=${encodeURIComponent(id)}`, null, "Deine Bestellung lässt sich gerade nicht laden.");
      if (data.tickets?.length) {
        const n = data.tickets.length;
        if (data.status === "refunded") say("Diese Bestellung wurde erstattet. Die Tickets sind nicht mehr gültig.", "Bestellung erstattet", false);
        else {
          say(`Deine Zahlung ist da. Hier ${n === 1 ? "ist dein Ticket" : `sind deine ${n} Tickets`}${data.email ? `, und per E-Mail an ${data.email} ${n === 1 ? "ist es" : "sind sie"} auch unterwegs` : ""}.`);
          confetti({ y: innerHeight * 0.45, n: 150 });
        }
        $("[data-ticket-list]").innerHTML = data.tickets.map(ticketCard).join("");
        $("[data-order-actions]").hidden = false;
        return;
      }
      if (data.status === "processing") return say(`Du zahlst per Lastschrift. Die Bank bestätigt die Zahlung meist innerhalb weniger Werktage. Bis dahin sind deine Tickets für dich reserviert. Sobald die Zahlung da ist, kommen sie per E-Mail${data.email ? ` an ${data.email}` : ""}.`);
      if (data.status === "failed") return say("Die Lastschrift ist leider nicht durchgegangen. Die Tickets wurden wieder freigegeben. Du kannst sie im Ticketshop neu kaufen.", "Zahlung nicht angekommen");
      if (data.status === "expired") return say("Die Zeit zum Bezahlen ist abgelaufen. Es wurde nichts abgebucht.", "Nichts gekauft");
    } catch (err) {
      if (err.status === 400 || attempt > 3) return say(`${err.message} Wenn du bezahlt hast, keine Sorge: Deine Tickets kommen per E-Mail.`, "Das hat nicht geklappt", false);
    }
    await new Promise((r) => setTimeout(r, attempt < 10 ? 1500 : 4000));
  }
  say("Die Bestätigung dauert länger als sonst. Deine Tickets kommen per E-Mail, sobald die Zahlung da ist.");
}

async function ticket() {
  const code = (params.get("c") || "").toUpperCase();
  const status = $("[data-ticket-status]");
  try {
    if (!code) throw Object.assign(new Error("no code"), { status: 404 }); // nothing to ask the server for
    const data = await call(`/api/ticket?code=${encodeURIComponent(code)}`, null, "Dein Ticket lässt sich gerade nicht laden. Bitte versuch es gleich noch einmal.");
    status.textContent = data.status === "void" ? "Dieses Ticket wurde storniert." : "Zeig diesen QR-Code am Einlass.";
    $("[data-ticket-list]").innerHTML = ticketCard(data);
    $("[data-ticket-actions]").hidden = false;
  } catch (err) {
    if (err.status !== 404) return (status.textContent = err.message);
    $("[data-ticket-title]").textContent = "Ticket nicht gefunden";
    status.textContent = `${code ? "Diesen Ticketcode gibt es nicht." : "In diesem Link fehlt der Ticketcode."} Öffne am besten den Link aus deiner Ticket-E-Mail noch einmal. Fragen? Schreib uns an info@zaeven.eu.`;
    $("[data-ticket-shop]").hidden = false;
  }
}

initMotion();
if ($("[data-order]")) danke();
else if ($("[data-ticket-status]")) ticket();
