// Music Production page (music-production.html):
// - "Anfragen" on a package card picks that package in the form below.
// - The fields for the legal guardians are shown, and required, only for people under 18.
const form = document.querySelector("[data-prod-form]");
if (form) {
  const select = form.elements.paket;
  document.querySelectorAll("[data-pick]").forEach((a) => {
    a.addEventListener("click", () => {
      const opt = [...select.options].find((o) => o.value.startsWith(`${a.dataset.pick} `));
      if (opt) select.value = opt.value;
    });
  });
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
