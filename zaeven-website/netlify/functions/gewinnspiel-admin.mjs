// /api/gewinnspiel-admin   POST JSON { pin, giveaway, action: "login" | "status" | "run" }
// For /gewinnspiel-admin.html. Protected by GIVEAWAY_PIN (Netlify environment variable).
// giveaway: "geburtstag" or "heiligabend" (netlify/lib/giveaways.mjs), without it Christmas Eve.
import { checkGiveawayPin } from "../lib/giveaway.mjs";
import { GIVEAWAYS } from "../lib/giveaways.mjs";
import { onSite, env } from "../lib/deps.mjs";
import { json, fail, originOf } from "../lib/http.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default onSite(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const { pin, action, giveaway = "heiligabend" } = (await req.json().catch(() => null)) ?? {};
    if (!checkGiveawayPin(pin)) {
      await wait(600);
      return json({ error: "pin", message: "Falsche PIN." }, 401);
    }
    if (action === "login") return json({ ok: true });
    if (!Object.hasOwn(GIVEAWAYS, giveaway)) return json({ error: "giveaway", message: "Dieses Gewinnspiel gibt es nicht." }, 400);
    const { run, status } = GIVEAWAYS[giveaway];
    if (action === "run") {
      // a normal function has about 10 seconds; the scheduled run does the bulk of the work
      const result = await run({ origin: env("SITE_URL") || env("URL") || originOf(req), budgetMs: 6000 });
      return json({ run: result, ...(await status()) });
    }
    return json(await status());
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/gewinnspiel-admin" };
