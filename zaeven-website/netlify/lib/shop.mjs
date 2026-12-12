// The ticket shop: availability, reservations, Stripe checkout, issuing tickets, refunds, check-in.
//
// Storage (Netlify Blobs, store "zaeven-tickets"):
//   inv/<show>/<category>   { holds: { <reservation>: { qty, exp } }, orders: { <session>: qty } }
//                           one document per show and ticket type; updated with compare-and-swap,
//                           so two buyers can never take the last ticket at the same time
//   order/<session>         the paid order and its ticket codes
//   ticket/<code>           one ticket: show, type, name, status, check-in time
//   pi/<payment_intent>     -> session id (to find the order when Stripe reports a refund)
//   mail/<session>          marker that the ticket e-mail went out
import crypto from "node:crypto";
import { TOUR, showById, categoryById, formatDate } from "../../public/assets/js/tour-data.js";
import { ShopError, env, store, stripe, now, log } from "./deps.mjs";
import { sendTicketMail } from "./mail.mjs";

const HOLD_MS = 35 * 60 * 1000; // Stripe sessions expire after 31 min; the hold lives a little longer
// SEPA-Lastschrift and other delayed methods: the bank can take up to 14 business days to confirm.
// Until Stripe reports success or failure, the seats stay reserved for the buyer.
const PROCESSING_HOLD_MS = 21 * 24 * 60 * 60 * 1000;
const LOW_STOCK = 20;

