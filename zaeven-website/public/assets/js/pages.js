// danke.html and ticket.html: show the issued tickets with their QR codes.
import qrcode from "../vendor/qrcode.mjs";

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
  const meta = [t.venue, t.doors && `Einlass ${t.doors}`, t.start && `Beginn ${t.start}`].filter(Boolean).join(" · ");
  const checked = t.checkedInAt
    ? `Eingecheckt ${new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(t.checkedInAt))}`
    : "";
  const status = STATUS[t.status] || checked;
  return `<article class="eticket${t.status === "void" ? " eticket--void" : ""}">
    <div>
      <svg class="eticket__logo" viewBox="0 0 12.4504 1" aria-hidden="true"><use href="#logo-path"/></svg>
      <p class="eticket__city">${esc(t.city)}</p>
      <p class="eticket__line">${esc(t.weekday)} ${esc(t.date)} · ZAEVEN Tour 2027</p>
      ${meta ? `<p class="eticket__line">${esc(meta)}</p>` : ""}
      <p class="eticket__line">${esc(t.category)}${t.name ? ` · ${esc(t.name)}` : ""}</p>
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
  const status = $("[data-order-status]");
  const spinner = $(".spinner");
  if (!id) {
    spinner.hidden = true;
    status.textContent = "Keine Bestellung gefunden.";
    return;
  }
  localStorage.removeItem("zaeven-cart-v1");
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const res = await fetch(`/api/order?session_id=${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Fehler");
      if (data.tickets?.length) {
        spinner.hidden = true;
        const n = data.tickets.length;
        status.textContent = data.status === "refunded"
          ? "Diese Bestellung wurde erstattet. Die Tickets sind nicht mehr gültig."
          : `Deine Zahlung ist da. Hier ${n === 1 ? "ist dein Ticket" : `sind deine ${n} Tickets`}${data.email ? `, und per E-Mail an ${data.email} sind sie auch unterwegs` : ""}.`;
        $("[data-ticket-list]").innerHTML = data.tickets.map(ticketCard).join("");
        $("[data-order-actions]").hidden = false;
        return;
      }
      if (data.status === "processing") {
        spinner.hidden = true;
        status.textContent = `Danke für deine Bestellung! Du zahlst per Lastschrift. Die Bank bestätigt die Zahlung meist innerhalb weniger Werktage. Bis dahin sind deine Tickets für dich reserviert. Sobald die Zahlung da ist, kommen sie per E-Mail${data.email ? ` an ${data.email}` : ""}.`;
        return;
      }
      if (data.status === "failed") {
        spinner.hidden = true;
        status.textContent = "Die Lastschrift ist leider nicht durchgegangen. Die Tickets wurden wieder freigegeben. Du kannst sie im Ticketshop neu kaufen.";
        return;
      }
      if (data.status === "expired") {
        spinner.hidden = true;
        status.textContent = "Die Bezahlung ist abgelaufen. Es wurde nichts abgebucht.";
        return;
      }
    } catch (err) {
      if (attempt > 3) {
        spinner.hidden = true;
        status.textContent = `${err.message}. Wenn du bezahlt hast, keine Sorge: deine Tickets kommen per E-Mail.`;
        return;
      }
    }
    await new Promise((r) => setTimeout(r, attempt < 10 ? 1500 : 4000));
  }
  spinner.hidden = true;
  status.textContent = "Die Bestätigung dauert länger als sonst. Deine Tickets kommen per E-Mail, sobald die Zahlung da ist.";
}

async function ticket() {
  const code = (params.get("c") || "").toUpperCase();
  const status = $("[data-ticket-status]");
  try {
    const res = await fetch(`/api/ticket?code=${encodeURIComponent(code)}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Ticket nicht gefunden");
    status.textContent = data.status === "void" ? "Dieses Ticket wurde storniert." : "Zeig diesen QR-Code am Einlass.";
    $("[data-ticket-list]").innerHTML = ticketCard(data);
    $("[data-ticket-actions]").hidden = false;
  } catch (err) {
    status.textContent = err.message + ".";
  }
}

if ($("[data-order]")) danke();
else if ($("[data-ticket-status]")) ticket();
