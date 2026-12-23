// The tour newsletter: sign-up with double opt-in, welcome mail right after confirming,
// one new issue per week, one-click unsubscribe. Content lives in newsletter-content.mjs.
//
// Storage (Netlify Blobs, same store as the shop):
//   nl/sub/<id>     one subscriber: { email, city, status: "pending" | "active", consent, sent: [issue ids], … }
//                   <id> is an HMAC of the e-mail address, so the address is not readable from the key
//   nl/run/<date>   progress of the weekly send for the week that started on <date> (a Friday)
//
// Unsubscribing deletes the subscriber completely. Unconfirmed sign-ups are deleted after 14 days.
import crypto from "node:crypto";
import { TOUR } from "../../public/assets/js/tour-data.js";
import { ShopError, store, now, log } from "./deps.mjs";
import { availability, presaleStart, ticketSecret } from "./shop.mjs";
import { mailReady, sendMail, sendBatch } from "./mail.mjs";
import { renderIssueMail, renderConfirmMail } from "./newsletter-mail.mjs";
import { ISSUES, SCHEDULE, CONSENT_TEXT, fallbackIssue } from "./newsletter-content.mjs";
import { bringBack } from "./carry-over.mjs";

const SUB = "nl/sub/";
const DAY = 24 * 60 * 60 * 1000;
const RESEND_COOLDOWN = 10 * 60 * 1000; // a new confirmation mail at most every 10 minutes per address
const PENDING_TTL = 14 * DAY; // unconfirmed sign-ups are deleted after this
const MIN_GAP = 3 * DAY; // whoever got a mail less than 3 days ago waits for the next week
const BATCH = 100; // Resend batch limit
const PARALLEL = 20;

// ------------------------------------------------------------------ ids and signed links
const hmac = (s) => crypto.createHmac("sha256", ticketSecret()).update(s).digest();
export const subscriberId = (email) => hmac(`nl:${email}`).toString("hex").slice(0, 32);
const sig = (s) => hmac(s).toString("base64url").slice(0, 22);
const sameSig = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const confirmToken = (id, nonce) => `c.${id}.${sig(`c:${id}:${nonce}`)}`;
export const unsubToken = (id) => `u.${id}.${sig(`u:${id}`)}`;

function parseToken(token, kind) {
  const m = /^([cu])\.([0-9a-f]{32})\.([A-Za-z0-9_-]{22})$/.exec(String(token ?? ""));
  return m && m[1] === kind ? { id: m[2], sig: m[3] } : null;
}

const badLink = () => new ShopError("token", "Dieser Link ist ungültig oder abgelaufen. Melde dich einfach noch einmal an.", 404);

export const links = (origin, id) => ({
  unsubPage: `${origin}/newsletter.html?abmelden=${unsubToken(id)}`,
  unsubOneClick: `${origin}/api/newsletter/abmelden?t=${unsubToken(id)}`,
});

export function normalizeEmail(email) {
  const s = String(email ?? "").trim().toLowerCase();
  if (s.length > 254 || !/^[^\s@"<>,;:()\\[\]]+@[^\s@"<>,;:()\\[\]]+\.[a-z]{2,}$/.test(s)) {
    throw new ShopError("email", "Bitte gib eine gültige E-Mail-Adresse ein.");
  }
  return s;
}

// ------------------------------------------------------------------ time: the weekly slot
function berlinParts(ms) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23", weekday: "short" })
      .formatToParts(new Date(ms))
      .map((p) => [p.type, p.value])
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday),
  };
}

// The date (Berlin) of the latest send slot at or before `ms`, e.g. "2027-02-05" for any time
// between Friday 05.02. 17:00 and Friday 12.02. 16:59.
export function currentSlot(ms) {
  const b = berlinParts(ms);
  let back = (b.weekday - SCHEDULE.weekday + 7) % 7;
  if (back === 0 && b.hour < SCHEDULE.hour) back = 7;
  const [y, m, d] = b.date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - back)).toISOString().slice(0, 10);
}

