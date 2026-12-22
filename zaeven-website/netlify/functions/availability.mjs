import { availability } from "../lib/shop.mjs";
import { onSite } from "../lib/deps.mjs";
import { json, fail } from "../lib/http.mjs";

export default onSite(async (req) => {
  if (req.method !== "GET") return json({ error: "method" }, 405);
  try {
    // a few seconds of CDN cache keep the rush at presale start off the database
    return json(await availability(), 200, {
      "cache-control": "public, max-age=0, must-revalidate",
      "netlify-cdn-cache-control": "public, s-maxage=5, stale-while-revalidate=10",
    });
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/availability" };