// ------------------------------------------------------------------ small helpers
export const presaleStart = () => Date.parse(env("PRESALE_START") || TOUR.presaleStart);
export const shopPaused = () => env("SHOP_PAUSED") === "1";
const showEnd = (show) => Date.parse(`${show.date}T23:59:59+02:00`);
const invKey = (showId, catId) => `inv/${showId}/${catId}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const emptyInv = () => ({ holds: {}, orders: {} });

function capacityOf(show, catId) {
  const cap = show.capacity?.[catId];
  return Number.isInteger(cap) && cap >= 0 ? cap : null;
}

function tally(inv, t) {
  let sold = 0;
  let held = 0;
  for (const q of Object.values(inv.orders || {})) sold += q;
  for (const h of Object.values(inv.holds || {})) if (h.exp > t) held += h.qty;
  return { sold, held };
}

async function readInv(key) {
  const res = await store().getWithMetadata(key, { type: "json" });
  if (!res || !res.data) return { data: emptyInv(), etag: null };
  return { data: { holds: {}, orders: {}, ...res.data }, etag: res.etag ?? null };
}

// Read-modify-write with optimistic locking. fn returns the new document, or null for "no change".
async function updateInv(key, fn, tries = 10) {
  for (let i = 0; i < tries; i++) {
    const { data, etag } = await readInv(key);
    const next = fn(structuredClone(data));
    if (next === null) return data;
    const res = etag
      ? await store().setJSON(key, next, { onlyIfMatch: etag })
      : await store().setJSON(key, next, { onlyIfNew: true });
    if (res.modified) return next;
    await sleep(15 + Math.random() * 60 * (i + 1));
  }
  throw new ShopError("busy", "Gerade ist sehr viel los. Bitte versuch es gleich noch einmal.", 503);
}

// ------------------------------------------------------------------ availability
export async function availability() {
  const t = now();
  const open = t >= presaleStart();
  const shows = {};
  await Promise.all(
    TOUR.shows.map(async (show) => {
      shows[show.id] = {};
      await Promise.all(
        TOUR.categories.map(async (cat) => {
          const cap = capacityOf(show, cat.id);
          let entry;
          if (!open) entry = { status: "presale" };
          else if (t > showEnd(show)) entry = { status: "past" };
          else if (cap === null || shopPaused()) entry = { status: "soon" };
          else {
            const { data } = await readInv(invKey(show.id, cat.id));
            const { sold, held } = tally(data, t);
            const remaining = Math.max(0, cap - sold - held);
            if (remaining === 0) entry = { status: "soldout" };
            else if (remaining <= LOW_STOCK) entry = { status: "low", remaining };
            else entry = { status: "available" };
          }
          shows[show.id][cat.id] = entry;
        })
      );
    })
  );
  return { presaleStart: new Date(presaleStart()).toISOString(), now: new Date(t).toISOString(), shows };
}

// ------------------------------------------------------------------ cart
export function normalizeCart(items) {
  if (!Array.isArray(items) || items.length === 0) throw new ShopError("empty", "Dein Warenkorb ist leer.");
  const merged = new Map();
  for (const raw of items) {
    const showId = String(raw?.showId ?? "");
    const categoryId = String(raw?.categoryId ?? "");
    const qty = Number(raw?.qty);
    if (!showById(showId) || !categoryById(categoryId)) throw new ShopError("invalid", "Im Warenkorb ist ein Ticket, das es nicht gibt.");
    if (!Number.isInteger(qty) || qty < 1) throw new ShopError("invalid", "Ungültige Anzahl im Warenkorb.");
    const k = `${showId}:${categoryId}`;
    merged.set(k, (merged.get(k) || 0) + qty);
  }
  const cart = [...merged].map(([k, qty]) => {
    const [showId, categoryId] = k.split(":");
    return { showId, categoryId, qty };
  });
  const total = cart.reduce((n, i) => n + i.qty, 0);
  if (total > TOUR.maxPerOrder) throw new ShopError("too_many", `Maximal ${TOUR.maxPerOrder} Tickets pro Bestellung.`);
  return cart;
}

const encodeCart = (cart) => cart.map((i) => `${i.showId}:${i.categoryId}:${i.qty}`).join(",");
export function decodeCart(s) {
  return String(s || "")
    .split(",")
    .filter(Boolean)
    .map((p) => {
      const [showId, categoryId, qty] = p.split(":");
      return { showId, categoryId, qty: Number(qty) };
    });
}

// ------------------------------------------------------------------ reservations
async function reserve(cart, rid, t) {
  const done = [];
  try {
    for (const item of cart) {
      const show = showById(item.showId);
      const cat = categoryById(item.categoryId);
      const cap = capacityOf(show, cat.id);
      if (cap === null) throw new ShopError("not_on_sale", `Für ${show.city} sind noch keine Tickets im Verkauf.`, 409);
      if (t > showEnd(show)) throw new ShopError("not_on_sale", `Das Konzert in ${show.city} ist vorbei.`, 409);
      await updateInv(invKey(show.id, cat.id), (inv) => {
        for (const [id, h] of Object.entries(inv.holds)) if (h.exp <= t) delete inv.holds[id];
        const { sold, held } = tally(inv, t);
        const remaining = cap - sold - held;
        if (item.qty > remaining) {
          const msg = remaining > 0
            ? `${cat.name} in ${show.city}: nur noch ${remaining} ${remaining === 1 ? "Ticket" : "Tickets"} verfügbar.`
            : `${cat.name} in ${show.city} ist leider ausverkauft.`;
          throw new ShopError("sold_out", msg, 409, { showId: show.id, categoryId: cat.id, remaining: Math.max(0, remaining) });
        }
        inv.holds[rid] = { qty: item.qty, exp: t + HOLD_MS };
        return inv;
      });
      done.push(item);
    }
  } catch (err) {
    await release(done, rid);
    throw err;
  }
}

async function release(cart, rid) {
  for (const item of cart) {
    await updateInv(invKey(item.showId, item.categoryId), (inv) => {
      if (!inv.holds[rid]) return null;
      delete inv.holds[rid];
      return inv;
    }).catch((e) => log("release failed", item, e.message));
  }
}

// ------------------------------------------------------------------ checkout
export async function createCheckout({ items, origin }) {
  const t = now();
  if (shopPaused()) throw new ShopError("paused", "Der Ticketshop ist gerade kurz pausiert. Bitte versuch es gleich noch einmal.", 503);
  if (t < presaleStart()) {
    const d = new Date(presaleStart());
    const when = new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Berlin" }).format(d);
    throw new ShopError("presale", `Der Vorverkauf startet am ${when} Uhr.`, 403);
  }
  const cart = normalizeCart(items);
  const rid = crypto.randomUUID();
  await reserve(cart, rid, t);

  const params = {
    mode: "payment",
    locale: "de",
    line_items: cart.map((i) => {
      const show = showById(i.showId);
      const cat = categoryById(i.categoryId);
      const d = formatDate(show.date);
      return {
        quantity: i.qty,
        price_data: {
          currency: TOUR.currency,
          unit_amount: cat.price,
          product_data: {
            name: `ZAEVEN Tour 2027 · ${show.city} · ${cat.name}`,
            description: `${d.weekday} ${d.short}${show.venue ? " · " + show.venue : ""} · E-Ticket mit QR-Code`,
          },
        },
      };
    }),
    custom_fields: [
      { key: "ticketname", label: { type: "custom", custom: "Name auf dem Ticket" }, type: "text", text: { minimum_length: 2, maximum_length: 60 } },
    ],
    custom_text: {
      submit: { message: "Mit dem Bezahlen kaufst du die Tickets verbindlich. Bei Konzerttickets gibt es kein Widerrufsrecht. Es gelten die Ticket-AGB." },
    },
    success_url: `${origin}/danke.html?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/?abgebrochen=1#tickets`,
    expires_at: Math.floor(t / 1000) + 31 * 60,
    metadata: { rid, cart: encodeCart(cart) },
    payment_intent_data: { description: "ZAEVEN Tour 2027 – Tickets", metadata: { rid } },
  };
  if (TOUR.pausedPaymentMethods?.length) params.excluded_payment_method_types = [...TOUR.pausedPaymentMethods];
  if (env("STRIPE_TERMS_CONSENT") === "1") params.consent_collection = { terms_of_service: "required" };
  if (env("STRIPE_INVOICES") === "1") params.invoice_creation = { enabled: true };

  try {
    const session = await stripe().checkout.sessions.create(params, { idempotencyKey: `checkout-${rid}` });
    return { url: session.url, id: session.id };
  } catch (err) {
    await release(cart, rid);
    if (err instanceof ShopError) throw err;
    log("stripe checkout failed", err.type, err.code, err.message);
    throw new ShopError("stripe", "Die Kasse ist gerade nicht erreichbar. Bitte versuch es gleich noch einmal.", 502);
  }
}

