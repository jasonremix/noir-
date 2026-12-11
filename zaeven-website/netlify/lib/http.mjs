import { ShopError, log } from "./deps.mjs";

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export function fail(err) {
  if (err instanceof ShopError) return json({ error: err.code, message: err.message, ...err.extra }, err.status);
  log("unexpected error", err?.stack || err);
  return json({ error: "server", message: "Da ist etwas schiefgelaufen. Bitte versuch es gleich noch einmal." }, 500);
}

// The origin the buyer used, for Stripe's success/cancel links. Falls back to the site URL on Netlify.
export function originOf(req) {
  const u = new URL(req.url);
  return `${u.protocol}//${u.host}`;
}
