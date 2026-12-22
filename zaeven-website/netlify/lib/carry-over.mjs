// Brings back the sign-ups from the days when a preview was the live site.
//
// From Saturday, 19 December 2026, 19:31 on, previews with a Stripe test key were published as zaeven.eu, because
// Netlify skipped the live builds. Whoever signed up for the newsletter or the giveaway since then is in the test
// storage (deps.mjs) and would get no newsletter and miss the draw. The scheduled functions move them to the real one.
//
// From this version on the address decides about the storage, so nobody ends up there any more. That is why this
// stops an hour after the first complete pass: what is in the test storage later really is a test.
import { store, testStore, now, log } from "./deps.mjs";

const SINCE = Date.parse("2026-12-19T19:31:00+01:00");
const OVERLAP = 60 * 60 * 1000;
const PARALLEL = 20;

// prefix: which sign-ups.  keyOf(doc): their place in the real storage.
// moved(doc, key, from, oldKey): what else goes with a sign-up; may run twice for the same one.
// Never throws, so it cannot stop the draw or the newsletter. done: false means: some are still missing.
export async function bringBack({ prefix, keyOf, moved = async () => {}, budgetMs = 8000 }) {
  const from = testStore();
  if (!from) return { done: true, moved: 0 };
  const t0 = now();
  const markKey = `carry-over/${prefix.split("/")[0]}`;
  let done = true;
  let count = 0;

  async function move(oldKey) {
    const doc = await from.get(oldKey, { type: "json" }).catch((err) => {
      if (err instanceof SyntaxError) return null; // broken data: there is nothing to bring back
      throw err;
    });
    if (!doc?.email || Math.max(doc.createdAt || 0, doc.confirmSentAt || 0) < SINCE) return;
    const key = keyOf(doc);
    const cur = await store().getWithMetadata(key, { type: "json" });
    let kept = cur?.data;
    // Signed up on both sides? Confirmed beats not confirmed; otherwise the newer mail counts, because its link is the valid one.
    if (!kept || (kept.status !== "active" && (doc.status === "active" || doc.confirmSentAt > kept.confirmSentAt))) {
      const res = await store().setJSON(key, doc, cur ? { onlyIfMatch: cur.etag } : { onlyIfNew: true });
      if (!res.modified) throw new Error("changed in the meantime"); // the next run looks again
      kept = doc;
    }
    await moved(kept, key, from, oldKey);
    await from.delete(oldKey);
    count++;
  }

  try {
    const mark = await store().get(markKey, { type: "json" });
    if (mark && t0 - mark.at > OVERLAP) return { done: true, moved: 0 };
    const { blobs } = await from.list({ prefix });
    for (let i = 0; i < blobs.length; i += PARALLEL) {
      if (now() - t0 > budgetMs) {
        done = false;
        break;
      }
      const results = await Promise.allSettled(blobs.slice(i, i + PARALLEL).map((b) => move(b.key)));
      for (const r of results.filter((x) => x.status === "rejected")) {
        done = false;
        log("Anmeldung aus dem Test-Speicher nicht übernommen", prefix, r.reason?.message || r.reason);
      }
    }
    if (done && !mark) await store().setJSON(markKey, { at: now(), moved: count });
  } catch (err) {
    done = false;
    log("Test-Speicher nicht lesbar", prefix, err?.message || err);
  }
  if (count) log(`${count} Anmeldungen aus dem Test-Speicher übernommen (${prefix})`);
  return { done, moved: count };
}
