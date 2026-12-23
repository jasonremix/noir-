// How often something came in today (Berlin time), in total and per sender. So nobody can flood our inbox, or use up
// the mails of the day that the tickets need, too (Resend's free plan: 100).
//
// Storage (Netlify Blobs): <kind>-tag/<date>   { total, by: { <hash>: n }, ids: [<hash>] }
// Addresses are not kept: the hashes fit only that one day, and forgetCounts() deletes the counter the next day.
import crypto from "node:crypto";
import { store, now } from "./deps.mjs";
import { ticketSecret } from "./shop.mjs";

const KINDS = ["widerruf", "support"];
const keyOf = (kind) => `${kind}-tag/${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(now()))}`;

// senders: [[who, how often a day], …], an empty "who" is left out. What comes in again with the same id is not counted.
// Gives back "ok", "limit" or "busy" (too many at the same moment).
export async function countToday(kind, { total, senders, id = "" }) {
  const key = keyOf(kind);
  const hash = (s) => crypto.createHmac("sha256", ticketSecret()).update(`${key}:${s}`).digest("hex").slice(0, 32);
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

// Deletes the counters of earlier days. Runs every hour (netlify/functions/newsletter-weekly.mjs).
export async function forgetCounts() {
  for (const kind of KINDS) {
    const { blobs } = await store().list({ prefix: `${kind}-tag/` });
    for (const { key } of blobs) if (key < keyOf(kind)) await store().delete(key);
  }
}
