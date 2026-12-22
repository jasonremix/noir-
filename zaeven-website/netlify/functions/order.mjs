import { orderView, isSessionId } from "../lib/shop.mjs";
import { onSite } from "../lib/deps.mjs";
import { json, fail, originOf } from "../lib/http.mjs";

export default onSite(async (req) => {
  const id = new URL(req.url).searchParams.get("session_id") || "";
  if (!isSessionId(id)) return json({ error: "invalid", message: "Unbekannte Bestellung." }, 400);
  try {
    return json(await orderView(id, { origin: originOf(req) }));
  } catch (err) {
    if (err?.type === "StripeInvalidRequestError") return json({ error: "invalid", message: "Unbekannte Bestellung." }, 404);
    return fail(err);
  }
});

export const config = { path: "/api/order" };
