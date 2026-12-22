// Music Production page (music-production.html):
// - One card, two forms: "Direkt buchen" (#buchen) and "Erst anfragen" (#anfrage). Only one is shown.
//   Every link to one of them opens the right form; what was already filled in moves along.
// - "Jetzt buchen" / "anfragen" on a package card (data-pick) picks that package.
// - Booking: the form goes to /api/produktion-checkout, which answers with the Stripe Checkout link.
// - Inquiry: the fields for the legal guardians are shown, and required, only for people under 18.
import { call } from "./api.js";
import { session } from "./storage.js";

const $ = (s, r = document) => r.querySelector(s);
const book = $("[data-book-form]");
const ask = $("[data-prod-form]");
const panels = { "#buchen": $("#buchen"), "#anfrage": $("#anfrage") };
const DRAFT = "zaeven-buchung-v1";

function pick(form, id) {
  const opt = id && [...form.elements.paket.options].find((o) => o.value.startsWith(id));
  if (opt) form.elements.paket.value = opt.value;
}

// Fills a form with values of the other form or of the draft; empty or too long values are left out.
function fill(form, from) {
  for (const name of ["kuenstlername", "vorname", "nachname", "email", "projekt"]) {
    const field = form.elements[name];
    if (from[name] && (field.maxLength < 0 || from[name].length <= field.maxLength)) field.value = from[name];
  }
  pick(form, from.paket.slice(0, 2));
  form.elements.vertrag.value = from.vertrag;
}
const values = (form) => Object.fromEntries(["paket", "kuenstlername", "vorname", "nachname", "email", "projekt", "vertrag"].map((n) => [n, form.elements[n].value]));

function open(hash) {
  const [form, other] = hash === "#anfrage" ? [ask, book] : [book, ask];
  if (panels[hash].hidden) fill(form, values(other));
  for (const [h, panel] of Object.entries(panels)) panel.hidden = h !== hash;
  for (const a of document.querySelectorAll("[data-switch] a")) {
    if (a.hash === hash) a.setAttribute("aria-current", "true");
    else a.removeAttribute("aria-current");
  }
  return form;
}

document.addEventListener("click", (e) => {
  const a = e.target.closest?.("a[href]");
  if (!a || a.pathname !== location.pathname || !panels[a.hash]) return;
  pick(open(a.hash), a.dataset.pick);
  if (!a.closest("[data-switch]")) return; // a link from elsewhere: the browser scrolls to the form
  e.preventDefault();
  history.replaceState(null, "", a.hash);
});
addEventListener("hashchange", () => { if (panels[location.hash]?.hidden) { open(location.hash); panels[location.hash].scrollIntoView(); } });

open(panels[location.hash] ? location.hash : "#buchen");
if (panels[location.hash]) panels[location.hash].scrollIntoView({ behavior: "instant" });

// ---- booking
const status = $("[data-book-status]");
const button = $("button[type=submit]", book);
const show = (msg, error) => {
  status.className = error ? "form-status form-status--error" : "form-status";
  status.textContent = msg;
};
button.disabled = false; // off in the HTML until this script takes over

// Back from Stripe without paying: say so, and put back what was filled in (except the check boxes).
const query = new URLSearchParams(location.search);
if (query.has("abgebrochen")) {
  $("[data-book-cancelled]").hidden = false;
  try { fill(book, JSON.parse(session.get(DRAFT))); } catch { /* no draft */ }
  history.replaceState(null, "", location.pathname + location.hash);
}
session.remove(DRAFT);

book.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = book.elements;
  const draft = values(book);
  button.disabled = true;
  show("Einen Moment, die Kasse öffnet sich …");
  const down = "Die Kasse ist gerade nicht erreichbar. Bitte versuch es gleich noch einmal.";
  try {
    const { url } = await call("/api/produktion-checkout", { ...draft, volljaehrig: f.volljaehrig.checked, agb: f.agb.checked, start: f.start.checked, datenschutz: f.datenschutz.checked }, down);
    if (!url) throw new Error(down);
    session.set(DRAFT, JSON.stringify(draft));
    location.assign(url);
  } catch (err) {
    show(err.message, true);
    button.disabled = false;
  }
});
// Back with the browser's back button: the page comes from its cache with the button still off.
addEventListener("pageshow", (e) => { if (e.persisted) { button.disabled = false; show(""); } });

// ---- inquiry
const guardian = $("[data-guardian]", ask);
const sync = () => {
  const minor = ask.elements.alter.value === "unter 18";
  guardian.hidden = !minor;
  guardian.querySelectorAll("input").forEach((input) => (input.required = minor));
};
ask.addEventListener("change", (e) => { if (e.target.name === "alter") sync(); });
sync();
