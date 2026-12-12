import { createCheckout } from "../lib/shop.mjs";
import { json, fail, originOf } from "../lib/http.mjs";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const { url } = await createCheckout({ items: body.items, voucher: body.voucher, origin: originOf(req) });
    return json({ url });
  } catch (err) {
    return fail(err);
  }
};

export const config = { path: "/api/checkout" };
