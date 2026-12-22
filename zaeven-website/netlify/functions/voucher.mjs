import { findVoucher, publicRule } from "../lib/vouchers.mjs";
import { onSite, now } from "../lib/deps.mjs";
import { json, fail } from "../lib/http.mjs";

// Checks a voucher code for the cart. The checkout checks it again; this is only for showing the price.
export default onSite(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    return json({ voucher: publicRule(findVoucher(body.code, now())) });
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/voucher" };
