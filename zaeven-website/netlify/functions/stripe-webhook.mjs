// Stripe calls this after every payment event. Set it up in the Stripe Dashboard:
// Developers -> Webhooks -> Add endpoint -> https://DEINE-DOMAIN/api/stripe-webhook
// Events: checkout.session.completed, checkout.session.async_payment_succeeded,
//         checkout.session.async_payment_failed, checkout.session.expired, charge.refunded,
//         charge.dispute.created
import { fulfill, releaseSession, handleRefund, handleDispute } from "../lib/shop.mjs";
import { fulfillProduction } from "../lib/production.mjs";
import { onSite, env, stripe, log } from "../lib/deps.mjs";
import { json } from "../lib/http.mjs";

export default onSite(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!secret) return json({ error: "STRIPE_WEBHOOK_SECRET fehlt" }, 503);

  const body = await req.text();
  let event;
  try {
    event = stripe().webhooks.constructEvent(body, req.headers.get("stripe-signature") || "", secret);
  } catch (err) {
    log("webhook signature", err.message);
    return json({ error: "signature" }, 400);
  }

  try {
    const obj = event.data.object;
    // Music Production bookings (production.mjs): no tickets, no seats to hold or release.
    if (event.type.startsWith("checkout.session.") && obj?.metadata?.kind === "produktion") {
      if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") await fulfillProduction(obj);
      return json({ received: true });
    }
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded":
        await fulfill(obj);
        break;
      case "checkout.session.async_payment_failed":
      case "checkout.session.expired":
        await releaseSession(obj);
        break;
      case "charge.refunded":
        await handleRefund(obj);
        break;
      case "charge.dispute.created":
        await handleDispute(obj);
        break;
      default:
        break;
    }
    return json({ received: true });
  } catch (err) {
    // 500 makes Stripe retry the event later; fulfilment is idempotent
    log("webhook failed", event.type, event.id, err?.stack || err);
    return json({ error: "processing" }, 500);
  }
});

export const config = { path: "/api/stripe-webhook" };
