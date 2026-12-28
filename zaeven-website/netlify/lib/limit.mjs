// How often something came in today (Berlin time), in total and per sender. So nobody can flood our inbox, or use up
// the mails of the day that the tickets need, too (Resend's free plan: 100).
//
// Storage (Netlify Blobs): <kind>-tag/<date>          { total, by: { <hash>: n }, ids: [<hash>] }
//                          <kind>-tag/<date>/<hash>   { n }   countSender()
// Addresses are not kept: the hashes fit only that one day, and forgetCounts() deletes the counter the next day.
import crypto from "node:crypto";
import { store, now } from "./deps.mjs";
import { ticketSecret } from "./shop.mjs";

const KINDS = ["widerruf", "support", "gewinnspiel", "mails"]; // "mails": see mail.mjs
const keyOf = (kind) => `${kind}-tag/${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(now()))}`;
const hashIn = (key, s) => crypto.createHmac("sha256", ticketSecret()).update(`${key}:${s}`).digest("hex").slice(0, 32);

// senders: [[who, how often a day], …], an empty "who" is left out. What comes in again with the same id is not counted.
// Gives back "ok", "limit" or "busy" (too many at the same moment).
export async function countToday(kind, { total, senders, id = "" }) {
  const key = keyOf(kind);
  const hash = (s) => hashIn(key, s);
  const who = senders.filter(([s]) => s).map(([s, max]) => ({ h: hash(s), max }));
  const again = id && hash(`id:${id}`);
  for (let i = 0; i < 8; i++) {
    const cur = await store().getWithMetadata(key, { type: "json" });
    const doc = { total: 0, by: {}, ids: [], ...cur?.data };
    if (again && doc.ids.includes(again)) return "ok";
    if (doc.total >= total || who.some(({ h, max }) => (doc.by[h] ?? 0) >= max)) return "limit";
    const next = { total: doc.total + 1, by: { ...doc.by, ...Object.fromEntries(who.map(({ h }) => [h, (doc.by[h] ?? 0) + 1])) }, ids: again ? [...doc.ids, again] : doc.ids };
    const res = await store().setJSON(key, next, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (res.modified) return "ok";
  }
  return "busy";
}

// How often one sender came today, each with a counter of its own: for the giveaway, where very many people may come at
// the same moment. Gives back "ok", "limit" or "busy".
export async function countSender(kind, who, max) {
  const key = `${keyOf(kind)}/${hashIn(keyOf(kind), who)}`;
  for (let i = 0; i < 5; i++) {
    const cur = await store().getWithMetadata(key, { type: "json" });
    const n = cur?.data?.n ?? 0;
    if (n >= max) return "limit";
    const res = await store().setJSON(key, { n: n + 1 }, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
    if (res.modified) return "ok";
  }
  return "busy";
}

// Deletes the counters of earlier days. Runs every hour (netlify/functions/newsletter-weekly.mjs).
export async function forgetCounts() {
  for (const kind of KINDS) {
    const { blobs } = await store().list({ prefix: `${kind}-tag/` });
    const old = blobs.filter(({ key }) => key < keyOf(kind));
    for (let i = 0; i < old.length; i += 20) await Promise.all(old.slice(i, i + 20).map(({ key }) => store().delete(key)));
  }
}
