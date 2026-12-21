// widerruf.html: sends the withdrawal to /api/widerruf and shows when it arrived.
// The link in the booking mail brings the contract along (?buchung=…).
import { call } from "./api.js";

const $ = (s) => document.querySelector(s);
const form = $("[data-widerruf-form]");
const button = form.querySelector("button[type=submit]");
const status = $("[data-widerruf-status]");
const id = crypto.randomUUID?.(); // a second click sends the same declaration, not a new one (old browsers: the server gives the number)
const say = (text, error) => {
  status.textContent = text;
  status.className = error ? "form-status form-status--error" : "form-status";
};

form.vertrag.value = (new URLSearchParams(location.search).get("buchung") || "").slice(0, 300);
button.disabled = false; // off in the HTML until this script takes over

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = { id, vertrag: form.vertrag.value.trim(), name: form.name.value.trim(), email: form.email.value.trim(), website: form.website.value };
  button.disabled = true;
  say("Dein Widerruf wird übermittelt …");
  try {
    const r = await call("/api/widerruf", data, "Das hat nicht geklappt. Versuch es bitte gleich noch einmal oder schick deinen Widerruf per E-Mail an info@zaeven.eu.");
    $("[data-widerruf-vertrag]").textContent = data.vertrag;
    $("[data-widerruf-name]").textContent = data.name;
    $("[data-widerruf-at]").textContent = r.received;
    $("[data-widerruf-text]").textContent = r.mailed
      ? `Die Eingangsbestätigung mit allen Angaben schicken wir gerade an ${data.email}. Keine E-Mail da? Schau bitte auch im Spam-Ordner nach.`
      : `Die Eingangsbestätigung an ${data.email} ging gerade nicht raus. Wir schicken sie dir nach. Mach zur Sicherheit ein Foto von dieser Seite.`;
    $("[data-widerruf-start]").hidden = true;
    $("[data-widerruf-done]").hidden = false;
    scrollTo(0, 0);
    $("[data-widerruf-done] h1").focus();
  } catch (err) {
    say(err.message, true);
    button.disabled = false;
  }
});
