// The machinery of a giveaway: sign-up with e-mail confirmation, an automatic draw at its time, an e-mail to every winner.
// What there is to win and what the mails say is in giveaway-birthday.mjs and giveaway-christmas.mjs, dates and numbers
// are in tour-data.js. giveaways.mjs lists them all.
//
// Storage (Netlify Blobs, the same store as the shop). <key> keeps the giveaways apart: "geb" birthday, "gw" Christmas Eve.
//   <key>/entry/<id>   one sign-up: { email, name, …, status: "pending" | "active", createdAt, confirmSentAt,
//                      nonce, accepted, confirmedAt }. <id> is an HMAC of the e-mail address.
//   <key>/ok/<id>      empty marker for a confirmed sign-up: the draw only lists these keys
//   <key>/draw         the result: { drawnAt, entries, winners: [{ id, prize }], sentAll, cleaned, done }
//   <key>/win/<id>     progress per winner: { status: "sent" | "no_seat" | "failed" | "retry", attempts, at }
//   <key>/lock         only one run at a time sends prizes
//
// After the draw the sign-ups of everyone who did not win (and all unconfirmed ones) are deleted.
import crypto from "node:crypto";
import { giveawayPhase } from "../../public/assets/js/tour-data.js";
import { ShopError, store, testStore, now, pause, log } from "./deps.mjs";
import { ticketSecret, pinFits } from "./shop.mjs";
import { normalizeEmail } from "./newsletter.mjs";
import { ticketMailReady, sendMail, mailsLeft } from "./mail.mjs";
import { bringBack } from "./carry-over.mjs";
import { countSender } from "./limit.mjs";

const RESEND_COOLDOWN = 10 * 60 * 1000; // a new confirmation mail at most every 10 minutes per address
const FOR_TICKETS = 15; // so many mails of the day stay free for the tickets, where Resend limits them (mail.mjs)
const STRAGGLERS = 60 * 60 * 1000; // so long the draw waits if the test storage (carry-over.mjs) cannot be read
const PACE_MS = 150; // breathing room between prize mails (Resend allows 10 requests per second)
const PARALLEL = 20;

export const berlin = (time) => new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(time));

// The text the participant agrees to (stored with the sign-up, shown next to the checkbox on the page).
export const ACCEPT_TEXT = "Ich bin mindestens 16 Jahre alt, wohne in Deutschland, Österreich oder der Schweiz und akzeptiere die Teilnahmebedingungen. Die Hinweise zum Datenschutz habe ich gelesen.";

export const checkGiveawayPin = (pin) => pinFits("GIVEAWAY_PIN", 8, pin);

export const hmac = (s) => crypto.createHmac("sha256", ticketSecret()).update(s).digest();
const sig = (s) => hmac(s).toString("base64url").slice(0, 22);
const sameSig = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const badLink = () => new ShopError("token", "Dieser Link ist ungültig oder abgelaufen. Melde dich einfach noch einmal an.", 404);

function cleanName(name, hint) {
  const s = String(name ?? "").normalize("NFKC").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim();
  if (s.length < 2 || s.length > 60) throw new ShopError("gw_name", hint);
  return s;
}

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

const FINAL = new Set(["sent", "no_seat", "failed"]);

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

