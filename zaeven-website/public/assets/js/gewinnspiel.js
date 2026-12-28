// gewinnspiel.html: the birthday giveaway. The sign-up form, and the confirmation link from the e-mail (?bestaetigen=…).
// The confirmation needs a click on a button, so link scanners in mail programs cannot do it by accident.
import { TOUR, giveawayPhase } from "./tour-data.js";
import { call } from "./api.js";
import { initMotion, reveal, cake, confetti } from "./motion.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const fill = (attr, text) => $$(`[data-gw-${attr}]`).forEach((el) => (el.textContent = text));
const g = TOUR.birthday;
const token = new URLSearchParams(location.search).get("bestaetigen");
const when = (iso, withYear = false) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value])
  );
  return `${p.day}.${p.month}.${withYear ? p.year : ""}, ${p.hour}:${p.minute} Uhr`;
};

fill("end", when(g.end));
fill("draw", when(g.draw));
fill("start", when(g.start, true));
fill("reply", g.replyBy.split("-").reverse().join("."));
fill("total", g.prizes.reduce((n, p) => n + p.count, 0));
$$("[data-gw-count]").forEach((el) => (el.textContent = g.prizes.find((p) => p.id === el.dataset.gwCount).count));
const { detail } = g.prizes.find((p) => p.id === "gutschein");
if (detail) fill("detail", detail);

// After the draw the page stops advertising the prizes and says that the winners are drawn.
const phase = giveawayPhase(Date.now(), g);
$$("[data-gw-live]").forEach((el) => (el.hidden = phase === "drawn"));
$$("[data-gw-over]").forEach((el) => (el.hidden = phase !== "drawn"));

function show(state, focus = false) {
  $$("[data-state]").forEach((el) => (el.hidden = el.dataset.state !== state));
  if (focus) $(`[data-state="${state}"] h2`)?.focus();
}
function fail(text, focus) {
  fill("error", text);
  show("error", focus);
}

function initForm() {
  const form = $("[data-gw-form]");
  const status = $("[data-gw-status]");
  const btn = $("button[type=submit]", form);
  btn.disabled = false; // off in the HTML until this script takes over: otherwise name and e-mail would end up in the URL
  const say = (text, kind = "error") => {
    status.textContent = text;
    status.className = `form-status form-status--${kind}`;
  };
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (form.name.value.trim().length < 2) {
      say("Bitte gib deinen Vor- und Nachnamen ein.");
      return form.name.focus();
    }
    if (!form.email.value.trim() || !form.email.validity.valid) {
      say("Bitte gib eine gültige E-Mail-Adresse ein.");
      return form.email.focus();
    }
    if (!form.accept.checked) {
      say("Bitte setz den Haken bei den Teilnahmebedingungen.");
      return form.accept.focus();
    }
    btn.disabled = true;
    say("", "ok");
    try {
      await call("/api/gewinnspiel", { action: "enter", giveaway: "geburtstag", name: form.name.value, email: form.email.value, accept: true, website: form.website.value });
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
cake($("[data-cake]"), $("[data-cake-blow]"));
reveal(".prize");

$$("[data-state] h2").forEach((h) => h.setAttribute("tabindex", "-1"));
if (token?.startsWith("g.")) {
  fail("Dieser Link gehört zum Heiligabend-Gewinnspiel, und das ist vorbei. Beim Geburtstagsgewinnspiel kannst du neu mitmachen.");
} else if (token) {
  show("confirm");
  const btn = $("[data-gw-confirm]");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    fill("page-status", "");
    try {
      await call("/api/gewinnspiel", { action: "confirm", token });
      show("confirmed", true);
      confetti();
    } catch (err) {
      if (err.status && err.status < 500) fail(err.message, true);
      else {
        fill("page-status", err.message);
        btn.disabled = false;
      }
    }
  });
} else {
  initForm();
  show(phase);
}
