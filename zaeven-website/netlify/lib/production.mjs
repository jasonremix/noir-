// Music Production bookings, paid via Stripe like the tickets.
// "Weiter zur Kasse" on music-production.html posts the booking form to /api/produktion-checkout.
// The price always comes from PACKAGES here, never from the browser. Stripe Checkout takes the payment;
// stripe-webhook.mjs hands paid sessions with metadata.kind "produktion" to fulfillProduction(), which
// e-mails the confirmation with the Widerrufsbelehrung to the buyer and the booking to ANFRAGE_AN.
// Netlify Blobs only gets a marker (produktion/<session>) once both mails went out.
// No vouchers, no price campaign: those are for tickets only.
import crypto from "node:crypto";
import { TOUR } from "../../public/assets/js/tour-data.js";
import { ShopError, store, stripe, now, log } from "./deps.mjs";
import { cleanAddress, sendMail } from "./mail.mjs";
import { inquiryRecipient, esc } from "./inquiry.mjs";

export const SITE = "https://zaeven.eu";

// Change packages or prices here AND on music-production.html (the tests compare both).
export const PACKAGES = [
  { id: "01", name: "Songwriting", price: 19900 },
  { id: "02", name: "Beat Production", price: 24900 },
  { id: "03", name: "Mixing & Mastering", price: 14900 },
  { id: "04", name: "Full Song Production", price: 39900 },
  { id: "05", name: "Artist Production", price: 79900 },
  { id: "06", name: "Release Package", price: 99900 },
  { id: "07", name: "Complete Artist Package", price: 149900 },
];
export const CONTRACT_OPTIONS = [
  "Digital",
  "Per Post (Zusatzleistung)",
  "Per Post mit Rückversand des unterschriebenen Originals (Zusatzleistung)",
];
export const euro = (cents) => `${String(Math.round(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} €`;
export const packageLabel = (p) => `${p.id} ${p.name} · ${euro(p.price)}`;

// Statutory model (Anlage 1 zu Art. 246a § 1 Abs. 2 Satz 2 EGBGB) for services. agb-produktion.html shows the same text.
const SELLER = "Summer Records, Inhaber: Jason Bürger, Clara-Zetkin-Straße 37, 14770 Brandenburg an der Havel, E-Mail: info@zaeven.eu";
export const WIDERRUF = [
  "Widerrufsrecht",
  "Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen.",
  "Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.",
  `Um Ihr Widerrufsrecht auszuüben, müssen Sie uns (${SELLER}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist. Sie können Ihr Widerrufsrecht auch online unter ${SITE}/widerruf.html ausüben. Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen auf einem dauerhaften Datenträger (z. B. durch eine E-Mail) unverzüglich eine Eingangsbestätigung mit Informationen zum Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs.`,
  "Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.",
  "Folgen des Widerrufs",
  "Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet.",
  "Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen sollen, so haben Sie uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem Sie uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichten, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.",
];
export const WIDERRUF_FORM = [
  "Muster-Widerrufsformular",
  "(Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.)",
  `– An ${SELLER}:`,
  "– Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über die Erbringung der folgenden Dienstleistung (*)",
  "– Bestellt am (*)",
  "– Name des/der Verbraucher(s)",
  "– Anschrift des/der Verbraucher(s)",
  "– Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier)",
  "– Datum",
  "(*) Unzutreffendes streichen.",
];

const line = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

export function parseBooking(body) {
  const b = body && typeof body === "object" ? body : {};
  const pkg = PACKAGES.find((p) => p.id === String(b.paket ?? "").trim());
  if (!pkg) throw new ShopError("invalid", "Bitte wähle ein Paket aus.");
  const vorname = line(b.vorname, 80);
  const nachname = line(b.nachname, 80);
  if (!vorname || !nachname) throw new ShopError("invalid", "Bitte gib deinen Vor- und Nachnamen an.");
  const email = cleanAddress(b.email);
  if (!email) throw new ShopError("invalid", "Bitte gib eine gültige E-Mail-Adresse an.");
  const projekt = String(b.projekt ?? "").trim().slice(0, 500);
  if (projekt.length < 20) throw new ShopError("invalid", "Bitte beschreib dein Projekt in mindestens 20 Zeichen.");
  if (!CONTRACT_OPTIONS.includes(b.vertrag)) throw new ShopError("invalid", "Bitte wähle, wie du den Vertrag abschließen möchtest.");
  if (b.volljaehrig !== true) {
    throw new ShopError("adult", "Direkt buchen kannst du ab 18. Bist du jünger, wähl bitte „Erst anfragen“: Deine Eltern unterschreiben dann mit.");
  }
  if (b.agb !== true || b.datenschutz !== true) throw new ShopError("consent", "Bitte bestätige die AGB und die Datenschutzerklärung.");
  return { pkg, vorname, nachname, kuenstlername: line(b.kuenstlername, 120), email, projekt, vertrag: b.vertrag, start: b.start === true };
}

