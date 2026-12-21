// gewinnspiel-admin.html: who signed up, who won, which prize e-mails went out. Needs GIVEAWAY_PIN.
import { call } from "./api.js";

const $ = (s, r = document) => r.querySelector(s);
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

function table(rows) {
  if (!rows.length) return "<p>Keine.</p>";
  return `<table><thead><tr><th>Name</th><th>E-Mail</th><th>Stadt</th><th>Status</th></tr></thead><tbody>${rows
    .map((r) => `<tr><td>${esc(r.name)}</td><td><a href="mailto:${esc(r.email)}">${esc(r.email)}</a></td><td>${esc(r.city)}</td><td class="${BAD.has(r.status) ? "gw-bad" : ""}">${esc(STATUS[r.status] || r.status)}${r.attempts > 1 ? ` (${r.attempts} Versuche)` : ""}</td></tr>`)
    .join("")}</tbody></table>`;
}

function render(s) {
  const summary = $("[data-summary]");
  const hint = $("[data-hint]");
  const run = $("[data-run]");
  if (!s.drawn) {
    summary.textContent = `${s.signups} Anmeldungen, davon ${s.confirmed} bestätigt. Teilnahme bis ${when(s.end)} Uhr, Auslosung ${when(s.draw)} Uhr.`;
    hint.textContent = "Die Website lost zur Auslosungszeit von selbst aus und verschickt alle Gewinne in etwa einer halben Stunde. Den Knopf brauchst du nur, wenn es danach hängt.";
    run.hidden = s.phase !== "drawn";
  } else {
    summary.textContent = `Ausgelost am ${when(s.drawnAt)} Uhr: ${s.entries} bestätigte Teilnahmen, ${s.winners.length} Gewinner. Verschickt: ${s.sent}, noch offen: ${s.open}, kein Platz: ${s.noSeat}, fehlgeschlagen: ${s.failed}.`;
    hint.textContent = s.done ? "Fertig. Die Anmeldungen aller, die nicht gewonnen haben, sind gelöscht." : "Der Versand läuft alle 5 Minuten weiter, bis alle Gewinne raus sind.";
    run.hidden = s.done;
  }
  const rows = s.winners || [];
  const golden = rows.filter((r) => r.prize === "golden");
  const problems = rows.filter((r) => r.prize === "ticket" && r.status !== "sent");
  const tickets = rows.filter((r) => r.prize === "ticket");
  $("[data-golden-card]").hidden = !golden.length;
  $("[data-golden]").innerHTML = table(golden);
  $("[data-problems-card]").hidden = !problems.length;
  $("[data-problems]").innerHTML = table(problems);
  $("[data-all-card]").hidden = !tickets.length;
  $("[data-all]").innerHTML = table(tickets);
}

async function load(action = "status") {
  const status = $("[data-panel-status]");
  status.textContent = action === "run" ? "Läuft …" : "";
  try {
    render(await api({ action }));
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
if (pin) showPanel();
