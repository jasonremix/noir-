// The Christmas Eve giveaway (Heiligabend-Gewinnspiel): sign-up with e-mail confirmation, an automatic
// draw at TOUR.giveaway.draw, and the prize tickets by e-mail. Dates and prizes live in tour-data.js.
//
// Storage (Netlify Blobs, same store as the shop, so prize tickets work at the door like bought ones):
//   gw/entry/<id>   one sign-up: { email, name, city, status: "pending" | "active", createdAt, confirmSentAt,
//                   nonce, accepted, confirmedAt }. <id> is an HMAC of the e-mail address.
//   gw/ok/<id>      empty marker for a confirmed sign-up: the draw only lists these keys
//   gw/draw         the result: { drawnAt, entries, winners: [{ id, prize: "golden" | "ticket" }], sentAll, cleaned, done }
//   gw/win/<id>     progress per winner: { status: "sent" | "no_seat" | "failed" | "retry", attempts, at }
//   gw/lock         only one run at a time sends prizes
//   order/gw-<id>, ticket/<code>, mail/gw-<id>, inv/…   the prize tickets, see issueGift() in shop.mjs
//
// After the draw the sign-ups of everyone who did not win (and all unconfirmed ones) are deleted.
import crypto from "node:crypto";
import { TOUR, showById, giveawayPhase } from "../../public/assets/js/tour-data.js";
import { ShopError, env, store, testStore, now, log } from "./deps.mjs";
import { ticketSecret, issueGift } from "./shop.mjs";
import { normalizeEmail } from "./newsletter.mjs";
import { ticketMailReady, sendMail } from "./mail.mjs";
import { layout } from "./newsletter-mail.mjs";
import { bringBack } from "./carry-over.mjs";

const ENTRY = "gw/entry/";
const OK = "gw/ok/";
const WIN = "gw/win/";
const DRAW = "gw/draw";
const LOCK = "gw/lock";
const RESEND_COOLDOWN = 10 * 60 * 1000; // a new confirmation mail at most every 10 minutes per address
const MAX_ATTEMPTS = 5; // a prize mail that fails this often is marked "failed" for the admin page
const STRAGGLERS = 60 * 60 * 1000; // so long the draw waits if the test storage (carry-over.mjs) cannot be read
const PACE_MS = 150; // breathing room between prize mails (Resend allows 10 requests per second)
const PARALLEL = 20;

const G = () => TOUR.giveaway;
const drawAt = () => Date.parse(G().draw);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const berlin = (ms) => new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(ms));

// The text the participant agrees to (stored with the sign-up, shown next to the checkbox on the page).
export const ACCEPT_TEXT = "Ich bin mindestens 16 Jahre alt, wohne in Deutschland, Österreich oder der Schweiz und akzeptiere die Teilnahmebedingungen. Die Hinweise zum Datenschutz habe ich gelesen.";

// ------------------------------------------------------------------ ids and signed links
const hmac = (s) => crypto.createHmac("sha256", ticketSecret()).update(s).digest();
export const entryId = (email) => hmac(`gw:${email}`).toString("hex").slice(0, 32);
const sig = (s) => hmac(s).toString("base64url").slice(0, 22);
const sameSig = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const confirmToken = (id, nonce) => `g.${id}.${sig(`g:${id}:${nonce}`)}`;

function parseToken(token) {
  const m = /^g\.([0-9a-f]{32})\.([A-Za-z0-9_-]{22})$/.exec(String(token ?? ""));
  return m ? { id: m[1], sig: m[2] } : null;
}
const badLink = () => new ShopError("token", "Dieser Link ist ungültig oder abgelaufen. Melde dich einfach noch einmal an.", 404);

function cleanName(name) {
  const s = String(name ?? "").normalize("NFKC").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > 60) throw new ShopError("gw_name", "Bitte gib deinen Namen ein. So steht er später auf dem Ticket.");
  return s;
}

