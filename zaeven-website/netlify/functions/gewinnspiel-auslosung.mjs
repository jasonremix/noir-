// The draws of all giveaways: runs every 5 minutes in January and December (only on the published site, not in previews).
// Before the draw time of a giveaway (tour-data.js) it does nothing. From then on it draws once and tells the winners,
// in portions, until all of them have their e-mail. If a draw is moved to another month, add the month to the schedule
// below (the 4th field, 1 = January, 12 = December).
import { GIVEAWAYS } from "../lib/giveaways.mjs";
import { onSchedule, env, log } from "../lib/deps.mjs";

const TIME = 20_000; // Netlify stops a scheduled function after 30 seconds

export default onSchedule(async (req, context) => {
  const origin = env("SITE_URL") || context?.site?.url || env("URL");
  const started = Date.now();
  const results = {};
  let failed = false;
  for (const [name, { run }] of Object.entries(GIVEAWAYS)) {
    try {
      results[name] = await run({ origin, budgetMs: Math.max(4000, TIME - (Date.now() - started)) });
    } catch (err) { // one of them must not stop the others
      failed = true;
      log(`Auslosung fehlgeschlagen (${name})`, err?.stack || err);
    }
  }
  return failed ? new Response("error", { status: 500 }) : new Response(JSON.stringify(results), { headers: { "content-type": "application/json" } });
});

export const config = { schedule: "*/5 * * 1,12 *" };
