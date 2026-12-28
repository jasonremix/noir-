// /api/gewinnspiel   POST JSON { action: "enter", giveaway, … } | { action: "confirm", token }   (see netlify/lib/giveaway.mjs)
// giveaway: "geburtstag" or "heiligabend", the same names as in netlify/lib/giveaways.mjs. Without it: Christmas Eve, as
// the page sent it back then. A confirmation link knows its giveaway by its first letter.
import { GIVEAWAYS } from "../lib/giveaways.mjs";
import { onSite } from "../lib/deps.mjs";
import { json, fail, originOf } from "../lib/http.mjs";

export default onSite(async (req, context) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const { action, giveaway = "heiligabend", website, ...body } = (await req.json().catch(() => null)) ?? {};
    const unknown = () => json({ error: "action", message: "Unbekannte Aktion." }, 400);
    if (action === "enter") {
      if (!Object.hasOwn(GIVEAWAYS, giveaway)) return unknown();
      return json(await GIVEAWAYS[giveaway].enter({ ...body, honeypot: website, origin: originOf(req), ip: context?.ip }));
    }
    if (action === "confirm") {
      const letter = String(body.token ?? "")[0];
      return json(await (Object.values(GIVEAWAYS).find((g) => g.letter === letter) ?? GIVEAWAYS.geburtstag).confirm({ token: body.token }));
    }
    return unknown();
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/gewinnspiel" };
