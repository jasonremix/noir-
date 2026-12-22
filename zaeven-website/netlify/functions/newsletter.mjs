// /api/newsletter            POST JSON { action: "subscribe" | "confirm" | "unsubscribe", … }
// /api/newsletter/abmelden   POST: one-click unsubscribe from the mail program (List-Unsubscribe-Post)
//                            GET:  forwards to the unsubscribe page with its button
import { subscribe, confirm, unsubscribe } from "../lib/newsletter.mjs";
import { onSite } from "../lib/deps.mjs";
import { json, fail, originOf } from "../lib/http.mjs";

export default onSite(async (req) => {
  const url = new URL(req.url);
  try {
    if (url.pathname === "/api/newsletter/abmelden") {
      const token = url.searchParams.get("t") || "";
      if (req.method === "GET") {
        return new Response(null, { status: 303, headers: { location: `/newsletter.html?abmelden=${encodeURIComponent(token)}`, "cache-control": "no-store" } });
      }
      if (req.method !== "POST") return json({ error: "method" }, 405);
      await unsubscribe({ token });
      return new Response("Du bist vom Newsletter abgemeldet.", { status: 200, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    }

    if (req.method !== "POST") return json({ error: "method" }, 405);
    const body = await req.json().catch(() => ({}));
    const origin = originOf(req);
    switch (body.action) {
      case "subscribe":
        return json(await subscribe({ email: body.email, city: body.city, consent: body.consent === true, honeypot: body.website, origin }));
      case "confirm":
        return json(await confirm({ token: body.token, origin }));
      case "unsubscribe":
        return json(await unsubscribe({ token: body.token }));
      default:
        return json({ error: "action", message: "Unbekannte Aktion." }, 400);
    }
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: ["/api/newsletter", "/api/newsletter/abmelden"] };
