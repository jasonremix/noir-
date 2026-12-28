// Everything the shop needs from the outside world, in one place.
// On Netlify these are the real services; tests and the local dev server swap them with setDeps().
import { AsyncLocalStorage } from "node:async_hooks";
import Stripe from "stripe";
import { getStore } from "@netlify/blobs";

let overrides = {};
let stripeClient = null;

export function setDeps(next) {
  overrides = { ...overrides, ...next };
  if (next.stripe) stripeClient = null;
}

export function env(name) {
  if (overrides.env && name in overrides.env) return overrides.env[name] ?? "";
  return process.env[name] ?? "";
}

export class ShopError extends Error {
  constructor(code, message, status = 400, extra = {}) {
    super(message);
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

// ------------------------------------------------------------------ live site or preview
// A Stripe test key (sk_test_/rk_test_, for the deploy previews) gets its own storage:
// test purchases then never take real seats, and test tickets are not valid at the real door.
// But a preview can be published as the live site, as happened on 19 December 2026, and then real people use it.
// So on the live address the real storage counts whatever the key says, and the checkout stays closed (see stripe()).
const REAL = "zaeven-tickets";
const TEST = "zaeven-tickets-test";
const live = new AsyncLocalStorage(); // true while a request to the live address is being answered
const testKey = () => /^(sk|rk)_test_/.test(env("STRIPE_SECRET_KEY"));
const isPreview = (host) => /--[^.]+\.netlify\.app$/.test(host) || host === "localhost" || host === "127.0.0.1";

// Every function with an address of its own is wrapped in onSite() …
export const onSite = (fn) => (req, context) => live.run(!isPreview(new URL(req.url).hostname), () => fn(req, context));
// … and the scheduled ones in onSchedule(): Netlify only starts them for the published site, or by hand for a preview.
export const onSchedule = (fn) => (req, context) => live.run(context?.deploy?.published !== false, () => fn(req, context));

export const storeName = () => (testKey() && !live.getStore() ? TEST : REAL);
const open = (name) => overrides.stores?.[name] ?? overrides.store ?? getStore({ name, consistency: "strong" });
export const store = () => open(storeName());

// The test storage, seen from the live site (carry-over.mjs). null where there is only one storage.
export const testStore = () => (storeName() === TEST || (overrides.store && !overrides.stores) ? null : open(TEST));

export function stripe() {
  if (testKey() && live.getStore()) {
    log("Die Live-Seite läuft mit einem Stripe-Test-Schlüssel (veröffentlichte Vorschau). Die Kasse bleibt zu, bis wieder ein Live-Build veröffentlicht ist.");
    throw new ShopError("config", "Die Kasse ist gerade nicht erreichbar. Bitte versuch es später noch einmal.", 503);
  }
  if (overrides.stripe) return overrides.stripe;
  if (!stripeClient) {
    const key = env("STRIPE_SECRET_KEY");
    if (!key) throw new ShopError("config", "Die Kasse ist noch nicht eingerichtet. Bitte versuch es später noch einmal.", 503);
    stripeClient = new Stripe(key, { maxNetworkRetries: 2, timeout: 20000 });
  }
  return stripeClient;
}

export const now = () => (overrides.now ? overrides.now() : Date.now());
export const pause = (ms) => (overrides.pause ? overrides.pause(ms) : new Promise((r) => setTimeout(r, ms)));
export const http = (...args) => (overrides.fetch ?? fetch)(...args);
export const log = (...args) => (overrides.log ?? console.log)(...args);
