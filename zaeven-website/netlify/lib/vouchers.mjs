// Voucher codes (Gutscheine). They live in the Netlify environment variable VOUCHERS, never in this
// public repository, so nobody can read them on GitHub. Example (one line in Netlify):
//
//   {"ZAEVEN27":{"percent":50,"free":1,"from":"12.12.2026 03:00","until":"07.07.2027"}}
//
// Per code:
//   percent     discount in percent on each ticket, 0–90 (default 0)
//   free        extra tickets for free, 0–5 (default 0): the cheapest ticket type in the cart, same concert
//   from        valid from (German time; "TT.MM.JJJJ", "TT.MM.JJJJ HH:MM" or "JJJJ-MM-TT HH:MM"); optional
//   until       valid until; a date without a time means the end of that day; optional
//   max         how many orders may use it in total; optional (default: no limit)
//   categories  only these ticket types, e.g. ["stehplatz"]; optional (default: all)
//   minQty      only from this many paid tickets; optional (default 1)
//
// The one public code is the special in tour-data.js (TOUR.special). The website announces it, so it is not a
// secret, and it needs no entry in VOUCHERS.
import { TOUR, categoryById, specialPhase } from "../../public/assets/js/tour-data.js";
import { specialRule, normalizeCode } from "../../public/assets/js/pricing.js";
import { ShopError, env, log } from "./deps.mjs";

const ZONE = "Europe/Berlin";
const zoneParts = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONE, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
});
function zoneOffset(ms) {
  const p = Object.fromEntries(zoneParts.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}

// "07.07.2027", "12.12.2026 03:00", "2027-07-07 23:59" (German time) or a full ISO time with offset → ms
export function berlinTime(value, { endOfDay = false } = {}) {
  const s = String(value ?? "").trim();
  if (!s) return null;
  if (/T.*(Z|[+-]\d\d:?\d\d)$/i.test(s)) return Date.parse(s);
  const m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ ,T]+(\d{1,2}):(\d{2}))?$/) || s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/);
  if (!m) return NaN;
  const [y, mo, d] = s.includes(".") ? [+m[3], +m[2], +m[1]] : [+m[1], +m[2], +m[3]];
  const [h, mi, sec] = m[4] !== undefined ? [+m[4], +m[5], 0] : endOfDay ? [23, 59, 59] : [0, 0, 0];
  const local = Date.UTC(y, mo - 1, d, h, mi, sec);
  let t = local - zoneOffset(local);
  t = local - zoneOffset(t);
  return t;
}

const intIn = (v, lo, hi, dflt) => {
  if (v === undefined || v === null || v === "") return dflt;
  const n = Number(v);
  return Number.isInteger(n) && n >= lo && n <= hi ? n : NaN;
};

function normalizeRule(code, r) {
  if (!r || typeof r !== "object") return null;
  const rule = {
    code,
    percent: intIn(r.percent, 0, 90, 0),
    free: intIn(r.free, 0, 5, 0),
    minQty: intIn(r.minQty, 1, 100, 1),
    max: intIn(r.max, 1, 1_000_000, null),
    from: berlinTime(r.from),
    until: berlinTime(r.until, { endOfDay: true }),
    categories: Array.isArray(r.categories) && r.categories.length ? r.categories.map(String) : null,
  };
  const bad = [rule.percent, rule.free, rule.minQty, rule.max, rule.from, rule.until].some((v) => Number.isNaN(v))
    || (rule.percent === 0 && rule.free === 0)
    || (rule.categories && !rule.categories.every((id) => categoryById(id)));
  return bad ? null : rule;
}

// All usable codes: the ones from VOUCHERS and the special. A broken entry is left out (and logged), so one typo
// does not break the others. The special counts more than an entry with the same code: the website promises it.
export function vouchers() {
  const out = envVouchers();
  const s = TOUR.special;
  if (specialPhase(0) !== null) out.set(normalizeCode(s.code), { ...specialRule(), max: null, from: Date.parse(s.start), until: Date.parse(s.until) });
  return out;
}

function envVouchers() {
  const out = new Map();
  const raw = env("VOUCHERS");
  if (!raw) return out;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    log("VOUCHERS ist kein gültiges JSON – die Codes aus Netlify gelten gerade nicht.");
    return out;
  }
  for (const [key, r] of Object.entries(data && typeof data === "object" ? data : {})) {
    const code = normalizeCode(key);
    const rule = code && normalizeRule(code, r);
    if (rule) out.set(code, rule);
    else log(`Gutschein ${key} in VOUCHERS ist fehlerhaft und wird nicht angenommen.`);
  }
  return out;
}

const when = (ms) => new Intl.DateTimeFormat("de-DE", { dateStyle: "long", timeStyle: "short", timeZone: ZONE }).format(new Date(ms));

// The rule for a code at time t, or a ShopError the buyer can read.
export function findVoucher(input, t) {
  const code = normalizeCode(input);
  const rule = code ? vouchers().get(code) : null;
  if (!rule) throw new ShopError("voucher_invalid", "Diesen Gutscheincode gibt es nicht. Bitte prüf die Schreibweise.", 404);
  if (rule.from !== null && t < rule.from) throw new ShopError("voucher_not_yet", `Der Gutschein ${rule.code} gilt erst ab ${when(rule.from)} Uhr.`, 409);
  if (rule.until !== null && t > rule.until) throw new ShopError("voucher_expired", `Der Gutschein ${rule.code} ist leider abgelaufen.`, 409);
  return rule;
}

// What the browser may know about a code (no usage limit, no other codes).
export const publicRule = (rule) => ({
  code: rule.code,
  percent: rule.percent,
  free: rule.free,
  minQty: rule.minQty,
  categories: rule.categories,
  until: rule.until === null ? null : new Date(rule.until).toISOString(),
  ...(rule.base ? { base: rule.base } : {}),
});