// One giveaway. `is` says what is special about it:
//   key, letter      its place in the storage, and the first letter of its confirmation links
//   name             "Geburtstagsgewinnspiel", for the log and the admin page
//   settings         { start, end, draw, forget } from tour-data.js. forget (optional): then the winners are deleted, too
//   prizes()         [{ id, count, name }] in the order they are drawn
//   nameHint, over   messages: the name is missing, the sign-up is over
//   fields(body)     what the form asks for besides name and e-mail; throws if something is wrong (optional)
//   mailbox(email)   the same for all spellings of one mailbox (optional)
//   perConnection    so many sign-ups a day from one internet connection (optional)
//   confirmMail({ origin, entry, confirmUrl })   subject, html, text
//   confirmed(entry) what the page learns when a sign-up is confirmed (optional)
//   award({ id, prize, entry, origin })          hands over a prize: "sent", "no_seat" or "mail_failed"
//   attempts         a prize mail that failed this often is given up and marked for the admin page
//   row(entry, id)   more columns for the list of winners
//   report(rows, draw)   tells the team who won, once all winners have their mail; true if that worked (optional)
//   carryOver        true: sign-ups may still be in the test storage (carry-over.mjs)
export function giveaway(is) {
  const [ENTRY, OK, WIN, DRAW, LOCK] = ["entry/", "ok/", "win/", "draw", "lock"].map((k) => `${is.key}/${k}`);
  const g = is.settings;
  const drawAt = () => Date.parse(g.draw);
  const mailbox = is.mailbox ?? ((email) => email);
  const entryId = (email) => hmac(`${is.key}:${mailbox(email)}`).toString("hex").slice(0, 32);
  const signature = (id, nonce) => sig(`${is.letter}:${id}:${nonce}`);
  const other = () => (is.carryOver ? testStore() : null);

  // ------------------------------------------------------------------ sign-up and confirmation
  async function enter({ name, email, accept, honeypot, origin, ip, ...body }) {
    const t = now();
    const phase = giveawayPhase(t, g);
    if (phase === "before") throw new ShopError("gw_not_started", `Das Gewinnspiel startet am ${berlin(g.start)} Uhr.`, 403);
    if (phase !== "open") throw new ShopError("gw_closed", is.over, 403);
    if (honeypot) return { status: "pending" }; // bots fill the hidden field; we pretend all is fine
    const cleanedName = cleanName(name, is.nameHint);
    const address = normalizeEmail(email);
    const more = is.fields?.(body) ?? {};
    if (accept !== true) throw new ShopError("gw_accept", "Bitte setz den Haken bei den Teilnahmebedingungen.");
    if (!ticketMailReady()) throw new ShopError("config", "Das Gewinnspiel startet in Kürze. Bitte versuch es später noch einmal.", 503);

    const id = entryId(address);
    const key = ENTRY + id;
    const cur = await store().getWithMetadata(key, { type: "json" });
    const doc = cur?.data;
    // Same answer in every case, so the form does not reveal who takes part.
    if (doc?.status === "active") return { status: "pending" };
    if (doc?.status === "pending" && t - doc.confirmSentAt < RESEND_COOLDOWN) return { status: "pending" };

    if (is.perConnection && ip && (await countSender("gewinnspiel", ip, is.perConnection)) === "limit") {
      throw new ShopError("limit", "Über deinen Internet-Anschluss haben sich heute schon sehr viele angemeldet. Versuch es morgen noch einmal oder nimm ein anderes Netz.", 429);
    }
    const full = () => new ShopError("mail_limit", "Heute haben sich schon so viele angemeldet, dass gerade keine E-Mail mehr rausgeht. Versuch es bitte morgen noch einmal.", 429);
    if ((await mailsLeft()) <= FOR_TICKETS) throw full();

    const next = {
      email: address,
      name: cleanedName,
      ...more,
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
    const confirmUrl = `${base}/gewinnspiel.html?bestaetigen=${is.letter}.${id}.${signature(id, next.nonce)}`;
    const ok = await sendMail({ to: address, ...is.confirmMail({ origin: base, entry: next, confirmUrl }) }, { idempotencyKey: `${is.key}-confirm-${id}-${next.nonce}`, sender: "tickets" });
    if (!ok) {
      await (doc ? store().setJSON(key, doc) : store().delete(key)); // the next try may come at once, and an older link still works
      if ((await mailsLeft()) <= 0) throw full();
      throw new ShopError("mail", "Die Bestätigungs-Mail konnte gerade nicht verschickt werden. Bitte versuch es gleich noch einmal.", 502);
    }
    return { status: "pending" };
  }

  async function confirm({ token }) {
    const [, letter, id, signed] = /^([a-z])\.([0-9a-f]{32})\.([A-Za-z0-9_-]{22})$/.exec(String(token ?? "")) ?? [];
    if (letter !== is.letter) throw badLink();
    const key = ENTRY + id;
    for (let i = 0; i < 5; i++) {
      const cur = await store().getWithMetadata(key, { type: "json" });
      const doc = cur?.data;
      if (!doc?.nonce || !sameSig(signed, signature(id, doc.nonce))) throw badLink();
      const t = now();
      if (doc.status === "active") {
        if (t < drawAt()) await store().set(OK + id, "1"); // in case the marker got lost the first time
        return { status: "active", already: true, ...is.confirmed?.(doc) };
      }
      if (t >= drawAt()) throw new ShopError("gw_closed", "Die Auslosung ist schon gelaufen. Diese Anmeldung kann leider nicht mehr bestätigt werden.", 410);
      const res = await store().setJSON(key, { ...doc, status: "active", confirmedAt: t }, { onlyIfMatch: cur.etag });
      if (!res.modified) continue;
      await store().set(OK + id, "1");
      return { status: "active", ...is.confirmed?.(doc) };
    }
    throw new ShopError("busy", "Gerade ist sehr viel los. Bitte versuch es gleich noch einmal.", 503);
  }

  // ------------------------------------------------------------------ the draw
  async function listKeys(prefix) {
    const { blobs } = await store().list({ prefix });
    return blobs.map((b) => b.key);
  }

  // Every confirmed sign-up has the same chance (Fisher-Yates with a cryptographic random source).
  // The prizes are drawn in their order; nobody wins twice.
  //
  // Normally this draws once and changes nothing after that. It can only add winners if the sign-ups from the test storage
  // (carry-over.mjs) came back after the draw. They get what is left. Nobody who already lost gets a second chance that
  // way: there are only losers when no prize is left.
  async function drawWinners(t) {
    const draw = await store().get(DRAW, { type: "json" });
    let before = draw?.winners ?? [];
    if (!draw && other()) {
      // An old preview was still the live site at the draw time, drew among the sign-ups in the test storage and told the
      // winners. They keep their prizes: award() issues the same ticket codes again, now valid at the door, without a second mail.
      before = (await other().get(DRAW, { type: "json" }))?.winners ?? [];
      await mapLimit(before, PARALLEL, async ({ id }) => {
        const mailed = await other().get(`mail/${is.key}-${id}`, { type: "json" });
        if (mailed) await store().setJSON(`mail/${is.key}-${id}`, mailed, { onlyIfNew: true });
      });
    }
    const won = new Set(before.map((w) => w.id));
    const pool = (await listKeys(OK)).map((k) => k.slice(OK.length)).filter((id) => !won.has(id)).sort();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const added = [];
    for (const { id: prize, count } of is.prizes()) {
      const left = Math.max(0, count - before.filter((w) => w.prize === prize).length);
      added.push(...pool.slice(added.length, added.length + left).map((id) => ({ id, prize })));
    }
    if (draw && !added.length) return draw;
    const order = is.prizes().map((p) => p.id);
    const next = {
      drawnAt: draw?.drawnAt ?? t,
      entries: (draw?.entries ?? before.length) + pool.length,
      winners: [...before, ...added].sort((a, b) => order.indexOf(a.prize) - order.indexOf(b.prize)),
      sentAll: false,
      cleaned: false,
      done: false,
    };
    const res = await store().setJSON(DRAW, next, draw ? {} : { onlyIfNew: true });
    if (!res.modified) return store().get(DRAW, { type: "json" });
    log(`${is.name} ausgelost: ${pool.length} Teilnahmen, ${added.length} neue Gewinner, ${before.length} schon vorher`);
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

  async function award(w, state, origin) {
    const entry = await store().get(ENTRY + w.id, { type: "json" });
    const attempts = (state?.attempts || 0) + 1;
    let next;
    if (!entry) next = { status: "failed", error: "Die Anmeldung ist nicht mehr gespeichert." };
    else {
      const status = await is.award({ ...w, entry, origin });
      if (status !== "mail_failed") next = { status };
      else if (attempts < is.attempts) next = { status: "retry", attempts };
      else next = { status: "failed", attempts, error: "Die E-Mail konnte nicht verschickt werden." };
    }
    next.at = now();
    await store().setJSON(WIN + w.id, next);
    return next;
  }

  // Delete the sign-ups of everyone who did not win, and all confirmation markers. Returns true when done.
  async function cleanup(draw, t0, budgetMs) {
    const keep = new Set(draw.winners.map((w) => ENTRY + w.id));
    const doomed = [...(await listKeys(ENTRY)).filter((k) => !keep.has(k)), ...(await listKeys(OK))].map((k) => [store(), k]);
    // what does not belong to the draw must not stay in the test storage either
    if (other()) for (const p of [ENTRY, OK]) for (const { key } of (await other().list({ prefix: p })).blobs) doomed.push([other(), key]);
    for (let i = 0; i < doomed.length; i += PARALLEL) {
      if (now() - t0 > budgetMs) return false;
      await Promise.all(doomed.slice(i, i + PARALLEL).map(([s, k]) => s.delete(k)));
    }
    return true;
  }

  // Months later, when every prize has arrived: the winners are deleted, too. Only the numbers stay.
  async function forget(draw) {
    await mapLimit(draw.winners.flatMap((w) => [ENTRY + w.id, WIN + w.id]), PARALLEL, (k) => store().delete(k));
    await store().setJSON(DRAW, { ...draw, winners: [], forgotten: true });
    log(`${is.name}: Daten der Gewinner gelöscht`);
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

  // Called every few minutes by the scheduled function (and by the admin page). From the draw time on it draws, then sends
  // the prizes (the biggest first) until its time budget is used up, and goes on with the next call.
  // force: ignore the draw time (local test server only).
  async function run({ origin, budgetMs = 20_000, force = false } = {}) {
    const t0 = now();
    const back = is.carryOver ? await bringBackEntries(budgetMs / 2) : { done: true, moved: 0 };
    if (!force && t0 < drawAt()) return { status: "waiting" };
    if (!origin) {
      log(`${is.name}: Adresse der Website unbekannt – keine Auslosung`);
      return { status: "no-origin" };
    }
    let draw = await store().get(DRAW, { type: "json" });
    if (draw?.done && g.forget && !draw.forgotten && t0 >= Date.parse(g.forget)) await forget(draw);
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
        await pause(PACE_MS);
      }
      draw.sentAll = !outOfTime && draw.winners.every((w) => FINAL.has(st[w.id]?.status));
      // nothing is deleted while somebody in the test storage could still be missing
      if (draw.sentAll) draw.cleaned = back.done && (await cleanup(draw, t0, budgetMs));
      if (draw.sentAll && is.report && !draw.reported) draw.reported = await is.report(await rows(draw, st), draw);
      draw.done = Boolean(draw.sentAll && draw.cleaned && (draw.reported || !is.report));
      if (draw.done) {
        draw.finishedAt = now();
        const c = counts(draw.winners, st);
        log(`${is.name} fertig: ${c.sent} Gewinne verschickt, ${c.noSeat} ohne Platz, ${c.failed} fehlgeschlagen`);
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

  // ------------------------------------------------------------------ the winners, for the admin page and the team
  const rows = (draw, st) => mapLimit(draw.winners, PARALLEL, async (w) => {
    const e = (await store().get(ENTRY + w.id, { type: "json" })) ?? {};
    return { prize: w.prize, name: e.name || "", email: e.email || "", ...is.row(e, w.id), status: st[w.id]?.status || "open", attempts: st[w.id]?.attempts || 0 };
  });

  async function status() {
    const head = { name: is.name, phase: giveawayPhase(now(), g), start: g.start, end: g.end, draw: g.draw, prizes: is.prizes() };
    const draw = await store().get(DRAW, { type: "json" });
    if (!draw) {
      const [signups, confirmed] = await Promise.all([listKeys(ENTRY), listKeys(OK)]);
      return { ...head, drawn: false, signups: signups.length, confirmed: confirmed.length };
    }
    const st = await states(draw);
    return { ...head, drawn: true, drawnAt: new Date(draw.drawnAt).toISOString(), entries: draw.entries, done: Boolean(draw.done), ...counts(draw.winners, st), winners: await rows(draw, st) };
  }

  return { enter, confirm, run, status, letter: is.letter };
}
