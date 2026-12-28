// Local preview of the whole site including the ticket shop, without Stripe or Netlify accounts.
//
//   npm run dev                               -> http://localhost:8888 (shop opens on the real presale date)
//   PRESALE_START=2026-01-01T00:00:00+01:00 DEV_CAPACITY=300 npm run dev
//                                             -> shop open, 300 tickets per city and ticket type
//   DEV_NOW=2026-12-31T12:00:00+01:00 npm run dev
//                                             -> the server's clock starts there: prices, the Silvester special and
//                                                everything else behave as if it were that moment
//
// Payments go to a fake "test checkout" page; tickets, e-mails (saved to out/dev-mail/) and the door
// check-in (PIN 123456) work like on Netlify, with data kept in memory until the server stops.
// Newsletter: sign up on the start page, open the confirmation mail from out/dev-mail/, and trigger
// the Friday send at /__dev/newsletter-versand.
// Gewinnspiel: sign up at /gewinnspiel.html, confirm via the mail in out/dev-mail/, then draw at once with
// /__dev/gewinnspiel-auslosung. Admin page: /gewinnspiel-admin.html (PIN 12345678).
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { TOUR } from "../public/assets/js/tour-data.js";
import { setDeps } from "../netlify/lib/deps.mjs";
import { memoryStore, fakeStripe } from "./fakes.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const MAILDIR = path.join(ROOT, "out", "dev-mail");
const PORT = Number(process.env.PORT || 8888);
const BASE = `http://localhost:${PORT}`;

if (process.env.DEV_CAPACITY) {
  const n = Number(process.env.DEV_CAPACITY);
  for (const s of TOUR.shows) for (const c of TOUR.categories) s.capacity[c.id] = n;
}

const stripe = fakeStripe({ baseUrl: BASE });
let mailCount = 0;
const env = {
  TICKET_SECRET: "dev-secret",
  STRIPE_WEBHOOK_SECRET: "whsec_dev",
  CHECKIN_PIN: process.env.CHECKIN_PIN || "123456",
  RESEND_API_KEY: "re_dev",
  MAIL_FROM: "ZAEVEN Tickets <tickets@zaeven.test>",
  URL: BASE,
  PRESALE_START: process.env.PRESALE_START || "",
  SHOP_PAUSED: process.env.SHOP_PAUSED || "",
  VOUCHERS: process.env.VOUCHERS || "",
  GIVEAWAY_PIN: process.env.GIVEAWAY_PIN || "12345678",
};
const shift = process.env.DEV_NOW ? Date.parse(process.env.DEV_NOW) - Date.now() : 0;
setDeps({
  now: () => Date.now() + shift,
  store: memoryStore(),
  stripe,
  env,
  fetch: async (url, init) => {
    const body = JSON.parse(init.body);
    await fs.mkdir(MAILDIR, { recursive: true });
    for (const mail of Array.isArray(body) ? body : [body]) {
      const file = path.join(MAILDIR, `${Date.now()}-${++mailCount}.html`);
      const att = mail.attachments?.length ? ` | anhänge: ${mail.attachments.map((a) => a.filename).join(", ")}` : "";
      await fs.writeFile(file, `<!-- an: ${mail.to} | betreff: ${mail.subject}${att} -->\n${mail.html}`);
      console.log(`  ✉  Mail an ${mail.to} („${mail.subject}“) gespeichert: ${path.relative(ROOT, file)}`);
    }
    return new Response("{}", { status: 200 });
  },
});

// all functions with a path of their own, like on Netlify
const fns = {};
const FUNCTIONS = path.join(ROOT, "netlify", "functions");
for (const name of (await fs.readdir(FUNCTIONS)).filter((f) => f.endsWith(".mjs"))) {
  const mod = await import(pathToFileURL(path.join(FUNCTIONS, name)));
  for (const route of [mod.config?.path ?? []].flat()) fns[route] = mod.default;
}
const { weeklyRun } = await import("../netlify/lib/newsletter.mjs");
const { GIVEAWAYS } = await import("../netlify/lib/giveaways.mjs");

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp",
  ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".ico": "image/x-icon", ".mp4": "video/mp4", ".mp3": "audio/mpeg",
};

// the short links from netlify.toml
const toml = await fs.readFile(path.join(ROOT, "netlify.toml"), "utf8");
const SHORT = Object.fromEntries([...toml.matchAll(/\[\[redirects\]\]\s+from = "([^"]+)"\s+to = "([^"]+)"/g)].map((m) => [m[1], m[2]]));

const readBody = (req) => new Promise((resolve) => { const c = []; req.on("data", (d) => c.push(d)); req.on("end", () => resolve(Buffer.concat(c))); });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

async function toFetchRequest(req, body) {
  return new Request(BASE + req.url, { method: req.method, headers: req.headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : body });
}

