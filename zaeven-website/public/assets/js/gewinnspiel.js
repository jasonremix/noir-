// gewinnspiel.html: the sign-up form, and the confirmation link from the e-mail (?bestaetigen=…).
// The confirmation needs a click on a button, so link scanners in mail programs cannot do it by accident.
import { TOUR, formatDate, giveawayPhase } from "./tour-data.js";
import { call } from "./api.js";
import { initMotion, isChristmas, christmas, gift, confetti } from "./motion.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const g = TOUR.giveaway;
const token = new URLSearchParams(location.search).get("bestaetigen");
const when = (iso, withYear = false) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value])
  );
  return `${p.day}.${p.month}.${withYear ? p.year : ""}, ${p.hour}:${p.minute} Uhr`;
};

$$("[data-gw-tickets]").forEach((el) => (el.textContent = g.tickets));
$$("[data-gw-golden]").forEach((el) => (el.textContent = g.golden));
$$("[data-gw-end]").forEach((el) => (el.textContent = when(g.end)));
$$("[data-gw-draw]").forEach((el) => (el.textContent = when(g.draw)));
$$("[data-gw-start]").forEach((el) => (el.textContent = when(g.start, true)));

// After the draw the page stops advertising the prizes and says that the winners are drawn.
const phase = giveawayPhase(Date.now());
$$("[data-gw-live]").forEach((el) => (el.hidden = phase === "drawn"));
$$("[data-gw-over]").forEach((el) => (el.hidden = phase !== "drawn"));

function show(state, focus = false) {
  $$("[data-state]").forEach((el) => (el.hidden = el.dataset.state !== state));
  if (focus) $(`[data-state="${state}"] h2`)?.focus();
}

function initForm() {
  const form = $("[data-gw-form]");
  const status = $("[data-gw-status]");
  const city = $("[data-gw-city]", form);
  const btn = $("button[type=submit]", form);
  btn.disabled = false; // off in the HTML until this script takes over: otherwise name and e-mail would end up in the URL
  TOUR.shows.forEach((s) => city.add(new Option(`${s.city} · ${formatDate(s.date).short}`, s.id)));
  const say = (text, kind = "error") => {
    status.textContent = text;
    status.className = `form-status form-status--${kind}`;
  };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form.name.value.trim().length < 2) {
      say("Bitte gib deinen Namen ein. So steht er später auf dem Ticket.");
      return form.name.focus();
    }
    if (!form.email.value.trim() || !form.email.validity.valid) {
      say("Bitte gib eine gültige E-Mail-Adresse ein.");
      return form.email.focus();
    }
    if (!city.value) {
      say("Bitte wähl deine Wunschstadt aus.");
      return city.focus();
    }
    if (!form.accept.checked) {
      say("Bitte setz den Haken bei den Teilnahmebedingungen.");
      return form.accept.focus();
    }
    btn.disabled = true;
    say("", "ok");
    try {
      await call("/api/gewinnspiel", { action: "enter", name: form.name.value, email: form.email.value, city: city.value, accept: true, website: form.website.value });
      form.reset();
      show("sent", true);
    } catch (err) {
      say(err.message);
    } finally {
      btn.disabled = false;
    }
  });
}

initMotion();
if (phase !== "drawn") gift($("[data-gift]"));
if (isChristmas(Date.now())) christmas($("[data-gw-sky]"), document.body);

$$("[data-state] h2").forEach((h) => h.setAttribute("tabindex", "-1"));
if (token) {
  show("confirm");
  const btn = $("[data-gw-confirm]");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    $("[data-gw-page-status]").textContent = "";
    try {
      const r = await call("/api/gewinnspiel", { action: "confirm", token });
      $("[data-gw-confirmed-text]").textContent = `Deine Teilnahme ist bestätigt${r.city ? `, Wunschstadt ${r.city}` : ""}. Am ${when(g.draw)} losen wir aus. Wenn du gewinnst, kommt dein Ticket per E-Mail.`;
      show("confirmed", true);
      confetti();
    } catch (err) {
      if (err.status && err.status < 500) {
        $("[data-gw-error]").textContent = err.message;
        show("error", true);
      } else {
        $("[data-gw-page-status]").textContent = err.message;
        btn.disabled = false;
      }
    }
  });
} else {
  initForm();
  show(phase);
}