// ------------------------------------------------------------------ sign-up and confirmation
export async function enter({ name, email, city, accept, honeypot, origin }) {
  const t = now();
  const phase = giveawayPhase(t);
  if (phase === "before") throw new ShopError("gw_not_started", `Das Gewinnspiel startet am ${berlin(Date.parse(G().start))} Uhr.`, 403);
  if (phase !== "open") throw new ShopError("gw_closed", "Die Teilnahme ist leider vorbei. Die Gewinner bekommen ihr Ticket am 24.12. per E-Mail.", 403);
  if (honeypot) return { status: "pending" }; // bots fill the hidden field; we pretend all is fine
  const cleanedName = cleanName(name);
  const address = normalizeEmail(email);
  if (!showById(String(city ?? ""))) throw new ShopError("gw_city", "Bitte wähl deine Wunschstadt aus.");
  if (accept !== true) throw new ShopError("gw_accept", "Bitte setz den Haken bei den Teilnahmebedingungen.");
  if (!ticketMailReady()) throw new ShopError("config", "Das Gewinnspiel startet in Kürze. Bitte versuch es später noch einmal.", 503);

  const id = entryId(address);
  const key = ENTRY + id;
  const cur = await store().getWithMetadata(key, { type: "json" });
  const doc = cur?.data;
  // Same answer in every case, so the form does not reveal who takes part.
  if (doc?.status === "active") return { status: "pending" };
  if (doc?.status === "pending" && t - doc.confirmSentAt < RESEND_COOLDOWN) return { status: "pending" };

  const next = {
    email: address,
    name: cleanedName,
    city,
    status: "pending",
    createdAt: doc?.createdAt ?? t,
    confirmSentAt: t,
    nonce: crypto.randomBytes(9).toString("base64url"),
    accepted: { text: ACCEPT_TEXT, at: t },
  };
  const res = cur
    ? await store().setJSON(key, next, { onlyIfMatch: cur.etag })
    : await store().setJSON(key, next, { onlyIfNew: true });
  if (!res.modified) return { status: "pending" }; // a parallel request won and sends the mail

  const base = origin.replace(/\/+$/, "");
  const mail = renderConfirmMail({ origin: base, name: cleanedName, city: showById(city).city, confirmUrl: `${base}/gewinnspiel.html?bestaetigen=${confirmToken(id, next.nonce)}` });
  const ok = await sendMail({ to: address, ...mail }, { idempotencyKey: `gw-confirm-${id}-${next.nonce}`, sender: "tickets" });
  if (!ok) {
    await store().setJSON(key, { ...next, confirmSentAt: 0 }); // allow an immediate retry
    throw new ShopError("mail", "Die Bestätigungs-Mail konnte gerade nicht verschickt werden. Bitte versuch es gleich noch einmal.", 502);
  }
  return { status: "pending" };
}

export async function confirmEntry({ token }) {
  const p = parseToken(token);
  if (!p) throw badLink();
  const key = ENTRY + p.id;
  for (let i = 0; i < 5; i++) {
    const cur = await store().getWithMetadata(key, { type: "json" });
    const doc = cur?.data;
    if (!doc || !doc.nonce || !sameSig(p.sig, sig(`g:${p.id}:${doc.nonce}`))) throw badLink();
    const city = showById(doc.city)?.city || "";
    const t = now();
    if (doc.status === "active") {
      if (t < drawAt()) await store().set(OK + p.id, "1"); // in case the marker got lost the first time
      return { status: "active", already: true, city };
    }
    if (t >= drawAt()) throw new ShopError("gw_closed", "Die Auslosung ist schon gelaufen. Diese Anmeldung kann leider nicht mehr bestätigt werden.", 410);
    const res = await store().setJSON(key, { ...doc, status: "active", confirmedAt: t }, { onlyIfMatch: cur.etag });
    if (!res.modified) continue;
    await store().set(OK + p.id, "1");
    return { status: "active", city };
  }
  throw new ShopError("busy", "Gerade ist sehr viel los. Bitte versuch es gleich noch einmal.", 503);
}

