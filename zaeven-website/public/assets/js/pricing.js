// Prices with the price campaign (TOUR.sale) and a voucher (Gutschein). The cart in the browser and the
// server use this same code, so the total in the cart is exactly what Stripe charges.
// A voucher's percent comes off the campaign price. The exception is the special (TOUR.special): its percent
// comes off the normal price and replaces the campaign.
//
// A voucher rule (from the server, see netlify/lib/vouchers.mjs):
//   { code, percent, free, minQty, categories, base }
//   percent     discount on every ticket it applies to, 0–90
//   base        "regular" = percent off the normal price (the special); not set = off the campaign price
//   free        extra tickets for free: the cheapest ticket type in the cart, for the same concert
//   minQty      the voucher needs at least this many paid tickets it applies to
//   categories  ticket types it applies to (null = all)
import { TOUR, categoryById, priceAt, discounted } from "./tour-data.js";

const appliesTo = (rule, categoryId) => !rule.categories || rule.categories.includes(categoryId);

// Codes are compared in capital letters without spaces, so "new year 2027" and "NEWYEAR2027" are the same code.
export const normalizeCode = (code) => String(code ?? "").trim().toUpperCase().replace(/\s+/g, "");

// TOUR.special as a voucher rule
export const specialRule = (s = TOUR.special) => ({ code: s.code, percent: s.percent, base: "regular", free: 0, minQty: 1, categories: null });

// What one ticket of this type costs with the special's code, in cents.
export const specialPrice = (cat, s = TOUR.special) => discounted(cat.price, s.percent);

// items: [{ showId, categoryId, qty }] → lines with the price per ticket, the free tickets and the totals.
// Per line: regular = normal price, price = price at time t (campaign), unit = what is charged (with voucher).
// If the cart does not meet the voucher's conditions, `problem` says why and the voucher discounts nothing.
export function priceCart(items, rule = null, t = Date.now()) {
  const plain = items.map((i) => {
    const cat = categoryById(i.categoryId);
    const price = priceAt(cat, t);
    return { ...i, regular: cat.price, price, unit: price };
  });
  const sum = (lines) => lines.reduce((n, l) => n + l.unit * l.qty, 0);
  const subtotal = sum(plain);
  const none = (problem = "") => ({ lines: plain, free: null, subtotal, discount: 0, total: subtotal, problem });
  if (!rule) return none();

  const eligible = plain.filter((l) => appliesTo(rule, l.categoryId));
  const eligibleQty = eligible.reduce((n, l) => n + l.qty, 0);
  if (!eligible.length) {
    const names = (rule.categories || []).map((id) => categoryById(id)?.name).filter(Boolean).join(" und ");
    return none(`Der Gutschein ${rule.code} gilt nur für ${names || "andere Tickets"}.`);
  }
  if (eligibleQty < rule.minQty) return none(`Der Gutschein ${rule.code} gilt ab ${rule.minQty} Tickets.`);

  const offRegular = rule.base === "regular";
  const lines = plain.map((l) => {
    if (!appliesTo(rule, l.categoryId)) return l;
    return { ...l, unit: offRegular ? Math.min(l.price, discounted(l.regular, rule.percent)) : discounted(l.price, rule.percent) };
  });
  if (offRegular && lines.every((l) => l.unit === l.price)) return none(`Die Tickets sind gerade schon günstiger als mit dem Code ${rule.code}.`);
  let free = null;
  if (rule.free > 0) {
    const cheapest = eligible.reduce((a, b) => (b.price < a.price ? b : a));
    free = { showId: cheapest.showId, categoryId: cheapest.categoryId, qty: rule.free };
  }
  const total = sum(lines);
  // the special is counted from the normal price: "70 %" is the difference between subtotal and total
  const before = offRegular ? lines.reduce((n, l) => n + (l.unit < l.price ? l.regular : l.price) * l.qty, 0) : subtotal;
  return { lines, free, subtotal: before, discount: before - total, total, problem: "" };
}

// "50 % Rabatt + 1 Freiticket", "70 % Rabatt auf den normalen Preis"
export function describeVoucher(rule) {
  const parts = [];
  if (rule.percent > 0) parts.push(`${rule.percent} % Rabatt${rule.base === "regular" ? " auf den normalen Preis" : ""}`);
  if (rule.free > 0) parts.push(`${rule.free} ${rule.free === 1 ? "Freiticket" : "Freitickets"}`);
  let s = parts.join(" + ");
  if (rule.categories) s += ` auf ${rule.categories.map((id) => categoryById(id)?.name).filter(Boolean).join(" und ")}`;
  if (rule.minQty > 1) s += ` ab ${rule.minQty} Tickets`;
  return s;
}

export const MIN_TOTAL = 50; // Stripe charges at least 0,50 € (in cents)
