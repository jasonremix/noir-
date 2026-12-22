// "Widerruf bestätigen" on widerruf.html posts here (§ 356a BGB, see netlify/lib/withdrawal.mjs).
import { withdraw } from "../lib/withdrawal.mjs";
import { onSite } from "../lib/deps.mjs";
import { json, fail } from "../lib/http.mjs";

export default onSite(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const body = (await req.json().catch(() => null)) ?? {};
    return json(await withdraw({ id: body.id, name: body.name, email: body.email, contract: body.vertrag, honeypot: body.website }));
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/widerruf" };
