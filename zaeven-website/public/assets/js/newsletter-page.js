// newsletter.html: confirm a sign-up (?bestaetigen=…) or unsubscribe (?abmelden=…).
// Both need a click on a button, so link scanners in mail programs cannot do it by accident.
const $ = (s, r = document) => r.querySelector(s);
const params = new URLSearchParams(location.search);
const confirmToken = params.get("bestaetigen");
const unsubToken = params.get("abmelden");

function show(state, message, focus = false) {
  document.querySelectorAll("[data-state]").forEach((el) => (el.hidden = el.dataset.state !== state));
  if (message) $("[data-error-text]").textContent = message;
  if (focus) $(`[data-state="${state}"] h1`)?.focus();
}

async function call(action, token, button, done) {
  button.disabled = true;
  $("[data-status]").textContent = "";
  try {
    const res = await fetch("/api/newsletter", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, token }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return show(done, "", true);
    if (res.status === 404 || res.status === 400) return show("error", data.message, true);
    throw new Error(data.message);
  } catch (err) {
    $("[data-status]").textContent = err.message || "Das hat nicht geklappt. Bitte versuch es gleich noch einmal.";
    button.disabled = false;
  }
}

document.querySelectorAll("[data-state] h1").forEach((h) => h.setAttribute("tabindex", "-1"));
if (confirmToken) {
  show("confirm");
  const btn = $('[data-action="confirm"]');
  btn.addEventListener("click", () => call("confirm", confirmToken, btn, "confirmed"));
} else if (unsubToken) {
  show("unsubscribe");
  const btn = $('[data-action="unsubscribe"]');
  btn.addEventListener("click", () => call("unsubscribe", unsubToken, btn, "unsubscribed"));
} else {
  show("error", "Hier fehlt der Link aus deiner E-Mail. Zum Anmelden geht es auf der Startseite.");
}
