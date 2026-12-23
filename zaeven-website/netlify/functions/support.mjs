// The form "Ans Team schreiben" in the support chat posts here (see netlify/lib/support.mjs).
import { writeToTeam } from "../lib/support.mjs";
import { onSite } from "../lib/deps.mjs";
import { json, fail } from "../lib/http.mjs";

export default onSite(async (req, context) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const body = (await req.json().catch(() => null)) ?? {};
    return json(await writeToTeam({ id: body.id, message: body.message, email: body.email, topic: body.topic, page: body.page, honeypot: body.website, ip: context?.ip }));
  } catch (err) {
    return fail(err);
  }
});

export const config = { path: "/api/support" };