// ------------------------------------------------------------------ what an issue can know
export async function issueContext(origin) {
  const t = now();
  const today = berlinParts(t).date;
  const avail = await availability().catch((err) => {
    log("Newsletter: Ticket-Stand nicht lesbar", err?.message || err);
    return null;
  });
  const start = presaleStart();
  const pp = Object.fromEntries(
    new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(start))
      .map((x) => [x.type, x.value])
  );
  const presaleText = `${pp.weekday}, ${pp.day}.${pp.month}.${pp.year} um ${pp.hour}:${pp.minute} Uhr`; // "Montag, 01.02.2027 um 10:00 Uhr"
  const daysUntil = (show) => Math.round((Date.parse(`${show.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
  const status = (show) => {
    if (t < start) return `Vorverkauf ab ${presaleText}`;
    const st = Object.values(avail?.shows?.[show.id] || {}).map((x) => x.status);
    if (!st.length) return "Infos im Ticketshop";
    if (st.includes("available")) return "Tickets verfügbar";
    if (st.includes("low")) return "Nur noch wenige Tickets";
    if (st.every((s) => s === "soldout")) return "Ausverkauft";
    if (st.every((s) => s === "past")) return "Vorbei";
    return "Tickets bald erhältlich";
  };
  return { now: t, origin: origin.replace(/\/+$/, ""), presaleOpen: t >= start, presaleText, daysUntil, status };
}

// The next issue this subscriber has not had yet, or the weekly update. What cannot wait (first: true) goes before
// the tour stop of their own city, and that goes before the rest.
export function nextIssue(doc, ctx, slot) {
  const sent = new Set(doc.sent || []);
  const open = ISSUES.filter((i) => !sent.has(i.id) && (!i.when || i.when(ctx)));
  if (open[0]?.welcome) return open[0];
  const urgent = open.find((i) => i.first);
  if (urgent) return urgent;
  const own = doc.city && open.find((i) => i.showId === doc.city);
  if (own) return own;
  return open[0] || fallbackIssue(ctx, slot);
}

// ------------------------------------------------------------------ sign-up, confirm, unsubscribe
export async function subscribe({ email, city, consent, honeypot, origin }) {
  if (honeypot) return { status: "pending" }; // bots fill the hidden field; we pretend all is fine
  if (!consent) throw new ShopError("consent", "Bitte setz den Haken, damit wir dir den Newsletter schicken dürfen.");
  const address = normalizeEmail(email);
  if (!mailReady()) throw new ShopError("config", "Der Newsletter startet in Kürze. Bitte versuch es später noch einmal.", 503);

  const cityId = TOUR.shows.some((s) => s.id === city) ? city : null;
  const id = subscriberId(address);
  const key = SUB + id;
  const t = now();
  const cur = await store().getWithMetadata(key, { type: "json" });
  const doc = cur?.data;
  // Same answer in every case, so the form does not reveal who is subscribed.
  if (doc?.status === "active") return { status: "pending" };
  if (doc?.status === "pending" && t - doc.confirmSentAt < RESEND_COOLDOWN) return { status: "pending" };

  const next = {
    email: address,
    city: cityId,
    status: "pending",
    createdAt: doc?.createdAt ?? t,
    confirmSentAt: t,
    nonce: crypto.randomBytes(9).toString("base64url"),
    consent: { text: CONSENT_TEXT, at: t },
    sent: [],
    lastSentAt: 0,
    lastRun: "",
  };
  const res = cur
    ? await store().setJSON(key, next, { onlyIfMatch: cur.etag })
    : await store().setJSON(key, next, { onlyIfNew: true });
  if (!res.modified) return { status: "pending" }; // a parallel request won and sends the mail

  const base = origin.replace(/\/+$/, "");
  const mail = renderConfirmMail({ origin: base, confirmUrl: `${base}/newsletter.html?bestaetigen=${confirmToken(id, next.nonce)}` });
  const ok = await sendMail({ to: address, ...mail }, { idempotencyKey: `nl-confirm-${id}-${next.nonce}` });
  if (!ok) {
    await store().setJSON(key, { ...next, confirmSentAt: 0 }); // allow an immediate retry
    throw new ShopError("mail", "Die Bestätigungs-Mail konnte gerade nicht verschickt werden. Bitte versuch es gleich noch einmal.", 502);
  }
  return { status: "pending" };
}

export async function confirm({ token, origin }) {
  const p = parseToken(token, "c");
  if (!p) throw badLink();
  const key = SUB + p.id;
  for (let i = 0; i < 5; i++) {
    const cur = await store().getWithMetadata(key, { type: "json" });
    const doc = cur?.data;
    if (!doc || !doc.nonce || !sameSig(p.sig, sig(`c:${p.id}:${doc.nonce}`))) throw badLink();
    if (doc.status === "active") return { status: "active", already: true };
    const t = now();
    if (t - doc.confirmSentAt > PENDING_TTL) throw badLink();

    const welcome = ISSUES.find((x) => x.welcome);
    const next = { ...doc, status: "active", confirmedAt: t, sent: [welcome.id], lastSentAt: t, lastRun: "" };
    const res = await store().setJSON(key, next, { onlyIfMatch: cur.etag });
    if (!res.modified) continue; // someone clicked twice at once; the other request sends the welcome

    const base = origin.replace(/\/+$/, "");
    const ctx = await issueContext(base);
    const mail = renderIssueMail(welcome, ctx, links(base, p.id));
    const ok = await sendMail({ to: doc.email, ...mail }, { idempotencyKey: `nl-welcome-${p.id}-${doc.nonce}` });
    if (!ok) {
      // stay subscribed; the weekly run sends the welcome issue first
      await markSent(key, null, "", 0, { unsend: welcome.id });
      log("Newsletter: Willkommens-Mail nicht verschickt, kommt mit dem nächsten Wochenversand", p.id);
    }
    return { status: "active" };
  }
  throw new ShopError("busy", "Gerade ist sehr viel los. Bitte versuch es gleich noch einmal.", 503);
}

export async function unsubscribe({ token }) {
  const p = parseToken(token, "u");
  if (!p || !sameSig(p.sig, sig(`u:${p.id}`))) throw badLink();
  await store().delete(SUB + p.id);
  return { status: "removed" };
}

// ------------------------------------------------------------------ the weekly send
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    })
  );
  return out;
}

async function markSent(key, issueId, slot, t, { unsend } = {}) {
  for (let i = 0; i < 8; i++) {
    const cur = await store().getWithMetadata(key, { type: "json" });
    if (!cur?.data) return; // unsubscribed in the meantime
    const doc = cur.data;
    const sent = (doc.sent || []).filter((x) => x !== unsend);
    if (issueId && !sent.includes(issueId)) sent.push(issueId);
    const next = unsend ? { ...doc, sent, lastSentAt: 0 } : { ...doc, sent, lastSentAt: t, lastRun: slot };
    const res = await store().setJSON(key, next, { onlyIfMatch: cur.etag });
    if (res.modified) return;
  }
  log("Newsletter: Versand nicht vermerkt (zu viele gleichzeitige Änderungen)", key);
}

// Called every hour by the scheduled function. From the weekly slot on it works through all
// subscribers in batches, remembers how far it got and continues on the next call if time runs out.
// force: send the next issue to everyone right now (for the local test server).
export async function weeklyRun({ origin, budgetMs = 20_000, force = false } = {}) {
  const t0 = now();
  if (!mailReady()) {
    log("Newsletter: RESEND_API_KEY oder MAIL_FROM fehlt – kein Versand");
    return { status: "no-mail" };
  }
  if (!origin) {
    log("Newsletter: Adresse der Website unbekannt – kein Versand");
    return { status: "no-origin" };
  }
  // sign-ups that ended up in the test storage come back first
  await bringBack({ prefix: SUB, budgetMs: budgetMs / 2, keyOf: (doc) => SUB + subscriberId(doc.email) });

  const slot = force ? `test-${t0}` : currentSlot(t0);
  const runKey = `nl/run/${slot}`;
  const run = (await store().get(runKey, { type: "json" })) || { slot, startedAt: t0, after: "", sent: 0, waiting: 0, removed: 0, done: false };
  if (run.done) return { status: "done", ...run };

  const base = origin.replace(/\/+$/, "");
  const ctx = await issueContext(base);
  const { blobs } = await store().list({ prefix: SUB });
  const keys = blobs.map((b) => b.key).filter((k) => k > run.after).sort();

  for (let i = 0; i < keys.length; i += BATCH) {
    if (now() - t0 > budgetMs) {
      await store().setJSON(runKey, run);
      return { status: "partial", ...run };
    }
    const chunk = keys.slice(i, i + BATCH);
    const docs = await mapLimit(chunk, PARALLEL, async (key) => ({ key, doc: await store().get(key, { type: "json" }) }));
    const out = [];
    for (const { key, doc } of docs) {
      if (!doc) continue;
      if (doc.status === "pending") {
        if (ctx.now - doc.confirmSentAt > PENDING_TTL) {
          await store().delete(key);
          run.removed++;
        }
        continue;
      }
      if (doc.status !== "active" || doc.lastRun === slot) continue;
      if (!force && ctx.now - (doc.lastSentAt || 0) < MIN_GAP) {
        run.waiting++;
        continue;
      }
      const issue = nextIssue(doc, ctx, slot);
      if (!issue) continue;
      const id = key.slice(SUB.length);
      out.push({ key, id, issue, mail: { to: doc.email, ...renderIssueMail(issue, ctx, links(base, id)) } });
    }
    if (out.length) {
      const fingerprint = crypto.createHash("sha256").update(out.map((o) => `${o.id}:${o.issue.id}`).join(",")).digest("hex").slice(0, 24);
      const ok = await sendBatch(out.map((o) => o.mail), { idempotencyKey: `nl-${slot}-${fingerprint}` });
      if (!ok) {
        await store().setJSON(runKey, run); // try again on the next hourly call
        return { status: "error", ...run };
      }
      await mapLimit(out, PARALLEL, (o) => markSent(o.key, o.issue.id, slot, ctx.now));
      run.sent += out.length;
    }
    run.after = chunk[chunk.length - 1];
    await store().setJSON(runKey, run);
  }
  run.done = true;
  run.finishedAt = now();
  await store().setJSON(runKey, run);
  log(`Newsletter ${slot}: ${run.sent} verschickt, ${run.waiting} warten bis nächste Woche, ${run.removed} unbestätigte gelöscht`);
  return { status: "done", ...run };
}