export async function createProductionCheckout({ body, origin }) {
  const b = parseBooking(body);
  const params = {
    mode: "payment",
    locale: "de",
    customer_email: b.email,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: TOUR.currency,
        unit_amount: b.pkg.price,
        product_data: { name: `Music Production · ${b.pkg.id} ${b.pkg.name}`, description: "Summer Records · Leistungen laut Paketbeschreibung auf zaeven.eu" },
      },
    }],
    custom_text: {
      submit: { message: "Mit dem Bezahlen buchst du das Paket verbindlich. Es gelten die AGB für Musikproduktion. Du hast ein 14-tägiges Widerrufsrecht." },
    },
    success_url: `${origin}/buchung-danke.html`,
    cancel_url: `${origin}/music-production.html?abgebrochen=1#buchen`,
    metadata: {
      kind: "produktion",
      paket: packageLabel(b.pkg),
      vorname: b.vorname,
      nachname: b.nachname,
      kuenstlername: b.kuenstlername,
      projekt: b.projekt,
      vertrag: b.vertrag,
      start: b.start ? "sofort" : "nach Widerrufsfrist",
    },
    payment_intent_data: { description: `Summer Records – Music Production ${b.pkg.id} ${b.pkg.name}`, metadata: { kind: "produktion", paket: b.pkg.id } },
  };
  if (TOUR.pausedPaymentMethods?.length) params.excluded_payment_method_types = [...TOUR.pausedPaymentMethods];
  try {
    const session = await stripe().checkout.sessions.create(params, { idempotencyKey: `produktion-${crypto.randomUUID()}` });
    return { url: session.url, id: session.id };
  } catch (err) {
    log("stripe produktion checkout failed", err.type, err.code, err.message);
    throw new ShopError("stripe", "Die Kasse ist gerade nicht erreichbar. Bitte versuch es gleich noch einmal.", 502);
  }
}

const startText = (m) => (m.start === "sofort"
  ? "Du möchtest, dass wir schon vor Ablauf der Widerrufsfrist anfangen."
  : "Wir beginnen nach Ablauf der 14-tägigen Widerrufsfrist.");

function rowsOf(m, email, paid, booked) {
  return [
    ["Paket", m.paket],
    ["Gebucht am", booked],
    ["Bezahlt", paid],
    ["Künstlername", m.kuenstlername],
    ["Name", [m.vorname, m.nachname].filter(Boolean).join(" ")],
    ["E-Mail", email],
    ["Vertragsabschluss", m.vertrag],
    ["Start", startText(m)],
    ["Musikprojekt", m.projekt],
  ].filter(([, v]) => v);
}

export const mailTable = (rows) => `<table style="border-collapse:collapse;width:100%;font-size:15px;line-height:1.45">
${rows.map(([k, v]) => `<tr><td style="padding:6px 12px 6px 0;vertical-align:top;color:#4b3d50;white-space:nowrap">${esc(k)}</td><td style="padding:6px 0;white-space:pre-wrap">${esc(v)}</td></tr>`).join("\n")}
</table>`;
export const mailWrap = (kicker, inner) => `<div style="font-family:Arial,Helvetica,sans-serif;color:#1d1320;max-width:640px">
<p style="margin:0 0 12px;font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#7a2f8e;font-weight:bold">${esc(kicker)}</p>
${inner}
</div>`;
const paras = (list) => list.map((p, i) => (i === 0 || p === "Folgen des Widerrufs" ? `<h3 style="margin:18px 0 6px;font-size:16px">${esc(p)}</h3>` : `<p style="margin:0 0 8px;font-size:13px;line-height:1.5">${esc(p)}</p>`)).join("\n");

