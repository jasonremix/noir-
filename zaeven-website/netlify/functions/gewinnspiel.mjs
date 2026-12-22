// /api/gewinnspiel   POST JSON { action: "enter" | "confirm", … }  (Heiligabend-Gewinnspiel, see netlify/lib/giveaway.mjs)
import { enter, confirmEntry } from "../lib/giveaway.mjs";
import { onSite } from "../lib/deps.mjs";
import { json, fail, originOf } from "../lib/http.mjs";

export default onSite(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    switch (body.action) {
      case "enter":
        return json(await enter({ name: body.name, email: body.email, city: body.city, accept: body.accept === true, honeypot: body.website, origin: originOf(req) }));
      case "confirm":
        return json(await confirmEntry({ token: body.token }));
      default:
        return json({ error: "action", message: "Unbekannte Aktion." }, 400);
    }
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/gewinnspiel" };