function renderConfirmMail({ origin, name, city, confirmUrl }) {
  const host = origin.replace(/^https?:\/\//, "");
  const blocks = [
    { h: "Bitte bestätige deine Teilnahme" },
    { p: `Hi ${name}, du hast dich für das Heiligabend-Gewinnspiel von ${TOUR.artist} angemeldet (Wunschstadt: ${city}). Klick auf den Button, damit du bei der Auslosung dabei bist.` },
    { button: { label: "Teilnahme bestätigen", href: confirmUrl } },
    { p: "Am 24.12. losen wir aus. Wenn du gewinnst, kommt dein Ticket per E-Mail an diese Adresse. Wir schreiben dir niemals per DM auf Instagram, TikTok oder anderswo." },
    { p: "Du hast dich nicht angemeldet? Dann ignoriere diese Mail einfach. Ohne Bestätigung nimmst du nicht teil." },
  ];
  return {
    subject: `Bitte bestätigen: Heiligabend-Gewinnspiel · ${TOUR.artist}`,
    html: layout({
      origin,
      preheader: "Ein Klick, dann bist du bei der Auslosung dabei.",
      kicker: "Heiligabend-Gewinnspiel",
      blocks,
      footerHtml: `Diese Mail wurde verschickt, weil deine Adresse im Gewinnspiel-Formular auf ${host} eingetragen wurde.`,
    }),
    text: [
      `Hi ${name},`,
      `bitte bestätige deine Teilnahme am Heiligabend-Gewinnspiel von ${TOUR.artist} (Wunschstadt: ${city}):`,
      confirmUrl,
      "",
      "Wenn du gewinnst, kommt dein Ticket per E-Mail. Wir schreiben dir niemals per DM.",
      "Du hast dich nicht angemeldet? Dann ignoriere diese Mail einfach.",
    ].join("\n"),
  };
}

// ------------------------------------------------------------------ the draw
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

async function listKeys(prefix) {
  const { blobs } = await store().list({ prefix });
  return blobs.map((b) => b.key);
}

// Every confirmed sign-up has the same chance (Fisher-Yates with a cryptographic random source).
// The Golden Tickets are drawn first, then the tickets; nobody wins twice.
//
// Normally this draws once and changes nothing after that. It can only add winners if the sign-ups from the test storage
// (carry-over.mjs) came back after the draw. They get what is left. Nobody who already lost gets a second chance that
// way: there are only losers when no prize is left.
async function drawWinners(t) {
  const draw = await store().get(DRAW, { type: "json" });
  let before = draw?.winners ?? [];
  const other = testStore();
  if (!draw && other) {
    // An old preview was still the live site at the draw time, drew among the sign-ups in the test storage and told the
    // winners. They keep their prizes: award() issues the same ticket codes again, now valid at the door, without a second mail.
    before = (await other.get(DRAW, { type: "json" }))?.winners ?? [];
    await mapLimit(before, PARALLEL, async ({ id }) => {
      const mailed = await other.get(`mail/gw-${id}`, { type: "json" });
      if (mailed) await store().setJSON(`mail/gw-${id}`, mailed, { onlyIfNew: true });
    });
  }
  const won = new Set(before.map((w) => w.id));
  const pool = (await listKeys(OK)).map((k) => k.slice(OK.length)).filter((id) => !won.has(id)).sort();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const g = G();
  const left = (prize, all) => Math.max(0, all - before.filter((w) => w.prize === prize).length);
  const golden = left("golden", g.golden);
  const added = [
    ...pool.slice(0, golden).map((id) => ({ id, prize: "golden" })),
    ...pool.slice(golden, golden + left("ticket", g.tickets)).map((id) => ({ id, prize: "ticket" })),
  ];
  if (draw && !added.length) return draw;
  const next = {
    drawnAt: draw?.drawnAt ?? t,
    entries: (draw?.entries ?? before.length) + pool.length,
    winners: [...before, ...added].sort((a, b) => a.prize.localeCompare(b.prize)), // golden, then ticket
    sentAll: false,
    cleaned: false,
    done: false,
  };
  const res = await store().setJSON(DRAW, next, draw ? {} : { onlyIfNew: true });
  if (!res.modified) return store().get(DRAW, { type: "json" });
  log(`Gewinnspiel ausgelost: ${pool.length} Teilnahmen, ${added.length} neue Gewinner, ${before.length} schon vorher`);
  return next;
}

async function takeLock(t, ms) {
  const cur = await store().getWithMetadata(LOCK, { type: "json" });
  if (cur?.data && cur.data.exp > t) return false;
  const res = cur
    ? await store().setJSON(LOCK, { exp: t + ms }, { onlyIfMatch: cur.etag })
    : await store().setJSON(LOCK, { exp: t + ms }, { onlyIfNew: true });
  return res.modified;
}

const FINAL = new Set(["sent", "no_seat", "failed"]);

async function award(w, state, origin) {
  const entry = await store().get(ENTRY + w.id, { type: "json" });
  let next;
  if (!entry) {
    next = { status: "failed", error: "Die Anmeldung ist nicht mehr gespeichert." };
  } else {
    const g = G();
    const golden = w.prize === "golden";
    const res = await issueGift({
      orderId: `gw-${w.id}`,
      email: entry.email,
      name: entry.name,
      showId: entry.city,
      categoryId: golden ? g.goldenCategory : g.ticketCategory,
      qty: golden ? g.goldenQty : 1,
      giveaway: w.prize,
      origin,
    });
    if (res.status === "sent" || res.status === "no_seat") {
      next = { status: res.status };
      if (res.status === "no_seat") log(`Gewinnspiel: kein Platz mehr in ${entry.city} für einen Gewinner, bitte im Admin-Bereich ansehen`);
    } else {
      const attempts = (state?.attempts || 0) + 1;
      next = attempts >= MAX_ATTEMPTS ? { status: "failed", attempts, error: "Die E-Mail konnte nicht verschickt werden." } : { status: "retry", attempts };
    }
  }
  next.at = now();
  await store().setJSON(WIN + w.id, next);
  return next;
}

// Delete the sign-ups of everyone who did not win, and all confirmation markers. Returns true when done.
async function cleanup(draw, t0, budgetMs) {
  const keep = new Set(draw.winners.map((w) => ENTRY + w.id));
  const doomed = [...(await listKeys(ENTRY)).filter((k) => !keep.has(k)), ...(await listKeys(OK))].map((k) => [store(), k]);
  const other = testStore(); // what does not belong to the draw must not stay there either
  if (other) for (const p of [ENTRY, OK]) for (const { key } of (await other.list({ prefix: p })).blobs) doomed.push([other, key]);
  for (let i = 0; i < doomed.length; i += PARALLEL) {
    if (now() - t0 > budgetMs) return false;
    await Promise.all(doomed.slice(i, i + PARALLEL).map(([s, k]) => s.delete(k)));
  }
  return true;
}

// Sign-ups that ended up in the test storage come back before the draw (carry-over.mjs).
const bringBackEntries = (budgetMs) => bringBack({
  prefix: ENTRY,
  budgetMs,
  keyOf: (doc) => ENTRY + entryId(doc.email),
  moved: async (doc, key, from, oldKey) => {
    if (doc.status === "active") await store().set(OK + key.slice(ENTRY.length), "1");
    await from.delete(OK + oldKey.slice(ENTRY.length));
  },
});

// Called every few minutes by the scheduled function (and by the admin page). From the draw time on it
// draws, then sends the prizes (Golden Tickets first) until its time budget is used up, and goes
// on with the next call. force: ignore the draw time (local test server only).
export async function runGiveaway({ origin, budgetMs = 20_000, force = false } = {}) {
  const t0 = now();
  const back = await bringBackEntries(budgetMs / 2);
  if (!force && t0 < drawAt()) return { status: "waiting" };
  if (!origin) {
    log("Gewinnspiel: Adresse der Website unbekannt – keine Auslosung");
    return { status: "no-origin" };
  }
  let draw = await store().get(DRAW, { type: "json" });
  if (draw?.done && !back.moved && !(await listKeys(OK)).length) return { status: "done", ...counts(draw.winners, await states(draw)) };
  if (!draw && !back.done && t0 < drawAt() + STRAGGLERS) return { status: "partial", ...counts([], {}) };
  if (!(await takeLock(t0, budgetMs + 30_000))) return { status: "busy" };
  try {
    draw = await drawWinners(t0);
    const base = origin.replace(/\/+$/, "");
    const st = await states(draw);
    let outOfTime = false;
    for (const w of draw.winners) {
      if (FINAL.has(st[w.id]?.status)) continue;
      if (now() - t0 > budgetMs) {
        outOfTime = true;
        break;
      }
      st[w.id] = await award(w, st[w.id], base);
      await sleep(PACE_MS);
    }
    draw.sentAll = !outOfTime && draw.winners.every((w) => FINAL.has(st[w.id]?.status));
    // nothing is deleted while somebody in the test storage could still be missing
    if (draw.sentAll) draw.cleaned = back.done && (await cleanup(draw, t0, budgetMs));
    draw.done = draw.sentAll && draw.cleaned;
    if (draw.done) {
      draw.finishedAt = now();
      const c = counts(draw.winners, st);
      log(`Gewinnspiel fertig: ${c.sent} Gewinne verschickt, ${c.noSeat} ohne Platz, ${c.failed} fehlgeschlagen`);
    }
    await store().setJSON(DRAW, draw);
    return { status: draw.done ? "done" : "partial", ...counts(draw.winners, st) };
  } finally {
    await store().delete(LOCK);
  }
}

async function states(draw) {
  const list = await mapLimit(draw.winners, PARALLEL, (w) => store().get(WIN + w.id, { type: "json" }));
  return Object.fromEntries(draw.winners.map((w, i) => [w.id, list[i]]));
}

function counts(winners, st) {
  const c = { winners: winners.length, sent: 0, noSeat: 0, failed: 0, open: 0 };
  for (const w of winners) {
    const s = st[w.id]?.status;
    if (s === "sent") c.sent++;
    else if (s === "no_seat") c.noSeat++;
    else if (s === "failed") c.failed++;
    else c.open++;
  }
  return c;
}

// ------------------------------------------------------------------ admin page
export function checkGiveawayPin(pin) {
  const want = env("GIVEAWAY_PIN");
  if (!want || want.length < 8) throw new ShopError("config", "Der Gewinnspiel-Bereich ist noch nicht eingerichtet (GIVEAWAY_PIN fehlt oder ist kürzer als 8 Zeichen).", 503);
  const a = crypto.createHash("sha256").update(String(pin ?? "")).digest();
  const b = crypto.createHash("sha256").update(want).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function giveawayStatus() {
  const t = now();
  const g = G();
  const head = { phase: giveawayPhase(t), start: g.start, end: g.end, draw: g.draw, prizes: { golden: g.golden, tickets: g.tickets } };
  const draw = await store().get(DRAW, { type: "json" });
  if (!draw) {
    const [signups, confirmed] = await Promise.all([listKeys(ENTRY), listKeys(OK)]);
    return { ...head, drawn: false, signups: signups.length, confirmed: confirmed.length };
  }
  const st = await states(draw);
  const rows = await mapLimit(draw.winners, PARALLEL, async (w) => {
    const e = await store().get(ENTRY + w.id, { type: "json" });
    const s = st[w.id];
    return { prize: w.prize, name: e?.name || "", email: e?.email || "", city: showById(e?.city)?.city || "", status: s?.status || "open", attempts: s?.attempts || 0 };
  });
  return { ...head, drawn: true, drawnAt: new Date(draw.drawnAt).toISOString(), entries: draw.entries, done: Boolean(draw.done), ...counts(draw.winners, st), winners: rows };
}