// ------------------------------------------------------------------ tickets
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32, no I L O U

// Also signs the newsletter links (confirm / unsubscribe), so they cannot be guessed.
export function ticketSecret() {
  const s = env("TICKET_SECRET");
  if (s) return s;
  const fallback = env("STRIPE_SECRET_KEY");
  if (!fallback) throw new ShopError("config", "TICKET_SECRET fehlt.", 503);
  return crypto.createHash("sha256").update("zaeven-ticket:" + fallback).digest("hex");
}

// Same session + position always gives the same code, so issuing twice never makes two different tickets.
export function ticketCode(sessionId, index, showCode) {
  const mac = crypto.createHmac("sha256", ticketSecret()).update(`${sessionId}:${index}`).digest();
  let bits = 0n;
  for (let i = 0; i < 7; i++) bits = (bits << 8n) | BigInt(mac[i]);
  let s = "";
  for (let i = 0; i < 10; i++) {
    s = ALPHABET[Number(bits & 31n)] + s;
    bits >>= 5n;
  }
  return `${showCode}-${s.slice(0, 5)}-${s.slice(5)}`;
}

export const isTicketCode = (c) => /^[A-Z]{3}-[0-9A-Z]{5}-[0-9A-Z]{5}$/.test(c);
export const isSessionId = (s) => /^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(s);

function ticketNameFrom(session) {
  const f = (session.custom_fields || []).find((x) => x.key === "ticketname");
  return (f?.text?.value || session.customer_details?.name || "").trim().slice(0, 60);
}

