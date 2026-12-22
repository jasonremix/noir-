// Music Production: the booking form on music-production.html posts here and gets the Stripe Checkout link back.
import { createProductionCheckout } from "../lib/production.mjs";
import { onSite } from "../lib/deps.mjs";
import { json, fail, originOf } from "../lib/http.mjs";

export default onSite(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const { url } = await createProductionCheckout({ body, origin: originOf(req) });
    return json({ url });
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/produktion-checkout" };
