// gewinnspiel-admin.html: who signed up, who won, which prize e-mails went out. Needs GIVEAWAY_PIN.
import { call } from "./api.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const PIN_KEY = "zaeven-gw-pin";
let pin = sessionStorage.getItem(PIN_KEY) || "";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const when = (iso) => new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Berlin" }).format(new Date(iso));

const STATUS = { sent: "verschickt", open: "noch offen", retry: "wird erneut versucht", no_seat: "kein Platz", failed: "fehlgeschlagen" };
const BAD = new Set(["no_seat", "failed"]);

async function api(body) {
  try {
    return await call("/api/gewinnspiel-admin", { pin, ...body }, "Der Server ist gerade nicht erreichbar.");
  } catch (err) {
    if (err.status !== 401) throw err;
    sessionStorage.removeItem(PIN_KEY);
    pin = "";
    throw new Error("Die PIN ist falsch oder abgelaufen.");
  }
}

// Only the real winner knows the number. So a wrong answer never gets the money.
const HAND_OVER = {
  geld: "Überweist erst, wenn Gewinn-Nummer und Absender-Adresse der Antwort zu dieser Liste passen. Das Konto muss auf den Namen in der Liste laufen, unter 18 darf es das eines Elternteils sein. Innerhalb von 4 Wochen nach der Antwort.",
  iphone: "Prüft auch hier Gewinn-Nummer und Absender-Adresse. Verschickt es, sobald es das iPhone 18 in Deutschland zu kaufen gibt, am besten versichert und mit Sendungsnummer.",
  gutschein: "Gewinn-Nummer und Absender-Adresse prüfen, dann den Gutschein über 350 € für Music Production per E-Mail schicken, innerhalb von 4 Wochen nach der Antwort. Als Gutschein-Nummer nehmt ihr die Gewinn-Nummer. Einlösen geht bis zum 31.12.2027 per E-Mail.",
};

// What the page shows for each giveaway. lists(status): [{ title, text, rows, closed }], a list without rows is left out.
const VIEWS = {
  geburtstag: {
    column: ["Gewinn-Nummer", "number"],
    before: "Die Website lost zur Auslosungszeit von selbst aus, schreibt allen Gewinnern und schickt euch die Liste per E-Mail. Den Knopf brauchst du nur, wenn es danach hängt.",
    lists: ({ winners, prizes }) => [
      { title: "Braucht Hilfe", text: "Die E-Mail kam auch nach einem Tag nicht an. Schreibt der Person direkt.", rows: winners.filter((r) => r.status === "failed") },
      ...prizes.map((p) => ({ title: p.many ? `${p.count} ${p.many}` : `${p.count} × ${p.name}`, text: HAND_OVER[p.id], rows: winners.filter((r) => r.prize === p.id) })),
    ],
  },
  heiligabend: {
    column: ["Stadt", "city"],
    before: "Die Website lost zur Auslosungszeit von selbst aus und verschickt alle Gewinne in etwa einer halben Stunde. Den Knopf brauchst du nur, wenn es danach hängt.",
    lists: ({ winners }) => [
      { title: "Goldene Tickets", text: "Diese Gewinner antworten auf ihre Gewinn-Mail. Plant mit ihnen Abholung, Meet & Greet und Essen.", rows: winners.filter((r) => r.prize === "golden") },
      { title: "Braucht Hilfe", text: "„Kein Platz“: In der Wunschstadt war kein Ticket mehr frei. Bietet ein anderes Konzert an. „Fehlgeschlagen“: Die E-Mail kam nicht an. Schreibt der Person direkt.", rows: winners.filter((r) => r.prize === "ticket" && r.status !== "sent") },
      { title: "Alle Ticket-Gewinner", rows: winners.filter((r) => r.prize === "ticket"), closed: true },
    ],
  },
};
let shown = "geburtstag";

function table(rows, [title, key]) {
  return `<table><thead><tr><th>Name</th><th>E-Mail</th><th>${title}</th><th>Status</th></tr></thead><tbody>${rows
    .map((r) => `<tr><td>${esc(r.name)}</td><td><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></td><td data-label="${title}">${esc(r[key])}</td><td data-label="Status" class="${BAD.has(r.status) ? "gw-bad" : ""}">${esc(STATUS[r.status] || r.status)}${r.attempts > 1 ? ` (${r.attempts} Versuche)` : ""}</td></tr>`)
    .join("")}</tbody></table>`;
}

function render(s) {
  const view = VIEWS[shown];
  const run = $("[data-run]");
  $("[data-name]").textContent = s.name;
  if (!s.drawn) {
    $("[data-summary]").textContent = `${s.signups} Anmeldungen, davon ${s.confirmed} bestätigt. Teilnahme bis ${when(s.end)} Uhr, Auslosung ${when(s.draw)} Uhr.`;
    $("[data-hint]").textContent = view.before;
    run.hidden = s.phase !== "drawn";
  } else {
    const counts = [["Verschickt", s.sent], ["noch offen", s.open], ["kein Platz", s.noSeat], ["fehlgeschlagen", s.failed]].filter(([, n], i) => !i || n);
    $("[data-summary]").textContent = `Ausgelost am ${when(s.drawnAt)} Uhr: ${s.entries} bestätigte Teilnahmen, ${s.winners.length} Gewinner. ${counts.map(([what, n]) => `${what}: ${n}`).join(", ")}.`;
    $("[data-hint]").textContent = s.done ? "Fertig. Die Anmeldungen aller, die nicht gewonnen haben, sind gelöscht." : "Der Versand läuft alle 5 Minuten weiter, bis alle Gewinne raus sind.";
    run.hidden = s.done;
  }
  const lists = s.drawn ? view.lists(s).filter((l) => l.rows.length) : [];
  $("[data-lists]").innerHTML = lists.map(({ title, text, rows, closed }) => (closed
    ? `<details class="page-card"><summary class="field__label">${esc(title)}</summary>${table(rows, view.column)}</details>`
    : `<div class="page-card"><h2>${esc(title)}</h2><p class="gw-small">${esc(text)}</p>${table(rows, view.column)}</div>`)).join("");
}

async function load(action = "status") {
  const status = $("[data-panel-status]");
  const giveaway = shown;
  for (const b of $$("[data-giveaway]")) b.setAttribute("aria-pressed", b.dataset.giveaway === giveaway);
  status.textContent = action === "run" ? "Läuft …" : "";
  try {
    const answer = await api({ action, giveaway });
    if (giveaway !== shown) return; // switched in the meantime
    render(answer);
    status.textContent = "";
  } catch (err) {
    status.textContent = err.message;
    if (!pin) showLogin();
  }
}

function showPanel() {
  $("[data-login]").hidden = true;
  $("[data-panel]").hidden = false;
  load();
}
function showLogin() {
  $("[data-login]").hidden = false;
  $("[data-panel]").hidden = true;
}

$("[data-login-form] button").disabled = false; // off in the HTML until this script takes over: the PIN must not end up in the URL
$("[data-login-form]").addEventListener("submit", async (e) => {
  e.preventDefault();
  pin = e.target.pin.value;
  const status = $("[data-login-status]");
  status.textContent = "";
  try {
    await api({ action: "login" });
    sessionStorage.setItem(PIN_KEY, pin);
    showPanel();
  } catch (err) {
    status.textContent = err.message;
  }
});
$("[data-refresh]").addEventListener("click", () => load());
$("[data-run]").addEventListener("click", () => load("run"));
for (const b of $$("[data-giveaway]")) {
  b.addEventListener("click", () => {
    shown = b.dataset.giveaway;
    load();
  });
}
if (pin) showPanel();