// Issue the tickets for a paid Checkout Session. Safe to call any number of times.
export async function fulfill(sessionOrId, { origin } = {}) {
  const session = typeof sessionOrId === "string"
    ? await stripe().checkout.sessions.retrieve(sessionOrId)
    : sessionOrId;
  const id = session.id;
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
    if (session.status === "complete") {
      // Checkout is done but the money is not there yet (SEPA-Lastschrift): keep the seats, no tickets yet.
      if (await store().get(`failed/${id}`, { type: "json" })) return { status: "failed" };
      await holdWhileProcessing(session);
      return { status: "processing", email: session.customer_details?.email || session.customer_email || "" };
    }
    return { status: session.status === "expired" ? "expired" : "pending" };
  }
  const existing = await store().get(`order/${id}`, { type: "json" });
  if (existing?.status === "refunded") return existing;

  const cart = decodeCart(session.metadata?.cart);
  const rid = session.metadata?.rid;
  if (!cart.length) throw new Error(`session ${id} has no cart metadata`);
  const name = ticketNameFrom(session);
  const email = session.customer_details?.email || session.customer_email || "";
  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id || "";

  const tickets = [];
  let idx = 0;
  for (const item of cart) {
    const show = showById(item.showId);
    for (let k = 0; k < item.qty; k++) {
      const code = ticketCode(id, idx++, show.code);
      tickets.push(code);
      await store().setJSON(
        `ticket/${code}`,
        { code, orderId: id, showId: item.showId, categoryId: item.categoryId, name, status: "valid", checkedInAt: null, issuedAt: new Date(now()).toISOString() },
        { onlyIfNew: true }
      );
    }
  }

  for (const item of cart) {
    const show = showById(item.showId);
    const cap = capacityOf(show, item.categoryId);
    await updateInv(invKey(item.showId, item.categoryId), (inv) => {
      const hadHold = rid && inv.holds[rid];
      if (!hadHold && inv.orders[id] === item.qty) return null;
      if (rid) delete inv.holds[rid];
      inv.orders[id] = item.qty;
      if (!hadHold && cap !== null) {
        const { sold } = tally(inv, now());
        if (sold > cap) log(`WARNUNG: ${show.city} ${item.categoryId} ist um ${sold - cap} überbucht (Zahlung kam nach Ablauf der Reservierung), Bestellung ${id}`);
      }
      return inv;
    });
  }

  const order = {
    id,
    status: "paid",
    email,
    name,
    items: cart,
    tickets,
    amountTotal: session.amount_total,
    currency: session.currency,
    paymentIntent,
    livemode: Boolean(session.livemode),
    createdAt: existing?.createdAt || new Date(now()).toISOString(),
  };
  await store().setJSON(`order/${id}`, order);
  if (paymentIntent) await store().setJSON(`pi/${paymentIntent}`, { sessionId: id });

  // e-mail once (the marker is claimed atomically; on failure it is removed so a retry can send it)
  if (email) {
    const claim = await store().setJSON(`mail/${id}`, { at: new Date(now()).toISOString() }, { onlyIfNew: true });
    if (claim.modified) {
      try {
        const sent = await sendTicketMail({ order, origin: origin || env("URL") || env("SITE_URL") });
        if (!sent) await store().delete(`mail/${id}`);
      } catch (err) {
        log("ticket mail failed", id, err.message);
        await store().delete(`mail/${id}`);
      }
    }
  }
  return order;
}

// A delayed payment is on its way: stretch the 35-minute hold until the bank has answered.
async function holdWhileProcessing(session) {
  const cart = decodeCart(session.metadata?.cart);
  const rid = session.metadata?.rid;
  if (!rid || !cart.length) return;
  const t = now();
  for (const item of cart) {
    const cap = capacityOf(showById(item.showId), item.categoryId);
    await updateInv(invKey(item.showId, item.categoryId), (inv) => {
      if (session.id in inv.orders || inv.holds[rid]?.processing) return null;
      const lost = !(inv.holds[rid]?.exp > t);
      inv.holds[rid] = { qty: item.qty, exp: t + PROCESSING_HOLD_MS, processing: true };
      if (lost && cap !== null) {
        const { sold, held } = tally(inv, t);
        if (sold + held > cap) log(`WARNUNG: ${item.showId} ${item.categoryId} ist um ${sold + held - cap} überbucht (Lastschrift kam nach Ablauf der Reservierung), Bestellung ${session.id}`);
      }
      return inv;
    });
  }
}

// Session expired or async payment failed: give the reserved tickets back.
export async function releaseSession(session) {
  const cart = decodeCart(session.metadata?.cart);
  const rid = session.metadata?.rid;
  // a failed Lastschrift: remember it, so a later visit to the thank-you page does not reserve the seats again
  if (session.status === "complete" && session.id) await store().setJSON(`failed/${session.id}`, { at: new Date(now()).toISOString() });
  if (rid && cart.length) await release(cart, rid);
}

// A charge was refunded in Stripe. A full refund cancels all tickets of the order and frees the seats.
export async function handleRefund(charge) {
  if (!charge.refunded) {
    log(`Teilerstattung für ${charge.payment_intent}: Tickets bleiben gültig. Einzelne Tickets bitte im Einlass-Tool prüfen.`);
    return { status: "partial" };
  }
  return cancelOrder(charge.payment_intent, "refund");
}

// The buyer had the payment reversed (e.g. a Lastschrift returned by the bank, or a card chargeback):
// the tickets of the order are cancelled and the seats go back on sale, the same as after a full refund.
export async function handleDispute(dispute) {
  log(`Rückbuchung/Streitfall ${dispute.id} für ${dispute.payment_intent}: Tickets werden storniert.`);
  return cancelOrder(dispute.payment_intent, "dispute");
}

