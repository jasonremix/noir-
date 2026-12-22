// Heiligabend-Gewinnspiel: runs every 5 minutes in December (only on the published site, not in previews).
// Before TOUR.giveaway.draw it does nothing. From then on it draws once and sends the prize tickets,
// in portions, until all winners have their e-mail. If the draw is moved to another month, change the
// month in the schedule below (the 4th field, 12 = December).
import { runGiveaway } from "../lib/giveaway.mjs";
import { onSchedule, env, log } from "../lib/deps.mjs";

export default onSchedule(async (req, context) => {
  const origin = env("SITE_URL") || context?.site?.url || env("URL");
  try {
    const result = await runGiveaway({ origin });
    return new Response(JSON.stringify(result), { headers: { "content-type": "application/json" } });
  } catch (err) {
    log("Gewinnspiel-Auslosung fehlgeschlagen", err?.stack || err);
    return new Response("error", { status: 500 });
  }
});

export const config = { schedule: "*/5 * * 12 *" };
