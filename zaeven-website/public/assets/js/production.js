// Music Production page (music-production.html):
// - "Jetzt buchen" / "anfragen" on a package card picks that package in the form it links to.
// - Booking: the form goes to /api/produktion-checkout, which answers with the Stripe Checkout link.
// - Inquiry: the fields for the legal guardians are shown, and required, only for people under 18.
document.querySelectorAll("[data-pick]").forEach((a) => {
  a.addEventListener("click", () => {
    const select = document.querySelector(a.getAttribute("href"))?.querySelector("select[name=paket]");
    const opt = select && [...select.options].find((o) => o.value === a.dataset.pick || o.value.startsWith(`${a.dataset.pick} `));
    if (opt) select.value = opt.value;
  });
});

const book = document.querySelector("[data-book-form]");
if (book) {
  const status = book.querySelector("[data-book-status]");
  const button = book.querySelector("button[type=submit]");
  const show = (msg, error) => {
    status.className = error ? "form-status form-status--error" : "form-status";
    status.textContent = msg;
  };
  if (new URLSearchParams(location.search).has("abgebrochen")) show("Bezahlung abgebrochen. Es wurde nichts gebucht.", true);
  book.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = book.elements;
    const body = {
      paket: f.paket.value, kuenstlername: f.kuenstlername.value, vorname: f.vorname.value, nachname: f.nachname.value,
      email: f.email.value, projekt: f.projekt.value, vertrag: f.vertrag.value,
      volljaehrig: f.volljaehrig.checked, agb: f.agb.checked, start: f.start.checked, datenschutz: f.datenschutz.checked,
    };
    button.disabled = true;
    show("Einen Moment, die Kasse öffnet sich …");
    let message = "Die Kasse ist gerade nicht erreichbar. Bitte versuch es gleich noch einmal.";
    try {
      const res = await fetch("/api/produktion-checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        location.assign(data.url);
        return;
      }
      if (data.message) message = data.message;
    } catch {
      // network error: keep the general message
    }
    show(message, true);
    button.disabled = false;
  });
}

const form = document.querySelector("[data-prod-form]");
if (form) {
  const guardian = form.querySelector("[data-guardian]");
  const sync = () => {
    const minor = form.elements.alter.value === "unter 18";
    guardian.hidden = !minor;
    guardian.querySelectorAll("input").forEach((input) => (input.required = minor));
  };
  form.addEventListener("change", (e) => { if (e.target.name === "alter") sync(); });
  sync();
}
document.querySelectorAll("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
