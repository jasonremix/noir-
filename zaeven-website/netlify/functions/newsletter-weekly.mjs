// Runs every hour on Netlify (only on the published site, not in previews).
// From Friday 17:00 (see SCHEDULE in netlify/lib/newsletter-content.mjs) it sends this week's issue
// to all confirmed subscribers, in batches, and carries on next hour if one call was not enough.
// It also deletes the counters against abuse of earlier days (netlify/lib/limit.mjs).
import { weeklyRun } from "../lib/newsletter.mjs";
import { forgetCounts } from "../lib/limit.mjs";
import { onSchedule, env, log } from "../lib/deps.mjs";

export default onSchedule(async (req, context) => {
  await forgetCounts().catch((err) => log("Alte Zähler nicht gelöscht", err?.message));
  const origin = env("SITE_URL") || context?.site?.url || env("URL");
  try {
    const result = await weeklyRun({ origin });
    return new Response(JSON.stringify(result), { headers: { "content-type": "application/json" } });
  } catch (err) {
    log("Newsletter-Wochenversand fehlgeschlagen", err?.stack || err);
    return new Response("error", { status: 500 });
  }
});

export const config = { schedule: "@hourly" };
