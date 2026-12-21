// newsletter.html: confirm a sign-up (?bestaetigen=…) or unsubscribe (?abmelden=…).
// Both need a click on a button, so link scanners in mail programs cannot do it by accident.
import { call } from "./api.js";

const $ = (s, r = document) => r.querySelector(s);
const params = new URLSearchParams(location.search);
const confirmToken = params.get("bestaetigen");
const unsubToken = params.get("abmelden");

function show(state, message, focus = false) {
  document.querySelectorAll("[data-state]").forEach((el) => (el.hidden = el.dataset.state !== state));
  if (message) $("[data-error-text]").textContent = message;
  if (focus) $(`[data-state="${state}"] h1`)?.focus();
}

async function send(action, token, button, done) {
  button.disabled = true;
  $("[data-status]").textContent = "";
  try {
    await call("/api/newsletter", { action, token });
    show(done, "", true);
  } catch (err) {
    if (err.status === 404 || err.status === 400) return show("error", err.message, true);
    $("[data-status]").textContent = err.message;
    button.disabled = false;
  }
}

document.querySelectorAll("[data-state] h1").forEach((h) => h.setAttribute("tabindex", "-1"));
if (confirmToken) {
  show("confirm");
  const btn = $('[data-action="confirm"]');
  btn.addEventListener("click", () => send("confirm", confirmToken, btn, "confirmed"));
} else if (unsubToken) {
  show("unsubscribe");
  const btn = $('[data-action="unsubscribe"]');
  btn.addEventListener("click", () => send("unsubscribe", unsubToken, btn, "unsubscribed"));
} else {
  show("error", "Hier fehlt der Link aus deiner E-Mail. Zum Anmelden geht es auf der Startseite.");
}
