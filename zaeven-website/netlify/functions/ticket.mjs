import { ticketView, isTicketCode } from "../lib/shop.mjs";
import { onSite } from "../lib/deps.mjs";
import { json, fail } from "../lib/http.mjs";

export default onSite(async (req) => {
  const code = (new URL(req.url).searchParams.get("code") || "").trim().toUpperCase();
  if (!isTicketCode(code)) return json({ error: "invalid", message: "Diesen Ticketcode gibt es nicht." }, 404);
  try {
    const t = await ticketView(code);
    return t ? json(t) : json({ error: "invalid", message: "Diesen Ticketcode gibt es nicht." }, 404);
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/ticket" };
