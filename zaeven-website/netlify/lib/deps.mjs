// Everything the shop needs from the outside world, in one place.
// On Netlify these are the real services; tests and the local dev server swap them with setDeps().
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

// A Stripe test key (sk_test_/rk_test_, e.g. on a deploy preview) gets its own storage:
// test purchases then never take real seats, and test tickets are not valid at the real door.
export function storeName() {
  return /^(sk|rk)_test_/.test(env("STRIPE_SECRET_KEY")) ? "zaeven-tickets-test" : "zaeven-tickets";
}

export function store() {
  return overrides.store ?? getStore({ name: storeName(), consistency: "strong" });
}

export function stripe() {
  if (overrides.stripe) return overrides.stripe;
  if (!stripeClient) {
    const key = env("STRIPE_SECRET_KEY");
    if (!key) throw new ShopError("config", "Die Kasse ist noch nicht eingerichtet. Bitte versuch es später noch einmal.", 503);
    stripeClient = new Stripe(key, { maxNetworkRetries: 2, timeout: 20000 });
  }
  return stripeClient;
}

export const now = () => (overrides.now ? overrides.now() : Date.now());
export const http = (...args) => (overrides.fetch ?? fetch)(...args);
export const log = (...args) => (overrides.log ?? console.log)(...args);
