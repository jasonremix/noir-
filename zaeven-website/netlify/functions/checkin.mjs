// Door check-in for /einlass.html. Protected by CHECKIN_PIN (Netlify environment variable).
import { checkPin, checkIn, stats } from "../lib/shop.mjs";
import { onSite } from "../lib/deps.mjs";
import { json, fail } from "../lib/http.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default onSite(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    if (!checkPin(body.pin)) {
      await wait(600);
      return json({ error: "pin", message: "Falsche PIN." }, 401);
    }
    if (body.action === "login") return json({ ok: true });
    if (body.action === "stats") return json({ rows: await stats() });
    return json(await checkIn({ code: body.code, showId: body.showId }));
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/checkin" };
