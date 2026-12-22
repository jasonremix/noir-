// /api/gewinnspiel-admin   POST JSON { pin, action: "login" | "status" | "run" }
// For /gewinnspiel-admin.html. Protected by GIVEAWAY_PIN (Netlify environment variable).
import { checkGiveawayPin, giveawayStatus, runGiveaway } from "../lib/giveaway.mjs";
import { onSite, env } from "../lib/deps.mjs";
import { json, fail, originOf } from "../lib/http.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default onSite(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (!checkGiveawayPin(body.pin)) {
      await wait(600);
      return json({ error: "pin", message: "Falsche PIN." }, 401);
    }
    if (body.action === "login") return json({ ok: true });
    if (body.action === "run") {
      // a normal function has about 10 seconds; the scheduled run does the bulk of the work
      const run = await runGiveaway({ origin: env("SITE_URL") || env("URL") || originOf(req), budgetMs: 6000 });
      return json({ run, ...(await giveawayStatus()) });
    }
    return json(await giveawayStatus());
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/gewinnspiel-admin" };