export function buyerMail(m, email, paid, booked) {
  const rows = rowsOf(m, email, paid, booked);
  const withdraw = `${SITE}/widerruf.html?buchung=${encodeURIComponent([m.paket, booked && `gebucht am ${booked}`].filter(Boolean).join(", "))}`;
  const next = "Wie es weitergeht: Wir melden uns per E-Mail bei dir, stimmen die Details mit dir ab und schicken dir den Produktionsvertrag.";
  const agb = `Es gelten die AGB für Musikproduktion: ${SITE}/agb-produktion.html`;
  const subject = `Deine Buchung: ${m.paket}`.replace(/\s+/g, " ").slice(0, 200);
  const text = [
    `Hallo ${m.vorname},`, "", "danke für deine Buchung bei Summer Records. Deine Zahlung ist angekommen.", "",
    ...rows.map(([k, v]) => `${k}: ${v}`), "", next, "", agb, `Vertrag widerrufen: ${withdraw}`, "", "", ...WIDERRUF, "", ...WIDERRUF_FORM,
  ].join("\n");
  const html = mailWrap("Music Production · Deine Buchung", `<p style="font-size:15px">Hallo ${esc(m.vorname)},<br>danke für deine Buchung bei Summer Records. Deine Zahlung ist angekommen.</p>
${mailTable(rows)}
<p style="margin:16px 0 0;font-size:15px">${esc(next)}</p>
<p style="margin:8px 0 0;font-size:15px">Es gelten die <a href="${SITE}/agb-produktion.html" style="color:#7a2f8e">AGB für Musikproduktion</a>. Du kannst innerhalb von 14 Tagen online den <a href="${withdraw}" style="color:#7a2f8e">Vertrag widerrufen</a>.</p>
<hr style="margin:20px 0;border:0;border-top:1px solid #d8c6e3">
${paras(WIDERRUF)}
${paras(WIDERRUF_FORM)}`);
  return { subject, text, html };
}

export function bookingMail(m, email, paid, booked) {
  const rows = rowsOf(m, email, paid, booked);
  const who = m.kuenstlername ? `${m.kuenstlername} (${m.vorname} ${m.nachname})` : `${m.vorname} ${m.nachname}`;
  const subject = `Neue Buchung (bezahlt): ${m.paket} – ${who}`.replace(/\s+/g, " ").slice(0, 200);
  const hint = "Bezahlt über Stripe. Mit „Antworten“ schreibst du direkt an die Person, die gebucht hat.";
  const text = ["Neue Buchung über zaeven.eu (Music Production)", "", ...rows.map(([k, v]) => `${k}: ${v}`), "", hint].join("\n");
  const html = mailWrap("Music Production · Neue Buchung", `${mailTable(rows)}
<p style="margin:16px 0 0;font-size:13px;color:#4b3d50">${esc(hint)}</p>`);
  return { subject, text, html };
}

// Called by the Stripe webhook for sessions with metadata.kind "produktion". Throws if a mail fails,
// so Stripe retries the event; the Resend idempotency keys keep a retry from sending a mail twice.
export async function fulfillProduction(session) {
  if (session.payment_status !== "paid") return { status: "pending" };
  const key = `produktion/${session.id}`;
  if (await store().get(key, { type: "json" })) return { status: "done" };
  const m = session.metadata || {};
  const email = cleanAddress(session.customer_details?.email || session.customer_email);
  const paid = euro(session.amount_total ?? 0);
  // The day of the booking comes from the session, not from the clock: a retry has to send exactly the same mail.
  const booked = session.created ? new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" }).format(new Date(session.created * 1000)) : "";
  const okBuyer = email
    ? await sendMail({ ...buyerMail(m, email, paid, booked), to: email }, { sender: "tickets", idempotencyKey: `buchung-${session.id}` })
    : true;
  const okUs = await sendMail(
    { ...bookingMail(m, email, paid, booked), to: inquiryRecipient(), replyTo: email || undefined },
    { sender: "tickets", idempotencyKey: `buchung-intern-${session.id}` },
  );
  if (!okBuyer || !okUs) throw new Error(`Buchungs-Mail für ${session.id} nicht verschickt (RESEND_API_KEY/MAIL_FROM prüfen)`);
  await store().setJSON(key, { paket: m.paket, at: new Date(now()).toISOString() });
  return { status: "sent" };
}