async function send(res, response) {
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

function fakeCheckoutPage(s) {
  const total = (s.amount_total / 100).toFixed(2).replace(".", ",");
  return `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test-Kasse</title>
<body style="font-family:system-ui;background:#f6f9fc;margin:0;padding:32px">
<div style="max-width:440px;margin:auto;background:#fff;border-radius:8px;padding:24px;box-shadow:0 2px 12px rgba(0,0,0,.1)">
<p style="background:#fff4d6;padding:8px 12px;border-radius:4px;font-size:14px">Lokale Test-Kasse. Auf Netlify steht hier die echte Stripe-Kasse.</p>
<ul>${s.line_items.map((l) => `<li>${l.quantity} × ${esc(l.price_data.product_data.name)}</li>`).join("")}</ul>
<p><strong>Gesamt: ${total} €</strong></p>
<form method="post" action="/__dev/pay">
<input type="hidden" name="id" value="${s.id}">
<p><label>Name auf dem Ticket<br><input name="name" value="Mia Muster" required style="width:100%;padding:8px"></label></p>
<p><label>E-Mail<br><input name="email" type="email" value="mia@example.com" required style="width:100%;padding:8px"></label></p>
<p><button style="width:100%;padding:12px;background:#635bff;color:#fff;border:0;border-radius:4px;font-size:16px">${total} € bezahlen (Test)</button></p>
</form><p><a href="${esc(s.cancel_url)}">Zurück</a></p></div></body></html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, BASE);
    const body = await readBody(req);

    if (fns[url.pathname]) return send(res, await fns[url.pathname](await toFetchRequest(req, body)));

    if (url.pathname === "/__dev/checkout") {
      const s = stripe.sessions.get(url.searchParams.get("id"));
      if (!s) { res.writeHead(404); return res.end("unbekannte Session"); }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(fakeCheckoutPage(s));
    }
    if (url.pathname === "/__dev/pay" && req.method === "POST") {
      const f = new URLSearchParams(body.toString());
      const paid = stripe.pay(f.get("id"), { name: f.get("name"), email: f.get("email") });
      const ev = stripe.signedEvent("checkout.session.completed", paid, env.STRIPE_WEBHOOK_SECRET);
      const wh = await fns["/api/stripe-webhook"](new Request(BASE + "/api/stripe-webhook", { method: "POST", headers: { "stripe-signature": ev.header }, body: ev.payload }));
      console.log(`  💳 Test-Zahlung ${paid.id.slice(-8)} → Webhook ${wh.status}`);
      res.writeHead(303, { location: paid.success_url.replace("{CHECKOUT_SESSION_ID}", paid.id) });
      return res.end();
    }
    if (url.pathname === "/__dev/newsletter-versand") {
      // Freitagsversand sofort auslösen: jede bestätigte Adresse bekommt ihre nächste Ausgabe.
      const result = await weeklyRun({ origin: BASE, force: true });
      console.log(`  📰 Newsletter-Testversand: ${result.sent} Mail(s)`);
      res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify(result, null, 2));
    }
    if (url.pathname === "/__dev/gewinnspiel-auslosung") {
      // Auslosung sofort, ohne auf den Termin zu warten, und alle Gewinner anschreiben. ?was=heiligabend: das vom 24.12.
      const { run } = GIVEAWAYS[url.searchParams.get("was")] ?? GIVEAWAYS.geburtstag;
      let result;
      do result = await run({ origin: BASE, force: true }); while (result.status === "partial");
      console.log(`  🎁 Gewinnspiel-Testauslosung: ${result.sent} Gewinn(e) verschickt`);
      res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify(result, null, 2));
    }
    if (SHORT[url.pathname]) {
      res.writeHead(302, { location: SHORT[url.pathname] });
      return res.end();
    }
    if (url.pathname === "/" && req.method === "POST") {
      // Netlify Forms stand-in
      console.log("  📝 Formular:", Object.fromEntries(new URLSearchParams(body.toString())));
      res.writeHead(200, { "content-type": "text/plain" });
      return res.end("ok");
    }

    let file = path.join(PUBLIC, decodeURIComponent(url.pathname));
    if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
    if (url.pathname.endsWith("/")) file = path.join(file, "index.html");
    try {
      const data = await fs.readFile(file);
      const head = { "content-type": MIME[path.extname(file)] || "application/octet-stream", "cache-control": "public, max-age=0, must-revalidate", "accept-ranges": "bytes" }; // as on Netlify, so the back button behaves the same
      const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ""); // Safari asks for songs and videos piece by piece
      if (part && Number(part[1]) < data.length) {
        const [from, to] = [Number(part[1]), Math.min(Number(part[2] || data.length - 1), data.length - 1)];
        res.writeHead(206, { ...head, "content-range": `bytes ${from}-${to}/${data.length}`, "content-length": to - from + 1 });
        return res.end(data.subarray(from, to + 1));
      }
      res.writeHead(200, { ...head, "content-length": data.length });
      return res.end(data);
    } catch {
      res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
      return res.end(await fs.readFile(path.join(PUBLIC, "404.html")));
    }
  } catch (err) {
    console.error(err);
    res.writeHead(500);
    res.end("Fehler: " + err.message);
  }
});

server.listen(PORT, () => {
  console.log(`ZAEVEN-Website läuft auf ${BASE}`);
  if (shift) console.log(`  Uhrzeit des Servers: ${new Date(Date.now() + shift).toLocaleString("de-DE", { timeZone: "Europe/Berlin" })}`);
  console.log(`  Vorverkauf ab: ${env.PRESALE_START || TOUR.presaleStart}${process.env.DEV_CAPACITY ? ` · Kontingent je Ticketart: ${process.env.DEV_CAPACITY}` : " · keine Kontingente gesetzt"}`);
  console.log(`  Einlass: ${BASE}/einlass.html (PIN ${env.CHECKIN_PIN})`);
  console.log(`  Newsletter-Freitagsversand sofort auslösen: ${BASE}/__dev/newsletter-versand`);
  console.log(`  Gewinnspiel: ${BASE}/gewinnspiel.html · sofort auslosen: ${BASE}/__dev/gewinnspiel-auslosung · Admin: ${BASE}/gewinnspiel-admin.html (PIN ${env.GIVEAWAY_PIN})`);
});
