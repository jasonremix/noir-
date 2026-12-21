// Stand-ins for Netlify Blobs and Stripe, used by the tests and the local dev server.
// They copy the behaviour the shop relies on (ETags, conditional writes, Checkout Sessions).
import crypto from "node:crypto";
import Stripe from "stripe";

export function memoryStore() {
  const data = new Map(); // key -> { value: string, etag }
  const etag = () => crypto.randomBytes(6).toString("hex");
  const parse = (v, type) => (type === "json" ? JSON.parse(v) : v);
  return {
    _data: data,
    async get(key, opts = {}) {
      const e = data.get(key);
      return e ? parse(e.value, opts.type) : null;
    },
    async getWithMetadata(key, opts = {}) {
      const e = data.get(key);
      return e ? { data: parse(e.value, opts.type), etag: e.etag, metadata: {} } : null;
    },
    async set(key, value, opts = {}) {
      // yield like a network call, so concurrent callers really interleave
      await new Promise((r) => setImmediate(r));
      const cur = data.get(key);
      if (opts.onlyIfNew && cur) return { modified: false };
      if (opts.onlyIfMatch && (!cur || cur.etag !== opts.onlyIfMatch)) return { modified: false };
      const e = { value: String(value), etag: etag() };
      data.set(key, e);
      return { modified: true, etag: e.etag };
    },
    async setJSON(key, value, opts) {
      return this.set(key, JSON.stringify(value), opts);
    },
    async delete(key) {
      data.delete(key);
    },
    async list({ prefix = "" } = {}) {
      return { blobs: [...data].filter(([k]) => k.startsWith(prefix)).map(([key, e]) => ({ key, etag: e.etag })), directories: [] };
    },
  };
}

// A tiny Stripe: Checkout Sessions that can be "paid" by the test, plus the real webhook signer.
export function fakeStripe({ baseUrl = "http://localhost" } = {}) {
  const sessions = new Map();
  const real = new Stripe("sk_test_fake_key_for_signatures_only");
  const api = {
    sessions,
    calls: [],
    webhooks: real.webhooks,
    checkout: {
      sessions: {
        async create(params, opts) {
          api.calls.push({ params, opts });
          const id = "cs_test_" + crypto.randomBytes(12).toString("hex");
          const amount = params.line_items.reduce((n, l) => n + l.quantity * l.price_data.unit_amount, 0);
          const s = {
            id,
            object: "checkout.session",
            created: Math.floor(Date.now() / 1000),
            url: `${baseUrl}/__dev/checkout?id=${id}`,
            status: "open",
            payment_status: "unpaid",
            amount_total: amount,
            currency: params.line_items[0].price_data.currency,
            metadata: params.metadata,
            line_items: params.line_items,
            success_url: params.success_url,
            cancel_url: params.cancel_url,
            custom_fields: [],
            customer_details: null,
            payment_intent: null,
            livemode: false,
          };
          sessions.set(id, s);
          return s;
        },
        async retrieve(id) {
          const s = sessions.get(id);
          if (!s) {
            const err = new Error("No such checkout.session");
            err.type = "StripeInvalidRequestError";
            throw err;
          }
          return structuredClone(s);
        },
      },
    },
    // test helpers
    pay(id, { name = "Testkäufer", email = "fan@example.com" } = {}) {
      const s = sessions.get(id);
      s.status = "complete";
      s.payment_status = "paid";
      s.customer_details = { email, name };
      s.custom_fields = [{ key: "ticketname", type: "text", text: { value: name } }];
      s.payment_intent = "pi_test_" + id.slice(-10);
      return structuredClone(s);
    },
    // checkout done with a delayed method (SEPA-Lastschrift): complete, but not paid yet
    processing(id, { name = "Testkäufer", email = "fan@example.com" } = {}) {
      const s = sessions.get(id);
      s.status = "complete";
      s.payment_status = "unpaid";
      s.customer_details = { email, name };
      s.custom_fields = [{ key: "ticketname", type: "text", text: { value: name } }];
      s.payment_intent = "pi_test_" + id.slice(-10);
      return structuredClone(s);
    },
    expire(id) {
      const s = sessions.get(id);
      s.status = "expired";
      return structuredClone(s);
    },
    signedEvent(type, object, secret) {
      const payload = JSON.stringify({ id: "evt_" + crypto.randomBytes(6).toString("hex"), type, data: { object } });
      const header = real.webhooks.generateTestHeaderString({ payload, secret });
      return { payload, header };
    },
  };
  return api;
}