async function cancelOrder(paymentIntent, reason) {
  const pi = typeof paymentIntent === "string" ? paymentIntent : paymentIntent?.id;
  const link = pi && (await store().get(`pi/${pi}`, { type: "json" }));
  if (!link) return { status: "unknown" };
  const order = await store().get(`order/${link.sessionId}`, { type: "json" });
  if (!order || order.status === "refunded") return { status: order ? "refunded" : "unknown" };
  for (const code of order.tickets) {
    const t = await store().get(`ticket/${code}`, { type: "json" });
    if (t) await store().setJSON(`ticket/${code}`, { ...t, status: "void" });
  }
  for (const item of order.items) {
    await updateInv(invKey(item.showId, item.categoryId), (inv) => {
      if (!(order.id in inv.orders)) return null;
      delete inv.orders[order.id];
      return inv;
    });
  }
  const next = { ...order, status: "refunded", cancelReason: reason, refundedAt: new Date(now()).toISOString() };
  await store().setJSON(`order/${order.id}`, next);
  return next;
}

// ------------------------------------------------------------------ views
function describeTicket(t) {
  const show = showById(t.showId);
  const cat = categoryById(t.categoryId);
  const d = formatDate(show.date);
  return {
    code: t.code,
    status: t.status,
    checkedInAt: t.checkedInAt,
    name: t.name,
    showId: show.id,
    city: show.city,
    venue: show.venue,
    doors: show.doors,
    start: show.start,
    date: d.short,
    weekday: d.weekday,
    category: cat.name,
  };
}

const maskEmail = (e) => e.replace(/^(.{2})[^@]*(@.*)$/, "$1***$2");

export async function orderView(sessionId, { origin } = {}) {
  let order = await store().get(`order/${sessionId}`, { type: "json" });
  if (!order) {
    const res = await fulfill(sessionId, { origin });
    if (!res.tickets) return res.email ? { ...res, email: maskEmail(res.email) } : res; // pending / processing / failed / expired
    order = res;
  }
  const tickets = [];
  for (const code of order.tickets) {
    const t = await store().get(`ticket/${code}`, { type: "json" });
    if (t) tickets.push(describeTicket(t));
  }
  return { status: order.status, email: order.email ? maskEmail(order.email) : "", name: order.name, tickets };
}

export async function ticketView(code) {
  const t = await store().get(`ticket/${code}`, { type: "json" });
  return t ? describeTicket(t) : null;
}

// ------------------------------------------------------------------ door / check-in
export function checkPin(pin) {
  const want = env("CHECKIN_PIN");
  if (!want || want.length < 6) throw new ShopError("config", "Der Einlass ist noch nicht eingerichtet (CHECKIN_PIN fehlt oder ist kürzer als 6 Zeichen).", 503);
  const a = crypto.createHash("sha256").update(String(pin ?? "")).digest();
  const b = crypto.createHash("sha256").update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function checkIn({ code, showId }) {
  code = String(code || "").trim().toUpperCase();
  if (!isTicketCode(code)) return { result: "invalid" };
  for (let i = 0; i < 6; i++) {
    const res = await store().getWithMetadata(`ticket/${code}`, { type: "json" });
    if (!res || !res.data) return { result: "invalid" };
    const t = res.data;
    const view = describeTicket(t);
    if (t.status === "void") return { result: "void", ticket: view };
    if (showId && t.showId !== showId) return { result: "wrong_show", ticket: view };
    if (t.checkedInAt) return { result: "already", ticket: view };
    const next = { ...t, checkedInAt: new Date(now()).toISOString() };
    const w = await store().setJSON(`ticket/${code}`, next, { onlyIfMatch: res.etag });
    if (w.modified) return { result: "ok", ticket: describeTicket(next) };
    await sleep(30);
  }
  return { result: "busy" };
}

export async function stats() {
  const t = now();
  const rows = [];
  for (const show of TOUR.shows) {
    for (const cat of TOUR.categories) {
      const { data } = await readInv(invKey(show.id, cat.id));
      const { sold, held } = tally(data, t);
      rows.push({ showId: show.id, city: show.city, date: formatDate(show.date).short, category: cat.name, capacity: capacityOf(show, cat.id), sold, held });
    }
  }
  return rows;
}
